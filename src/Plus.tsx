import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Image, Linking, Pressable, ScrollView, ScrollViewInstance, StyleSheet, TextInput, View } from 'react-native';
import { req, vodFree } from './api';
import { Channel, replay } from './channels';
import { T } from './theme';
import { Icon, Press, tap, Text } from './ui';
import { useVtvgo } from './vtvgo';

// Tab VTVgo+ (bản 2.6, người xem duyệt bản xem trước 16/12/2026): kho video của VTVgo theo chủ đề, giống trang chủ VTVgo.
// Danh mục lấy từ chính VTVgo (trang chủ: các hàng chủ đề, mỗi hàng một nhóm video). Video phát bằng trình phát của app
// (luồng thường, không DRM: có cửa sổ nhỏ, xoay ngang); video nào chỉ có luồng khóa thì app mở trang VTVgo, không lách khóa.
const API = 'https://api.vtvdigital.org/content/v21.0';
export type Vod = { id: string; t: string; img: string; d: number; q: string; isNew: boolean; row: string };
type Row = { title: string; items: Vod[] };

const CHIPS: [string, RegExp | null][] = [
  ['Nổi bật', null],
  ['Thời sự', /TIN|THỜI SỰ|CHÍNH TRỊ|Y TẾ|KIỂM CHỨNG|BẢN TIN/],
  ['Phim', /PHIM|MÀN ẢNH|SERIES/],
  ['Thể thao', /THỂ THAO|LALIGA|LIGUE|BÓNG|SEA GAMES|HIGHLIGHT|ESPORTS|FULL TRẬN/],
  ['Ca nhạc', /CONCERT|SAO MAI|CHÈO|PHẦN THI|NHẠC|CA SĨ|GIAI ĐIỆU|NGHỆ SĨ/],
  ['Giải trí', /SHOW|SAO|SHOWBIZ|GAME|RADAR|GIẢI TRÍ/],
  ['Thiếu nhi', /BÉ|KIDS|CỔ TÍCH|TUỔI THƠ|SIÊU NHÂN|THIẾU NHI|MẶT TRỜI NHỎ/],
  ['Khám phá', /WILD|MUÔN LOÀI|TÀI LIỆU|KHÁM PHÁ|ĐẸP BẤT NGỜ|60S|BẢN LÀNG/],
  ['Ẩm thực', /ẨM THỰC|MÓN ĂN|ĂN NGON|LÀNG NGHỀ|CƠM NHÀ/],
  ['Sức khỏe', /SỨC KHỎE|Y TẾ|THỜI TIẾT|KHỎE/],
  ['Đặc sắc', /ĐẶC SẮC|ĐỪNG BỎ LỠ|TRIỂN LÃM|NỔI BẬT|TIÊU ĐIỂM|VTV|SCTV|CHÍNH SÁCH|TALK/],
];

// "TIN TỨC THỂ THAO" -> "Tin tức thể thao": tên hàng của VTVgo viết hoa hết, đọc mỏi mắt.
const nice = (t: string) => {
  const s = t.toLocaleLowerCase('vi').trim();
  return s.charAt(0).toLocaleUpperCase('vi') + s.slice(1);
};
export const mmss = (s: number) =>
  !s ? '' : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

