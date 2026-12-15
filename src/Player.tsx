import { isPictureInPictureSupported, VideoView } from 'expo-video';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, AppState, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { EdgeInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { chosen } from './api';
import { CINEMA, INLINE } from './cinema';
import { AdClock, useEngine } from './engine';
import { usePrefs } from './prefs';
import { RecButton, RecChip } from './rec/ui';
import { Icon, Press, tap, Text } from './ui';

type Props = { e: ReturnType<typeof useEngine>; wide: boolean; insets: EdgeInsets; title?: string; onStep: (d: number) => void; onSources: () => void; onFull: () => void; onRec: () => void; focus: boolean; aim?: boolean; dual: boolean; onFocus: () => void };

export function Player({ e, wide, insets, title, onStep, onSources, onFull, onRec, focus, aim, dual, onFocus }: Props) {
  const { skip } = usePrefs();
  const [ui, setUi] = useState(false);
  const [poke, setPoke] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;
  const [whole, setWhole] = useState(false);
  // Trang đài đã đầy khung thì điều khiển như kênh thường. Lúc có quảng cáo hoặc trang cần bấm thì nhường chạm cho trang.
  const touch = focus && !!e.web && (!e.cinema || e.ad);
  const views = useRef<(VideoView | null)[]>([]);
  const [canPip] = useState(() => isPictureInPictureSupported());
  // Từ ngoài quay lại app hoặc đổi kênh thì đóng cửa sổ nhỏ, hình bay về khung trong app.
  const closePip = () => views.current.forEach((v) => void v?.stopPictureInPicture().catch(() => {}));
  useEffect(() => {
    let out = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') out = true;
      if (s !== 'active' || !out) return;
      out = false;
      closePip();
    });
    return () => sub.remove();
  }, []);
  useEffect(closePip, [e.front, !!e.web, focus]);
  useEffect(() => {
    if (!focus) setUi(false);
  }, [focus]);
  const busy = e.phase === 'loading';
  const side0 = wide ? Math.max(insets.left, insets.right, 16) : 10;
  const low = wide ? Math.max(insets.bottom, 10) : 8;
  // Trang đài đầy khung: nút cửa sổ nhỏ là nút của trang ở góc dưới trái, app để trống chỗ đó cho chạm rơi vào trang.
  const hole = !!e.web && e.cinema && focus && ui && !e.ad && canPip;
  const HW = side0 + 104;
  const HH = low + 52;
  useEffect(() => {
    if (e.web) e.js(e.web, `window.__xtUi&&__xtUi(${hole},${side0},${low})`);
  }, [hole, e.web, side0, low]);
  const [pipNote, setPipNote] = useState('');
  useEffect(() => {
    const [m] = e.pipSay.split('@');
    if (!m || m === 'ok') return setPipNote('');
    if (m === 'full') return setPipNote('');
    setPipNote(m === 'wait' ? 'Đang mở cửa sổ nhỏ…' : `iPhone chưa cho mở cửa sổ nhỏ (${m.slice(3) || 'lỗi'}). Thử nút trình phát iPhone bên cạnh`);
    const t = setTimeout(() => setPipNote(''), m === 'wait' ? 3500 : 6000);
    return () => clearTimeout(t);
  }, [e.pipSay]);
  const [slow, setSlow] = useState(false);

  // Tự ẩn lớp điều khiển khi không chạm: xem ngang 2 giây, cầm dọc 4 giây.
  useEffect(() => {
    if (!ui) return;
    const t = setTimeout(() => setUi(false), wide ? 2000 : 4000);
    return () => clearTimeout(t);
  }, [ui, poke, wide]);
  useEffect(() => {
    Animated.timing(fade, { toValue: ui ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [ui]);
  useEffect(() => {
    Animated.timing(dim, { toValue: slow ? 0.5 : 0, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [slow]);
  // Đổi kênh nhanh thì không làm tối hình cũ, chỉ tối khi phải chờ lâu.
  useEffect(() => {
    if (!busy) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 1500);
    return () => clearTimeout(t);
  }, [busy]);
  useEffect(() => setWhole(false), [e.web]);

  const step = useRef(onStep);
  step.current = onStep;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) < 45) return;
        tap();
        step.current(g.dx < 0 ? 1 : -1);
      },
    }),
  ).current;
  const act = (f: () => void) => () => {
    setPoke((n) => n + 1);
    f();
  };
  const flip = (v: boolean) => {
    e.js(e.web, `window.__xt&&window.__xt(${!v})`);
    setWhole(v);
  };
  const side = wide ? Math.max(insets.left, insets.right, 16) : 10;
  const q = e.sources[e.idx] && chosen(e.sources[e.idx]).q;
  const sizeBtn = (
    <Press label={wide ? 'Thu nhỏ' : 'Toàn màn hình'} onPress={act(onFull)} style={touch ? st.webBtn : st.sq}>
      <Icon name={wide ? 'small' : 'full'} size={20} />
    </Press>
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      {e.players.map((p, i) => (
        <Animated.View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: e.op[i], zIndex: e.front === i ? 2 : 1 }]}>
          <VideoView
            ref={(v) => void (views.current[i] = v)}
            player={p}
            style={StyleSheet.absoluteFill}
            nativeControls={false}
            contentFit="contain"
            allowsPictureInPicture={canPip}
            startsPictureInPictureAutomatically={canPip && focus && e.front === i && !e.web}
          />
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3, backgroundColor: '#000', opacity: dim }]} />
      {e.pages.map((p) => (
        // Trang mới nạp trong suốt ở trên cùng, có hình mới hiện dần; người xem không thấy giao diện trang.
        <Animated.View key={p.key} pointerEvents={p.key === e.web && (touch || hole) ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 4, backgroundColor: '#000', opacity: p.op }]}>
          <WebView
            ref={(v: WebView<object> | null) => void (e.refs[p.key] = v)}
            injectedJavaScript={skip ? CINEMA : `window.__xtNoSkip=true;${CINEMA}`}
            injectedJavaScriptForMainFrameOnly={false}
            injectedJavaScriptBeforeContentLoaded={INLINE}
            injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
            onMessage={(m: WebViewMessageEvent) => e.pageSays(p.key, m.nativeEvent.data)}
            scrollEnabled={!e.cinema}
            bounces={false}
            sharedCookiesEnabled
            source={{ uri: p.url }}
            style={{ flex: 1, backgroundColor: '#000' }}
            allowsInlineMediaPlayback
            allowsPictureInPictureMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            onError={() => e.webFailed(p.key)}
            onContentProcessDidTerminate={() => e.webGone(p.key)}
          />
        </Animated.View>
      ))}

      {touch ? (
        // Trang đài cần nhận chạm trực tiếp nên chỉ đặt các nút nhỏ ở góc.
        <View style={[st.webBar, { right: side, top: wide ? Math.max(insets.top, 10) : 8 }]}>
          {whole && <Press label="Chỉ hiện hình" onPress={() => flip(false)} style={st.webPill}><Text style={st.pillT}>Chỉ hiện hình</Text></Press>}
          {wide && <Press label="Kênh trước" onPress={() => onStep(-1)} style={st.webBtn}><Icon name="prev" size={20} /></Press>}
          {wide && <Press label="Kênh sau" onPress={() => onStep(1)} style={st.webBtn}><Icon name="next" size={20} /></Press>}
          <Press label="Chọn nguồn" onPress={onSources} style={st.webBtn}><Icon name="source" size={20} /></Press>
          {sizeBtn}
        </View>
      ) : (
        <View pointerEvents={hole ? 'box-none' : 'auto'} style={[StyleSheet.absoluteFill, { zIndex: 5 }]} {...pan.panHandlers}>
          {(hole ? [{ left: HW, top: 0, right: 0, bottom: 0 }, { left: 0, top: 0, width: HW, bottom: HH }] : [{ left: 0, top: 0, right: 0, bottom: 0 }]).map((box, k) => (
            <Pressable key={k} accessibilityLabel={k ? undefined : focus ? 'Hiện hoặc ẩn điều khiển' : `Chuyển tiếng sang ${e.ch.name}`} style={[{ position: 'absolute' }, box]} onPress={() => (focus ? setUi(!ui) : (tap(), onFocus()))} />
          ))}
          <Animated.View pointerEvents={ui ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)' }]} />
            <View pointerEvents="box-none" style={[st.top, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
              <View style={{ flex: 1 }} pointerEvents="none">
                <Text style={{ fontSize: wide ? 20 : 16, fontWeight: '800' }} numberOfLines={1}>{e.ch.name}</Text>
                {!!title && wide && <Text style={{ fontSize: 14, color: '#c8ccd0' }} numberOfLines={1}>{title}</Text>}
                {wide && <View style={{ marginTop: 6 }}><RecChip /></View>}
              </View>
              {!!e.web && <Press label="Hiện cả trang" onPress={act(() => flip(true))} style={st.pill}><Text style={st.pillT}>Cả trang</Text></Press>}
              <Press label="Chọn nguồn" onPress={act(onSources)} style={st.pill}>
                <Icon name="source" size={16} />
                <Text style={st.pillT}>{q ? `Nguồn · ${q}` : 'Nguồn'}</Text>
              </Press>
            </View>
            <View pointerEvents="box-none" style={st.mid}>
              <Press label="Kênh trước" onPress={act(() => onStep(-1))} style={st.round}><Icon name="prev" /></Press>
              <Press label="Kênh sau" onPress={act(() => onStep(1))} style={st.round}><Icon name="next" /></Press>
            </View>
            <View pointerEvents="box-none" style={[st.bottom, { paddingHorizontal: side, paddingBottom: wide ? Math.max(insets.bottom, 10) : 8 }]}>
              <View style={{ flex: 1 }} pointerEvents="none" />
              <RecButton ch={e.ch} ask={act(onRec)} box={st.sq} />
              {canPip && !e.web && (
                <Press label="Cửa sổ nhỏ" onPress={act(() => void views.current[e.front]?.startPictureInPicture().catch(() => {}))} style={st.sq}><Icon name="pip" size={20} /></Press>
              )}
              <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={st.sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
              {sizeBtn}
            </View>
          </Animated.View>
        </View>
      )}

      {e.ad && !busy && <AdChip clock={e.adClock} auto={skip} style={{ left: side, bottom: wide ? Math.max(insets.bottom, 14) : 8 }} />}
      {busy && (
        <View pointerEvents="none" style={[st.chipBox, { bottom: wide ? Math.max(insets.bottom, 14) : 10 }]}>
          <View style={st.chip}>
            <Text style={{ fontSize: 13, fontWeight: '600' }}>{e.trying > 0 ? `Đang chuyển nguồn ${e.trying + 1}` : `Đang mở ${e.ch.name}`}</Text>
          </View>
        </View>
      )}
      {!!pipNote && (
        <View pointerEvents="none" style={[st.chipBox, { top: wide ? Math.max(insets.top, 12) : 10, bottom: undefined }]}>
          <View style={st.chip}><Text style={{ fontSize: 13, fontWeight: '600' }}>{pipNote}</Text></View>
        </View>
      )}
      {/* Video trong trang đài đang đứng: nút phát của app (nút của trang đã ẩn). App cũng tự phát lại. */}
      {!!e.web && e.halt && !e.ad && !busy && e.phase === 'ok' && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 8, alignItems: 'center', justifyContent: 'center' }]}>
          <Press label="Phát tiếp" onPress={e.resume} style={st.round}><Icon name="play" /></Press>
        </View>
      )}
      {/* Viền mảnh cho biết khung nào sẽ đổi khi chọn kênh trong danh sách. */}
      {dual && !wide && aim && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 9, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' }]} />}
      {e.phase === 'dead' && (
        <View style={st.dead}>
          <Text style={{ fontSize: 17, fontWeight: '800' }}>{e.ch.name} đang không xem được</Text>
          <Text style={{ fontSize: 14, color: '#c3cad6', textAlign: 'center' }}>Kiểm tra mạng. Tự thử lại sau {e.retryIn} giây.</Text>
          <Press onPress={() => e.tune(e.ch, { fresh: true, pick: 0 })} style={[st.pill, { marginTop: 8 }]}><Text style={st.pillT}>Thử lại ngay</Text></Press>
        </View>
      )}
    </View>
  );
}

