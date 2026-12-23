import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { C } from '../apps/kit';
import { keepCookies } from '../cookiekeep';
import { Press, tap } from '../ui';
import { getPrefs, setPrefs } from './api';
import { Text } from './fs';

// 4.7.1: thẻ Chat = trang chat thật của claude.ai (dự án "3D MỚI Làm Phim"), anh nhắn và nhận đúng trong cuộc chat đó.
// - Đăng nhập một lần (Cài đặt > Đăng nhập Claude); cookie của claude.ai được chép vào Keychain như VTVgo (cookiekeep.ts)
//   nên iOS tắt hẳn app cũng không bị thoát.
// - Chỉ chữ: ẩn nút đính kèm và chặn chọn tệp. App không đọc, không gửi gì thay anh.
// - Trang chat nào anh mở lần cuối thì lần sau mở thẳng trang đó.
const HOME = 'https://claude.ai/projects';
export const LOGIN = 'https://claude.ai/login';
// 4.7.2: XTPop = cho trang mở cửa sổ phụ thật (đăng nhập Google, Apple của claude.ai), xem scripts/patch-native.js
const UA = 'XTWeb XTPop Version/17.7 Mobile/15E148 Safari/604.1';
const CHI_CHU = `(function(){
  var css = document.createElement('style');
  css.textContent = 'input[type=file]{display:none!important}';
  (document.head || document.documentElement).appendChild(css);
  var re = /attach|add (files|content|photos)|upload|photo|camera|screenshot|đính kèm|tải lên|thêm tệp|ảnh/i;
  function an(){
    document.querySelectorAll('button,[role=button]').forEach(function(b){
      var t = (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('data-testid') || '');
      if (re.test(t)) b.style.display = 'none';
    });
  }
  var click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function(){ if (this.type === 'file') return; return click.apply(this, arguments); };
  document.addEventListener('paste', function(e){ if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length) e.preventDefault(); }, true);
  document.addEventListener('drop', function(e){ e.preventDefault(); }, true);
  // 4.7.4: màu và cỡ chữ gần với app Tiến độ phim (nền đen, thẻ #121314, chữ nhỏ hơn một chút)
  var mau = document.createElement('style');
  mau.textContent = ':root,[data-mode=dark],.dark{--bg-000:210 5% 7.5%!important;--bg-100:0 0% 0%!important;--bg-200:210 5% 4%!important;--bg-300:210 5% 9%!important;--bg-400:210 5% 11%!important;--bg-500:210 5% 13%!important}'
    + 'html,body{background:#000!important;-webkit-text-size-adjust:94%!important}';
  (document.head || document.documentElement).appendChild(mau);
  new MutationObserver(an).observe(document.documentElement, { childList: true, subtree: true });
  an();
})(); true;`;

// 4.7.4: anh dặn bỏ tiêu đề, chỉ giữ Trở về và nút tải lại nằm bên trái, trang chat tràn lên trên.
// Mở nhanh: Tiến độ phim dựng sẵn trang chat ẩn (hidden) ngay khi mở, bấm Chat là hiện liền, không nạp lại.
export function ChatClaude({ close, login, hidden }: { close: () => void; login?: boolean; hidden?: boolean }) {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState(0);
  const start = useRef(login ? LOGIN : getPrefs().chatUrl || HOME).current;
  // đặt lại cookie đã giữ trước khi mở trang, để khỏi phải đăng nhập lại
  useEffect(() => void keepCookies().finally(() => setReady(true)), []);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 60 }, hidden && { display: 'none' }]}>
      <View style={ct.bar}>
        <Press label="Trở về" onPress={() => (tap(), close())} style={ct.btn}>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>{login ? '‹ Xong' : '‹ Trở về'}</Text>
        </Press>
        <Press label="Tải lại trang chat" onPress={() => (tap(), setKey((k) => k + 1))} style={[ct.btn, { minWidth: 40, alignItems: 'center' }]}>
          <Text style={{ color: C.text, fontSize: 18 }}>↻</Text>
        </Press>
      </View>
      {ready ? (
        <WebView
          key={key}
          source={{ uri: start }}
          style={{ flex: 1, backgroundColor: C.bg }}
          sharedCookiesEnabled
          incognito={false}
          applicationNameForUserAgent={UA}
          injectedJavaScriptBeforeContentLoaded={CHI_CHU}
          injectedJavaScript={CHI_CHU}
          allowsInlineMediaPlayback
          setSupportMultipleWindows={false}
          keyboardDisplayRequiresUserAction={false}
          // anh dặn: chạm ô chat là hiện bàn phím, ô chat nằm sát ngay trên bàn phím. Trang claude.ai tự đẩy ô chat theo
          // visualViewport; ở đây chỉ tắt phần iOS tự chèn thêm khoảng trống và thanh phụ trên bàn phím cho gọn.
          automaticallyAdjustContentInsets={false}
          contentInsetAdjustmentBehavior="never"
          hideKeyboardAccessoryView
          bounces={false}
          onNavigationStateChange={(n) => {
            // nhớ trang chat / dự án đang mở; trang đăng nhập thì không nhớ
            if (/^https:\/\/claude\.ai\/(project|chat|code)/.test(n.url)) setPrefs({ chatUrl: n.url });
          }}
          onShouldStartLoadWithRequest={(r) => !/^https?:/.test(r.url) ? false : true}
        />
      ) : (
        <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} />
      )}
    </View>
  );
}

const ct = StyleSheet.create({
  bar: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  btn: { height: 34, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 17, backgroundColor: C.card },
});
