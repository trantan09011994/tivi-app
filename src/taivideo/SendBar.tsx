import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './T';
import Svg, { Circle, Path } from 'react-native-svg';

import { BASE, Glass, type Look } from './Glass';
import { type LanState, mbText } from './lan';

export type SendBarProps = {
  lan: LanState;
  onSend: () => void;
  onCancel: () => void;
  onName: (name: string) => void;
  /** Màu theo nền tảng đang tải. */
  look?: Look;
};

export const BAR_HEIGHT = 58;

function Logo({ busy, look }: { busy: boolean; look: Look }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!busy) return void spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1200, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [busy, spin]);
  const scale = spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.07, 1] });
  return (
    <Animated.View style={[styles.logo, { transform: [{ scale }] }]}>
      <LinearGradient colors={look.glow} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.logoMark}>
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path d="M4 8h14l-4-4M20 16H6l4 4" stroke="#FFFFFF" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
    </Animated.View>
  );
}

function Gear({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Đặt tên máy" hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.round, pressed && { opacity: 0.5 }]}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z"
          stroke="#FFFFFFD0"
          strokeWidth={1.7}
          fill="none"
          strokeLinejoin="round"
        />
        <Circle cx={12} cy={12} r={3} stroke="#FFFFFFD0" strokeWidth={1.7} fill="none" />
      </Svg>
    </Pressable>
  );
}

function Pill({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.pill, strong && styles.pillStrong, pressed && { opacity: 0.5 }]}>
      <Text style={[styles.pillText, strong && styles.pillStrongText]}>{label}</Text>
    </Pressable>
  );
}

function NameSheet({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (n: string) => void }) {
  const [text, setText] = useState(name);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.shade} onPress={onClose}>
        <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Tên iPhone này</Text>
            <Text style={styles.sheetText}>Máy tính sẽ thấy iPhone bằng tên này.</Text>
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={() => onSave(text)}
              selectionColor="#2FE6D0"
              style={styles.input}
              placeholder="Ví dụ: iPhone của Tân"
              placeholderTextColor="#FFFFFF55"
            />
            <View style={styles.sheetButtons}>
              <Pill label="Hủy" onPress={onClose} />
              <Pill label="Lưu" strong onPress={() => onSave(text)} />
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

/** Khu gửi nhận file nhanh với máy tính cùng Wi-Fi. Luôn cao đúng BAR_HEIGHT để màn hình không nhảy. */
export function SendBar({ lan, onSend, onCancel, onName, look = BASE }: SendBarProps) {
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const t = lan.transfer;
  const peer = lan.peers[0];
  const moving = !!t && !t.finished;

  // Báo kết quả trong vài giây rồi trở về dòng bình thường.
  const finishedAt = useRef(0);
  useEffect(() => {
    if (t?.finished) {
      finishedAt.current = Date.now();
      const timer = setTimeout(() => setNow(Date.now()), 6000);
      return () => clearTimeout(timer);
    }
  }, [t?.finished, t?.index, t?.error]);
  const fresh = !!t?.finished && (finishedAt.current === 0 || now - finishedAt.current < 6000);

  const fill = useRef(new Animated.Value(0)).current;
  const p = t && t.total > 0 ? t.done / t.total : 0;
  useEffect(() => {
    Animated.timing(fill, { toValue: moving ? p : 0, duration: 250, useNativeDriver: false }).start();
  }, [fill, p, moving]);

  let line = peer ? 'Đã kết nối, gửi nhận file ngay' : 'Mở app Tải Video PC, cùng Wi-Fi';
  let tone: 'good' | 'bad' | undefined;
  if (moving && t) {
    const verb = t.dir === 'in' ? 'Đang nhận' : 'Đang gửi';
    line = `${verb} ${t.index}/${t.count}  ·  ${Math.round(p * 100)}% của ${mbText(t.total)}  ·  ${(t.speed / 1048576).toFixed(0)} MB/s`;
  } else if (fresh && t) {
    if (t.error) {
      line = t.error;
      tone = 'bad';
    } else {
      line = t.dir === 'in' ? `Đã nhận ${t.count} file từ ${t.who}${t.file.includes('·') ? t.file.slice(t.file.indexOf('·') - 1) : ''}` : `Đã gửi ${t.count} file tới ${t.who}`;
      tone = 'good';
    }
  }

  return (
    <View style={styles.bar}>
      <Glass look={look} />
      <Logo busy={moving || !peer} look={look} />
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {peer ? peer.name : 'Gửi nhanh với máy tính'}
        </Text>
        {moving ? (
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          </View>
        ) : null}
        <Text style={[styles.text, tone === 'good' && styles.good, tone === 'bad' && styles.bad]} numberOfLines={1}>
          {line}
        </Text>
      </View>
      {moving && t?.dir === 'out' ? <Pill label="Dừng" onPress={onCancel} /> : peer && !moving ? <Pill label="Gửi" strong onPress={onSend} /> : null}
      <Gear onPress={() => setEditing(true)} />
      {editing && (
        <NameSheet
          name={lan.name}
          onClose={() => setEditing(false)}
          onSave={(n) => {
            onName(n);
            setEditing(false);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: BAR_HEIGHT,
    marginHorizontal: 16,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: 29,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF14',
    borderWidth: 1,
    borderColor: '#FFFFFF59',
  },
  logo: { width: 36, height: 36, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  logoMark: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, justifyContent: 'center', gap: 3 },
  title: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  text: { color: '#FFFFFF99', fontSize: 12 },
  good: { color: '#7CF2B4' },
  bad: { color: '#FF9B8F' },
  track: { height: 4, borderRadius: 2, backgroundColor: '#FFFFFF26', overflow: 'hidden', marginVertical: 2 },
  fill: { height: 4, borderRadius: 2, backgroundColor: '#2FE6D0' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF1A' },
  pill: { minWidth: 56, height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF1F' },
  pillStrong: { backgroundColor: '#FFFFFF' },
  pillText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  pillStrongText: { color: '#10141A' },
  shade: { flex: 1, backgroundColor: '#000000A0' },
  sheetWrap: { flex: 1, justifyContent: 'flex-start', paddingTop: 140, paddingHorizontal: 20 },
  sheet: { borderRadius: 24, padding: 20, backgroundColor: '#1B1F29', borderWidth: StyleSheet.hairlineWidth, borderColor: '#FFFFFF33', gap: 10 },
  sheetTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  sheetText: { color: '#FFFFFFA8', fontSize: 14 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, color: '#FFFFFF', fontSize: 17, backgroundColor: '#FFFFFF14', marginTop: 4 },
  sheetButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
});
