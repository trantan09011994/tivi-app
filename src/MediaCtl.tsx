import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { type Ctl, type Track, useCtl } from './ctl';
import type { useEngine } from './engine';
import { Icon, Press, tap, Text } from './ui';
import { useYtTitle } from './yt';

// 4.7.4: lớp nút riêng của app trên khung YouTube và trang phim (TV360, VieON, WeTV…), cùng kiểu với kênh tivi:
// chạm hình hiện nút, 3 giây tự ẩn; giữa là lùi 10 giây, dừng/phát, tới 10 giây; thanh tua có chấm kéo được;
// hàng dưới: Âm thanh, Phụ đề, Tốc độ (bảng chọn to trượt từ dưới lên), tiếng, toàn màn hình.
// "Nút YouTube" (YouTube) hay "Chạm trang" (trang phim) trả lại nút gốc của trang, vd để chọn Chất lượng hay bấm Bỏ qua quảng cáo.
const DARK = 'rgba(0,0,0,0.4)';
const mmss = (t: number) => {
  t = Math.max(0, Math.floor(t));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
type Sheet = 'au' | 'cc' | 'rate' | null;

export function MediaCtl({ e, wide, insets, onFull, focus, still }: { e: ReturnType<typeof useEngine>; wide: boolean; insets: EdgeInsets; onFull: () => void; focus: boolean; still: boolean }) {
  const key = e.web;
  const c = useCtl(key);
  const name = useYtTitle(e.ch);
  const site = !!e.ch.site;
  const [ui, setUi] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [poke, setPoke] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const run = (k: string, v?: number | string) => e.js(key, `window.__xtCtl&&__xtCtl(${JSON.stringify(k)},${JSON.stringify(v ?? null)})`);
  const act = (f: () => void) => () => (tap(), setPoke((n) => n + 1), f());
  useEffect(() => {
    Animated.timing(fade, { toValue: ui ? 1 : 0, duration: 180, useNativeDriver: true }).start();
    if (!ui || sheet) return;
    const t = setTimeout(() => setUi(false), c?.p === false ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [ui, poke, sheet, c?.p]);
  useEffect(() => {
    if (!focus) setUi(false);
  }, [focus]);
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 2000);
    return () => clearInterval(t);
  }, []);
  const side = wide ? Math.max(insets.left, insets.right, 16) : 10;
  const low = wide ? Math.max(insets.bottom, 10) : 8;
  const full = (
    <Press label={wide ? 'Thu nhỏ' : 'Toàn màn hình'} onPress={act(onFull)} style={st.sq}>
      <Icon name={wide ? 'small' : 'full'} size={20} />
    </Press>
  );
  // Đang dùng nút gốc của trang: chỉ còn một nút nhỏ để về nút của app.
  if (c?.goc)
    return (
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>
        <Press label="Về nút của app" onPress={act(() => run('goc', 0))} style={[st.pill, { position: 'absolute', left: side, top: wide ? Math.max(insets.top, 12) : 8 }]}>
          <Text style={st.pillT}>‹ Nút app</Text>
        </Press>
        {wide && <View style={{ position: 'absolute', right: 16, top: Math.max(insets.top, 12) }}>{full}</View>}
      </View>
    );
  // Trang đang hiện danh sách tập, bảng đăng nhập hay báo lỗi (không có video đang chạy): nhường chạm cho trang.
  if (!e.cinema || !c || Date.now() - c.at > 4000 || !(c.d > 0 || c.p))
    return wide ? <View style={{ position: 'absolute', zIndex: 6, right: 16, top: Math.max(insets.top, 12) }}>{full}</View> : null;
  const au = (c?.au ?? []).length > 1;
  const cc = (c?.sub ?? []).length > 0;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>
      <Pressable accessibilityLabel="Hiện hoặc ẩn nút" style={StyleSheet.absoluteFill} onPress={() => !still && focus && setUi(!ui)} />
      <Animated.View pointerEvents={ui ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)' }]} />
        <View pointerEvents="box-none" style={[st.row, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
          <View style={{ flex: 1 }} pointerEvents="none">
            <Text style={{ fontSize: wide ? 18 : 15, fontWeight: '800' }} numberOfLines={1}>{name}</Text>
          </View>
          <Press label={site ? 'Chạm trực tiếp vào trang' : 'Dùng nút gốc của YouTube'} onPress={act(() => (setUi(false), run('goc', 1)))} style={st.pill}>
            <Text style={st.pillT}>{site ? 'Chạm trang' : 'Nút YouTube'}</Text>
          </Press>
        </View>
        <View pointerEvents="box-none" style={st.mid}>
          <Press label="Lùi 10 giây" onPress={act(() => run('seek', -10))} style={st.round}><Icon name="back10" size={26} /></Press>
          <Press label={c?.p ? 'Dừng' : 'Phát'} onPress={act(() => run('play'))} style={[st.round, { width: 60, height: 60, borderRadius: 30 }]}><Icon name={c?.p ? 'pause' : 'play'} size={30} /></Press>
          <Press label="Tới 10 giây" onPress={act(() => run('seek', 10))} style={st.round}><Icon name="fwd10" size={26} /></Press>
        </View>
        {!!c?.d && <Seek c={c} keep={() => setPoke((n) => n + 1)} to={(t) => run('to', t)} side={side} bottom={low + 46} />}
        <View pointerEvents="box-none" style={[st.row, { alignItems: 'center', paddingHorizontal: side, paddingBottom: low }]}>
          {au && <Press label="Chọn âm thanh" onPress={act(() => setSheet('au'))} style={st.pill}><Text style={st.pillT}>♪ Âm thanh</Text></Press>}
          {cc && <Press label="Chọn phụ đề" onPress={act(() => setSheet('cc'))} style={[st.pill, !!c?.cc && st.on]}><Text style={st.pillT}>CC Phụ đề</Text></Press>}
          <Press label="Chọn tốc độ" onPress={act(() => setSheet('rate'))} style={[st.pill, !!c && c.r !== 1 && st.on]}><Text style={st.pillT}>{`${c?.r && c.r !== 1 ? c.r : 1}x`}</Text></Press>
          <View style={{ flex: 1 }} />
          <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={st.sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
          {full}
        </View>
      </Animated.View>
      <Bang open={sheet} c={c} close={() => (setSheet(null), setPoke((n) => n + 1))} pick={(k, v) => run(k, v)} yt={!site} />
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

// Bảng chọn to kiểu iPhone, trượt từ dưới lên, chỉ có những gì phim đó có.
function Bang({ open, c, close, pick, yt }: { open: Sheet; c?: Ctl; close: () => void; pick: (k: string, v: number | string) => void; yt: boolean }) {
  const rows = (list: Track[], now: string, k: string, off?: string) => (
    <View style={st.grp}>
      {off !== undefined && <Row t={off} on={!now} go={() => (pick(k, ''), close())} />}
      {list.map((x, i) => <Row key={x.id} t={x.n} on={k === 'au' ? !!x.on : now === x.id} last={i === list.length - 1} go={() => (pick(k, x.id), close())} />)}
    </View>
  );
  const rates = (c?.rs?.length ? c.rs : [0.75, 1, 1.25, 1.5, 2]).filter((r) => r >= 0.5 && r <= 2);
  return (
    <Modal visible={!!open} transparent animationType="slide" onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={close} />
      <View style={st.sheet}>
        <View style={st.grab} />
        <Text style={{ fontSize: 17, fontWeight: '800', textAlign: 'center', marginBottom: 6 }}>{open === 'au' ? 'Âm thanh' : open === 'cc' ? 'Phụ đề' : 'Tốc độ phát'}</Text>
        <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
          {open === 'au' && rows(c?.au ?? [], '', 'au')}
          {open === 'cc' && rows(c?.sub ?? [], c?.cc ?? '', 'cc', 'Tắt')}
          {open === 'rate' && (
            <View style={st.seg}>
              {rates.map((r) => (
                <Press key={r} label={`${r}x`} onPress={() => (tap(), pick('rate', r), close())} style={[st.segI, (c?.r ?? 1) === r && { backgroundColor: '#636366' }]}>
                  <Text style={{ fontSize: 14, fontWeight: '700' }}>{`${r}x`}</Text>
                </Press>
              ))}
            </View>
          )}
          {yt && open !== 'au' && <Text style={{ fontSize: 12.5, color: '#8a8f94', paddingHorizontal: 4 }}>Chất lượng: YouTube tự chọn theo khung (thường 1080p). Muốn tự chọn thì bấm "Nút YouTube" trên hình.</Text>}
        </ScrollView>
      </View>
    </Modal>
  );
}
const Row = ({ t, on, go, last }: { t: string; on: boolean; go: () => void; last?: boolean }) => (
  <Press label={t} onPress={() => (tap(), go())} style={[st.rowI, last && { borderBottomWidth: 0 }]}>
    <Text style={{ fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>{t}</Text>
    {on && <Text style={{ fontSize: 17, fontWeight: '900', color: '#6cc49b' }}>✓</Text>}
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
  sheet: { backgroundColor: '#121314', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#2c2e31' },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#55585c', alignSelf: 'center', marginBottom: 10 },
  grp: { backgroundColor: '#1f2124', borderRadius: 12, overflow: 'hidden' },
  rowI: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2c2e31' },
  seg: { flexDirection: 'row', backgroundColor: '#1f2124', borderRadius: 10, padding: 3, gap: 3 },
  segI: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 8 },
});
