import { ReactNode, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { hhmm, Program } from '../api';
import { Channel } from '../channels';
import { prefs } from '../prefs';
import { Icon, Logo, Marquee, Press, tap, Text } from '../ui';
import { canRecord, freeGB, Rec, recNow, startRec, stopRec, useRec, useRecCh } from './store';
import { G } from '../glass';
import { useYtTitle } from '../yt';

const RED = '#e5534b';
const GREY = '#8a8f94';
const DIM = 'rgba(255,255,255,0.5)';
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
// `onNo`: kênh không ghi được thì nút vẫn y như thường, bấm mới báo nhẹ (không có `onNo` thì nút mờ và hỏi bằng hộp thoại).
// 3.3: video VTVgo+ (phim, tin, tài liệu) không ghi được: không hiện nút Ghi, chỗ đó để tên chương trình.
export const isVod = (ch: Channel) => ch.id.startsWith('xem-vod-');
const hideRec = (ch: Channel) => isVod(ch) || !!ch.yt; // 4.6.6: video YouTube không có nút Ghi
export function RecButton({ ch, ask, box, onNo }: { ch: Channel; ask: () => void; box: object; onNo?: () => void }) {
  const mine = useRecCh() === ch.id;
  const ok = canRecord(ch);
  if (hideRec(ch)) return null;
  return (
    <Press label={mine ? 'Dừng ghi' : 'Ghi chương trình'} onPress={mine ? askStop : ok ? ask : onNo ?? noRec} style={[box, !ok && !onNo && { opacity: 0.4 }]}>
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
        {two && !x.saving && <Press label="Xem 2 kênh cùng kênh đang ghi" onPress={two} style={[st.two, prefs().glass && G.pill]}><Icon name="two" size={17} /></Press>}
        {!x.saving && <Press label="Dừng ghi ngay" onPress={askStop} style={st.btn}><Text style={{ fontSize: 13, fontWeight: '800' }}>Dừng</Text></Press>}
      </View>
    </Animated.View>
  );
}

// Hàng dưới mỗi khung khi xem 2 kênh: loa, tên, chương trình, đang ghi, đóng.
export const ROW2 = 46;
// Hàng tên dưới mỗi khung: loa (khung có tiếng) và nút "Đổi kênh" (khung nhận kênh chọn trong danh sách) tách riêng.
// Ghi, Loa, Đổi kênh, Đóng: nút Ghi cùng tông 3 nút kia (trắng mờ, không đỏ), ghi đúng kênh của khung này;
// đang ghi thì có nền tròn như nút đang chọn và ô vuông đỏ nhỏ để dừng.
export function FrameRow({ ch, title, sound, aim, onAim, onSound, onRec, onFull, onClose }: { ch: Channel; title: string; sound: boolean; aim: boolean; onAim: () => void; onSound: () => void; onRec: () => void; onFull?: () => void; onClose: () => void }) {
  const r = useRec();
  const ytName = useYtTitle(ch);
  const mine = r?.ch.id === ch.id ? r : null;
  const ok = canRecord(ch);
  return (
    <View style={[st.row2, prefs().glass && { backgroundColor: 'rgba(0,0,0,0.9)', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }, { opacity: 0.8 }]}>
      <Press label={`Chọn kênh ${ch.name} để đổi`} onPress={onAim} style={st.name}>
        <Logo ch={ch} size={24} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '700' }} numberOfLines={1}>{ytName}</Text>
          {mine ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Dot on={!mine.saving && mine.stat.live} s={7} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#ff8a83', fontVariant: ['tabular-nums'] }} numberOfLines={1}>{mine.saving ? 'Đang lưu' : mine.stat.live ? `Đang ghi ${clock(mine.stat.seconds)}` : 'Ghi · chờ mạng'}</Text>
            </View>
          ) : (
            <Marquee text={title} style={{ fontSize: 12, color: GREY }} />
          )}
        </View>
      </Press>
      {!hideRec(ch) && (
      <Btn label={mine ? `Dừng ghi ${ch.name}` : ok ? `Ghi ${ch.name}` : `${ch.name} không ghi được`} on={!!mine} dim={!ok} onPress={mine ? askStop : ok ? onRec : noRec}>
          <View style={[st.ring2, { borderColor: mine ? '#fff' : DIM }]}><View style={mine ? st.stop : [st.disc2, { backgroundColor: DIM }]} /></View>
        </Btn>
      )}
      {/* 4.7.5: khung YouTube không ghi được: chỗ nút Ghi là nút Toàn màn hình (video dọc thì phủ kín màn hình dọc). */}
      {!!ch.yt && !!onFull && <Btn label={`Toàn màn hình ${ch.name}`} on={false} onPress={onFull}><Icon name="full" size={20} color={DIM} /></Btn>}
      {/* Loa và Đổi kênh: đang chọn thì biểu tượng trắng trên nền tròn mờ; không chọn thì trắng mờ, không nền. */}
      <Btn label={sound ? `${ch.name} đang có tiếng` : `Nghe tiếng ${ch.name}`} on={sound} onPress={onSound}><Icon name={sound ? 'sound' : 'mute'} size={20} color={sound ? '#fff' : DIM} /></Btn>
      <Btn label={aim ? `Chọn kênh trong danh sách sẽ đổi ở khung ${ch.name}` : `Đổi kênh ở khung ${ch.name}`} on={aim} onPress={onAim}><Icon name="swap" size={20} color={aim ? '#fff' : DIM} /></Btn>
      <Btn label={`Đóng khung ${ch.name}`} on={false} onPress={onClose}><Icon name="close" size={20} color={DIM} /></Btn>
    </View>
  );
}

