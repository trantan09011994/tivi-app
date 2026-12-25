import * as FS from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Keyboard, Modal, PanResponder, ScrollView, ScrollViewInstance, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KbView } from './kb';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, Text, thud } from '../ui';
import { type Conn, FONT, getPrefs, type Pic, setPrefs, usePrefs } from './api';
import { Md } from './md';
import { ago, clock, type Open, s } from './TienDo';

// Chat dự án: chat với Claude Code chạy trên PC, trong một thư mục đã ghim của E:\5 Github.
// PC: E:\5 Github\tiendo\du_an.py. Chỉ đi thẳng tới PC (đường hầm), không qua GitHub.
// 4.4.7: bố cục như app chat trên iPhone: ngăn dự án vuốt từ mép trái ra, khung nhập luôn ở đáy,
// chọn mô hình ngay trong khung nhập, chữ trả lời chạy dần (PC gửi `partial`, app hỏi lại mỗi 0.7 giây).
type Model = { id: string; name: string };
type Over = { pins: string[]; all: string[]; models: Model[]; model: string; last: Record<string, { at: number; text: string; running: boolean }> };
type DMsg = { id: string; at: number; from: 'anh' | 'claude' | 'he'; text: string; files?: string[]; model?: string; steps?: string[]; secs?: number };
type Thread = { msgs: DMsg[]; running: boolean; progress: string[]; started: number | null; partial?: string; queued?: number; session?: string | null };
type Att = { uri: string; name: string; kind: 'image' | 'video'; size?: number };

