import { useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Press, Text } from '../ui';

// Đồ dùng chung cho các app trong ngăn ứng dụng: nền đen OLED, nhấn xanh dịu.
export const C = { bg: '#000', card: '#121314', line: '#1f2124', text: '#eceef0', grey: '#8a8f94', dim: '#5d6166', accent: '#6cc49b', red: '#e5534b' };

// Nút về Xem Tivi: "‹ Tivi" nhỏ, mờ để khỏi chiếm mắt, vùng chạm vẫn đủ 44 điểm.
export function TiviBack({ onBack, big }: { onBack: () => void; big?: boolean }) {
  const k = big ? 1.4 : 1; // 4.5.2: ngăn Claude dùng nút to hơn
  return (
    <Press label="Về Xem Tivi" onPress={onBack} style={st.back}>
      <Svg width={15 * k} height={15 * k} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke={big ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.45)'} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
      <Text style={{ color: big ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.45)', fontSize: 13 * k, fontWeight: '600' }}>Tivi</Text>
    </Press>
  );
}

// Dải mỏng ở mép trái: vuốt sang phải để quay lại.
export function EdgeBack({ onBack }: { onBack: () => void }) {
  const at = useRef(onBack);
  at.current = onBack;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => g.dx > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => void ((g.dx > 60 || (g.vx > 0.5 && g.dx > 20)) && at.current()),
    }),
  ).current;
  return <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 16, zIndex: 50 }} {...pan.panHandlers} />;
}

const st = StyleSheet.create({
  back: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingRight: 6 },
});
