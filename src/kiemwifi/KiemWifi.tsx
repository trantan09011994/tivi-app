import qrcode from 'qrcode-generator';
import { ComponentRef, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, EdgeBack, TiviBack } from '../apps/kit';
import { G, useGlass } from '../glass';
import { Press, Text } from '../ui';
import { coPhanDo, docNha, doiTen, doToc, kiem, Lan, luuNha, ngheSong, Nha, soMang, SoMuc, Toc, xoaMang } from './do';
import { lamDuoc, LoaiKl, Muc, qrWifi, sucSong } from './ketluan';

// Kiểm Wi-Fi (người dùng duyệt mẫu 2 ngày 31/12/2026): mở ra là tự kiểm mạng đang vào, kết luận nằm trên cùng.
// 3 thẻ: Kiểm / Thông tin / Đã vào. Đo tốc độ lớn chỉ chạy khi bấm.
const VANG = '#e9b44c';
const MAU = { xanh: C.accent, vang: VANG, do: C.red, xam: C.grey };
const NEN: Record<LoaiKl, [string, string]> = { dung: ['#10241b', '#8fdcb8'], canthan: ['#2a210f', '#f3cd83'], dangnhap: ['#2a210f', '#f3cd83'], nguyhiem: ['#2d1412', '#ff9a90'], khongmang: ['#17181a', C.text], khongwifi: ['#17181a', C.text] };
const NGAN: Record<LoaiKl, [string, string]> = { dung: ['Dùng được', C.accent], canthan: ['Cẩn thận', VANG], dangnhap: ['Cần đăng nhập', VANG], nguyhiem: ['Nguy hiểm', C.red], khongmang: ['Không Internet', C.grey], khongwifi: ['', C.grey] };
const DAU = { xanh: 'M5 12.5l4.5 4.5L19 7.5', vang: 'M12 6v7M12 17.4v.2', do: 'M7 7l10 10M17 7L7 17', xam: 'M12 11v6M12 7v.2' };
const THE = ['Kiểm', 'Thông tin', 'Đã vào'];
const VIEC_NGUY = ['Tắt Wi-Fi, dùng 4G/5G.', 'Đừng đăng nhập hay chuyển tiền trên mạng này.', 'Đã lỡ nhập mật khẩu thì đổi lại bằng 4G/5G.', 'Vào Cài đặt > Wi-Fi, bấm chữ i cạnh tên mạng, chọn Quên mạng này.'];
const VIEC_CUA = ['Chỉ nhập số phòng hoặc mã họ đưa.', 'Đừng dùng mật khẩu Facebook, ngân hàng hay Apple.', 'Nếu trang không hiện, vào Cài đặt > Wi-Fi rồi bấm tên mạng.', 'Quay lại đây, app tự kiểm tiếp.'];
const PHIM_TAT = [
  'Mở app Phím tắt, bấm + để tạo phím tắt mới, đặt tên đúng là: Kiểm Wi-Fi',
  'Thêm tác vụ lấy chi tiết mạng (tiếng Anh: Get Network Details), chọn Wi-Fi, mục Tên mạng.',
  'Thêm tác vụ đó thêm 3 lần nữa, lần lượt chọn: BSSID, RSSI, Số kênh.',
  'Thêm tác vụ Văn bản, đặt 4 kết quả trên vào 4 dòng, đúng thứ tự: tên, BSSID, RSSI, kênh.',
  'Thêm tác vụ Mã hóa URL cho văn bản đó.',
  'Thêm tác vụ Mở URL: xemtivi://wifi?t= rồi chèn kết quả mã hóa vào ngay sau dấu =',
  'Muốn tự kiểm: thẻ Tự động hóa > + > Wi-Fi, chọn mạng, chọn Chạy ngay, rồi chọn phím tắt Kiểm Wi-Fi.',
];

const hai = (n: number) => String(n).padStart(2, '0');
function luc(at: number) {
  const d = new Date(at);
  const n = new Date();
  return `${d.toDateString() === n.toDateString() ? 'Hôm nay' : `${d.getDate()}/${d.getMonth() + 1}`} ${hai(d.getHours())}:${hai(d.getMinutes())}`;
}
const so = (n: number) => String(n).replace('.', ',');

