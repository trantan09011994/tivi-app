import * as FS from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, ScrollView, ScrollViewInstance, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, Text, thud } from '../ui';
import { StyleSheet } from 'react-native';
import { type Conn, type Pic, send } from './api';
import { ago, clock, type Open, s } from './TienDo';

// Chat dự án (4.4.6): chat với Claude Code chạy trên PC, trong một thư mục đã ghim của E:\5 Github.
// PC: E:\5 Github\tiendo\du_an.py. Chỉ đi thẳng tới PC (đường hầm), không qua GitHub.
type Model = { id: string; name: string };
type Over = { pins: string[]; all: string[]; models: Model[]; model: string; last: Record<string, { at: number; text: string; running: boolean }> };
type DMsg = { id: string; at: number; from: 'anh' | 'claude' | 'he'; text: string; files?: string[]; model?: string; steps?: string[]; secs?: number };
type Thread = { msgs: DMsg[]; running: boolean; progress: string[]; started: number | null };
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

export function DuAn({ conn, open }: { conn: Conn; open: Open }) {
  const [ov, setOv] = useState<Over | null>(null);
  const [err, setErr] = useState('');
  const [cur, setCur] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const load = useCallback(async () => {
    try {
      setOv(await get<Over>(conn, '/duan'));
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
  if (!conn.pc) return <Text style={[s.meta, { padding: 16 }]}>Chat dự án cần nối thẳng tới PC. PC đang tắt, hoặc đường hầm chưa chạy (cửa sổ "Tien do phim" trên PC).</Text>;
  if (cur && ov) return <Room conn={conn} proj={cur} ov={ov} setOv={setOv} back={() => (setCur(null), load())} open={open} />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 12 }}>
      {!!err && <Text style={[s.meta, { color: C.red }]}>{err}</Text>}
      {!ov ? <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} /> : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[s.label, { flex: 1 }]}>{`DỰ ÁN ĐÃ GHIM · ${ov.pins.length}`}</Text>
            <Press label="Ghim dự án" onPress={() => (tap(), setPick(true))} style={{ minHeight: 32, justifyContent: 'center' }}>
              <Text style={{ color: C.accent, fontWeight: '700', fontSize: 14 }}>+ Ghim thêm</Text>
            </Press>
          </View>
          <View style={[s.card, G.card, { paddingVertical: 4 }]}>
            {ov.pins.map((p, i) => {
              const l = ov.last[p];
              return (
                <Press key={p} label={`Mở ${p}`} onPress={() => (tap(), setCur(p))} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }, i > 0 && s.sep]}>
                  <View style={[du.av, { backgroundColor: hue(p) }]}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{p.slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[s.b, { flex: 1 }]} numberOfLines={1}>{p}</Text>
                      {l?.running ? <Text style={{ color: C.accent, fontSize: 12, fontWeight: '700' }}>● đang làm</Text> : !!l?.at && <Text style={[s.meta, { fontSize: 12 }]}>{ago(l.at)}</Text>}
                    </View>
                    <Text style={[s.meta, { fontSize: 13 }]} numberOfLines={1}>{l?.text || 'Chưa có tin nhắn'}</Text>
                  </View>
                  <Text style={{ color: C.dim, fontSize: 20 }}>›</Text>
                </Press>
              );
            })}
            {!ov.pins.length && <Text style={[s.meta, { paddingVertical: 14, textAlign: 'center' }]}>Chưa ghim dự án nào. Bấm "+ Ghim thêm".</Text>}
          </View>
          <View style={[s.card, G.card, { gap: 6 }]}>
            <Text style={s.label}>CLAUDE TRÊN PC ĐƯỢC LÀM</Text>
            <Text style={[s.meta, { fontSize: 12.5 }]}>✓ Đọc, sửa file và chạy lệnh trong thư mục dự án đã chọn.</Text>
            <Text style={[s.label, { marginTop: 4 }]}>CHỈ LÀM KHI ANH GHI RÕ</Text>
            <Text style={[s.meta, { fontSize: 12.5 }]}>✕ Đẩy lên GitHub, build .ipa, xóa file ngoài dự án, gửi hay đăng ra ngoài, việc tốn tiền (ElevenLabs, Higgsfield).</Text>
          </View>
        </>
      )}
      <Pins shown={pick} ov={ov} close={() => setPick(false)} toggle={async (name, on) => { await post(conn, { type: 'pin', name, on }); await load(); }} />
    </ScrollView>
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

