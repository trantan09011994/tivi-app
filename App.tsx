import * as SplashScreen from 'expo-splash-screen';
import { YouTubeTab } from './src/YouTube';
import { isTall, isYt } from './src/yt';
import { Keyboard } from 'react-native';
import { logError } from './src/errlog';
import { StatusBar } from 'expo-status-bar';
import { Component, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { forgetAll, getEpg, hhmm, Program, scan, vnDay, warm } from './src/api';
import { Channel } from './src/channels';
import { useEngine } from './src/engine';
import { loadFixes } from './src/fix';
import { Day, Grid, Info, Pages, Schedule, Sheet, Tabs } from './src/Panels';
import { Player } from './src/Player';
import { beside, prefs } from './src/prefs';
import { canRecord, freeGB, recNow, recover, startRec, useRecCh } from './src/rec/store';
import { FrameRow, RecBar, ROW2 } from './src/rec/ui';
import { BatPc } from './src/BatPc';
import { Settings } from './src/Settings';
import { junk, sweep } from './src/clean';
let lastSweep = 0;
function autoSweep() {
  if (Date.now() - lastSweep < 6 * 3600e3) return;
  lastSweep = Date.now();
  setTimeout(() => {
    try {
      if (junk().all > 400 * 1048576) sweep();
    } catch {}
  }, 1500);
}
import { followDevice, turn } from './src/turn';
import { Icon, Press, Text } from './src/ui';
import { G, useGlass } from './src/glass';

SplashScreen.preventAutoHideAsync().catch(() => {});
const bg = { flex: 1, backgroundColor: '#000', overflow: 'hidden' } as const;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Guard>
        <Root />
      </Guard>
    </SafeAreaProvider>
  );
}