export function KiemWifi({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [the, setThe] = useState(0);
  const [lan, setLan] = useState<Lan | null>(null);
  const [chay, setChay] = useState(false);
  const [loi, setLoi] = useState(false);
  const dang = useRef(false);
  const con = useRef(true);
  const lanR = useRef(lan);
  lanR.current = lan;
  const cuon = useRef<ComponentRef<typeof ScrollView>>(null);
  const lam = async () => {
    if (dang.current) return;
    dang.current = true;
    setChay(true);
    setLoi(false);
    try {
      const l = await kiem();
      if (con.current) setLan(l);
    } catch {
      if (con.current) setLoi(true);
    } finally {
      dang.current = false;
      if (con.current) setChay(false);
    }
  };
  useEffect(() => {
    con.current = true;
    if (coPhanDo) void lam();
    const bo = ngheSong(() => void lam()); // Phím tắt vừa gửi tên mạng, sóng sang
    // Vừa đăng nhập xong ở trang của họ, hay vừa bật Wi-Fi trong Cài đặt: quay lại là tự kiểm tiếp.
    const a = AppState.addEventListener('change', (s) => {
      const k = lanR.current?.kl.loai;
      if (s === 'active' && (k === 'dangnhap' || k === 'khongwifi' || k === 'khongmang')) void lam();
    });
    return () => {
      con.current = false;
      bo();
      a.remove();
    };
  }, []);
  const doi = (i: number) => (setThe(i), cuon.current?.scrollTo({ y: 0, animated: false }));
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={st.top}>
        <TiviBack onBack={onBack} />
        <Text style={st.title}>Kiểm Wi-Fi</Text>
        <View style={{ width: 50 }} />
      </View>
      <View style={st.seg}>
        {THE.map((t, i) => (
          <Press key={t} label={`Thẻ ${t}`} onPress={() => doi(i)} style={[st.segB, the === i && st.segOn]}>
            <Text style={[st.segT, the === i && { color: '#fff' }]}>{t}</Text>
          </Press>
        ))}
      </View>
      <ScrollView ref={cuon} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 24, gap: 12 }}>
        {!coPhanDo ? <Text style={st.nho}>Bản app này chưa có phần đo mạng.</Text> : the === 0 ? <TheKiem lan={lan} chay={chay} loi={loi} lam={lam} /> : the === 1 ? <TheTin lan={lan} chay={chay} /> : <TheSo moi={lan?.at ?? 0} />}
      </ScrollView>
      <EdgeBack onBack={onBack} />
    </View>
  );
}

const The = ({ children, style }: { children: ReactNode; style?: object }) => {
  const glass = useGlass();
  return <View style={[st.card, glass && G.card, style]}>{children}</View>;
};
const Muon = ({ children }: { children: string }) => <Text style={st.h4}>{children}</Text>;
const Nut = ({ chu, bam, quay, nhe }: { chu: string; bam: () => void; quay?: boolean; nhe?: boolean }) => (
  <Press label={chu} onPress={() => !quay && bam()} style={[st.nut, nhe && { backgroundColor: '#1d2622' }]}>
    {quay && <ActivityIndicator color={nhe ? C.accent : '#06150e'} />}
    <Text style={[st.nutT, nhe && { color: C.accent }]}>{chu}</Text>
  </Press>
);
const Dong = ({ a, b, mau, cuoi, dam }: { a: string; b: string; mau?: string; cuoi?: boolean; dam?: boolean }) => (
  <View style={[st.dong, cuoi && { borderBottomWidth: 0 }]}>
    <Text style={dam ? { fontSize: 16, fontWeight: '600' } : { fontSize: 14.5, color: C.grey }}>{a}</Text>
    <Text style={{ flex: 1, textAlign: 'right', fontSize: 16, fontWeight: '700', color: mau ?? C.text, fontVariant: ['tabular-nums'] }} numberOfLines={1}>{b}</Text>
  </View>
);
const Buoc = ({ ds }: { ds: string[] }) => (
  <View style={{ gap: 7, marginTop: 8 }}>
    {ds.map((t, i) => (
      <View key={t} style={{ flexDirection: 'row', gap: 8 }}>
        <Text style={{ width: 18, fontSize: 15, color: C.grey, fontVariant: ['tabular-nums'] }}>{`${i + 1}.`}</Text>
        <Text style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{t}</Text>
      </View>
    ))}
  </View>
);
const DongMuc = ({ m, cuoi }: { m: Muc; cuoi: boolean }) => (
  <View style={[st.muc, cuoi && { borderBottomWidth: 0 }]}>
    <Svg width={28} height={28} viewBox="-2 -2 28 28">
      <Circle cx={12} cy={12} r={13} fill={MAU[m.mau]} opacity={0.18} />
      <Path d={DAU[m.mau]} stroke={MAU[m.mau]} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 16, fontWeight: '700' }}>{m.ten}</Text>
      <Text style={st.nho}>{m.phu}</Text>
    </View>
  </View>
);

