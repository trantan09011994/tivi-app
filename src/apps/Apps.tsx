import { LinearGradient } from 'expo-linear-gradient';
import { ComponentType, ReactElement, useEffect, useRef, useState } from 'react';
import { Active } from './active';
import { SMOOTH, spring } from '../spring';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import { BidaBai } from '../bida/BidaBai';
import { Camera6s } from '../camera/Camera6s';
import { Browser } from '../browser/Browser';
import { KiemWifi } from '../kiemwifi/KiemWifi';
import { LichViet } from '../lich/LichViet';
import { News } from '../news/News';
import { TaiVideo } from '../taivideo/TaiVideo';
import { Press, Text } from '../ui';
import { C, EdgeBack, TiviBack } from './kit';

// Ngăn ứng dụng (giữ nút bánh răng): các app nhỏ chạy bên trong Xem Tivi.
// Thêm app mới: thêm một dòng vào APPS (tên, màu, biểu tượng, màn hình nhận onBack).
type AppDef = { id: string; name: string; sub: string; colors: [string, string]; icon: () => ReactElement; Screen: ComponentType<{ onBack: () => void }> };
// Chỉ nạp mục Xem phim khi bấm vào, để lỗi của mục này không làm văng phần tivi lúc mở app.
const XemPhimLuoi = (p: { onBack: () => void }) => {
  const { XemPhim } = require('../xemphim/XemPhim') as typeof import('../xemphim/XemPhim');
  return <XemPhim {...p} />;
};

export const APPS: AppDef[] = [
  {
    id: 'bida',
    name: 'Bida Bài',
    sub: 'Ghi bài, điểm',
    colors: ['#2f8a5f', '#14402c'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Circle cx={20} cy={20} r={15} fill="#ffd23f" />
        <Circle cx={20} cy={20} r={7.5} fill="#fff" />
        <SvgText x={20} y={24} fontSize={11} fontWeight="800" fill="#111" textAnchor="middle">9</SvgText>
      </Svg>
    ),
    Screen: BidaBai,
  },
  {
    id: 'tin',
    name: 'Tin tức',
    sub: '10 tin nổi bật',
    colors: ['#d4533f', '#6e1f14'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Rect x={7} y={8} width={22} height={25} rx={3} fill="#fff" />
        <Rect x={11} y={12} width={14} height={7} rx={1.5} fill="#d4533f" />
        <Path d="M11 23h14M11 27h10" stroke="#9aa0a6" strokeWidth={2} strokeLinecap="round" />
        <Path d="M29 14h4v16a3 3 0 01-3 3h-1" stroke="#fff" strokeWidth={2.4} fill="none" />
      </Svg>
    ),
    Screen: News,
  },
  {
    id: 'lich',
    name: 'Lịch Việt',
    sub: 'Âm dương, ngày lễ',
    colors: ['#3a7bd5', '#173a6b'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Rect x={7} y={9} width={26} height={24} rx={4} fill="#fff" />
        <Path d="M7 13a4 4 0 014-4h18a4 4 0 014 4v3H7z" fill="#e5534b" />
        <Path d="M13 6v6M27 6v6" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" />
        <SvgText x={20} y={29.5} fontSize={12} fontWeight="800" fill="#1b1b1b" textAnchor="middle">{String(new Date(Date.now() + 7 * 3600e3).getUTCDate())}</SvgText>
      </Svg>
    ),
    Screen: LichViet,
  },
  {
    id: 'taivideo',
    name: 'Tải Video',
    sub: 'Dán link là tải',
    colors: ['#e8382c', '#8f140c'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Path d="M20 8v17M12.5 18.5L20 26l7.5-7.5" stroke="#fff" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M10 31h20" stroke="#fff" strokeWidth={3.6} strokeLinecap="round" />
      </Svg>
    ),
    Screen: TaiVideo,
  },
  // 4.10.3 anh: "tích hợp app xem camera của 6s ... bấm là tự vào xem theo dõi camera của 6s" (src/camera/Camera6s.tsx)
  {
    id: 'camera',
    name: 'Camera',
    sub: 'Xem camera 6s',
    colors: ['#2fb57c', '#0b4a33'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Rect x={6} y={12} width={21} height={16} rx={4} fill="none" stroke="#fff" strokeWidth={3} />
        <Path d="M27 18l7-4v12l-7-4z" fill="#fff" />
        <Circle cx={12} cy={17} r={2} fill="#ff5b4f" />
      </Svg>
    ),
    Screen: Camera6s,
  },
  // 4.10.2 anh: "Bỏ app claude ra thành 1 app riêng. xóa app claude trong ngăn ứng dụng": Claude là app riêng (app\tien-do-phim, mã com.trantan.tiendophim).
  {
    id: 'web',
    name: 'Trình duyệt',
    sub: 'Không quảng cáo',
    colors: ['#2b6fd6', '#0d2350'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Circle cx={20} cy={20} r={14} fill="none" stroke="#fff" strokeWidth={2.4} />
        <Path d="M6 20h28M20 6c-5 4-5 24 0 28M20 6c5 4 5 24 0 28" stroke="#fff" strokeWidth={2} fill="none" />
        <Path d="M27 25l4 1.6v3c0 2.6-1.7 4.4-4 5.4-2.3-1-4-2.8-4-5.4v-3z" fill="#41d67c" stroke="#0d2350" strokeWidth={1.2} />
      </Svg>
    ),
    Screen: Browser,
  },
  // 4.12 anh: "tạo ứng dụng xem video như app VLC trong ngăn ứng dụng tivi" (src/xemphim, modules/xem-phim)
  {
    id: 'phim',
    name: 'Xem phim',
    sub: 'MKV, MP4, phụ đề',
    colors: ['#ff8a1f', '#6b2f00'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Rect x={6} y={9} width={28} height={22} rx={5} fill="none" stroke="#fff" strokeWidth={3} />
        <Path d="M17 15.500v9l7.500-4.500z" fill="#fff" stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" />
      </Svg>
    ),
    Screen: XemPhimLuoi,
  },
  {
    id: 'wifi',
    name: 'Kiểm Wi-Fi',
    sub: 'Mạng có an toàn',
    colors: ['#1f8f7a', '#0a332d'],
    icon: () => (
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Path d="M6 16a20 20 0 0128 0M11 21.500a13 13 0 0113-3.300" stroke="#fff" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Circle cx={17} cy={29} r={2.6} fill="#fff" />
        <Path d="M28 19l6 2.200v4.300c0 3.600-2.400 6-6 7.500-3.600-1.500-6-3.900-6-7.500v-4.300z" fill="#41d67c" />
        <Path d="M25.400 26l2 2 3.400-3.800" stroke="#06150e" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    ),
    Screen: KiemWifi,
  },
];

