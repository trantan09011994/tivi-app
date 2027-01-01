// 4.12.9 anh: "Tag Kênh bấm giữ 0.6s sẽ chạy 1 loạt các kênh ngang 3 khung hình dài xuống. Duyệt nhanh không tiếng tất cả kênh.
// Bấm kênh nào thì kênh đó phát tiếp. Bấm giữ lâu 0.6s thì vô kênh đó như bình thường xem ở ngoài."
// Lưới 3 ô một hàng theo nhóm đài như thẻ Kênh. Để máy khỏi nóng: chỉ các hàng đang thấy (và 1 hàng dư mỗi phía) mới có
// trình phát, mức hình nhẹ nhất của kênh, không tiếng. Chạm ô: ô đó có tiếng (chạm lại thì tắt). Giữ 0,6 giây: vào xem kênh đó.
// Kênh chỉ mở bằng trang (TV360, YouTube...) hay cần tài khoản chưa liên kết: ô chỉ có logo, giữ vẫn vào xem được.
import { useVideoPlayer, VideoView } from 'expo-video';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { getSources } from './api';
import { Channel, GROUPS } from './channels';
import { useChannels, usePrefs } from './prefs';
import { useVtvgo } from './vtvgo';
import { Logo, tap, Text, thud } from './ui';

export const GIU = 600;
type Row = { k: string; h?: string; cs?: Channel[] };

// Luồng có cả tiếng: ô im chạy mức thấp nhất; ô đang nghe lên mức cao nhất tới 720p (anh: "có thể chạy 720p").
// Không có mức riêng (hay mức nào cũng tách tiếng) thì dùng link gốc, máy tự chọn mức.
async function nhe(c: Channel, cao: boolean): Promise<string> {
  const ds = await getSources(c).catch(() => []);
  const s = ds.find((x) => x.kind === 'hls');
  if (!s) return '';
  const vs = (s.v ?? []).filter((x) => !x.split && x.h).sort((a, b) => a.h - b.h);
  const v = cao ? vs.filter((x) => x.h <= 720).pop() ?? vs[0] : vs[0];
  return v?.url ?? s.url;
}

const Song = memo(function Song({ c, tieng, chay }: { c: Channel; tieng: boolean; chay: boolean }) {
  const p = useVideoPlayer(null, (x) => {
    x.muted = true;
    x.volume = 1;
  });
  const [tt, setTt] = useState<'nap' | 'ok' | 'khong'>('nap');
  useEffect(() => {
    let het = false;
    void nhe(c, tieng).then(async (u) => {
      if (het) return;
      if (!u) return setTt('khong');
      try {
        await p.replaceAsync({ uri: u, contentType: 'hls' });
        if (het) return;
        p.play();
      } catch {
        if (!het) setTt('khong');
      }
    });
    const sub = p.addListener('statusChange', ({ status }) => !het && setTt(status === 'readyToPlay' ? 'ok' : status === 'error' ? 'khong' : (t) => (t === 'ok' ? 'ok' : 'nap')));
    return () => {
      het = true;
      sub.remove();
    };
  }, [c.id, tieng]);
  useEffect(() => void (p.muted = !tieng), [tieng]);
  useEffect(() => {
    if (chay) p.play();
    else p.pause();
  }, [chay]);
  return (
    <>
      <VideoView player={p} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} />
      {tt === 'nap' && <ActivityIndicator style={StyleSheet.absoluteFill} color="#fff" />}
      {tt === 'khong' && <View style={[StyleSheet.absoluteFill, st.giua]}><Text style={st.nho}>Giữ để vào xem</Text></View>}
    </>
  );
});

