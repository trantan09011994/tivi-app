import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, FlatList, Image, Pressable, ScrollView, ScrollViewInstance, StyleSheet, TextInput, View } from 'react-native';
import { isHidden, loadHidden, markVod, planOk, req, vodFree, vodPlays } from './api';
import { Channel, replay } from './channels';
import { T } from './theme';
import { G, useGlass } from './glass';
import { Icon, Press, tap, Text } from './ui';
import { useVtvgo } from './vtvgo';

// Tab VTVgo+ (bản 2.6, người xem duyệt bản xem trước 16/12/2026): kho video của VTVgo theo chủ đề, giống trang chủ VTVgo.
// Danh mục lấy từ chính VTVgo (trang chủ: các hàng chủ đề, mỗi hàng một nhóm video). Video phát bằng trình phát của app
// (luồng thường, không DRM: có cửa sổ nhỏ, xoay ngang); video nào chỉ có luồng khóa thì app mở trang VTVgo, không lách khóa.
const API = 'https://api.vtvdigital.org/content/v21.0';
// node: thẻ phim bộ (bấm vào ra danh sách tập của nhóm video này).
export type Vod = { id: string; t: string; img: string; d: number; q: string; isNew: boolean; row: string; node?: string; plans?: string[] };
type Row = { title: string; items: Vod[]; film?: boolean };

const CHIPS: [string, RegExp | null][] = [
  ['Nổi bật', null],
  ['Thời sự', /TIN|THỜI SỰ|CHÍNH TRỊ|Y TẾ|KIỂM CHỨNG|BẢN TIN/],
  ['Phim', /PHIM|MÀN ẢNH|SERIES|SCTV|PRIME/],
  ['Thể thao', /THỂ THAO|LALIGA|LIGUE|BÓNG|SEA GAMES|HIGHLIGHT|ESPORTS|FULL TRẬN/],
  ['Ca nhạc', /CONCERT|SAO MAI|CHÈO|PHẦN THI|NHẠC|CA SĨ|GIAI ĐIỆU|NGHỆ SĨ/],
  ['Giải trí', /SHOW|SAO|SHOWBIZ|GAME|RADAR|GIẢI TRÍ/],
  ['Thiếu nhi', /BÉ|KIDS|CỔ TÍCH|TUỔI THƠ|SIÊU NHÂN|THIẾU NHI|MẶT TRỜI NHỎ/],
  ['Khám phá', /WILD|MUÔN LOÀI|TÀI LIỆU|KHÁM PHÁ|ĐẸP BẤT NGỜ|60S|BẢN LÀNG/],
  ['Ẩm thực', /ẨM THỰC|MÓN ĂN|ĂN NGON|LÀNG NGHỀ|CƠM NHÀ/],
  ['Sức khỏe', /SỨC KHỎE|Y TẾ|THỜI TIẾT|KHỎE/],
  ['Đặc sắc', /ĐẶC SẮC|ĐỪNG BỎ LỠ|TRIỂN LÃM|NỔI BẬT|TIÊU ĐIỂM|VTV|SCTV|CHÍNH SÁCH|TALK/],
];

const PHIM = 2;
// "TIN TỨC THỂ THAO" -> "Tin tức thể thao": tên hàng của VTVgo viết hoa hết, đọc mỏi mắt.
const nice = (t: string) => {
  const s = t.toLocaleLowerCase('vi').trim();
  return s.charAt(0).toLocaleUpperCase('vi') + s.slice(1);
};
export const mmss = (s: number) =>
  !s ? '' : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

