// Chỉ có trên nhánh thử: mở thẳng màn Sửa phim với phim mẫu, tự làm từng bước, ghi kết quả vào Documents/thu-log.txt.
import * as FS from 'expo-file-system/legacy';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SuaPhimMan } from './src/tiendo/SuaPhim';

const LOG = `${FS.documentDirectory}thu-log.txt`;
let buf = '';
const ghi = async (...a: unknown[]) => { buf += a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n'; await FS.writeAsStringAsync(LOG, buf).catch(() => {}); };
const ngu = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const chup = async (t: string) => { await ghi('CHUP', t); await ngu(6000); };
const H = () => (globalThis as any).thuSua;
const tt = () => H()?.tt?.() ?? {};
const kiem = (ten: string, ok: boolean, x?: unknown) => ghi(ok ? 'DAT ' : 'HONG', ten, x ?? '');

export default function App() {
  const [mo, setMo] = useState(true);
  const [p, setP] = useState(process.env.EXPO_PUBLIC_THU_PHIM ?? 'thu.mp4');
  useEffect(() => {
    const chay = async () => {
      await ghi('BAT DAU');
      for (let i = 0; i < 60 && tt().status !== 'readyToPlay'; i++) await ngu(1000);
      await kiem('mở phim nhập', tt().status === 'readyToPlay', tt());
      await chup('01-mo');
      H().tua(1.0); await ngu(1500);
      H().cham(0.5, 0.4); await ngu(1200);
      await kiem('chạm hình là khoanh', tt().khoanh === true, tt());
      await chup('02-khoanh');
      await H().luu('Nháy sáng: đèn chớp'); await ngu(1200);
      await kiem('lưu lỗi 1', tt().loi?.length === 1 && !tt().khoanh, tt());
      await chup('03-da-luu');
      H().chon(0); await ngu(1200);
      await kiem('bấm lỗi là chọn', !!tt().xem, tt());
      await chup('04-chon-loi');
      H().moSua(); await ngu(1200);
      await kiem('bấm Sửa mở lại vòng', tt().khoanh === true && !!tt().suaId, tt());
      await chup('05-sua-loi');
      await H().luu('Nháy sáng: sửa lại chữ'); await ngu(1200);
      await kiem('sửa giữ 1 lỗi, đổi chữ', tt().loi?.length === 1 && tt().loi[0] === 'Nháy sáng: sửa lại chữ', tt());
      H().troVe(); await ngu(800);
      await kiem('Trở về bỏ chọn lỗi trước', !tt().xem && tt().mo !== false, tt());
      H().tua(2.5); await ngu(1500);
      H().cham(0.3, 0.7); await ngu(1000);
      H().troVe(); await ngu(800);
      await kiem('Trở về khi đang khoanh là bỏ khoanh, không đóng', !tt().khoanh && tt().loi?.length === 1, tt());
      H().cham(0.3, 0.7); await ngu(1000);
      await H().luu('Hình: tay xuyên bàn'); await ngu(1200);
      await kiem('lưu lỗi 2', tt().loi?.length === 2, tt());
      await chup('06-hai-loi');
      await H().taoAnh(); for (let i = 0; i < 40 && !tt().anh; i++) await ngu(1000);
      await kiem('tạo ảnh lỗi', tt().anh === 2, tt());
      await chup('07-anh-loi');
      H().dongAnh(); await ngu(1200);
      await kiem('Sửa tiếp đóng bảng ảnh', !tt().anh, tt());
      H().troVe(); await ngu(2500);
      await kiem('Trở về ra khỏi Sửa phim', !(globalThis as any).thuMo, '');
      await chup('08-da-ra');
      await ghi('HET');
    };
    void chay().catch((e) => ghi('LOIJS', String(e?.stack ?? e)).then(() => ghi('HET')));
  }, []);
  (globalThis as any).thuMo = mo;
  const v = { name: p, p: `${FS.documentDirectory}sua-nhap/${p}`, at: Date.now(), size: 1, f: null };
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 20 }}>{mo ? '' : 'Đã ra khỏi Sửa phim'}</Text>
        {mo && <SuaPhimMan film="thu" ten="Phim thử" v={v} conn={{} as any} close={() => setMo(false)} />}
      </View>
    </SafeAreaProvider>
  );
}
