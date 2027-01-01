import { BlurView } from 'expo-blur';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, Image, Modal, PanResponder, ScrollView, Share, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useManHinh } from '../manhinh';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useGlass } from '../glass';
import { SMOOTH, SNAPPY, spring } from '../spring';
import { Press, Text } from '../ui';
import { clearDone, download, Kind, Media, noDownload, pause, remove, resume, size, useJobs } from './dl';
import { LISTS } from './rules';
import { stepZoom } from './store';
import { ENGINES, forget, forgetOne, hostOf, packs, refresh, setAllow, setB, useB, Visit } from './store';

// Các phần phụ của Trình duyệt: biểu tượng, kính, Lịch sử, bảng aA của trang, Cài đặt.
export const GREY = '#8a8f94';
export const ACC = '#4a99ff';

export const Ico = ({ d, size = 22, color = '#fff', on = true }: { d: string; size?: number; color?: string; on?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={d} stroke={on ? color : 'rgba(255,255,255,0.28)'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);
export const I = {
  back: 'M15 5l-7 7 7 7',
  fwd: 'M9 5l7 7-7 7',
  share: 'M12 3v12M7.5 7.5L12 3l4.5 4.5M5 11v8a2 2 0 002 2h10a2 2 0 002-2v-8',
  book: 'M5 4h10a3 3 0 013 3v13l-4-2.5L10 20l-5-3z',
  reload: 'M20 11a8 8 0 10-2.3 5.7M20 5v6h-6',
  stop: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  clock: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  desk: 'M3 5h18v11H3zM8 20h8M12 16v4',
  phone: 'M8 3h8a1 1 0 011 1v16a1 1 0 01-1 1H8a1 1 0 01-1-1V4a1 1 0 011-1zM11 18h2',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  tv: 'M4 6h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1zM8 21h8M9 3l3 3 3-3',
  down: 'M12 3v12M7.5 10.5L12 15l4.5-4.5M5 19h14',
  chUp: 'M6 15l6-6 6 6',
  chDown: 'M6 9l6 6 6-6',
  reader: 'M4 5h16M4 9h16M4 13h10M4 17h13',
  lang: 'M3 5h10M8 3v2M5 5c0 4 3 7 7 8M11 5c-1 4-4 7-7 8M13 21l4-10 4 10M14.5 17h5',
  gear: 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
};
export const Shield = ({ on, size = 15 }: { on: boolean; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" fill={on ? '#41d67c' : 'none'} stroke={on ? '#41d67c' : GREY} strokeWidth={2} />
  </Svg>
);
export function Glass({ style, children, r = 22 }: { style?: object; children: ReactNode; r?: number }) {
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.72)' }]} />
      {children}
    </View>
  );
}
function Screen({ title, close, top, children, right }: { title: string; close: () => void; top: number; children: ReactNode; right?: ReactNode }) {
  const deep = useGlass();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', paddingTop: top, zIndex: 40 }]}>
      {/* 4.0: chủ đề iOS 26 vào sâu Trình duyệt: nền đen có ánh sáng mờ phía trên, nút Xong dạng viên kính. */}
      {deep && <LinearGradient pointerEvents="none" colors={['rgba(80,90,110,0.22)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 260 }} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 }}>
        <Text style={{ flex: 1, fontSize: deep ? 28 : 20, fontWeight: '700' }}>{title}</Text>
        {right}
        <Press label="Xong" onPress={close} style={deep ? [st.chip, { height: 40, borderRadius: 20, paddingHorizontal: 18 }, DEEP.pill] : { padding: 8 }}><Text style={{ color: ACC, fontWeight: '600', fontSize: 17 }}>Xong</Text></Press>
      </View>
      {children}
    </View>
  );
}

// 4.12.4 anh (video Safari): lịch sử chia theo buổi: "Sáng nay", "Tối Thứ Năm", "Chiều 20/12".
const THU = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const day = (t: number) => {
  const d = new Date(t);
  const k = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const h = d.getHours();
  const buoi = h < 12 ? 'Sáng' : h < 18 ? 'Chiều' : 'Tối';
  const now = new Date();
  const y = new Date(Date.now() - 864e5);
  if (k(d) === k(now)) return `${buoi} nay`;
  if (k(d) === k(y)) return `${buoi} hôm qua`;
  if (Date.now() - t < 6 * 864e5) return `${buoi} ${THU[d.getDay()]}`;
  return `${buoi} ${d.getDate()}/${d.getMonth() + 1}${d.getFullYear() === now.getFullYear() ? '' : '/' + d.getFullYear()}`;
};
const hm = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 4.2: ô chữ cái màu thay biểu tượng trang (dùng chung cho thẻ tab, dấu trang, lịch sử).
const TILES = ['#1e6fd9', '#d93025', '#188038', '#a142f4', '#e37400', '#12b5cb', '#c5221f', '#5f6368'];
export const tile = (u: string) => TILES[[...hostOf(u)].reduce((n, c) => n + c.charCodeAt(0), 0) % TILES.length];
export const Fav = ({ url, title, size: z = 30 }: { url: string; title?: string; size?: number }) => (
  <View style={{ width: z, height: z, borderRadius: z * 0.24, backgroundColor: tile(url), alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontSize: z * 0.5, fontWeight: '700' }}>{(hostOf(url).replace(/^(www|m)\./, '')[0] || title?.[0] || '•').toUpperCase()}</Text>
  </View>
);

// 4.2: dòng vuốt sang trái để hiện nút Xóa đỏ (như Safari); vuốt hẳn qua là xóa luôn.
function SwipeRow({ children, onDelete, onPress, label, bg = '#1c1c1e' }: { children: ReactNode; onDelete: () => void; onPress: () => void; label: string; bg?: string }) {
  const x = useRef(new Animated.Value(0)).current;
  const at = useRef(0);
  const { width } = useManHinh();
  const snap = (v: number) => {
    at.current = v;
    spring(x, v, { cfg: SNAPPY }).start();
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, at.current + g.dx)),
      onPanResponderRelease: (_, g) => {
        const v = at.current + g.dx;
        if (v < -width * 0.55) {
          spring(x, -width, { velocity: g.vx, cfg: SNAPPY, away: true }).start(() => onDelete());
        } else snap(v < -40 ? -84 : 0);
      },
      onPanResponderTerminate: () => snap(0),
    }),
  ).current;
  return (
    <View style={{ overflow: 'hidden' }}>
      <Press label={`Xóa ${label}`} onPress={onDelete} style={HS.del}><Text style={{ fontSize: 16, fontWeight: '600' }}>Xóa</Text></Press>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }], backgroundColor: bg }}>
        <Press label={label} onPress={() => (at.current < 0 ? snap(0) : onPress())} style={HS.row}>{children}</Press>
      </Animated.View>
    </View>
  );
}

