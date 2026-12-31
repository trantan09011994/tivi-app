import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, AppState, FlatList, Image, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, EdgeBack, TiviBack } from '../apps/kit';
import { Press, Text } from '../ui';
import { CaiDatPhim } from './CaiDatPhim';
import { KieuPhuDe } from './KieuPhuDe';
import { DaXem, daXem, doDai, docLuu, doiKhoa, doNet, dungLuong, soTen, useCaiDat, useDaDoc, useDaXem } from './luu';
import { Kho, May, Phim } from './may';
import { NhanPhim } from './NhanPhim';
import { CAM, DEN, Hinh, Vien } from './parts';
import { Xem } from './Xem';

// Mục Xem phim (người dùng duyệt mẫu 31/12/2026): thư viện, nhận phim từ PC, trình phát kiểu VLC.
const THE = ['Tất cả', 'Đang xem', 'Thư mục'] as const;
const dangDo = (x?: DaXem) => !!x && x.t > 5 && (!x.dai || x.t < x.dai * 0.96);

export function XemPhim({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const cd = useCaiDat();
  const da = useDaDoc();
  const xem = useDaXem();
  const [kho, setKho] = useState<Kho | null>(null);
  const [the, setThe] = useState<(typeof THE)[number]>('Tất cả');
  const [dir, setDir] = useState<string | null>(null);
  const [tim, setTim] = useState<string | null>(null);
  const [man, setMan] = useState<'' | 'nhan' | 'caidat' | 'kieu'>('');
  const [phim, setPhim] = useState<{ p: Phim; tuDau?: boolean } | null>(null);
  const [mo, setMo] = useState(false);
  const [ban, setBan] = useState('');

  const doc = useCallback(() => void May?.kho().then((s) => setKho(JSON.parse(s))).catch((e) => Alert.alert('Không đọc được thư viện', String(e?.message ?? e))), []);
  useEffect(() => {
    void docLuu();
    doc();
    const k = May?.addListener('kho', doc);
    const a = AppState.addEventListener('change', (s) => s === 'active' && doc());
    return () => (k?.remove(), a.remove());
  }, []);
  const moKhoa = useCallback(() => void May?.moKhoa().then(setMo).catch(() => {}), []);
  const canKhoa = da && cd.khoa && !mo;
  useEffect(() => {
    if (canKhoa) moKhoa();
  }, [canKhoa]);

  const ds = useMemo(() => {
    let p = kho?.phim ?? [];
    if (tim) {
      const t = tim.toLowerCase();
      return p.filter((x) => x.ten.toLowerCase().includes(t)).sort((a, b) => soTen(a.ten, b.ten));
    }
    if (the === 'Đang xem') return p.filter((x) => dangDo(xem[x.id])).sort((a, b) => (xem[b.id]?.luc ?? 0) - (xem[a.id]?.luc ?? 0));
    if (the === 'Thư mục') p = dir === null ? [] : p.filter((x) => x.dir === dir);
    // Phim mới nhận đứng đầu; các tập cùng lượt nhận xếp theo số tập.
    return [...p].sort((a, b) => (the === 'Thư mục' ? 0 : Math.floor(b.ngay / 3600) - Math.floor(a.ngay / 3600)) || soTen(a.ten, b.ten));
  }, [kho, tim, the, dir, xem]);
  const dirs = useMemo(() => {
    const m = new Map<string, number>();
    kho?.phim.forEach((p) => m.set(p.dir, (m.get(p.dir) ?? 0) + 1));
    return [...m].sort((a, b) => soTen(a[0], b[0]));
  }, [kho]);

  const nhap = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
      if (r.canceled) return;
      const ok: string[] = [];
      const loi: string[] = [];
      for (const f of r.assets) {
        setBan(`Đang chép ${f.name}`);
        try {
          ok.push(await May!.nhap(f.uri, f.name, null));
        } catch (e) {
          loi.push(`${f.name}: ${String((e as Error).message ?? e)}`);
        }
      }
      await May?.nhapXong(ok);
      doc();
      if (loi.length) Alert.alert('Có file không nhận được', loi.join('\n'));
    } catch (e) {
      Alert.alert('Không mở được file', String((e as Error).message ?? e));
    } finally {
      setBan('');
    }
  };

  const menu = (p: Phim) => {
    const roi = kho?.roi ?? [];
    const v: [string, () => void][] = [
      ['Phát từ đầu', () => setPhim({ p, tuDau: true })],
      ['Đổi tên', () => Alert.prompt('Đổi tên phim', undefined, (t) => t?.trim() && May?.doiTen(p.id, t.trim()).then((m) => (doiKhoa(p.id, m), doc())).catch((e) => Alert.alert('Không đổi được tên', String(e.message ?? e))), 'plain-text', p.ten)],
    ];
    if (roi.length) v.push(['Ghép phụ đề, tiếng rời', () => chonKem(p)]);
    if (p.kem.length) v.push(['Gỡ phụ đề, tiếng rời', () => goKem(p)]);
    v.push(['Xóa phim', () =>
      Alert.alert(`Xóa "${p.ten}"?`, p.kem.length ? `Xóa luôn ${p.kem.length} file phụ đề, tiếng rời đi kèm. Không lấy lại được.` : 'Không lấy lại được.', [
        { text: 'Giữ lại', style: 'cancel' },
        { text: 'Xóa', style: 'destructive', onPress: () => void May?.xoa(p.id, true).then(() => (doiKhoa(p.id, null), doc())).catch((e) => (Alert.alert('Không xóa được', String(e.message ?? e)), doc())) },
      ])]);
    ActionSheetIOS.showActionSheetWithOptions({ title: p.ten, options: [...v.map((x) => x[0]), 'Thôi'], cancelButtonIndex: v.length, destructiveButtonIndex: v.length - 1, userInterfaceStyle: 'dark' }, (i) => v[i]?.[1]());
  };
  const chonKem = (p: Phim) => {
    const r = kho?.roi ?? [];
    ActionSheetIOS.showActionSheetWithOptions({ title: `Ghép vào "${p.ten}"`, options: [...r.map((x) => x.ten), 'Thôi'], cancelButtonIndex: r.length, userInterfaceStyle: 'dark' }, (i) => r[i] && void May?.ganKem(r[i].id, p.id).then(doc));
  };
  const goKem = (p: Phim) =>
    ActionSheetIOS.showActionSheetWithOptions({ title: 'Gỡ khỏi phim (file vẫn còn)', options: [...p.kem.map((x) => x.ten), 'Thôi'], cancelButtonIndex: p.kem.length, userInterfaceStyle: 'dark' }, (i) => p.kem[i] && void May?.ganKem(p.kem[i].id, null).then(doc));

  if (!May) return <Trong chu="Bản app này chưa có bộ phát phim." onBack={onBack} />;
  if (!da || !kho) return <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}><ActivityIndicator color={CAM} /></View>;
  if (canKhoa)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
        <View style={{ paddingHorizontal: 12 }}><TiviBack onBack={onBack} /></View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}><Hinh n="lock" s={44} c={C.grey} /><Vien on onPress={moKhoa}>Mở khóa thư viện</Vien></View>
      </View>
    );

  const nhanh = the === 'Thư mục' && !tim && dir === null;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={st.dau}>
        <TiviBack onBack={onBack} />
        <View style={{ flexDirection: 'row' }}>
          <Press label="Tìm phim" onPress={() => setTim(tim === null ? '' : null)} style={st.icon}><Hinh n={tim === null ? 'search' : 'close'} s={23} /></Press>
          <Press label="Cài đặt xem phim" onPress={() => setMan('caidat')} style={st.icon}><Hinh n="gear" s={23} /></Press>
        </View>
      </View>
      <Text style={{ fontSize: 32, fontWeight: '800', paddingHorizontal: 16, marginBottom: 12 }}>Xem phim</Text>
      {tim !== null ? (
        <TextInput autoFocus value={tim} onChangeText={setTim} placeholder="Tên phim" placeholderTextColor={C.dim} style={st.tim} maxFontSizeMultiplier={1} returnKeyType="search" keyboardAppearance="dark" />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 }}>{THE.map((t) => <Vien key={t} on={t === the} onPress={() => (setThe(t), setDir(null))}>{t}</Vien>)}</View>
      )}
      {the === 'Thư mục' && !tim && dir !== null && (
        <Press label="Các thư mục" onPress={() => setDir(null)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 }}><Hinh n="prev" s={16} c={CAM} w={2.6} /><Text style={{ color: CAM, fontSize: 15, fontWeight: '600' }}>{dir || 'Ngoài thư mục'}</Text></Press>
      )}
      {nhanh ? (
        <FlatList data={dirs} keyExtractor={(x) => x[0]} renderItem={({ item: [d, n] }) => (
          <Press label={d || 'Ngoài thư mục'} onPress={() => setDir(d)} style={{ minHeight: 60, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}><Hinh n="folder" c={CAM} /><Text style={{ flex: 1, fontSize: 16, fontWeight: '600' }}>{d || 'Ngoài thư mục'}</Text><Text style={{ color: C.grey }}>{n} phim</Text></Press>
        )} />
      ) : (
        <FlatList
          data={ds} keyExtractor={(p) => p.id} initialNumToRender={8} windowSize={7} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12, flexGrow: 1 }}
          renderItem={({ item }) => <Dong p={item} x={xem[item.id]} onPress={() => setPhim({ p: item })} onMenu={() => menu(item)} />}
          ListEmptyComponent={
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
              <Hinh n="film" s={44} c={C.dim} w={1.6} />
              <Text style={{ fontSize: 17, fontWeight: '600', textAlign: 'center' }}>{tim ? 'Không có phim tên này' : the === 'Đang xem' ? 'Chưa có phim xem dở' : 'Chưa có phim'}</Text>
              {!tim && the === 'Tất cả' && <Text style={{ fontSize: 14, color: C.grey, textAlign: 'center', lineHeight: 20 }}>Bấm Nhận phim từ PC để kéo thả từ máy tính, hoặc nút thư mục để lấy phim trong app Tệp.</Text>}
            </View>
          }
        />
      )}
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) }}>
        <Text style={{ textAlign: 'center', fontSize: 13, color: C.grey, marginBottom: 10 }} numberOfLines={1}>
          {ban || `Đang dùng ${dungLuong(kho.tong + kho.nhanDo)} · máy còn trống ${dungLuong(kho.trong)}`}
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Press label="Nhận phim từ PC" onPress={() => setMan('nhan')} style={st.chinh}><Hinh n="pc" s={22} c={DEN} /><Text style={{ color: DEN, fontSize: 17, fontWeight: '700' }}>Nhận phim từ PC</Text></Press>
          <Press label="Lấy phim từ app Tệp" onPress={() => void nhap()} style={st.phu}>{ban ? <ActivityIndicator color="#fff" /> : <Hinh n="folder" s={22} />}</Press>
        </View>
      </View>
      <EdgeBack onBack={onBack} />
      {man === 'nhan' && <NhanPhim onBack={() => (setMan(''), doc())} />}
      {(man === 'caidat' || man === 'kieu') && <CaiDatPhim onBack={() => setMan('')} onKieu={() => setMan('kieu')} />}
      {man === 'kieu' && <KieuPhuDe anh={kho.phim.find((p) => p.anh)?.anh} onXong={() => setMan('caidat')} />}
      {phim && (
        <Xem
          key={phim.p.id} phim={kho.phim.find((p) => p.id === phim.p.id) ?? phim.p} tuDau={phim.tuDau} docLai={doc}
          ke={keTiep(kho.phim, phim.p)} onKe={(p) => setPhim({ p, tuDau: !dangDo(daXem(p.id)) })}
          onDong={() => (setPhim(null), doc())}
        />
      )}
    </View>
  );
}

