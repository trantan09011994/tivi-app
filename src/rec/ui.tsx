import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, StyleSheet, View } from 'react-native';
import { hhmm, Program } from '../api';
import { Channel } from '../channels';
import { prefs } from '../prefs';
import { Press, Text } from '../ui';
import { canRecord, freeGB, Rec, recNow, startRec, stopRec, useRec } from './store';

const RED = '#ff3b4a';
const GREY = '#aeb6c4';
const clock = (s: number) => {
  const p = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p((s % 3600) / 60)}:${p(s % 60)}` : `${p(s / 60)}:${p(s % 60)}`;
};
const size = (b: number) => (b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(2)} GB`);

const Dot = ({ on, s = 10 }: { on: boolean; s?: number }) => {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) return v.setValue(1);
    const a = Animated.loop(Animated.sequence([0.3, 1].map((toValue) => Animated.timing(v, { toValue, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }))));
    a.start();
    return () => a.stop();
  }, [on]);
  return <Animated.View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: RED, opacity: v }} />;
};

const noRec = () => Alert.alert('Kênh này không ghi được', 'Kênh chỉ phát trên trang của đài, app không lấy được luồng để ghi.');
const askStop = () => {
  const r = recNow();
  if (!r || r.saving) return;
  Alert.alert('Dừng ghi?', `${r.ch.name} đã ghi ${clock(r.stat.seconds)}.`, [{ text: 'Ghi tiếp', style: 'cancel' }, { text: 'Dừng và lưu', onPress: stopRec }]);
};

// Nút tròn chấm đỏ; đang ghi thì thành ô vuông để dừng.
export function RecButton({ ch, ask, box }: { ch: Channel; ask: () => void; box: object }) {
  const r = useRec();
  const mine = r?.ch.id === ch.id;
  const ok = canRecord(ch);
  return (
    <Press label={mine ? 'Dừng ghi' : 'Ghi chương trình'} onPress={mine ? askStop : ok ? ask : noRec} style={[box, !ok && { opacity: 0.4 }]}>
      <View style={st.ring}><View style={mine ? st.stop : st.disc} /></View>
    </Press>
  );
}

// Đang ghi mà đổi kênh: hỏi trước.
export function guard(next: Channel, go: () => void) {
  const r = recNow();
  if (!r || r.saving || r.ch.id === next.id) return go();
  Alert.alert(`Đang ghi ${r.ch.name}`, `Chuyển sang ${next.name} thì bản ghi dừng và được lưu lại.`, [
    { text: 'Ở lại', style: 'cancel' },
    {
      text: 'Dừng ghi và đổi',
      onPress: () => {
        stopRec();
        go();
      },
    },
  ]);
}

const state = (r: Rec) => (r.saving ? 'Đang lưu' : !r.stat.live ? 'Chờ mạng' : r.stat.seconds ? 'Đang ghi' : 'Bắt đầu ghi');

// Thanh dưới khung hình khi cầm dọc.
export function RecBar() {
  const r = useRec();
  const v = useRef(new Animated.Value(0)).current;
  const [last, setLast] = useState<Rec | null>(null);
  useEffect(() => {
    if (r) setLast(r);
  }, [r]);
  useEffect(() => {
    Animated.timing(v, { toValue: r ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(({ finished }) => finished && !r && setLast(null));
  }, [!r]);
  const x = r ?? last;
  if (!x) return null;
  return (
    <Animated.View style={{ height: v.interpolate({ inputRange: [0, 1], outputRange: [0, 46] }), opacity: v, overflow: 'hidden' }}>
      <View style={st.bar}>
        <Dot on={!x.saving && x.stat.live} />
        <View style={{ flex: 1 }}>
          <Text style={st.t} numberOfLines={1}>{state(x)} {x.ch.name} · {clock(x.stat.seconds)} · {size(x.stat.bytes)}</Text>
          <Text style={{ fontSize: 11, color: GREY }} numberOfLines={1}>{x.until ? `Tự dừng lúc ${hhmm(x.until)}` : 'Ghi đến khi bấm dừng'}</Text>
        </View>
        {!x.saving && <Press label="Dừng ghi ngay" onPress={askStop} style={st.btn}><Text style={{ fontSize: 13, fontWeight: '800' }}>Dừng</Text></Press>}
      </View>
    </Animated.View>
  );
}

// Xem ngang: chỉ một dòng nhỏ trong góc.
export function RecChip({ style }: { style: object }) {
  const r = useRec();
  if (!r) return null;
  return (
    <View pointerEvents="none" style={[st.chip, style]}>
      <Dot on={!r.saving && r.stat.live} s={8} />
      <Text style={{ fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{r.saving ? 'Đang lưu' : clock(r.stat.seconds)}</Text>
    </View>
  );
}

const Choice = ({ a, b, onPress }: { a: string; b: string; onPress: () => void }) => (
  <Press label={a} onPress={onPress} style={st.row}>
    <View style={st.ring}><View style={st.disc} /></View>
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 15, fontWeight: '700' }}>{a}</Text>
      <Text style={{ fontSize: 12, color: GREY }} numberOfLines={1}>{b}</Text>
    </View>
  </Press>
);

// Nội dung bảng chọn cách ghi.
export function RecSheet({ ch, cur, server, close }: { ch: Channel; cur?: Program; server: string; close: () => void }) {
  const r = useRec();
  const [free] = useState(freeGB);
  const go = (end: number | null) => {
    close();
    startRec(ch, cur?.title ?? '', end, server);
  };
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 17, fontWeight: '800' }}>Ghi {ch.name}</Text>
      {r ? (
        <Text style={st.msg}>{r.saving ? 'Đang lưu bản ghi trước, chờ một chút.' : `Đang ghi ${r.ch.name}.`}</Text>
      ) : free < 0.7 ? (
        <Text style={st.msg}>iPhone chỉ còn {free.toFixed(1)} GB trống, không đủ để ghi.</Text>
      ) : (
        <>
          {cur && <Choice a="Ghi hết chương trình này" b={`${cur.title} · đến ${hhmm(cur.to)}`} onPress={() => go(cur.to)} />}
          <Choice a="Ghi đến khi bấm dừng" b="Tự dừng nếu máy sắp hết chỗ" onPress={() => go(null)} />
          <Text style={[st.note, free < prefs().low && { color: '#ffb13d' }]}>
            Còn trống {free.toFixed(1)} GB, mỗi giờ ghi tốn khoảng {prefs().rec === 480 ? '0,5 GB' : prefs().rec === 720 ? '1 GB' : '1 đến 1,8 GB'}.{free < prefs().low ? ' Chỗ trống ít, chỉ nên ghi ngắn.' : ''}
          </Text>
          <Text style={st.note}>Để cuộc gọi không chen ngang: bật Chế độ máy bay rồi bật lại Wi-Fi. Khóa máy vẫn ghi nếu kênh còn phát tiếng. Bản ghi chỉ để xem riêng.</Text>
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  disc: { width: 12, height: 12, borderRadius: 6, backgroundColor: RED },
  stop: { width: 9, height: 9, borderRadius: 2, backgroundColor: RED },
  bar: { height: 46, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,59,74,0.14)' },
  t: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  btn: { height: 30, paddingHorizontal: 14, borderRadius: 15, justifyContent: 'center', backgroundColor: RED },
  chip: { position: 'absolute', zIndex: 7, flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(15,18,25,0.6)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: '#232a38' },
  msg: { color: GREY, paddingVertical: 12 },
  note: { fontSize: 12, lineHeight: 17, color: GREY },
});
