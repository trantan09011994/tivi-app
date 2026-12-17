import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Image, Linking, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { C, EdgeBack, TiviBack } from '../apps/kit';
import { Icon, Press, tap, Text } from '../ui';
import { addPictures, load, type MonthCache, type Period, type Story } from './feed';
import seed from './seed.json';
import { G, useGlass } from '../glass';
import { prefs } from '../prefs';

// Tin tức (từ app "10 Tin Hot"): 10 tin nổi bật theo Google Tin tức, ảnh lấy từ RSS chính thức của báo.
// Bấm tin thì mở bài ngay trong app; muốn thì mở tiếp bằng Safari.
const MIN = 60_000;
const TABS: { id: Period; label: string; hint: string; maxAge: number }[] = [
  { id: 'day', label: 'Hôm nay', hint: 'Nổi bật nhất trên Google Tin tức lúc này', maxAge: 10 * MIN },
  { id: 'week', label: 'Tuần', hint: '7 ngày qua, xếp theo số báo cùng đưa tin', maxAge: 60 * MIN },
  { id: 'month', label: 'Tháng', hint: '30 ngày qua, xếp theo số báo cùng đưa tin', maxAge: 360 * MIN },
  { id: 'year', label: 'Năm', hint: '12 tháng qua, xếp theo số báo cùng đưa tin', maxAge: 1440 * MIN },
];
type Saved = { at: number; stories: Story[] };
type TabState = { saved?: Saved; loading?: boolean; progress?: number; error?: string };
const KEY = 'tin:';

const two = (n: number) => String(n).padStart(2, '0');
function when(time: number) {
  const mins = Math.max(0, Math.round((Date.now() - time) / MIN));
  if (mins < 1) return 'vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  if (mins < 1440) return `${Math.floor(mins / 60)} giờ trước`;
  const d = new Date(time);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
}
const host = (u?: string) => u?.match(/^https:\/\/([^/]+)/)?.[1];
const icon = (s: Story) => {
  const h = host(s.site);
  return h ? `https://www.google.com/s2/favicons?domain=${h}&sz=64` : undefined;
};
const read = async <T,>(k: string): Promise<T | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEY + k);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};
const write = (k: string, v: unknown) => AsyncStorage.setItem(KEY + k, JSON.stringify(v)).catch(() => {});
// Màu nền riêng cho từng báo khi bài không có ảnh.
const HUES = [['#1d3b33', '#0f1d19'], ['#2b2440', '#141020'], ['#3b2a1d', '#1d140e'], ['#1d2c3b', '#0e161d'], ['#3b1d24', '#1d0e12']] as const;
const hue = (s: string) => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

const Src = ({ s, size = 16 }: { s: Story; size?: number }) => {
  const u = icon(s);
  return u ? <Image source={{ uri: u }} style={{ width: size, height: size, borderRadius: 4, backgroundColor: '#fff' }} /> : null;
};
const Meta = ({ s }: { s: Story }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    <Src s={s} />
    <Text style={st.meta} numberOfLines={1}>{`${s.source} · ${when(s.time)}${s.outlets > 1 ? ` · ${s.outlets} báo` : ''}`}</Text>
  </View>
);
// Ảnh bài, không có thì nền màu riêng của báo với biểu tượng báo ở giữa.
const Pic = ({ s, style, big }: { s: Story; style: object; big?: boolean }) => {
  const [bad, setBad] = useState(false);
  if (s.img && !bad) return <Image source={{ uri: s.img }} style={[style, { backgroundColor: '#1a1c1f' }]} resizeMode="cover" onError={() => setBad(true)} />;
  const [a, b] = hue(s.source);
  return (
    <LinearGradient colors={[a, b]} style={[style, big ? { padding: 18, alignItems: 'flex-end' } : { alignItems: 'center', justifyContent: 'center' }]}>
      <Src s={s} size={big ? 34 : 24} />
    </LinearGradient>
  );
};

