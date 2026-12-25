import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, View } from 'react-native';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkPlan, forgetAll } from './api';
import { backupCookies, keepCookies } from './cookiekeep';
import { goiNow, loadPair, onSession, useGoi, type Pair, READ_SESSION, restoreScript, setGoi, useVtvgo, vtvgoNow, vtvgoPage } from './vtvgo';

// Phiên VTVgo sống 24 giờ. Hết hạn mà app đang mở: nạp ngầm trang vtvgo.vn (ô 1x1 không thấy) để chính trang
// tự gia hạn bằng phiên nó giữ, rồi lấy phiên mới. Không gõ gì, không bấm gì trong trang. Tối đa 60 giây mỗi lần.
export const goiText = (g: { k: string; ten?: string; han?: string; con?: boolean }) =>
  g.k === 'tu-choi'
    ? 'VTVgo không còn nhận phiên đăng nhập trong app nên chỉ cho xem bản miễn phí 720p. Đăng nhập lại là lên 1080p.'
    : g.k === 'khoa'
      ? 'VTVgo có cấp luồng của gói nhưng app không mở được bản 1080p.'
      : g.con
        ? `Tài khoản có gói ${g.ten || 'VTVgo'}${g.han ? ` (hạn ${g.han})` : ''} nhưng VTVgo không cấp luồng 1080p.`
        : g.ten
          ? `Gói ${g.ten} đã hết hạn${g.han ? ` ngày ${g.han}` : ''}. Gia hạn gói trên VTVgo thì kênh lên lại 1080p.`
          : 'Tài khoản đang đăng nhập không có gói VTV GO PLUS. Đăng nhập bằng số điện thoại hay bằng Google có thể là hai tài khoản khác nhau.';

export function VtvgoKeep({ onAcct }: { onAcct: () => void }) {
  const vg = useVtvgo();
  const [on, setOn] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);
  const [page, setPage] = useState(vtvgoPage.get());
  useEffect(() => vtvgoPage.sub(setPage), []);
  // 4.9.2: mỗi khi có phiên (mở app, vừa gia hạn) thì hỏi máy chủ xem phiên và gói có thật sự cho 1080p không. Máy chủ từ chối phiên
  // dù giờ hết hạn chưa tới: nạp ngầm trang vtvgo.vn cho trang tự gia hạn, 40 giây sau vẫn không được thì báo người xem (App.tsx).
  const goi = useGoi();
  const [tell, setTell] = useState(false);
  const tried = useRef(0);
  const heard = useRef(false);
  const fails = useRef(0);
  useEffect(() => {
    if (!vg.token || vg.exp < Date.now() + 60e3) return;
    const t = setTimeout(() => void checkPlan(), 6000);
    return () => clearTimeout(t);
  }, [vg.token, vg.exp]);
  useEffect(() => {
    if (!['tu-choi', 'khong', 'khoa'].includes(goi.k) || !vg.token) return setTell(false);
    if (goi.k === 'tu-choi' && Date.now() - tried.current > 30 * 60e3) {
      tried.current = Date.now();
      void keepCookies().then(loadPair).then((p) => (setPair(p), setOn(true)));
    }
    // 40 giây sau hỏi lại lần nữa, máy chủ vẫn trả lời y như vậy mới báo: lỗi tạm hay mất mạng (kết quả 'loi') thì im.
    const k = goi.k;
    let live = true;
    const t = setTimeout(() => {
      const again = vtvgoNow() ? checkPlan() : Promise.resolve(goiNow());
      void again.then((g) => live && g.k === k && setTell(true));
    }, 40e3);
    return () => ((live = false), clearTimeout(t));
  }, [goi.k, vg.token]);
  useEffect(() => {
    if (!tell || page || AppState.currentState !== 'active') return;
    // mỗi lý do báo nhiều nhất một lần một ngày
    void AsyncStorage.getItem('vtvgo.nhac').then((v) => {
      const [k, at] = (v ?? '').split('|');
      const g = goiNow();
      if ((k === g.k && Date.now() - Number(at) < 24 * 3600e3) || !['tu-choi', 'khong', 'khoa'].includes(g.k)) return;
      void AsyncStorage.setItem('vtvgo.nhac', `${g.k}|${Date.now()}`);
      Alert.alert('Kênh VTV đang là 720p', goiText(g), [
        { text: 'Để sau', style: 'cancel' },
        { text: g.k === 'tu-choi' ? 'Đăng nhập lại' : 'Xem tài khoản', onPress: onAcct },
      ]);
    });
  }, [tell, page]);
  useEffect(() => {
    // 4.3: không đợi sát hạn mới gia hạn: mở app (hoặc đang mở) mà lần nạp ngầm trước đã quá 3 giờ thì nạp lại
    // để trang vtvgo.vn tự làm mới phiên khi còn sống. Phiên chỉ sống 24 giờ, để quá hạn thì trang hay đòi đăng nhập lại.
    const check = () => {
      if (!vg.token || AppState.currentState !== 'active') return;
      const mo = () => void keepCookies().then(loadPair).then((p) => (setPair(p), setOn(true)));
      if (vg.exp < Date.now() + 60e3) return mo();
      void AsyncStorage.getItem('vtvgo.keepAt').then((v) => {
        if (Date.now() - (Number(v) || 0) > 3 * 3600e3) mo();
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
    heard.current = false;
    const t = setTimeout(() => {
      setOn(false);
      // trang đã chạy (có mạng) mà phiên hết hạn vẫn không gia hạn được 2 lượt liền (cách nhau 10 phút): phải đăng nhập lại.
      // Một lượt thì chưa kết luận, có thể máy chủ VTVgo lỗi tạm. App không xóa phiên trong mọi trường hợp này.
      if (vtvgoNow()) fails.current = 0;
      else if (heard.current && ++fails.current >= 2) setGoi({ k: 'tu-choi' });
    }, 60e3);
    return () => clearTimeout(t);
  }, [on]);
  if (!on || page || !vg.token) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }}>
      <WebView
        source={{ uri: 'https://vtvgo.vn/' }}
        injectedJavaScriptBeforeContentLoaded={restoreScript(pair)}
        injectedJavaScript={READ_SESSION}
        mediaPlaybackRequiresUserAction
        onMessage={(e) => {
          heard.current = true;
          // có phiên mới vẫn để trang mở thêm 6 giây cho nó ghi xong mã gia hạn xuống máy rồi mới đóng
          if (onSession(e.nativeEvent.data)) (forgetAll(), void backupCookies(), setTimeout(() => setOn(false), 6000));
        }}
      />
    </View>
  );
}
