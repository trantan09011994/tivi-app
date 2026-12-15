import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, StyleSheet, View } from 'react-native';
import { hhmm, Program } from '../api';
import { Channel } from '../channels';
import { prefs } from '../prefs';
import { Icon, Marquee, Press, Text } from '../ui';
import { canRecord, freeGB, Rec, recNow, startRec, stopRec, useRec, useRecCh } from './store';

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
  const mine = useRecCh() === ch.id;
  const ok = canRecord(ch);
  return (
    <Press label={mine ? 'Dừng ghi' : 'Ghi chương trình'} onPress={mine ? askStop : ok ? ask : noRec} style={[box, !ok && { opacity: 0.4 }]}>
      <View style={st.ring}><View style={mine ? st.stop : st.disc} /></View>
    </Press>
  );
}

const state = (r: Rec) => (r.saving ? 'Đang lưu' : !r.stat.live ? 'Chờ mạng' : r.stat.seconds ? 'Đang ghi' : 'Bắt đầu ghi');

// Hàng riêng dưới khung hình khi cầm dọc, đẩy nội dung xuống chứ không đè lên. Chạm vào để xem kênh đang ghi.
// Kênh đang ghi đã có khung riêng (xem 2 kênh) thì hàng này nhường cho hàng tên dưới khung đó.
export function RecBar({ open, two, hide }: { open: (c: Channel) => void; two?: () => void; hide: string[] }) {
  const all = useRec();
  const r = all && hide.includes(all.ch.id) ? null : all;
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
        <Press label={`Xem ${x.ch.name} đang ghi`} onPress={() => open(x.ch)} style={{ flex: 1 }}>
          <Text style={st.t} numberOfLines={1}>{state(x)} {x.ch.name} · {clock(x.stat.seconds)} · {size(x.stat.bytes)}</Text>
          <Text style={{ fontSize: 11, color: GREY }} numberOfLines={1}>{x.until ? `Tự dừng lúc ${hhmm(x.until)}` : 'Ghi đến khi bấm dừng'}</Text>
        </Press>
        {two && !x.saving && <Press label="Xem 2 kênh cùng kênh đang ghi" onPress={two} style={st.two}><Icon name="two" size={17} /></Press>}
        {!x.saving && <Press label="Dừng ghi ngay" onPress={askStop} style={st.btn}><Text style={{ fontSize: 13, fontWeight: '800' }}>Dừng</Text></Press>}
      </View>
    </Animated.View>
  );
}

// Hàng dưới mỗi khung khi xem 2 kênh: loa, tên, chương trình, đang ghi, đóng.
export const ROW2 = 46;
// Hàng tên dưới mỗi khung: loa (khung có tiếng) và nút "Đổi kênh" (khung nhận kênh chọn trong danh sách) tách riêng.
export function FrameRow({ ch, title, sound, aim, onAim, onSound, onClose }: { ch: Channel; title: string; sound: boolean; aim: boolean; onAim: () => void; onSound: () => void; onClose: () => void }) {
  const r = useRec();
  const mine = r?.ch.id === ch.id ? r : null;
  return (
    <View style={[st.row2, sound && { backgroundColor: 'rgba(94,234,212,0.13)' }]}>
      <Press label={sound ? `${ch.name} đang có tiếng` : `Nghe tiếng ${ch.name}`} onPress={onSound} style={st.ear}><View style={{ opacity: sound ? 1 : 0.45 }}><Icon name={sound ? 'sound' : 'mute'} size={23} /></View></Press>
      <Press label={aim ? `Chọn kênh trong danh sách sẽ đổi ở khung ${ch.name}` : `Đổi kênh ở khung ${ch.name}`} onPress={onAim} style={st.name}>
        <Text style={{ fontSize: 13, fontWeight: '800' }}>{ch.name}</Text>
        <View style={{ flex: 1 }}><Marquee text={title} style={{ fontSize: 12, color: GREY }} /></View>
        <View style={[st.aim, aim && st.aimOn]}><Text style={{ fontSize: 13, fontWeight: '800', color: aim ? '#0a0c11' : '#d4d9e3' }}>Đổi kênh</Text></View>
      </Press>
      {mine && (
        <Press label="Dừng ghi ngay" onPress={askStop} style={st.rec2}>
          <Dot on={!mine.saving && mine.stat.live} s={8} />
          <Text style={{ fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{mine.saving ? 'Đang lưu' : mine.stat.live ? `Ghi ${clock(mine.stat.seconds)}` : 'Chờ mạng'}</Text>
          {!mine.saving && <View style={st.stop} />}
        </Press>
      )}
      <Press label={`Đóng khung ${ch.name}`} onPress={onClose} style={st.ear}><Icon name="close" size={21} /></Press>
    </View>
  );
}

// Xem ngang: một dòng nhỏ, chỉ hiện cùng các nút điều khiển.
export function RecChip() {
  const r = useRec();
  if (!r) return null;
  return (
    <View pointerEvents="none" style={st.chip}>
      <Dot on={!r.saving && r.stat.live} s={8} />
      <Text style={{ fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{state(r)} {r.ch.name} · {clock(r.stat.seconds)} · {size(r.stat.bytes)}</Text>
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
        <>
          <Text style={st.msg}>{r.saving ? 'Đang lưu bản ghi trước, chờ một chút.' : `Đang ghi ${r.ch.name}. Mỗi lúc ghi được một kênh, bạn vẫn xem kênh khác bình thường.`}</Text>
          {!r.saving && <Choice a={`Dừng ghi ${r.ch.name}`} b="Lưu phần đã ghi vào Ảnh" onPress={() => { close(); stopRec(); }} />}
        </>
      ) : free < 0.7 ? (
        <Text style={st.msg}>iPhone chỉ còn {free.toFixed(1)} GB trống, không đủ để ghi.</Text>
      ) : (
        <>
          {cur && <Choice a="Ghi hết chương trình này" b={`${cur.title} · đến ${hhmm(cur.to)}`} onPress={() => go(cur.to)} />}
          <Choice a="Ghi đến khi bấm dừng" b="Tự dừng nếu máy sắp hết chỗ" onPress={() => go(null)} />
          <Text style={[st.note, free < prefs().low && { color: '#ffb13d' }]}>
            Còn trống {free.toFixed(1)} GB, mỗi giờ ghi tốn khoảng {prefs().rec === 480 ? '0,5 GB' : prefs().rec === 720 ? '1 GB' : '1 đến 1,8 GB'}.{free < prefs().low ? ' Chỗ trống ít, chỉ nên ghi ngắn.' : ''}
          </Text>
          <Text style={st.note}>Để cuộc gọi không chen ngang: bật Chế độ máy bay rồi bật lại Wi-Fi. Khóa máy hoặc ra ngoài app vẫn ghi, miễn là còn một kênh thường đang phát. Bản ghi chỉ để xem riêng.</Text>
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
  two: { width: 38, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  row2: { height: ROW2, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#12161f' },
  ear: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, height: 46 },
  aim: { height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center', borderWidth: 1, borderColor: '#3a4252' },
  aimOn: { backgroundColor: '#fff', borderColor: '#fff' },
  rec2: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(255,59,74,0.22)' },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(15,18,25,0.6)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: '#232a38' },
  msg: { color: GREY, paddingVertical: 12 },
  note: { fontSize: 12, lineHeight: 17, color: GREY },
});