// `app`: '' đang ở ngăn, còn lại là id app đang mở. Nút "‹ Tivi" trong app nào cũng về thẳng Xem Tivi.
// 4.2: `start` = mở thẳng một app (vuốt mép giữ ở màn Tivi mở Trình duyệt): app trượt vào từ phải,
// về Tivi thì trượt ra bên phải, cùng 300 ms cho hai chiều, thấy màn Tivi phía sau.
// 4.5: "thoát ra vào lại y nguyên": Trình duyệt và Bida 3D (nạp lại tốn nhất) được GIỮ SỐNG khi về Tivi hay đổi app:
// không gỡ, chỉ đẩy ra ngoài màn + báo `useAppActive()` = false để chúng tạm dừng (video trang, vòng vẽ của Bida).
// Các app nhẹ còn lại vẫn mở mới mỗi lần như trước. Chỉ giữ các app trong KEEP để không tốn RAM.
// 4.7.6: giữ sống cả Claude (Tiến độ phim + trang chat claude.ai), mở lại là hiện liền, không nạp lại trang chat.
// 4.9: Tải Video giữ sống để hàng chờ tìm file (tải cả kênh) chạy tiếp khi về Tivi; ẩn đi thì nó gần như không làm gì.
const KEEP = ['web', 'taivideo']; // 4.7.1: bỏ Bida 3D khỏi ngăn (người dùng 2026-12-23), mã ở E:\5 Github\app\bida-3d vẫn giữ

