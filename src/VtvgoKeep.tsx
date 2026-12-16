import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { forgetAll } from './api';
import { READ_SESSION, saveVtvgo, useVtvgo } from './vtvgo';

// Phiên VTVgo sống 24 giờ. Hết hạn mà app đang mở: nạp ngầm trang vtvgo.vn (ô 1x1 không thấy) để chính trang
// tự gia hạn bằng phiên nó giữ, rồi lấy phiên mới. Không gõ gì, không bấm gì trong trang. Tối đa 60 giây mỗi lần.
export function VtvgoKeep() {
  const vg = useVtvgo();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const check = () => {
      if (vg.token && vg.exp < Date.now() + 60e3 && AppState.currentState === 'active') setOn(true);
    };
    check();
    const sub = AppState.addEventListener('change', check);
    const t = setInterval(check, 10 * 60e3);
    return () => (sub.remove(), clearInterval(t));
  }, [vg.token, vg.exp]);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 60e3);
    return () => clearTimeout(t);
  }, [on]);
  if (!on || !vg.token) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }}>
      <WebView
        source={{ uri: 'https://vtvgo.vn/' }}
        injectedJavaScript={READ_SESSION}
        sharedCookiesEnabled
        mediaPlaybackRequiresUserAction
        onMessage={(e) => {
          try {
            const t = JSON.parse(e.nativeEvent.data).vtvgo;
            if (typeof t === 'string' && t && saveVtvgo(t)) (forgetAll(), setOn(false));
          } catch {}
        }}
      />
    </View>
  );
}
