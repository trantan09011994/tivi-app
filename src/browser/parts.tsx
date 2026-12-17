import { BlurView } from 'expo-blur';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, Linking, ScrollView, Share, StyleSheet, Switch, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useGlass } from '../glass';
import { Press, Text } from '../ui';
import { clearDone, download, Kind, Media, noDownload, pause, remove, resume, size, useJobs } from './dl';
import { LISTS } from './rules';
import { ENGINES, forget, forgetOne, hostOf, packs, refresh, setAllow, setB, useB, Visit } from './store';

// Các phần phụ của Trình duyệt: biểu tượng, kính, Lịch sử, bảng aA của trang, Cài đặt.
export const GREY = '#8a8f94';
export const ACC = '#4a99ff';

export const Ico = ({ d, size = 22, color = '#fff', on = true }: { d: string; size?: number; color?: string; on?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={d} stroke={on ? color : 'rgba(255,255,255,0.28)'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);
export const I = {
  back: 'M15 5l-7 7 7 7',
  fwd: 'M9 5l7 7-7 7',
  share: 'M12 3v12M7.5 7.5L12 3l4.5 4.5M5 11v8a2 2 0 002 2h10a2 2 0 002-2v-8',
  book: 'M5 4h10a3 3 0 013 3v13l-4-2.5L10 20l-5-3z',
  reload: 'M20 11a8 8 0 10-2.3 5.7M20 5v6h-6',
  stop: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  clock: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  desk: 'M3 5h18v11H3zM8 20h8M12 16v4',
  phone: 'M8 3h8a1 1 0 011 1v16a1 1 0 01-1 1H8a1 1 0 01-1-1V4a1 1 0 011-1zM11 18h2',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  tv: 'M4 6h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1zM8 21h8M9 3l3 3 3-3',
  down: 'M12 3v12M7.5 10.5L12 15l4.5-4.5M5 19h14',
  gear: 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
};
export const Shield = ({ on, size = 15 }: { on: boolean; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" fill={on ? '#41d67c' : 'none'} stroke={on ? '#41d67c' : GREY} strokeWidth={2} />
  </Svg>
);
export function Glass({ style, children, r = 22 }: { style?: object; children: ReactNode; r?: number }) {
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.72)' }]} />
      {children}
    </View>
  );
}
function Screen({ title, close, top, children, right }: { title: string; close: () => void; top: number; children: ReactNode; right?: ReactNode }) {
  const deep = useGlass();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', paddingTop: top, zIndex: 40 }]}>
      {/* 4.0: chủ đề iOS 26 vào sâu Trình duyệt: nền đen có ánh sáng mờ phía trên, nút Xong dạng viên kính. */}
      {deep && <LinearGradient pointerEvents="none" colors={['rgba(80,90,110,0.22)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 260 }} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 }}>
        <Text style={{ flex: 1, fontSize: deep ? 28 : 20, fontWeight: '700' }}>{title}</Text>
        {right}
        <Press label="Xong" onPress={close} style={deep ? [st.chip, { height: 40, borderRadius: 20, paddingHorizontal: 18 }, DEEP.pill] : { padding: 8 }}><Text style={{ color: ACC, fontWeight: '600', fontSize: 17 }}>Xong</Text></Press>
      </View>
      {children}
    </View>
  );
}

const day = (t: number) => {
  const d = new Date(t);
  const k = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const now = new Date();
  const y = new Date(Date.now() - 864e5);
  if (k(d) === k(now)) return 'Hôm nay';
  if (k(d) === k(y)) return 'Hôm qua';
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};
const hm = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Lịch sử: tìm, xóa từng trang, xóa theo khoảng thời gian.
export function History({ close, open, top, bottom }: { close: () => void; open: (url: string) => void; top: number; bottom: number }) {
  const b = useB();
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState(false);
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (k ? b.hist.filter((v) => v.title.toLowerCase().includes(k) || v.url.toLowerCase().includes(k)) : b.hist).slice(0, 400);
  }, [b.hist, q]);
  const groups: [string, Visit[]][] = [];
  for (const v of list) {
    const g = day(v.at);
    if (groups[groups.length - 1]?.[0] !== g) groups.push([g, []]);
    groups[groups.length - 1][1].push(v);
  }
  const start = (n: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime() - n * 864e5;
  };
  const RANGES: [string, number][] = [
    ['1 giờ qua', Date.now() - 3600e3],
    ['Hôm nay', start(0)],
    ['Hôm nay và hôm qua', start(1)],
    ['Tất cả', 0],
  ];
  return (
    <Screen title="Dấu trang và lịch sử" close={close} top={top} right={<Press label="Xóa lịch sử" onPress={() => setAsk(!ask)} style={{ padding: 8 }}><Text style={{ color: '#ff6b6b', fontSize: 15 }}>Xóa…</Text></Press>}>
      <View style={[st.find, { marginHorizontal: 12 }]}>
        <Ico d={I.search} size={16} color={GREY} />
        <TextInput value={q} onChangeText={setQ} placeholder="Tìm trong lịch sử" placeholderTextColor={GREY} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, color: '#fff', fontSize: 15 }} />
      </View>
      {ask && (
        <View style={[st.group, { marginHorizontal: 12, marginTop: 10 }]}>
          <Text style={st.note}>Xóa lịch sử trong khoảng:</Text>
          {RANGES.map(([n, since]) => (
            <Press key={n} label={`Xóa ${n}`} onPress={() => (forget(since), setAsk(false))} style={st.btn}><Text style={{ color: '#ff8a8a' }}>{n}</Text></Press>
          ))}
        </View>
      )}
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 6 }} keyboardShouldPersistTaps="handled">
        {!q && !!b.marks.length && (
          <View style={{ gap: 6, marginBottom: 6 }}>
            <Text style={st.h}>Dấu trang</Text>
            {b.marks.map((m) => (
              <Press key={m.url} label={m.title} onPress={() => open(m.url)} style={st.row}>
                <Ico d={I.book} size={16} color={ACC} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 14.5 }}>{m.title}</Text>
                  <Text numberOfLines={1} style={{ color: GREY, fontSize: 12 }}>{hostOf(m.url)}</Text>
                </View>
                <Press label="Bỏ dấu trang" onPress={() => setB({ marks: b.marks.filter((x) => x.url !== m.url) })} style={{ padding: 6 }}><Ico d={I.stop} size={14} color={GREY} /></Press>
              </Press>
            ))}
          </View>
        )}
        {!list.length && <Text style={[st.note, { textAlign: 'center', marginTop: 30 }]}>{q ? 'Không có trang nào khớp' : 'Chưa có lịch sử. Tab riêng tư không ghi lịch sử.'}</Text>}
        {groups.map(([g, vs]) => (
          <View key={g} style={{ gap: 6 }}>
            <Text style={st.h}>{g}</Text>
            {vs.map((v) => (
              <Press key={`${v.url}${v.at}`} label={v.title} onPress={() => open(v.url)} style={st.row}>
                <Text style={{ color: GREY, fontSize: 12, width: 40 }}>{hm(v.at)}</Text>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 14.5 }}>{v.title}</Text>
                  <Text numberOfLines={1} style={{ color: GREY, fontSize: 12 }}>{hostOf(v.url)}</Text>
                </View>
                <Press label="Xóa khỏi lịch sử" onPress={() => forgetOne(v)} style={{ padding: 6 }}><Ico d={I.stop} size={14} color={GREY} /></Press>
              </Press>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

// Bảng aA của trang (như Safari): cỡ chữ, bản máy tính, tắt chặn cho trang này, dấu trang, lịch sử.
export function PageMenu({ url, desk, priv, close, onDesk, onHistory, onMark, onExit, onMedia, onSettings, marked, bottom }: { url: string; desk: boolean; priv: boolean; close: () => void; onDesk: () => void; onHistory: () => void; onMark: () => void; onExit: () => void; onMedia: () => void; onSettings: () => void; marked: boolean; bottom: number }) {
  const b = useB();
  const h = hostOf(url);
  const off = b.allow.includes(h);
  const z = (d: number) => setB({ zoom: Math.max(50, Math.min(200, b.zoom + d)) });
  const deep = useGlass();
  return (
    <Press label="Đóng bảng" onPress={close} style={[StyleSheet.absoluteFill, { zIndex: 30, justifyContent: 'flex-end' }]}>
      <Rise>
      <Glass r={22} style={{ marginHorizontal: 10, marginBottom: bottom + 120, padding: 12, gap: 10 }}>
        {/* 3.4: hai nút lớn trên cùng: về phần xem Tivi và Cài đặt trình duyệt. */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Press label="Về Xem Tivi" onPress={onExit} style={[st.big2, deep && DEEP.big]}>
            <Ico d={I.tv} size={24} />
            <Text style={{ fontSize: 17 }}>Về Tivi</Text>
          </Press>
          <Press label="Cài đặt trình duyệt" onPress={onSettings} style={[st.big2, deep && DEEP.big]}>
            <Ico d={I.gear} size={24} />
            <Text style={{ fontSize: 17 }}>Cài đặt</Text>
          </Press>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Press label="Chữ nhỏ hơn" onPress={() => z(-10)} style={[st.btn, { flex: 1 }]}><Text style={{ fontSize: 16 }}>A</Text></Press>
          <Text style={{ width: 64, textAlign: 'center', fontSize: 19 }}>{b.zoom}%</Text>
          <Press label="Chữ lớn hơn" onPress={() => z(10)} style={[st.btn, { flex: 1 }]}><Text style={{ fontSize: 23 }}>A</Text></Press>
        </View>
        <Press label={desk ? 'Yêu cầu trang di động' : 'Yêu cầu trang máy tính'} onPress={onDesk} style={st.line2}>
          <Ico d={desk ? I.phone : I.desk} size={22} />
          <Text style={{ flex: 1, fontSize: 19 }}>{desk ? 'Yêu cầu trang di động' : 'Yêu cầu trang máy tính'}</Text>
        </Press>
        {b.block && !!h && (
          <View style={st.line2}>
            <Shield on={!off} size={22} />
            <Text style={{ flex: 1, fontSize: 19 }} numberOfLines={1}>Chặn quảng cáo trên {h}</Text>
            <Switch value={!off} onValueChange={(v) => setAllow(h, !v)} />
          </View>
        )}
        <Press label={marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'} onPress={onMark} style={st.line2}>
          <Ico d={I.book} size={22} color={marked ? ACC : '#fff'} />
          <Text style={{ flex: 1, fontSize: 19 }}>{marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'}</Text>
        </Press>
        <Press label="Tải về trên trang này" onPress={onMedia} style={st.line2}>
          <Ico d={I.down} size={22} />
          <Text style={{ flex: 1, fontSize: 19 }}>Tải về trên trang này</Text>
        </Press>
        <Press label="Lịch sử" onPress={onHistory} style={st.line2}>
          <Ico d={I.clock} size={22} />
          <Text style={{ flex: 1, fontSize: 19 }}>Lịch sử</Text>
        </Press>
        {priv && <Text style={st.note2}>Tab riêng tư: không ghi lịch sử, cookie mất khi đóng tab.</Text>}
      </Glass>
      </Rise>
    </Press>
  );
}

// Hiện ra kiểu bảng iOS: lò xo phóng từ dưới lên (chạy bằng luồng đồ họa, không qua JS).
export function Rise({ children, from = 0.92, fill }: { children: ReactNode; from?: number; fill?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 22, stiffness: 260, mass: 0.9 }).start();
  }, []);
  return (
    <Animated.View style={{ flex: fill ? 1 : undefined, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }}>
      {children}
    </Animated.View>
  );
}

// Ứng dụng 1.1.1.1 của Cloudflare trên App Store và hồ sơ DNS-over-HTTPS (kho mở paulmillr/encrypted-dns, MIT).
const WARP = 'https://apps.apple.com/app/id1423538627';
const PROFILE = 'https://github.com/paulmillr/encrypted-dns/raw/master/profiles/';
const DNS: [string, string][] = [
  ['1.1.1.1 · nhanh, riêng tư', 'cloudflare-default-https'],
  ['1.1.1.2 · chặn thêm mã độc', 'cloudflare-malware-https'],
  ['1.1.1.3 · chặn mã độc + nội dung người lớn', 'cloudflare-family-https'],
];
function Seg<T extends string | number>({ v, items, set }: { v: T; items: [T, string][]; set: (x: T) => void }) {
  const deep = useGlass();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(([k, n]) => (
        <Press key={String(k)} label={n} onPress={() => set(k)} style={[st.chip, deep && DEEP.pill, v === k && st.chipOn]}><Text style={{ fontSize: 15 }} numberOfLines={1}>{n}</Text></Press>
      ))}
    </View>
  );
}

// Một dòng cài đặt kiểu iOS: tên, mô tả 1 dòng, bên phải là công tắc hoặc chữ.
function Row({ t, d, v, set, right, onPress, last }: { t: string; d?: string; v?: boolean; set?: (x: boolean) => void; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const body = (
    <View style={[st.srow, !last && st.sep]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 19 }} numberOfLines={2}>{t}</Text>
        {!!d && <Text style={st.note2} numberOfLines={3}>{d}</Text>}
      </View>
      {set ? <Switch value={!!v} onValueChange={set} /> : right}
    </View>
  );
  return onPress ? <Press label={t} onPress={onPress}>{body}</Press> : body;
}
// Chọn một trong vài giá trị, hiện dưới dòng tên.
function Pick<T extends string | number>({ t, d, v, items, set, last }: { t: string; d?: string; v: T; items: [T, string][]; set: (x: T) => void; last?: boolean }) {
  return (
    <View style={[{ paddingVertical: 10, gap: 8 }, !last && st.sep]}>
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 19 }}>{t}</Text>
        {!!d && <Text style={st.note2}>{d}</Text>}
      </View>
      <Seg v={v} items={items} set={set} />
    </View>
  );
}
function Sec({ h, children, foot }: { h: string; children: ReactNode; foot?: string }) {
  const deep = useGlass();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[st.h, { fontSize: 15 }]}>{h.toUpperCase()}</Text>
      <View style={[st.group2, deep && DEEP.group]}>
        {deep && <View pointerEvents="none" style={DEEP.shine} />}
        {children}
      </View>
      {!!foot && <Text style={[st.note2, { marginHorizontal: 8 }]}>{foot}</Text>}
    </View>
  );
}