function TheKiem({ lan, chay, loi, lam }: { lan: Lan | null; chay: boolean; loi: boolean; lam: () => void }) {
  if (!lan)
    return (
      <View style={[st.hero, { backgroundColor: '#17181a' }]}>
        <Text style={[st.heroT, { color: C.text }]}>{loi ? 'Chưa kiểm được' : 'Đang kiểm…'}</Text>
        <Text style={st.heroP}>{loi ? 'Có lỗi khi đo. Bấm Kiểm lại.' : 'Mất khoảng 10 đến 20 giây, tốn chừng 5 MB.'}</Text>
        {loi ? <View style={{ marginTop: 12 }}><Nut chu="Kiểm lại" bam={lam} quay={chay} /></View> : <ActivityIndicator color={C.accent} style={{ alignSelf: 'flex-start', marginTop: 12 }} />}
      </View>
    );
  const { kl } = lan;
  const [nen, chu] = NEN[kl.loai];
  const viec = kl.muc.length ? lamDuoc(kl, lan.ping, lan.nhanh) : [];
  return (
    <>
      <View style={[st.hero, { backgroundColor: nen }]}>
        {lan.mang.wifi && <Text style={{ fontSize: 14.5, color: '#b9bec2' }} numberOfLines={1}>{lan.song?.ten ?? 'Wi-Fi đang vào'}</Text>}
        <Text style={[st.heroT, { color: chu }]}>{kl.tieuDe}</Text>
        <Text style={st.heroP}>{kl.phu}</Text>
      </View>
      {kl.loai === 'dangnhap' && (
        <>
          <Nut chu="Mở trang đăng nhập" bam={() => void Linking.openURL('http://captive.apple.com').catch(() => {})} />
          <The><Text style={st.ct}>Lưu ý ở trang đó</Text><Buoc ds={VIEC_CUA} /></The>
        </>
      )}
      {kl.loai === 'nguyhiem' && <The><Text style={st.ct}>Bạn nên làm</Text><Buoc ds={VIEC_NGUY} /></The>}
      {viec.length > 0 && kl.loai !== 'nguyhiem' && (
        <>
          <Muon>Trên mạng này bạn có thể</Muon>
          <The style={st.ds}>{viec.map((v, i) => <Dong key={v.ten} a={v.ten} b={v.kq} mau={MAU[v.mau]} dam cuoi={i === viec.length - 1} />)}</The>
        </>
      )}
      {kl.muc.length > 0 && (
        <>
          <Muon>Đã kiểm</Muon>
          <The style={st.ds}>{kl.muc.map((m, i) => <DongMuc key={m.ten} m={m} cuoi={i === kl.muc.length - 1} />)}</The>
        </>
      )}
      <Nut chu={chay ? 'Đang kiểm…' : 'Kiểm lại'} bam={lam} quay={chay} nhe={kl.loai === 'dangnhap'} />
      {kl.muc.length > 0 && <Text style={[st.nho, { textAlign: 'center' }]}>App không thấy được người chỉ âm thầm nghe lén, nên không hứa an toàn 100%.</Text>}
    </>
  );
}

