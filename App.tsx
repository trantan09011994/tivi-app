import * as Orientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Component, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { getEpg, Program, scan, vnDay, warm } from './src/api';
import { Channel } from './src/channels';
import { useEngine } from './src/engine';
import { Day, Glow, Grid, Info, Pages, Schedule, Sheet, Tabs } from './src/Panels';
import { Player } from './src/Player';
import { beside, prefs } from './src/prefs';
import { freeGB, recNow, recover, startRec } from './src/rec/store';
import { guard, RecBar } from './src/rec/ui';
import { Settings } from './src/Settings';
import { Press, Text } from './src/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});
const bg = { flex: 1, backgroundColor: '#0a0c11', overflow: 'hidden' } as const;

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

class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  componentDidCatch() {
    SplashScreen.hideAsync().catch(() => {});
  }
  render() {
    if (!this.state.bad) return this.props.children;
    return (
      <View style={[bg, { justifyContent: 'center', alignItems: 'center', gap: 16 }]}>
        <Text style={{ fontSize: 18, fontWeight: '700' }}>App gặp lỗi</Text>
        <Press onPress={() => this.setState({ bad: false })} style={{ padding: 14, borderRadius: 20, backgroundColor: '#2c3444' }}>
          <Text style={{ fontWeight: '700' }}>Mở lại</Text>
        </Press>
      </View>
    );
  }
}

function Root() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = W > H;
  const P = Math.min(W, H);
  const e = useEngine('vtv1');
  const [tab, setTab] = useState(0);
  const [epg, setEpg] = useState<Record<string, Day>>({});
  const [now, setNow] = useState(Date.now());
  const [gear, setGear] = useState(false);
  const [sheet, setSheet] = useState<'nguon' | 'ghi' | null>(null);
  // Đổi kênh xong rồi mới lấy sẵn link hai kênh kề bên.
  useEffect(() => {
    const t = setTimeout(() => warm(e.ch), 1500);
    return () => clearTimeout(t);
  }, [e.ch]);

  const loadDay = useCallback((day: string) => {
    getEpg(day)
      .then((d) => setEpg((x) => ({ ...x, [day]: d })))
      .catch(() => setEpg((x) => (x[day] ? x : { ...x, [day]: 'lỗi' })));
  }, []);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    Orientation.unlockAsync().catch(() => {});
    loadDay(vnDay());
    // Để kênh đầu tiên lên hình trước rồi mới lấy sẵn link các kênh còn lại.
    const t = setTimeout(() => {
      void scan();
      void recover().catch(() => {});
    }, 2500);
    const clock = setInterval(() => setNow(Date.now()), 20e3);
    const day = setInterval(() => void (AppState.currentState === 'active' && loadDay(vnDay())), 30 * 60e3);
    const sub = AppState.addEventListener('change', (s) => {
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
    };
  }, []);

  const today = epg[vnDay()];
  const onAir = useCallback((c: Channel): { cur?: Program; next?: Program } => {
    const list = today && today !== 'lỗi' ? today[c.id] ?? [] : [];
    const i = list.findIndex((p) => p.from <= now && now < p.to);
    return { cur: list[i], next: i >= 0 ? list[i + 1] : list.find((p) => p.from > now) };
  }, [today, now]);
  const at = useRef(e);
  at.current = e;
  const pick = useCallback((c: Channel) => {
    if (c.id !== at.current.ch.id) guard(c, () => void at.current.tune(c));
  }, []);
  // Ghi từ lịch chiếu: mở kênh đó rồi ghi tới hết chương trình.
  const ask = useRef(() => {});
  const recRow = useCallback((c: Channel, p: Program) => {
    if (c.id === at.current.ch.id) return ask.current();
    guard(c, () => {
      void at.current.tune(c);
      startRec(c, p.title, p.to, '');
    });
  }, []);
  const step = (d: number) => pick(beside(e.ch, d));
  const full = async () => {
    try {
      if (!wide) return await Orientation.lockAsync(Orientation.OrientationLock.LANDSCAPE);
      await Orientation.lockAsync(Orientation.OrientationLock.PORTRAIT_UP);
      // Mở khoá lại để lần sau xoay máy vẫn tự toàn màn hình.
      setTimeout(() => void Orientation.unlockAsync().catch(() => {}), 2500);
    } catch {}
  };

  const { cur, next } = onAir(e.ch);
  // Theo cách ghi đã chọn trong Cài đặt; sắp hết chỗ hoặc kênh không có lịch thì vẫn mở bảng hỏi.
  const record = () => {
    const how = prefs().end;
    if (recNow() || how === 'hoi' || freeGB() < prefs().low || (how === 'het' && !cur)) return setSheet('ghi');
    startRec(e.ch, cur?.title ?? '', how === 'het' ? cur!.to : null, e.sources[e.idx]?.host ?? '');
  };
  ask.current = record;
  // Trang của đài chưa lên hình thì cần khung cao hơn 16:9 để bấm được.
  const boxH = wide ? H : e.web && !e.cinema ? Math.round(H * 0.56) : Math.round((W * 9) / 16);

  return (
    <View style={bg}>
      <StatusBar style="light" hidden={wide} />
      {!wide && <Glow color={e.ch.c[0]} />}
      <View key="player" style={{ marginTop: wide ? 0 : insets.top, height: boxH, width: W, backgroundColor: '#000', overflow: 'hidden' }}>
        <Player e={e} wide={wide} insets={insets} title={cur?.title} onStep={step} onPick={pick} onSources={() => setSheet('nguon')} onFull={full} onRec={record} />
      </View>
      {/* Xem ngang thì chỉ ẩn phần dưới, xoay về dọc là có ngay, giữ nguyên chỗ đang cuộn. */}
      <View style={wide ? { display: 'none' } : { flex: 1, overflow: 'hidden' }}>
        <RecBar />
        <Info ch={e.ch} cur={cur} next={next} now={now} onRec={record} />
        <Tabs tab={tab} setTab={setTab} W={P} onGear={() => setGear(true)} />
        <Pages tab={tab} W={P}>
          <Grid W={P} bottom={insets.bottom} active={e.ch} onAir={onAir} pick={pick} />
          <Schedule epg={epg} load={loadDay} active={e.ch} now={now} bottom={insets.bottom} onRec={recRow} />
        </Pages>
        <Settings open={gear} close={() => setGear(false)} W={P} bottom={insets.bottom} onView={() => void (!e.web && e.tune(e.ch, { pick: e.idx }))} />
      </View>
      <Sheet open={sheet} close={() => setSheet(null)} e={e} cur={cur} wide={wide} bottom={insets.bottom} />
    </View>
  );
}