async function get<T>(c: Conn, path: string): Promise<T> {
  if (!c.pc) throw new Error('Chưa nối thẳng được PC');
  const r = await fetch(`${c.pc.url}${path}`, { headers: { 'X-Key': c.pc.key, 'Cache-Control': 'no-cache' } });
  if (!r.ok) throw new Error(`PC báo lỗi ${r.status}`);
  return (await r.json()) as T;
}
async function post(c: Conn, cmd: Record<string, unknown>) {
  if (!c.pc) throw new Error('Chưa nối thẳng được PC');
  const r = await fetch(`${c.pc.url}/lenh`, { method: 'POST', headers: { 'X-Key': c.pc.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cmd, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }) });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; err?: string };
  if (!r.ok || !j.ok) throw new Error(j.err || `PC báo lỗi ${r.status}`);
}
const fileSrc = (c: Conn, proj: string, rel: string) => ({ uri: `${c.pc!.url}/f2?proj=${encodeURIComponent(proj)}&p=${encodeURIComponent(rel)}&k=${encodeURIComponent(c.pc!.key)}` });
// Mục "Chung": Claude làm trong cả E:\5 Github, chat ngay không cần chọn dự án
export const CHUNG = '_chung';
export const nameOf = (p: string) => (p === CHUNG ? 'Chung' : p);
const HUES = ['#c98a2b', '#3d7bd9', '#8e5bd6', '#2e9e7a', '#d0566b', '#5a8f3c', '#b86f2e'];
const hue = (p: string) => HUES[[...p].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

// 4.4.8: đây là khung chính của ngăn "Claude" (như app Claude trên iPhone): mở lên là vào thẳng cuộc chat,
// ngăn bên trái có Phim đang dựng, Dự án, Cài đặt và nút về Tivi. Màn phim do TienDo.tsx vẽ (filmView).
export type FilmItem = { id: string; title: string; done: number; wait: string | null };
export function DuAn({ conn, open, films, filmView, settings, onBack }: {
  conn: Conn; open: Open; films: FilmItem[]; filmView: (id: string, menu: () => void) => React.ReactNode; settings: () => void; onBack: () => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const [ov, setOv] = useState<Over | null>(null);
  const [err, setErr] = useState('');
  const [cur, setCur] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const DW = Math.min(330, width * 0.84);
  const x = useRef(new Animated.Value(-DW)).current;
  const load = useCallback(async () => {
    if (!conn.pc) return;
    try {
      const o = await get<Over>(conn, '/duan');
      // Cài đặt: mô hình mặc định
      const m = getPrefs().model;
      setOv(m && o.models.some((y) => y.id === m) ? { ...o, model: m } : o);
      setErr('');
    } catch (e) {
      setErr(String((e as Error).message || e));
    }
  }, [conn]);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);
  const slide = (on: boolean) => {
    if (on) load(); // mở danh sách thì lấy tin mới nhất của từng dự án
    setDrawer(on);
    Animated.spring(x, { toValue: on ? 0 : -DW, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  };
  // mở sẵn: theo Cài đặt, không thì mục mở gần nhất (dự án hoặc phim), không thì dự án ghim đầu, không thì phim đầu.
  // Phim ghi là "film:<id>".
  const valid = (p: string) => (p.startsWith('film:') ? films.some((f) => `film:${f.id}` === p) : !!ov?.pins.includes(p));
  useEffect(() => {
    if (cur && valid(cur)) return;
    if (conn.pc && !ov) return; // chờ danh sách dự án
    // mặc định mở mục Chung như app Claude (mở lên là chat); Cài đặt có thể chọn dự án khác hoặc mục mở gần nhất
    const first = prefs.proj === '__last' ? prefs.lastProj : prefs.proj || CHUNG;
    const want = [first, CHUNG, ...(ov?.pins ?? []), ...films.map((f) => `film:${f.id}`)].find((p) => p && valid(p)) ?? null;
    setCur(want);
  }, [ov?.pins.join('|'), films.map((f) => f.id).join('|'), !!conn.pc]);
  const choose = (p: string) => {
    tap();
    setCur(p);
    setPrefs({ lastProj: p });
    slide(false);
  };
  // vuốt từ mép trái ra ngăn dự án; vuốt ngăn sang trái để đóng
  const edge = useRef(
    PanResponder.create({
      // dải mép trái chỉ rộng 22pt: nhận luôn từ lúc chạm, để cử chỉ không bị khung tin nhắn giành mất
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => g.dx > 8 && Math.abs(g.dy) < Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, -DW + g.dx)),
      onPanResponderRelease: (_, g) => slide(g.dx > DW / 3 || g.vx > 0.5),
      onPanResponderTerminate: () => slide(false),
    }),
  ).current;
  const back = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dx < -8 && Math.abs(g.dy) < Math.abs(g.dx),
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, g.dx)),
      onPanResponderRelease: (_, g) => slide(!(g.dx < -DW / 3 || g.vx < -0.5)),
      onPanResponderTerminate: () => slide(true),
    }),
  ).current;
  const item = (p: string) => {
    const l = ov?.last[p];
    const on = p === cur;
    return (
      <Press key={p} label={`Mở ${p}`} onPress={() => choose(p)} style={[st.item, on && { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
        <View style={[st.av, { backgroundColor: p === CHUNG ? '#d97757' : hue(p) }]}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{p === CHUNG ? '✦' : p.slice(0, 1).toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: C.text, fontSize: 15, fontWeight: on ? '700' : '500', flex: 1 }} numberOfLines={1}>{nameOf(p)}</Text>
            {l?.running ? <Text style={{ color: C.accent, fontSize: 11, fontWeight: '700' }}>● đang làm</Text> : !!l?.at && <Text style={{ color: C.dim, fontSize: 11 }}>{ago(l.at).replace(' trước', '')}</Text>}
          </View>
          <Text style={{ color: C.grey, fontSize: 12.5 }} numberOfLines={1}>{l?.text || 'Chưa có tin nhắn'}</Text>
        </View>
      </Press>
    );
  };
  const shade = x.interpolate({ inputRange: [-DW, 0], outputRange: [0, 0.55], extrapolate: 'clamp' });
  return (
    <View style={{ flex: 1 }}>
      {cur?.startsWith('film:') ? (
        filmView(cur.slice(5), () => slide(true))
      ) : ov && cur && conn.pc ? (
        <Room key={cur} conn={conn} proj={cur} ov={ov} setOv={setOv} menu={() => slide(true)} open={open} font={FONT[prefs.font]} />
      ) : (
        <View style={{ flex: 1 }}>
          <Head menu={() => slide(true)} title="Claude" />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
            {!conn.pc ? (
              <Text style={[s.meta, { textAlign: 'center' }]}>Chat cần nối thẳng tới PC. PC đang tắt, hoặc cửa sổ "Tien do phim" trên PC chưa chạy. Phim đang dựng vẫn xem được qua GitHub ở danh sách bên trái.</Text>
            ) : err ? <Text style={[s.meta, { color: C.red, textAlign: 'center' }]}>{err}</Text> : !ov ? <ActivityIndicator color={C.grey} /> : (
              <Press label="Mở danh sách" onPress={() => slide(true)} style={[s.btn, G.pill]}><Text style={{ color: C.text, fontWeight: '700' }}>☰ Chọn dự án</Text></Press>
            )}
          </View>
        </View>
      )}
      <View {...edge.panHandlers} style={st.edge} />
      <Animated.View pointerEvents={drawer ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: shade }]}>
        <Press label="Đóng danh sách" onPress={() => slide(false)} style={{ flex: 1 }}><View /></Press>
      </Animated.View>
      <Animated.View {...back.panHandlers} style={[st.drawer, { width: DW, transform: [{ translateX: x }] }]}>
        <ScrollView contentContainerStyle={{ padding: 14, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 20, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Text style={[s.h1, { fontSize: 26, flex: 1 }]}>Claude</Text>
            <Press label="Về Tivi" onPress={() => (slide(false), onBack())} style={[s.pill, G.pill]}>
              <Text style={{ color: C.text, fontSize: 13, fontWeight: '600' }}>‹ Tivi</Text>
            </Press>
          </View>
          {conn.pc && item(CHUNG)}
          {!!films.length && <Text style={[s.label, { marginTop: 12, marginLeft: 4 }]}>PHIM ĐANG DỰNG</Text>}
          {films.map((f) => {
            const on = cur === `film:${f.id}`;
            return (
              <Press key={f.id} label={`Mở phim ${f.title}`} onPress={() => choose(`film:${f.id}`)} style={[st.item, on && { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
                <View style={[st.av, { backgroundColor: '#2a2b2e' }]}><Text style={{ fontSize: 15 }}>🎬</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: on ? '700' : '500' }} numberOfLines={1}>{f.title}</Text>
                  <Text style={{ color: f.wait ? '#f5c451' : C.grey, fontSize: 12.5 }} numberOfLines={1}>{f.wait ? `Chờ anh duyệt cổng ${f.wait}` : `${f.done}/10 bước`}</Text>
                </View>
                {!!f.wait && <View style={[st.dot, { backgroundColor: '#f5c451' }]} />}
              </Press>
            );
          })}
          <Text style={[s.label, { marginTop: 12, marginLeft: 4 }]}>DỰ ÁN</Text>
          {!conn.pc && <Text style={[s.meta, { fontSize: 12.5, paddingHorizontal: 4 }]}>Cần nối thẳng PC để chat.</Text>}
          {ov?.pins.filter((p) => p !== CHUNG).map(item)}
          {!!ov && !ov.pins.length && <Text style={[s.meta, { paddingVertical: 8 }]}>Chưa ghim dự án nào.</Text>}
          <Press label="Ghim dự án" onPress={() => (tap(), setPick(true))} style={[st.item, { marginTop: 4 }]}>
            <View style={[st.av, { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' }]}><Text style={{ color: C.text, fontSize: 18 }}>+</Text></View>
            <Text style={{ color: C.text, fontSize: 15 }}>Ghim dự án</Text>
          </Press>
          <Press label="Cài đặt" onPress={() => (slide(false), settings())} style={[st.item, { marginTop: 10 }]}>
            <View style={[st.av, { backgroundColor: '#2a2b2e' }]}><Text style={{ color: C.text, fontSize: 16 }}>⚙︎</Text></View>
            <Text style={{ color: C.text, fontSize: 15 }}>Cài đặt</Text>
          </Press>
          <View style={{ marginTop: 18, gap: 4, paddingHorizontal: 4 }}>
            <Text style={s.label}>CLAUDE TRÊN PC ĐƯỢC LÀM</Text>
            <Text style={[s.meta, { fontSize: 12 }]}>Đọc, sửa file và chạy lệnh trong thư mục dự án đang mở.</Text>
            <Text style={[s.label, { marginTop: 6 }]}>CHỈ LÀM KHI ANH GHI RÕ</Text>
            <Text style={[s.meta, { fontSize: 12 }]}>Đẩy lên GitHub, build .ipa, xóa file ngoài dự án, gửi hay đăng ra ngoài, việc tốn tiền (ElevenLabs, Higgsfield).</Text>
          </View>
        </ScrollView>
      </Animated.View>
      <Pins shown={pick} ov={ov} close={() => setPick(false)} toggle={async (name, on) => { await post(conn, { type: 'pin', name, on }); await load(); }} />
    </View>
  );
}

function Pins({ shown, ov, close, toggle }: { shown: boolean; ov: Over | null; close: () => void; toggle: (n: string, on: boolean) => Promise<void> }) {
  return (
    <Modal visible={shown} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#0b0c0d' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
          <Text style={[s.h2, { flex: 1 }]}>Dự án trong E:\5 Github</Text>
          <Press label="Xong" onPress={close} style={[s.pill, G.pill]}><Text style={{ color: C.text, fontWeight: '700' }}>Xong</Text></Press>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 6 }}>
          {ov?.all.map((n) => {
            const on = ov.pins.includes(n);
            return (
              <Press key={n} label={n} onPress={() => (tap(), toggle(n, !on))} style={[s.vrow, G.pill, on && G.on]}>
                <Text style={{ fontSize: 17, color: on ? C.accent : C.dim }}>{on ? '★' : '☆'}</Text>
                <Text style={{ color: C.text, flex: 1 }}>{n}</Text>
              </Press>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const IDEAS = ['Tóm tắt dự án này đang làm gì', 'Có lỗi hay việc dở dang nào không?', 'Liệt kê thay đổi gần đây'];
const IDEAS_CHUNG = ['Dự án nào sửa gần đây nhất?', 'PC đang chạy những gì, GPU bận không?', 'Còn trống bao nhiêu ổ đĩa?'];

function Room({ conn, proj, ov, setOv, menu, open, font }: { conn: Conn; proj: string; ov: Over; setOv: (o: Over) => void; menu: () => void; open: Open; font: number }) {
  const insets = useSafeAreaInsets();
  const [th, setTh] = useState<Thread | null>(null);
  const [text, setText] = useState('');
  const [atts, setAtts] = useState<Att[]>([]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [models, setModels] = useState(false);
  const sv = useRef<ScrollViewInstance>(null);
  // bàn phím bật lên thì kéo tin cuối lên ngay trên khung nhập
  useEffect(() => {
    const k = Keyboard.addListener('keyboardDidShow', () => sv.current?.scrollToEnd({ animated: true }));
    return () => k.remove();
  }, []);
  const load = useCallback(async () => {
    try {
      setTh(await get<Thread>(conn, `/duan/thread?p=${encodeURIComponent(proj)}`));
      setErr('');
    } catch (e) {
      setErr(String((e as Error).message || e));
    }
  }, [conn, proj]);
  useEffect(() => {
    load();
    // đang làm: hỏi lại mỗi 0.7 giây để chữ chạy dần; rảnh: 5 giây
    const t = setInterval(load, th?.running ? 700 : 5000);
    return () => clearInterval(t);
  }, [load, th?.running]);
  const model = ov.models.find((m) => m.id === ov.model) ?? ov.models[0];
  const attach = async () => {
    try {
      // ảnh, video giữ nguyên bản gốc (gửi thẳng tệp tới PC)
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 6, quality: 1, exif: false, videoExportPreset: ImagePicker.VideoExportPreset.Passthrough });
      if (r.canceled) return;
      setAtts((a) => [...a, ...r.assets.map((y) => ({ uri: y.uri, name: y.fileName || (y.type === 'video' ? 'video.mp4' : 'anh.jpg'), kind: (y.type === 'video' ? 'video' : 'image') as Att['kind'], size: y.fileSize }))].slice(0, 6));
    } catch (e) {
      setErr(String((e as Error).message || e));
    }
  };
  const go = async (say?: string) => {
    const words = (say ?? text).trim();
    if ((!words && !atts.length) || busy) return; // Claude đang làm thì tin vào hàng chờ trên PC
    thud();
    setErr('');
    try {
      const files: string[] = [];
      for (let i = 0; i < atts.length; i++) {
        setBusy(`Đang gửi tệp ${i + 1}/${atts.length}…`);
        const a = atts[i];
        const r = await FS.uploadAsync(`${conn.pc!.url}/up?proj=${encodeURIComponent(proj)}&name=${encodeURIComponent(a.name)}`, a.uri, {
          httpMethod: 'POST',
          uploadType: FS.FileSystemUploadType.BINARY_CONTENT,
          headers: { 'X-Key': conn.pc!.key, 'Content-Type': 'application/octet-stream' },
        });
        const j = JSON.parse(r.body || '{}') as { ok?: boolean; path?: string; err?: string };
        if (!j.ok || !j.path) throw new Error(j.err || 'Gửi tệp hỏng');
        files.push(j.path);
      }
      setBusy('Đang gửi…');
      await post(conn, { type: 'ask', proj, model: model.id, text: words, files });
      setText('');
      setAtts([]);
      await load();
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy('');
    }
  };
  const stop = () => post(conn, { type: 'stop', proj }).then(load).catch((e) => setErr(String(e.message)));
  const can = (!!text.trim() || !!atts.length) && !busy;
  const msgs = th?.msgs ?? [];
  return (
    <KbView bottom={insets.bottom}>
      <Head menu={menu} title={nameOf(proj)} sub={th?.running ? 'đang làm' : undefined} right={
        <View style={{ flexDirection: 'row' }}>
        {/* mở đúng cuộc chat này trong cửa sổ Claude Code trên PC để gõ tiếp ở đó */}
        <Press label="Mở trên PC" onPress={() => { tap(); if (!th?.session) return setErr('Cuộc chat chưa có tin nào để mở trên PC.'); post(conn, { type: 'open_pc', proj }).then(() => setErr('Đã mở cuộc chat này trên PC.')).catch((e) => setErr(String(e.message))); }} style={st.hbtn}>
          <Text style={{ color: C.text, fontSize: 18 }}>🖥︎</Text>
        </Press>
        <Press label="Cuộc trò chuyện mới" onPress={async () => { tap(); await post(conn, { type: 'new', proj }).catch((e) => setErr(String(e.message))); load(); }} style={st.hbtn}>
          <Text style={{ color: C.text, fontSize: 19 }}>✎</Text>
        </Press>
        </View>
      } />
      <ScrollView ref={sv} onContentSizeChange={() => sv.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 16, paddingLeft: 20, gap: 18, flexGrow: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {!th ? <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} /> : msgs.map((m) => <Bubble key={m.id} m={m} conn={conn} proj={proj} open={open} font={font} />)}
        {th && !msgs.filter((m) => m.from !== 'he').length && !th.running && (
          <View style={{ flex: 1, justifyContent: 'center', gap: 10, paddingVertical: 30 }}>
            <Text style={{ color: C.text, fontSize: 24, fontWeight: '600', textAlign: 'center' }}>{proj === CHUNG ? 'Hôm nay làm gì?' : `Làm gì với ${proj}?`}</Text>
            <Text style={[s.meta, { textAlign: 'center', marginBottom: 8 }]}>{proj === CHUNG ? 'Claude trên PC làm được trong mọi thư mục ở E:\\5 Github.' : 'Claude trên PC đọc, sửa file và chạy lệnh trong thư mục này.'}</Text>
            {(proj === CHUNG ? IDEAS_CHUNG : IDEAS).map((q) => (
              <Press key={q} label={q} onPress={() => go(q)} style={[st.idea, G.pill]}>
                <Text style={{ color: C.text, fontSize: 14 }}>{q}</Text>
              </Press>
            ))}
          </View>
        )}
        {th?.running && (
          <View style={{ gap: 8 }}>
            {th.progress.slice(-4).map((p, i, a) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {i === a.length - 1 ? <ActivityIndicator size="small" color={C.grey} /> : <Text style={{ color: C.dim, width: 20, textAlign: 'center' }}>✓</Text>}
                <Text style={{ color: C.grey, fontSize: 13, flex: 1 }} numberOfLines={1}>{p}</Text>
              </View>
            ))}
            {!!th.partial && <Md text={th.partial} font={font} tail={<Text style={{ color: C.accent }}> ▍</Text>} />}
            <Text style={{ color: C.dim, fontSize: 11.5 }}>{`${th.started ? `${Math.max(0, Math.round(Date.now() / 1000 - th.started))} giây` : ''}${th.queued ? ` · ${th.queued} tin đang chờ, làm xong việc này sẽ làm tiếp` : ''}`}</Text>
          </View>
        )}
      </ScrollView>
      {!!err && <Text style={[s.meta, { color: C.red, paddingHorizontal: 18 }]}>{err}</Text>}
      {!!busy && <Text style={[s.meta, { paddingHorizontal: 18 }]}>{busy}</Text>}
      <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: insets.bottom + 6 }}>
        {models && (
          <View style={[st.menu, G.card]}>
            {ov.models.map((m) => (
              <Press key={m.id} label={m.name} onPress={async () => { tap(); setModels(false); setOv({ ...ov, model: m.id }); await post(conn, { type: 'model', model: m.id }).catch(() => {}); }} style={st.mrow}>
                <Text style={{ color: C.text, fontSize: 15, flex: 1 }}>{m.name}</Text>
                <Text style={{ color: C.grey, fontSize: 12 }}>{m.id.includes('opus') ? 'mạnh nhất' : m.id.includes('sonnet') ? 'cân bằng' : m.id.includes('haiku') ? 'nhanh, nhẹ' : 'thử nghiệm'}</Text>
                <Text style={{ color: C.accent, width: 22, textAlign: 'right', fontWeight: '800' }}>{m.id === ov.model ? '✓' : ''}</Text>
              </Press>
            ))}
          </View>
        )}
        <View style={s.composer}>
          {!!atts.length && (
            <ScrollView horizontal contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
              {atts.map((a, i) => (
                <Press key={a.uri} label="Bỏ tệp" onPress={() => setAtts((y) => y.filter((_, j) => j !== i))}>
                  {a.kind === 'image' ? <Image source={{ uri: a.uri }} style={{ width: 56, height: 56, borderRadius: 10 }} /> : (
                    <View style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: C.text, fontSize: 16 }}>▶</Text>
                      {!!a.size && <Text style={{ color: C.grey, fontSize: 10 }}>{`${Math.round(a.size / 2 ** 20)} MB`}</Text>}
                    </View>
                  )}
                  <View style={s.x}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>×</Text></View>
                </Press>
              ))}
            </ScrollView>
          )}
          <TextInput value={text} onChangeText={setText} placeholder={proj === CHUNG ? 'Nhắn Claude…' : `Nhắn Claude trong ${proj}…`} placeholderTextColor={C.dim} multiline style={s.cin} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Press label="Đính ảnh hoặc video" onPress={attach} style={s.cbtn}>
              <Text style={{ color: C.text, fontSize: 22, marginTop: -2 }}>+</Text>
            </Press>
            <View style={{ flex: 1 }} />
            <Press label="Chọn mô hình" onPress={() => (tap(), setModels(!models))} style={st.model}>
              <Text style={{ color: C.grey, fontSize: 13 }}>{`${model?.name} ⌄`}</Text>
            </Press>
            {th?.running && !can ? (
              <Press label="Dừng" onPress={stop} style={[s.send, { backgroundColor: C.text }]}>
                <View style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: '#000' }} />
              </Press>
            ) : (
              <Press label="Gửi" onPress={() => go()} style={[s.send, { backgroundColor: can ? C.accent : 'rgba(255,255,255,0.12)' }]}>
                {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: can ? '#000' : C.dim, fontSize: 17, fontWeight: '800' }}>↑</Text>}
              </Press>
            )}
          </View>
        </View>
      </View>
    </KbView>
  );
}