class Guard extends Component<{ children: ReactNode }, { bad: boolean; msg: string; more: boolean }> {
  state = { bad: false, msg: '', more: false };
  static getDerivedStateFromError(e: unknown) {
    return { bad: true, msg: e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 8).join('\n')}` : String(e) };
  }
  componentDidCatch(_e: unknown, info: { componentStack?: string | null }) {
    SplashScreen.hideAsync().catch(() => {});
    logError(this.state.msg + '\n' + (info.componentStack ?? '').split('\n').slice(0, 8).join('\n'));
  }
  render() {
    if (!this.state.bad) return this.props.children;
    return (
      <View style={[bg, { justifyContent: 'center', alignItems: 'center', gap: 16 }]}>
        <Text style={{ fontSize: 18, fontWeight: '700' }}>App gặp lỗi</Text>
        <Press onPress={() => this.setState({ bad: false })} style={{ padding: 14, borderRadius: 20, backgroundColor: '#1c1d1f' }}>
          <Text style={{ fontWeight: '700' }}>Mở lại</Text>
        </Press>
        <Press onPress={() => this.setState({ more: !this.state.more })} style={{ padding: 8 }}>
          <Text style={{ color: '#8e8e93', fontSize: 13 }}>{this.state.more ? 'Ẩn chi tiết' : 'Chi tiết'}</Text>
        </Press>
        {this.state.more && (
          <Text selectable style={{ color: '#8e8e93', fontSize: 11, marginHorizontal: 20 }}>{this.state.msg}</Text>
        )}
      </View>
    );
  }
}

function Root() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = W > H;
  const P = Math.min(W, H);
  // Hai bộ phát. Bình thường chỉ một bộ chạy; xem 2 kênh thì mỗi khung một bộ, `main` là bộ đang có tiếng.
  const E = [useEngine('vtv1'), useEngine('vtv1', true)];
  const [main, setMain] = useState(0);
  const [top, setTop] = useState(0); // bộ nằm khung trên
  // Xem 2 kênh: khung có tiếng (`main`) và khung đổi kênh (`aim`) là hai việc riêng.
  // Chỉ nút loa dưới khung mới chuyển tiếng (chạm vào hình không làm gì); chọn kênh trong danh sách chỉ đổi kênh ở khung đích.
  const [aim, setAim] = useState(0);
  const [two, setTwo] = useState<'' | 'chon' | 'mo'>(''); // đang mời chọn kênh thứ hai / đã mở hai khung
  const e = E[main];
  const o = E[1 - main];
  const dual = two === 'mo';
  const aimI = dual ? aim : main;
  const recCh = useRecCh();
  const glassOn = useGlass();
  const [tab, setTab] = useState(0);
  const [epg, setEpg] = useState<Record<string, Day>>({});
  const [now, setNow] = useState(Date.now());
  const [gear, setGear] = useState(false);
  const [sheet, setSheet] = useState<'nguon' | 'ghi' | null>(null);
  const [sheetI, setSheetI] = useState(0);
  // Dòng báo nhỏ 2 giây (vd. vừa bấm Ghi).
  const [note, setNote] = useState('');
  const noteT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = useCallback((t: string) => {
    clearTimeout(noteT.current);
    setNote(t);
    noteT.current = setTimeout(() => setNote(''), 2200);
  }, []); // bảng nguồn/ghi mở cho khung nào (xem 2 kênh: khung có nút vừa bấm)
  // Đổi kênh xong rồi mới lấy sẵn link hai kênh kề bên.
  useEffect(() => {
    const t = setTimeout(() => warm(E[aimI].ch), 1500);
    return () => clearTimeout(t);
  }, [E[aimI].ch]);

  const loadDay = useCallback((day: string) => {
    const put = (d: Record<string, Program[]>) => setEpg((x) => ({ ...x, [day]: { ...(x[day] && x[day] !== 'lỗi' ? x[day] : {}), ...d } }));
    getEpg(day, put).catch((err) => {
      logError(`Lịch ${day}: ${err}`);
      setEpg((x) => (x[day] ? x : { ...x, [day]: 'lỗi' }));
    });
  }, []);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    void loadFixes();
    const still = followDevice();
    loadDay(vnDay());
    // Để kênh đầu tiên lên hình trước rồi mới lấy sẵn link các kênh còn lại.
    const t = setTimeout(() => {
      void scan();
      void recover().catch(() => {});
    }, 2500);
    const clock = setInterval(() => setNow(Date.now()), 20e3);
    const day = setInterval(() => void (AppState.currentState === 'active' && loadDay(vnDay())), 30 * 60e3);
    const sub = AppState.addEventListener('change', (s) => {
      // 4.4.1: dọn ngầm tối thiểu: app vào nền, rác (bộ nhớ đệm + file ghi thừa) quá 400 MB thì dọn, mỗi lần cách nhau ít nhất 6 giờ.
      if (s === 'background') autoSweep();
      if (s !== 'active') return;
      // Đợi hình từ cửa sổ nhỏ bay về xong rồi mới cập nhật lịch, khỏi giật hoạt cảnh.
      setTimeout(() => {
        setNow(Date.now());
        loadDay(vnDay());
      }, 700);
    });
    return () => {
      clearTimeout(t);
      clearInterval(clock);
      clearInterval(day);
      sub.remove();
      still();
    };
  }, []);

  const today = epg[vnDay()];
  // Chưa có lịch của nhóm VTV thì 20 giây thử lại một lần tới khi có (trước đây phải chờ 30 phút).
  const noEpg = !today || today === 'lỗi' || !today.vtv1?.length;
  useEffect(() => {
    if (!noEpg) return;
    const t = setInterval(() => void (AppState.currentState === 'active' && loadDay(vnDay())), 20e3);
    return () => clearInterval(t);
  }, [noEpg]);
  const onAir = useCallback((c: Channel): { cur?: Program; next?: Program } => {
    const list = today && today !== 'lỗi' ? today[c.id] ?? [] : [];
    const i = list.findIndex((p) => p.from <= now && now < p.to);
    return { cur: list[i], next: i >= 0 ? list[i + 1] : list.find((p) => p.from > now) };
  }, [today, now]);
  // Mọi thao tác đọc trạng thái mới nhất ở đây nên các hàm bên dưới không đổi, danh sách khỏi vẽ lại.
  const live = { e, o, E, main, aim: aimI, top, two, wide, cur: undefined as Program | undefined, air: onAir };
  const at = useRef(live);
  at.current = live;
  E.forEach((x, i) => (x.wantSound.current = () => focus(i)));
  const focus = useCallback((i: number) => {
    const { E, main } = at.current;
    if (i === main) return;
    E[main].setQuiet(true);
    E[i].setQuiet(false);
    setMain(i);
    E.forEach((x) => x.nudge());
  }, []);
  // Mở khung dưới với một kênh, khung trên giữ nguyên.
  const second = useCallback((c: Channel) => {
    const { o, main } = at.current;
    setTop(main);
    setAim(main); // mặc định đổi kênh ở khung trên, khung dưới (thường là kênh đang ghi) giữ nguyên
    setTwo('mo');
    void o.tune(c);
  }, []);
  // 4.6.7: Shorts phát có tiếng ngay trong thẻ YouTube: tắt tiếng khung trên cho khỏi chồng hai tiếng, xong thì bật lại.
  const showYt = useCallback(() => setTab(1), []);
  const hushed = useRef(-1);
  const onNoise = useCallback((on: boolean) => {
    const { E, main } = at.current;
    if (on) {
      if (E[main].phase === 'off' || E[main].muted) return;
      hushed.current = main;
      E[main].toggleMute();
    } else if (hushed.current >= 0) {
      const i = hushed.current;
      hushed.current = -1;
      if (i === main && E[i].muted) E[i].toggleMute();
    }
  }, []);
  // Bản 6s: YouTube luôn xem một mình (người xem dặn 23/12/2026); xem 2 kênh chỉ dành cho tivi.
  const playYt = useCallback((c: Channel) => {
    const { e, two, main } = at.current;
    if (two) shut(1 - main);
    void e.tune(c);
  }, []);
  const pick = useCallback((c: Channel) => {
    const { e, E, aim, two } = at.current;
    if (two === 'chon') {
      const rec = recNow();
      if (c.id === e.ch.id) return Alert.alert(`${c.name} đang ở khung trên`, 'Chọn một kênh khác cho khung dưới.');
      // Đang xem chính kênh đang ghi: kênh ghi xuống khung dưới, kênh vừa chọn lên khung trên.
      if (rec && rec.ch.id === e.ch.id) {
        second(e.ch);
        return void e.tune(c);
      }
      return second(c);
    }
    // Kênh đang ở khung kia thì để yên, tiếng không đổi.
    if (two === 'mo') return void (c.id !== E[aim].ch.id && c.id !== E[1 - aim].ch.id && E[aim].tune(c));
    if (c.id !== e.ch.id) void e.tune(c);
  }, []);
  const shut = useCallback((i: number) => {
    const { E, main, two } = at.current;
    if (two === 'mo') {
      if (i === main) {
        E[1 - i].setQuiet(false);
        setMain(1 - i);
        E[1 - i].nudge();
      }
      E[i].setQuiet(true);
      E[i].stop();
      setTop(1 - i);
    }
    setTwo('');
  }, []);
  // Nút "Xem 2 kênh": đang ghi kênh khác thì mở luôn kênh đó ở khung dưới, không thì mời chọn.
  const openTwo = useCallback(() => {
    const rec = recNow();
    const { e, two } = at.current;
    if (two || isYt(e.ch)) return;
    if (rec && rec.ch.id !== e.ch.id) return second(rec.ch);
    setTop(at.current.main);
    setTab(0);
    setGear(false);
    setTwo('chon');
  }, []);
  // Giữ một chút (0,45 giây) lên một kênh khác trong danh sách: mở xem 2 kênh với kênh đó.
  // Đang xem chính kênh đang ghi thì kênh ghi xuống khung dưới, kênh vừa giữ lên khung trên; không thì kênh vừa giữ ở khung dưới.
  const hold = useCallback((c: Channel) => {
    const { e, two, wide } = at.current;
    if (two || wide || c.id === e.ch.id) return;
    if (isYt(e.ch)) return void e.tune(c);
    const rec = recNow();
    setTab(0);
    if (rec && rec.ch.id === e.ch.id) {
      second(e.ch);
      return void e.tune(c);
    }
    second(c);
  }, []);
  // Ghi từ lịch chiếu: ghi tới hết chương trình, kênh đang xem giữ nguyên.
  const ask = useRef(() => {});
  const recRow = useCallback((c: Channel, p: Program) => {
    const { E, main } = at.current;
    if (recNow() || freeGB() < 0.7) {
      setSheetI(main);
      return setSheet('ghi');
    }
    const x = E.find((x) => x.ch.id === c.id);
    startRec(c, p.title, p.to, x?.sources[x.idx]?.host ?? '');
    flash(`Đang ghi ${c.name} · hết chương trình ${hhmm(p.to)}`);
  }, []);
  // Vuốt trên khung nào thì đổi kênh khung đó, bỏ qua kênh đang ở khung kia.
  const step = useCallback((i: number, d: number) => {
    const { E, two } = at.current;
    const c = beside(E[i].ch, d);
    void E[i].tune(two === 'mo' && c.id === E[1 - i].ch.id ? beside(c, d) : c);
  }, []);
  // 3.4: video dọc của VTVgo+ (cao hơn rộng) bấm toàn màn hình thì phủ kín màn hình dọc, không xoay ngang.
  const [upFull, setUpFull] = useState(false);
  const upRef = useRef(false);
  upRef.current = upFull;
  const fullOf = useCallback((i: number) => {
    const { E, wide } = at.current;
    if (upRef.current) return setUpFull(false);
    const c = E[i].ch;
    if (wide || !isYt(c)) return void turn(!wide);
    void isTall(c.yt!).then((v) => (v ? setUpFull(true) : void turn(true)));
  }, []);
  const full = useCallback(() => fullOf(at.current.main), []);
  // Xem 2 kênh: nút Toàn màn hình của khung YouTube; khung đó nhận tiếng rồi mở lớn.
  // Thoát YouTube: về kênh tivi vừa xem trước đó.
  const lastTv = useRef<Channel>(E[0].ch);
  useEffect(() => {
    if (!isYt(e.ch)) lastTv.current = e.ch;
  }, [e.ch.id]);
  const exitYt = useCallback((i: number) => {
    const { E, two } = at.current;
    setUpFull(false);
    setTab(0);
    if (two === 'mo') return shut(i);
    if (isYt(E[i].ch)) void E[i].tune(lastTv.current);
  }, []);
  // Vào thẻ YouTube lúc đang xem 2 kênh: đóng khung không có tiếng, nhường chỗ cho danh sách.
  useEffect(() => {
    const { two, main } = at.current;
    if (tab === 1 && two) shut(1 - main);
  }, [tab]);
  const exitTab = useCallback(() => exitYt(at.current.main), []);
  const exitMain = useCallback(() => exitYt(at.current.main), []);
  // Bàn phím đang mở ở thẻ YouTube: thẻ phủ kín phần trên bàn phím (màn 6s thấp, bàn phím che hết ô tìm). Tivi vẫn phát bên dưới.
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardWillShow', (k) => setKb(k.endCoordinates.height));
    const b = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => (a.remove(), b.remove());
  }, []);
  const rowFull = useCallback((i: number) => (focus(i), fullOf(i)), []);
  useEffect(() => {
    if (wide || !isYt(e.ch)) return setUpFull(false);
  }, [wide, e.ch.id]);
  // Chọn video dọc (Shorts) thì tự mở kín màn hình dọc, có nút Thoát. Đang xem 2 kênh thì để yên trong khung.
  useEffect(() => {
    const c = e.ch;
    if (!isYt(c) || two || wide) return;
    void isTall(c.yt!).then((v) => {
      const n = at.current;
      if (v && n.e.ch.id === c.id && !n.two && !n.wide) setUpFull(true);
    });
  }, [e.ch.id]);
  const big = wide || upFull;
  const typing = kb > 0 && tab === 1 && !gear && !big;
  // 3.5: vào/ra toàn màn hình: khung hình co giãn mượt 0,35 giây (thay cho LayoutAnimation của 3.4, trên máy thật không chạy).
  // Ra khỏi toàn màn hình: khung bắt đầu cao bằng cả màn dọc rồi thu dần về khung trên cùng, hình (giữ tỉ lệ) trôi lên đúng chỗ.
  // Vào toàn màn hình: khung bắt đầu từ cỡ khung dọc rồi nở ra. Video không nạp lại, chỉ đổi cỡ khung chứa.
  const wasBig = useRef(big);
  const lastH = useRef(0);
  const lastTop = useRef(0);
  const flyV = useRef(new Animated.Value(1)).current;
  const [fly, setFly] = useState<{ h: number; top: number } | null>(null);
  if (wasBig.current !== big) {
    wasBig.current = big;
    flyV.setValue(0);
    setFly(big ? { h: lastH.current || H, top: lastTop.current } : { h: H, top: 0 });
  }
  useEffect(() => {
    if (!fly) return;
    const a = Animated.timing(flyV, { toValue: 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start(({ finished }) => finished && setFly(null));
    return () => a.stop();
  }, [fly]);

  const { cur, next } = onAir(e.ch);
  at.current.cur = cur;
  // 3.0: bấm Ghi là ghi luôn theo Cài đặt (hết chương trình hay đến khi dừng), báo nhẹ 2 giây.
  // Bảng chỉ hiện khi không ghi ngay được: đang ghi kênh khác, máy hết chỗ, kênh trang đài.
  // Xem 2 kênh: ghi đúng kênh của khung có nút vừa bấm, tiếng và khung kia giữ nguyên.
  const record = useCallback((i?: unknown) => {
    const k = typeof i === 'number' ? i : at.current.main;
    const x = at.current.E[k];
    if (recNow() || freeGB() < 0.7 || !canRecord(x.ch)) {
      setSheetI(k);
      return setSheet('ghi');
    }
    const cur = at.current.air(x.ch).cur;
    const end = prefs().end === 'het' && cur ? cur.to : null;
    startRec(x.ch, cur?.title ?? '', end, x.sources[x.idx]?.host ?? '');
    flash(`Đang ghi ${x.ch.name} · ${end ? `hết chương trình ${hhmm(end)}` : 'đến khi bấm dừng'}${freeGB() < prefs().low ? ' · máy sắp hết chỗ' : ''}`);
  }, []);
  const recAt = useRef([() => record(0), () => record(1)]).current;
  ask.current = record;
  const sources = useCallback(() => {
    setSheetI(at.current.main);
    setSheet('nguon');
  }, []);
  const gearOn = useCallback(() => setGear(true), []);
  const gearOff = useCallback(() => setGear(false), []);
  const onView = useCallback(() => {
    forgetAll(); // đài có luồng riêng 1080p đổi thứ tự nguồn theo mức hình đã chọn
    at.current.E.forEach((x) => x.phase !== 'off' && !x.web && void x.tune(x.ch, { pick: x.ch.group === 'DP' ? 0 : x.idx }));
  }, []);
  const split = !!two && !big;
  const V = Math.round((P * 9) / 16);
  // Trang THVLi có lúc hỏi tuổi, đăng nhập nên cần khung cao hơn 16:9 để bấm. Đài địa phương thì khung luôn giữ nguyên cỡ.
  const boxH = big ? H : !two && e.web && !e.cinema && !e.ch.yt && e.ch.group !== 'DP' ? Math.round(H * 0.56) : V;
  const tall = V + ROW2;
  const topY = big ? 0 : insets.top;
  if (!fly) {
    lastH.current = boxH;
    lastTop.current = topY;
  }
  // 3.6: khung con (frame) có dịch dọc chạy bằng luồng gốc (useNativeDriver) nên KHÔNG được gắn chiều cao động vào nó
  // (iOS báo lỗi "height is not supported by native animated module" và app sập khi thoát toàn màn hình). Khung con giữ
  // chiều cao cố định lớn nhất trong lúc co; chỉ khung ngoài và lớp trong (không có giá trị chạy luồng gốc) mới co giãn.
  const hFrame = fly ? flyV.interpolate({ inputRange: [0, 1], outputRange: [fly.h, boxH] }) : boxH;
  const yFrame = fly ? flyV.interpolate({ inputRange: [0, 1], outputRange: [fly.top, topY] }) : topY;
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(open, { toValue: two ? 1 : 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [!!two]);
  // Đóng khung trên thì khung dưới trượt lên.
  const slide = useRef([new Animated.Value(0), new Animated.Value(1)]).current;
  useEffect(() => {
    slide.forEach((v, i) => Animated.timing(v, { toValue: i === top ? 0 : 1, duration: two ? 0 : 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start());
  }, [top]);
  const name = (c: Channel) => c.yt ? c.tag ?? c.name : onAir(c).cur?.title ?? 'Trực tiếp';

  return (
    <View style={bg}>
      <StatusBar style="light" hidden={big} />
      <Animated.View key="player" style={{ marginTop: yFrame, height: big || !two ? hFrame : open.interpolate({ inputRange: [0, 1], outputRange: [boxH, tall * 2] }), width: W, backgroundColor: '#000', overflow: 'hidden' }}>
        {E.map((x, i) => (
          // Xem ngang chỉ còn khung có tiếng; khung kia vẫn giữ sẵn bên ngoài, về dọc là có ngay.
          <Animated.View key={i} pointerEvents={i === main || dual ? 'auto' : 'none'} style={[frame, { height: split ? tall : fly ? Math.max(fly.h, boxH) : boxH, zIndex: i === main ? 2 : 1, opacity: i === main || (dual && !big) ? 1 : 0 }, !big && { transform: [{ translateY: slide[i].interpolate({ inputRange: [0, 1], outputRange: [0, tall] }) }] }]}>
            {/* 3.7: kênh trang đài (VL1-5…): đổi cỡ WebView từng khung hình thì trang dựng lại không kịp, nên WebView nhảy cỡ
                đúng một lần ngay từ đầu, rồi trượt êm từ giữa khung cũ về chỗ mới (khung ngoài vẫn co giãn như kênh thường). */}
            <Animated.View style={x.web && fly && !split ? { height: boxH, transform: [{ translateY: flyV.interpolate({ inputRange: [0, 1], outputRange: [(fly.h - boxH) / 2, 0] }) }] } : { height: split ? V : hFrame, overflow: 'hidden' }}>
              <Player e={x} wide={big} tall={upFull} insets={insets} title={i === main ? cur?.title : undefined} focus={i === main} aim={dual && i === aimI} dual={dual} onStep={(d) => step(i, d)} onSources={sources} onFull={split && dual ? () => rowFull(i) : full} onExit={() => exitYt(i)} onRec={recAt[i]} />
            </Animated.View>
            {split && (i === main || dual) && <FrameRow ch={x.ch} title={name(x.ch)} sound={i === main && !x.muted} aim={dual && i === aimI} onAim={() => setAim(i)} onSound={() => (i === main ? (x.toggleMute(), E.forEach((y) => y.nudge())) : focus(i))} onRec={recAt[i]} onFull={() => rowFull(i)} onClose={() => shut(i)} />}
          </Animated.View>
        ))}
        {two === 'chon' && !wide && (
          <View style={[frame, { top: tall, height: V, zIndex: 3, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: glassOn ? '#050607' : '#11151d' }]}>
            <Icon name="two" size={30} />
            <Text style={{ fontSize: 16, fontWeight: '800' }}>Chọn kênh cho khung dưới</Text>
            <Text style={{ fontSize: 13, color: '#8a8f94' }}>Chạm một kênh trong danh sách bên dưới</Text>
            <Press label="Thôi xem 2 kênh" onPress={() => shut(1 - main)} style={[{ marginTop: 4, height: 32, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center', backgroundColor: '#1c1d1f' }, glassOn && G.pill]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Thôi</Text></Press>
          </View>
        )}
      </Animated.View>
      {/* Xem ngang thì chỉ ẩn phần dưới, xoay về dọc là có ngay, giữ nguyên chỗ đang cuộn. */}
      <View style={big ? { display: 'none' } : typing ? { position: 'absolute', zIndex: 20, left: 0, right: 0, top: insets.top, bottom: kb, overflow: 'hidden', backgroundColor: '#000' } : { flex: 1, overflow: 'hidden' }}>
        <View style={typing ? { display: 'none' } : undefined}>
        <RecBar open={pick} two={two || isYt(e.ch) || recCh === e.ch.id ? undefined : openTwo} hide={two ? [e.ch.id, ...(dual ? [o.ch.id] : [])] : NONE} />
        {/* Hai khung đã có hàng tên riêng, nhường chỗ cho danh sách kênh. */}
        {!two && <Info ch={e.ch} cur={cur} next={next} now={now} onRec={record} muted={e.muted} onMute={e.toggleMute} onFull={full} onExit={exitMain} day={today} res={e.res} slim={tab === 1} />}
        <Tabs tab={tab} setTab={setTab} W={P} onGear={gearOn} slim={tab === 1} />
        </View>
        <Pages tab={tab} W={P}>
          <Grid W={P} bottom={insets.bottom} active={E[aimI].ch} other={dual ? E[1 - aimI].ch : undefined} onAir={onAir} pick={pick} hold={hold} />
          <YouTubeTab show={!big && !gear && tab === 1} bottom={typing ? 0 : insets.bottom} onExit={exitTab} onPlay={playYt} onNoise={onNoise} onShow={showYt} />
          <Schedule epg={epg} load={loadDay} active={e.ch} now={now} bottom={insets.bottom} show={!big && !gear && tab === 2} onRec={recRow} />
        </Pages>
        <BatPc />
        <Settings open={gear} close={gearOff} W={P} bottom={insets.bottom} onView={onView} />
      </View>
      {!!note && (
        <View pointerEvents="none" style={{ position: 'absolute', zIndex: 30, top: (wide ? 0 : insets.top) + 12, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#e5534b' }} />
            <Text style={{ fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{note}</Text>
          </View>
        </View>
      )}
      <Sheet open={sheet} close={() => setSheet(null)} e={E[sheetI]} cur={onAir(E[sheetI].ch).cur} wide={wide} bottom={insets.bottom} />
    </View>
  );
}
const NONE: string[] = [];
const { frame } = StyleSheet.create({ frame: { position: 'absolute', left: 0, right: 0, top: 0 } });
