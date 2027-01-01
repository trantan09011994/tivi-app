import * as Clipboard from 'expo-clipboard';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, EdgeBack } from '../apps/kit';
import { PORT, useLan } from '../taivideo/lan';
import { Press, Text } from '../ui';
import { dungLuong, doDai } from './luu';
import { May, nghe, SuKienCong } from './may';
import { CAM, Hinh, Nhan, VeLai } from './parts';

type File = { ten: string; xong: number; tong: number; tocDo: number; tt: 'nhan' | 'xong' | 'dut' | 'loi'; loi?: string };
type Tt = 'tim' | 'dangmo' | 'mo' | 'vao' | 'cu' | 'khong' | 'loi';
const CHU: Record<Tt, [string, string]> = {
  tim: ['Đang tìm PC trong Wi-Fi…', '#e9b44c'],
  dangmo: ['Đang mở trang trên PC…', '#e9b44c'],
  mo: ['Đã mở sẵn trang này trên PC', C.accent],
  vao: ['PC đã vào, kéo thả phim được rồi', C.accent],
  cu: ['App Tải Video trên PC là bản cũ, chưa tự mở được trang', '#e9b44c'],
  khong: ['Chưa thấy app Tải Video trên PC', '#e9b44c'],
  loi: ['PC không mở được trang', '#e9b44c'],
};

