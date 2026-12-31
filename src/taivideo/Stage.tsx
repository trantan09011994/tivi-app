import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { BASE, Glass, type Look } from './Glass';
import type { Platform } from './platforms';
import { useAppActive } from '../apps/active';
import { Text } from './T';

/** wait: thanh tiến độ đứng yên, chờ người dùng bấm. */
export type Phase = 'idle' | 'wait' | 'prepare' | 'choose' | 'download' | 'done' | 'failed';
export type StageProps = {
  /** Đổi id nghĩa là đang xem video khác: thanh tiến trình bắt đầu lại. */
  id: string;
  p: number;
  text: string;
  /** Dòng phụ: tốc độ, thời gian còn lại. */
  sub?: string;
  phase: Phase;
  platform?: Platform;
  title?: string;
  thumb?: string;
  quality?: string;
  /** Nhãn nhỏ cạnh tên trang, chỉ ghi điều đã đo được từ file. */
  tags?: string[];
};

const BAR = 310;
const TRACK = 12;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function useStill() {
  const [still, setStill] = useState(false); // người dùng bật "Giảm chuyển động"
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
  }, []);
  const on = useAppActive(); // về Tivi thì sóng nền đứng, khỏi tốn pin
  return still || !on;
}

/** Giá trị chạy lặp 0 → 1, dùng cho mọi chuyển động nền. */
function useLoop(duration: number, on: boolean, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    if (!on) return;
    let loop: Animated.CompositeAnimation | undefined;
    const timer = setTimeout(() => {
      loop = Animated.loop(
        Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
      );
      loop.start();
    }, delay);
    return () => {
      clearTimeout(timer);
      loop?.stop();
    };
  }, [v, duration, on, delay]);
  return v;
}

