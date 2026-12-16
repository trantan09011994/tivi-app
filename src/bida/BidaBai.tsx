import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Component, createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Modal, PanResponder, Pressable, StyleSheet, Text as RNText, TextInput, TextProps, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Ball } from './Ball';
import { CHAIN, changes, derive, drawable, Ev, load, name, NAME_MAX, newGame, next, Opp, order, P, R, Saved, setCards, setName, State, tag } from './logic';
import { TipsLayer } from './Tips';

// Bố cục 1 màn hình tính theo cỡ chữ chuẩn: không cho cỡ chữ hệ thống phóng to làm tràn.
const Text = (props: TextProps) => <RNText maxFontSizeMultiplier={1} {...props} />;

// Bida Bài 2.2 (mã từ E:\5 Github\bida-bai, commit 67c04ab) chạy bên trong Xem Tivi, mở từ Cài đặt > Tiện ích.
// Giao diện và cách chơi giữ nguyên; dữ liệu lưu riêng dưới khóa khác tên để không lẫn với app Bida Bài.
const KEY = 'xemtivi-bida-bai-v1';
const VERSION = '2.2';
const GOLD = '#ffd23f';
const CARDS = [5, 6, 7, 8];
const tap = () => Haptics.selectionAsync().catch(() => {});
const thump = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
const warn = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});

// `onBack`: nút quay lại ở góc trên trái, về Cài đặt của Xem Tivi.
export function BidaBai({ onBack }: { onBack: () => void }) {
  return (
    <Guard>
      <BackCtx.Provider value={onBack}>
        <Root />
      </BackCtx.Provider>
    </Guard>
  );
}
const BackCtx = createContext<() => void>(() => {});
// Nút về Xem Tivi: viên thuốc "‹ Tivi" rõ chữ, vùng chạm rộng. Vuốt từ mép trái màn hình cũng về.
function BackBtn() {
  const back = useContext(BackCtx);
  return (
    <Press onPress={() => { tap(); back(); }} label="Về Xem Tivi" style={[st.btn, st.hbtn, st.backBtn]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke="#fff" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>Tivi</Text>
      </View>
    </Press>
  );
}
// Dải mỏng ở mép trái: vuốt sang phải để về Xem Tivi (mép phải vẫn là vuốt mở Bí kíp).
function EdgeBack() {
  const back = useContext(BackCtx);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (_, g) => {
        if (g.dx > 60 && Math.abs(g.dy) < g.dx) { tap(); back(); }
      },
    }),
  ).current;
  return <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 12, zIndex: 50 }} {...pan.panHandlers} />;
}

// Lỡ có lỗi lạ thì cho chơi lại từ đầu thay vì văng app.
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  render() {
    if (!this.state.bad) return this.props.children;
    return (
      <View style={[st.bg, { justifyContent: 'center', padding: 24, gap: 16 }]}>
        <Text style={st.h2}>App gặp lỗi. Bấm để bắt đầu lại, điểm sẽ về 0.</Text>
        <Btn title="Bắt đầu lại" kind="gold" big onPress={() => AsyncStorage.removeItem(KEY).catch(() => {}).finally(() => this.setState({ bad: false }))} />
      </View>
    );
  }
}

// Chơi lại từ ván 1: xoá điểm, chia bài mới.
const restart = (s: Saved): Saved => ({ ...newGame({ ...s, sc: { A: 0, B: 0, C: 0 } }), game: 1 });

// Dòng điểm ở đầu màn hình, theo thứ tự đánh.
const scores = (S: Saved) => order(S).map((p) => { const t = tag(S, p); return `${t}${t.length > 1 ? ' ' : ''}${S.sc[p]}`; }).join(' · ');

type Update = (f: (s: Saved) => Saved) => void;
type Menu = 'set' | 'score' | 'name';

type Sheet =
  | null
  | { k: 'draw' }
  | { k: 'less' }
  | { k: 'end'; w: P | null; left: Record<P, number> };

function Root() {
  const [S, setS] = useState<Saved | null>(null);
  const [menu, setMenu] = useState<Menu>('set');
  const [menuOpen, setMenuOpen] = useState(false);
  const tips = useRef(() => {});
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then(load, () => newGame())
      .then((s) => { if (alive) setS(s); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (S) AsyncStorage.setItem(KEY, JSON.stringify(S)).catch(() => {});
  }, [S]);
  const update: Update = useCallback((f) => setS((old) => (old ? f(old) : old)), []);
  const onMenu = useCallback(() => { tap(); setMenu('set'); setMenuOpen(true); }, []);
  const closeMenu = () => { Keyboard.dismiss(); setMenuOpen(false); };
  if (!S) return <View style={st.bg} />;
  return (
    <View style={st.bg}>
      <Backdrop />
      <TipsLayer opener={tips} blocked={sheetUp}>
        {S.phase === 'setup' ? <Setup S={S} update={update} onMenu={onMenu} /> : <Play S={S} update={update} onMenu={onMenu} />}
      </TipsLayer>
      <BottomSheet open={menuOpen} onClose={closeMenu} closeTitle="Đóng">
        {menu === 'name' ? <Names S={S} update={update} /> : menu === 'score' ? <Scores S={S} update={update} onReset={() => { closeMenu(); update(restart); }} /> : <Settings S={S} update={update} go={(m) => { tap(); setMenu(m); }} onTips={() => { tap(); closeMenu(); tips.current(); }} />}
      </BottomSheet>
      <EdgeBack />
    </View>
  );
}

