import * as Haptics from 'expo-haptics';
import { useGlass } from './glass';
import { memo, ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleProp, Text as RNText, TextProps, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Channel } from './channels';
import { LOGOS } from './logos';

// Bố cục tính theo cỡ chữ chuẩn, không cho cỡ chữ hệ thống làm tràn.
export const Text = (props: TextProps) => <RNText maxFontSizeMultiplier={1} {...props} style={[{ color: '#eceef0' }, props.style]} />;
// Chữ vừa chỗ thì đứng yên. Dài quá thì lúc nghỉ luôn hiện từ đầu, cắt ở cuối bằng "…"; thỉnh thoảng
// mới trượt chậm tới cuối rồi trượt về đầu, trượt xong lại hiện dấu "…". Không bao giờ đứng yên ở giữa chừng.
// `on` = false (khuất màn hình) thì dừng cho máy nhẹ.
export const Marquee = memo(function Marquee({ text, style, on = true }: { text: string; style: TextProps['style']; on?: boolean }) {
  const [box, setBox] = useState(0);
  const [len, setLen] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const run = useRef(new Animated.Value(0)).current; // 1 = đang trượt: hiện dòng chữ đầy đủ, ẩn dòng có "…"
  const over = box && len > box + 1 ? Math.ceil(len - box) : 0;
  useEffect(() => {
    x.setValue(0);
    run.setValue(0);
    if (!over || !on) return;
    const ms = Math.max(1400, (over / 18) * 1000);
    const go = (toValue: number) => Animated.timing(x, { toValue, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const show = (toValue: number) => Animated.timing(run, { toValue, duration: 1, useNativeDriver: true });
    const a = Animated.loop(Animated.sequence([Animated.delay(5000), show(1), go(-over), Animated.delay(1500), go(0), show(0)]));
    // Lệch nhịp nhau một chút, cả lưới không trượt đồng loạt.
    const t = setTimeout(() => a.start(), (text.length % 7) * 700);
    return () => {
      clearTimeout(t);
      a.stop();
      x.setValue(0);
      run.setValue(0);
    };
  }, [over, on, text]);
  return (
    <View style={{ overflow: 'hidden', alignSelf: 'stretch' }} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      {/* Dòng đo: rộng hết cỡ, chỉ để đo và để trượt. */}
      <Animated.View style={{ flexDirection: 'row', width: 3000, opacity: over ? run : 1, transform: [{ translateX: x }] }}>
        <Text style={style} numberOfLines={1} onLayout={(e) => setLen(e.nativeEvent.layout.width)}>{text}</Text>
      </Animated.View>
      {!!over && (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: box, opacity: run.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
          <Text style={style} numberOfLines={1} ellipsizeMode="tail">{text}</Text>
        </Animated.View>
      )}
    </View>
  );
});
// Giữ bao lâu thì mở: giữ ô kênh để xem 2 kênh và giữ bánh răng để mở ngăn ứng dụng dùng chung một mốc.
export const HOLD = 450;
export const tap = () => void Haptics.selectionAsync().catch(() => {});
export const thud = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

const ICONS = {
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  play: 'M8.5 5.5v13l10-6.5z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM16 9.5l5 5M21 9.5l-5 5',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  small: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  fill: 'M3 8V5h18v3M3 16v3h18v-3M12 9v6M9.5 11.5 12 9l2.5 2.5M9.5 12.5 12 15l2.5-2.5',
  fit: 'M3 5h18M3 19h18M5 9h14v6H5z',
  two: 'M4 4h16v7H4zM4 13.5h16v7H4z',
  close: 'M6 6l12 12M18 6L6 18',
  // 4.7.7: kính lúp vẽ lại: tròn hơn, cán ngắn và dày như các icon khác
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l3.8 3.8',
  epPrev: 'M6.5 5.5v13M18 6v12l-8.5-6z',
  epNext: 'M17.5 5.5v13M6 6v12l8.5-6z',
  more: 'M12 4.3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM12 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM12 17.1a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z',
  down: 'M6 9.5l6 6 6-6',
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  hd: 'M3 6h18v12H3zM7 9.5v5M7 12h3M10 9.5v5M13.5 9.5v5h1.5a2.5 2.5 0 000-5z',
  skip: 'M5 6l8 6-8 6zM14 6l6 6-6 6',
  turn: 'M4 12a8 8 0 0113.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.7 5.7L4 15.5M4 20v-4.5h4.5',
  rec: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 9a3 3 0 100 6 3 3 0 000-6z',
  clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4.5l3 2',
  disk: 'M4 15h16v4H4zM5 15l2.5-9h9L19 15M16.5 17h.01',
  photo: 'M4 6h16v12H4zM4 15l4.5-4.5L13 15l2.5-2.5L20 17M15.5 9.5h.01',
  link: 'M10 14a4 4 0 005.6 0l3-3a4 4 0 00-5.6-5.6l-1 1M14 10a4 4 0 00-5.6 0l-3 3a4 4 0 005.6 5.6l1-1',
  trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  info: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 11v5M12 8h.01',
  file: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4',
  pip: 'M21 10V6a1 1 0 00-1-1H4a1 1 0 00-1 1v12a1 1 0 001 1h6M13 13.5h8V19h-8z',
  source: 'M4 7h16M4 12h16M4 17h10',
  apps: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  news: 'M5 5h11v14H6a1 1 0 01-1-1zM16 9h3v9a1 1 0 01-1 1h-2M8 9h5M8 12.5h5M8 16h3',
  out: 'M14 5h5v5M19 5l-8 8M17 13.5V19H5V7h5.5',
  ball: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  grip: 'M5 9h14M5 15h14',
  pause: 'M8 5.5v13M16 5.5v13',
  back10: 'M9 5.5L5 9l4 3.5M5 9h8a6 6 0 010 12H8',
  fwd10: 'M15 5.5L19 9l-4 3.5M19 9h-8a6 6 0 000 12h5',
  user: 'M12 4.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM5 19.5a7 7 0 0114 0',
  gear: 'M9.9 5.3L10.4 2.5L13.6 2.5L14.1 5.3L15.3 5.8L17.5 4.2L19.8 6.5L18.2 8.7L18.7 9.9L21.5 10.4L21.5 13.6L18.7 14.1L18.2 15.3L19.8 17.5L17.5 19.8L15.3 18.2L14.1 18.7L13.6 21.5L10.4 21.5L9.9 18.7L8.7 18.2L6.5 19.8L4.2 17.5L5.8 15.3L5.3 14.1L2.5 13.6L2.5 10.4L5.3 9.9L5.8 8.7L4.2 6.5L6.5 4.2L8.7 5.8zM12 9a3 3 0 100 6 3 3 0 000-6z',
};
export const Icon = ({ name, size = 24, color = '#fff' }: { name: keyof typeof ICONS; size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={ICONS[name]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);

export const Press = ({ onPress, onLongPress, style, children, label }: { onPress: () => void; onLongPress?: () => void; style?: StyleProp<ViewStyle>; children: ReactNode; label?: string }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={6}
    onLongPress={onLongPress && (() => (thud(), onLongPress()))}
    onPress={() => {
      tap();
      onPress();
    }}
    style={({ pressed }) => [style, pressed && { opacity: 0.65, transform: [{ scale: 0.97 }] }]}>
    {children}
  </Pressable>
);

// Mọi đài cùng một khung: nền tối, bo góc, logo nằm giữa. Đài chưa có logo thì ghi chữ trong đúng khung đó.
export const Logo = memo(function Logo({ ch, size }: { ch: Channel; size: number }) {
  const w = size * 1.39;
  const img = LOGOS[ch.of ?? ch.id];
  const glass = useGlass();
  return (
    <View style={[{ width: w, height: size, borderRadius: size * 0.24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1c1d1f' }, glass && { backgroundColor: 'rgba(0,0,0,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' }]}>
      {ch.site ? (
        <Text style={{ paddingHorizontal: 3, fontSize: size * 0.27, fontWeight: '800', textAlign: 'center', color: ch.c[0] }} numberOfLines={1} adjustsFontSizeToFit>{ch.tag}</Text>
      ) : ch.yt ? (
        <View style={{ width: size * 0.9, height: size * 0.63, borderRadius: size * 0.17, backgroundColor: '#f03', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ marginLeft: size * 0.05, borderLeftWidth: size * 0.26, borderTopWidth: size * 0.155, borderBottomWidth: size * 0.155, borderLeftColor: '#fff', borderTopColor: 'transparent', borderBottomColor: 'transparent' }} />
        </View>
      ) : img ? (
        <Image source={img} style={{ width: w, height: size }} resizeMode="contain" fadeDuration={0} />
      ) : (
        <Text style={{ paddingHorizontal: 3, fontSize: size * 0.3, fontWeight: '800', textAlign: 'center' }} numberOfLines={2} adjustsFontSizeToFit>{ch.group === 'XEM' ? 'VTVgo+' : ch.name}</Text>
      )}
    </View>
  );
});