let lastSide: 'mark' | 'hist' = 'hist';
const BookI = 'M12 6.3C9.8 4.6 6.5 4 2.8 4.4v14.8c3.7-.4 7 .2 9.2 1.9 2.2-1.7 5.5-2.3 9.2-1.9V4.4C17.5 4 14.2 4.6 12 6.3zM12 6.3V21';

// 4.2: Dấu trang và Lịch sử kiểu Safari: tấm trượt lên từ dưới, chọn bằng hai biểu tượng trên cùng,
// lịch sử có ô tìm, nhóm theo ngày, vuốt trái để xóa, nút Xóa góc dưới; dấu trang có nút Sửa.
// 4.4.3: tấm kéo lên GỐC của iOS (UIKit pageSheet): trượt lên, kéo xuống để đóng có độ nảy và lực vuốt y như app iPhone,
// màn phía sau thu nhỏ lùi vào như Safari. Giữ nội dung tới khi tấm trượt xuống xong (không trắng lúc đóng).
export function NativeSheet({ open, close, children }: { open: boolean; close: () => void; children: ReactNode }) {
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

// tấm Xóa lịch sử: lò xo tới hạn, không nảy (~0,35 giây như Safari)
const HOI = { stiffness: 260, damping: 32.2, overshootClamping: true };
export function History({ close, open, top, bottom, native, tabCount = 0, onCloseAll }: { close: () => void; open: (url: string) => void; top: number; bottom: number; native?: boolean; tabCount?: number; onCloseAll?: () => void }) {
  const b = useB();
  const { height } = useManHinh();
  const [side, setSide] = useState(lastSide);
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState(false);
  const [edit, setEdit] = useState(false);
  // 4.12.4: buổi đang mở (như Safari: buổi mới nhất mở sẵn, các buổi khác bấm để mở)
  const [mo, setMo] = useState<Record<string, boolean>>({});
  const [khoang, setKhoang] = useState(0);
  const [dongTab, setDongTab] = useState(true);
  const y = useRef(new Animated.Value(height)).current;
  // 4.12.8 anh: "tag xoá lịch sử mở lên giống safari hơn": như Safari, Xóa lịch sử là một tấm riêng trượt từ đáy lên, cao hơn
  // tấm Lịch sử (đè lên nó), đóng thì trượt xuống, lộ lại tấm Lịch sử phía sau.
  const ay = useRef(new Animated.Value(height)).current;
  const dangXoa = useRef(false);
  const moHoi = () => {
    dangXoa.current = false;
    setAsk(true);
    ay.setValue(height);
    spring(ay, 0, { cfg: HOI }).start();
  };
  // Đo từng khung video Safari anh quay: mở = trượt lên nhanh rồi chậm dần, không nảy, ~0,35 giây; đóng = khởi đầu chậm rồi
  // rơi nhanh xuống đáy, ~0,3 giây. Tấm Lịch sử phía sau đứng yên.
  const dongHoi = (then?: () => void) => {
    ay.stopAnimation();
    Animated.timing(ay, { toValue: height, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => (setAsk(false), then?.()));
  };
  const keoHoi = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => ay.setValue(g.dy > 0 ? g.dy : g.dy * 0.15),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 120 || g.vy > 0.9) spring(ay, height, { velocity: g.vy, cfg: SNAPPY, away: true }).start(() => setAsk(false));
        else spring(ay, 0, { velocity: g.vy, cfg: HOI }).start();
      },
      onPanResponderTerminate: () => spring(ay, 0, { cfg: HOI }).start(),
    }),
  ).current;
  useEffect(() => {
    if (native) y.setValue(0);
    else spring(y, 0).start();
  }, []);
  // 4.3: kéo tấm xuống để đóng như iOS (kéo từ phần đầu tấm); thả nhẹ thì bật về.
  const drag = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => y.setValue(g.dy > 0 ? g.dy : g.dy * 0.15),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 140 || g.vy > 0.9) spring(y, height, { velocity: g.vy, cfg: SNAPPY, away: true }).start(() => close());
        else spring(y, 0, { velocity: g.vy }).start();
      },
      onPanResponderTerminate: () => spring(y, 0).start(),
    }),
  ).current;
  const shut = (then?: () => void) => {
    if (native) return void (then ?? close)();
    spring(y, height, { cfg: SNAPPY, away: true }).start(() => (then ?? close)());
  };
  const pick = (v: 'mark' | 'hist') => {
    lastSide = v;
    setSide(v);
    setAsk(false);
    setEdit(false);
  };
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (k ? b.hist.filter((v) => v.title.toLowerCase().includes(k) || v.url.toLowerCase().includes(k)) : b.hist).slice(0, 400);
  }, [b.hist, q]);
  const groups: [string, Visit[]][] = [];
  for (const v of list) {
    const g = day(v.at);
    if (groups[groups.length - 1]?.[0] !== g) groups.push([g, []]);
    groups[groups.length - 1][1].push(v);
  }
  const start = (n: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime() - n * 864e5;
  };
  const RANGES: [string, number][] = [
    ['Giờ vừa qua', Date.now() - 3600e3],
    ['Hôm nay', start(0)],
    ['Hôm nay và hôm qua', start(1)],
    ['Tất cả lịch sử', 0],
  ];
  const go = (url: string) => shut(() => open(url));
  const sheetTop = top + 8;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 40 }]}>
      {!native && (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: y.interpolate({ inputRange: [0, height], outputRange: [0.5, 0] }) }]}>
          <Press label="Đóng" onPress={() => shut()} style={{ flex: 1 }}><View /></Press>
        </Animated.View>
      )}
      <Animated.View style={[HS.sheet, native ? { top: 0 } : { top: sheetTop, transform: [{ translateY: y }] }]}>
        <View {...(native ? {} : drag.panHandlers)}>
        {/* 4.12.5 anh: "tìm ảnh safari làm giống": tấm Lịch sử chép theo Safari iOS (ảnh trong video anh quay):
            không thanh kéo, tiêu đề + Xong, dải nút mảnh kín bề ngang, lịch sử theo buổi trong khung bo tròn, dưới đáy Sửa / Xóa. */}
        <View style={HS.head}>
          <View style={{ width: 70 }} />
          <Text style={{ fontSize: 17, fontWeight: '600' }}>{side === 'mark' ? 'Dấu trang' : 'Lịch sử'}</Text>
          <Press label="Xong" onPress={() => shut()} style={{ width: 70, alignItems: 'flex-end', paddingRight: 4 }}><Text style={{ color: '#0a84ff', fontWeight: '600', fontSize: 17 }}>Xong</Text></Press>
        </View>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
          <View style={[HS.seg, { alignSelf: 'stretch' }]}>
            {([['mark', BookI, 'Dấu trang'], ['hist', I.clock, 'Lịch sử']] as const).map(([k, d, n]) => (
              <Press key={k} label={n} onPress={() => pick(k)} style={[HS.segI, { flex: 1 }, side === k && HS.segOn]}>
                <Svg width={21} height={21} viewBox="0 0 24 24"><Path d={d} stroke={side === k ? '#fff' : '#c7c7cc'} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
              </Press>
            ))}
          </View>
        </View>
        </View>
        {side === 'hist' && b.hist.length > 30 && (
          <View style={[st.find, { marginHorizontal: 16, marginBottom: 6, height: 38, borderRadius: 10, backgroundColor: 'rgba(118,118,128,0.24)' }]}>
            <Ico d={I.search} size={16} color={GREY} />
            <TextInput value={q} onChangeText={setQ} placeholder="Tìm kiếm lịch sử" placeholderTextColor="#8e8e93" autoCapitalize="none" autoCorrect={false} style={{ flex: 1, color: '#fff', fontSize: 17 }} />
          </View>
        )}
        <ScrollView alwaysBounceVertical style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {side === 'mark' && (
            <>
              {!b.marks.length && <Text style={[st.note, { textAlign: 'center', marginTop: 40, fontSize: 15 }]}>Chưa có dấu trang. Giữ nút quyển sách hoặc vào aA để thêm.</Text>}
              {b.marks.map((m) => (
                <View key={m.url} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {edit && (
                    <Press label={`Bỏ dấu trang ${m.title}`} onPress={() => setB({ marks: b.marks.filter((x) => x.url !== m.url) })} style={{ paddingLeft: 16, paddingRight: 4 }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#ff453a', alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 11, height: 2, backgroundColor: '#fff' }} /></View>
                    </Press>
                  )}
                  <View style={{ flex: 1 }}>
                    <SwipeRow label={m.title} onPress={() => (edit ? undefined : go(m.url))} onDelete={() => setB({ marks: b.marks.filter((x) => x.url !== m.url) })}>
                      <Fav url={m.url} title={m.title} />
                      <View style={HS.txt}>
                        <Text numberOfLines={1} style={{ fontSize: 17 }}>{m.title}</Text>
                        <Text numberOfLines={1} style={{ color: '#8e8e93', fontSize: 13 }}>{hostOf(m.url)}</Text>
                      </View>
                    </SwipeRow>
                  </View>
                </View>
              ))}
            </>
          )}
          {side === 'hist' && (
            <>
              {!list.length && <Text style={[st.note, { textAlign: 'center', marginTop: 40, fontSize: 15 }]}>{q ? 'Không có trang nào khớp' : 'Chưa có lịch sử. Tab riêng tư không ghi lịch sử.'}</Text>}
              {groups.map(([g, vs], gi) => {
                const on = q ? true : mo[g] ?? gi === 0;
                return (
                <View key={g}>
                  <Press label={`${on ? 'Gập' : 'Mở'} ${g}`} onPress={() => setMo((m) => ({ ...m, [g]: !on }))} style={HS.dayRow}>
                    <Text style={HS.day}>{g}</Text>
                    <Svg width={22} height={22} viewBox="0 0 24 24" style={{ marginRight: 20, transform: [{ rotate: on ? '90deg' : '0deg' }] }}><Path d="M9 5l7 7-7 7" stroke="#0a84ff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
                  </Press>
                  {on && <View style={HS.card}>{vs.map((v, vi) => (
                    <SwipeRow key={`${v.url}${v.at}`} bg="#2c2c2e" label={v.title} onPress={() => go(v.url)} onDelete={() => forgetOne(v)}>
                      <Fav url={v.url} title={v.title} />
                      <View style={[HS.txt, { paddingRight: edit ? 56 : 16 }, vi === vs.length - 1 && { borderBottomWidth: 0 }]}>
                        <Text numberOfLines={1} style={{ fontSize: 17 }}>{v.title || hostOf(v.url)}</Text>
                        <Text numberOfLines={1} style={{ color: '#8e8e93', fontSize: 13 }}>{hostOf(v.url)} · {hm(v.at)}</Text>
                      </View>
                      {/* 4.10.4 anh: nút xóa từng trang ngay bên phải dòng (vuốt trái vẫn xóa được). */}
                      {edit && (
                        <Press label={`Xóa ${v.title || hostOf(v.url)} khỏi lịch sử`} onPress={() => forgetOne(v)} style={HS.x}>
                          <View style={[HS.xIn, { backgroundColor: '#ff453a' }]}><View style={{ width: 11, height: 2, backgroundColor: '#fff' }} /></View>
                        </Press>
                      )}
                    </SwipeRow>
                  ))}</View>}
                </View>
                );
              })}
            </>
          )}
        </ScrollView>
        <View style={[HS.foot, { paddingBottom: Math.max(bottom, 12) }]}>
          {/* như Safari: Sửa bên trái (hiện nút xóa từng dòng), Xóa đỏ bên phải */}
          {side === 'hist' ? (
            <Press label={edit ? 'Xong sửa' : 'Sửa lịch sử'} onPress={() => setEdit(!edit)} style={{ padding: 6 }}><Text style={{ color: '#0a84ff', fontSize: 17, fontWeight: edit ? '600' : '400' }}>{edit ? 'Xong' : 'Sửa'}</Text></Press>
          ) : <View />}
          {side === 'hist' && (
            <Press label="Xóa lịch sử" onPress={() => (ask ? dongHoi() : b.hist.length ? moHoi() : undefined)} style={{ padding: 6 }}><Text style={{ color: b.hist.length ? '#ff453a' : '#555', fontSize: 17 }}>Xóa</Text></Press>
          )}
          {side === 'mark' && !!b.marks.length && (
            <Press label={edit ? 'Xong sửa' : 'Sửa dấu trang'} onPress={() => setEdit(!edit)} style={{ padding: 6 }}><Text style={{ color: '#0a84ff', fontSize: 17, fontWeight: edit ? '600' : '400' }}>{edit ? 'Xong' : 'Sửa'}</Text></Press>
          )}
        </View>
      </Animated.View>
      {ask && side === 'hist' && (
        <Animated.View style={[HS.sheet, { top: Math.round(height * 0.33), zIndex: 6, transform: [{ translateY: ay }] }]}>
          <View {...keoHoi.panHandlers} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 6 }}>
            <Text style={{ flex: 1, fontSize: 20, fontWeight: '700' }}>Xóa lịch sử</Text>
            <Press label="Đóng" onPress={() => dongHoi()} style={HS.xIn}><Ico d={I.stop} size={10} color="#c7c7cc" /></Press>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: Math.max(bottom, 12) + 10 }}>
            <Text style={[HS.cap, { marginTop: 24 }]}>XÓA KHUNG THỜI GIAN</Text>
            <View style={HS.grp}>
              {RANGES.map(([n], i) => (
                <Press key={n} label={n} onPress={() => setKhoang(i)} style={[HS.optRow, i > 0 && HS.optSep]}>
                  <Text style={{ flex: 1, fontSize: 17 }}>{n}</Text>
                  {khoang === i && <Text style={{ color: '#0a84ff', fontSize: 18, fontWeight: '700' }}>✓</Text>}
                </Press>
              ))}
            </View>
            {!!onCloseAll && tabCount > 0 && (
              <>
                <Text style={[HS.cap, { marginTop: 26 }]}>CÁC TÙY CHỌN BỔ SUNG</Text>
                <View style={[HS.grp, HS.optRow]}>
                  <Text style={{ flex: 1, fontSize: 17 }}>Đóng tất cả tab</Text>
                  <Switch value={dongTab} onValueChange={setDongTab} />
                </View>
                <Text style={{ color: '#8e8e93', fontSize: 13, marginHorizontal: 32, marginTop: 7 }}>{dongTab ? `Tác vụ này sẽ đóng ${tabCount} tab của bạn.` : 'Các tab đang mở được giữ nguyên.'}</Text>
              </>
            )}
            <Press
              label="Xóa lịch sử"
              onPress={() => {
                // bấm hai lần liền lúc tấm đang trượt xuống: chỉ xóa và đóng tab một lần
                if (dangXoa.current) return;
                dangXoa.current = true;
                forget(RANGES[khoang][1]);
                const dong = !!onCloseAll && dongTab && tabCount > 0;
                dongHoi(dong ? () => shut(onCloseAll) : undefined);
              }}
              style={{ marginHorizontal: 16, marginTop: 24, height: 50, borderRadius: 12, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 17, fontWeight: '600' }}>Xóa lịch sử</Text>
            </Press>
          </ScrollView>
        </Animated.View>
      )}
    </View>
  );
}
const HS = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#1c1c1e', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  grab: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 16 },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(118,118,128,0.24)', borderRadius: 9, padding: 2 },
  segI: { width: 72, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#636366' },
  title: { fontSize: 30, fontWeight: '700', marginHorizontal: 16, marginTop: 12, marginBottom: 10 },
  day: { fontSize: 21, fontWeight: '700', marginHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, height: 60 },
  txt: { flex: 1, height: 60, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(84,84,88,0.65)', paddingRight: 16 },
  x: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 52, alignItems: 'center', justifyContent: 'center' },
  xIn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#3a3a3c', alignItems: 'center', justifyContent: 'center' },
  del: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 84, backgroundColor: '#ff453a', alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(84,84,88,0.65)', backgroundColor: '#242426' },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 },
  card: { marginHorizontal: 20, backgroundColor: '#2c2c2e', borderRadius: 12, overflow: 'hidden', marginBottom: 6 },
  cap: { color: '#8e8e93', fontSize: 13, marginHorizontal: 32, marginTop: 4, marginBottom: 7 },
  grp: { marginHorizontal: 16, backgroundColor: '#2c2c2e', borderRadius: 12, overflow: 'hidden' },
  optRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 16 },
  optSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(84,84,88,0.65)' },
  askRow: { height: 56, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(84,84,88,0.65)' },
});