function Backdrop() {
  const { width, height } = useWindowDimensions();
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <RadialGradient id="top" cx="50%" cy="-5%" rx="90%" ry="40%">
          <Stop offset="0" stopColor="#78aaff" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#78aaff" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="bot" cx="50%" cy="108%" rx="80%" ry="45%">
          <Stop offset="0" stopColor="#1ea06e" stopOpacity="0.28" />
          <Stop offset="1" stopColor="#1ea06e" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="#0e131a" />
      <Rect width="100%" height="100%" fill="url(#top)" />
      <Rect width="100%" height="100%" fill="url(#bot)" />
    </Svg>
  );
}

/* ---------- nút có hiệu ứng lún ---------- */
function Press({ onPress, onLongPress, children, style, disabled, scale = 0.96, label }: {
  onPress?: () => void; onLongPress?: () => void; children: ReactNode; style?: any; disabled?: boolean; scale?: number; label?: string;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 40, bounciness: x === 1 ? 10 : 0 }).start();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      hitSlop={4}
    >
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

function Btn({ title, sub, onPress, onLongPress, kind = 'glass', style, disabled, big }: {
  title: string; sub?: string; onPress: () => void; onLongPress?: () => void; kind?: 'glass' | 'gold' | 'red' | 'dark' | 'light'; style?: any; disabled?: boolean; big?: boolean;
}) {
  const k = {
    glass: { bg: 'rgba(255,255,255,0.12)', fg: '#e8edf2' },
    gold: { bg: '#ffcc1f', fg: '#261a00' },
    red: { bg: '#ec4b2f', fg: '#fff' },
    dark: { bg: '#2b2b2b', fg: '#fff' },
    light: { bg: 'rgba(0,0,0,0.07)', fg: '#1d1d1d' },
  }[kind];
  return (
    <Press onPress={onPress} onLongPress={onLongPress} disabled={disabled} style={[st.btn, { backgroundColor: k.bg, opacity: disabled ? 0.35 : 1 }, big && st.btnBig, style]} label={title}>
      <Text style={[st.btnT, { color: k.fg }, big && st.btnBigT]}>{title}</Text>
      {sub ? <Text style={{ color: k.fg, fontSize: 12, fontWeight: '600', opacity: 0.85 }}>{sub}</Text> : null}
    </Press>
  );
}

// Nút xoá: phải bấm hai lần mới chạy.
function SureBtn({ title, sure, onPress, style }: { title: string; sure: string; onPress: () => void; style?: any }) {
  const [ask, setAsk] = useState(0);
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setAsk(0), 4000);
    return () => clearTimeout(t);
  }, [ask]);
  return (
    <Btn title={ask ? sure : title} kind="red" style={style}
      onPress={() => { if (!ask) { warn(); setAsk(Date.now()); } else if (Date.now() - ask > 400) { setAsk(0); thump(); onPress(); } }} />
  );
}

function Stepper({ name, value, onStep, min = 0 }: { name: string; value: number; onStep: (n: 1 | -1) => void; min?: number }) {
  return (
    <View style={[st.row, { alignItems: 'center' }]}>
      <Text style={[st.sheetH, { flex: 1 }]}>{name}</Text>
      <Press label={`${name} bớt 1`} disabled={value <= min} style={[st.step, value <= min && { opacity: 0.35 }]} onPress={() => { tap(); onStep(-1); }}><Text style={st.stepT}>−</Text></Press>
      <Text style={[st.sheetH, { minWidth: 48, textAlign: 'center' }]}>{value}</Text>
      <Press label={`${name} thêm 1`} style={st.step} onPress={() => { tap(); onStep(1); }}><Text style={st.stepT}>+</Text></Press>
    </View>
  );
}

// Nút bánh răng mở Cài đặt.
const GEAR = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 8; i++) {
    for (const [d, r] of [[-15, 8.4], [-9.5, 11.4], [9.5, 11.4], [15, 8.4]]) {
      const t = ((i * 45 + d) * Math.PI) / 180;
      pts.push(`${(12 + r * Math.sin(t)).toFixed(2)} ${(12 - r * Math.cos(t)).toFixed(2)}`);
    }
  }
  return `M${pts.join('L')}Z M12 8.2a3.8 3.8 0 1 0 0 7.6a3.8 3.8 0 1 0 0 -7.6Z`;
})();
function GearBtn({ onPress }: { onPress: () => void }) {
  return (
    <Press onPress={onPress} label="Cài đặt" style={[st.btn, st.hbtn, { minWidth: 40, backgroundColor: 'rgba(255,255,255,0.12)' }]}>
      <Svg width={22} height={22} viewBox="0 0 24 24"><Path d={GEAR} fill="#e8edf2" stroke="#e8edf2" strokeWidth={0.8} strokeLinejoin="round" fillRule="evenodd" /></Svg>
    </Press>
  );
}