let shelf: Promise<Row[]> | null = null;
let shelfAt = 0;
const toVod = (v: any, row: string): Vod => ({ id: String(v.id), t: String(v.title).trim(), img: v.images?.horizontal || v.images?.horizontalBig || v.images?.background || '', d: v.durationSecond || 0, q: String(v.definition || 'hd').toUpperCase(), isNew: JSON.stringify(v.labels ?? '').includes('MỚI'), row, plans: Array.isArray(v.planIDs) && v.planIDs.length ? v.planIDs.map(String) : undefined });
// Tìm video trong cả kho VTVgo (2.7).
export async function searchVod(q: string): Promise<Vod[]> {
  const r = await req(`${API}/search/vod?q=${encodeURIComponent(q)}&limit=40`, {}, 9000);
  const list: any[] = JSON.parse(r.text).data?.vods ?? [];
  return keepOk(list.filter((v) => v?.id && v.title).map((v) => toVod(v, 'Tìm kiếm')));
}
// Bỏ video thuộc gói chưa mua (dùng cho kết quả tìm và danh sách tập).
async function keepOk(items: Vod[]): Promise<Vod[]> {
  await loadHidden();
  const sample = new Map<string, string[]>();
  for (const v of items) for (const p of v.plans ?? []) sample.set(p, [...(sample.get(p) ?? []), v.id].slice(0, 2));
  const ok = new Map<string, boolean | null>();
  await Promise.all([...sample].map(async ([p, id]) => ok.set(p, await planOk(p, id))));
  return items.filter((v) => !isHidden(v.id) && (!v.plans || v.plans.some((p) => ok.get(p) !== false)));
}
async function loadShelf(): Promise<Row[]> {
  // 2.7: đủ mọi trang của trang chủ VTVgo (6 trang, khoảng 60 hàng), không chỉ 3 trang đầu.
  const pages = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((p) => req(`${API}/get-home-category?limit=20&page=${p}&platform=webPC`, {}, 9000).then((r) => JSON.parse(r.text).data?.items ?? []).catch(() => [])));
  const isRow = (c: any) => c.title && (((c.extraData?.contentType ?? c.type) === 'vod' && c.extraData?.nodeId) || (c.extraData?.contentType === 'manual' && c.extraData?.filter?.manualItems?.length > 1));
  const cats: any[] = pages.flat().filter(isRow);
  // 2.8: thêm các chuyên trang phim của VTVgo (Phim truyện, One VTV Max). Hàng của One VTV Max chỉ giữ hàng nào
  // tài khoản xem được (SCTV, VTVPrime, thiếu nhi...); phim của gói One VTV Max mà người xem chưa mua thì bỏ.
  const [films, series] = await loadFilmPages();
  const seen = new Map(cats.map((c) => [String(c.extraData?.nodeId ?? c.id), c]));
  for (const f of films) {
    const k = String(f.extraData?.nodeId ?? f.id);
    const old = seen.get(k);
    if (old) old.film = old.film || f.film;
    else {
      seen.set(k, f);
      cats.push(f);
    }
  }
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
      if (c.check && items[0] && !(await vodFree(items[0].id))) {
        rows[k] = null;
        continue;
      }
      rows[k] = items.length >= 3 ? { title, items, film: !!c.film } : null;
    }
  };
  await Promise.all([run(), run(), run(), run()]);
  const out = await dropLocked([...rows.filter((x): x is Row => !!x), ...series]);
  if (!out.length) throw new Error('empty');
  return out;
}
// 3.1: bỏ video thuộc gói tài khoản chưa mua (phim nước ngoài One VTV Max...): người xem bấm vào cũng không xem được.
// Video miễn phí luôn giữ. Hàng còn dưới 3 video thì bỏ cả hàng.
let hidden = 0;
export const hiddenCount = () => hidden;
async function dropLocked(rows: Row[]): Promise<Row[]> {
  await loadHidden();
  const sample = new Map<string, string[]>();
  for (const r of rows) for (const v of r.items) for (const p of v.plans ?? []) sample.set(p, [...(sample.get(p) ?? []), v.id].slice(0, 2));
  const ok = new Map<string, boolean | null>();
  await Promise.all([...sample].map(async ([p, id]) => ok.set(p, await planOk(p, id))));
  // Xem được khi: miễn phí, hoặc một trong các gói của video đã mua/chưa rõ.
  const can = (v: Vod) => !isHidden(v.id) && (!v.plans || v.plans.some((p) => ok.get(p) !== false));
  hidden = 0;
  const out: Row[] = [];
  for (const r of rows) {
    const items = r.items.filter(can);
    hidden += r.items.length - items.length;
    if (items.length >= 3) out.push(items.length === r.items.length ? r : { ...r, items });
  }
  return out;
}
// Các khối của một chuyên trang VTVgo (trang web gọi y như vậy: /section?id=<tên trang>&page=N).
async function sectionBlocks(id: string, max = 5): Promise<any[]> {
  const out: any[] = [];
  for (let p = 1; p <= max; p++) {
    const r = await req(`${API}/section?id=${encodeURIComponent(id)}&limit=20&page=${p}&platform=webPC`, {}, 9000).catch(() => null);
    const d: any[] = r ? JSON.parse(r.text).data ?? [] : [];
    if (!Array.isArray(d) || !d.length) break;
    out.push(...d);
  }
  return out;
}
async function loadFilmPages(): Promise<[any[], Row[]]> {
  const [pt, max] = await Promise.all([sectionBlocks('phim-truyen'), sectionBlocks('one-vtv-max')]);
  const isRow = (c: any) => c?.title && ((c.extraData?.contentType === 'vod' && c.extraData?.nodeId) || (c.extraData?.contentType === 'manual' && c.extraData?.filter?.manualItems?.length > 1));
  const films = [...pt.filter(isRow).map((c) => ({ ...c, film: true })), ...max.filter(isRow).map((c) => ({ ...c, film: /PHIM|SCTV|PRIME|MÀN ẢNH/i.test(c.title), check: true }))];
  // Nhóm phim bộ (Phim tâm lý - tình cảm, Phim chính luận - phá án...): mỗi thẻ là một bộ phim, mã nhóm tập lấy từ chính trang.
  const groups = pt.filter((c) => c?.type === 'nested-page' && c.items?.length >= 3 && !/SHORTS/i.test(c.title));
  const series = await Promise.all(
    groups.map(async (g): Promise<Row | null> => {
      const sub = await sectionBlocks(g.items[0].id, 3);
      const node = new Map(sub.filter((x) => x?.extraData?.nodeId).map((x) => [x.id, String(x.extraData.nodeId)]));
      const title = nice(String(g.title).replace(/^[^\p{L}\d"“]+/u, ''));
      const items = g.items
        .filter((x: any) => node.has(x.id))
        .map((x: any): Vod => ({ id: x.id, t: nice(String(x.title)), img: x.image || '', d: 0, q: 'PHIM BỘ', isNew: false, row: title, node: node.get(x.id) }));
      return items.length >= 3 ? { title, items, film: true } : null;
    }),
  );
  return [films, series.filter((x): x is Row => !!x)];
}

// 3.3: Cài đặt > Kiểm tra và sửa link > Phim VTVgo+: thử phát từng video (phim lẻ, tập phim bộ) bằng tài khoản đang
// liên kết; cái nào không phát được thì ẩn (nhớ 3 ngày rồi thử lại), phát được thì giữ. Xong thì tải lại kệ phim.
type Scan = { run: boolean; done: number; all: number; bad: number; at: number };
let scan: Scan = { run: false, done: 0, all: 0, bad: 0, at: 0 };
const scanSubs = new Set<() => void>();
const setScan = (x: Partial<Scan>) => {
  scan = { ...scan, ...x };
  scanSubs.forEach((f) => f());
};
export const usePlusScan = () => useSyncExternalStore((f) => (scanSubs.add(f), () => void scanSubs.delete(f)), () => scan);
let scanStop = false;
export const stopPlusScan = () => void (scanStop = true);
export async function scanPlus() {
  if (scan.run) return;
  scanStop = false;
  setScan({ run: true, done: 0, all: 0, bad: 0 });
  try {
    const rows = await loadShelf();
    const ids = new Set<string>();
    const todo: string[] = [];
    const add = (id: string) => !ids.has(id) && (ids.add(id), todo.push(id));
    for (const r of rows) for (const v of r.items) if (!v.node) add(v.id);
    // Phim bộ: thử tập đầu của mỗi bộ (cả bộ cùng gói).
    const nodes = [...new Set(rows.flatMap((r) => r.items.filter((v) => v.node).map((v) => v.node!)))];
    await Promise.all(
      nodes.map((n) =>
        req(`${API}/vod/list-vod?nodeId=${n}&limit=1&sortBy=NEWEST`, {}, 9000)
          .then((r) => ((JSON.parse(r.text).data ?? []) as any[]).forEach((e) => e?.id && add(String(e.id))))
          .catch(() => {}),
      ),
    );
    setScan({ all: todo.length });
    const work = async () => {
      for (let id = todo.shift(); id && !scanStop; id = todo.shift()) {
        const ok = await vodPlays(id);
        if (ok !== null) markVod(id, ok);
        setScan({ done: scan.done + 1, bad: scan.bad + (ok === false ? 1 : 0) });
      }
    };
    await Promise.all([work(), work(), work(), work()]);
  } catch {}
  shelf = null;
  setScan({ run: false, at: Date.now() });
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
// Video khóa bản quyền (2.7): không xin luồng, nhúng nguyên trang xem của VTVgo; trang tự phát bằng cơ chế của iPhone.
export const vodChannel = (v: Vod, locked = false): Channel => {
  const c = replay(`vod-${v.id}`, locked ? '' : `vod:${v.id}`, v.t, `VTVgo+ · ${v.row}`, `https://vtvgo.vn/watch/${v.id}`);
  return locked ? { ...c, plain: true } : c;
};

const thumb = (u: string, w: number) => (u ? { uri: `${u}&w=${w}` } : undefined);

const Card = memo(function Card({ v, i, open }: { v: Vod; i: number; open: (v: Vod) => void }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 350, delay: Math.min(i, 6) * 40, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={v.t} onPress={() => (tap(), open(v))} style={({ pressed }) => [st.card, pressed && { opacity: 0.8 }]}>
        <View style={[st.img, useGlass() && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 16 }]}>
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
  const glass = useGlass();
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
  const list = useMemo(() => (Array.isArray(rows) ? rows.filter((r) => !CHIPS[chip][1] || (chip === PHIM && r.film) || CHIPS[chip][1]!.test(r.title.toUpperCase())).sort((a, b) => (chip === PHIM ? +!!b.film - +!!a.film : 0)) : []), [rows, chip]);
  const hero = find === null ? list[0]?.items[0] : undefined;
  const open = useCallback((v: Vod) => setSel(v), []);

  if (!linked)
    return (
      <View style={{ flex: 1, alignItems: 'center', paddingTop: 40, paddingHorizontal: 28, gap: 12 }}>
        <View style={[st.badge, glass && G.card]}><Text style={{ fontSize: 22, fontWeight: '800' }}>VTVgo<Text style={{ color: T.green, fontSize: 22, fontWeight: '800' }}>+</Text></Text></View>
        <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'center' }}>Phim, thời sự, thể thao, ca nhạc của VTVgo</Text>
        <Text style={{ fontSize: 14, color: T.grey, textAlign: 'center', lineHeight: 20 }}>Liên kết tài khoản VTVgo có gói VTV GO PLUS để xem kho video FHD và xem lại chương trình 8 ngày qua ngay trong app.</Text>
        <Press label="Liên kết tài khoản VTVgo" onPress={onAcct} style={st.cta}><Text style={{ fontSize: 15, fontWeight: '800', color: '#04140c' }}>Liên kết tài khoản VTVgo</Text></Press>
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={ref} contentContainerStyle={{ paddingBottom: bottom + 28 }} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          <Press label="Tìm video" onPress={() => setFind((f) => (f === null ? '' : null))} style={[st.chip, glass && G.faux, glass && { borderRadius: 16 }, find !== null && st.chipOn]}>
            <Icon name={find !== null ? 'close' : 'search'} size={16} color={find !== null ? T.green : undefined} />
          </Press>
          {CHIPS.map(([name], i) => (
            <Press key={name} label={name} onPress={() => (setFind(null), setChip(i), ref.current?.scrollTo({ y: 0, animated: true }))} style={[st.chip, glass && G.faux, glass && { borderRadius: 16 }, find === null && i === chip && st.chipOn]}>
              <Text style={[st.chipT, find === null && i === chip && { color: T.green }]}>{name}</Text>
            </Press>
          ))}
        </ScrollView>
        {find !== null && (
          <View>
            <TextInput autoFocus value={find} onChangeText={setFind} placeholder="Tìm phim, chương trình, ca sĩ…" placeholderTextColor={T.grey} returnKeyType="search" style={[st.find, glass && G.pill]} />
            {found === 'đang' && <Text style={st.note}>Đang tìm…</Text>}
            {Array.isArray(found) && !found.length && <Text style={st.note}>Không thấy video nào.</Text>}
            {Array.isArray(found) && !!found.length && <Rail row={{ title: `Kết quả cho "${find.trim()}"`, items: found }} open={open} />}
          </View>
        )}
        {rows === null && <Text style={st.note}>Đang tải kho video VTVgo…</Text>}
        {rows === 'lỗi' && (
          <View style={{ alignItems: 'center', gap: 12, paddingTop: 30 }}>
            <Text style={{ color: T.grey }}>Chưa tải được kho video.</Text>
            <Press onPress={() => load(true)} style={[st.retry, glass && G.pill]}><Text style={{ fontWeight: '700' }}>Tải lại</Text></Press>
          </View>
        )}
        {find === null && Array.isArray(rows) && !list.length && <Text style={st.note}>Chủ đề này hôm nay chưa có video.</Text>}
        {!!hero && (
          <Pressable accessibilityRole="button" accessibilityLabel={hero.t} onPress={() => (tap(), open(hero))} style={({ pressed }) => [st.hero, glass && G.card, { height: Math.round(((W - 32) * 9) / 16) }, pressed && { opacity: 0.85 }]}>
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
      <Detail v={sel} rows={Array.isArray(rows) ? rows : []} close={() => setSel(null)} open={open} bottom={bottom} play={(v, locked) => (setSel(null), onPlay(vodChannel(v, locked)))} />
    </View>
  );
});

// Trang chi tiết trượt lên trong tab: ảnh lớn, tên, thời lượng, chất lượng, nút Phát, mô tả, hàng cùng chủ đề.
function Detail({ v, rows, close, open, play, bottom }: { v: Vod | null; rows: Row[]; close: () => void; open: (v: Vod) => void; play: (v: Vod, locked: boolean) => void; bottom: number }) {
  const glass = useGlass();
  const [keep, setKeep] = useState(v);
  const [desc, setDesc] = useState('');
  const [lock, setLock] = useState('');
  const [eps, setEps] = useState<Vod[] | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (v) setKeep(v);
    Animated.timing(a, { toValue: v ? 1 : 0, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  useEffect(() => {
    setDesc('');
    setEps(null);
    if (!v) return;
    let live = true;
    if (v.node) {
      // Phim bộ: danh sách tập (tập cũ trước).
      req(`${API}/vod/list-vod?nodeId=${v.node}&limit=60&sortBy=NEWEST`, {}, 9000)
        .then((r) => keepOk(((JSON.parse(r.text).data ?? []) as any[]).filter((e) => e?.id && e.title).map((e) => toVod(e, v.t)).reverse()))
        .then((x) => live && setEps(x))
        .catch(() => live && setEps([]));
      return () => void (live = false);
    }
    req(`${API}/get-detail-vod?id=${v.id}&country=VN`, {}, 8000)
      .then((r) => live && setDesc(String(JSON.parse(r.text).data?.description ?? '').trim()))
      .catch(() => {});
    // Mở phim mà không phát được: báo khóa và ẩn phim này từ lần tải sau.
    void vodPlays(v.id).then((ok) => {
      if (ok !== null) markVod(v.id, ok);
      if (live && ok === false) setLock(v.id);
    });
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
            <Press label="Đóng" onPress={close} style={[st.close, glass && G.pill]}><Icon name="close" size={18} /></Press>
          </View>
          <View style={{ padding: 16 }}>
            <Text style={{ fontSize: 19, fontWeight: '800' }} numberOfLines={3}>{x.t}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {!!x.d && <Text style={st.meta}>{mmss(x.d)}</Text>}
              <Text style={[st.meta, { color: T.green, backgroundColor: T.greenBg }]}>{x.q}</Text>
              <Text style={st.meta} numberOfLines={1}>{x.row}</Text>
            </View>
            {x.node ? (
              <View style={{ marginTop: 14, gap: 8 }}>
                {eps === null && <Text style={{ color: T.grey }}>Đang tải danh sách tập…</Text>}
                {eps?.length === 0 && <Text style={{ color: T.grey }}>Chưa tải được danh sách tập.</Text>}
                {eps?.map((ep, k) => (
                  <Pressable key={ep.id} accessibilityRole="button" accessibilityLabel={ep.t} onPress={() => (tap(), open(ep))} style={({ pressed }) => [st.ep, pressed && { opacity: 0.8 }]}>
                    <View style={st.epImg}>
                      <Image source={thumb(ep.img, 240)} style={StyleSheet.absoluteFill} resizeMode="cover" />
                      {!!ep.d && <Text style={st.dur}>{mmss(ep.d)}</Text>}
                    </View>
                    <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: T.soft }} numberOfLines={3}>{ep.t || `Tập ${k + 1}`}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
            <>
            <Press label="Phát" onPress={() => play(x, lock === x.id)} style={st.play}>
              <Icon name="play" size={18} color="#04140c" />
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#04140c' }}>Phát</Text>
            </Press>
            {lock === x.id && <Text style={{ fontSize: 12.5, color: T.soft, marginTop: 8 }}>Video có khóa bản quyền: phát bằng trang VTVgo trong khung.</Text>}
            </>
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
  ep: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  epImg: { width: 128, height: 72, borderRadius: 10, overflow: 'hidden', backgroundColor: T.card2 },
  play: { marginTop: 16, height: 48, borderRadius: 24, backgroundColor: T.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
