import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { type Ctl, type Track, useCtl } from './ctl';
import type { useEngine } from './engine';
import Svg, { Path } from 'react-native-svg';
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
type Sheet = 'au' | 'cc' | 'rate' | 'menu' | null;

export function MediaCtl({ e, wide, tall = false, insets, onFull, focus, still, onExit }: { e: ReturnType<typeof useEngine>; wide: boolean; tall?: boolean; insets: EdgeInsets; onFull: () => void; focus: boolean; still: boolean; onExit?: () => void }) {
  const key = e.web;
  const c = useCtl(key);
  const name = useYtTitle(e.ch);
  const site = !!e.ch.site;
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
  useEffect(() => {
    if (!focus) setUi(false);
  }, [focus]);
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
  // 4.7.5: video dọc phủ kín màn dọc: nút Thoát luôn hiện (dưới hàng nút trên cùng), không cần chạm hiện nút.
  const exit = tall && (
    <Press label="Thoát toàn màn hình" onPress={act(onFull)} style={[st.pill, { position: 'absolute', zIndex: 7, right: side, top: Math.max(insets.top, 12) + 46, height: 38, backgroundColor: 'rgba(0,0,0,0.6)' }]}>
      <Icon name="close" size={18} />
      <Text style={st.pillT}>Thoát</Text>
    </Press>
  );
  // 4.8.0 anh: phim (TV360…): thoát là nút ✕ nhỏ ở góc trên bên trái khung phát, luôn hiện khi cầm dọc (thay nút "✕ Thoát" dưới khung).
  const xBtn = site && onExit && !wide && !tall && (
    <Press label="Thoát phim, về kênh tivi" onPress={() => onExit()} style={[st.x, { zIndex: 10 }]}>
      <Icon name="close" size={15} />
    </Press>
  );
  // 4.7.6: nút của trang đang hiện trên hình (Bỏ qua giới thiệu, Tập tiếp theo…): luôn hiện ở góc dưới bên phải, bấm là bấm hộ nút đó.
  const nuts = !c?.goc && !still && Date.now() - (c?.at ?? 0) < 4000 && (c?.nut ?? []).some((t) => t.replace(/[\s›>»]/g, '')) && (
    <View pointerEvents="box-none" style={{ position: 'absolute', zIndex: 8, right: side, bottom: ui ? low + 96 : low + 10, alignItems: 'flex-end', gap: 8 }}>
      {c!.nut!.map((t, i) => !t.replace(/[\s›>»]/g, '') ? null : (
        <Press key={`${i}${t}`} label={t} onPress={act(() => run('nut', i))} style={[st.pill, st.nut]}>
          <Text style={st.pillT}>{`${t.replace(/\s*[›>»]$/, '')} ›`}</Text>
        </Press>
      ))}
    </View>
  );
  // Đang dùng nút gốc của trang: chỉ còn một nút nhỏ để về nút của app (giữa mép trên, không đè nút Lùi của trang ở góc trái).
  if (c?.goc)
    return (
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: wide ? Math.max(insets.top, 12) : 8, alignItems: 'center' }}>
          <Press label="Về nút của app" onPress={act(() => run('goc', 0))} style={st.pill}>
            <Text style={st.pillT}>‹ Nút app</Text>
          </Press>
        </View>
        {wide && !tall && <View style={{ position: 'absolute', right: 16, top: Math.max(insets.top, 12) }}>{full}</View>}
        {exit}
        {xBtn}
      </View>
    );
  // Trang đang hiện danh sách tập, bảng đăng nhập hay báo lỗi (không có video đang chạy): nhường chạm cho trang.
  if (!e.cinema || !c || Date.now() - c.at > 4000 || !(c.d > 0 || c.p))
    return tall ? <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>{exit}</View> : wide ? <View style={{ position: 'absolute', zIndex: 6, right: 16, top: Math.max(insets.top, 12) }}>{full}</View> : xBtn ? <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>{xBtn}</View> : null;
  const au = (c?.au ?? []).length > 1;
  const cc = (c?.sub ?? []).length > 0;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]} onLayout={(ev) => setFh(ev.nativeEvent.layout.height)}>
      <Pressable accessibilityLabel="Hiện hoặc ẩn nút" style={StyleSheet.absoluteFill} onPress={() => !still && focus && setUi(!ui)} />
      <Animated.View pointerEvents={ui ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)' }]} />
        <View pointerEvents="box-none" style={[st.row, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
          <View style={{ flex: 1, paddingLeft: xBtn ? 34 : 0 }} pointerEvents="none">
            <Text style={{ fontSize: wide ? 18 : 15, fontWeight: '800' }} numberOfLines={1}>{name}</Text>
          </View>
          {/* 4.7.7: kiểu app TV360: ⋮ mở bảng Cài đặt (chất lượng/tốc độ/phụ đề/âm thanh/chạm trang) */}
          <Press label="Cài đặt trình phát" onPress={act(() => setSheet('menu'))} style={st.ghost}><Icon name="more" size={26} /></Press>
        </View>
        <View pointerEvents="box-none" style={[st.mid, { gap: wide ? 44 : 22 }]}>
          <Press label="Lùi 10 giây" onPress={act(() => run('seek', -10))} style={st.ghost}><Ten /></Press>
          <Press label="Tập trước" onPress={act(() => c?.tp && run('tap', -1))} style={[st.ghost, !c?.tp && { opacity: 0.3 }]}><Icon name="epPrev" size={28} /></Press>
          <Press label={c?.p ? 'Dừng' : 'Phát'} onPress={act(() => run('play'))} style={[st.ghost, { width: 60, height: 60 }]}><Icon name={c?.p ? 'pause' : 'play'} size={38} /></Press>
          <Press label="Tập sau" onPress={act(() => c?.tn && run('tap', 1))} style={[st.ghost, !c?.tn && { opacity: 0.3 }]}><Icon name="epNext" size={28} /></Press>
          <Press label="Tới 10 giây" onPress={act(() => run('seek', 10))} style={st.ghost}><Ten fwd /></Press>
        </View>
        {!!c?.d && <Seek c={c} keep={() => setPoke((n) => n + 1)} to={(t) => run('to', t)} side={side} bottom={low + 46} />}
        <View pointerEvents="box-none" style={[st.row, { alignItems: 'center', paddingHorizontal: side, paddingBottom: low }]}>
          <View style={{ flex: 1 }} />
          <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={st.sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
          {full}
        </View>
      </Animated.View>
      {exit}
      {xBtn}
      {nuts}
      {sheet === 'menu' && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 9 }]}>
          <Pressable accessibilityLabel="Đóng cài đặt" style={StyleSheet.absoluteFill} onPress={() => (setSheet(null), setPoke((n) => n + 1))} />
          <View style={[st.pop, { right: side, top: wide ? Math.max(insets.top, 12) + 44 : 6, width: wide ? 300 : 250, maxHeight: fh - (wide ? Math.max(insets.top, 12) + 56 : 12) }]}>
            <Text style={st.popH}>Cài đặt</Text>
            <ScrollView style={{ flexGrow: 0 }} indicatorStyle="white">
              <MRow t="Tốc độ" v={`${c?.r ?? 1}x`} go={() => setSheet('rate')} />
              {cc && <MRow t="Phụ đề" v={(c?.sub ?? []).find((x) => x.id === c?.cc)?.n ?? 'Tắt'} go={() => setSheet('cc')} />}
              {au && <MRow t="Âm thanh" v={(c?.au ?? []).find((x) => x.on)?.n ?? ''} go={() => setSheet('au')} />}
              <MRow t={site ? 'Chạm trực tiếp vào trang' : 'Dùng nút của YouTube'} v="" go={() => (setSheet(null), setUi(false), run('goc', 1))} />
            </ScrollView>
          </View>
        </View>
      )}
      <Pop open={sheet === 'menu' ? null : sheet} c={c} close={() => (setSheet(null), setPoke((n) => n + 1))} pick={(k, v) => run(k, v)} side={side} bottom={low + 42} wide={wide} maxH={fh - low - 42 - (wide ? Math.max(insets.top, 12) : 6)} />
    </View>
  );
}