// Nhớ số đã đo khi qua lại các thẻ (mỗi lần đo tốn dung lượng), miễn còn ở cùng bộ phát.
let nhoToc: { gw?: string; w: Toc | null; g: Toc | null } = { w: null, g: null };
function TheTin({ lan, chay }: { lan: Lan | null; chay: boolean }) {
  const cu = nhoToc.gw === lan?.mang.gw ? nhoToc : { w: null, g: null };
  const [w, setW] = useState<Toc | null>(cu.w);
  const [g, setG] = useState<Toc | null>(cu.g);
  const [dang, setDang] = useState('');
  const con = useRef(true);
  useEffect(() => () => void (con.current = false), []);
  if (!lan) return <Text style={st.nho}>{chay ? 'Đang kiểm mạng, chờ chút…' : 'Chưa có số liệu.'}</Text>;
  const doDi = async () => {
    setDang('Đang đo Wi-Fi…');
    const a = await doToc('wifi');
    nhoToc = { gw: lan.mang.gw, w: a, g: null };
    if (!con.current) return;
    setW(a);
    if (lan.mang['4g']) {
      setDang('Đang đo 4G/5G…');
      const b = await doToc('4g');
      nhoToc.g = b;
      if (!con.current) return;
      setG(b);
    }
    setDang('');
  };
  const hoi = () =>
    Alert.alert('Đo tốc độ', lan.mang['4g'] ? 'Tốn tối đa 65 MB Wi-Fi và 20 MB dung lượng 4G/5G.' : 'Tốn tối đa 65 MB Wi-Fi.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Đo', onPress: () => void doDi() }]);
  const ti = w?.xuong && g?.xuong ? g.xuong / w.xuong : 0;
  const nhan = !ti ? '' : ti > 1.2 ? `4G/5G đang nhanh hơn ${so(Math.round(ti * 10) / 10)} lần.` : ti < 0.83 ? `Wi-Fi đang nhanh hơn ${so(Math.round((1 / ti) * 10) / 10)} lần.` : 'Hai bên nhanh ngang nhau.';
  const o = (t: Toc | null) => (!t ? 'Chưa đo' : t.xuong === null ? 'Không đo được' : `${so(t.xuong)} Mbps`);
  const s = lan.song;
  const song: [string, string, string?][] = !s
    ? []
    : ([
        ['Tên mạng', s.ten],
        s.bssid && ['Mã bộ phát', s.bssid],
        (s.chuan || s.kenh) && [s.chuan ? 'Chuẩn, kênh' : 'Kênh', [s.chuan, s.kenh && `${s.chuan ? 'kênh ' : ''}${s.kenh}`].filter(Boolean).join(', ')],
        s.rssi !== undefined && ['Độ mạnh sóng', `${s.rssi} dBm, ${sucSong(s.rssi)}`, s.rssi >= -60 ? C.accent : s.rssi >= -72 ? VANG : C.red],
        s.nhieu !== undefined && ['Nhiễu', `${s.nhieu} dBm`],
        s.rx !== undefined && ['Tốc độ nối', `${so(s.rx)} Mbps`],
      ].filter(Boolean) as [string, string, string?][]);
  const tre = (p: Lan['ping']) => (p ? `${p.ms} ms, rớt ${p.rot}%` : 'Không trả lời');
  const ra: [string, string][] = [
    ['Nhà mạng', lan.ra?.nha ?? 'Chưa rõ'],
    ['Địa chỉ Internet', lan.ra?.ip ? `${lan.ra.ip}${lan.ra.nuoc ? `, ${lan.ra.nuoc}` : ''}` : 'Chưa rõ'],
    ['Độ trễ ra Internet', tre(lan.ping)],
    ['Độ trễ tới bộ phát', tre(lan.pingGw)],
    ['Địa chỉ iPhone', lan.mang.ip ?? 'Chưa rõ'],
    ['Bộ phát', lan.mang.gw ?? 'Chưa rõ'],
    ['Máy khác tự khai tên', lan.may === null ? 'Chưa rõ' : lan.may.length ? `${lan.may.length} máy` : 'Không thấy'],
    ['DNS mã hóa', lan.dnsMa === null ? 'Chưa rõ' : lan.dnsMa ? 'Mạng cho dùng' : 'Không dùng được'],
  ];
  return (
    <>
      <Muon>Wi-Fi so với 4G/5G</Muon>
      <The>
        <View style={{ flexDirection: 'row' }}>
          {([['Wi-Fi này', w, ti > 0 && ti < 0.83], ['4G/5G của bạn', g, ti > 1.2]] as [string, Toc | null, boolean][]).map(([t, x, hon]) => (
            <View key={t} style={{ flex: 1 }}>
              <Text style={st.nho}>{t}</Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: hon ? C.accent : C.text, fontVariant: ['tabular-nums'] }}>{t !== 'Wi-Fi này' && !lan.mang['4g'] ? 'Đang tắt' : o(x)}</Text>
              {x?.len ? <Text style={st.nho}>{`Tải lên ${so(x.len)} Mbps`}</Text> : null}
            </View>
          ))}
        </View>
        {!!nhan && <Text style={[st.nho, { marginTop: 8 }]}>{nhan}</Text>}
        <View style={{ marginTop: 12 }}><Nut chu={dang || 'Đo tốc độ'} bam={hoi} quay={!!dang} /></View>
      </The>
      {lan.tivi.length > 0 && (
        <>
          <Muon>Nguồn tivi trên mạng này</Muon>
          <The style={st.ds}>
            {lan.tivi.map((t, i) => <Dong key={t.ten} a={t.ten} dam b={t.vao === 'duoc' ? 'Vào được' : t.vao === 'chan' ? 'Bị từ chối' : 'Không vào được'} mau={t.vao === 'duoc' ? C.accent : C.red} cuoi={i === lan.tivi.length - 1} />)}
          </The>
        </>
      )}
      <Muon>Sóng Wi-Fi</Muon>
      {song.length ? (
        <The style={st.ds}>{song.map(([a, b, m], i) => <Dong key={a} a={a} b={b} mau={m} cuoi={i === song.length - 1} />)}</The>
      ) : (
        <Text style={st.nho}>Apple không cho app đọc thẳng tên mạng và độ mạnh sóng. Cài Phím tắt một lần ở thẻ Đã vào rồi bấm nút dưới.</Text>
      )}
      <Nut nhe chu={song.length ? 'Lấy lại số sóng' : 'Lấy từ Phím tắt'} bam={() => void Linking.openURL(`shortcuts://run-shortcut?name=${encodeURIComponent('Kiểm Wi-Fi')}`).catch(() => {})} />
      <Muon>Đường ra Internet</Muon>
      <The style={st.ds}>{ra.map(([a, b], i) => <Dong key={a} a={a} b={b} cuoi={i === ra.length - 1} />)}</The>
      {!!lan.may?.length && <Text style={st.nho}>{`Thấy: ${lan.may.slice(0, 8).join(', ')}${lan.may.length > 8 ? '…' : ''}. Chỉ đếm máy tự khai tên, số máy thật có thể nhiều hơn.`}</Text>}
    </>
  );
}

