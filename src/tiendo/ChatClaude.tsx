import { MenuView } from '@react-native-menu/menu';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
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
    + 'html,body{background:#000!important}';
  var co = document.createElement('style'); co.id = 'xt-co';
  co.textContent = 'html,body{-webkit-text-size-adjust:' + (window.__xtCo || 100) + '%!important;text-size-adjust:' + (window.__xtCo || 100) + '%!important}';
  (document.head || document.documentElement).appendChild(co);
  (document.head || document.documentElement).appendChild(mau);
  new MutationObserver(an).observe(document.documentElement, { childList: true, subtree: true });
  an();
})(); true;`;

// 4.7.6 anh dặn: bỏ thẻ Chat. Ở Tiến độ phim vuốt sang trái (từ mép phải) là trang Claude trượt vào; vuốt sang phải
// (từ mép trái) là về lại. Trang nằm sẵn bên cạnh (dựng sẵn, Claude được giữ sống) nên không nạp lại.
// Không còn thanh Trở về: trang tràn lên sát dưới giờ/pin. Lối thoát luôn có: tay nắm "›" ở mép trái (chạm cũng về).
// Nút "Aa" trên hàng giờ: cỡ chữ (nhớ lại) và tải lại trang.
const CO = [88, 100, 112, 125, 140];
const coJs = (n: number) => `window.__xtCo=${n};var c=document.getElementById('xt-co');if(c)c.textContent='html,body{-webkit-text-size-adjust:${n}%!important;text-size-adjust:${n}%!important}';true;`;
export function ChatClaude({ close, login, open = true }: { close: () => void; login?: boolean; open?: boolean }) {
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState(0);
  const [co, setCo] = useState(() => getPrefs().chatFont ?? 100);
  const web = useRef<WebView<object>>(null);
  const start = useRef(login ? LOGIN : getPrefs().chatUrl || HOME).current;
  // đặt lại cookie đã giữ trước khi mở trang, để khỏi phải đăng nhập lại
  useEffect(() => void keepCookies().finally(() => setReady(true)), []);
  const x = useRef(new Animated.Value(open ? 0 : 1)).current; // 0 = đang hiện, 1 = nằm bên phải ngoài màn
  useEffect(() => {
    Animated.timing(x, { toValue: open ? 0 : 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open]);
  const fns = useRef({ close });
  fns.current = { close };
  // Vuốt sang phải từ mép trái của trang chat: kéo theo tay, quá 1/4 màn (hay vuốt nhanh) thì về Tiến độ phim.
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => x.setValue(Math.max(0, g.dx) / W),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > W / 4 || g.vx > 0.5) tap(), fns.current.close();
        else Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: true }).start(),
    }),
  ).current;
  const doiCo = (n: number) => (setCo(n), setPrefs({ chatFont: n }), web.current?.injectJavaScript(coJs(n)));
  const page = ready ? (
    <WebView
      ref={web}
      key={key}
      source={{ uri: start }}
      style={{ flex: 1, backgroundColor: C.bg }}
      sharedCookiesEnabled
      incognito={false}
      applicationNameForUserAgent={UA}
      injectedJavaScriptBeforeContentLoaded={`window.__xtCo=${co};` + CHI_CHU}
      injectedJavaScript={`window.__xtCo=${co};` + CHI_CHU}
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
  );
  // Đăng nhập (Cài đặt): vẫn kiểu cũ, có nút Xong.
  if (login)
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 60 }]}>
        <View style={ct.bar}>
          <Press label="Xong" onPress={() => (tap(), close())} style={ct.btn}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>‹ Xong</Text>
          </Press>
        </View>
        {page}
      </View>
    );
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 60, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, W] }) }] }]}>
      {page}
      {/* Hàng giờ/pin: nút Aa nằm ở khoảng trống giữa giờ và đảo động. */}
      <MenuView
        themeVariant="dark"
        onPressAction={({ nativeEvent: n }) => (n.event === 'lai' ? setKey((k) => k + 1) : doiCo(Number(n.event)))}
        actions={[
          ...CO.map((n) => ({ id: String(n), title: n === 100 ? 'Chữ vừa' : n < 100 ? 'Chữ nhỏ' : n === 112 ? 'Chữ lớn' : n === 125 ? 'Chữ lớn hơn' : 'Chữ rất lớn', state: (co === n ? 'on' : undefined) as 'on' | undefined })),
          { id: 'lai', title: 'Tải lại trang', image: 'arrow.clockwise' },
        ]}
        style={{ position: 'absolute', left: Math.round(W / 2) - 112, top: Math.max(0, insets.top / 2 - 16) }}>
        <View accessibilityLabel="Cỡ chữ và tải lại trang chat" style={ct.aa}>
          <Text style={{ color: C.text, fontSize: 13, fontWeight: '800' }}>Aa</Text>
        </View>
      </MenuView>
      {/* Mép trái: vuốt sang phải để về; tay nắm "›" chạm cũng về (khi vuốt không ăn). */}
      <View style={{ position: 'absolute', left: 0, top: insets.top + 56, bottom: 120, width: 16 }} {...pan.panHandlers} />
      <Press label="Về Tiến độ phim" onPress={() => (tap(), close())} style={ct.nam}>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>›</Text>
      </Press>
    </Animated.View>
  );
}

const ct = StyleSheet.create({
  bar: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  btn: { height: 34, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 17, backgroundColor: C.card },
  aa: { width: 36, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  nam: { position: 'absolute', left: 0, top: '46%', width: 18, height: 56, borderTopRightRadius: 10, borderBottomRightRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
});