function Bubble({ m, conn, proj, open, font }: { m: DMsg; conn: Conn; proj: string; open: Open; font: number }) {
  const [more, setMore] = useState(false);
  if (m.from === 'he') return <Text style={[s.meta, { textAlign: 'center', fontSize: 12 }]}>{`${m.text} · ${clock(m.at)}`}</Text>;
  const mine = m.from === 'anh';
  const pics = (m.files ?? []).filter((f) => /\.(jpe?g|png|heic|webp)$/i.test(f));
  const vids = (m.files ?? []).filter((f) => !pics.includes(f));
  const asPics: Pic[] = pics.map((f) => ({ f: fileSrc(conn, proj, f).uri, name: f.split('/').pop() ?? f, at: m.at }));
  const files = (
    <>
      {!!pics.length && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: mine ? 'flex-end' : 'flex-start' }}>
          {pics.map((f, i) => (
            <Press key={f} label="Ảnh đã gửi" onPress={() => open(asPics, i)}>
              <Image source={fileSrc(conn, proj, f)} style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: C.line }} />
            </Press>
          ))}
        </View>
      )}
      {vids.map((f) => <Text key={f} style={{ color: C.grey, fontSize: 12.5, textAlign: mine ? 'right' : 'left' }}>{`▶ ${f.split('/').pop()}`}</Text>)}
    </>
  );
  if (mine)
    return (
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        {files}
        {!!m.text && (
          <View style={[s.mine, { maxWidth: '85%' }]}>
            <Text selectable style={{ color: C.text, fontSize: font, lineHeight: font * 1.4 }}>{m.text}</Text>
          </View>
        )}
      </View>
    );
  return (
    <View style={{ gap: 6 }}>
      {files}
      {!!m.text && <Md text={m.text} font={font} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ color: C.dim, fontSize: 11.5 }}>{`${clock(m.at)}${m.secs ? ` · ${m.secs} giây` : ''}`}</Text>
        {!!m.steps?.length && (
          <Press label="Các bước" onPress={() => setMore(!more)}>
            <Text style={{ color: C.grey, fontSize: 11.5 }}>{`${more ? 'Ẩn' : 'Xem'} ${m.steps.length} bước`}</Text>
          </Press>
        )}
      </View>
      {more && m.steps?.map((y, i) => <Text key={i} style={[s.meta, { fontSize: 12 }]} numberOfLines={1}>{`✓ ${y}`}</Text>)}
    </View>
  );
}

// Thanh đầu như app Claude: ☰ bên trái, tên ở giữa, nút bên phải
export function Head({ menu, title, sub, right }: { menu: () => void; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <View style={st.head}>
      <Press label="Danh sách" onPress={() => (tap(), menu())} style={st.hbtn}>
        <Text style={{ color: C.text, fontSize: 20 }}>☰</Text>
      </Press>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={{ color: C.accent, fontSize: 11.5 }} numberOfLines={1}>{sub}</Text>}
      </View>
      {right ?? <View style={st.hbtn} />}
    </View>
  );
}

const st = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4 },
  edge: { position: 'absolute', left: 0, top: 50, bottom: 120, width: 22 },
  drawer: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#121314', borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: 'rgba(255,255,255,0.14)' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 8 },
  av: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 46, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.1)' },
  hbtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  idea: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 },
  model: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  menu: { borderRadius: 16, paddingVertical: 4, marginBottom: 8 },
  mrow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 44 },
});
