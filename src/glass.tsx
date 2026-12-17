import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { usePrefs } from './prefs';

// Chủ đề iOS 26 (2.9, bật trong Cài đặt > Giao diện): kính kiểu Liquid Glass nhưng tối đen như người xem muốn.
// Nút nổi (thanh tab, bánh răng, nút Ghi, 4 nút trong khung) có lớp mờ thật; ô kênh, thẻ, hàng lịch chỉ giả kính
// (nền đen trong + viền sáng) để cuộn không giật.
export const useGlass = () => usePrefs().glass;

export const G = {
  btn: { backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  thumb: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  faux: { backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 16 },
  on: { borderColor: 'rgba(108,196,155,0.6)', backgroundColor: 'rgba(255,255,255,0.07)' },
  // 3.1: chủ đề iOS 26 cho mọi mục còn lại: thẻ, nhóm Cài đặt, bảng trượt, nút phụ, mục đang chọn.
  card: { backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  pill: { backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  sel: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)' },
  sheet: { backgroundColor: 'rgba(8,9,10,0.97)', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  line: { backgroundColor: 'rgba(255,255,255,0.1)' },
};

// Lớp kính đặt làm con đầu tiên của nút: mờ phía sau, ánh chéo nhẹ và một đường sáng 1px ở mép trên.
export function Sheen({ r }: { r: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, overflow: 'hidden' }]}>
      <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
      <LinearGradient colors={['rgba(255,255,255,0.09)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.03)']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', top: 0, left: r * 0.6, right: r * 0.6, height: 1, backgroundColor: 'rgba(255,255,255,0.26)' }} />
    </View>
  );
}
