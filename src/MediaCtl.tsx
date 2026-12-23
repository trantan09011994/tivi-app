import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { type Ctl, type Track, useCtl } from './ctl';
import type { useEngine } from './engine';
import { Icon, Press, tap, Text } from './ui';
import { useYtTitle } from './yt';

// Lớp nút của app trên khung YouTube, cùng kiểu với kênh tivi: chạm hình hiện nút, 3 giây tự ẩn; giữa là lùi 10 giây,
// dừng/phát, tới 10 giây; thanh tua có chấm kéo được; hàng dưới: Phụ đề, Tốc độ, Chất lượng (bảng nhỏ ngay trong khung),
// tiếng, toàn màn hình. Góc trên phải là nút Thoát. "Chất lượng" mở nút gốc của YouTube để chọn mức hình.
// Đang có quảng cáo thì app nhường chạm cho YouTube để bấm Bỏ qua.
const DARK = 'rgba(0,0,0,0.4)';
const mmss = (t: number) => {
  t = Math.max(0, Math.floor(t));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
type Sheet = 'au' | 'cc' | 'rate' | null;

export function MediaCtl({ e, wide, tall = false, insets, onFull, onExit, focus, dual }: { e: ReturnType<typeof useEngine>; wide: boolean; tall?: boolean; insets: EdgeInsets; onFull: () => void; onExit: () => void; focus: boolean; dual: boolean }) {
  const key = e.web;
  const c = useCtl(key);
  const name = useYtTitle(e.ch);
  const [ui, setUi] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [poke, setPoke] = useState(0);
  const [fh, setFh] = useState(220);
  const fade = useRef(new Animated.Value(0)).current;
  const run = (k: string, v?: number | string) => e.js(key, `window.__xtCtl&&__xtCtl(${JSON.stringify(k)},${JSON.stringify(v ?? null)})`);
  const act = (f: () => void) => () => (tap(), setPoke((n) => n + 1), f());
  useEffect(() => {
    Animated.timing(fade, { toValue: ui ? 1 : 0, duration: 180, useNativeDriver: true }).start();
    if (!ui || sheet) return;
    const t = setTimeout(() => setUi(false), c?.p === false ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [ui, poke, sheet, c?.p]);
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 2000);
    return () => clearInterval(t);
  }, []);
  const side = wide ? Math.max(insets.left, insets.right, 16) : 14;
  const low = wide ? Math.max(insets.bottom, 10) : 8;
  const full = (
    <Press label={wide ? 'Thu nhỏ' : 'Toàn màn hình'} onPress={act(onFull)} style={st.sq}>
      <Icon name={wide ? 'small' : 'full'} size={20} />
    </Press>
  );
  const top = wide ? Math.max(insets.top, 12) : 8;
  // Thoát: đang mở lớn thì về khung nhỏ, đang khung nhỏ thì về kênh tivi vừa xem. Xem 2 kênh đã có nút đóng dưới khung.
  const outBtn = (
    <Press label={wide ? 'Thoát toàn màn hình' : 'Thoát YouTube, về kênh tivi'} onPress={act(wide ? onFull : onExit)} style={[st.pill, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
      <Icon name="close" size={16} />
      <Text style={st.pillT}>Thoát</Text>
    </Press>
  );
  const needOut = wide || !dual;
  // Video dọc kín màn, hoặc đang nhường chạm cho YouTube: nút Thoát luôn hiện.
  const exit = needOut && <View pointerEvents="box-none" style={{ position: 'absolute', zIndex: 7, right: side, top }}>{outBtn}</View>;
  // Đang dùng nút gốc của trang: chỉ còn một nút nhỏ để về nút của app.
  if (c?.goc)
    return (
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>
        {/* Đặt giữa mép trái để không che hàng nút trên và thanh dưới của YouTube. */}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: side, top: 0, bottom: 0, justifyContent: 'center', gap: 10 }}>
          <Press label="Về nút của app" onPress={act(() => run('goc', 0))} style={[st.pill, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
            <Text style={st.pillT}>‹ Nút app</Text>
          </Press>
          {wide && outBtn}
        </View>
      </View>
    );
  // Trang đang hiện danh sách tập, bảng đăng nhập hay báo lỗi (không có video đang chạy): nhường chạm cho trang.
  if (!e.cinema || !c || Date.now() - c.at > 4000 || c.ad || !(c.d > 0 || c.p))
    return <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>{exit}</View>;
  const cc = (c?.sub ?? []).length > 0;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]} onLayout={(ev) => setFh(ev.nativeEvent.layout.height)}>
      <Pressable accessibilityLabel="Hiện hoặc ẩn nút" style={StyleSheet.absoluteFill} onPress={() => setUi(!ui)} />
      <Animated.View pointerEvents={ui ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)' }]} />
        <View pointerEvents="box-none" style={[st.row, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
          <View style={{ flex: 1, paddingRight: tall ? 100 : 0 }} pointerEvents="none">
            <Text style={{ fontSize: wide ? 18 : 15, fontWeight: '800' }} numberOfLines={1}>{name}</Text>
          </View>
          {needOut && !tall && outBtn}
        </View>
        <View pointerEvents="box-none" style={st.mid}>
          <Press label="Lùi 10 giây" onPress={act(() => run('seek', -10))} style={st.round}><Icon name="back10" size={26} /></Press>
          <Press label={c?.p ? 'Dừng' : 'Phát'} onPress={act(() => run('play'))} style={[st.round, { width: 60, height: 60, borderRadius: 30 }]}><Icon name={c?.p ? 'pause' : 'play'} size={30} /></Press>
          <Press label="Tới 10 giây" onPress={act(() => run('seek', 10))} style={st.round}><Icon name="fwd10" size={26} /></Press>
        </View>
        {!!c?.d && <Seek c={c} keep={() => setPoke((n) => n + 1)} to={(t) => run('to', t)} side={side} bottom={low + 46} />}
        <View pointerEvents="box-none" style={[st.row, { alignItems: 'center', paddingHorizontal: side, paddingBottom: low }]}>
          {cc && <Press label="Chọn phụ đề" onPress={act(() => setSheet('cc'))} style={[st.pill, !!c?.cc && st.on]}><Text style={st.pillT}>Phụ đề</Text></Press>}
          <Press label="Chọn tốc độ" onPress={act(() => setSheet('rate'))} style={[st.pill, !!c && c.r !== 1 && st.on]}><Text style={st.pillT}>{`${c?.r && c.r !== 1 ? c.r : 1}x`}</Text></Press>
          <Press label="Chọn chất lượng bằng nút gốc của YouTube" onPress={act(() => (setUi(false), run('goc', 1)))} style={st.pill}><Text style={st.pillT}>{e.res ? `${e.res}p` : 'Chất lượng'}</Text></Press>
          <View style={{ flex: 1 }} />
          {(focus || !dual) && <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={st.sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>}
          {full}
        </View>
      </Animated.View>
      {tall && exit}
      <Pop open={sheet} c={c} close={() => (setSheet(null), setPoke((n) => n + 1))} pick={(k, v) => run(k, v)} side={side} bottom={low + 42} wide={wide} maxH={fh - low - 42 - (wide ? Math.max(insets.top, 12) : 6)} />
    </View>
  );
}

function Seek({ c, keep, to, side, bottom }: { c: Ctl; keep: () => void; to: (t: number) => void; side: number; bottom: number }) {
  const [w, setW] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const live = useRef({ w: 1, d: 0, x0: 0, f: 0 });
  live.current.w = w;
  live.current.d = c.d;
  const clamp = (f: number) => Math.max(0, Math.min(1, f));
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (ev) => {
        tap();
        keep();
        live.current.x0 = ev.nativeEvent.locationX;
        live.current.f = clamp(ev.nativeEvent.locationX / live.current.w);
        setDrag(live.current.f);
      },
      onPanResponderMove: (_, g) => {
        keep();
        live.current.f = clamp((live.current.x0 + g.dx) / live.current.w);
        setDrag(live.current.f);
      },
      onPanResponderRelease: () => {
        if (live.current.d > 0) to(Math.min(live.current.d - 1, live.current.f * live.current.d));
        setTimeout(() => setDrag(null), 600); // chờ trang báo chỗ mới, chấm khỏi nhảy về chỗ cũ
      },
      onPanResponderTerminate: () => setDrag(null),
    }),
  ).current;
  // Giữa hai lần trang báo (mỗi giây), chấm vẫn chạy đều.
  const [, setT] = useState(0);
  useEffect(() => {
    if (!c.p) return;
    const t = setInterval(() => setT((x) => x + 1), 250);
    return () => clearInterval(t);
  }, [c.p]);
  const now = c.p ? c.t + (Date.now() - c.at) / 1000 * (c.r || 1) : c.t;
  const f = drag ?? clamp(now / c.d);
  const r = drag !== null ? 11 : 7;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: side, right: side, bottom, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={st.tm}>{mmss(f * c.d)}</Text>
      <View accessibilityLabel="Thanh tua" style={{ flex: 1, height: 44, justifyContent: 'center' }} onLayout={(ev) => setW(ev.nativeEvent.layout.width || 1)} {...pan.panHandlers}>
        <View pointerEvents="none" style={{ height: drag !== null ? 5 : 3, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' }}>
          <View style={{ width: f * w, height: '100%', borderRadius: 3, backgroundColor: '#fff' }} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: f * w - r, top: 22 - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: '#fff' }} />
      </View>
      <Text style={st.tm}>{mmss(c.d)}</Text>
    </View>
  );
}