function TheSo({ moi }: { moi: number }) {
  const [ds, setDs] = useState<SoMuc[] | null>(null);
  const [nha, setNha] = useState<Nha | null>(null);
  const [hienQr, setHienQr] = useState(false);
  const [cach, setCach] = useState(false);
  const doc = () => void soMang().then(setDs);
  useEffect(doc, [moi]);
  useEffect(() => void docNha().then(setNha), []);
  const mo = (m: SoMuc) =>
    Alert.alert(m.ten, [luc(m.at), m.nha, m.lyDo].filter(Boolean).join('\n'), [
      { text: 'Đổi tên', onPress: () => Alert.prompt('Tên mạng', undefined, (t) => t?.trim() && void doiTen(m.khoa, t.trim()).then(doc), 'plain-text', m.ten) },
      { text: 'Xóa khỏi sổ', style: 'destructive', onPress: () => void xoaMang(m.khoa).then(doc) },
      { text: 'Đóng', style: 'cancel' },
    ]);
  const nhap = () =>
    Alert.prompt('Tên Wi-Fi nhà', 'Gõ đúng chữ hoa, chữ thường', (t) => {
      if (!t?.trim()) return;
      Alert.prompt('Mật khẩu Wi-Fi nhà', 'Chỉ lưu trong máy này', (mk) => {
        const n = { ten: t.trim(), mk: mk ?? '' };
        setNha(n);
        setHienQr(true);
        void luuNha(n);
      }, 'secure-text');
    }, 'plain-text', nha?.ten);
  const xoaNha = () => Alert.alert('Xóa Wi-Fi nhà?', 'Mã QR và mật khẩu sẽ bị xóa khỏi máy này.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: () => (setNha(null), setHienQr(false), void luuNha(null)) }]);
  return (
    <>
      {ds && !ds.length && <Text style={st.nho}>Chưa có mạng nào. Mỗi lần kiểm xong, mạng đó tự vào đây.</Text>}
      {!!ds?.length && (
        <The style={st.ds}>
          {ds.map((m, i) => (
            <Press key={m.khoa} label={`Mạng ${m.ten}`} onPress={() => mo(m)} style={[st.so, i === ds.length - 1 && { borderBottomWidth: 0 }]}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: NGAN[m.loai][1] }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{m.ten}</Text>
                <Text style={st.nho} numberOfLines={1}>{[luc(m.at), m.lyDo ?? m.nha].filter(Boolean).join(', ')}</Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: NGAN[m.loai][1] }}>{NGAN[m.loai][0]}</Text>
            </Press>
          ))}
        </The>
      )}
      <The>
        <Text style={st.ct}>Mã QR cho khách vào Wi-Fi nhà</Text>
        {nha && hienQr && <View style={{ alignItems: 'center', marginVertical: 14 }}><Qr text={qrWifi(nha.ten, nha.mk)} size={230} /></View>}
        <Text style={[st.nho, { marginTop: 4, marginBottom: 12 }]}>{nha ? `${nha.ten}. Khách mở Camera quét là vào, không cần đọc mật khẩu.` : 'Nhập tên và mật khẩu một lần. Mật khẩu chỉ lưu trong máy này.'}</Text>
        {nha ? <Nut chu={hienQr ? 'Ẩn mã' : 'Hiện mã QR'} bam={() => setHienQr(!hienQr)} /> : <Nut chu="Nhập Wi-Fi nhà" bam={nhap} />}
        {nha && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 6 }}>
            <Press label="Sửa Wi-Fi nhà" onPress={nhap} style={st.chu}><Text style={{ color: C.accent, fontSize: 15, fontWeight: '600' }}>Sửa</Text></Press>
            <Press label="Xóa Wi-Fi nhà" onPress={xoaNha} style={st.chu}><Text style={{ color: C.red, fontSize: 15, fontWeight: '600' }}>Xóa</Text></Press>
          </View>
        )}
      </The>
      <The>
        <Text style={st.ct}>Lấy tên mạng và tự kiểm</Text>
        <Text style={[st.nho, { marginTop: 4, marginBottom: 12 }]}>Cài một lần trong app Phím tắt. Sau đó app biết tên mạng, độ mạnh sóng, và có thể tự mở để kiểm khi bạn vào Wi-Fi.</Text>
        {cach && <View style={{ marginBottom: 14 }}><Buoc ds={PHIM_TAT} /></View>}
        <Nut nhe chu={cach ? 'Ẩn cách cài' : 'Xem cách cài'} bam={() => setCach(!cach)} />
      </The>
    </>
  );
}

