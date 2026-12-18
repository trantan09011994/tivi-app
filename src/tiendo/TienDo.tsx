import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, KeyboardAvoidingView, Modal, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, EdgeBack, TiviBack } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, Text, thud } from '../ui';
import { CACHE, DEF_REPO, type Film, type Gate, getRepo, getToken, imgSource, loadStatus, send, setRepo, setToken, type Status } from './api';

// Ngăn "Tiến độ phim": xem PC đang dựng phim tới đâu (10 bước, ảnh thử, log, màn hình PC) và duyệt cổng A/B/C từ xa.
// Mở ngăn là xin PC "xem trực tiếp" 3 phút (ảnh màn hình mỗi ~10 s), giữ mở thì gia hạn mỗi 2,5 phút.
const POLL = 10_000;
const LIVE_EVERY = 150_000;
const TITLES: Record<string, string> = { gator: 'Cá sấu trong hồ bơi', flash: 'Lũ quét', turtle: 'Rùa qua đường', hotcar: 'Chó trong xe nóng', stray: 'Chó hoang', doghouse: 'Nhà chó', xmas: 'Giáng sinh' };
const GATE_NAME: Record<string, string> = { A: 'Kịch bản', B: 'Bối cảnh', C: 'Ảnh từng cảnh' };

const two = (n: number) => String(n).padStart(2, '0');
function ago(sec: number) {
  const s = Math.max(0, Math.round(Date.now() / 1000 - sec));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  const d = new Date(sec * 1000);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function TienDo({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [token, setTok] = useState<string | null | undefined>(undefined);
  const [repo, setRep] = useState(DEF_REPO);
  const [st, setSt] = useState<Status | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  const [view, setView] = useState<{ src: object; title: string } | null>(null);
  const [sent, setSent] = useState('');
  const lastLive = useRef(0);

  useEffect(() => {
    (async () => {
      const [t, r, c] = await Promise.all([getToken(), getRepo(), AsyncStorage.getItem(CACHE).catch(() => null)]);
      setRep(r);
      setTok(t);
      if (c) try { setSt(JSON.parse(c)); } catch {}
      if (!t) setSetup(true);
    })();
  }, []);

  const refresh = useCallback(async (pull = false) => {
    if (!token) return;
    if (pull) setBusy(true);
    try {
      if (Date.now() - lastLive.current > LIVE_EVERY) {
        lastLive.current = Date.now();
        send(repo, token, { type: 'live', secs: 180 }).catch(() => (lastLive.current = 0));
      }
      const s = await loadStatus(repo, token);
      setSt(s);
      setErr('');
      AsyncStorage.setItem(CACHE, JSON.stringify(s)).catch(() => {});
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }, [token, repo]);

  useEffect(() => {
    if (!token) return;
    refresh();
    const t = setInterval(() => AppState.currentState === 'active' && refresh(), POLL);
    const sub = AppState.addEventListener('change', (a) => a === 'active' && ((lastLive.current = 0), refresh()));
    return () => (clearInterval(t), sub.remove());
  }, [token, refresh]);

  const answer = async (film: string, gate: string, ok: boolean, note: string) => {
    if (!token) return;
    thud();
    await send(repo, token, { type: 'gate', film, gate, ok, note });
    setSent(`${ok ? 'Đã gửi Duyệt' : 'Đã gửi yêu cầu Sửa'} cổng ${gate}. PC nhận trong khoảng 10-20 giây.`);
    setTimeout(() => refresh(), 15_000);
  };

  const online = st && Date.now() / 1000 - st.at < 200;
  const src = (f: string) => imgSource(repo, token ?? '', f);
  const w = width - 32;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={s.top}>
        <TiviBack onBack={onBack} />
        <View style={{ flex: 1 }} />
        <Press label="Cài đặt Tiến độ" onPress={() => (tap(), setSetup(true))} style={s.gear}>
          <Text style={{ color: C.grey, fontSize: 15, fontWeight: '600' }}>Cài đặt</Text>
        </Press>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => ((lastLive.current = 0), refresh(true))} tintColor={C.grey} />}
      >
        <Text style={s.h1}>Tiến độ phim</Text>
        {token === undefined ? null : !token ? (
          <Text style={s.meta}>Chưa có mã GitHub. Bấm Cài đặt để dán mã.</Text>
        ) : !st ? (
          err ? <Text style={[s.meta, { color: C.red }]}>{err}</Text> : <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={[s.card, G.card, { gap: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[s.dot, { backgroundColor: online ? C.accent : C.red }]} />
                <Text style={s.b}>{online ? 'PC đang chạy' : 'PC không trả lời'}</Text>
                <Text style={s.meta}>{`· cập nhật ${ago(st.at)}`}</Text>
              </View>
              <Text style={s.meta}>
                {[st.pc.gpu && `GPU ${st.pc.gpu.use}% · ${(st.pc.gpu.mem / 1024).toFixed(1)}/${(st.pc.gpu.memTotal / 1024).toFixed(0)} GB · ${st.pc.gpu.temp}°C`, st.pc.blender != null && `${st.pc.blender} Blender`, st.pc.ffmpeg ? `${st.pc.ffmpeg} ffmpeg` : '', st.pc.diskFreeGB != null && `ổ trống ${st.pc.diskFreeGB} GB`].filter(Boolean).join(' · ')}
              </Text>
              {!!err && <Text style={[s.meta, { color: C.red }]}>{err}</Text>}
            </View>
            {!!sent && <Text style={[s.meta, { color: C.accent }]}>{sent}</Text>}
            {st.films.map((f) => <FilmCard key={f.id} f={f} w={w} src={src} open={(f2, title) => setView({ src: src(f2), title })} answer={answer} />)}
            {!st.films.length && <Text style={s.meta}>Chưa có phim nào đang làm trong 3 ngày qua.</Text>}
            {!!st.screen && (
              <View style={{ gap: 8 }}>
                <Text style={s.h2}>{`Màn hình PC · ${ago(st.screenAt)}`}</Text>
                <Press label="Xem màn hình PC" onPress={() => setView({ src: src(st.screen!), title: 'Màn hình PC' })}>
                  <Image source={src(st.screen)} style={{ width: w, height: w * 0.5625, borderRadius: 12, backgroundColor: C.card }} resizeMode="contain" />
                </Press>
                <Text style={s.meta}>{st.live ? 'Đang xem trực tiếp: ảnh mới khoảng mỗi 10 giây.' : 'Mở ngăn này là PC gửi ảnh nhanh hơn.'}</Text>
              </View>
            )}
            {!!st.events.length && (
              <View style={{ gap: 4 }}>
                <Text style={s.h2}>Đã gửi từ điện thoại</Text>
                {st.events.slice(-6).reverse().map((e, i) => <Text key={i} style={s.meta}>{`${ago(e.at)}: ${e.text}`}</Text>)}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <EdgeBack onBack={onBack} />
      <Viewer v={view} close={() => setView(null)} />
      <Setup
        shown={setup}
        repo={repo}
        hasToken={!!token}
        close={() => setSetup(false)}
        save={async (t, r) => {
          await setRepo(r);
          setRep(r || DEF_REPO);
          if (t) {
            await setToken(t);
            setTok(t.trim());
          }
          setSetup(false);
        }}
      />
    </View>
  );
}

function FilmCard({ f, w, src, open, answer }: { f: Film; w: number; src: (f: string) => object; open: (f: string, t: string) => void; answer: (film: string, gate: string, ok: boolean, note: string) => Promise<void> }) {
  const [more, setMore] = useState(false);
  const [doc, setDoc] = useState('');
  const done = f.steps.filter((x) => x.state === 'done').length;
  const wait = f.gates.find((g) => g.state === 'cho');
  return (
    <View style={[s.card, G.card, { gap: 12 }]}>
      <View>
        <Text style={s.h2}>{TITLES[f.id] ?? f.id}</Text>
        <Text style={s.meta}>{`${done}/10 bước · sửa lần cuối ${ago(f.updated)}`}</Text>
      </View>
      <View style={s.bar}><View style={{ width: `${done * 10}%`, height: '100%', backgroundColor: C.accent, borderRadius: 3 }} /></View>
      {wait && <GateBox f={f} g={wait} w={w} src={src} open={open} answer={answer} />}
      <View style={{ gap: 2 }}>
        {f.steps.map((x) => {
          const g = f.gates.find((y) => y.after === x.n);
          return (
            <View key={x.n} style={s.step}>
              <Text style={[s.ico, { color: x.state === 'done' ? C.accent : x.state === 'doing' ? '#f5c451' : C.dim }]}>{x.state === 'done' ? '✓' : x.state === 'doing' ? '●' : '○'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.stepT, x.state === 'todo' && { color: C.grey }]}>{`${x.n}. ${x.name}`}{g ? <Text style={{ color: g.state === 'cho' ? '#f5c451' : g.state === 'duyet' ? C.accent : g.state === 'sua' ? C.red : C.dim }}>{`  · cổng ${g.id}${g.state === 'cho' ? ' chờ duyệt' : g.state === 'duyet' ? ' đã duyệt' : g.state === 'sua' ? ' đang sửa' : ''}`}</Text> : null}</Text>
                {!!x.start && <Text style={s.meta}>{`${x.start}${x.end ? `–${x.end}` : ' → đang làm'}${x.min ? ` · ${x.min} phút` : ''}`}</Text>}
                {more && !!x.note && <Text style={s.note}>{x.note}</Text>}
              </View>
            </View>
          );
        })}
        <Press label="Chi tiết" onPress={() => setMore(!more)} style={{ paddingVertical: 6 }}>
          <Text style={{ color: C.accent, fontWeight: '600' }}>{more ? 'Thu gọn ghi chú' : 'Xem ghi chú từng bước'}</Text>
        </Press>
      </View>
      {!!f.images.length && (
        <View style={{ gap: 6 }}>
          <Text style={s.b}>Ảnh thử mới nhất</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {f.images.map((p) => (
              <Press key={p.f} label={p.name} onPress={() => open(p.f, p.name)} style={{ gap: 3 }}>
                <Image source={src(p.f) as never} style={{ width: 150, height: 150, borderRadius: 10, backgroundColor: C.line }} />
                <Text style={[s.meta, { width: 150 }]} numberOfLines={1}>{`${p.name} · ${ago(p.at)}`}</Text>
              </Press>
            ))}
          </ScrollView>
        </View>
      )}
      {f.logs.slice(0, 1).map((l) => (
        <View key={l.name} style={{ gap: 4 }}>
          <Text style={s.b}>{`Log ${l.name} · ${ago(l.at)}`}</Text>
          <View style={s.log}>
            {l.lines.slice(-10).map((t, i) => <Text key={i} style={s.mono} numberOfLines={2}>{t}</Text>)}
          </View>
        </View>
      ))}
      {!!f.docs.length && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {f.docs.map((d) => (
            <Press key={d.name} label={d.name} onPress={() => setDoc(doc === d.name ? '' : d.name)} style={[s.pill, G.pill, doc === d.name && G.sel]}>
              <Text style={{ color: C.text, fontSize: 13 }}>{d.name.replace(`${f.id}_`, '').replace('.md', '')}</Text>
            </Press>
          ))}
        </View>
      )}
      {!!doc && <Text style={s.mono}>{f.docs.find((d) => d.name === doc)?.text}</Text>}
    </View>
  );
}

function GateBox({ f, g, w, src, open, answer }: { f: Film; g: Gate; w: number; src: (f: string) => object; open: (f: string, t: string) => void; answer: (film: string, gate: string, ok: boolean, note: string) => Promise<void> }) {
  const [note, setNote] = useState('');
  const [fix, setFix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (ok: boolean) => {
    setBusy(true);
    setErr('');
    try {
      await answer(f.id, g.id, ok, note);
      setNote('');
      setFix(false);
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
  // Ảnh để duyệt: ảnh do quy trình gửi kèm, không có thì 4 ảnh thử mới nhất.
  const pics = g.images.length ? g.images : f.images.slice(0, 4).map((p) => p.f);
  return (
    <View style={s.gate}>
      <Text style={[s.b, { color: '#f5c451' }]}>{`Chờ anh duyệt cổng ${g.id}: ${GATE_NAME[g.id]}${g.since ? ` · từ ${g.since}` : ''}`}</Text>
      {!!g.text && <Text style={{ color: C.text, lineHeight: 20 }}>{g.text}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {pics.map((p) => (
          <Press key={p} label="Ảnh duyệt" onPress={() => open(p, `Cổng ${g.id}`)} style={{ width: Math.floor((w - 56 - 6) / 2) }}>
            <Image source={src(p) as never} resizeMode="contain" style={{ width: Math.floor((w - 56 - 6) / 2), height: Math.floor((w - 56 - 6) / 2), borderRadius: 8, backgroundColor: '#050506' }} />
          </Press>
        ))}
      </View>
      {(fix || !!note) && (
        <TextInput value={note} onChangeText={setNote} placeholder="Cần sửa gì? (cũng có thể ghi kèm khi duyệt)" placeholderTextColor={C.dim} multiline style={s.input} />
      )}
      {!!err && <Text style={[s.meta, { color: C.red }]}>{err}</Text>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Press label="Duyệt" onPress={() => !busy && go(true)} style={[s.btn, { backgroundColor: C.accent, flex: 1 }]}>
          {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontWeight: '800', fontSize: 16 }}>Duyệt</Text>}
        </Press>
        <Press label="Sửa" onPress={() => (fix && note.trim() ? !busy && go(false) : setFix(true))} style={[s.btn, G.pill, { flex: 1 }]}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>{fix && note.trim() ? 'Gửi yêu cầu sửa' : 'Sửa'}</Text>
        </Press>
      </View>
    </View>
  );
}

function Viewer({ v, close }: { v: { src: object; title: string } | null; close: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!v} animationType="fade" transparent onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <ScrollView maximumZoomScale={6} minimumZoomScale={1} centerContent contentContainerStyle={{ width, height, justifyContent: 'center' }} showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
          {v && <Image source={v.src as never} style={{ width, height }} resizeMode="contain" />}
        </ScrollView>
        <Press label="Đóng" onPress={close} style={[s.close, G.btn, { top: insets.top + 8 }]}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Đóng</Text>
        </Press>
      </View>
    </Modal>
  );
}

function Setup({ shown, repo, hasToken, close, save }: { shown: boolean; repo: string; hasToken: boolean; close: () => void; save: (t: string, r: string) => Promise<void> }) {
  const [t, setT] = useState('');
  const [r, setR] = useState(repo);
  useEffect(() => void (shown && (setT(''), setR(repo))), [shown, repo]);
  return (
    <Modal visible={shown} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#0b0c0d' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
          <Text style={s.h2}>Cài đặt Tiến độ phim</Text>
          <Text style={s.meta}>Mã GitHub chỉ có quyền vào kho phim-tiendo, lưu trong Keychain của máy. Mã bắt đầu bằng github_pat_.</Text>
          <Text style={s.b}>{hasToken ? 'Mã GitHub (đã lưu, dán mã mới để thay)' : 'Mã GitHub'}</Text>
          <TextInput value={t} onChangeText={setT} placeholder="github_pat_..." placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} secureTextEntry style={s.input} />
          <Text style={s.b}>Kho</Text>
          <TextInput value={r} onChangeText={setR} placeholder={DEF_REPO} placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} style={s.input} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Press label="Lưu" onPress={() => save(t, r)} style={[s.btn, { backgroundColor: C.accent, flex: 1 }]}>
              <Text style={{ color: '#000', fontWeight: '800', fontSize: 16 }}>Lưu</Text>
            </Press>
            <Press label="Đóng" onPress={close} style={[s.btn, G.pill, { flex: 1 }]}>
              <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>Đóng</Text>
            </Press>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  top: { height: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  gear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  h1: { fontSize: 32, fontWeight: '800' },
  h2: { fontSize: 19, fontWeight: '800' },
  b: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 13, color: C.grey, lineHeight: 18 },
  note: { fontSize: 12.5, color: C.grey, lineHeight: 17, marginTop: 2 },
  card: { borderRadius: 18, padding: 14 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  step: { flexDirection: 'row', gap: 10, paddingVertical: 5 },
  ico: { width: 18, fontSize: 15, fontWeight: '800', textAlign: 'center', marginTop: 1 },
  stepT: { fontSize: 15, fontWeight: '600' },
  gate: { borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,196,81,0.5)', backgroundColor: 'rgba(245,196,81,0.07)', padding: 12, gap: 10 },
  btn: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.05)', color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  log: { borderRadius: 10, backgroundColor: '#0a0b0c', padding: 8, gap: 1 },
  mono: { fontFamily: 'Menlo', fontSize: 10.5, color: '#b9c0c6', lineHeight: 14 },
  pill: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  close: { position: 'absolute', right: 14, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9 },
});
