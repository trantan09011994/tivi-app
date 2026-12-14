import { VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { EdgeInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Channel, CHANNELS } from './channels';
import { useEngine } from './engine';
import { Icon, Logo, Press, tap, Text } from './ui';

type Props = { e: ReturnType<typeof useEngine>; wide: boolean; insets: EdgeInsets; title?: string; onStep: (d: number) => void; onPick: (c: Channel) => void; onSources: () => void; onFull: () => void };

export function Player({ e, wide, insets, title, onStep, onPick, onSources, onFull }: Props) {
  const [ui, setUi] = useState(false);
  const [poke, setPoke] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;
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
    const t = setTimeout(() => setNotice(false), 4000);
    return () => clearTimeout(t);
  }, [e.web]);
  useEffect(() => {
    if (wide && ui) strip.current?.scrollTo({ x: Math.max(0, CHANNELS.indexOf(e.ch) * 66 - 200), animated: true });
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
    <Press label={wide ? 'Thu nhỏ' : 'Toàn màn hình'} onPress={act(onFull)} style={st.sq}>
      <Icon name={wide ? 'small' : 'full'} size={20} />
    </Press>
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      {e.players.map((p, i) => (
        <Animated.View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: e.op[i], zIndex: e.front === i ? 2 : 1 }]}>
          <VideoView player={p} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="contain" allowsPictureInPicture={false} />
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3, backgroundColor: '#000', opacity: dim }]} />
      {!!e.web && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 4, backgroundColor: '#000', paddingHorizontal: wide ? side : 0 }]}>
          <WebView
            key={e.ch.id}
            source={{ uri: e.web }}
            style={{ flex: 1, backgroundColor: '#000' }}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            onError={e.webFailed}
            onContentProcessDidTerminate={e.webFailed}
          />
        </View>
      )}

      {e.web ? (
        // Trang đài cần nhận chạm trực tiếp nên chỉ đặt các nút nhỏ ở góc.
        <View style={[st.webBar, { right: side, bottom: wide ? Math.max(insets.bottom, 8) : 8 }]}>
          {wide && <Press label="Kênh trước" onPress={() => onStep(-1)} style={st.sq}><Icon name="prev" size={20} /></Press>}
          {wide && <Press label="Kênh sau" onPress={() => onStep(1)} style={st.sq}><Icon name="next" size={20} /></Press>}
          <Press label="Chọn nguồn" onPress={onSources} style={st.sq}><Icon name="source" size={20} /></Press>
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
                <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 10 }} onScrollBeginDrag={() => setPoke((n) => n + 1)}>
                  {CHANNELS.map((c) => (
                    <Press key={c.id} label={c.name} onPress={act(() => onPick(c))} style={[st.mini, c.id === e.ch.id && { borderColor: '#fff' }]}>
                      <Logo ch={c} size={48} />
                    </Press>
                  ))}
                </ScrollView>
              ) : (
                <View style={{ flex: 1 }} pointerEvents="none" />
              )}
              <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={st.sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
              {sizeBtn}
            </View>
          </Animated.View>
        </View>
      )}

      {!!e.web && notice && !busy && (
        <View pointerEvents="none" style={[st.chipBox, { top: wide ? 14 : 8 }]}>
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
  mini: { borderWidth: 2, borderColor: 'transparent', borderRadius: 16, padding: 2 },
  webBar: { position: 'absolute', zIndex: 6, flexDirection: 'row', gap: 8 },
  chipBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 7 },
  chip: { paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: 'rgba(20,24,32,0.9)' },
  dead: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 8, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20 },
});