function Seek({ c, keep, to, side, bottom }: { c: Ctl; keep: () => void; to: (t: number) => void; side: number; bottom: number }) {
  const [w, setW] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const live = useRef({ w: 1, d: 0, x0: 0, f: 0, cho: 0, het: 0 });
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
        // 4.7.9 anh: tua mượt: chấm đứng yên ở chỗ thả cho tới khi trang báo đã tới đó (tối đa 4 giây), không giật về chỗ cũ.
        if (live.current.d > 0) {
          live.current.cho = Math.min(live.current.d - 1, live.current.f * live.current.d);
          live.current.het = Date.now() + 4000;
          to(live.current.cho);
        } else setDrag(null);
      },
      onPanResponderTerminate: () => setDrag(null),
    }),
  ).current;
  useEffect(() => {
    const L = live.current;
    if (drag === null || !L.het) return;
    if (Math.abs(c.t - L.cho) < 2.5 || Date.now() > L.het) (L.het = 0, setDrag(null));
  }, [c.t, c.at]);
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
          <View style={{ width: f * w, height: '100%', borderRadius: 3, backgroundColor: RED }} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: f * w - r, top: 22 - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: RED }} />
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
// 4.7.7: nút lùi/tới 10 giây như app TV360: mũi tên vòng tròn, số 10 ở giữa.
const Ten = ({ fwd = false }: { fwd?: boolean }) => (
  <View style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={34} height={34} viewBox="0 0 24 24" style={[StyleSheet.absoluteFill, fwd && { transform: [{ scaleX: -1 }] }]}>
      <Path d="M12 3.6a8.4 8.4 0 1 1-7.6 4.9M4.1 3.4l.3 5.1 5-.6" stroke="#fff" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
    <Text style={{ fontSize: 10.5, fontWeight: '800', marginTop: 2 }}>10</Text>
  </View>
);
const MRow = ({ t, v, go }: { t: string; v: string; go: () => void }) => (
  <Press label={t} onPress={() => (tap(), go())} style={st.rowI}>
    <Text style={{ fontSize: 14.5, fontWeight: '600', flex: 1 }} numberOfLines={1}>{t}</Text>
    <Text style={{ fontSize: 13.5, color: '#9a9ea3', maxWidth: 110 }} numberOfLines={1}>{v ? `${v} ›` : '›'}</Text>
  </Press>
);
const Row = ({ t, on, go }: { t: string; on: boolean; go: () => void }) => (
  <Press label={t} onPress={() => (tap(), go())} style={st.rowI}>
    <Text style={{ width: 18, fontSize: 14, fontWeight: '900', color: '#6cc49b' }}>{on ? '✓' : ''}</Text>
    <Text style={{ fontSize: 14, fontWeight: on ? '700' : '500', flex: 1 }} numberOfLines={1}>{t}</Text>
  </Press>
);

// 4.7.7: thanh tua đỏ như app TV360
const RED = '#ee1d2c';
const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44 },
  ghost: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  x: { position: 'absolute', left: 8, top: 8, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  sq: { width: 42, height: 42, borderRadius: 13, backgroundColor: DARK, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  nut: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.72)', borderColor: 'rgba(255,255,255,0.5)', borderWidth: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: DARK, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  on: { backgroundColor: 'rgba(108,196,155,0.28)', borderColor: 'rgba(108,196,155,0.7)' },
  pillT: { fontSize: 13, fontWeight: '700' },
  tm: { fontSize: 12, fontWeight: '600', color: '#eceef0', fontVariant: ['tabular-nums'] },
  pop: { position: 'absolute', backgroundColor: 'rgba(22,23,25,0.94)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  popH: { fontSize: 12, fontWeight: '700', color: '#9a9ea3', marginBottom: 4, marginLeft: 4 },
  rowI: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: 4, borderRadius: 8 },
  chip: { minWidth: 52, height: 34, paddingHorizontal: 10, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
});