let shelf: Promise<Row[]> | null = null;
let shelfAt = 0;
const toVod = (v: any, row: string): Vod => ({ id: String(v.id), t: String(v.title).trim(), img: v.images?.horizontal || v.images?.horizontalBig || v.images?.background || '', d: v.durationSecond || 0, q: String(v.definition || 'hd').toUpperCase(), isNew: JSON.stringify(v.labels ?? '').includes('MỚI'), row });
// Tìm video trong cả kho VTVgo (2.7).
export async function searchVod(q: string): Promise<Vod[]> {
  const r = await req(`${API}/search/vod?q=${encodeURIComponent(q)}&limit=40`, {}, 9000);
  const list: any[] = JSON.parse(r.text).data?.vods ?? [];
  return list.filter((v) => v?.id && v.title).map((v) => toVod(v, 'Tìm kiếm'));
}
async function loadShelf(): Promise<Row[]> {
  // 2.7: đủ mọi trang của trang chủ VTVgo (6 trang, khoảng 60 hàng), không chỉ 3 trang đầu.
  const pages = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((p) => req(`${API}/get-home-category?limit=20&page=${p}&platform=webPC`, {}, 9000).then((r) => JSON.parse(r.text).data?.items ?? []).catch(() => [])));
  const cats = pages.flat().filter((c: any) => c.title && (((c.extraData?.contentType ?? c.type) === 'vod' && c.extraData?.nodeId) || (c.extraData?.contentType === 'manual' && c.extraData?.filter?.manualItems?.length > 1)));
  const rows: (Row | null)[] = [];
  // Mỗi lúc 4 hàng, khỏi giành mạng với kênh đang xem.
  let i = 0;
  const run = async () => {
    for (let k = i++; k < cats.length; k = i++) {
      const c = cats[k];
      let list: any[] = [];
      if (c.extraData?.nodeId) {
        const sort = c.extraData?.filter?.sortBy ?? 'NEWEST';
        const r = await req(`${API}/vod/list-vod?nodeId=${c.extraData.nodeId}&limit=16&sortBy=${sort}`, {}, 9000).catch(() => null);
        list = r ? JSON.parse(r.text).data ?? [] : [];
      } else {
        // Hàng VTVgo tự chọn tay (Nổi bật trên VTVgo, Top show giải trí): lấy từng video theo mã.
        const ids: string[] = c.extraData.filter.manualItems.slice(0, 12);
        list = await Promise.all(ids.map((id) => req(`${API}/get-detail-vod?id=${id}&country=VN`, {}, 9000).then((r) => JSON.parse(r.text).data, () => null)));
      }
      const title = nice(String(c.title).replace(/^[^\p{L}\d"“]+/u, ''));
      const items = list
        .filter((v) => v?.id && v.title)
        .map((v) => toVod(v, title));
      rows[k] = items.length >= 3 ? { title, items } : null;
    }
  };
  await Promise.all([run(), run(), run(), run()]);
  const out = rows.filter((x): x is Row => !!x);
  if (!out.length) throw new Error('empty');
  return out;
}
function useShelf(on: boolean) {
  const [rows, setRows] = useState<Row[] | 'lỗi' | null>(null);
  const load = useCallback((fresh = false) => {
    if (fresh || !shelf || Date.now() - shelfAt > 30 * 60e3) {
      shelfAt = Date.now();
      shelf = loadShelf();
      shelf.catch(() => (shelf = null));
    }
    shelf.then(setRows, () => setRows('lỗi'));
  }, []);
  useEffect(() => {
    if (on) load();
  }, [on]);
  return { rows, load };
}

// Kênh tạm để bộ phát hiện tại phát video này (luồng xin bằng mã 'vod:<id>', trang dự phòng là trang xem của VTVgo).
export const vodChannel = (v: Vod): Channel => replay(`vod-${v.id}`, `vod:${v.id}`, v.t, `VTVgo+ · ${v.row}`, `https://vtvgo.vn/watch/${v.id}`);

const thumb = (u: string, w: number) => (u ? { uri: `${u}&w=${w}` } : undefined);

const Card = memo(function Card({ v, i, open }: { v: Vod; i: number; open: (v: Vod) => void }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 350, delay: Math.min(i, 6) * 40, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={v.t} onPress={() => (tap(), open(v))} style={({ pressed }) => [st.card, pressed && { opacity: 0.8 }]}>
        <View style={st.img}>
          <Image source={thumb(v.img, 360)} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={200} />
          {v.isNew && <Text style={st.new}>MỚI</Text>}
          {!!v.d && <Text style={st.dur}>{mmss(v.d)}</Text>}
        </View>
        <Text style={st.cardT} numberOfLines={2}>{v.t}</Text>
      </Pressable>
    </Animated.View>
  );
});

const Rail = memo(function Rail({ row, open }: { row: Row; open: (v: Vod) => void }) {
  return (
    <View style={{ marginTop: 20 }}>
      <View style={st.rowH}>
        <Text style={st.rowT} numberOfLines={1}>{row.title}</Text>
        <Text style={st.rowN}>{row.items.length} video</Text>
      </View>
      <FlatList
        horizontal
        data={row.items}
        keyExtractor={(v) => v.id}
        renderItem={({ item, index }) => <Card v={item} i={index} open={open} />}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingTop: 10 }}
        snapToInterval={178}
        decelerationRate="fast"
        initialNumToRender={3}
        windowSize={3}
      />
    </View>
  );
});