// Quảng cáo của đài vẫn chạy bình thường, chỉ thêm đồng hồ nhỏ: chờ được bỏ qua hoặc chờ hết.
const R = 8;
const LEN = 2 * Math.PI * R;
function AdChip({ clock, auto, style }: { clock: AdClock; auto: boolean; style: object }) {
  const ad = useSyncExternalStore(clock.listen, clock.get);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, []);
  if (!ad) return null;
  const part = ad.skip > 0 ? ad.skip / Math.max(1, ad.wait) : ad.skip === 0 ? 0 : ad.left / Math.max(1, ad.total);
  const text = ad.skip > 0 ? `Quảng cáo · bỏ qua sau ${ad.skip}` : ad.skip === 0 ? (auto ? 'Đang bỏ qua' : 'Bấm Bỏ qua trên hình') : `Quảng cáo · còn ${Math.ceil(ad.left)} giây`;
  return (
    <Animated.View pointerEvents="none" style={[st.ad, style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      <Svg width={20} height={20} viewBox="0 0 20 20" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={10} cy={10} r={R} stroke="rgba(255,255,255,0.22)" strokeWidth={2.5} fill="none" />
        <Circle cx={10} cy={10} r={R} stroke="#ffd25a" strokeWidth={2.5} strokeLinecap="round" fill="none" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - part)} />
      </Svg>
      <Text style={{ fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{text}</Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  ad: { position: 'absolute', zIndex: 7, flexDirection: 'row', alignItems: 'center', gap: 7, height: 30, paddingLeft: 6, paddingRight: 12, borderRadius: 15, backgroundColor: 'rgba(15,18,25,0.72)' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 70 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  sq: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(40,42,46,0.85)', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(34,56,68,0.92)' },
  pillT: { fontSize: 13, fontWeight: '700' },
  webBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(30,32,35,0.6)', alignItems: 'center', justifyContent: 'center' },
  webPill: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(30,32,35,0.6)', justifyContent: 'center' },
  webBar: { position: 'absolute', zIndex: 6, flexDirection: 'row', gap: 8 },
  chipBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 7 },
  chip: { paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: 'rgba(18,19,20,0.92)' },
  dead: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 8, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20 },
});