function Qr({ text, size }: { text: string; size: number }) {
  const [n, d] = useMemo(() => {
    qrcode.stringToBytes = (s: string) => Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0)); // tên mạng có dấu
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const k = q.getModuleCount();
    let p = '';
    for (let r = 0; r < k; r++) for (let c = 0; c < k; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
    return [k, p] as const;
  }, [text]);
  return (
    <Svg width={size} height={size} viewBox={`-4 -4 ${n + 8} ${n + 8}`}>
      <Path d={`M-4 -4h${n + 8}v${n + 8}h-${n + 8}z`} fill="#fff" />
      <Path d={d} fill="#000" />
    </Svg>
  );
}

const st = StyleSheet.create({
  top: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  seg: { flexDirection: 'row', marginHorizontal: 16, padding: 3, borderRadius: 12, backgroundColor: '#121314' },
  segB: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segOn: { backgroundColor: '#26282b' },
  segT: { fontSize: 15, fontWeight: '600', color: C.grey },
  hero: { borderRadius: 22, paddingHorizontal: 20, paddingVertical: 17 },
  heroT: { fontSize: 30, lineHeight: 38, fontWeight: '800' },
  heroP: { fontSize: 15.5, lineHeight: 22, color: '#d3d7da' },
  h4: { fontSize: 15, fontWeight: '700', color: '#9aa0a5', marginLeft: 4, marginBottom: -4 },
  card: { borderRadius: 20, backgroundColor: C.card, padding: 16 },
  ds: { paddingVertical: 0 },
  ct: { fontSize: 17, fontWeight: '700' },
  nho: { fontSize: 14, lineHeight: 19, color: '#9aa0a5' },
  dong: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a2d31' },
  muc: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a2d31' },
  so: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a2d31' },
  nut: { minHeight: 50, borderRadius: 16, backgroundColor: C.accent, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  nutT: { fontSize: 17, fontWeight: '700', color: '#06150e' },
  chu: { minHeight: 44, minWidth: 80, alignItems: 'center', justifyContent: 'center' },
});