// 4.7.4: bảng chọn nhỏ mở ngay trong khung hình (không che trang bên dưới), chỉ có những gì phim đó có.
function Pop({ open, c, close, pick, side, bottom, wide, maxH }: { open: Sheet; c?: Ctl; close: () => void; pick: (k: string, v: number | string) => void; side: number; bottom: number; wide: boolean; maxH: number }) {
  if (!open) return null;
  const rows = (list: Track[], now: string, k: string, off?: string) => (
    <>
      {off !== undefined && <Row t={off} on={!now} go={() => (pick(k, ''), close())} />}
      {list.map((x) => <Row key={x.id} t={x.n} on={k === 'au' ? !!x.on : now === x.id} go={() => (pick(k, x.id), close())} />)}
    </>
  );
  const rates = (c?.rs?.length ? c.rs : [0.75, 1, 1.25, 1.5, 2]).filter((r) => r >= 0.5 && r <= 2);
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 9 }]}>
      <Pressable accessibilityLabel="Đóng bảng chọn" style={StyleSheet.absoluteFill} onPress={close} />
      <View style={[st.pop, { left: side, bottom, maxHeight: Math.max(90, maxH), width: open === 'rate' ? undefined : wide ? 300 : 230, right: open === 'rate' ? side : undefined }]}>
        <Text style={st.popH}>{open === 'au' ? 'Âm thanh' : open === 'cc' ? 'Phụ đề' : 'Tốc độ'}</Text>
        {open === 'rate' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {rates.map((r) => (
              <Press key={r} label={`${r}x`} onPress={() => (tap(), pick('rate', r), close())} style={[st.chip, (c?.r ?? 1) === r && st.on]}>
                <Text style={{ fontSize: 13.5, fontWeight: '700' }}>{`${r}x`}</Text>
              </Press>
            ))}
          </View>
        ) : (
          <ScrollView style={{ flexGrow: 0 }} indicatorStyle="white">
            {open === 'au' && rows(c?.au ?? [], '', 'au')}
            {open === 'cc' && rows(c?.sub ?? [], c?.cc ?? '', 'cc', 'Tắt')}
          </ScrollView>
        )}
      </View>
    </View>
  );
}
const Row = ({ t, on, go }: { t: string; on: boolean; go: () => void }) => (
  <Press label={t} onPress={() => (tap(), go())} style={st.rowI}>
    <Text style={{ width: 18, fontSize: 14, fontWeight: '900', color: '#6cc49b' }}>{on ? '✓' : ''}</Text>
    <Text style={{ fontSize: 14, fontWeight: on ? '700' : '500', flex: 1 }} numberOfLines={1}>{t}</Text>
  </Press>
);

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44 },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  sq: { width: 42, height: 42, borderRadius: 13, backgroundColor: DARK, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: DARK, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  on: { backgroundColor: 'rgba(108,196,155,0.28)', borderColor: 'rgba(108,196,155,0.7)' },
  pillT: { fontSize: 13, fontWeight: '700' },
  tm: { fontSize: 12, fontWeight: '600', color: '#eceef0', fontVariant: ['tabular-nums'] },
  pop: { position: 'absolute', backgroundColor: 'rgba(22,23,25,0.94)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  popH: { fontSize: 12, fontWeight: '700', color: '#9a9ea3', marginBottom: 4, marginLeft: 4 },
  rowI: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: 4, borderRadius: 8 },
  chip: { minWidth: 52, height: 34, paddingHorizontal: 10, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
});
