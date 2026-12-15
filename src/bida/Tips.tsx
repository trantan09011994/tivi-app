import { memo, MutableRefObject, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text as RNText, TextProps, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOLD, Spin, Table, TIPS } from './tips-data';

const Text = (props: TextProps) => <RNText maxFontSizeMultiplier={1} {...props} />;

const Rich = ({ t, style }: { t: string; style: any }) => (
  <Text style={style}>
    {t.split(/(<em>.*?<\/em>|<b>.*?<\/b>)/).filter(Boolean).map((x, i) => {
      const k = x.startsWith('<em>') ? st.em : x.startsWith('<b>') ? st.b : null;
      return k ? <Text key={i} style={k}>{x.replace(/<.*?>/g, '')}</Text> : x;
    })}
  </Text>
);

const Card = memo(function Card({ i, w }: { i: number; w: number }) {
  const c = TIPS[i];
  const id = `tip${i}`;
  return (
    <View style={st.card}>
      <View style={st.row}>
        <View style={st.no}><Text style={st.noT}>{i + 1}</Text></View>
        <Text style={st.title} numberOfLines={1} adjustsFontSizeToFit>{c.t}</Text>
        <View style={st.tag}><Text style={st.tagT}>{c.tag}</Text></View>
      </View>
      <Rich t={c.use} style={st.use} />
      <Table id={id} w={w - 34}>{c.draw(id)}</Table>
      <View style={st.spin}>
        {'two' in c ? c.two.map((s, k) => (
          <View key={k} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Spin id={`${id}s${k}`} at={s.at} size={50} />
            <View style={{ flex: 1 }}>
              <Text style={st.lab}>{s.t}</Text>
              <Text style={[st.how, { fontSize: 16, lineHeight: 21 }]}>{s.how}</Text>
            </View>
          </View>
        )) : (
          <>
            <Spin id={`${id}s`} at={c.spin} />
            <View style={{ flex: 1 }}>
              <Text style={st.lab}>Đặt đầu cơ</Text>
              <Text style={st.how}>{c.how}</Text>
              <Text style={st.cb}>Bi trắng: {c.cb}</Text>
            </View>
          </>
        )}
      </View>
      <View style={{ gap: 10 }}>
        {c.steps.map((s, k) => (
          <View key={k} style={[st.row, { alignItems: 'flex-start' }]}>
            <View style={st.sn}><Text style={st.snT}>{k + 1}</Text></View>
            <Rich t={s} style={st.step} />
          </View>
        ))}
      </View>
    </View>
  );
});

/* ---------- lớp Bí kíp: kéo từ mép phải để mở ---------- */
const EDGE = 24;
const LAST = TIPS.length - 1;

