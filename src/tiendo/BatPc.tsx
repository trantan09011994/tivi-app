// 4.7.4: nút Bật PC (anh dặn 23/12: "làm 1 nút Bật Pc"). Hiện khi app không nối được PC; bấm mở bảng nhỏ:
// hỏi 6s còn sống không, gửi lệnh đánh thức, theo dõi tới khi nối lại được PC thật. Chưa ghép 6s thì chỉ cách ghép bằng mã QR.
import qrcode from 'qrcode-generator';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { derive, getK, getMac, listen, newId, newK, NtfyBusy, nowS, post, qrLink, saveK, sign, type Msg } from './wolkey';
import { AM, Text } from './fs';

// Dải nhỏ hiện trên trang Tiến độ phim khi mất nối PC.
export function BatPcNut({ online }: { online: boolean }) {
  const [open, setOpen] = useState(false);
  if (online && !open) return null;
  return (
    <>
      {!online && (
        <Press label="Bật PC từ xa" onPress={() => (tap(), setOpen(true))} style={[st.strip, G.pill]}>
          <Nguon color={C.red} />
          <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: C.text }} numberOfLines={1}>PC đang tắt hay mất mạng</Text>
          <View style={st.btn}><Text style={st.btnT}>Bật PC</Text></View>
        </Press>
      )}
      <BatPcBang open={open} online={online} close={() => setOpen(false)} />
    </>
  );
}

type Trang = { k: string | null; mac: string | null };
export function BatPcBang({ open, online, close }: { open: boolean; online: boolean; close: () => void }) {
  const [tr, setTr] = useState<Trang | null>(null);
  const [ghep, setGhep] = useState(false);
  useEffect(() => {
    if (!open) return;
    setGhep(false);
    void Promise.all([getK(), getMac()]).then(([k, mac]) => setTr({ k, mac }));
  }, [open]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={st.dim} onPress={close} />
      <View style={st.box}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: C.text }}>Bật PC từ xa</Text>
          <Press label="Đóng" onPress={() => (tap(), close())} style={st.x}><Text style={{ fontSize: 15, color: C.grey }}>✕</Text></Press>
        </View>
        {!tr ? null : ghep || !tr.k ? (
          <Ghep tr={tr} done={(k) => (setTr({ ...tr, k }), setGhep(false))} first={!tr.k} />
        ) : (
          <Danh k={tr.k} online={online} reGhep={() => setGhep(true)} />
        )}
      </View>
    </Modal>
  );
}

// Màn ghép: tạo khóa mới, hiện mã QR để iPhone 6s quét bằng app Camera.
function Ghep({ tr, done, first }: { tr: Trang; done: (k: string) => void; first: boolean }) {
  const [k] = useState(newK);
  if (!tr.mac)
    return <Text style={st.note}>Chưa biết địa chỉ card mạng của PC. Mở trang này một lần lúc PC đang bật và nối được, app sẽ tự nhớ, rồi ghép iPhone 6s.</Text>;
  return (
    <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>
      <Text style={st.note}>{first ? 'Chưa ghép iPhone 6s. ' : 'Ghép lại: mã cũ hết tác dụng khi 6s quét mã này. '}Trên iPhone 6s ở nhà, mở app Camera quét mã dưới đây, bấm đồng ý trong app Tivi 6s. 6s cần nối Wi-Fi cùng nhà với PC và nên cắm sạc.</Text>
      {k && (
        <View style={st.qr}>
          <Qr text={qrLink(k, tr.mac)} size={220} />
        </View>
      )}
      <Text style={[st.note, { color: AM }]}>Đừng chụp hay gửi mã này cho ai: ai có mã là bật được PC.</Text>
      {k && (
        <Press label="Đã quét xong" onPress={() => (tap(), void saveK(k).then(() => done(k)))} style={[st.big, { backgroundColor: C.accent }]}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: '#05130c' }}>Đã quét xong</Text>
        </Press>
      )}
    </ScrollView>
  );
}

const Nguon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0" stroke={color} strokeWidth={2.2} strokeLinecap="round" fill="none" />
  </Svg>
);

