// Bật PC từ xa, phần 6s: quét mã trên 15 Pro Max (trong app hoặc bằng Camera của máy), rồi chờ lệnh cả ngày lẫn đêm.
// Khóa chỉ nằm trong file riêng của phần gốc (modules/bat-pc), không vào nhật ký, không vào cài đặt chung.
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Modal, NativeSyntheticEvent, StyleProp, StyleSheet, Switch, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COMMIT } from './build';
import { Icon, Press, Text } from './ui';

type Info = { paired: boolean; on: boolean; build: string; mac: string; alive: boolean; up: boolean; wake: number; say: string };
type Native = {
  info(): Info;
  pair(k: string, mac: string, build: string): void;
  setOn(on: boolean, build: string): void;
  forget(): void;
  start(): number;
  askCamera(): Promise<boolean>;
};
const M = requireOptionalNativeModule<Native>('BatPc');
// Bản nào không kèm phần gốc thì ẩn hẳn mục Bật PC.
export const hasBatPc = !!M;
type ScanProps = { style?: StyleProp<ViewStyle>; onCode: (e: NativeSyntheticEvent<{ text: string }>) => void };
const Scan = M ? requireNativeView<ScanProps>('BatPc') : null;
const GREY = '#8a8f94';
const GREEN = '#6cc49b';
const AMBER = '#d9b25f';
const RED = '#e5534b';

export const readCode = (s: string) => {
  const m = /^xemtivi:\/\/batpc\/?\?(.*)$/i.exec(s.trim());
  if (!m) return null;
  const q = Object.fromEntries(m[1].split('&').map((x) => x.split('=') as [string, string]));
  if (q.v !== '1' || !/^[0-9a-f]{64}$/i.test(q.k ?? '') || !/^[0-9a-f]{12}$/i.test(q.mac ?? '')) return null;
  return { k: q.k.toLowerCase(), mac: q.mac.toUpperCase() };
};

// Mở app là bảo đảm phần chờ đang chạy (sau khi khởi động lại máy phải mở app một lần).
let err = 0;
function ensure() {
  if (!M) return;
  try {
    const i = M.info();
    if (!i.paired || !i.on) return;
    if (i.build !== COMMIT) M.setOn(true, COMMIT); // app vừa cập nhật: bản chờ cũ tự thoát, mở bản mới
    else if (i.alive) return;
    err = M.start();
  } catch {
    err = -9;
  }
}

export const batPcSub = () => {
  const i = M?.info();
  return !i?.paired ? 'Chưa ghép' : !i.on ? 'Đã ghép · đang tắt' : i.up ? 'Đã ghép · đang chờ lệnh' : 'Đã ghép · đang nối';
};

let show: () => void = () => {};
export const openBatPc = () => show();

