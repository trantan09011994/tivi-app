import { ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { setPrefs } from './prefs';
import { Press, Text } from './ui';

// Cài đặt > Tài khoản YouTube: đăng nhập Google một lần, thẻ YouTube dùng luôn (iOS 15 chỉ có một kho dữ liệu web chung).
// Anh tự gõ mật khẩu trên trang chính thức; app không đọc, không lưu mật khẩu.
export type AcctSite = 'yt';
// Khai đúng Safari của iOS 15: YouTube và Google gửi trang mà WebKit 15.6 chạy được.
export const UA15 = 'Version/15.6 Mobile/15E148 Safari/604.1';
export const ACCT: Record<AcctSite, { name: string; login: string; home: string; out: string }> = {
  yt: {
    name: 'YouTube',
    login: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fm.youtube.com%2F',
    home: 'https://m.youtube.com/',
    out: 'https://m.youtube.com/logout',
  },
};
// Trang báo đã đăng nhập chưa: YouTube có cờ LOGGED_IN.
const CHECK = `(function(){function s(v){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('xtacct:'+v)}
function go(){try{var h=location.hostname;
if(/youtube\\.com$/.test(h)){var c=window.ytcfg&&ytcfg.get&&ytcfg.get('LOGGED_IN');if(c!=null)return s(c?1:0);return s(/SAPISID=|__Secure-3PAPISID=/.test(document.cookie)?1:0)}
}catch(e){}}
setTimeout(go,1500);setTimeout(go,4000)})();true;`;
function NativeSheet({ open, close, children }: { open: boolean; close: () => void; children: ReactNode }) {
  const [alive, setAlive] = useState(open);
  useEffect(() => {
    if (open) setAlive(true);
  }, [open]);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={close} onDismiss={() => setAlive(false)}>
      <View style={{ flex: 1, backgroundColor: '#1c1c1e' }}>{(open || alive) && children}</View>
    </Modal>
  );
}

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
  const key = 'acctYt';
  // Bàn phím mở thì trang co lại phía trên bàn phím, ô đang gõ luôn thấy được.
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardWillShow', (k) => setKb(k.endCoordinates.height));
    const b = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => (a.remove(), b.remove());
  }, []);
  const said = (e: WebViewMessageEvent) => {
    const m = /^xtacct:(.+)$/.exec(e.nativeEvent.data);
    if (!m) return;
    const v = m[1] === '1';
    setOn(v);
    setPrefs({ [key]: v });
  };
  const out = () =>
    Alert.alert(`Đăng xuất ${a.name}?`, undefined, [
      { text: 'Thôi', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => setUrl(a.out) },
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
      <View style={{ flex: 1, paddingBottom: kb || insets.bottom }}>
        <WebView
          ref={ref}
          source={{ uri: url }}
          applicationNameForUserAgent={UA15}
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