type Props = { W: number; bottom: number; show: boolean; onPlay: (c: Channel) => void; onAcct: () => void };
export const Plus = memo(function Plus({ W, bottom, show, onPlay, onAcct }: Props) {
  const vg = useVtvgo();
  const linked = !!vg.token && vg.exp > Date.now();
  const { rows, load } = useShelf(show && linked);
  const [chip, setChip] = useState(0);
  const [find, setFind] = useState<string | null>(null);
  const [found, setFound] = useState<Vod[] | 'đang' | null>(null);
  useEffect(() => {
    const q = find?.trim() ?? '';
    if (q.length < 2) return setFound(null);
    setFound('đang');
    let live = true;
    const t = setTimeout(() => void searchVod(q).then((x) => live && setFound(x), () => live && setFound([])), 450);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [find]);
  const [sel, setSel] = useState<Vod | null>(null);
  const ref = useRef<ScrollViewInstance>(null);
  const list = useMemo(() => (Array.isArray(rows) ? rows.filter((r) => !CHIPS[chip][1] || CHIPS[chip][1]!.test(r.title.toUpperCase())) : []), [rows, chip]);
  const hero = find === null ? list[0]?.items[0] : undefined;
  const open = useCallback((v: Vod) => setSel(v), []);

  if (!linked)
    return (
      <View style={{ flex: 1, alignItems: 'center', paddingTop: 40, paddingHorizontal: 28, gap: 12 }}>
        <View style={st.badge}><Text style={{ fontSize: 22, fontWeight: '800' }}>VTVgo<Text style={{ color: T.green, fontSize: 22, fontWeight: '800' }}>+</Text></Text></View>
        <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'center' }}>Phim, thời sự, thể thao, ca nhạc của VTVgo</Text>
        <Text style={{ fontSize: 14, color: T.grey, textAlign: 'center', lineHeight: 20 }}>Liên kết tài khoản VTVgo có gói VTV GO PLUS để xem kho video FHD và xem lại chương trình 8 ngày qua ngay trong app.</Text>
        <Press label="Liên kết tài khoản VTVgo" onPress={onAcct} style={st.cta}><Text style={{ fontSize: 15, fontWeight: '800', color: '#04140c' }}>Liên kết tài khoản VTVgo</Text></Press>
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={ref} contentContainerStyle={{ paddingBottom: bottom + 28 }} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          <Press label="Tìm video" onPress={() => setFind((f) => (f === null ? '' : null))} style={[st.chip, find !== null && st.chipOn]}>
            <Icon name={find !== null ? 'close' : 'search'} size={16} color={find !== null ? T.green : undefined} />
          </Press>
          {CHIPS.map(([name], i) => (
            <Press key={name} label={name} onPress={() => (setFind(null), setChip(i), ref.current?.scrollTo({ y: 0, animated: true }))} style={[st.chip, find === null && i === chip && st.chipOn]}>
              <Text style={[st.chipT, find === null && i === chip && { color: T.green }]}>{name}</Text>
            </Press>
          ))}
        </ScrollView>
        {find !== null && (
          <View>
            <TextInput autoFocus value={find} onChangeText={setFind} placeholder="Tìm phim, chương trình, ca sĩ…" placeholderTextColor={T.grey} returnKeyType="search" style={st.find} />
            {found === 'đang' && <Text style={st.note}>Đang tìm…</Text>}
            {Array.isArray(found) && !found.length && <Text style={st.note}>Không thấy video nào.</Text>}
            {Array.isArray(found) && !!found.length && <Rail row={{ title: `Kết quả cho "${find.trim()}"`, items: found }} open={open} />}
          </View>
        )}
        {rows === null && <Text style={st.note}>Đang tải kho video VTVgo…</Text>}
        {rows === 'lỗi' && (
          <View style={{ alignItems: 'center', gap: 12, paddingTop: 30 }}>
            <Text style={{ color: T.grey }}>Chưa tải được kho video.</Text>
            <Press onPress={() => load(true)} style={st.retry}><Text style={{ fontWeight: '700' }}>Tải lại</Text></Press>
          </View>
        )}
        {find === null && Array.isArray(rows) && !list.length && <Text style={st.note}>Chủ đề này hôm nay chưa có video.</Text>}
        {!!hero && (
          <Pressable accessibilityRole="button" accessibilityLabel={hero.t} onPress={() => (tap(), open(hero))} style={({ pressed }) => [st.hero, { height: Math.round(((W - 32) * 9) / 16) }, pressed && { opacity: 0.85 }]}>
            <Image source={thumb(hero.img, 900)} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={st.heroShade} />
            <View style={st.heroIn}>
              <Text style={{ fontSize: 17, fontWeight: '800' }} numberOfLines={2}>{hero.t}</Text>
              <Text style={{ fontSize: 12, color: T.soft, marginTop: 4 }} numberOfLines={1}>{[hero.row, mmss(hero.d)].filter(Boolean).join(' · ')}</Text>
            </View>
          </Pressable>
        )}
        {find === null && list.map((r, k) => <Rail key={`${k}-${r.title}`} row={r} open={open} />)}
      </ScrollView>
      <Detail v={sel} rows={Array.isArray(rows) ? rows : []} close={() => setSel(null)} open={open} bottom={bottom} play={(v) => (setSel(null), onPlay(vodChannel(v)))} />
    </View>
  );
});

