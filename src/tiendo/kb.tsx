// 4.4.9: khung nhập bám sát bàn phím, trượt cùng tốc độ bàn phím iOS (thay KeyboardAvoidingView: bản cũ chừa
// một khoảng đen dư giữa khung nhập và bàn phím vì tính thêm phần tai thỏ).
import { useEffect, useRef } from 'react';
import { Animated, Easing, Keyboard, KeyboardEvent, Platform, View, ViewProps } from 'react-native';

export function KbView({ bottom, children, style, ...p }: ViewProps & { bottom: number }) {
  const h = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const go = (to: number, e?: KeyboardEvent) =>
      Animated.timing(h, {
        toValue: to,
        duration: e?.duration || 250,
        // gần đúng đường cong bàn phím iOS
        easing: Easing.bezier(0.38, 0.7, 0.125, 1),
        useNativeDriver: false,
      }).start();
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => go(Math.max(0, e.endCoordinates.height - bottom), e));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => go(0, e));
    return () => (a.remove(), b.remove());
  }, [bottom]);
  return (
    <View style={[{ flex: 1 }, style]} {...p}>
      {children}
      <Animated.View style={{ height: h }} />
    </View>
  );
}
