import { BlurView } from 'expo-blur';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Linking, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Press, Text } from '../ui';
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
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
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
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', paddingTop: top, zIndex: 40 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 20, fontWeight: '800' }}>{title}</Text>
        {right}
        <Press label="Xong" onPress={close} style={{ padding: 8 }}><Text style={{ color: ACC, fontWeight: '700', fontSize: 16 }}>Xong</Text></Press>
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
    <Screen title="Dấu trang và lịch sử" close={close} top={top} right={<Press label="Xóa lịch sử" onPress={() => setAsk(!ask)} style={{ padding: 8 }}><Text style={{ color: '#ff6b6b', fontWeight: '700', fontSize: 15 }}>Xóa…</Text></Press>}>
      <View style={[st.find, { marginHorizontal: 12 }]}>
        <Ico d={I.search} size={16} color={GREY} />
        <TextInput value={q} onChangeText={setQ} placeholder="Tìm trong lịch sử" placeholderTextColor={GREY} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, color: '#fff', fontSize: 15 }} />
      </View>
      {ask && (
        <View style={[st.group, { marginHorizontal: 12, marginTop: 10 }]}>
          <Text style={st.note}>Xóa lịch sử trong khoảng:</Text>
          {RANGES.map(([n, since]) => (
            <Press key={n} label={`Xóa ${n}`} onPress={() => (forget(since), setAsk(false))} style={st.btn}><Text style={{ fontWeight: '700', color: '#ff8a8a' }}>{n}</Text></Press>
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
export function PageMenu({ url, desk, priv, close, onDesk, onHistory, onMark, onExit, marked, bottom }: { url: string; desk: boolean; priv: boolean; close: () => void; onDesk: () => void; onHistory: () => void; onMark: () => void; onExit: () => void; marked: boolean; bottom: number }) {
  const b = useB();
  const h = hostOf(url);
  const off = b.allow.includes(h);
  const z = (d: number) => setB({ zoom: Math.max(50, Math.min(200, b.zoom + d)) });
  return (
    <Press label="Đóng bảng" onPress={close} style={[StyleSheet.absoluteFill, { zIndex: 30, justifyContent: 'flex-end' }]}>
      <Rise>
      <Glass r={22} style={{ marginHorizontal: 10, marginBottom: bottom + 120, padding: 12, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Press label="Chữ nhỏ hơn" onPress={() => z(-10)} style={[st.btn, { flex: 1 }]}><Text style={{ fontSize: 13, fontWeight: '700' }}>A</Text></Press>
          <Text style={{ width: 56, textAlign: 'center', fontWeight: '700' }}>{b.zoom}%</Text>
          <Press label="Chữ lớn hơn" onPress={() => z(10)} style={[st.btn, { flex: 1 }]}><Text style={{ fontSize: 19, fontWeight: '700' }}>A</Text></Press>
        </View>
        <Press label={desk ? 'Yêu cầu trang di động' : 'Yêu cầu trang máy tính'} onPress={onDesk} style={st.line2}>
          <Ico d={desk ? I.phone : I.desk} size={19} />
          <Text style={{ flex: 1 }}>{desk ? 'Yêu cầu trang di động' : 'Yêu cầu trang máy tính'}</Text>
        </Press>
        {b.block && !!h && (
          <View style={st.line2}>
            <Shield on={!off} size={19} />
            <Text style={{ flex: 1 }} numberOfLines={1}>Chặn quảng cáo trên {h}</Text>
            <Switch value={!off} onValueChange={(v) => setAllow(h, !v)} />
          </View>
        )}
        <Press label={marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'} onPress={onMark} style={st.line2}>
          <Ico d={I.book} size={19} color={marked ? ACC : '#fff'} />
          <Text style={{ flex: 1 }}>{marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'}</Text>
        </Press>
        <Press label="Lịch sử" onPress={onHistory} style={st.line2}>
          <Ico d={I.clock} size={19} />
          <Text style={{ flex: 1 }}>Lịch sử</Text>
        </Press>
        <Press label="Về Xem Tivi" onPress={onExit} style={st.line2}>
          <Ico d={I.back} size={19} />
          <Text style={{ flex: 1 }}>Về Xem Tivi</Text>
        </Press>
        {priv && <Text style={st.note}>Tab riêng tư: không ghi lịch sử, cookie mất khi đóng tab.</Text>}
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
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(([k, n]) => (
        <Press key={String(k)} label={n} onPress={() => set(k)} style={[st.chip, v === k && st.chipOn]}><Text style={{ fontSize: 13, fontWeight: '700' }}>{n}</Text></Press>
      ))}
    </View>
  );
}

// Cài đặt Trình duyệt.
export function Settings({ close, top, bottom, clearData }: { close: () => void; top: number; bottom: number; clearData: () => void }) {
  const b = useB();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const upd = async () => {
    setBusy(true);
    await refresh(true);
    setBusy(false);
  };
  const when = b.at ? new Date(b.at + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : 'chưa';
  return (
    <Screen title="Cài đặt trình duyệt" close={close} top={top}>
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 14 }}>
        <Text style={st.h}>Tìm kiếm</Text>
        <View style={st.group}>
          <Seg v={b.engine} items={ENGINES.map(([k, n]) => [k, n])} set={(engine) => setB({ engine })} />
        </View>
        <Text style={st.h}>Duyệt web</Text>
        <View style={st.group}>
          <View style={st.line}>
            <Text style={{ flex: 1, fontSize: 15 }}>Chặn cửa sổ bật lên</Text>
            <Switch value={b.popups} onValueChange={(v) => setB({ popups: v })} />
          </View>
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 15 }}>Link mở app khác (gọi điện, App Store, Zalo…)</Text>
            <Seg v={b.ext} items={[['ask', 'Hỏi trước'], ['open', 'Mở luôn']]} set={(ext) => setB({ ext })} />
          </View>
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 15 }}>Cỡ chữ trang</Text>
            <Seg v={b.zoom} items={[[85, '85%'], [100, '100%'], [115, '115%'], [130, '130%'], [150, '150%']]} set={(zoom) => setB({ zoom })} />
          </View>
          <Text style={st.note}>Video trong trang phát ngay trong trang; bấm toàn màn hình là trình phát iPhone, ra ngoài app thì chuyển cửa sổ nhỏ (khi trang cho phép). Không lưu mật khẩu, không tự điền.</Text>
        </View>
        <Text style={st.h}>Quyền riêng tư</Text>
        <View style={st.group}>
          <Press
            label="Xóa lịch sử và dữ liệu trang web"
            onPress={() => {
              forget(0);
              clearData();
              setDone('Đã xóa lịch sử, bộ nhớ đệm và cookie của Trình duyệt (đăng nhập VTVgo bên Tivi giữ nguyên).');
            }}
            style={st.btn}
          >
            <Text style={{ fontWeight: '700', color: '#ff8a8a' }}>Xóa lịch sử và dữ liệu trang web</Text>
          </Press>
          {!!done && <Text style={st.note}>{done}</Text>}
          <Text style={st.note}>Muốn không ghi lịch sử: mở tab Riêng tư ở màn tab.</Text>
        </View>
        <Text style={st.h}>Chặn quảng cáo</Text>
        <View style={st.group}>
          <View style={st.line}>
            <Shield on={b.block} />
            <Text style={{ flex: 1, fontSize: 15 }}>Chặn quảng cáo</Text>
            <Switch value={b.block} onValueChange={(v) => setB({ block: v })} />
          </View>
          <Text style={st.note}>{b.rules ? `${b.rules.toLocaleString('vi-VN')} luật · cập nhật ${when}` : 'Chưa có danh sách'}{b.err ? ` · ${b.err}` : ''}</Text>
          {(() => {
            // Bộ chặn có chạy thật trên iPhone không (phần iOS báo từng gói).
            const p = packs();
            const t = !p.all ? '' : p.bad.length ? `iPhone chưa nạp được ${p.bad.length}/${p.all} gói, mở lại Trình duyệt để dùng bản an toàn` : p.wait ? `Đang nạp ${p.ok}/${p.all} gói` : `Đang chặn: iPhone đã nạp ${p.ok}/${p.all} gói${b.safe ? ' (bản an toàn)' : ''}`;
            return t ? <Text style={[st.note, { color: p.bad.length ? '#ff9f0a' : p.wait ? GREY : '#30d158' }]}>{t}</Text> : null;
          })()}
          <Press label="Cập nhật danh sách ngay" onPress={() => void upd()} style={st.btn}><Text style={{ fontWeight: '700' }}>{busy ? 'Đang cập nhật…' : 'Cập nhật danh sách'}</Text></Press>
          {!!b.allow.length && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 15 }}>Trang đã tắt chặn</Text>
              {b.allow.map((h) => (
                <View key={h} style={st.line}>
                  <Text style={{ flex: 1 }}>{h}</Text>
                  <Press label={`Bật lại chặn cho ${h}`} onPress={() => setAllow(h, false)} style={{ padding: 6 }}><Text style={{ color: ACC, fontWeight: '700' }}>Bật lại</Text></Press>
                </View>
              ))}
            </View>
          )}
        </View>
        <Text style={st.h}>Danh sách chặn</Text>
        <View style={st.group}>
          {LISTS.map((l) => (
            <View key={l.id} style={st.line}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15 }}>{l.name}</Text>
                <Text style={st.note}>{l.note ?? 'Mặc định'} · {l.license}</Text>
              </View>
              <Switch value={!!b.lists[l.id]} onValueChange={(v) => setB({ lists: { ...b.lists, [l.id]: v } })} />
            </View>
          ))}
          <Text style={st.note}>Đổi danh sách xong bấm Cập nhật danh sách. Bật thêm nhiều danh sách chặn được nhiều hơn nhưng dễ làm hỏng vài trang.</Text>
        </View>
        <Text style={st.h}>DNS 1.1.1.1</Text>
        <View style={st.group}>
          <Text style={[st.note, { fontSize: 13 }]}>iPhone không cho app tự đổi DNS riêng cho trang web. Muốn dùng DNS 1.1.1.1 của Cloudflare (nhanh, riêng tư) thì bật cho cả máy bằng một trong hai cách dưới; app 1.1.1.1 cài từ App Store nên không tính vào số app tự cài.</Text>
          <Text style={[st.note, { fontSize: 13, color: '#ffd60a' }]}>Bật 1.1.1.1 mà nhiều trang báo "không kết nối được máy chủ": trong app 1.1.1.1 chọn chế độ "1.1.1.1" (chỉ DNS), đừng chọn "1.1.1.1 with WARP" vì WARP hay bị nhà mạng chặn ở Việt Nam. Không bật cùng lúc app 1.1.1.1 và hồ sơ DNS bên dưới (chỉ dùng một). Vẫn lỗi thì tắt 1.1.1.1, trang web vào bình thường.</Text>
          <Press label="Mở app 1.1.1.1 trên App Store" onPress={() => void Linking.openURL(WARP).catch(() => {})} style={st.btn}><Text style={{ fontWeight: '700' }}>Cách 1: app 1.1.1.1 (App Store)</Text></Press>
          <Text style={[st.note, { fontSize: 13 }]}>Cách 2, không cần app: cài hồ sơ DNS mã hóa của Cloudflare (Cài đặt › Đã tải hồ sơ › Cài đặt). Gỡ ở Cài đặt › Cài đặt chung › VPN & Quản lý thiết bị.</Text>
          {DNS.map(([n, f]) => (
            <Press key={f} label={`Cài hồ sơ ${n}`} onPress={() => void Linking.openURL(`${PROFILE}${f}.mobileconfig`).catch(() => {})} style={st.btn}><Text style={{ fontWeight: '700' }}>{n}</Text></Press>
          ))}
        </View>
        <Text style={st.h}>Giới thiệu</Text>
        <View style={st.group}>
          <Text style={[st.note, { fontSize: 13 }]}>Chặn bằng bộ chặn nội dung có sẵn của iPhone (cùng loại Safari dùng), không chèn mã vào trang nên mượt như Safari. Chỉ áp cho Trình duyệt, không áp cho phần xem Tivi. Trình duyệt có kho cookie riêng, không lẫn với phần Tivi. Danh sách tải thẳng từ kho gốc, tự cập nhật 3 ngày một lần.</Text>
          {LISTS.map((l) => (
            <Text key={l.id} style={st.note}>{l.name} · {l.home} · {l.license}</Text>
          ))}
          <Text style={st.note}>Hồ sơ DNS · github.com/paulmillr/encrypted-dns · MIT</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

export const st = StyleSheet.create({
  group: { borderRadius: 16, padding: 12, gap: 10, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  line2: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 6 },
  h: { fontSize: 13, fontWeight: '700', color: GREY, marginLeft: 6 },
  note: { fontSize: 12, color: GREY, lineHeight: 17 },
  btn: { height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  find: { height: 40, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  chipOn: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.4)' },
});