// Bảng aA của trang (như Safari): cỡ chữ, bản máy tính, tắt chặn cho trang này, dấu trang, lịch sử.
export function PageMenu({ url, desk, priv, close, onDesk, onHistory, onMark, onExit, onMedia, onSettings, onFind, onReader, onTranslate, reading, translated, marked, bottom }: { url: string; desk: boolean; priv: boolean; close: () => void; onDesk: () => void; onHistory: () => void; onMark: () => void; onExit: () => void; onMedia: () => void; onSettings: () => void; onFind: () => void; onReader: () => void; onTranslate: () => void; reading: boolean; translated: boolean; marked: boolean; bottom: number }) {
  const b = useB();
  const h = hostOf(url);
  const off = b.allow.includes(h);
  const z = (d: number) => stepZoom(url, d > 0 ? 1 : -1);
  const zNow = b.zooms?.[h] ?? b.zoom;
  const deep = useGlass();
  return (
    <Press label="Đóng bảng" onPress={close} style={[StyleSheet.absoluteFill, { zIndex: 30, justifyContent: 'flex-end' }]}>
      {/* 4.1: menu aA gọn kiểu Safari: thẻ nhỏ bám trên nút aA, hàng cỡ chữ, rồi các mục một dòng (cao 44). */}
      <Rise>
      <Glass r={20} style={{ marginLeft: 10, marginBottom: bottom + 112, width: 330, paddingHorizontal: 14, paddingVertical: 6 }}>
        <View style={[st.mline, st.msep]}>
          <Press label="Chữ nhỏ hơn" onPress={() => z(-10)} style={st.mz}><Text style={{ fontSize: 15 }}>A</Text></Press>
          <Text style={{ flex: 1, textAlign: 'center', fontSize: 17 }}>{zNow}%</Text>
          <Press label="Chữ lớn hơn" onPress={() => z(10)} style={st.mz}><Text style={{ fontSize: 21 }}>A</Text></Press>
        </View>
        <Press label={marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'} onPress={onMark} style={[st.mline, st.msep]}>
          <Ico d={I.book} size={20} color={marked ? ACC : '#fff'} />
          <Text style={st.mt}>{marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'}</Text>
        </Press>
        {/* 4.4.4: Tìm trên trang như Safari. */}
        <Press label="Tìm trên trang" onPress={onFind} style={[st.mline, st.msep]}>
          <Ico d={I.search} size={20} />
          <Text style={st.mt}>Tìm trên trang</Text>
        </Press>
        {/* 4.10.4 anh: Chế độ đọc (chỉ chữ và ảnh, bỏ quảng cáo) và Dịch trang sang tiếng Việt (bản dịch của Google). */}
        <Press label={reading ? 'Thoát chế độ đọc' : 'Chế độ đọc'} onPress={onReader} style={[st.mline, st.msep]}>
          <Ico d={I.reader} size={20} color={reading ? ACC : '#fff'} />
          <Text style={st.mt}>{reading ? 'Thoát chế độ đọc' : 'Chế độ đọc'}</Text>
        </Press>
        <Press label={translated ? 'Xem bản gốc' : 'Dịch sang tiếng Việt'} onPress={onTranslate} style={[st.mline, st.msep]}>
          <Ico d={I.lang} size={20} color={translated ? ACC : '#fff'} />
          <Text style={st.mt}>{translated ? 'Xem bản gốc' : 'Dịch sang tiếng Việt'}</Text>
        </Press>
        <Press label={desk ? 'Xem bản di động' : 'Xem bản máy tính'} onPress={onDesk} style={[st.mline, st.msep]}>
          <Ico d={desk ? I.phone : I.desk} size={20} />
          <Text style={st.mt}>{desk ? 'Xem bản di động' : 'Xem bản máy tính'}</Text>
        </Press>
        {b.block && !!h && (
          <View style={[st.mline, st.msep]}>
            <Shield on={!off} size={20} />
            <Text style={st.mt} numberOfLines={1}>Chặn QC trang này</Text>
            <Switch value={!off} onValueChange={(v) => setAllow(h, !v)} />
          </View>
        )}
        <Press label="Cài đặt trình duyệt" onPress={onSettings} style={st.mline}>
          <Ico d={I.gear} size={20} />
          <Text style={st.mt}>Cài đặt</Text>
          {priv && <Text style={{ fontSize: 14, color: GREY }}>Riêng tư</Text>}
        </Press>
      </Glass>
      </Rise>
    </Press>
  );
}

// Hiện ra kiểu bảng iOS: lò xo phóng từ dưới lên (chạy bằng luồng đồ họa, không qua JS).
export function Rise({ children, from = 0.92, fill }: { children: ReactNode; from?: number; fill?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    spring(v, 1, { cfg: SNAPPY }).start();
  }, []);
  return (
    <Animated.View style={{ flex: fill ? 1 : undefined, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }}>
      {children}
    </Animated.View>
  );
}

function Seg<T extends string | number>({ v, items, set }: { v: T; items: [T, string][]; set: (x: T) => void }) {
  const deep = useGlass();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(([k, n]) => (
        <Press key={String(k)} label={n} onPress={() => set(k)} style={[st.chip, deep && DEEP.pill, v === k && st.chipOn]}><Text style={{ fontSize: 15 }} numberOfLines={1}>{n}</Text></Press>
      ))}
    </View>
  );
}

