import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { NativeSheet } from './browser/parts';
import { setPrefs } from './prefs';
import { Press, Text } from './ui';
import { ua } from './ua';

// 4.7.2 anh dặn: Cài đặt có chỗ đăng nhập TV360 và YouTube; đăng nhập một lần ở đây, ra ngoài bấm thẻ TV360/YouTube là vào luôn.
// Trang đăng nhập mở trong cùng kho dữ liệu "XTWeb" với thẻ TV360, thẻ YouTube và Trình duyệt (dấu XTWeb trong UA), nên
// đăng nhập ở đây là các thẻ đó dùng được ngay. Anh tự gõ mật khẩu trên trang chính thức; app không đọc, không lưu mật khẩu.
// Trạng thái (đã đăng nhập hay chưa) do trang tự báo mỗi lần nạp xong.
export type AcctSite = 'tv360' | 'yt' | 'vieon' | 'wetv' | 'vimeo';
const UA = ua('XTWeb', 'XTPop');
export const ACCT: Record<AcctSite, { name: string; login: string; home: string; out: string }> = {
  tv360: { name: 'TV360', login: 'https://m.tv360.vn/login', home: 'https://m.tv360.vn/', out: 'https://m.tv360.vn/' },
  // 4.7.9 anh: VieON, WeTV, Vimeo cho thẻ Phim. WeTV đăng nhập bằng nút "Đăng nhập" ngay trên trang chủ.
  vieon: { name: 'VieON', login: 'https://vieon.vn/auth/', home: 'https://vieon.vn/', out: 'https://vieon.vn/' },
  wetv: { name: 'WeTV', login: 'https://wetv.vip/vi', home: 'https://wetv.vip/vi', out: 'https://wetv.vip/vi' },
  vimeo: { name: 'Vimeo', login: 'https://vimeo.com/log_in', home: 'https://vimeo.com/watch', out: 'https://vimeo.com/log_out' },
  yt: {
    name: 'YouTube',
    login: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fm.youtube.com%2F',
    home: 'https://m.youtube.com/',
    out: 'https://m.youtube.com/logout',
  },
};
// Trang báo đã đăng nhập chưa: YouTube có cờ LOGGED_IN; TV360 thì xem trang còn nút "Đăng nhập" ở đầu trang không,
// và có mã đăng nhập trong cookie đọc được hay localStorage không.
const CHECK = `(function(){function s(v){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('xtacct:'+v)}
function go(){try{var h=location.hostname;
if(/youtube\\.com$/.test(h)){var c=window.ytcfg&&ytcfg.get&&ytcfg.get('LOGGED_IN');if(c!=null)return s(c?1:0);return s(/SAPISID=|__Secure-3PAPISID=/.test(document.cookie)?1:0)}
if(/tv360\\.vn$/.test(h)){if(/\\/login/.test(location.pathname))return s(0);var k=Object.keys(localStorage||{}).join(' ');
var t=/token|auth|session|profile|user/i.test(document.cookie+' '+k);var b=[].some.call(document.querySelectorAll('a,button'),function(e){return /^\\s*Đăng nhập\\s*$/i.test(e.innerText||'')});
return s(t&&!b?1:b?0:t?1:0)}
if(/vieon\\.vn$|wetv\\.vip$|vimeo\\.com$/.test(h)){if(/\\/(auth|log_in|login)/.test(location.pathname))return s(0);
var nut=[].some.call(document.querySelectorAll('a,button,[role=button]'),function(e){var r=e.getBoundingClientRect();return r.width>0&&/^\\s*(Đăng nhập|Log in|Sign in|Login)\\s*$/i.test(e.innerText||'')});return s(nut?0:1)}}catch(e){}}
setTimeout(go,1500);setTimeout(go,4000)})();true;`;
const CLEAR = `(function(){try{document.cookie.split(';').forEach(function(c){var n=c.split('=')[0].trim();
['','.'+location.hostname,'.tv360.vn'].forEach(function(d){document.cookie=n+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'+(d?';domain='+d:'')})});
localStorage.clear();sessionStorage.clear()}catch(e){}window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('xtacct:out')})();true;`;

export function AcctSheet({ site, close }: { site: AcctSite | null; close: () => void }) {
  return (
    <NativeSheet open={!!site} close={close}>
      {site && <Body site={site} close={close} />}
    </NativeSheet>
  );
}

function Body({ site, close }: { site: AcctSite; close: () => void }) {
  const a = ACCT[site];
  const insets = useSafeAreaInsets();
  const ref = useRef<WebView<object>>(null);
  const [url, setUrl] = useState(a.login);
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(true);
  const key = ({ tv360: 'acct360', yt: 'acctYt', vieon: 'acctVieon', wetv: 'acctWetv', vimeo: 'acctVimeo' } as const)[site];
  const said = (e: WebViewMessageEvent) => {
    const m = /^xtacct:(.+)$/.exec(e.nativeEvent.data);
    if (!m) return;
    if (m[1] === 'out') return void (setPrefs({ [key]: false }), setOn(false), setUrl(`${a.home}?r=${Date.now()}`));
    const v = m[1] === '1';
    setOn(v);
    setPrefs({ [key]: v });
  };
  const out = () =>
    Alert.alert(`Đăng xuất ${a.name}?`, site === 'yt' ? 'Tài khoản Google trong Trình duyệt của app cũng đăng xuất theo.' : undefined, [
      { text: 'Thôi', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => (site === 'yt' || site === 'vimeo' ? setUrl(a.out) : ref.current?.injectJavaScript(CLEAR)) },
    ]);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{`Tài khoản ${a.name}`}</Text>
          <Text style={{ color: on ? '#41d67c' : '#9a9aa0', fontSize: 13 }}>{on == null ? 'Đang kiểm tra…' : on ? 'Đã đăng nhập · thẻ ngoài vào xem luôn' : 'Chưa đăng nhập · gõ tài khoản trên trang dưới'}</Text>
        </View>
        {on && (
          <Press label={`Đăng xuất ${a.name}`} onPress={out} style={{ paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: '#3a3a3c' }}>
            <Text style={{ color: '#ff6961', fontSize: 14, fontWeight: '600' }}>Đăng xuất</Text>
          </Press>
        )}
        <Press label="Xong" onPress={close} style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: '#fff' }}>
          <Text style={{ color: '#000', fontSize: 15, fontWeight: '700' }}>Xong</Text>
        </Press>
      </View>
      <View style={{ flex: 1, paddingBottom: insets.bottom }}>
        <WebView
          ref={ref}
          source={{ uri: url }}
          applicationNameForUserAgent={UA}
          injectedJavaScript={CHECK}
          onMessage={said}
          onLoadStart={() => setBusy(true)}
          onLoadEnd={() => setBusy(false)}
          style={{ flex: 1, backgroundColor: '#000' }}
        />
        {busy && <ActivityIndicator color="#fff" style={{ position: 'absolute', top: 20, alignSelf: 'center' }} />}
      </View>
    </View>
  );
}
