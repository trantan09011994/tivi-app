import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './T';

import { Glass, type Look } from './Glass';
import type { Option } from './inject';
import { platformOf } from './platforms';

export function Button({ label, onPress, strong, look }: { label: string; onPress: () => void; strong?: boolean; look?: Look }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.button, strong && styles.strong, pressed && styles.pressed]}
    >
      {!strong && <Glass look={look} />}
      <Text style={[styles.buttonText, strong && styles.strongText]}>{label}</Text>
    </Pressable>
  );
}

/** Chỉ hiện khi video không có bản 1080p trở lên. */
export function Chooser({ options, onPick, look }: { options: Option[]; onPick: (index: number) => void; look?: Look }) {
  return (
    <View style={styles.buttons}>
      {options.map((o, i) => (
        <Button key={i} look={look} strong={i === 0} label={o.size ? `${o.label} · ${o.size}` : o.label} onPress={() => onPick(i)} />
      ))}
    </View>
  );
}

export type Row = {
  id: string;
  platform: string;
  title: string;
  thumb?: string;
  quality?: string;
  status: string;
  /** Có giá trị khi đang chạy. */
  p?: number;
  tone?: 'good' | 'bad';
  action?: { label: string; run: () => void };
  onRemove?: () => void;
};

function Line({ row }: { row: Row }) {
  const platform = platformOf(row.platform);
  const [broken, setBroken] = useState(false);
  const fill = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;
  const running = row.p !== undefined;

  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 8, tension: 70, useNativeDriver: true }).start();
  }, [enter]);
  useEffect(() => {
    Animated.timing(fill, { toValue: row.p ?? 0, duration: 400, useNativeDriver: true }).start();
  }, [fill, row.p]);

  return (
    <Animated.View
      style={[
        styles.row,
        {
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
        },
      ]}
    >
      <Glass look={platform} />
      <View style={styles.thumb}>
        <LinearGradient
          colors={[platform?.accent ?? '#D6261B', platform?.colors[1] ?? '#7A0F0A']}
          style={StyleSheet.absoluteFill}
        />
        {row.thumb && !broken ? (
          <Image source={{ uri: row.thumb }} style={StyleSheet.absoluteFill} onError={() => setBroken(true)} />
        ) : (
          <Text style={styles.letter}>{platform?.name[0]}</Text>
        )}
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {row.title}
        </Text>
        <Text
          style={[styles.status, row.tone === 'good' && styles.good, row.tone === 'bad' && styles.bad]}
          numberOfLines={2}
        >
          {row.quality ? `${row.quality}  ·  ` : ''}
          {row.status}
        </Text>
        {running && (
          <View style={styles.track}>
            <Animated.View
              style={[
                styles.bar,
                { backgroundColor: platform?.glow[0] ?? '#FFFFFF', transform: [{ scaleX: fill }] },
              ]}
            />
          </View>
        )}
      </View>
      {row.action && (
        <Pressable
          accessibilityRole="button"
          onPress={row.action.run}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>{row.action.label}</Text>
        </Pressable>
      )}
      {row.onRemove && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={running ? `Hủy tải ${row.title}` : `Xóa ${row.title} khỏi danh sách`}
          onPress={row.onRemove}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
        >
          <Text style={styles.x}>✕</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

export function QueueList({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <View style={styles.sheet}>
      <Text style={styles.heading}>{title}</Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        {rows.map((r) => (
          <Line key={r.id} row={r} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 26,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF14',
    borderWidth: 1,
    borderColor: '#FFFFFF66',
  },
  strong: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  pressed: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  strongText: { color: '#14171C' },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 16,
    paddingHorizontal: 20,
  },
  sheet: { flexShrink: 1, paddingHorizontal: 14, marginTop: 18 },
  heading: { color: '#FFFFFFD0', fontSize: 14, fontWeight: '600', marginLeft: 6, marginBottom: 8 },
  list: { gap: 8, paddingBottom: 34 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    borderRadius: 18,
    padding: 8,
    overflow: 'hidden',
    backgroundColor: '#0000002E',
    borderWidth: 1,
    borderColor: '#FFFFFF4D',
  },
  thumb: {
    width: 42,
    height: 52,
    borderRadius: 11,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  body: { flex: 1, marginHorizontal: 11 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  status: { color: '#FFFFFFC4', fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  good: { color: '#9CF2C2' },
  bad: { color: '#FFC3BA' },
  track: { height: 5, borderRadius: 3, backgroundColor: '#FFFFFF2E', overflow: 'hidden', marginTop: 5 },
  bar: { height: 5, borderRadius: 3, transformOrigin: 'left center' },
  action: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  actionText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  x: { color: '#FFFFFFB0', fontSize: 16 },
});