// Nút dưới khung: chạm thì nhún nhẹ và rung rất nhẹ; vòng nền 36 hiện hay ẩn mờ dần khi đổi trạng thái chọn.
function Btn({ label, on, dim, onPress, children }: { label: string; on: boolean; dim?: boolean; onPress: () => void; children: ReactNode }) {
  const k = useRef(new Animated.Value(1)).current;
  const o = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(o, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [on]);
  const to = (v: number) => Animated.spring(k, { toValue: v, speed: 40, bounciness: v === 1 ? 8 : 0, useNativeDriver: true }).start();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={2} style={[st.ear, dim && { opacity: 0.4 }]} onPressIn={() => to(0.9)} onPressOut={() => to(1)} onPress={() => { tap(); onPress(); }}>
      <Animated.View style={{ transform: [{ scale: k }] }}>
        <Animated.View style={[st.dot, st.on, { position: 'absolute', opacity: o }]} />
        <View style={st.dot}>{children}</View>
      </Animated.View>
    </Pressable>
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

const Choice = ({ a, b, onPress, off }: { a: string; b: string; onPress: () => void; off?: boolean }) => (
  <Press label={a} onPress={onPress} style={[st.row, prefs().glass && G.card, off && { opacity: 0.4 }]}>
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
          <Choice a="Ghi hết chương trình này" b={cur ? `${cur.title} · đến ${hhmm(cur.to)}` : 'Kênh này chưa có lịch'} off={!cur} onPress={() => cur && go(cur.to)} />
          <Choice a="Ghi đến khi bấm dừng" b="Tự dừng nếu máy sắp hết chỗ" onPress={() => go(null)} />
          <Text style={[st.note, free < prefs().low && { color: '#ffb13d' }]}>
            Còn trống {free.toFixed(1)} GB, mỗi giờ ghi tốn khoảng {prefs().rec === 480 ? '0,5 GB' : prefs().rec === 720 ? '1 GB' : '1 đến 1,8 GB'}.{free < prefs().low ? ' Chỗ trống ít, chỉ nên ghi ngắn.' : ''}
          </Text>
          <Text style={st.note}>Khóa máy hay ra ngoài app vẫn ghi khi còn một kênh thường đang phát. Bản ghi chỉ để xem riêng.</Text>
        </>
      )}
      <Press label="Hủy" onPress={close} style={[st.cancel, prefs().glass && G.pill]}><Text style={{ fontSize: 15, fontWeight: '600', color: GREY }}>Hủy</Text></Press>
    </View>
  );
}

const st = StyleSheet.create({
  cancel: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#121314', marginTop: 2 },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  disc: { width: 12, height: 12, borderRadius: 6, backgroundColor: RED },
  ring2: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  disc2: { width: 10, height: 10, borderRadius: 5, backgroundColor: RED },
  stop: { width: 9, height: 9, borderRadius: 2, backgroundColor: RED },
  bar: { height: 46, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(229,83,75,0.12)' },
  t: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  btn: { height: 30, paddingHorizontal: 14, borderRadius: 15, justifyContent: 'center', backgroundColor: RED },
  two: { width: 38, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  row2: { height: ROW2, paddingLeft: 2, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#121314' },
  ear: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingLeft: 8 },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: 'rgba(255,255,255,0.09)' },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: '#1c1d1f' },
  msg: { color: GREY, paddingVertical: 12 },
  note: { fontSize: 12, lineHeight: 17, color: GREY },
});