const Item = memo(function Item({ s, i, w, open }: { s: Story; i: number; w: number; open: (s: Story) => void }) {
  if (i === 0)
    return (
      <Press label={s.title} onPress={() => open(s)} style={[st.hero, prefs().glass && G.card]}>
        <Pic s={s} big style={{ width: w, height: Math.round((w * 9) / 16) }} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.92)']} style={st.heroFade} pointerEvents="none" />
        <View style={st.heroText}>
          <View style={st.badge}><Text style={st.badgeT}>1</Text></View>
          <Text style={st.heroTitle} numberOfLines={3}>{s.title}</Text>
          <Meta s={s} />
        </View>
      </Press>
    );
  return (
    <Press label={s.title} onPress={() => open(s)} style={[st.row, prefs().glass && G.card]}>
      <Text style={[st.rank, i < 3 && { color: C.accent }]}>{i + 1}</Text>
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={st.title} numberOfLines={3}>{s.title}</Text>
        <Meta s={s} />
      </View>
      <Pic s={s} style={st.thumb} />
    </Press>
  );
});

export function News({ onBack }: { onBack: () => void }) {
  const glass = useGlass();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Period>('day');
  const [states, setStates] = useState<Partial<Record<Period, TabState>>>({});
  const [doc, setDoc] = useState<Story | null>(null);
  const busy = useRef(new Set<Period>());
  const patch = useCallback((p: Period, s: TabState) => setStates((o) => ({ ...o, [p]: { ...o[p], ...s } })), []);

  const refresh = useCallback(async (p: Period, force: boolean) => {
    if (busy.current.has(p)) return;
    busy.current.add(p);
    try {
      const saved = await read<Saved>(`list:${p}`);
      if (saved) patch(p, { saved });
      if (!force && saved && Date.now() - saved.at < TABS.find((t) => t.id === p)!.maxAge) return;
      patch(p, { loading: true, progress: 0, error: undefined });
      const months: MonthCache = { ...(seed as MonthCache), ...(await read<MonthCache>('months')) };
      let stories = await load(p, months, (d, t) => patch(p, { progress: d / t }));
      if (p === 'year') await write('months', months);
      if (!stories.length) throw new Error('Chưa có tin nào. Kéo xuống để thử lại.');
      stories = await addPictures(stories).catch(() => stories);
      const fresh = { at: Date.now(), stories };
      await write(`list:${p}`, fresh);
      patch(p, { saved: fresh });
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      patch(p, { error: /^(Không|Chưa)/.test(m) ? m : `Không tải được tin (${m}). Kiểm tra mạng rồi thử lại.` });
    } finally {
      patch(p, { loading: false });
      busy.current.delete(p);
    }
  }, [patch]);
  useEffect(() => void refresh(tab, false), [tab, refresh]);

  const { saved, loading, progress, error } = states[tab] ?? {};
  const info = TABS.find((t) => t.id === tab)!;
  const open = useCallback((s: Story) => setDoc(s), []);
  const w = width - 32;
  const d = new Date(Date.now() + 7 * 3600e3);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={st.top}><TiviBack onBack={onBack} /></View>
      <FlatList
        key={tab}
        data={saved?.stories ?? []}
        keyExtractor={(s) => s.link}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={!!loading && !!saved} onRefresh={() => refresh(tab, true)} tintColor={C.grey} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View>
              <Text style={st.date}>{`${['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][d.getUTCDay()]}, ${d.getUTCDate()} tháng ${d.getUTCMonth() + 1}`}</Text>
              <Text style={st.h1}>Tin tức</Text>
            </View>
            <View style={st.tabs}>
              {TABS.map((t) => (
                <Press key={t.id} label={t.label} onPress={() => setTab(t.id)} style={[st.tab, glass && G.pill, t.id === tab && st.tabOn]}>
                  <Text style={[st.tabT, { color: t.id === tab ? '#000' : C.grey }]}>{t.label}</Text>
                </Press>
              ))}
            </View>
            <Text style={st.meta}>{`${info.hint}${saved ? `. Cập nhật ${when(saved.at)}.` : '.'}`}</Text>
            {!!error && !!saved && <Text style={[st.meta, { color: C.red }]}>{error}</Text>}
          </View>
        }
        ListEmptyComponent={
          error ? (
            <View style={{ gap: 12, paddingTop: 40, alignItems: 'center' }}>
              <Text style={[st.meta, { color: C.red, textAlign: 'center' }]}>{error}</Text>
              <Press label="Thử lại" onPress={() => refresh(tab, true)} style={st.retry}><Text style={{ fontWeight: '800', color: '#000' }}>Thử lại</Text></Press>
            </View>
          ) : (
            <View style={{ alignItems: 'center', gap: 12, paddingTop: 80 }}>
              <ActivityIndicator color={C.grey} />
              <Text style={st.meta}>{`Đang tải tin${progress ? ` ${Math.round(progress * 100)}%` : '…'}`}</Text>
            </View>
          )
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item, index }) => <Item s={item} i={index} w={w} open={open} />}
      />
      <EdgeBack onBack={onBack} />
      <Reader doc={doc} close={() => setDoc(null)} W={width} top={insets.top} bottom={insets.bottom} />
    </View>
  );
}