function Qr({ text, size }: { text: string; size: number }) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return (
    <Svg width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`}>
      <Path d={`M-2 -2h${n + 4}v${n + 4}h-${n + 4}z`} fill="#fff" />
      <Path d={d} fill="#000" />
    </Svg>
  );
}

type Viec = { id: string; m: Msg; at: number; lan: number; sent?: number; kq?: string };
// Màn chính: hỏi 6s (ping), bấm Bật PC (wake), theo dõi kết quả.
function Danh({ k, online, reGhep }: { k: string; online: boolean; reGhep: () => void }) {
  const K = useRef(derive(k)).current;
  const [song, setSong] = useState<string>('Đang hỏi iPhone 6s…');
  const [v, setV] = useState<Viec | null>(null);
  const [, setT] = useState(0);
  const ping = useRef('');
  const vr = useRef<Viec | null>(null);
  vr.current = v;
  useEffect(() => {
    const stop = listen(
      K.bao,
      K.ky,
      (m) => {
        if (m.t === 'pong' && m.id === ping.current) {
          const bat = /bat=(\d+)/.exec(m.x)?.[1];
          const chg = /chg=1/.test(m.x);
          setSong(`6s sẵn sàng${bat ? ` · pin ${bat}%${chg ? ', đang sạc' : ''}` : ''}`);
        } else if ((m.t === 'sent' || m.t === 'err') && vr.current && m.id === vr.current.id && !vr.current.kq)
          setV({ ...vr.current, kq: m.t === 'sent' ? 'sent' : `err:${m.x}`, sent: Date.now() });
      },
      () => {
        ping.current = newId();
        post(K.lenh, sign(K.ky, 'ping', ping.current, nowS())).catch((e) => setSong(e instanceof NtfyBusy ? 'Trạm tin đang bận, thử lại sau 1 phút' : 'Không gửi được, kiểm tra mạng'));
        setTimeout(() => setSong((x) => (x.startsWith('Đang hỏi') ? '6s chưa trả lời. Nếu chưa ghép hay 6s chưa mở app Tivi 6s thì bấm Ghép lại.' : x)), 10000);
      },
      () => {},
    );
    const t = setInterval(() => setT((x) => x + 1), 1000);
    return () => (stop(), clearInterval(t));
  }, []);
  // Gửi lại đúng bản tin cũ sau 15 giây chưa có kết quả, tối đa 2 lần.
  useEffect(() => {
    if (!v || v.kq || v.lan >= 3) return;
    const t = setTimeout(() => {
      const x = vr.current;
      if (!x || x.kq) return;
      post(K.lenh, x.m).catch(() => {});
      setV({ ...x, lan: x.lan + 1 });
    }, 15000);
    return () => clearTimeout(t);
  }, [v?.lan, v?.kq]);
  const bam = () => {
    tap();
    const id = newId();
    const m = sign(K.ky, 'wake', id, nowS());
    setV({ id, m, at: Date.now(), lan: 1 });
    post(K.lenh, m).catch((e) => setV((x) => (x && x.id === id ? { ...x, kq: e instanceof NtfyBusy ? 'err:busy' : 'err:net' } : x)));
  };
  const now = Date.now();
  let chu = '';
  let mau = C.grey;
  if (v) {
    if (online) (chu = 'PC đã lên'), (mau = C.accent);
    else if (v.kq === 'sent') {
      if (now - (v.sent ?? now) > 180000) (chu = 'Đã gửi nhưng PC chưa lên. Nếu hôm trước tắt hẳn, PC có thể đang ở màn nhập PIN.'), (mau = AM);
      else chu = '6s đã gửi, đang chờ PC…';
    } else if (v.kq?.startsWith('err:')) {
      const x = v.kq.slice(4);
      chu = x === 'wifi' ? '6s mất Wi-Fi' : x === 'send' ? '6s không gửi được' : x === 'busy' ? 'Trạm tin đang bận, thử lại sau 1 phút' : 'Máy này không gửi được, kiểm tra mạng';
      mau = C.red;
    } else if (now - v.at > 45000) (chu = '6s không trả lời'), (mau = C.red);
    else chu = 'Đang gửi lệnh…';
  }
  const doi = !!v && !v.kq && now - v.at < 45000 && !online;
  return (
    <View style={{ gap: 10 }}>
      <View style={[st.row, G.pill]}>
        <View style={[st.dot, { backgroundColor: song.startsWith('6s sẵn') ? C.accent : song.startsWith('Đang') ? C.grey : AM }]} />
        <Text style={{ flex: 1, fontSize: 13.5, color: C.text }} numberOfLines={2}>{song}</Text>
      </View>
      <Press label="Bật PC" onPress={doi || online ? () => {} : bam} style={[st.big, { backgroundColor: doi || online ? C.line : C.accent, flexDirection: 'row', gap: 8 }]}>
        {!doi && !online && <Nguon color="#05130c" />}
        <Text style={{ fontSize: 16, fontWeight: '800', color: doi || online ? C.grey : '#05130c' }}>{doi ? 'Đang gửi…' : online ? 'PC đang chạy' : 'Bật PC'}</Text>
      </Press>
      {!!chu && <Text style={{ fontSize: 13.5, fontWeight: '700', color: mau, textAlign: 'center' }}>{chu}</Text>}
      <Text style={st.note}>iPhone 6s ở nhà nhận lệnh và đánh thức PC qua Wi-Fi. "6s đã gửi" chưa có nghĩa là PC đã lên; app chỉ báo "PC đã lên" khi nối lại được PC.</Text>
      <Press label="Ghép lại iPhone 6s" onPress={() => (tap(), reGhep())} style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 10 }}>
        <Text style={{ fontSize: 13, color: C.grey, textDecorationLine: 'underline' }}>Ghép lại iPhone 6s</Text>
      </Press>
    </View>
  );
}

const st = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: 'rgba(229,83,75,0.5)' },
  btn: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: C.accent, justifyContent: 'center' },
  btnT: { fontSize: 13, fontWeight: '800', color: '#05130c' },
  dim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' },
  box: { position: 'absolute', left: 16, right: 16, top: '18%', maxHeight: '74%', backgroundColor: C.card, borderRadius: 20, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: '#2c2e31' },
  x: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.line },
  note: { fontSize: 12.5, color: C.grey, lineHeight: 18 },
  qr: { alignSelf: 'center', padding: 8, borderRadius: 12, backgroundColor: '#fff' },
  big: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