export function BatPc() {
  const [open, setOpen] = useState(false);
  const [scan, setScan] = useState(false);
  const [i, setI] = useState<Info | null>(null);
  const [slow, setSlow] = useState(false);
  const asked = useRef(false);
  const insets = useSafeAreaInsets();
  show = () => setOpen(true);
  const load = () => M && setI(M.info());

  const code = (s: string) => {
    if (asked.current) return;
    const c = readCode(s);
    if (!c) return Alert.alert('Không phải mã ghép', 'Mở app Xem Tivi trên 15 Pro Max, vào Tiến độ phim, bấm Bật PC rồi quét mã ở đó.');
    asked.current = true;
    const no = () => void (asked.current = false);
    Alert.alert('Ghép với máy này?', `iPhone 6s này sẽ chờ lệnh để bật PC có địa chỉ ${c.mac.replace(/(..)(?=.)/g, '$1:')}.${i?.paired ? ' Mã ghép cũ hết tác dụng.' : ''}`, [
      { text: 'Thôi', style: 'cancel', onPress: no },
      {
        text: 'Ghép',
        onPress: () => {
          no();
          try {
            M?.pair(c.k, c.mac, COMMIT);
            err = M?.start() ?? 0;
          } catch {
            Alert.alert('Chưa ghép được', 'Không lưu được mã vào máy. Thử quét lại.');
          }
          setScan(false);
          load();
        },
      },
    ]);
  };
  const last = useRef(code);
  last.current = code;

  useEffect(() => {
    if (!M) return;
    ensure();
    const link = (u: string | null) => {
      if (!u || !/^xemtivi:\/\/batpc/i.test(u)) return;
      load();
      setOpen(true);
      setTimeout(() => last.current(u), 600); // chờ bảng trượt lên xong mới hỏi
    };
    void Linking.getInitialURL().then(link);
    const a = Linking.addEventListener('url', (e) => link(e.url));
    const b = AppState.addEventListener('change', (s) => s === 'active' && ensure());
    return () => (a.remove(), b.remove());
  }, []);
  useEffect(() => {
    if (!open) return setScan(false);
    load();
    const t = setInterval(load, 1000);
    return () => clearInterval(t);
  }, [open]);
  const bad = !!i?.paired && i.on && !i.up;
  useEffect(() => {
    setSlow(false);
    if (!bad || !open) return;
    const t = setTimeout(() => setSlow(true), 20000);
    return () => clearTimeout(t);
  }, [bad, open]);

  const cam = async () => {
    if (await M?.askCamera()) return setScan(true);
    Alert.alert('Chưa cho dùng máy ảnh', 'Mở Cài đặt của iPhone, cho Xem Tivi dùng Máy ảnh. Hoặc quét bằng app Camera.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Mở Cài đặt', onPress: () => void Linking.openSettings() }]);
  };
  const forget = () =>
    Alert.alert('Gỡ ghép?', '6s sẽ không bật được PC nữa cho tới khi quét mã mới.', [
      { text: 'Thôi', style: 'cancel' },
      { text: 'Gỡ ghép', style: 'destructive', onPress: () => (M?.forget(), load()) },
    ]);
  const flip = (on: boolean) => {
    M?.setOn(on, COMMIT);
    if (on) err = M?.start() ?? 0;
    load();
  };
  const [word, color] = !i?.on ? ['Đang tắt', GREY] : i.up ? ['Đang chờ lệnh', GREEN] : err ? ['Máy không cho chạy nền', RED] : slow ? [i.alive ? 'Mất mạng, đang nối lại' : 'Phần chờ chưa chạy', RED] : ['Đang nối…', AMBER];
  return (
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 44 }}>
          <Text style={{ flex: 1, fontSize: 18, fontWeight: '800' }}>Bật PC từ xa</Text>
          <Press label="Đóng" onPress={() => setOpen(false)} style={st.x}><Text style={{ fontSize: 16 }}>✕</Text></Press>
        </View>
        {!M ? (
          <Text style={st.note}>Bản này chưa có phần chờ lệnh.</Text>
        ) : scan && Scan ? (
          <View style={{ flex: 1, gap: 12, paddingTop: 8 }}>
            <Scan style={{ flex: 1, borderRadius: 18, overflow: 'hidden' }} onCode={(e) => code(e.nativeEvent.text)} />
            <Text style={[st.note, { textAlign: 'center' }]}>Đưa máy ảnh vào mã trên 15 Pro Max</Text>
            <Press label="Thôi quét" onPress={() => setScan(false)} style={[st.big, { backgroundColor: '#26282b' }]}><Text style={st.bigT}>Thôi</Text></Press>
          </View>
        ) : i?.paired ? (
          <View style={{ gap: 14, paddingTop: 8 }}>
            <View style={st.card}>
              <Line name="Ghép" word="Đã ghép" color={GREEN} />
              <Line name="Trạng thái" word={word} color={color} />
              <Line name="Lần bật gần nhất" word={i.wake ? new Date(i.wake * 1000).toLocaleString('vi-VN') : 'Chưa có'} color="#eceef0" />
              <View style={st.line}>
                <Text style={{ flex: 1, fontSize: 15 }}>Chờ lệnh</Text>
                <Switch accessibilityLabel="Chờ lệnh" value={i.on} onValueChange={flip} trackColor={{ true: GREEN, false: '#3a3c40' }} thumbColor="#fff" ios_backgroundColor="#3a3c40" />
              </View>
            </View>
            {i.on && !!err && <Text style={[st.note, { color: AMBER }]}>{`iPhone chặn phần chờ (mã ${err}). App phải được cài bằng TrollStore.`}</Text>}
            {i.on && !!i.say && !i.up && <Text style={[st.note, { color: AMBER }]}>{i.say}</Text>}
            <Text style={st.note}>Cắm sạc và để 6s nối Wi-Fi nhà. Tắt màn hình hay thoát app vẫn chờ lệnh. Khởi động lại 6s thì mở app này một lần.</Text>
            {slow && <Press label="Mở lại phần chờ" onPress={() => (setSlow(false), (err = M.start()))} style={st.big}><Text style={st.bigT}>Mở lại phần chờ</Text></Press>}
            <Press label="Ghép lại" onPress={() => void cam()} style={[st.big, { backgroundColor: '#26282b' }]}><Text style={st.bigT}>Quét mã khác</Text></Press>
            <Press label="Gỡ ghép" onPress={forget} style={{ alignSelf: 'center', padding: 10 }}><Text style={{ color: RED, fontSize: 14 }}>Gỡ ghép</Text></Press>
          </View>
        ) : (
          <View style={{ gap: 14, paddingTop: 8 }}>
            <Text style={st.note}>Trên 15 Pro Max: mở Xem Tivi, vào Tiến độ phim, bấm Bật PC để hiện mã. Rồi quét bằng nút dưới đây, hoặc bằng app Camera của 6s.</Text>
            <Press label="Quét mã ghép" onPress={() => void cam()} style={st.big}><Icon name="check" size={18} /><Text style={st.bigT}>Quét mã ghép</Text></Press>
          </View>
        )}
      </View>
    </Modal>
  );
}

const Line = ({ name, word, color }: { name: string; word: string; color: string }) => (
  <View style={[st.line, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#2c2e31' }]}>
    <Text style={{ flex: 1, fontSize: 15 }}>{name}</Text>
    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color, marginRight: 8 }} />
    <Text style={{ fontSize: 15, fontWeight: '800', color }}>{word}</Text>
  </View>
);

const st = StyleSheet.create({
  x: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#26282b' },
  note: { fontSize: 13.5, lineHeight: 20, color: GREY },
  card: { backgroundColor: '#17181a', borderRadius: 16, paddingHorizontal: 14 },
  line: { minHeight: 50, flexDirection: 'row', alignItems: 'center' },
  big: { height: 50, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2f6b4f' },
  bigT: { fontSize: 16, fontWeight: '800' },
});