/** Nền đổi màu theo nền tảng: lớp mới hiện dần đè lên lớp cũ. */
export function Backdrop({ platform }: { platform?: Platform }) {
  const { width, height } = useWindowDimensions();
  const look = platform ?? BASE;
  const [under, setUnder] = useState(look);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }).start(
      ({ finished }) => finished && setUnder(look),
    );
  }, [fade, look]);

  /** Quầng sáng mềm, chuyển màu liền mạch không có vân. */
  const blob = (name: string, color: string, size: number, left: number, top: number) => (
    <View style={{ position: 'absolute', left, top, width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={name} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.36} />
            <Stop offset="0.5" stopColor={color} stopOpacity={0.15} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${name})`} />
      </Svg>
    </View>
  );

  return (
    <View
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#000' }]}
      pointerEvents="none"
    >
      <LinearGradient colors={under.colors} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <LinearGradient colors={look.colors} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {blob('glowA', look.glow[0], 420, -170, -90)}
      {blob('glowB', look.glow[1], 480, width - 270, height * 0.32)}
      {blob('glowC', look.glow[0], 360, -120, height - 260)}
      {/* giữ chữ trắng luôn đọc rõ trên ảnh sáng */}
      <LinearGradient colors={['#00000022', '#00000030', '#00000088']} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const COLORS = ['#FFFFFF', '#FFD166', '#FF8FA3', '#7CE0D3', '#8EC5FF', '#FFE9A8'];

function Confetti() {
  const v = useRef(new Animated.Value(0)).current;
  const bits = useMemo(
    () =>
      Array.from({ length: 54 }, (_, i) => ({
        x: rand(-210, 210),
        up: rand(140, 390),
        angle: `${rand(-60, 60)}deg`,
        w: rand(6, 12),
        h: rand(8, 17),
        round: i % 4 === 0 ? 8 : 2,
        color: COLORS[i % COLORS.length],
      })),
    [],
  );
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 1900,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [v]);
  return (
    <>
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            width: b.w,
            height: b.h,
            borderRadius: b.round,
            backgroundColor: b.color,
            opacity: v.interpolate({ inputRange: [0, 0.05, 0.75, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, b.x] }) },
              {
                translateY: v.interpolate({
                  inputRange: [0, 0.25, 0.5, 0.75, 1],
                  outputRange: [0, -b.up * 0.75, -b.up, -b.up * 0.6, b.up * 0.4],
                }),
              },
              { rotate: b.angle },
            ],
          }}
        />
      ))}
    </>
  );
}

/** Sóng rộng gấp đôi thẻ, mỗi bề ngang thẻ đúng một chu kỳ nên trượt vòng không bị giật. */
function wavePath(w: number, h: number, high: number) {
  const half = w / 2;
  let d = `M0 ${high}`;
  for (let i = 0; i < 4; i++) d += ` q${half / 2} ${i % 2 ? high * 2 : -high * 2} ${half} 0`;
  return `${d} V${h + 24} H0 Z`;
}

/** Thẻ video đứng yên, nước dâng theo tiến độ. */
export function Stage({ id, p, text, sub: more, phase, platform, title, thumb, quality, tags = [] }: StageProps) {
  const { height } = useWindowDimensions();
  const still = useStill();
  const look: Look = platform ?? BASE;
  const big = height >= 740;
  const W = big ? 126 : 108;
  const H = big ? 168 : 142;

  const [shown, setShown] = useState(0);
  const [broken, setBroken] = useState<string>(); // ảnh bìa không tải được
  const fill = useRef(new Animated.Value(0)).current;
  const done = useRef(new Animated.Value(0)).current;
  const shock = useRef(new Animated.Value(0)).current;
  const photo = useRef(new Animated.Value(0)).current;
  const at = useRef({ id, p: 0 });

  const busy = !still && phase !== 'done' && phase !== 'failed' && phase !== 'idle' && phase !== 'wait';
  const shine = useLoop(1500, busy);
  const drop = useLoop(1300, busy);
  const waveA = useLoop(2600, !still);
  const waveB = useLoop(3900, !still);

  useEffect(() => {
    const sub = fill.addListener(({ value }) => setShown(Math.round(value * 100)));
    return () => fill.removeListener(sub);
  }, [fill]);

  useEffect(() => {
    // Trong cùng một video, thanh chỉ đi tới, kể cả khi đổi sang trang dự phòng.
    if (at.current.id !== id) {
      at.current = { id, p: 0 };
      fill.setValue(0);
    }
    at.current.p = Math.max(at.current.p, p);
    Animated.timing(fill, {
      toValue: at.current.p,
      duration: 500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fill, id, p]);

  useEffect(() => {
    done.setValue(0);
    shock.setValue(0);
    if (phase !== 'done') return;
    Animated.spring(done, { toValue: 1, friction: 4, tension: 90, useNativeDriver: true }).start();
    Animated.timing(shock, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [done, shock, phase, id]);

  const picture = thumb && broken !== thumb ? thumb : undefined;
  const level = fill.interpolate({ inputRange: [0, 1], outputRange: [H + 4, -22] });
  const wave = (v: Animated.Value, color: string, high: number, back: boolean) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform: [
          { translateY: level },
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: back ? [-W, 0] : [0, -W] }) },
        ],
      }}
    >
      <Svg width={W * 2} height={H + 24}>
        <Path d={wavePath(W, H, high)} fill={color} />
      </Svg>
    </Animated.View>
  );

  return (
    <View style={styles.stage}>
      <View style={{ width: BAR, height: H + (big ? 44 : 28), alignItems: 'center', justifyContent: 'center' }}>
        {phase === 'done' && !still && (
          <Animated.View
            style={[
              styles.ring,
              {
                width: W,
                height: H,
                borderWidth: 7,
                opacity: shock.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
                transform: [{ scale: shock.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.6] }) }],
              },
            ]}
          />
        )}

        <Animated.View
          style={[
            styles.card,
            {
              width: W,
              height: H,
              backgroundColor: look.colors[2],
              shadowColor: look.dark ? '#6B707C' : look.accent,
            },
          ]}
        >
          <View style={styles.clip}>
            <LinearGradient
              colors={look.dark ? ['#4A4D58', '#1A1B20', '#000000'] : [look.glow[1], look.colors[0], look.colors[2]]}
              style={StyleSheet.absoluteFill}
            />
            {picture && (
              <Animated.Image
                key={picture}
                source={{ uri: picture }}
                style={[StyleSheet.absoluteFill, { opacity: photo }]}
                resizeMode="cover"
                onLoadStart={() => photo.setValue(0)}
                onLoad={() => Animated.timing(photo, { toValue: 1, duration: 500, useNativeDriver: true }).start()}
                onError={() => setBroken(picture)}
              />
            )}
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#00000038' }]} />
            {wave(waveB, look.dark ? '#A9AEBB80' : look.glow[0] + '70', 8, true)}
            {wave(waveA, look.dark ? '#08080BE6' : look.accent + 'A8', 6, false)}
            <Glass clear />
            {phase !== 'failed' && (
              <Animated.View
                style={[
                  styles.arrow,
                  {
                    opacity: Animated.multiply(
                      done.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' }),
                      busy ? drop.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 1, 1, 0] }) : 1,
                    ),
                    // Mũi tên rơi xuống liên tục khi đang tải, đứng yên khi rảnh.
                    transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: busy ? [-26, 26] : [0, 0] }) }, { scale: 0.72 }],
                  },
                ]}
              >
                <View style={styles.shaft} />
                <View style={styles.head} />
              </Animated.View>
            )}
            {phase === 'failed' && <Text style={styles.cross}>!</Text>}
            <Animated.View style={[styles.check, { opacity: done, transform: [{ scale: done }] }]}>
              <View style={styles.tick} />
            </Animated.View>
          </View>
        </Animated.View>

        {phase === 'done' && !still && <Confetti key={id} />}
      </View>

      {/* Chưa có link thì không chừa chỗ cho nhãn và tên video. */}
      {platform || (phase !== 'idle' && phase !== 'failed') ? (
        <>
      <View style={styles.tags}>
        {platform && (
          <View style={styles.chip}>
            <Glass look={look} />
            <View style={[styles.dot, { backgroundColor: look.accent }]} />
            <Text style={styles.chipText}>{platform.name}</Text>
          </View>
        )}
        {platform && quality && (
          <View style={[styles.chip, styles.gold]}>
            <Text style={[styles.chipText, styles.goldText]}>{quality}</Text>
          </View>
        )}
        {tags.map((t) => (
          <View key={t} style={styles.chip}>
            <Glass look={look} />
            <Text style={styles.chipText}>{t}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title ?? ' '}
      </Text>
        </>
      ) : (
        <View style={styles.gap} />
      )}

      {phase !== 'failed' && phase !== 'choose' && phase !== 'idle' && (
        <>
          <View style={styles.line}>
            <Text style={styles.percent}>
              {shown}
              <Text style={styles.sign}>%</Text>
            </Text>
            <View style={styles.side}>
              <Text style={styles.now} numberOfLines={1}>{text}</Text>
              {/* luôn giữ chỗ để màn hình không nhảy khi tốc độ hiện ra */}
              <Text style={styles.more} numberOfLines={1}>{more || ' '}</Text>
            </View>
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={text}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
            style={styles.track}
          >
            <Animated.View
              style={[
                styles.bar,
                {
                  transform: [
                    { translateX: fill.interpolate({ inputRange: [0, 1], outputRange: [TRACK - BAR, 0] }) },
                  ],
                },
              ]}
            >
              <LinearGradient
                colors={[look.accent, look.glow[0], '#FFFFFF']}
                locations={[0, 0.6, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              {busy && (
                <Animated.View
                  style={[
                    styles.shine,
                    { transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-90, BAR] }) }] },
                  ]}
                >
                  <LinearGradient
                    colors={['#FFFFFF00', '#FFFFFFD0', '#FFFFFF00']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.flex}
                  />
                </Animated.View>
              )}
            </Animated.View>
          </View>
        </>
      )}
      {(phase === 'failed' || phase === 'choose' || phase === 'idle') && (
        <Text style={[styles.text, phase === 'failed' && styles.error]}>{text}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stage: { alignItems: 'center', paddingHorizontal: 24 },
  ring: { position: 'absolute', borderRadius: 24, borderWidth: 2, borderColor: '#FFFFFF' },
  card: {
    borderRadius: 22,
    shadowOpacity: 0.75,
    shadowRadius: 34,
    shadowOffset: { width: 0, height: 14 },
  },
  clip: {
    flex: 1,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FFFFFF99',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  shaft: { width: 32, height: 36, backgroundColor: '#FFFFFF' },
  head: {
    width: 0,
    height: 0,
    marginTop: -0.5,
    borderLeftWidth: 38,
    borderRightWidth: 38,
    borderTopWidth: 38,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
  },
  cross: { position: 'absolute', color: '#FFFFFF', fontSize: 64, fontWeight: '800' },
  check: {
    position: 'absolute',
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    width: 19,
    height: 35,
    marginTop: -8,
    borderRightWidth: 7,
    borderBottomWidth: 7,
    borderColor: '#18A957',
    transform: [{ rotate: '45deg' }],
  },
  gap: { height: 14 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF14',
    borderWidth: 1,
    borderColor: '#FFFFFF59',
    overflow: 'hidden',
    borderRadius: 15,
    paddingHorizontal: 12,
    height: 30,
  },
  dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: '#FFFFFFAA' },
  chipText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  title: { color: '#FFFFFFE0', fontSize: 15, lineHeight: 20, minHeight: 20, marginTop: 8, maxWidth: BAR },
  line: { width: BAR, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6, marginBottom: 8 },
  side: { flex: 1, alignItems: 'flex-end', paddingBottom: 3, marginLeft: 12 },
  now: { color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  percent: { color: '#FFFFFF', fontSize: 46, lineHeight: 52, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sign: { fontSize: 22, fontWeight: '700' },
  track: { width: BAR, height: TRACK, borderRadius: TRACK / 2, backgroundColor: '#FFFFFF2E', overflow: 'hidden' },
  bar: { width: BAR, height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden' },
  shine: { width: 90, height: TRACK },
  text: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 10,
    fontVariant: ['tabular-nums'],
  },
  more: { color: '#FFFFFFC8', fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  gold: { backgroundColor: '#FFD166', borderColor: '#FFE7AE' },
  goldText: { color: '#3A1505' },
  error: { fontSize: 17, lineHeight: 25, fontWeight: '600' },
});