// Một dòng cài đặt kiểu iOS: tên, mô tả 1 dòng, bên phải là công tắc hoặc chữ.
// 4.1: Cài đặt rõ màu hơn: mỗi mục có ô biểu tượng màu đậm kiểu iOS, tên trắng sáng, mô tả và tiêu đề nhóm sáng hơn.
const C = { blue: '#0a84ff', orange: '#ff9f0a', red: '#ff453a', green: '#30d158', purple: '#bf5af2', teal: '#40c8e0', indigo: '#5e5ce6', grey: '#8e8e93', pink: '#ff375f' };
const ROW_ICON: Record<string, [string, string]> = {
  'Công cụ tìm kiếm': [I.search, C.blue],
  'Gợi ý khi gõ': [I.clock, C.indigo],
  'Tab mới mở ra': [I.plus, C.blue],
  'Giữ các tab khi mở lại': [I.book, C.teal],
  'Link mở app khác': [I.share, C.purple],
  'Tự đóng tab': [I.stop, C.grey],
  'Số tab giữ sống': [I.phone, C.green],
  'Chặn quảng cáo': [I.stop, C.red],
  'Danh sách chặn': [I.book, C.orange],
  'Chặn cửa sổ bật lên': [I.desk, C.pink],
  'Cỡ chữ mặc định': [I.search, C.indigo],
  'Trang máy tính cho mọi trang': [I.desk, C.blue],
  'Tự phát video': [I.tv, C.orange],
  'Lưu ảnh và video vào': [I.down, C.green],
  'Hỏi trước khi tải': [I.down, C.orange],
  'Mục đã tải': [I.down, C.blue],
  'Cập nhật danh sách ngay': [I.reload, C.teal],
  'Xóa lịch sử và dữ liệu trang web': [I.trash, C.red],
};
function RowIco({ t }: { t: string }) {
  const x = ROW_ICON[t];
  if (!x) return null;
  return (
    <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: x[1], alignItems: 'center', justifyContent: 'center' }}>
      <Ico d={x[0]} size={19} />
    </View>
  );
}
function Row({ t, d, v, set, right, onPress, last }: { t: string; d?: string; v?: boolean; set?: (x: boolean) => void; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const body = (
    <View style={[st.srow, !last && st.sep]}>
      <RowIco t={t} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 19, color: '#fff' }} numberOfLines={2}>{t}</Text>
        {!!d && <Text style={st.note2} numberOfLines={3}>{d}</Text>}
      </View>
      {set ? <Switch value={!!v} onValueChange={set} /> : right}
    </View>
  );
  return onPress ? <Press label={t} onPress={onPress}>{body}</Press> : body;
}
// Chọn một trong vài giá trị, hiện dưới dòng tên.
function Pick<T extends string | number>({ t, d, v, items, set, last }: { t: string; d?: string; v: T; items: [T, string][]; set: (x: T) => void; last?: boolean }) {
  return (
    <View style={[{ paddingVertical: 10, gap: 8 }, !last && st.sep]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <RowIco t={t} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 19, color: '#fff' }}>{t}</Text>
          {!!d && <Text style={st.note2}>{d}</Text>}
        </View>
      </View>
      <Seg v={v} items={items} set={set} />
    </View>
  );
}
function Sec({ h, children, foot }: { h: string; children: ReactNode; foot?: string }) {
  const deep = useGlass();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[st.h, { fontSize: 15, color: '#a0a0a5', fontWeight: '600' }]}>{h.toUpperCase()}</Text>
      <View style={[st.group2, deep && DEEP.group]}>
        {deep && <View pointerEvents="none" style={DEEP.shine} />}
        {children}
      </View>
      {!!foot && <Text style={[st.note2, { marginHorizontal: 8 }]}>{foot}</Text>}
    </View>
  );
}