export function Apps({ onBack, start, shown = true, startN = 0 }: { onBack: () => void; start?: string; shown?: boolean; startN?: number }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [app, setApp] = useState(start ?? '');
  const [direct, setDirect] = useState(!!start);
  const [alive, setAlive] = useState<string[]>(start && KEEP.includes(start) ? [start] : []);
  const v = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);
  const keep = (id: string) => KEEP.includes(id) && setAlive((a) => (a.includes(id) ? a : [...a, id]));
  // Mỗi lần hiện ngăn (lần đầu hay quay lại từ Tivi): vào thẳng app `start`, hoặc hiện ngăn ứng dụng.
  useEffect(() => {
    if (!shown) return;
    leaving.current = false;
    const id = start ?? '';
    setDirect(!!id);
    setApp(id);
    keep(id);
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    v.setValue(0);
    if (id) spring(v, 1).start();
  }, [shown, start, startN]);
  const back = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (!direct) return onBack();
    spring(v, 0, { away: true }).start(() => onBack());
  };
  const open = (id: string) => {
    setApp(id);
    keep(id);
    v.setValue(0);
    spring(v, 1).start();
  };
  const cols = 3;
  const size = Math.floor((width - 32 - 16 * (cols - 1)) / cols);
  const cur = APPS.find((a) => a.id === app);
  const off = { transform: [{ translateX: width * 2 }] };
  const slide = { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] };
  return (
    <View style={[{ flex: 1, backgroundColor: direct || !shown ? 'transparent' : C.bg }, !shown && off]} pointerEvents={shown ? 'auto' : 'none'}>
      {!direct && shown && (
      <Animated.View style={{ flex: 1, paddingTop: insets.top, opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] }}>
        <View style={st.top}><TiviBack onBack={onBack} /></View>
        <View style={{ paddingHorizontal: 16, gap: 4, marginBottom: 22 }}>
          <Text style={st.h1}>Ứng dụng</Text>
          <Text style={[st.sub, { textAlign: 'left' }]}>Tivi tạm dừng khi mở ngăn này, về là phát tiếp. Bản ghi đang chạy vẫn ghi.</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingHorizontal: 16 }}>
          {APPS.map((a) => (
            <Press key={a.id} label={`Mở ${a.name}`} onPress={() => open(a.id)} style={{ width: size, alignItems: 'center', gap: 8 }}>
              <LinearGradient colors={a.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.icon, { width: size * 0.78, height: size * 0.78, borderRadius: size * 0.2 }]}>
                <a.icon />
              </LinearGradient>
              <View style={{ alignItems: 'center' }}>
                <Text style={st.name} numberOfLines={1}>{a.name}</Text>
                <Text style={st.sub} numberOfLines={1}>{a.sub}</Text>
              </View>
            </Press>
          ))}
        </View>
      </Animated.View>
      )}
      {!direct && shown && <EdgeBack onBack={onBack} />}
      {/* App giữ sống: luôn gắn, chỉ app đang mở ở trong màn. */}
      {APPS.filter((a) => alive.includes(a.id)).map((a) => {
        const on = shown && a.id === app;
        return (
          // 4.9: phần trượt luôn gắn với `v`, ẩn/hiện do khung ngoài. Trước đây đổi qua lại hai kiểu dịch chuyển trên cùng một
          // khung: chuyển thẳng giữa hai app giữ sống (menu ở biểu tượng) có thể kẹt ngoài màn, chỉ thấy Tivi.
          <View key={a.id} pointerEvents={on ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: on ? 60 : 1 }, !on && off]}>
            <Animated.View style={[{ flex: 1, backgroundColor: C.bg }, slide]}>
              <Active.Provider value={on}>
                <a.Screen onBack={back} />
              </Active.Provider>
            </Animated.View>
          </View>
        );
      })}
      {cur && !KEEP.includes(cur.id) && shown && (
        <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 60, backgroundColor: C.bg }, slide]}>
          <cur.Screen onBack={back} />
        </Animated.View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  top: { height: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  h1: { fontSize: 32, fontWeight: '800' },
  sub: { fontSize: 12.5, color: C.grey, textAlign: 'center' },
  name: { fontSize: 14, fontWeight: '700' },
  icon: { alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
});