/* ---------- hiệu ứng ---------- */
// Bi bay từ khay lên ô người đánh.
function Pop({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 10, bounciness: 7 }).start();
  }, [v]);
  const opacity = v.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [70, 0] });
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  return <Animated.View style={{ opacity, transform: [{ translateY }, { scale }] }}>{children}</Animated.View>;
}

function Bump({ value, style }: { value: number; style: any }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    Animated.sequence([
      Animated.timing(v, { toValue: 1.25, duration: 140, useNativeDriver: true }),
      Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 8 }),
    ]).start();
  }, [value, v]);
  return <Animated.Text maxFontSizeMultiplier={1} style={[style, { transform: [{ scale: v }] }]}>{value}</Animated.Text>;
}

// Viền vàng của người đang đánh, tỏa sáng một nhịp khi tới lượt.
function TurnCard({ cur, style, children }: { cur: boolean; style: any; children: ReactNode }) {
  const v = useRef(new Animated.Value(cur ? 1 : 0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: cur ? 1 : 0, duration: 200, useNativeDriver: false }).start();
    if (cur) {
      pulse.setValue(1);
      Animated.timing(pulse, { toValue: 0, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
    }
  }, [cur, v, pulse]);
  const borderColor = v.interpolate({ inputRange: [0, 1], outputRange: ['rgba(255,255,255,0.16)', GOLD] });
  const borderWidth = v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] });
  const shadowRadius = pulse.interpolate({ inputRange: [0, 1], outputRange: [10, 22] });
  return (
    <Animated.View style={[style, { borderColor, borderWidth, shadowColor: cur ? GOLD : '#000', shadowOpacity: cur ? 0.45 : 0.4, shadowRadius, shadowOffset: { width: 0, height: cur ? 0 : 8 } }]}>
      {children}
      {cur ? <View style={st.nowBox} pointerEvents="none"><Text style={st.now}>ĐANG ĐÁNH</Text></View> : null}
    </Animated.View>
  );
}

// Bi để chạm: nhảy nhẹ một nhịp khi chọn, mờ đi khi đã vào lỗ hoặc đã hạ.
function TapBall({ n, size, off, label, onPress }: { n: number; size: number; off: boolean; label: string; onPress: () => void }) {
  const v = useRef(new Animated.Value(1)).current;
  const o = useRef(new Animated.Value(off ? 0.25 : 1)).current;
  const y = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (!first.current && !off) {
      y.setValue(-36);
      Animated.spring(y, { toValue: 0, speed: 10, bounciness: 8, useNativeDriver: true }).start();
    }
    first.current = false;
    Animated.timing(o, { toValue: off ? 0.25 : 1, duration: 250, useNativeDriver: true }).start();
  }, [off, o, y]);
  const hop = () => {
    v.stopAnimation();
    v.setValue(1);
    Animated.sequence([
      Animated.timing(v, { toValue: 0.9, duration: 70, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 1.06, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(v, { toValue: 1, speed: 30, bounciness: 6, useNativeDriver: true }),
    ]).start();
  };
  return (
    <Press scale={1} label={label} onPress={() => { hop(); onPress(); }}>
      <Animated.View style={[st.shadow, { opacity: o, transform: [{ translateY: y }, { scale: v }] }]}><Ball n={n} size={size} /></Animated.View>
    </Press>
  );
}

/* ---------- bảng trượt từ dưới lên ---------- */
let sheetsUp = 0; // có bảng đang mở thì không kéo Bí kíp ra
const sheetUp = () => sheetsUp > 0;
function BottomSheet({ open, onClose, closeTitle = 'Huỷ', children }: { open: boolean; onClose: () => void; closeTitle?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState(open);
  const want = useRef(open);
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardWillShow', (e) => setKb(e.endCoordinates.height));
    const b = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  const openedAt = useRef(0);
  // Chạm đúp để mở bảng thì cú chạm thứ hai không được đóng bảng ngay.
  const tapOut = () => { if (Date.now() - openedAt.current > 350) onClose(); };
  useEffect(() => {
    want.current = open;
    if (open) {
      openedAt.current = Date.now();
      setShown(true);
      y.setValue(1);
      Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 5 }).start();
    } else if (shown) {
      Animated.timing(y, { toValue: 1, duration: 180, useNativeDriver: true }).start(() => {
        // Đang đóng mà có lệnh mở lại thì giữ bảng, nếu không nút mở sẽ bị kẹt.
        if (!want.current) setShown(false);
      });
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!shown) return;
    sheetsUp++;
    return () => { sheetsUp--; };
  }, [shown]);
  if (!shown) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, pointerEvents: open ? 'auto' : 'none' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)', opacity: y.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
        <Pressable style={{ flex: 1 }} onPress={tapOut} accessibilityLabel="Đóng" />
      </Animated.View>
      <Animated.View style={[st.sheet, { bottom: kb, paddingBottom: (kb ? 0 : insets.bottom) + 14, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, 600] }) }] }]}>
        {children}
        <Btn title={closeTitle} kind="light" onPress={onClose} style={{ marginTop: 10 }} />
      </Animated.View>
      </View>
    </Modal>
  );
}