// Trang chi tiết trượt lên trong tab: ảnh lớn, tên, thời lượng, chất lượng, nút Phát, mô tả, hàng cùng chủ đề.
function Detail({ v, rows, close, open, play, bottom }: { v: Vod | null; rows: Row[]; close: () => void; open: (v: Vod) => void; play: (v: Vod) => void; bottom: number }) {
  const [keep, setKeep] = useState(v);
  const [desc, setDesc] = useState('');
  const [lock, setLock] = useState('');
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (v) setKeep(v);
    Animated.timing(a, { toValue: v ? 1 : 0, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  useEffect(() => {
    setDesc('');
    if (!v) return;
    let live = true;
    req(`${API}/get-detail-vod?id=${v.id}&country=VN`, {}, 8000)
      .then((r) => live && setDesc(String(JSON.parse(r.text).data?.description ?? '').trim()))
      .catch(() => {});
    void vodFree(v.id).then((ok) => live && !ok && setLock(v.id));
    return () => void (live = false);
  }, [v?.id]);
  const x = keep;
  const same = x ? rows.find((r) => r.title === x.row)?.items.filter((i) => i.id !== x.id).slice(0, 8) ?? [] : [];
  return (
    <Animated.View pointerEvents={v ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: T.bg, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
      {x && (
        <ScrollView contentContainerStyle={{ paddingBottom: bottom + 28 }} showsVerticalScrollIndicator={false}>
          <View style={{ aspectRatio: 16 / 9, backgroundColor: T.card }}>
            <Image source={thumb(x.img, 900)} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <Press label="Đóng" onPress={close} style={st.close}><Icon name="close" size={18} /></Press>
          </View>
          <View style={{ padding: 16 }}>
            <Text style={{ fontSize: 19, fontWeight: '800' }} numberOfLines={3}>{x.t}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {!!x.d && <Text style={st.meta}>{mmss(x.d)}</Text>}
              <Text style={[st.meta, { color: T.green, backgroundColor: T.greenBg }]}>{x.q}</Text>
              <Text style={st.meta} numberOfLines={1}>{x.row}</Text>
            </View>
            {lock === x.id ? (
              // Video khóa bản quyền (DRM): app không phát được, mở đúng video này trong app VTVgo.
              <>
                <Press label="Mở trong app VTVgo" onPress={() => void Linking.openURL(`https://vtvgo.vn/watch/${x.id}`).catch(() => {})} style={st.play}>
                  <Icon name="play" size={18} color="#04140c" />
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#04140c' }}>Mở trong app VTVgo</Text>
                </Press>
                <Text style={{ fontSize: 12.5, color: T.soft, marginTop: 8 }}>Video này có khóa bản quyền, chỉ app VTVgo phát được.</Text>
              </>
            ) : (
              <Press label="Phát" onPress={() => play(x)} style={st.play}>
                <Icon name="play" size={18} color="#04140c" />
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#04140c' }}>Phát</Text>
              </Press>
            )}
            {!!desc && <Text style={{ fontSize: 13.5, color: T.soft, lineHeight: 20, marginTop: 14 }} numberOfLines={8}>{desc}</Text>}
          </View>
          {!!same.length && <Rail row={{ title: 'Cùng chủ đề', items: same }} open={open} />}
        </ScrollView>
      )}
    </Animated.View>
  );
}

const st = StyleSheet.create({
  chips: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 2, gap: 8 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: T.card },
  chipOn: { backgroundColor: T.greenBg, borderWidth: 1, borderColor: T.greenLine },
  chipT: { fontSize: 13, fontWeight: '600', color: T.soft },
  note: { color: T.grey, textAlign: 'center', paddingTop: 30, fontSize: 14 },
  retry: { paddingHorizontal: 18, height: 42, borderRadius: 21, backgroundColor: T.card2, alignItems: 'center', justifyContent: 'center' },
  hero: { marginHorizontal: 16, marginTop: 12, borderRadius: 18, overflow: 'hidden', backgroundColor: T.card },
  heroShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '65%' },
  heroIn: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  rowH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16 },
  rowT: { flex: 1, fontSize: 15, fontWeight: '800' },
  rowN: { fontSize: 12, fontWeight: '600', color: T.grey },
  card: { width: 168 },
  img: { width: 168, height: 94.5, borderRadius: 12, overflow: 'hidden', backgroundColor: T.card2 },
  cardT: { fontSize: 13, fontWeight: '600', color: T.soft, marginTop: 6, lineHeight: 17 },
  dur: { position: 'absolute', right: 6, bottom: 6, fontSize: 11, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.72)' },
  new: { position: 'absolute', left: 6, top: 6, fontSize: 10, fontWeight: '800', color: '#04140c', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: T.green },
  badge: { paddingHorizontal: 18, height: 52, borderRadius: 16, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center' },
  cta: { marginTop: 6, height: 48, paddingHorizontal: 24, borderRadius: 24, backgroundColor: T.green, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', right: 12, top: 12, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(30,32,35,0.75)', alignItems: 'center', justifyContent: 'center' },
  meta: { fontSize: 12, fontWeight: '700', color: T.soft, backgroundColor: T.card2, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, overflow: 'hidden', maxWidth: 220 },
  find: { marginHorizontal: 16, marginTop: 4, height: 42, borderRadius: 12, backgroundColor: T.card, color: '#fff', paddingHorizontal: 14, fontSize: 15 },
  play: { marginTop: 16, height: 48, borderRadius: 24, backgroundColor: T.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