/** Tập kế: cùng thư mục, tên giống nhau chỉ khác số và lớn hơn. */
export function keTiep(ds: Phim[], p: Phim) {
  const mau = (t: string) => t.toLowerCase().replace(/\d+/g, '#').slice(0, 24);
  const cung = ds.filter((x) => x.dir === p.dir && /\d/.test(x.ten) && mau(x.ten) === mau(p.ten)).sort((a, b) => soTen(a.ten, b.ten));
  const i = cung.findIndex((x) => x.id === p.id);
  return i >= 0 ? cung[i + 1] : undefined;
}

const Trong = ({ chu, onBack }: { chu: string; onBack: () => void }) => (
  <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}><Text style={{ fontSize: 16, textAlign: 'center' }}>{chu}</Text><TiviBack onBack={onBack} /></View>
);

function Dong({ p, x, onPress, onMenu }: { p: Phim; x?: DaXem; onPress: () => void; onMenu: () => void }) {
  const dang = dangDo(x);
  const dai = p.dai || x?.dai || 0;
  const sub = p.kem.filter((k) => k.loai === 'phude').length;
  const tieng = p.kem.length - sub;
  const phu = [p.duoi, doNet(p.rong, p.cao), dungLuong(p.size), sub ? `${sub} sub rời` : '', tieng ? `${tieng} tiếng rời` : ''].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Press label={`Phát ${p.ten}`} onPress={onPress} onLongPress={onMenu} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9, paddingLeft: 16 }}>
        <View style={st.anh}>
          {p.anh ? <Image source={{ uri: p.anh }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Hinh n="film" s={30} c={C.dim} w={1.6} />}
          {dang && !!dai && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.25)' }}><View style={{ height: 4, width: `${Math.min(100, (x!.t / dai) * 100)}%`, backgroundColor: CAM }} /></View>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', lineHeight: 21 }} numberOfLines={2}>{p.ten}</Text>
          <Text style={{ fontSize: 13, color: C.grey, marginTop: 3 }} numberOfLines={1}>{phu}</Text>
          <Text style={{ fontSize: 13, color: dang ? CAM : C.grey, marginTop: 2 }} numberOfLines={1}>{p.loi ? 'Không đọc được thông tin, thử phát xem' : dang && dai ? `Còn ${doDai(dai - x!.t)}` : dai ? doDai(dai) : 'Đang đọc thông tin…'}</Text>
        </View>
      </Press>
      <Press label={`Tùy chọn ${p.ten}`} onPress={onMenu} style={{ width: 52, height: 60, alignItems: 'center', justifyContent: 'center' }}><Hinh n="more" s={20} c="#7b8086" w={3} /></Press>
    </View>
  );
}

const st = StyleSheet.create({
  dau: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 12, paddingRight: 6 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tim: { height: 44, marginHorizontal: 16, marginBottom: 8, borderRadius: 12, backgroundColor: '#1c1d20', color: '#fff', fontSize: 16, paddingHorizontal: 14 },
  anh: { width: 138, height: 78, borderRadius: 10, overflow: 'hidden', backgroundColor: '#1c1d20', alignItems: 'center', justifyContent: 'center' },
  chinh: { flex: 1, height: 52, borderRadius: 26, backgroundColor: CAM, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  phu: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#1c1d20', alignItems: 'center', justifyContent: 'center' },
});