export function NhanPhim({ onBack }: { onBack: () => void }) {
  useKeepAwake('nhan-phim');
  const insets = useSafeAreaInsets();
  const [cong, setCong] = useState<{ ip: string } | null>(null);
  const [so, setSo] = useState(80); // cổng đang mở được
  const [tt, setTt] = useState<Tt>('tim');
  const [files, setFiles] = useState<File[]>([]);
  const [chep, setChep] = useState(false);
  // Đang nhận phim thì thôi dò PC: dò là hỏi cả mạng 3 giây một lần, làm chậm Wi-Fi.
  const dangNhan = files.some((f) => f.tt === 'nhan');
  const { peers } = useLan(!dangNhan);
  const da = useRef(false);

  useEffect(() => {
    const mo = () => void May?.moCong().then((s) => setCong(JSON.parse(s))).catch(() => {});
    mo();
    const a = AppState.addEventListener('change', (s) => s === 'active' && mo());
    const bo = nghe<SuKienCong>('cong', (e) => {
      if (e.loai === 'san' && e.cong) setSo(e.cong);
      if (e.loai === 'vao') setTt('vao');
      if (!e.ten) return;
      const f: File = { ten: e.ten, xong: e.loai === 'xong' ? e.tong ?? 0 : e.xong ?? 0, tong: e.tong ?? 0, tocDo: e.tocDo ?? 0, tt: e.loai as File['tt'], loi: e.loi };
      setFiles((ds) => {
        const i = ds.findIndex((x) => x.ten === f.ten && x.tt !== 'xong');
        if (i < 0) return [f, ...ds];
        const m = ds.slice();
        m[i] = { ...f, tong: f.tong || ds[i].tong, xong: f.xong || ds[i].xong };
        return m;
      });
    });
    return () => (a.remove(), bo(), void May?.dongCong());
  }, []);

  const moPC = async () => {
    if (!cong || !peers.length) return;
    setTt('dangmo');
    const kq = await Promise.all(
      peers.map(async (p) => {
        const c = new AbortController();
        const h = setTimeout(() => c.abort(), 5000);
        try {
          return (await fetch(`http://${p.ip}:${PORT}/mo?k=0000`, { signal: c.signal })).status;
        } catch {
          return 0;
        } finally {
          clearTimeout(h);
        }
      }),
    );
    setTt((x) => (x === 'vao' ? x : kq.includes(200) ? 'mo' : kq.includes(404) ? 'cu' : 'loi'));
  };
  useEffect(() => {
    if (!cong || da.current || !peers.length) return;
    da.current = true;
    void moPC();
  }, [cong, peers.length]);
  useEffect(() => {
    const h = setTimeout(() => setTt((x) => (x === 'tim' ? 'khong' : x)), 9000);
    return () => clearTimeout(h);
  }, []);

  const dia = cong?.ip ? cong.ip + (so === 80 ? '' : `:${so}`) : '';
  const dang = files.filter((f) => f.tt !== 'xong').length;
  const tay = tt === 'khong' || tt === 'cu' || tt === 'loi';
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top }]}>
      <View style={{ paddingHorizontal: 12 }}><VeLai ten="Xem phim" onPress={onBack} /></View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Text style={{ fontSize: 32, fontWeight: '800', paddingHorizontal: 16, marginBottom: 18 }}>Nhận từ PC</Text>
        <View style={st.the}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: CHU[tt][1] }} />
            <Text style={{ fontSize: 17, fontWeight: '600', color: CHU[tt][1], flexShrink: 1 }}>{CHU[tt][0]}</Text>
          </View>
          <Text selectable style={{ fontSize: 36, fontWeight: '800', marginTop: 14 }} numberOfLines={1} adjustsFontSizeToFit>{dia || (cong ? 'Chưa vào Wi-Fi' : '…')}</Text>
          {tay && !!dia && <Text style={{ fontSize: 16, color: C.grey, textAlign: 'center', lineHeight: 23, marginTop: 10 }}>Gõ số trên vào trình duyệt của PC. PC và iPhone phải chung Wi-Fi.</Text>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Press label="Mở lại trên PC" onPress={() => void moPC()} style={[st.nut, !peers.length && { opacity: 0.45 }]}><Hinh n="pc" s={18} /><Text style={st.nutChu}>{tt === 'mo' || tt === 'vao' ? 'Mở lại trên PC' : 'Mở trên PC'}</Text></Press>
            <Press label="Chép địa chỉ" onPress={() => { if (!dia) return; void Clipboard.setStringAsync(`http://${dia}`); setChep(true); setTimeout(() => setChep(false), 1500); }} style={st.nut}><Hinh n={chep ? 'check' : 'copy'} s={18} /><Text style={st.nutChu}>{chep ? 'Đã chép' : 'Chép địa chỉ'}</Text></Press>
          </View>
        </View>
        {!!files.length && <Nhan>{dang ? `ĐANG NHẬN ${dang} FILE` : 'ĐÃ NHẬN XONG'}</Nhan>}
        {!!files.length && (
          <View style={{ marginHorizontal: 16, borderRadius: 16, backgroundColor: '#111214' }}>
            {files.map((f, i) => {
              const p = f.tong ? f.xong / f.tong : 0;
              const con = f.tocDo > 0 ? (f.tong - f.xong) / f.tocDo : 0;
              const phu = f.tt === 'xong' ? `Xong · ${dungLuong(f.tong)}` : f.tt === 'loi' ? f.loi ?? 'Lỗi' : f.tt === 'dut' ? 'Mất kết nối, PC đang tự nối lại' : `${dungLuong(f.xong)} / ${dungLuong(f.tong)}${f.tocDo ? ` · ${dungLuong(f.tocDo)}/giây · còn ${doDai(con)}` : ''}`;
              return (
                <View key={`${f.ten}-${files.length - i}`} style={[{ padding: 14 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                    <Text style={{ fontSize: 17, fontWeight: '600', flexShrink: 1 }} numberOfLines={1} ellipsizeMode="middle">{f.ten}</Text>
                    <Text style={{ fontSize: 17, fontWeight: '600', color: f.tt === 'xong' ? C.accent : CAM }}>{Math.floor(p * 100)}%</Text>
                  </View>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: '#2a2c30', marginTop: 9, marginBottom: 7 }}><View style={{ height: 4, borderRadius: 2, width: `${p * 100}%`, backgroundColor: f.tt === 'loi' ? C.red : f.tt === 'xong' ? C.accent : CAM }} /></View>
                  <Text style={{ fontSize: 15, color: f.tt === 'loi' ? '#ff8d86' : C.grey }}>{phu}</Text>
                </View>
              );
            })}
          </View>
        )}
        <Text style={{ fontSize: 16, lineHeight: 23, color: C.grey, paddingHorizontal: 20, paddingTop: 14 }}>
          Thả phim cùng phụ đề và tiếng rời một lượt, app tự ghép với nhau. Giữ màn hình này mở tới khi nhận xong; rời màn này là cổng tự đóng. Phim đi thẳng qua Wi-Fi nhà, không qua mạng ngoài.
        </Text>
      </ScrollView>
      <EdgeBack onBack={onBack} />
    </View>
  );
}

const st = StyleSheet.create({
  the: { marginHorizontal: 16, borderRadius: 20, backgroundColor: '#111214', paddingVertical: 22, paddingHorizontal: 16, alignItems: 'center' },
  nut: { flexGrow: 1, paddingHorizontal: 14, height: 48, borderRadius: 24, backgroundColor: '#1c1d20', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  nutChu: { fontSize: 16, fontWeight: '600' },
});