export function TipsLayer({ children, opener, blocked }: { children: ReactNode; opener: MutableRefObject<() => void>; blocked: () => boolean }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [on, setOn] = useState(false); // lớp đang được vẽ
  const [page, setPage] = useState(0);
  const x = useRef(new Animated.Value(width)).current; // 0 = mở hẳn, width = đóng hẳn
  const px = useRef(new Animated.Value(0)).current; // vị trí dãy thẻ
  const want = useRef(false);
  const now = useRef({ width, page: 0, drag: '' as '' | 'open' | 'close' | 'page' });
  now.current.width = width;
  now.current.page = page;

  const f = useMemo(() => {
    const N = now.current;
    const spring = (v: Animated.Value, toValue: number) => Animated.spring(v, { toValue, useNativeDriver: true, speed: 18, bounciness: 0 }).start();
    const show = () => { want.current = true; setOn(true); spring(x, 0); };
    const hide = () => {
      want.current = false;
      // Đang đóng mà mở lại thì giữ nguyên.
      Animated.timing(x, { toValue: N.width, duration: 200, useNativeDriver: true }).start(() => { if (!want.current) setOn(false); });
    };
    const go = (i: number) => {
      const k = Math.max(0, Math.min(LAST, i));
      setPage(k);
      spring(px, -k * N.width);
    };
    const first = () => { setPage(0); px.setValue(0); };
    const horiz = (g: { dx: number; dy: number }) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
    // Kéo đủ xa, hoặc vuốt nhanh: -1 là sang trái, 1 là sang phải.
    const dir = (g: { dx: number; vx: number }) => {
      const s = Math.sign(g.dx);
      return Math.abs(g.dx) > N.width * 0.22 || (Math.abs(g.dx) > 20 && g.vx * s > 0.3) ? s : 0;
    };
    const end = (g: { dx: number; vx: number }) => {
      const d = N.drag;
      N.drag = '';
      if (d === 'open') { if (dir(g) < 0) show(); else hide(); }
      else if (d === 'close') { if (dir(g) > 0) hide(); else show(); }
      else if (d === 'page') go(N.page - dir(g));
    };
    const edge = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => !want.current && !blocked() && g.numberActiveTouches === 1 && g.dx < 0 && horiz(g) && g.moveX - g.dx > N.width - EDGE,
      onPanResponderGrant: () => { N.drag = 'open'; want.current = true; first(); x.setValue(N.width); setOn(true); },
      onPanResponderMove: (_, g) => x.setValue(N.width + Math.min(0, g.dx)),
      onPanResponderRelease: (_, g) => end(g),
      onPanResponderTerminate: () => end({ dx: 0, vx: 0 }),
      onPanResponderTerminationRequest: () => false,
    });
    const inner = PanResponder.create({
      onStartShouldSetPanResponder: () => true, // không cho chạm lọt xuống bàn chơi
      onMoveShouldSetPanResponderCapture: (_, g) => g.numberActiveTouches === 1 && horiz(g),
      onPanResponderGrant: () => { N.drag = ''; },
      onPanResponderMove: (_, g) => {
        if (!N.drag) {
          if (!want.current || !horiz(g)) return;
          N.drag = g.dx > 0 && (N.page === 0 || g.moveX - g.dx < EDGE) ? 'close' : 'page';
        }
        if (N.drag === 'close') x.setValue(Math.max(0, g.dx));
        else px.setValue(-N.page * N.width + ((N.page === 0 && g.dx > 0) || (N.page === LAST && g.dx < 0) ? g.dx * 0.3 : g.dx));
      },
      onPanResponderRelease: (_, g) => end(g),
      onPanResponderTerminate: () => end({ dx: 0, vx: 0 }),
      onPanResponderTerminationRequest: () => false,
    });
    const open = () => { if (want.current) return; first(); x.setValue(N.width); show(); };
    return { edge, inner, hide, go, open };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { opener.current = f.open; }, [f, opener]);

  return (
    <View style={{ flex: 1 }} {...f.edge.panHandlers}>
      {children}
      {on && (
        <Animated.View style={[st.layer, { transform: [{ translateX: x }], paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]} {...f.inner.panHandlers}>
          <View style={[st.row, { paddingHorizontal: 14 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Về bàn" hitSlop={8} onPress={f.hide} style={({ pressed }) => [st.back, pressed && { opacity: 0.6 }]}>
              <Text style={st.backT}>‹ Bàn</Text>
            </Pressable>
            <Text style={st.h1} numberOfLines={1} adjustsFontSizeToFit>Bí kíp đánh</Text>
            <Text style={st.count}>{`${page + 1} / ${TIPS.length}`}</Text>
          </View>
          <View style={{ flex: 1, overflow: 'hidden' }}>
            <Animated.View style={{ flex: 1, transform: [{ translateX: px }] }}>
              {TIPS.map((_, i) => (Math.abs(i - page) > 1 ? null : (
                <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: i * width, width, paddingHorizontal: 14, justifyContent: 'center' }}>
                  <Card i={i} w={width - 28} />
                </View>
              )))}
            </Animated.View>
          </View>
          <View style={st.dots}>
            {TIPS.map((_, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Mẹo ${i + 1}`} hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }} onPress={() => f.go(i)}>
                <View style={[st.dot, i === page && st.dotOn]} />
              </Pressable>
            ))}
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#14181d', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { minHeight: 40, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center' },
  backT: { color: '#e8edf2', fontSize: 16, fontWeight: '700' },
  h1: { color: '#fff', fontSize: 28, fontWeight: '800', flex: 1 },
  count: { color: '#9aa7b4', fontSize: 16, fontWeight: '700' },
  card: { padding: 16, gap: 18, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.075)' },
  no: { width: 34, height: 34, borderRadius: 17, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  noT: { color: '#261a00', fontSize: 18, fontWeight: '800' },
  title: { color: '#fff', fontSize: 25, fontWeight: '800', flex: 1 },
  tag: { backgroundColor: '#dff3e8', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5 },
  tagT: { color: '#1e6b46', fontSize: 14, fontWeight: '800' },
  use: { color: '#cfd8e0', fontSize: 18, lineHeight: 25 },
  em: { color: GOLD, fontWeight: '700' },
  b: { color: '#fff', fontWeight: '800' },
  spin: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 18, padding: 12 },
  lab: { color: '#9aa7b4', fontSize: 13, fontWeight: '700' },
  how: { color: '#eef2f6', fontSize: 18, lineHeight: 25 },
  cb: { color: '#7fd1ff', fontSize: 15, lineHeight: 21, fontWeight: '600', marginTop: 2 },
  sn: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,210,63,0.16)', alignItems: 'center', justifyContent: 'center' },
  snT: { color: GOLD, fontSize: 15, fontWeight: '800' },
  step: { color: '#eef2f6', fontSize: 19, lineHeight: 26, flex: 1 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, height: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.28)' },
  dotOn: { width: 22, backgroundColor: GOLD },
});