// Cài đặt Trình duyệt (3.4): chia nhóm như Cài đặt › Safari, mỗi mục có mô tả ngắn.
export function Settings({ close, top, bottom, clearData, onDownloads }: { close: () => void; top: number; bottom: number; clearData: () => void; onDownloads: () => void }) {
  const b = useB();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [lists, setLists] = useState(false);
  const [dns, setDns] = useState(false);
  const upd = async () => {
    setBusy(true);
    await refresh(true);
    setBusy(false);
  };
  const when = b.at ? new Date(b.at + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : 'chưa';
  const p = packs();
  const pk = !p.all ? '' : p.bad.length ? `iPhone chưa nạp được ${p.bad.length}/${p.all} gói, mở lại Trình duyệt để dùng bản an toàn` : p.wait ? `Đang nạp ${p.ok}/${p.all} gói` : `iPhone đã nạp ${p.ok}/${p.all} gói${b.safe ? ' (bản an toàn)' : ''}`;
  const on = LISTS.filter((l) => b.lists[l.id]).length;
  const chev = (x?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {!!x && <Text style={{ color: GREY, fontSize: 17 }} numberOfLines={1}>{x}</Text>}
      <Ico d={I.fwd} size={16} color={GREY} />
    </View>
  );
  return (
    <Screen title="Cài đặt trình duyệt" close={close} top={top}>
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: bottom + 30, gap: 18 }}>
        <Sec h="Tìm kiếm">
          <Pick t="Công cụ tìm kiếm" d="Gõ chữ không phải địa chỉ web thì tìm bằng công cụ này" v={b.engine} items={ENGINES.map(([k, n]) => [k, n])} set={(engine) => setB({ engine })} />
          <Row t="Gợi ý khi gõ" d="Gợi ý từ dấu trang và lịch sử, không gửi đi đâu" v={b.sugg} set={(sugg) => setB({ sugg })} last />
        </Sec>

        <Sec h="Chung">
          <Pick t="Tab mới mở ra" d="Trang hiện ra khi bấm dấu + ở màn tab" v={b.newTab} items={[['fav', 'Mục ưa thích'], ['home', 'Google'], ['blank', 'Trang trống']]} set={(newTab) => setB({ newTab })} />
          <Row t="Giữ các tab khi mở lại" d="Tắt thì mỗi lần vào Trình duyệt bắt đầu bằng một tab mới" v={b.restore} set={(restore) => setB({ restore })} />
          <Pick t="Link mở app khác" d="Gọi điện, App Store, Zalo… hỏi trước hay mở luôn" v={b.ext} items={[['ask', 'Hỏi trước'], ['open', 'Mở luôn']]} set={(ext) => setB({ ext })} last />
        </Sec>

        <Sec h="Tab" foot="Tab không xem quá số này vẫn giữ địa chỉ, khi mở lại sẽ tải lại trang. Ít tab sống thì máy mát và mượt hơn.">
          <Pick t="Tự đóng tab" d="Đóng tab lâu không xem khi mở lại Trình duyệt" v={b.autoClose} items={[[0, 'Không'], [1, 'Sau 1 ngày'], [7, 'Sau 1 tuần'], [30, 'Sau 1 tháng']]} set={(autoClose) => setB({ autoClose })} />
          <Pick t="Số tab giữ sống" d="Số tab nạp sẵn trong bộ nhớ để chuyển tab tức thì" v={b.live} items={[[2, '2'], [3, '3'], [5, '5']]} set={(live) => setB({ live })} last />
        </Sec>

        <Sec h="Quyền riêng tư & bảo mật">
          <Row t="Chặn quảng cáo" d={b.rules ? `${b.rules.toLocaleString('vi-VN')} luật · ${on} danh sách · cập nhật ${when}` : 'Chưa có danh sách'} v={b.block} set={(v) => setB({ block: v })} />
          {!!pk && <Text style={[st.note, { paddingVertical: 6, color: p.bad.length ? '#ff9f0a' : p.wait ? GREY : '#30d158' }]}>{pk}</Text>}
          <Row t="Danh sách chặn" d="Chọn kho danh sách, nguồn và giấy phép" right={chev(`${on}/${LISTS.length}`)} onPress={() => setLists(!lists)} />
          {lists && (
            <View style={{ paddingLeft: 8 }}>
              {LISTS.map((l) => (
                <Row key={l.id} t={l.name} d={`${l.note ?? 'Mặc định'} · ${l.license}`} v={!!b.lists[l.id]} set={(v) => setB({ lists: { ...b.lists, [l.id]: v } })} />
              ))}
              <Text style={[st.note, { paddingVertical: 6 }]}>Đổi danh sách xong bấm Cập nhật ngay. Bật nhiều danh sách chặn được nhiều hơn nhưng dễ làm hỏng vài trang.</Text>
            </View>
          )}
          <Row t={busy ? 'Đang cập nhật…' : 'Cập nhật danh sách ngay'} d="Tự cập nhật 3 ngày một lần" right={chev()} onPress={() => void upd()} />
          <Row t="Chặn cửa sổ bật lên" d="Chặn tab, cửa sổ trang tự mở khi bạn không bấm" v={b.popups} set={(v) => setB({ popups: v })} />
          {!!b.allow.length && (
            <View style={[{ paddingVertical: 8, gap: 4 }, st.sep]}>
              <Text style={{ fontSize: 16 }}>Trang đã tắt chặn</Text>
              {b.allow.map((h) => (
                <View key={h} style={st.line}>
                  <Text style={{ flex: 1, color: GREY }}>{h}</Text>
                  <Press label={`Bật lại chặn cho ${h}`} onPress={() => setAllow(h, false)} style={{ padding: 6 }}><Text style={{ color: ACC }}>Bật lại</Text></Press>
                </View>
              ))}
            </View>
          )}
          <Row t="DNS 1.1.1.1" d="Cách bật DNS nhanh, riêng tư cho cả máy" right={chev()} onPress={() => setDns(!dns)} />
          {dns && (
            <View style={{ gap: 8, paddingVertical: 8 }}>
              <Text style={st.note}>iPhone không cho app tự đổi DNS. Bật cho cả máy bằng app 1.1.1.1 hoặc hồ sơ DNS (chỉ dùng một cách).</Text>
              <Text style={[st.note, { color: '#ffd60a' }]}>Nhiều trang báo "không kết nối được máy chủ": trong app 1.1.1.1 chọn chế độ "1.1.1.1" (chỉ DNS), đừng chọn WARP vì hay bị nhà mạng chặn. Vẫn lỗi thì tắt 1.1.1.1.</Text>
              <Press label="Mở app 1.1.1.1 trên App Store" onPress={() => void Linking.openURL(WARP).catch(() => {})} style={st.btn}><Text style={{}}>App 1.1.1.1 (App Store)</Text></Press>
              {DNS.map(([n, f]) => (
                <Press key={f} label={`Cài hồ sơ ${n}`} onPress={() => void Linking.openURL(`${PROFILE}${f}.mobileconfig`).catch(() => {})} style={st.btn}><Text style={{}}>Hồ sơ {n}</Text></Press>
              ))}
              <Text style={st.note}>Hồ sơ: Cài đặt › Đã tải hồ sơ › Cài đặt. Gỡ ở Cài đặt chung › VPN & Quản lý thiết bị.</Text>
            </View>
          )}
          <Row
            t="Xóa lịch sử và dữ liệu trang web"
            d={done || 'Lịch sử, bộ nhớ đệm, cookie của Trình duyệt (phần Tivi giữ nguyên)'}
            right={<Text style={{ color: '#ff6b6b' }}>Xóa</Text>}
            onPress={() => {
              forget(0);
              clearData();
              setDone('Đã xóa xong');
            }}
            last
          />
        </Sec>

        <Sec h="Trang web" foot="Không lưu mật khẩu, không tự điền. Muốn không ghi lịch sử thì mở tab Riêng tư.">
          <Pick t="Cỡ chữ mặc định" d="Áp cho mọi trang; từng trang chỉnh nhanh ở nút aA" v={b.zoom} items={[[85, '85%'], [100, '100%'], [115, '115%'], [130, '130%'], [150, '150%']]} set={(zoom) => setB({ zoom })} />
          <Row t="Trang máy tính cho mọi trang" d="Tắt thì chọn riêng từng trang ở nút aA" v={b.deskAll} set={(deskAll) => setB({ deskAll })} />
          <Row t="Tự phát video" d="Cho trang phát video ngay khi mở (tốn mạng hơn)" v={b.autoplay} set={(autoplay) => setB({ autoplay })} last />
        </Sec>

        <Sec h="Tải về" foot="Chỉ tải tệp có sẵn trên trang (ảnh, video mp4, nhạc mp3…). Không tải video có bản quyền khóa (DRM), không hỗ trợ YouTube, Facebook, Instagram, TikTok vì điều khoản các trang đó cấm.">
          <Pick t="Lưu ảnh và video vào" d="Nhạc, tài liệu luôn nằm trong mục Tải về của app" v={b.dlDest} items={[['photos', 'Ảnh · album Trình duyệt'], ['files', 'Tải về trong app']]} set={(dlDest) => setB({ dlDest })} />
          <Row t="Hỏi trước khi tải" d="Hiện tên, cỡ tệp rồi mới tải" v={b.dlAsk} set={(dlAsk) => setB({ dlAsk })} />
          <Row t="Mục đã tải" d="Xem tiến độ, tạm dừng, chia sẻ hoặc xóa" right={chev()} onPress={onDownloads} last />
        </Sec>

        <Sec h="Giới thiệu">
          <Text style={[st.note, { paddingVertical: 8 }]}>Xem Tivi · Trình duyệt 3.4. Chặn bằng bộ chặn nội dung có sẵn của iPhone (cùng loại Safari dùng), chỉ áp cho Trình duyệt, không áp cho phần xem Tivi. Trình duyệt có kho cookie riêng.</Text>
          {LISTS.map((l) => (
            <Text key={l.id} style={st.note}>{l.name} · {l.home} · {l.license}</Text>
          ))}
          <Text style={[st.note, { paddingBottom: 8 }]}>Hồ sơ DNS · github.com/paulmillr/encrypted-dns · MIT</Text>
        </Sec>
      </ScrollView>
    </Screen>
  );
}

