import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import type { Platform } from './platforms';

/** Màu khi chưa có link nào. */
export const BASE = {
  colors: ['#2B3242', '#171B24', '#0A0C11'] as [string, string, string],
  glow: ['#2FE6D0', '#4C7DFF'] as [string, string],
  accent: '#2FE6D0',
};
export type Look = Pick<Platform, 'colors' | 'glow' | 'accent' | 'dark'>;

/**
 * Mặt gương theo màu nền tảng: lớp màu, ánh sáng phủ nửa trên, vệt bóng chéo.
 * Đặt làm con đầu tiên của ô có overflow hidden. Không làm mờ nền nên không tốn máy, kể cả hàng chờ dài.
 * clear: chỉ có ánh bóng, dùng khi phía dưới là ảnh bìa.
 */
export function Glass({ look = BASE, clear }: { look?: Look; clear?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {!clear && (
        <LinearGradient
          colors={[look.glow[0] + '4D', look.accent + '2E', look.glow[1] + '40']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      <LinearGradient colors={['#FFFFFF4D', '#FFFFFF08']} style={styles.top} />
      <LinearGradient
        colors={['#FFFFFF00', '#FFFFFF33', '#FFFFFF00']}
        locations={[0.32, 0.45, 0.58]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, height: '46%' },
});
