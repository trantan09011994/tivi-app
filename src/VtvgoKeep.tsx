import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetAll } from './api';
import { backupCookies, keepCookies } from './cookiekeep';
import { READ_SESSION, saveVtvgo, useVtvgo } from './vtvgo';

// Phiên VTVgo sống 24 giờ. Hết hạn mà app đang mở: nạp ngầm trang vtvgo.vn (ô 1x1 không thấy) để chính trang
// tự gia hạn bằng phiên nó giữ, rồi lấy phiên mới. Không gõ gì, không bấm gì trong trang. Tối đa 60 giây mỗi lần.
export function VtvgoKeep() {
  const vg = useVtvgo();
  const [on, setOn] = useState(false);
  useEffect(() => {
    // 4.3: không đợi sát hạn mới gia hạn: mở app (hoặc đang mở) mà lần nạp ngầm trước đã quá 3 giờ thì nạp lại
    // để trang vtvgo.vn tự làm mới phiên khi còn sống. Phiên chỉ sống 24 giờ, để quá hạn thì trang hay đòi đăng nhập lại.
    const check = () => {
      if (!vg.token || AppState.currentState !== 'active') return;
      if (vg.exp < Date.now() + 60e3) return void keepCookies().then(() => setOn(true));
      void AsyncStorage.getItem('vtvgo.keepAt').then((v) => {
        if (Date.now() - (Number(v) || 0) > 3 * 3600e3) void keepCookies().then(() => setOn(true));
      });
    };
    check();
    const sub = AppState.addEventListener('change', check);
    const t = setInterval(check, 10 * 60e3);
    return () => (sub.remove(), clearInterval(t));
  }, [vg.token, vg.exp]);
  useEffect(() => {
    if (!on) return;
    void AsyncStorage.setItem('vtvgo.keepAt', String(Date.now()));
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
            if (typeof t === 'string' && t && saveVtvgo(t)) (forgetAll(), void backupCookies(), setOn(false));
          } catch {}
        }}
      />
    </View>
  );
}