/* ---------- màn chia bài ---------- */
function Setup({ S, update, onMenu }: { S: Saved; update: Update; onMenu: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [final, setFinal] = useState(false);
  useEffect(() => {
    // Đợi bảng kết thúc ván đóng hẳn: iOS không mở được 2 bảng cùng lúc.
    if (Math.max(S.sc.A, S.sc.B, S.sc.C) < CHAIN) return;
    const t = setTimeout(() => setFinal(true), 450);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const rk = (['A', 'B', 'C'] as P[]).sort((x, y) => S.sc[x] - S.sc[y]);
  const bs = Math.min(64, Math.floor((width - 28 - 32 - 4 * 12) / 5));
  const pick = (r: number) => {
    tap();
    update((s) => {
      const a = [...s.a];
      const i = a.indexOf(r);
      if (i >= 0) a.splice(i, 1);
      else if (a.length < s.n) a.push(r);
      return { ...s, a };
    });
  };
  return (
    <View style={[st.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 12 }]}>
      <View style={st.header}>
        <BackBtn />
        <Text style={st.h1}>Ván {S.game}: chia bài</Text>
        <Text style={[st.score, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{scores(S)}</Text>
        <GearBtn onPress={onMenu} />
      </View>
      <View style={[st.glass, { padding: 16, gap: 10 }]}>
        <Text style={st.h2}>Nhập bài của bạn</Text>
        <Text style={st.label}>Số lá mỗi người</Text>
        <View style={st.row}>
          {CARDS.map((n) => (
            <Btn key={n} title={`${n} lá`} kind={S.n === n ? 'gold' : 'glass'} style={{ flex: 1 }}
              onPress={() => { tap(); update((s) => setCards(s, n)); }} />
          ))}
        </View>
        <Text style={st.label}>Chạm các lá trên tay bạn (đã chọn {S.a.length}/{S.n})</Text>
        <View style={st.grid}>
          {Array.from({ length: 13 }, (_, i) => i + 1).map((r) => {
            const on = S.a.includes(r);
            return (
              <Press key={r} onPress={() => pick(r)} scale={0.88} label={`Lá ${R(r)}`}>
                <View style={[{ opacity: on ? 1 : 0.3, borderRadius: bs, padding: 3, borderWidth: 3, borderColor: on ? GOLD : 'transparent' }]}>
                  <Ball n={r} size={bs - 6} />
                </View>
              </Press>
            );
          })}
        </View>
        <Text style={st.label}>Ai phá bi</Text>
        <View style={st.row}>
          {order(S).map((p) => (
            <Btn key={p} title={name(S, p)} kind={S.brk === p ? 'gold' : 'glass'} style={{ flex: 1 }}
              onPress={() => { tap(); update((s) => ({ ...s, brk: p })); }} />
          ))}
        </View>
      </View>
      <View style={{ flex: 1 }} />
      <Btn title="Bắt đầu ván" kind="gold" big disabled={S.a.length !== S.n}
        onPress={() => { thump(); update((s) => ({ ...s, phase: 'play', ev: [] })); }} />
      <SureBtn title="Chơi lại từ ván 1" sure="Bấm lần nữa để xoá hết điểm" style={{ marginTop: 10, backgroundColor: 'rgba(255,255,255,0.12)' }} onPress={() => update(restart)} />
      <Text style={[st.label, { textAlign: 'center', marginTop: 10 }]}>Bi 1–13 ứng với lá A–K. Bi 14, 15 là bi mồi. · v{VERSION}</Text>
      <BottomSheet open={final} onClose={() => setFinal(false)}>
        <View style={{ gap: 6 }}>
          <Text style={st.sheetH}>Chuỗi ván kết thúc</Text>
          {rk.map((p, i) => <Text key={p} style={st.sheetP}>{['Hạng nhất', 'Thua nhì', 'Thua nhất'][i]}: {name(S, p)} ({S.sc[p]} điểm)</Text>)}
          <Btn title="Chơi chuỗi mới" kind="gold" big onPress={() => { thump(); setFinal(false); update(restart); }} />
        </View>
      </BottomSheet>
    </View>
  );
}

/* ---------- màn chơi ---------- */
function Play({ S, update, onMenu }: { S: Saved; update: Update; onMenu: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const D = useMemo(() => derive(S), [S]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const over = D.over;
  useEffect(() => {
    if (over) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      open({ k: 'end', w: over, left: D.cnt });
    }
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const T = D.turn;
  const live = useRef(false);
  const at = useRef(0);
  const lastPlus = useRef(0);
  const open = (s: Sheet) => { live.current = true; at.current = Date.now(); setSheet(s); setSheetOpen(true); };
  // Đổi nội dung ngay trong bảng đang mở.
  const go = (s: Sheet) => { if (!live.current) return; if (s?.k !== sheet?.k) at.current = Date.now(); setSheet(s); };
  const close = () => { live.current = false; setSheetOpen(false); };
  // Việc không làm đổi gì thì không ghi, để mỗi lần "Hoàn tác" đều thấy tác dụng.
  const push = (e: Ev) => update((s) => (changes(s, e) ? { ...s, ev: [...s.ev, e] } : s));
  // Chạm đúp: bảng vừa đổi hoặc đang đóng thì bỏ qua cú chạm thừa.
  const fresh = () => !live.current || Date.now() - at.current < 250;
  const once = (f: () => void) => { if (fresh()) return; close(); f(); };
  const turn = (p: P) => { tap(); push({ t: 'turn', p }); };
  const plus = (p: P) => {
    // Chạm đúp chỉ cộng 1 lá.
    if (Date.now() - lastPlus.current < 400) return;
    lastPlus.current = Date.now();
    warn();
    if (p === 'A') open({ k: 'draw' });
    else push({ t: 'draw', p });
  };
  // Giữ nút +1 để bớt lá. A luôn còn ít nhất 1 lá vì lá cuối phải đánh vào mới hết.
  const less = (p: P) => {
    if (D.cnt[p] <= (p === 'A' ? 1 : 0)) return;
    thump();
    if (p === 'A') open({ k: 'less' });
    else push({ t: 'adj', p, n: -1 });
  };
  const lastBack = useRef(0);
  const back = (p: P, b: number) => {
    // Bi bên cạnh dồn vào chỗ trống, chạm đúp không được trả thêm bi đó.
    if (Date.now() - lastBack.current < 400) return;
    lastBack.current = Date.now();
    tap();
    push({ t: 'back', p, b });
  };
  const lastTap = useRef({ b: 0, at: 0 });
  const tray = (b: number) => {
    const twice = lastTap.current.b === b && Date.now() - lastTap.current.at < 400;
    lastTap.current = { b, at: Date.now() };
    if (twice) return;
    // Bi 14, 15 không nằm trong ô nào nên chạm lại ngay ở khay là trả về.
    if (b > 13 && D.pot.has(b)) back(T, b);
    else { tap(); push({ t: 'tap', p: T, b }); }
  };

  const inner = width - 28;
  const gridBall = Math.min(64, Math.floor((inner - 28) / 5) - 8, Math.floor((height - insets.top - insets.bottom) * 0.075));

  return (
    <View style={[st.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View style={st.header}>
        <BackBtn />
        <Text style={[st.h1, { fontSize: 20, flexGrow: 1, flexShrink: 0, flexBasis: 'auto' }]} numberOfLines={1}>Ván {S.game}</Text>
        <Text style={[st.score, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{scores(S)}</Text>
        <Btn title="Hoàn tác" disabled={!S.ev.length} style={st.hbtn} onPress={() => { tap(); update((s) => ({ ...s, ev: s.ev.slice(0, -1) })); }} />
        <Btn title="Hết ván" style={st.hbtn} onPress={() => { tap(); open({ k: 'end', w: D.over, left: D.cnt }); }} />
        <GearBtn onPress={onMenu} />
      </View>

      <View style={[st.row, { flex: 1 }]}>
        {(['C', 'B'] as Opp[]).map((p) => <Zone key={p} p={p} S={S} D={D} onTurn={() => turn(p)} onPlus={() => plus(p)} onLess={() => less(p)} onBack={(b) => back(p, b)} />)}
      </View>

      <MyZone S={S} D={D} onTurn={() => turn('A')} onPlus={() => plus('A')} onLess={() => less('A')} onBack={(b) => back('A', b)} />

      <View style={[st.glass, st.tray]}>
        <View style={[st.row, { alignItems: 'center' }]}>
          <View style={{ flex: 1 }}>
            <Text style={st.prompt} numberOfLines={1} adjustsFontSizeToFit>{who(S, T)} đang đánh</Text>
          </View>
          <Text style={st.nextT} numberOfLines={1}>Kế tiếp: {who(S, next(S, T))}</Text>
        </View>
        <View style={st.g15}>
          {Array.from({ length: 15 }, (_, i) => i + 1).map((r) => (
            <View key={r} style={{ width: '20%', alignItems: 'center', paddingVertical: height < 800 ? 3 : 8 }}>
              <TapBall n={r} size={gridBall} off={D.pot.has(r)} label={`Bi ${r}`} onPress={() => tray(r)} />
            </View>
          ))}
        </View>
      </View>

      <BottomSheet open={sheetOpen} onClose={close} closeTitle="Huỷ">
        {sheet && <SheetBody sheet={sheet} D={D} S={S} setSheet={go} push={(e) => once(() => push(e))} update={(f) => once(() => update(f))} />}
      </BottomSheet>
    </View>
  );
}

const Plus = ({ title, label, onPress, onLongPress }: { title: string; label: string; onPress: () => void; onLongPress: () => void }) => (
  <Press label={label} onPress={onPress} onLongPress={onLongPress} style={st.plus}><Text style={st.plusT}>{title}</Text></Press>
);

function Scores({ S, update, onReset }: { S: Saved; update: Update; onReset: () => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.sheetH}>Sửa ván và điểm</Text>
      <Stepper name="Ván" value={S.game} min={1} onStep={(n) => update((s) => ({ ...s, game: Math.max(1, s.game + n) }))} />
      {order(S).map((p) => (
        <Stepper key={p} name={`Điểm ${name(S, p)}`} value={S.sc[p]} onStep={(n) => update((s) => ({ ...s, sc: { ...s.sc, [p]: Math.max(0, s.sc[p] + n) } }))} />
      ))}
      <SureBtn title="Chơi lại từ ván 1" sure="Bấm lần nữa: xoá điểm, chia bài lại" style={{ minHeight: 48, marginTop: 4 }} onPress={onReset} />
    </View>
  );
}

// Ô nhập tự giữ chữ đang gõ để bộ gõ tiếng Việt không bị ngắt.
function Names({ S, update }: { S: Saved; update: Update }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.sheetH}>Đổi tên người chơi</Text>
      {(['A', 'B', 'C'] as P[]).map((p) => (
        <View key={p} style={[st.row, { alignItems: 'center' }]}>
          <Text style={[st.sheetP, { width: 92 }]}>{p === 'A' ? 'A (bạn)' : p === 'B' ? 'B (phải)' : 'C (trái)'}</Text>
          <TextInput style={st.input} defaultValue={S.nm[p]} placeholder={p} placeholderTextColor="#a39e92" maxLength={NAME_MAX} maxFontSizeMultiplier={1}
            autoCorrect={false} autoCapitalize="words" returnKeyType="done" accessibilityLabel={`Tên ${p}`} onChangeText={(x) => update((s) => setName(s, p, x))} />
        </View>
      ))}
    </View>
  );
}

function Settings({ S, update, go, onTips }: { S: Saved; update: Update; go: (m: Menu) => void; onTips: () => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.sheetH}>Cài đặt</Text>
      <Text style={st.sheetP}>Số lá chia mỗi người</Text>
      <View style={[st.row, { gap: 8 }]}>
        {CARDS.map((n) => (
          <View key={n} style={{ flex: 1 }}>
            <Btn title={`${n} lá`} kind={S.dn === n ? 'gold' : 'light'} onPress={() => { tap(); update((s) => setCards(s, n)); }} />
          </View>
        ))}
      </View>
      {S.phase === 'play' && S.dn !== S.n ? <Text style={[st.sheetP, { color: '#555' }]}>Ván này vẫn {S.n} lá, ván sau chia {S.dn} lá.</Text> : null}
      <Text style={st.sheetP}>Thứ tự đánh, dùng cho mọi ván</Text>
      {([1, -1] as const).map((ord) => (
        <Btn key={ord} title={order({ ...S, ord }).map((p) => name(S, p)).join(' → ')} kind={S.ord === ord ? 'gold' : 'light'} onPress={() => { tap(); update((s) => ({ ...s, ord })); }} />
      ))}
      <Btn title="Đổi tên người chơi" kind="light" onPress={() => go('name')} style={{ minHeight: 48 }} />
      <Btn title="Sửa ván, điểm hoặc chơi lại từ đầu" kind="light" onPress={() => go('score')} style={{ minHeight: 48 }} />
      <Btn title="Bí kíp đánh (10 mẹo)" kind="light" onPress={onTips} style={{ minHeight: 48 }} />
      <Text style={[st.sheetP, { color: '#555', textAlign: 'center' }]}>Bida Bài {VERSION} · trong Xem Tivi</Text>
    </View>
  );
}

// Cỡ bi trong ô B, C khi xếp n bi một hàng.
const zoneBall = (width: number, n: number) => Math.min(59, Math.floor(((width - 38) / 2 - 22 - 3 * (n - 1)) / n));

// Ô của bạn: chạm chỗ nào cũng là chọn A. Bi to bằng ô B, C; quá 6 lá thì xuống hàng.
function MyZone({ S, D, onTurn, onPlus, onLess, onBack }: { S: Saved; D: State; onTurn: () => void; onPlus: () => void; onLess: () => void; onBack: (b: number) => void }) {
  const { width, height } = useWindowDimensions();
  const base = zoneBall(width, 3);
  const n = D.hand.length;
  const two = n > 6;
  const perRow = two ? Math.max(5, Math.ceil(n / 2)) : 6;
  const ball = two ? Math.min(base, Math.floor((width - 28 - 25 - 58 - 6 - 3 * (perRow - 1)) / perRow)) : base;
  const badge = <View style={st.who}><Text style={st.whoT}>{letter(S, 'A')}</Text></View>;
  const btn = <Plus title={two ? '+1' : '+1 lá'} label="A +1 lá" onPress={onPlus} onLongPress={onLess} />;
  const balls = (
    <View style={[st.myBalls, { width: perRow * ball + 3 * (perRow - 1) }]}>
      {D.hand.map((r) => {
        const off = D.out.A.includes(r);
        return (
          <Pop key={r}>
            {off
              ? <Press scale={0.88} label={`Lá ${R(r)} của bạn, đã hạ`} onPress={() => onBack(r)} style={[st.shadow, { opacity: 0.25 }]}><Ball n={r} size={ball} /></Press>
              : <View accessibilityLabel={`Lá ${R(r)} của bạn`} style={st.shadow}><Ball n={r} size={ball} /></View>}
          </Pop>
        );
      })}
    </View>
  );
  return (
    <Pressable onPress={onTurn} accessibilityLabel="Ô của bạn">
      <TurnCard cur={D.turn === 'A'} style={[st.glass, st.mine, { minHeight: base * 2 + (height < 800 ? 23 : 43) }]}>
        {two ? (
          <View style={[st.row, { gap: 6, alignItems: 'center' }]}>
            <View style={{ width: 58, alignItems: 'center', gap: 5 }}>
              {badge}
              <Text style={st.myCnt}>{D.cnt.A} lá</Text>
              {btn}
            </View>
            {balls}
          </View>
        ) : (
          <View style={{ gap: 6 }}>
            <View style={[st.row, { alignItems: 'center', gap: 6 }]}>
              {badge}
              <Text style={st.zoneName}>{who(S, 'A')}</Text>
              <Text style={[st.myCnt, { flex: 1 }]}>{D.cnt.A} lá</Text>
              {btn}
            </View>
            {balls}
          </View>
        )}
      </TurnCard>
    </Pressable>
  );
}

// Tên đầy đủ để đọc trong câu; chưa đặt tên thì A là "Bạn".
const who = (S: Saved, p: P) => (p === 'A' && name(S, p) === 'A' ? 'Bạn' : name(S, p));
const letter = (S: Saved, p: P) => [...name(S, p)][0].toUpperCase();

function Zone({ p, S, D, onTurn, onPlus, onLess, onBack }: { p: Opp; S: Saved; D: State; onTurn: () => void; onPlus: () => void; onLess: () => void; onBack: (b: number) => void }) {
  const hits = D.hit[p];
  const { width, height } = useWindowDimensions();
  const ball = zoneBall(width, hits.length > (height < 800 ? 6 : 9) ? 4 : 3);
  return (
    <Pressable style={{ flex: 1 }} onPress={onTurn} accessibilityLabel={`Ô của ${p}`}>
      <TurnCard cur={D.turn === p} style={[st.glass, st.zone]}>
        <View style={[st.row, { alignItems: 'center', gap: 6 }]}>
          <View style={st.who}><Text style={st.whoT}>{letter(S, p)}</Text></View>
          <Text style={[st.zoneName, { flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{name(S, p) !== p ? name(S, p) : p === 'B' ? 'Phải' : 'Trái'}</Text>
          <Bump value={D.cnt[p]} style={st.cnt} />
          <Text style={st.cntS}> lá</Text>
        </View>
        <View style={st.known}>
          {hits.length ? hits.map((r) => <Pop key={r}><Press scale={0.88} label={`Trả bi ${r} của ${p}`} onPress={() => onBack(r)} style={st.shadow}><Ball n={r} size={ball} /></Press></Pop>) : <Text style={st.lk}>Chưa đánh bi nào</Text>}
        </View>
        <View style={{ alignItems: 'flex-end' }}><Plus title="+1 lá" label={`${p} +1 lá`} onPress={onPlus} onLongPress={onLess} /></View>
      </TurnCard>
    </Pressable>
  );
}

function SheetBody({ sheet, D, S, setSheet, push, update }: {
  sheet: Exclude<Sheet, null>; D: State; S: Saved; setSheet: (s: Sheet) => void; push: (e: Ev) => void;
  update: Update;
}) {
  const { width } = useWindowDimensions();
  const pb = Math.min(56, Math.floor((width - 32 - 4 * 12) / 5));
  const picks = (list: number[], on: (r: number) => void) => (
    <View style={[st.grid, { marginVertical: 8 }]}>
      {list.map((r) => <Press key={r} onPress={() => { tap(); on(r); }} scale={0.88} label={`Lá ${R(r)}`}><View style={st.shadow}><Ball n={r} size={pb} /></View></Press>)}
    </View>
  );
  if (sheet.k === 'draw') return (
    <View>
      <Text style={st.sheetH}>Bạn bốc được lá nào?</Text>
      {picks(drawable(D), (r) => push({ t: 'draw', p: 'A', d: r }))}
    </View>
  );
  if (sheet.k === 'less') return (
    <View>
      <Text style={st.sheetH}>Bỏ lá nào của bạn?</Text>
      {picks([...new Set(D.a)], (r) => push({ t: 'adj', p: 'A', n: -1, d: r }))}
    </View>
  );
  if (sheet.k === 'end') {
    const { w, left } = sheet;
    return (
      <View style={{ gap: 8 }}>
        <Text style={st.sheetH}>{D.over ? `${who(S, D.over)} hết bài, thắng ván ${S.game}!` : `Kết thúc ván ${S.game}`}</Text>
        <Text style={st.sheetP}>Ai thắng ván?</Text>
        <View style={[st.row, { gap: 8 }]}>
          {order(S).map((p) => (
            <Btn key={p} title={name(S, p)} kind={w === p ? 'gold' : 'light'} style={{ flex: 1 }} onPress={() => { tap(); setSheet({ ...sheet, w: p }); }} />
          ))}
        </View>
        {w && (
          <>
            <Text style={st.sheetP}>Số lá còn lại, mỗi lá 1 điểm. Sai thì sửa:</Text>
            {order(S).filter((p) => p !== w).map((p) => (
              <Stepper key={p} name={`${who(S, p)} còn`} value={left[p]} onStep={(n) => setSheet({ ...sheet, left: { ...left, [p]: left[p] + n } })} />
            ))}
            <Btn title="Cộng điểm, sang ván mới" kind="gold" big onPress={() => {
              thump();
              const sc = { ...S.sc };
              for (const p of ['A', 'B', 'C'] as P[]) if (p !== w) sc[p] += left[p];
              update((s) => ({ ...newGame({ ...s, sc }), game: s.game + 1, brk: next(s, s.brk) }));
            }} />
          </>
        )}
      </View>
    );
  }
  return null;
}

const glass = {
  backgroundColor: 'rgba(255,255,255,0.075)',
  borderColor: 'rgba(255,255,255,0.16)',
  borderWidth: 1,
  borderRadius: 26,
};

const st = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#0b0f14' },
  screen: { flex: 1, paddingHorizontal: 14, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  h1: { color: '#fff', fontSize: 23, fontWeight: '800', flex: 1 },
  h2: { color: '#fff', fontSize: 22, fontWeight: '800' },
  score: { color: '#c9d2db', fontSize: 15, fontWeight: '600' },
  label: { color: '#b7c2cc', fontSize: 15 },
  row: { flexDirection: 'row', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  btn: { minHeight: 40, paddingHorizontal: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontSize: 16, fontWeight: '700' },
  btnBig: { minHeight: 58, borderRadius: 18 },
  btnBigT: { fontSize: 22, fontWeight: '800' },
  step: { width: 56, height: 48, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.08)', alignItems: 'center', justifyContent: 'center' },
  stepT: { fontSize: 30, lineHeight: 34, fontWeight: '800', color: '#1d1d1d' },
  hbtn: { minHeight: 34, paddingHorizontal: 8 },
  backBtn: { minHeight: 44, paddingLeft: 8, paddingRight: 12, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  glass,
  shadow: { shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 7, shadowOffset: { width: 0, height: 5 } },
  zone: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, gap: 6, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  who: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#f2efe6', alignItems: 'center', justifyContent: 'center' },
  whoT: { color: '#222', fontWeight: '800', fontSize: 16 },
  zoneName: { color: '#fff', fontSize: 18, fontWeight: '700' },
  cnt: { color: '#fff', fontSize: 37, fontWeight: '800' },
  cntS: { color: '#9aa7b4', fontSize: 13, marginTop: 12 },
  known: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 3, alignContent: 'flex-start' },
  plus: { minHeight: 38, minWidth: 54, paddingHorizontal: 8, borderRadius: 13, backgroundColor: '#ec4b2f', alignItems: 'center', justifyContent: 'center' },
  plusT: { color: '#fff', fontSize: 18, fontWeight: '800' },
  lk: { color: '#b7c2cc', fontSize: 15 },
  mine: { justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 10 },
  myBalls: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, alignSelf: 'center' },
  nowBox: { position: 'absolute', top: -9, left: 0, right: 0, alignItems: 'center' },
  now: { backgroundColor: GOLD, color: '#1b1b1b', fontSize: 11, lineHeight: 16, fontWeight: '800', paddingHorizontal: 9, borderRadius: 8, overflow: 'hidden' },
  nextT: { color: '#e8edf2', fontSize: 16, flexShrink: 1 },
  input: { flex: 1, minHeight: 46, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d8d3c6', paddingHorizontal: 14, fontSize: 20, fontWeight: '600', color: '#1d1d1d' },
  myCnt: { color: '#cfd8e0', fontSize: 18, fontWeight: '700' },
  tray: { backgroundColor: 'rgba(28,120,84,0.36)', borderColor: 'rgba(120,220,170,0.25)', padding: 12 },
  prompt: { color: '#ffd23f', fontSize: 24, fontWeight: '800' },
  g15: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#f6f3ea', borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 18 },
  sheetH: { fontSize: 23, fontWeight: '800', color: '#1d1d1d' },
  sheetP: { fontSize: 17, color: '#1d1d1d', lineHeight: 25 },
});