// Phương tiện có trên trang (ảnh, video, nhạc, tệp): chọn để tải.
export function MediaList({ list, page, close, top, bottom, onDownloads }: { list: Media[] | null; page: string; close: () => void; top: number; bottom: number; onDownloads: () => void }) {
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [got, setGot] = useState<string[]>([]);
  const b = useB();
  if (noDownload(page))
    return (
      <Screen title="Tải về" close={close} top={top}>
        <Text style={[st.note, { padding: 16, fontSize: 14 }]}>Trang {hostOf(page)} không cho tải video, ảnh ra ngoài trong điều khoản sử dụng nên Trình duyệt không hỗ trợ tải ở đây.</Text>
      </Screen>
    );
  const shown = (list ?? []).filter((m) => kind === 'all' || m.kind === kind);
  const name = { image: 'Ảnh', video: 'Video', audio: 'Nhạc', file: 'Tệp' };
  const get = (m: Media) => {
    const go = () => (setGot((g) => [...g, m.url]), void download(m, page));
    if (!b.dlAsk) return go();
    Alert.alert(`Tải ${name[m.kind].toLowerCase()} này?`, `${m.name || m.url.split('/').pop()?.split('?')[0]}\nTừ ${hostOf(m.url)}`, [{ text: 'Thôi', style: 'cancel' }, { text: 'Tải', onPress: go }]);
  };
  return (
    <Screen title="Tải về trên trang này" close={close} top={top} right={<Press label="Mục đã tải" onPress={onDownloads} style={{ padding: 8 }}><Text style={{ color: ACC }}>Đã tải</Text></Press>}>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <Seg v={kind} items={[['all', `Tất cả ${list?.length ?? ''}`], ['video', 'Video'], ['image', 'Ảnh'], ['audio', 'Nhạc'], ['file', 'Tệp']]} set={setKind} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 8 }}>
        {!list && <Text style={st.note}>Đang tìm trên trang…</Text>}
        {!!list && !shown.length && <Text style={st.note}>Không thấy tệp nào tải được. Video phát dạng luồng (có khóa hoặc trực tiếp) không tải được.</Text>}
        {shown.map((m) => (
          <View key={m.url} style={st.row}>
            {m.kind === 'image' ? <Image source={{ uri: m.url }} style={{ width: 54, height: 54, borderRadius: 8, backgroundColor: '#111' }} /> : <View style={st.mtile}><Text style={{ fontSize: 12, color: GREY }}>{name[m.kind].toUpperCase()}</Text></View>}
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 14 }}>{m.name || m.url.split('/').pop()?.split('?')[0] || 'Không tên'}</Text>
              <Text numberOfLines={1} style={st.note}>{name[m.kind]}{(/\.([a-z0-9]{2,4})(\?|#|$)/i.exec(m.url)?.[1] ?? '').replace(/^./, (x) => ` ${x}`).toUpperCase()}{m.w ? ` · ${m.w}×${m.h}` : ''} · {hostOf(m.url)}</Text>
            </View>
            <Press label={`Tải ${m.name}`} onPress={() => get(m)} style={[st.chip, got.includes(m.url) && st.chipOn]}><Text style={{ fontSize: 13, color: got.includes(m.url) ? GREY : ACC }}>{got.includes(m.url) ? 'Đã thêm' : 'Tải'}</Text></Press>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

// Mục đã tải: tiến độ, tạm dừng / tiếp, chia sẻ (lưu vào Tệp), xóa.
export function Downloads({ close, top, bottom }: { close: () => void; top: number; bottom: number }) {
  const jobs = useJobs();
  return (
    <Screen title="Mục đã tải" close={close} top={top} right={jobs.some((j) => j.state === 'xong' || j.state === 'loi') ? <Press label="Xóa mục đã xong" onPress={() => void clearDone()} style={{ padding: 8 }}><Text style={{ color: ACC }}>Xóa hết</Text></Press> : undefined}>
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 8 }}>
        {!jobs.length && <Text style={st.note}>Chưa tải gì. Mở một trang, bấm aA › Tải về trên trang này.</Text>}
        {jobs.map((j) => {
          const pct = j.total > 0 ? j.got / j.total : 0;
          const line = j.state === 'tai' ? `${size(j.got)}${j.total > 0 ? ` / ${size(j.total)}` : ''}` : j.state === 'dung' ? `Tạm dừng · ${size(j.got)}` : j.state === 'loi' ? `Lỗi: ${j.err}` : j.where === 'photos' ? 'Đã lưu vào Ảnh · album Trình duyệt' : j.err ?? 'Đã tải · bấm Chia sẻ để lưu vào Tệp';
          return (
            <View key={j.id} style={[st.row, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{j.name || j.url.split('/').pop()?.split('?')[0]}</Text>
                {j.state === 'tai' && <Press label="Tạm dừng" onPress={() => void pause(j.id)} style={st.chip}><Text style={{ fontSize: 13 }}>Dừng</Text></Press>}
                {j.state === 'dung' && <Press label="Tải tiếp" onPress={() => void resume(j.id)} style={st.chip}><Text style={{ fontSize: 13, color: ACC }}>Tiếp</Text></Press>}
                {j.state === 'xong' && !!j.path && <Press label="Chia sẻ" onPress={() => void Share.share({ url: j.path! }).catch(() => {})} style={st.chip}><Ico d={I.share} size={16} /></Press>}
                <Press label="Xóa" onPress={() => void remove(j.id)} style={{ padding: 6 }}><Ico d={I.trash} size={18} color={GREY} /></Press>
              </View>
              {(j.state === 'tai' || j.state === 'dung') && (
                <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)' }}><View style={{ width: `${Math.round(pct * 100)}%`, height: 4, borderRadius: 2, backgroundColor: ACC }} /></View>
              )}
              <Text style={[st.note, j.state === 'loi' && { color: '#ff8a8a' }]} numberOfLines={2}>{line}</Text>
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

// 4.0: kiểu kính tối iOS 26 cho các màn bên trong Trình duyệt (bật/tắt theo Cài đặt > Chủ đề iOS 26).
const DEEP = StyleSheet.create({
  group: { backgroundColor: 'rgba(0,0,0,0.72)', borderColor: 'rgba(255,255,255,0.14)', borderRadius: 22, overflow: 'hidden' },
  shine: { position: 'absolute', top: 0, left: 18, right: 18, height: 1, backgroundColor: 'rgba(255,255,255,0.22)' },
  pill: { backgroundColor: 'rgba(0,0,0,0.82)', borderColor: 'rgba(255,255,255,0.16)', borderWidth: 1 },
  big: { backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderRadius: 20 },
});

export const st = StyleSheet.create({
  group: { borderRadius: 16, padding: 12, gap: 10, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  line2: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 6 },
  h: { fontSize: 13, color: GREY, marginLeft: 16 },
  note: { fontSize: 12, color: GREY, lineHeight: 17 },
  // 3.9: chữ trong Cài đặt trình duyệt to hơn (tên mục 19, mô tả 15, tiêu đề nhóm 15).
  note2: { fontSize: 15, color: GREY, lineHeight: 20 },
  btn: { height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  find: { height: 40, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  group2: { borderRadius: 16, paddingHorizontal: 14, backgroundColor: 'rgba(28,28,30,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  srow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingVertical: 10 },
  sep: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  mtile: { width: 54, height: 54, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  big2: { flex: 1, height: 72, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipOn: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.4)' },
});