// Trình đọc bài trong app: trượt vào từ phải, vuốt mép trái hoặc bấm ‹ để đóng.
function Reader({ doc, close, W, top, bottom }: { doc: Story | null; close: () => void; W: number; top: number; bottom: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState<Story | null>(null);
  const [pct, setPct] = useState(0);
  useEffect(() => {
    if (doc) {
      setShown(doc);
      setPct(0);
      Animated.timing(v, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else if (shown) Animated.timing(v, { toValue: 0, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => setShown(null));
  }, [doc]);
  if (!shown) return null;
  const url = shown.url ?? shown.link;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 60, backgroundColor: C.bg, paddingTop: top, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [W, 0] }) }] }]}>
      <View style={st.rhead}>
        <Press label="Đóng bài" onPress={close} style={st.rbtn}><Icon name="prev" size={20} /></Press>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Src s={shown} />
          <Text style={{ fontSize: 15, fontWeight: '700' }} numberOfLines={1}>{shown.source}</Text>
        </View>
        <Press label="Mở bằng Safari" onPress={() => void Linking.openURL(url).catch(() => {})} style={st.rbtn}><Icon name="out" size={19} /></Press>
      </View>
      {pct < 1 && <View style={{ height: 2, width: `${Math.max(8, pct * 100)}%`, backgroundColor: C.accent }} />}
      <WebView source={{ uri: url }} style={{ flex: 1, backgroundColor: C.bg }} onLoadProgress={(e) => setPct(e.nativeEvent.progress)} allowsBackForwardNavigationGestures={false} contentInset={{ bottom }} />
      <EdgeBack onBack={() => (tap(), close())} />
    </Animated.View>
  );
}

const st = StyleSheet.create({
  top: { height: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  date: { fontSize: 13, fontWeight: '700', color: C.grey, textTransform: 'uppercase', letterSpacing: 0.5 },
  h1: { fontSize: 32, fontWeight: '800', marginTop: 2 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: '#17191b' },
  tabOn: { backgroundColor: C.accent },
  tabT: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12.5, color: C.grey, flexShrink: 1 },
  hero: { borderRadius: 20, overflow: 'hidden', backgroundColor: C.card },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '75%' },
  heroText: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, gap: 8 },
  heroTitle: { fontSize: 21, lineHeight: 27, fontWeight: '800', color: '#fff' },
  badge: { alignSelf: 'flex-start', height: 24, minWidth: 24, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent },
  badgeT: { fontSize: 13, fontWeight: '800', color: '#000' },
  row: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.card, alignItems: 'flex-start' },
  rank: { width: 22, fontSize: 20, lineHeight: 24, fontWeight: '800', color: C.dim, fontVariant: ['tabular-nums'] },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  thumb: { width: 92, height: 72, borderRadius: 12, overflow: 'hidden' },
  retry: { height: 40, paddingHorizontal: 22, borderRadius: 20, justifyContent: 'center', backgroundColor: C.accent },
  rhead: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  rbtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
