import { isPictureInPictureSupported, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, AppState, PanResponder, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { EdgeInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Channel, CHANNELS } from './channels';
import { CINEMA } from './cinema';
import { useEngine } from './engine';
import { Icon, Logo, Press, tap, Text } from './ui';

type Props = { e: ReturnType<typeof useEngine>; wide: boolean; insets: EdgeInsets; title?: string; onStep: (d: number) => void; onPick: (c: Channel) => void; onSources: () => void; onFull: () => void; cinema: boolean; setCinema: (v: boolean) => void };

export function Player({ e, wide, insets, title, onStep, onPick, onSources, onFull, cinema, setCinema }: Props) {
  const [ui, setUi] = useState(false);
  const [poke, setPoke] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;
  const page = useRef<WebView<object>>(null);
  const [whole, setWhole] = useState(false);
  const [cover, setCover] = useState(false);
  const views = useRef<(VideoView | null)[]>([]);
  const [canPip] = useState(() => isPictureInPictureSupported());
  // Mở lại app hoặc đổi kênh thì đóng cửa sổ nhỏ, hình về lại trong app.
  const closePip = () => views.current.forEach((v) => void v?.stopPictureInPicture().catch(() => {}));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && closePip());
    return () => sub.remove();
  }, []);
  useEffect(closePip, [e.front, !!e.web]);
  const strip = useRef<ScrollViewInstance>(null);
  const busy = e.phase === 'loading';
  const [slow, setSlow] = useState(false);
  const [notice, setNotice] = useState(false);

  // Tự ẩn lớp điều khiển sau 4 giây không chạm.
  useEffect(() => {
    if (!ui) return;
    const t = setTimeout(() => setUi(false), 4000);
    return () => clearTimeout(t);
  }, [ui, poke]);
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
  useEffect(() => {
    if (!e.web) return;
    setNotice(true);
    setWhole(false);
    // Che lúc trang đang tải; quá 12 giây chưa có hình thì mở ra vì có thể trang đang cần người xem bấm.
    setCover(true);
    const t = setTimeout(() => {
      setNotice(false);
      setCover(false);
    }, 12000);
    return () => clearTimeout(t);
  }, [e.web]);
  useEffect(() => {
    if (wide && ui) strip.current?.scrollTo({ x: Math.max(0, CHANNELS.indexOf(e.ch) * 56 - 200), animated: true });
  }, [wide, ui, e.ch]);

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
  const side = wide ? Math.max(insets.left, insets.right, 16) : 10;
  const q = e.sources[e.idx]?.q;
  const sizeBtn = (
    <Press label={wide ? 'Thu nhỏ' : 'Toàn màn hình'} onPress={act(onFull)} style={e.web ? st.webBtn : st.sq}>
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
            startsPictureInPictureAutomatically={canPip && e.front === i && !e.web}
          />
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3, backgroundColor: '#000', opacity: dim }]} />
      {!!e.web && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 4, backgroundColor: '#000', paddingHorizontal: wide ? side : 0 }]}>
          <WebView
            key={e.ch.id}
            ref={page}
            injectedJavaScript={CINEMA}
            injectedJavaScriptForMainFrameOnly={false}
            onMessage={(m: WebViewMessageEvent) => {
              const on = m.nativeEvent.data === 'cinema';
              setCinema(on);
              if (!on) return;
              setCover(false);
              setNotice(false);
            }}
            scrollEnabled={!cinema}
            bounces={false}
            sharedCookiesEnabled
            source={{ uri: e.web }}
            style={{ flex: 1, backgroundColor: '#000' }}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            onError={e.webFailed}
            onContentProcessDidTerminate={e.webFailed}
          />
          {cover && (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#0a0c11', alignItems: 'center', justifyContent: 'center' }]}>
              <Logo ch={e.ch} size={72} />
            </View>
          )}
        </View>
      )}

      {e.web ? (
        // Trang đài cần nhận chạm trực tiếp nên chỉ đặt các nút nhỏ ở góc.
        <View style={[st.webBar, { right: side, top: wide ? Math.max(insets.top, 10) : 8 }]}>
          {(cinema || whole) && (
            <Press
              label={whole ? 'Chỉ hiện hình' : 'Hiện cả trang'}
              onPress={() => {
                page.current?.injectJavaScript(`window.__xt && window.__xt(${whole}); true;`);
                setWhole(!whole);
              }}
              style={st.webPill}>
              <Text style={st.pillT}>{whole ? 'Chỉ hiện hình' : 'Cả trang'}</Text>
            </Press>
          )}
          {wide && <Press label="Kênh trước" onPress={() => onStep(-1)} style={st.webBtn}><Icon name="prev" size={20} /></Press>}
          {wide && <Press label="Kênh sau" onPress={() => onStep(1)} style={st.webBtn}><Icon name="next" size={20} /></Press>}
          <Press label="Chọn nguồn" onPress={onSources} style={st.webBtn}><Icon name="source" size={20} /></Press>
          {sizeBtn}
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, { zIndex: 5 }]} {...pan.panHandlers}>
          <Pressable accessibilityLabel="Hiện hoặc ẩn điều khiển" style={StyleSheet.absoluteFill} onPress={() => setUi(!ui)} />
          <Animated.View pointerEvents={ui ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)' }]} />
            <View pointerEvents="box-none" style={[st.top, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
              <View style={{ flex: 1 }} pointerEvents="none">
                <Text style={{ fontSize: wide ? 20 : 16, fontWeight: '800' }} numberOfLines={1}>{e.ch.name}</Text>
                {!!title && wide && <Text style={{ fontSize: 14, color: '#d4d9e3' }} numberOfLines={1}>{title}</Text>}
              </View>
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
              {wide ? (
                <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }} onScrollBeginDrag={() => setPoke((n) => n + 1)}>
                  {CHANNELS.map((c) => (
                    <Press key={c.id} label={c.name} onPress={act(() => onPick(c))} style={[st.mini, c.id === e.ch.id && { borderColor: '#fff' }]}>
                      <Logo ch={c} size={40} />
                    </Press>
                  ))}
                </ScrollView>
              ) : (
                <View style={{ flex: 1 }} pointerEvents="none" />
              )}
              {canPip && (
                <Press label="Cửa sổ nhỏ" onPress={act(() => void views.current[e.front]?.startPictureInPicture().catch(() => {}))} style={st.sq}><Icon name="pip" size={20} /></Press>
              )}
              <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={st.sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
              {sizeBtn}
            </View>
          </Animated.View>
        </View>
      )}

      {!!e.web && notice && !busy && (
        <View pointerEvents="none" style={[st.chipBox, { bottom: 12 }]}>
          <View style={st.chip}><Text style={{ fontSize: 13, fontWeight: '600' }}>Đang mở trang của đài</Text></View>
        </View>
      )}
      {busy && (
        <View pointerEvents="none" style={[st.chipBox, { bottom: wide ? 84 : 10 }]}>
          <View style={st.chip}>
            <Text style={{ fontSize: 13, fontWeight: '600' }}>{e.trying > 0 ? `Đang chuyển nguồn ${e.trying + 1}` : `Đang mở ${e.ch.name}`}</Text>
          </View>
        </View>
      )}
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

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 70 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  sq: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(70,78,94,0.85)', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(50,56,68,0.92)' },
  pillT: { fontSize: 13, fontWeight: '700' },
  mini: { borderWidth: 2, borderColor: 'transparent', borderRadius: 14, padding: 2 },
  webBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(40,46,58,0.6)', alignItems: 'center', justifyContent: 'center' },
  webPill: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(40,46,58,0.6)', justifyContent: 'center' },
  webBar: { position: 'absolute', zIndex: 6, flexDirection: 'row', gap: 8 },
  chipBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 7 },
  chip: { paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: 'rgba(20,24,32,0.9)' },
  dead: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 8, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20 },
});
