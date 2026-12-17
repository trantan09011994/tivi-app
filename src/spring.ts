import { Animated } from 'react-native';

// 4.3: lò xo kiểu iOS (UIKit/SwiftUI): "smooth" ≈ response 0.38s, damping 0.86 (gần như không nảy),
// "snappy" nhanh hơn có nảy nhẹ, dùng cho menu/nút. Có vận tốc ngón tay khi thả thì truyền vào để chạy tiếp tự nhiên.
export const SMOOTH = { stiffness: 280, damping: 29, mass: 1, restDisplacementThreshold: 0.002, restSpeedThreshold: 0.002 };
export const SNAPPY = { stiffness: 420, damping: 30, mass: 1, restDisplacementThreshold: 0.002, restSpeedThreshold: 0.002 };
// Ngưỡng dừng theo cỡ giá trị: điểm ảnh thì 0,5 điểm là đủ, tỉ lệ 0..1 thì 0,002. `away`: chạy ra khỏi màn hình
// (đóng tấm, vứt thẻ) thì không nảy ngược để xong ngay.
export const spring = (v: Animated.Value, toValue: number, o: { native?: boolean; velocity?: number; cfg?: Partial<typeof SMOOTH>; away?: boolean } = {}) => {
  const big = Math.abs(toValue) > 2;
  return Animated.spring(v, {
    toValue,
    velocity: o.velocity ?? 0,
    useNativeDriver: o.native ?? true,
    ...SMOOTH,
    ...(big ? { restDisplacementThreshold: 0.5, restSpeedThreshold: 0.5 } : null),
    ...o.cfg,
    ...(o.away ? { overshootClamping: true } : null),
  });
};
