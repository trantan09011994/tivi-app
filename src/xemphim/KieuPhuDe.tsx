import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { Press, Text } from '../ui';
import { datChu, FONT, KieuChu, useCaiDat } from './luu';
import { May } from './may';
import { CAM, ThanhKeo } from './parts';

const MAU: [string, string][] = [['#ffffff', 'Trắng'], ['#ffe14d', 'Vàng'], ['#8ff0a4', 'Xanh lá'], ['#7fd4ff', 'Xanh dương'], ['#ffb27a', 'Cam'], ['#c9c9c9', 'Xám']];

/** Phần chỉnh kiểu chữ, dùng chung cho màn Cài đặt và bảng trong lúc xem. */
export function ChinhKieu({ coTruoc }: { coTruoc?: boolean }) {
  const { chu } = useCaiDat();
  const [rieng, setRieng] = useState<{ ho: string; ten: string; file: string }[]>([]);
  const docRieng = () => May?.fontRieng().then((s) => setRieng(JSON.parse(s))).catch(() => {});
  useEffect(() => void docRieng(), []);
  const them = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['public.font', 'public.truetype-ttf-font', 'public.opentype-font', '*/*'], copyToCacheDirectory: true });
      if (r.canceled) return;
      const f = r.assets[0];
      if (!/\.(ttf|otf)$/i.test(f.name)) return Alert.alert('Chọn file .ttf hoặc .otf');
      await May?.nhap(f.uri, f.name, null);
      await docRieng();
    } catch (e) {
      Alert.alert('Không thêm được font', String((e as Error).message ?? e));
    }
  };
  const boFont = (f: { ho: string; file: string }) =>
    Alert.alert(`Xóa font ${f.ho}?`, undefined, [
      { text: 'Giữ lại', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: () => void May?.xoa(f.file, false).then(() => (chu.font === f.ho && datChu({ font: 'XT01' }), docRieng())).catch(() => {}) },
    ]);
  const cot = '31%';
  const o = (ho: string, ten: string, giu?: () => void) => (
    <Press key={ho} label={`Font ${ten}`} onPress={() => datChu({ font: ho })} onLongPress={giu} style={[st.o, { width: cot }, chu.font === ho && { borderColor: CAM }]}>
      <Text style={{ fontFamily: ho, fontSize: 21, lineHeight: 34, paddingHorizontal: 4 }} numberOfLines={1} adjustsFontSizeToFit>Tiếng Việt</Text>
      <Text style={{ fontSize: 14, color: C.grey }} numberOfLines={1}>{ten}</Text>
    </Press>
  );
  const thanh = (ten: string, gt: string, v: number, dat: (v: number) => Partial<KieuChu>) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={{ width: 86, fontSize: 17 }}>{ten}</Text>
      <ThanhKeo label={ten} v={v} onKeo={(x) => datChu(dat(x))} />
      <Text style={{ width: 66, textAlign: 'right', fontSize: 16, color: C.grey }}>{gt}</Text>
    </View>
  );
  const kepSo = (x: number, b: number) => Math.round(x / b) * b;
  const font = (
    <View style={{ marginTop: coTruoc ? 16 : 0 }}>
      <Text style={st.tua}>FONT, ĐỦ DẤU TIẾNG VIỆT</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        {FONT.map(([h, t]) => o(h, t))}
        {rieng.map((f) => o(f.ho, f.ten, () => boFont(f)))}
        <Press label="Thêm font riêng" onPress={() => void them()} style={[st.o, { width: cot, borderColor: '#34363a', borderStyle: 'dashed' }]}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: CAM }}>Thêm font</Text>
          <Text style={{ fontSize: 14, color: C.grey }}>.ttf, .otf</Text>
        </Press>
      </View>
    </View>
  );
  // Đang xem phim thì cỡ, màu lên đầu (chỉnh là thấy ngay trên phim), font nằm dưới.
  return (
    <View>
      {!coTruoc && font}
      <View style={{ marginTop: coTruoc ? 0 : 12 }}>
        {thanh('Cỡ chữ', `${Math.round(chu.co * 100)}%`, (chu.co - 0.5) / 1.5, (x) => ({ co: kepSo(0.5 + x * 1.5, 0.05) }))}
        {thanh('Vị trí', chu.cao < 0.02 ? 'Sát đáy' : chu.cao < 0.15 ? 'Dưới' : chu.cao < 0.3 ? 'Hơi cao' : 'Giữa', chu.cao / 0.45, (x) => ({ cao: kepSo(x * 0.45, 0.01) }))}
        {thanh('Viền chữ', so(chu.vien), chu.vien / 5, (x) => ({ vien: kepSo(x * 5, 0.5) }))}
        {thanh('Nền mờ', `${Math.round(chu.nen * 100)}%`, chu.nen, (x) => ({ nen: kepSo(x, 0.05) }))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
        <Text style={{ width: 86, fontSize: 17 }}>Màu chữ</Text>
        {MAU.map(([m, t]) => (
          <Press key={m} label={`Màu ${t}`} onPress={() => datChu({ mau: m })} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: chu.mau === m ? CAM : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: m }} />
            </View>
          </Press>
        ))}
      </View>
      {coTruoc && font}
    </View>
  );
}
const so = (n: number) => String(n).replace('.', ',');

/** Chữ mẫu vẽ gần giống lúc xem thật (viền giả bằng bóng quanh chữ). */
const VIEN = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.300], [0, 1.300], [-1.300, 0], [1.300, 0]];
export function ChuMau({ co = 21 }: { co?: number }) {
  const { chu } = useCaiDat();
  const s = { fontFamily: chu.font, fontSize: co * chu.co, lineHeight: co * chu.co * 1.45, textAlign: 'center' as const };
  const c = 'Chạy đi đâu cho thoát,\nthỏ con?';
  return (
    <View style={{ borderRadius: 6, paddingHorizontal: 10, backgroundColor: `rgba(0,0,0,${chu.nen})` }}>
      {chu.vien > 0 && VIEN.map(([x, y], i) => <Text key={i} style={[s, { position: 'absolute', left: 10 + (x * chu.vien) / 1.3, right: 10 - (x * chu.vien) / 1.3, top: (y * chu.vien) / 1.3, color: '#000' }]}>{c}</Text>)}
      <Text style={[s, { color: chu.mau }]}>{c}</Text>
    </View>
  );
}

export function KieuPhuDe({ anh, onXong }: { anh?: string; onXong: () => void }) {
  const insets = useSafeAreaInsets();
  const { chu } = useCaiDat();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', paddingTop: insets.top }]}>
      <View style={{ height: 220, backgroundColor: '#26343a', overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 6 + 220 * chu.cao }}>
        {!!anh && <Image source={{ uri: anh }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
        <ChuMau />
      </View>
      <View style={{ flex: 1, backgroundColor: '#0c0d0e', borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 }}>
          <Text style={{ fontSize: 22, fontWeight: '700' }}>Kiểu phụ đề</Text>
          <Press label="Xong" onPress={onXong} style={{ minHeight: 44, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center' }}><Text style={{ color: CAM, fontSize: 18, fontWeight: '700' }}>Xong</Text></Press>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}><ChinhKieu /></ScrollView>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  tua: { fontSize: 15, fontWeight: '600', color: C.grey, marginBottom: 8 },
  o: { height: 78, borderRadius: 12, backgroundColor: '#1a1b1e', borderWidth: 2, borderColor: '#1a1b1e', alignItems: 'center', justifyContent: 'center' },
});