const O = memo(function O({ c, w, song, tieng, chay, mo, chon, vao }: { c: Channel; w: number; song: boolean; tieng: boolean; chay: boolean; mo: boolean; chon: (c: Channel) => void; vao: (c: Channel) => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const h = Math.round((w * 9) / 16);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={c.name}
      accessibilityHint="Chạm để nghe tiếng, giữ để vào xem"
      delayLongPress={GIU}
      onPressIn={() => {
        clearTimeout(t.current);
        t.current = setTimeout(() => Animated.timing(v, { toValue: 1, duration: GIU - 150, easing: Easing.linear, useNativeDriver: false }).start(), 150);
      }}
      onPressOut={() => {
        clearTimeout(t.current);
        v.stopAnimation();
        v.setValue(0);
      }}
      onPress={() => (tap(), chon(c))}
      onLongPress={() => (thud(), vao(c))}
      style={({ pressed }) => [st.o, { width: w }, tieng && st.oTieng, pressed && { transform: [{ scale: 0.97 }] }]}>
      <View style={{ width: '100%', height: h, backgroundColor: c.c[1], alignItems: 'center', justifyContent: 'center' }}>
        <Logo ch={c} size={22} />
        {song && mo && <View pointerEvents="none" style={StyleSheet.absoluteFill}><Song c={c} tieng={tieng} chay={chay} /></View>}
        {tieng && <View style={st.nghe}><Text style={st.ngheT}>Đang nghe</Text></View>}
      </View>
      <View style={st.ten}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '800' }} numberOfLines={1}>{c.name}</Text>
        <Text style={{ fontSize: 11, opacity: 0.8 }}>{tieng ? '🔊' : '🔇'}</Text>
      </View>
      <Animated.View pointerEvents="none" style={[st.giu, { width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
    </Pressable>
  );
});

export function DuyetNhanh({ open, W, top, bottom, onClose, onEnter }: { open: boolean; W: number; top: number; bottom: number; onClose: () => void; onEnter: (c: Channel) => void }) {
  const all = useChannels();
  const { groups } = usePrefs();
  const vg = useVtvgo();
  const lien = !!vg.token && vg.exp > Date.now();
  const [tieng, setTieng] = useState('');
  const [thay, setThay] = useState<Set<number>>(new Set());
  const [nen, setNen] = useState(AppState.currentState === 'active');
  const op = useRef(new Animated.Value(0)).current;
  const [hien, setHien] = useState(open);
  const w = Math.floor((W - 16 - 12) / 3);
  useEffect(() => {
    const s = AppState.addEventListener('change', (a) => setNen(a === 'active'));
    return () => s.remove();
  }, []);
  useEffect(() => {
    if (open) {
      setHien(true);
      setTieng('');
      setThay(new Set());
    }
    Animated.timing(op, { toValue: open ? 1 : 0, duration: open ? 220 : 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(({ finished }) => finished && !open && setHien(false));
  }, [open]);
  const rows = useMemo(() => {
    const r: Row[] = [];
    for (const g of groups) {
      const list = all.filter((c) => c.group === g);
      if (!list.length) continue;
      r.push({ k: 'h' + g, h: GROUPS.find((x) => x[0] === g)?.[1] ?? g });
      for (let i = 0; i < list.length; i += 3) r.push({ k: `${g}${i}`, cs: list.slice(i, i + 3) });
    }
    return r;
  }, [all, groups]);
  const xem = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const s = new Set<number>();
    for (const x of viewableItems) if (x.index != null) [x.index - 1, x.index, x.index + 1].forEach((i) => s.add(i));
    setThay(s);
  }).current;
  const chon = useCallback((c: Channel) => setTieng((t) => (t === c.id ? '' : c.id)), []);
  const ve = useMemo(() => ({ thay, tieng, open, nen, lien }), [thay, tieng, open, nen, lien]);
  const tenTieng = all.find((c) => c.id === tieng)?.name;
  if (!hien) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 60, backgroundColor: '#000', opacity: op }]} pointerEvents={open ? 'auto' : 'none'}>
      <View style={{ paddingTop: top + 6, paddingHorizontal: 14, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: '800' }}>Duyệt nhanh</Text>
          <Text style={{ fontSize: 13, color: '#9aa3b2', marginTop: 2 }} numberOfLines={1}>{tenTieng ? `Đang nghe ${tenTieng}` : 'Các kênh đang phát, không tiếng'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng duyệt nhanh" hitSlop={10} onPress={() => (tap(), onClose())} style={({ pressed }) => [st.x, pressed && { opacity: 0.6 }]}>
          <Text style={{ fontSize: 17, color: '#ddd', fontWeight: '600' }}>✕</Text>
        </Pressable>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.k}
        extraData={ve}
        onViewableItemsChanged={xem}
        viewabilityConfig={{ itemVisiblePercentThreshold: 10, minimumViewTime: 150 }}
        windowSize={5}
        initialNumToRender={8}
        contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: bottom + 70 }}
        renderItem={({ item, index }) =>
          item.h ? (
            <Text style={st.h}>{item.h}</Text>
          ) : (
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
              {item.cs!.map((c) => (
                <O key={c.id} c={c} w={w} song={!(c.acct && !lien)} tieng={tieng === c.id} chay={nen} mo={open && thay.has(index)} chon={chon} vao={onEnter} />
              ))}
            </View>
          )
        }
      />
      <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: bottom + 14, alignItems: 'center' }}>
        <Text style={st.goiY}>{tenTieng ? `Giữ ${tenTieng} 0,6 giây để vào xem` : 'Chạm kênh để nghe tiếng · Giữ 0,6 giây để vào xem'}</Text>
      </View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  o: { borderRadius: 10, overflow: 'hidden', backgroundColor: '#141516', borderWidth: 2, borderColor: 'transparent' },
  oTieng: { borderColor: '#6cc49b' },
  ten: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4 },
  nghe: { position: 'absolute', top: 4, left: 4, backgroundColor: '#6cc49b', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  ngheT: { fontSize: 10.5, fontWeight: '800', color: '#04220f' },
  giu: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: '#6cc49b' },
  giua: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4 },
  nho: { fontSize: 10.5, color: '#ddd', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, borderRadius: 5, overflow: 'hidden' },
  h: { fontSize: 13, color: '#9aa3b2', fontWeight: '700', marginTop: 8, marginBottom: 6, marginHorizontal: 4 },
  x: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#2a2b2e', alignItems: 'center', justifyContent: 'center' },
  goiY: { color: '#fff', fontSize: 13, backgroundColor: 'rgba(40,40,44,0.95)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, overflow: 'hidden', textAlign: 'center' },
});