function Room({ conn, proj, ov, setOv, back, open }: { conn: Conn; proj: string; ov: Over; setOv: (o: Over) => void; back: () => void; open: Open }) {
  const insets = useSafeAreaInsets();
  const [th, setTh] = useState<Thread | null>(null);
  const [text, setText] = useState('');
  const [atts, setAtts] = useState<Att[]>([]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [models, setModels] = useState(false);
  const sv = useRef<ScrollViewInstance>(null);
  const load = useCallback(async () => {
    try {
      setTh(await get<Thread>(conn, `/duan/thread?p=${encodeURIComponent(proj)}`));
    } catch (e) {
      setErr(String((e as Error).message || e));
    }
  }, [conn, proj]);
  useEffect(() => {
    load();
    const t = setInterval(load, th?.running ? 2000 : 6000);
    return () => clearInterval(t);
  }, [load, th?.running]);
  const model = ov.models.find((m) => m.id === ov.model) ?? ov.models[0];
  const attach = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 6, quality: 0.9, exif: false, videoExportPreset: ImagePicker.VideoExportPreset.Passthrough });
      if (r.canceled) return;
      setAtts((a) => [...a, ...r.assets.map((x) => ({ uri: x.uri, name: x.fileName || (x.type === 'video' ? 'video.mp4' : 'anh.jpg'), kind: (x.type === 'video' ? 'video' : 'image') as Att['kind'], size: x.fileSize }))].slice(0, 6));
    } catch (e) {
      setErr(String((e as Error).message || e));
    }
  };
  const go = async () => {
    if ((!text.trim() && !atts.length) || busy) return;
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
      await post(conn, { type: 'ask', proj, model: model.id, text: text.trim(), files });
      setText('');
      setAtts([]);
      await load();
      setTimeout(() => sv.current?.scrollToEnd({ animated: true }), 300);
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy('');
    }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={insets.top + 44}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8, paddingBottom: 6 }}>
        <Press label="Về danh sách dự án" onPress={back} style={{ minHeight: 40, justifyContent: 'center' }}>
          <Text style={{ color: C.accent, fontWeight: '700', fontSize: 15 }}>‹ Dự án</Text>
        </Press>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.b} numberOfLines={1}>{proj}</Text>
          <Press label="Chọn mô hình" onPress={() => (tap(), setModels(!models))}>
            <Text style={{ color: C.grey, fontSize: 12 }}>{`${model?.name} ▾`}</Text>
          </Press>
        </View>
        <Press label="Cuộc mới" onPress={async () => { await post(conn, { type: 'new', proj }).catch((e) => setErr(String(e.message))); load(); }} style={{ minHeight: 40, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' }}>
          <Text style={{ color: C.accent, fontSize: 14, fontWeight: '700' }}>Cuộc mới</Text>
        </Press>
      </View>
      {models && (
        <View style={[s.tabs, G.pill, { marginHorizontal: 16, marginBottom: 6 }]}>
          {ov.models.map((m) => (
            <Press key={m.id} label={m.name} onPress={async () => { setModels(false); setOv({ ...ov, model: m.id }); await post(conn, { type: 'model', id: m.id }).catch(() => {}); }} style={[s.tab, m.id === ov.model && { backgroundColor: C.text }]}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: m.id === ov.model ? '#000' : C.grey }}>{m.name.replace(' ', '\n')}</Text>
            </Press>
          ))}
        </View>
      )}
      <View style={[s.sep, { marginHorizontal: 16 }]} />
      <ScrollView ref={sv} onContentSizeChange={() => sv.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
        {!th ? <ActivityIndicator color={C.grey} /> : th.msgs.map((m) => <Bubble key={m.id} m={m} conn={conn} proj={proj} open={open} />)}
        {th && !th.msgs.length && <Text style={s.meta}>{`Nhắn để Claude bắt đầu làm việc trong ${proj}. Có thể đính ảnh hoặc video.`}</Text>}
        {th?.running && (
          <View style={[s.card, G.card, { gap: 6 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator size="small" color={C.accent} />
              <Text style={[s.b, { flex: 1 }]}>{`Claude đang làm${th.started ? ` · ${Math.max(0, Math.round(Date.now() / 1000 - th.started))} giây` : ''}`}</Text>
              <Press label="Dừng" onPress={() => post(conn, { type: 'stop', proj }).then(load).catch((e) => setErr(String(e.message)))} style={[s.pill, { backgroundColor: C.red }]}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Dừng</Text>
              </Press>
            </View>
            {th.progress.slice(-6).map((p, i) => <Text key={i} style={s.meta} numberOfLines={1}>{`• ${p}`}</Text>)}
          </View>
        )}
      </ScrollView>
      {!!err && <Text style={[s.meta, { color: C.red, paddingHorizontal: 16 }]}>{err}</Text>}
      {!!atts.length && (
        <ScrollView horizontal contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingBottom: 6 }}>
          {atts.map((a, i) => (
            <Press key={a.uri} label="Bỏ tệp" onPress={() => setAtts((x) => x.filter((_, j) => j !== i))}>
              {a.kind === 'image' ? <Image source={{ uri: a.uri }} style={{ width: 60, height: 60, borderRadius: 8 }} /> : (
                <View style={{ width: 60, height: 60, borderRadius: 8, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: C.text, fontSize: 18 }}>▶</Text>
                  {!!a.size && <Text style={{ color: C.grey, fontSize: 10 }}>{`${Math.round(a.size / 2 ** 20)} MB`}</Text>}
                </View>
              )}
              <View style={s.x}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>×</Text></View>
            </Press>
          ))}
        </ScrollView>
      )}
      <View style={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 8, gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <Press label="Đính ảnh hoặc video" onPress={attach} style={[s.round, G.pill]}>
            <Text style={{ color: C.text, fontSize: 22, marginTop: -2 }}>+</Text>
          </Press>
          <TextInput value={text} onChangeText={setText} placeholder={`Nhắn Claude làm trong ${proj}…`} placeholderTextColor={C.dim} multiline style={[s.input, { flex: 1, minHeight: 44, maxHeight: 140 }]} />
          <Press label="Gửi" onPress={go} style={[s.round, { backgroundColor: (text.trim() || atts.length) && !th?.running ? C.accent : C.line }]}>
            {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontSize: 18, fontWeight: '800' }}>↑</Text>}
          </Press>
        </View>
        {!!busy && <Text style={s.meta}>{busy}</Text>}
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ m, conn, proj, open }: { m: DMsg; conn: Conn; proj: string; open: Open }) {
  const [more, setMore] = useState(false);
  if (m.from === 'he') return <Text style={[s.meta, { textAlign: 'center' }]}>{`— ${m.text} ${clock(m.at)} —`}</Text>;
  const mine = m.from === 'anh';
  const pics = (m.files ?? []).filter((f) => /\.(jpe?g|png|heic|webp)$/i.test(f));
  const vids = (m.files ?? []).filter((f) => !pics.includes(f));
  const asPics: Pic[] = pics.map((f) => ({ f, name: f.split('/').pop() ?? f, at: m.at }));
  return (
    <View style={[s.bub, mine ? s.mine : s.theirs, { maxWidth: '92%' }]}>
      {!!m.text && <Text selectable style={{ color: mine ? '#04140c' : C.text, lineHeight: 21, fontSize: 15 }}>{m.text}</Text>}
      {!!pics.length && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {pics.map((f, i) => (
            <Press key={f} label="Ảnh đã gửi" onPress={() => open(asPics.map((p) => ({ ...p, f: fileSrc(conn, proj, p.f).uri, p: undefined })), i)}>
              <Image source={fileSrc(conn, proj, f)} style={{ width: 76, height: 76, borderRadius: 8, backgroundColor: C.line }} />
            </Press>
          ))}
        </View>
      )}
      {vids.map((f) => <Text key={f} style={{ color: mine ? '#04140c' : C.grey, fontSize: 12.5 }}>{`▶ ${f.split('/').pop()}`}</Text>)}
      {!!m.steps?.length && (
        <Press label="Các bước" onPress={() => setMore(!more)}>
          <Text style={{ color: C.accent, fontSize: 12.5 }}>{`${more ? 'Ẩn' : 'Xem'} ${m.steps.length} bước đã làm${m.secs ? ` · ${m.secs} giây` : ''}`}</Text>
          {more && m.steps.map((x, i) => <Text key={i} style={[s.meta, { fontSize: 12 }]} numberOfLines={1}>{`• ${x}`}</Text>)}
        </Press>
      )}
      <Text style={{ fontSize: 11, color: mine ? 'rgba(4,20,12,0.6)' : C.dim }}>{`${mine ? 'Anh' : 'Claude'} · ${clock(m.at)}`}</Text>
    </View>
  );
}

const HUES = ['#c98a2b', '#3d7bd9', '#8e5bd6', '#2e9e7a', '#d0566b', '#5a8f3c', '#b86f2e'];
const hue = (p: string) => HUES[[...p].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
const du = StyleSheet.create({ av: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' } });
