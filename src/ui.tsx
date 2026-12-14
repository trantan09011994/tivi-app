import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text as RNText, TextProps, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Channel } from './channels';

// Bố cục tính theo cỡ chữ chuẩn, không cho cỡ chữ hệ thống làm tràn.
export const Text = (props: TextProps) => <RNText maxFontSizeMultiplier={1} {...props} style={[{ color: '#f3f5f9' }, props.style]} />;
export const tap = () => void Haptics.selectionAsync().catch(() => {});

const ICONS = {
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM16 9.5l5 5M21 9.5l-5 5',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  small: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  pip: 'M21 10V6a1 1 0 00-1-1H4a1 1 0 00-1 1v12a1 1 0 001 1h6M13 13.5h8V19h-8z',
  source: 'M4 7h16M4 12h16M4 17h10',
  grip: 'M5 9h14M5 15h14',
  gear: 'M9.9 5.3L10.4 2.5L13.6 2.5L14.1 5.3L15.3 5.8L17.5 4.2L19.8 6.5L18.2 8.7L18.7 9.9L21.5 10.4L21.5 13.6L18.7 14.1L18.2 15.3L19.8 17.5L17.5 19.8L15.3 18.2L14.1 18.7L13.6 21.5L10.4 21.5L9.9 18.7L8.7 18.2L6.5 19.8L4.2 17.5L5.8 15.3L5.3 14.1L2.5 13.6L2.5 10.4L5.3 9.9L5.8 8.7L4.2 6.5L6.5 4.2L8.7 5.8zM12 9a3 3 0 100 6 3 3 0 000-6z',
};
export const Icon = ({ name, size = 24 }: { name: keyof typeof ICONS; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={ICONS[name]} stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);

export const Press = ({ onPress, style, children, label }: { onPress: () => void; style?: StyleProp<ViewStyle>; children: ReactNode; label?: string }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={6}
    onPress={() => {
      tap();
      onPress();
    }}
    style={({ pressed }) => [style, pressed && { opacity: 0.65, transform: [{ scale: 0.97 }] }]}>
    {children}
  </Pressable>
);

export const Logo = ({ ch, size }: { ch: Channel; size: number }) => {
  const k = String(ch.n).length === 1 || typeof ch.n === 'number' ? 0.48 : 0.21;
  return (
  <LinearGradient colors={ch.c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.26, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={[st.txt, { fontSize: size * 0.19, lineHeight: size * 0.23 }]}>{ch.tag ?? (ch.name.startsWith('HTVC') ? 'HTVC' : ch.group)}</Text>
    <Text style={[st.txt, { fontSize: size * k, lineHeight: size * (k + 0.04), textAlign: 'center' }]} numberOfLines={2}>{ch.n}</Text>
  </LinearGradient>
  );
};
const st = StyleSheet.create({ txt: { color: '#fff', fontWeight: '800' } });