// Cài đặt Trình duyệt (3.4): chia nhóm như Cài đặt › Safari, mỗi mục có mô tả ngắn.
export function Settings({ close, top, bottom, clearData, onDownloads }: { close: () => void; top: number; bottom: number; clearData: () => void; onDownloads: () => void }) {
  const b = useB();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [lists, setLists] = useState(false);
  const upd = async () => {
    setBusy(true);
    await refresh(true);
    setBusy(false);
  };
  const when = b.at ? new Date(b.at + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : 'chưa';
  const p = packs();
  const pk = !p.all ? '' : p.bad.length ? `iPhone chưa nạp được ${p.bad.length}/${p.all} gói, mở lại Trình duyệt để dùng bản an toàn` : p.wait ? `Đang nạp ${p.ok}/${p.all} gói` : `iPhone đã nạp ${p.ok}/${p.all} gói${b.safe ? ' (bản an toàn)' : ''}`;
  const on = LISTS.filter((l) => b.lists[l.id]).length;
  const chev = (x?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {!!x && <Text style={{ color: GREY, fontSize: 17 }} numberOfLines={1}>{x}</Text>}
      <Ico d={I.fwd} size={16} color={GREY} />
    </View>
  );
  return (
    <Screen title="Cài đặt trình duyệt" close={close} top={top}>
      <ScrollView alwaysBounceVertical contentContainerStyle={{ padding: 14, paddingBottom: bottom + 30, gap: 18 }}>
        <Sec h="Tìm kiếm">
          <Pick t="Công cụ tìm kiếm" d="Gõ chữ không phải địa chỉ web thì tìm bằng công cụ này" v={b.engine} items={ENGINES.map(([k, n]) => [k, n])} set={(engine) => setB({ engine })} />
          <Row t="Gợi ý khi gõ" d="Gợi ý từ dấu trang và lịch sử, không gửi đi đâu" v={b.sugg} set={(sugg) => setB({ sugg })} last />
        </Sec>

        <Sec h="Chung">
          <Pick t="Tab mới mở ra" d="Trang hiện ra khi bấm dấu + ở màn tab" v={b.newTab} items={[['fav', 'Mục ưa thích'], ['home', 'Google'], ['blank', 'Trang trống']]} set={(newTab) => setB({ newTab })} />
          <Row t="Giữ các tab khi mở lại" d="Tắt thì mỗi lần vào Trình duyệt bắt đầu bằng một tab mới" v={b.restore} set={(restore) => setB({ restore })} />
          <Pick t="Link mở app khác" d="Gọi điện, App Store, Zalo… hỏi trước hay mở luôn" v={b.ext} items={[['ask', 'Hỏi trước'], ['open', 'Mở luôn']]} set={(ext) => setB({ ext })} last />
        </Sec>

        <Sec h="Tab" foot="Tab không xem quá số này vẫn giữ địa chỉ, khi mở lại sẽ tải lại trang. Ít tab sống thì máy mát và mượt hơn.">
          <Pick t="Tự đóng tab" d="Đóng tab lâu không xem khi mở lại Trình duyệt" v={b.autoClose} items={[[0, 'Không'], [1, 'Sau 1 ngày'], [7, 'Sau 1 tuần'], [30, 'Sau 1 tháng']]} set={(autoClose) => setB({ autoClose })} />
          <Pick t="Số tab giữ sống" d="Số tab nạp sẵn trong bộ nhớ để chuyển tab tức thì" v={b.live} items={[[2, '2'], [3, '3'], [5, '5']]} set={(live) => setB({ live })} last />
        </Sec>

        <Sec h="Quyền riêng tư & bảo mật">
          <Row t="Chặn quảng cáo" d={b.rules ? `${b.rules.toLocaleString('vi-VN')} luật · ${on} danh sách · cập nhật ${when}` : 'Chưa có danh sách'} v={b.block} set={(v) => setB({ block: v })} />
          {!!pk && <Text style={[st.note, { paddingVertical: 6, color: p.bad.length ? '#ff9f0a' : p.wait ? GREY : '#30d158' }]}>{pk}</Text>}
          <Row t="Danh sách chặn" d="Chọn kho danh sách, nguồn và giấy phép" right={chev(`${on}/${LISTS.length}`)} onPress={() => setLists(!lists)} />
          {lists && (
            <View style={{ paddingLeft: 8 }}>
              {LISTS.map((l) => (
                <Row key={l.id} t={l.name} d={`${l.note ?? 'Mặc định'} · ${l.license}`} v={!!b.lists[l.id]} set={(v) => setB({ lists: { ...b.lists, [l.id]: v } })} />
              ))}
              <Text style={[st.note, { paddingVertical: 6 }]}>Đổi danh sách xong bấm Cập nhật ngay. Bật nhiều danh sách chặn được nhiều hơn nhưng dễ làm hỏng vài trang.</Text>
            </View>
          )}
          <Row t={busy ? 'Đang cập nhật…' : 'Cập nhật danh sách ngay'} d="Tự cập nhật 3 ngày một lần" right={chev()} onPress={() => void upd()} />
          <Row t="Chặn cửa sổ bật lên" d="Chặn tab, cửa sổ trang tự mở khi bạn không bấm" v={b.popups} set={(v) => setB({ popups: v })} />
          {!!b.allow.length && (
            <View style={[{ paddingVertical: 8, gap: 4 }, st.sep]}>
              <Text style={{ fontSize: 16 }}>Trang đã tắt chặn</Text>
              {b.allow.map((h) => (
                <View key={h} style={st.line}>
                  <Text style={{ flex: 1, color: GREY }}>{h}</Text>
                  <Press label={`Bật lại chặn cho ${h}`} onPress={() => setAllow(h, false)} style={{ padding: 6 }}><Text style={{ color: ACC }}>Bật lại</Text></Press>
                </View>
              ))}
            </View>
          )}
          <Row
            t="Xóa lịch sử và dữ liệu trang web"
            d={done || 'Lịch sử, bộ nhớ đệm, cookie của Trình duyệt (phần Tivi giữ nguyên)'}
            right={<Text style={{ color: '#ff6b6b' }}>Xóa</Text>}
            onPress={() => {
              forget(0);
              clearData();
              setDone('Đã xóa xong');
            }}
            last
          />
        </Sec>

        <Sec h="Trang web" foot="Không lưu mật khẩu, không tự điền. Muốn không ghi lịch sử thì mở tab Riêng tư.">
          <Pick t="Cỡ chữ mặc định" d="Áp cho mọi trang; từng trang chỉnh nhanh ở nút aA" v={b.zoom} items={[[85, '85%'], [100, '100%'], [115, '115%'], [130, '130%'], [150, '150%']]} set={(zoom) => setB({ zoom })} />
          <Row t="Trang máy tính cho mọi trang" d="Tắt thì chọn riêng từng trang ở nút aA" v={b.deskAll} set={(deskAll) => setB({ deskAll })} />
          <Row t="Tự phát video" d="Cho trang phát video ngay khi mở (tốn mạng hơn)" v={b.autoplay} set={(autoplay) => setB({ autoplay })} last />
        </Sec>

        <Sec h="Giới thiệu">
          <Text style={[st.note, { paddingVertical: 8 }]}>Xem Tivi · Trình duyệt 3.4. Chặn bằng bộ chặn nội dung có sẵn của iPhone (cùng loại Safari dùng), chỉ áp cho Trình duyệt, không áp cho phần xem Tivi. Trình duyệt có kho cookie riêng.</Text>
          {LISTS.map((l) => (
            <Text key={l.id} style={st.note}>{l.name} · {l.home} · {l.license}</Text>
          ))}
        </Sec>
      </ScrollView>
    </Screen>
  );
}

// Phương tiện có trên trang (ảnh, video, nhạc, tệp): chọn để tải.
export function MediaList({ list, page, close, top, bottom, onDownloads }: { list: Media[] | null; page: string; close: () => void; top: number; bottom: number; onDownloads: () => void }) {
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [got, setGot] = useState<string[]>([]);
  const b = useB();
  if (noDownload(page))
    return (
      <Screen title="Tải về" close={close} top={top}>
        <Text style={[st.note, { padding: 16, fontSize: 14 }]}>Trang {hostOf(page)} không cho tải video, ảnh ra ngoài trong điều khoản sử dụng nên Trình duyệt không hỗ trợ tải ở đây.</Text>
      </Screen>
    );
  const shown = (list ?? []).filter((m) => kind === 'all' || m.kind === kind);
  const name = { image: 'Ảnh', video: 'Video', audio: 'Nhạc', file: 'Tệp' };
  const get = (m: Media) => {
    const go = () => (setGot((g) => [...g, m.url]), void download(m, page));
    if (!b.dlAsk) return go();
    Alert.alert(`Tải ${name[m.kind].toLowerCase()} này?`, `${m.name || m.url.split('/').pop()?.split('?')[0]}\nTừ ${hostOf(m.url)}`, [{ text: 'Thôi', style: 'cancel' }, { text: 'Tải', onPress: go }]);
  };
  return (
    <Screen title="Tải về trên trang này" close={close} top={top} right={<Press label="Mục đã tải" onPress={onDownloads} style={{ padding: 8 }}><Text style={{ color: ACC }}>Đã tải</Text></Press>}>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <Seg v={kind} items={[['all', `Tất cả ${list?.length ?? ''}`], ['video', 'Video'], ['image', 'Ảnh'], ['audio', 'Nhạc'], ['file', 'Tệp']]} set={setKind} />
      </View>
      <ScrollView alwaysBounceVertical contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 8 }}>
        {!list && <Text style={st.note}>Đang tìm trên trang…</Text>}
        {!!list && !shown.length && <Text style={st.note}>Không thấy tệp nào tải được. Video phát dạng luồng (có khóa hoặc trực tiếp) không tải được.</Text>}
        {shown.map((m) => (
          <View key={m.url} style={st.row}>
            {m.kind === 'image' ? <Image source={{ uri: m.url }} style={{ width: 54, height: 54, borderRadius: 8, backgroundColor: '#111' }} /> : <View style={st.mtile}><Text style={{ fontSize: 12, color: GREY }}>{name[m.kind].toUpperCase()}</Text></View>}
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 14 }}>{m.name || m.url.split('/').pop()?.split('?')[0] || 'Không tên'}</Text>
              <Text numberOfLines={1} style={st.note}>{name[m.kind]}{(/\.([a-z0-9]{2,4})(\?|#|$)/i.exec(m.url)?.[1] ?? '').replace(/^./, (x) => ` ${x}`).toUpperCase()}{m.w ? ` · ${m.w}×${m.h}` : ''} · {hostOf(m.url)}</Text>
            </View>
            <Press label={`Tải ${m.name}`} onPress={() => get(m)} style={[st.chip, got.includes(m.url) && st.chipOn]}><Text style={{ fontSize: 13, color: got.includes(m.url) ? GREY : ACC }}>{got.includes(m.url) ? 'Đã thêm' : 'Tải'}</Text></Press>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

// Mục đã tải: tiến độ, tạm dừng / tiếp, chia sẻ (lưu vào Tệp), xóa.
export function Downloads({ close, top, bottom }: { close: () => void; top: number; bottom: number }) {
  const jobs = useJobs();
  return (
    <Screen title="Mục đã tải" close={close} top={top} right={jobs.some((j) => j.state === 'xong' || j.state === 'loi') ? <Press label="Xóa mục đã xong" onPress={() => void clearDone()} style={{ padding: 8 }}><Text style={{ color: ACC }}>Xóa hết</Text></Press> : undefined}>
      <ScrollView alwaysBounceVertical contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 8 }}>
        {!jobs.length && <Text style={st.note}>Chưa tải gì. Mở một trang, bấm aA › Tải về trên trang này.</Text>}
        {jobs.map((j) => {
          const pct = j.total > 0 ? j.got / j.total : 0;
          const line = j.state === 'tai' ? `${size(j.got)}${j.total > 0 ? ` / ${size(j.total)}` : ''}` : j.state === 'dung' ? `Tạm dừng · ${size(j.got)}` : j.state === 'loi' ? `Lỗi: ${j.err}` : j.where === 'photos' ? 'Đã lưu vào Ảnh · album Trình duyệt' : j.err ?? 'Đã tải · bấm Chia sẻ để lưu vào Tệp';
          return (
            <View key={j.id} style={[st.row, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{j.name || j.url.split('/').pop()?.split('?')[0]}</Text>
                {j.state === 'tai' && <Press label="Tạm dừng" onPress={() => void pause(j.id)} style={st.chip}><Text style={{ fontSize: 13 }}>Dừng</Text></Press>}
                {j.state === 'dung' && <Press label="Tải tiếp" onPress={() => void resume(j.id)} style={st.chip}><Text style={{ fontSize: 13, color: ACC }}>Tiếp</Text></Press>}
                {j.state === 'xong' && !!j.path && <Press label="Chia sẻ" onPress={() => void Share.share({ url: j.path! }).catch(() => {})} style={st.chip}><Ico d={I.share} size={16} /></Press>}
                <Press label="Xóa" onPress={() => void remove(j.id)} style={{ padding: 6 }}><Ico d={I.trash} size={18} color={GREY} /></Press>
              </View>
              {(j.state === 'tai' || j.state === 'dung') && (
                <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)' }}><View style={{ width: `${Math.round(pct * 100)}%`, height: 4, borderRadius: 2, backgroundColor: ACC }} /></View>
              )}
              <Text style={[st.note, j.state === 'loi' && { color: '#ff8a8a' }]} numberOfLines={2}>{line}</Text>
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

// 4.0: kiểu kính tối iOS 26 cho các màn bên trong Trình duyệt (bật/tắt theo Cài đặt > Chủ đề iOS 26).
const DEEP = StyleSheet.create({
  group: { backgroundColor: 'rgba(0,0,0,0.72)', borderColor: 'rgba(255,255,255,0.14)', borderRadius: 22, overflow: 'hidden' },
  shine: { position: 'absolute', top: 0, left: 18, right: 18, height: 1, backgroundColor: 'rgba(255,255,255,0.22)' },
  pill: { backgroundColor: 'rgba(0,0,0,0.82)', borderColor: 'rgba(255,255,255,0.16)', borderWidth: 1 },
  big: { backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderRadius: 20 },
});

export const st = StyleSheet.create({
  group: { borderRadius: 16, padding: 12, gap: 10, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  mline: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48 },
  msep: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  mt: { flex: 1, fontSize: 19 },
  mz: { width: 64, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  line2: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 6 },
  h: { fontSize: 13, color: GREY, marginLeft: 16 },
  note: { fontSize: 12, color: GREY, lineHeight: 17 },
  // 3.9: chữ trong Cài đặt trình duyệt to hơn (tên mục 19, mô tả 15, tiêu đề nhóm 15).
  note2: { fontSize: 15, color: '#b0b0b5', lineHeight: 20 },
  btn: { height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  find: { height: 40, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  group2: { borderRadius: 16, paddingHorizontal: 14, backgroundColor: 'rgba(28,28,30,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  srow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingVertical: 10 },
  sep: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  mtile: { width: 54, height: 54, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  big2: { flex: 1, height: 72, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipOn: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.4)' },
});
