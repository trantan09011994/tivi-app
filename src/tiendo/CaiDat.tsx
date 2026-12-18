import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, Text } from '../ui';
import { checkConn, type Conn, DEF_REPO, type Prefs, setPrefs, usePrefs } from './api';
import { CHUNG, nameOf } from './DuAn';
import { s } from './TienDo';

// Cài đặt Tiến độ phim (4.4.7): 8 mục anh chọn.
// 1 mô hình + dự án mở sẵn · 2 kiểm tra kết nối · 3 tự lưu video · 4 file gốc / bản nhẹ khi 4G
// 5 tốc độ ảnh màn hình PC · 6 bỏ ghim, xóa lịch sử chat · 7 mã GitHub, dung lượng kho · 8 cỡ chữ chat
type Over = { pins: string[]; models: { id: string; name: string }[] };

async function pcGet<T>(c: Conn, path: string): Promise<T> {
  const r = await fetch(`${c.pc!.url}${path}`, { headers: { 'X-Key': c.pc!.key } });
  if (!r.ok) throw new Error(`PC báo lỗi ${r.status}`);
  return (await r.json()) as T;
}
async function pcCmd(c: Conn, cmd: Record<string, unknown>) {
  const r = await fetch(`${c.pc!.url}/lenh`, { method: 'POST', headers: { 'X-Key': c.pc!.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cmd, id: `${Date.now()}` }) });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; err?: string };
  if (!r.ok || !j.ok) throw new Error(j.err || `PC báo lỗi ${r.status}`);
}

function Seg<T extends string>({ items, value, pick }: { items: [T, string][]; value: T; pick: (v: T) => void }) {
  return (
    <View style={[s.tabs, G.pill]}>
      {items.map(([v, t]) => (
        <Press key={v} label={t} onPress={() => (tap(), pick(v))} style={[s.tab, value === v && { backgroundColor: C.text }]}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: value === v ? '#000' : C.grey, textAlign: 'center' }}>{t}</Text>
        </Press>
      ))}
    </View>
  );
}
const Head = ({ t }: { t: string }) => <Text style={[s.label, { marginTop: 14, marginLeft: 4 }]}>{t}</Text>;
const Hint = ({ t }: { t: string }) => <Text style={[s.meta, { fontSize: 12, marginLeft: 4 }]}>{t}</Text>;
function Row({ t, children, first }: { t: string; children?: React.ReactNode; first?: boolean }) {
  return (
    <View style={[st.row, !first && s.sep]}>
      <Text style={{ color: C.text, fontSize: 15, flex: 1 }}>{t}</Text>
      {children}
    </View>
  );
}

export function Settings({ shown, repo, token, conn, videos, close, save }: {
  shown: boolean; repo: string; token: string; conn: Conn | null; videos: string[]; close: () => void; save: (token: string | null, repo: string) => Promise<void>;
}) {
  const p = usePrefs();
  const [t, setT] = useState('');
  const [r, setR] = useState(repo);
  const [ov, setOv] = useState<Over | null>(null);
  const [chk, setChk] = useState<Awaited<ReturnType<typeof checkConn>> | 'dang' | null>(null);
  const [msg, setMsg] = useState('');
  const load = () => conn?.pc && pcGet<Over>(conn, '/duan').then(setOv).catch(() => setOv(null));
  useEffect(() => {
    if (!shown) return;
    setT('');
    setR(repo);
    setMsg('');
    setChk(null);
    load();
  }, [shown]);
  const test = async () => {
    setChk('dang');
    setChk(await checkConn(repo, token, conn?.pc ?? null));
  };
  const ms = (v: number | null) => (v == null ? 'không tới được' : v < 0 ? `lỗi ${-v}` : `${v} ms${v < 400 ? ' · nhanh' : v < 1500 ? ' · được' : ' · chậm'}`);
  const pins = ov?.pins ?? [];
  return (
    <Modal visible={shown} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#0b0c0d' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
          <Text style={[s.h2, { flex: 1 }]}>Cài đặt</Text>
          <Press label="Xong" onPress={close} style={[s.pill, G.pill]}><Text style={{ color: C.text, fontWeight: '700' }}>Xong</Text></Press>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 60, gap: 8 }} keyboardShouldPersistTaps="handled">
          {!!msg && <Text style={[s.meta, { color: C.accent }]}>{msg}</Text>}

          <Head t="CHAT DỰ ÁN" />
          <Text style={st.sub}>Mô hình mặc định</Text>
          <Seg<string> items={[['', 'Như lần trước'], ...((ov?.models ?? [{ id: 'claude-opus-5-5', name: 'Opus 5.5' }, { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5' }, { id: 'claude-haiku-5-5', name: 'Haiku 5.5' }, { id: 'claude-fable-5-2', name: 'Fable 5.2' }]).map((m) => [m.id, m.name.replace(' ', '\n')] as [string, string]))]} value={p.model} pick={(v) => setPrefs({ model: v })} />
          <Text style={st.sub}>Mở app lên là vào</Text>
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            {[['', 'Chung (mặc định)'], ['__last', 'Mục mở gần nhất'], ...pins.filter((x) => x !== CHUNG).map((x) => [x, nameOf(x)])].map(([v, name], i) => (
              <Press key={v || '_'} label={name} onPress={() => (tap(), setPrefs({ proj: v }))}>
                <Row t={name} first={i === 0}>{p.proj === v && <Text style={{ color: C.accent, fontSize: 17, fontWeight: '800' }}>✓</Text>}</Row>
              </Press>
            ))}
          </View>
          <Text style={st.sub}>Cỡ chữ trong chat</Text>
          <Seg<Prefs['font']> items={[['nho', 'Nhỏ'], ['vua', 'Vừa'], ['lon', 'Lớn']]} value={p.font} pick={(v) => setPrefs({ font: v })} />

          <Head t="XEM PHIM" />
          <Text style={st.sub}>Video</Text>
          <Seg<Prefs['video']> items={[['goc', 'Luôn file gốc'], ['nhe4g', 'Bản nhẹ khi 4G'], ['nhe', 'Luôn bản nhẹ']]} value={p.video} pick={(v) => setPrefs({ video: v })} />
          <Hint t="Bản nhẹ là bản 720p PC nén sẵn, đỡ tốn 4G. Ảnh bấm xem lớn vẫn là ảnh gốc khi nối thẳng PC." />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            <Row t="Tự lưu video mới vào Ảnh" first>
              <Switch value={p.autoSave} onValueChange={(v) => setPrefs(v ? { autoSave: true, savedVids: [...new Set([...p.savedVids, ...videos])] } : { autoSave: false })} trackColor={{ true: C.accent }} />
            </Row>
          </View>
          <Hint t="Video phim xuất ra sau lúc bật sẽ tự tải bản gốc về Ảnh khi app đang mở và nối thẳng PC." />
          <Text style={st.sub}>Ảnh màn hình PC</Text>
          <Seg<Prefs['screen']> items={[['live', 'Trực tiếp'], ['1m', '1 phút'], ['off', 'Tắt']]} value={p.screen} pick={(v) => setPrefs({ screen: v })} />

          <Head t="KẾT NỐI" />
          <View style={[s.card, G.card, { gap: 6 }]}>
            <Press label="Kiểm tra kết nối" onPress={test} style={[s.btn, G.pill, { minHeight: 42 }]}>
              {chk === 'dang' ? <ActivityIndicator color={C.grey} /> : <Text style={{ color: C.text, fontWeight: '700' }}>Kiểm tra kết nối</Text>}
            </Press>
            {!!chk && chk !== 'dang' && (
              <>
                <Text style={s.meta}>{`Nối thẳng PC: ${conn?.pc ? ms(chk.pc) : 'chưa có đường hầm (PC tắt, hoặc cửa sổ Tien do phim chưa chạy)'}`}</Text>
                <Text style={s.meta}>{`GitHub: ${ms(chk.github)}`}</Text>
                <Text style={s.meta}>{chk.pc != null && chk.pc > 0 ? 'Đang dùng: nối thẳng PC, ảnh và video gốc.' : 'Đang dùng: qua GitHub, bản nhẹ.'}</Text>
              </>
            )}
          </View>

          <Head t={`DỰ ÁN ĐÃ GHIM${conn?.pc ? '' : ' (cần nối thẳng PC)'}`} />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            {pins.map((x, i) => (
              <Row key={x} t={nameOf(x)} first={i === 0}>
                <Press label={`Xóa lịch sử ${x}`} onPress={() => Alert.alert(`Xóa lịch sử chat ${x}?`, 'Tin nhắn trong app sẽ mất, file trong dự án giữ nguyên.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: () => pcCmd(conn!, { type: 'clear', proj: x }).then(() => setMsg(`Đã xóa lịch sử ${x}.`)).catch((e) => setMsg(String(e.message))) }])} style={st.small}>
                  <Text style={{ color: C.red, fontSize: 13 }}>Xóa chat</Text>
                </Press>
                {x !== CHUNG && <Press label={`Bỏ ghim ${x}`} onPress={() => pcCmd(conn!, { type: 'pin', name: x, on: false }).then(load).catch((e) => setMsg(String(e.message)))} style={st.small}>
                  <Text style={{ color: C.grey, fontSize: 13 }}>Bỏ ghim</Text>
                </Press>}
              </Row>
            ))}
            {!pins.length && <Text style={[s.meta, { paddingVertical: 12 }]}>{conn?.pc ? 'Chưa ghim dự án nào.' : 'Mở khi PC đang chạy để xem.'}</Text>}
          </View>

          <Head t="GITHUB" />
          <Hint t="Mã chỉ có quyền vào kho phim-tiendo, lưu trong Keychain của máy, bắt đầu bằng github_pat_." />
          <TextInput value={t} onChangeText={setT} placeholder={token ? 'Đã lưu mã · dán mã mới để thay' : 'github_pat_...'} placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} secureTextEntry style={s.input} />
          <TextInput value={r} onChangeText={setR} placeholder={DEF_REPO} placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} style={s.input} />
          {!!chk && chk !== 'dang' && chk.sizeMB != null && <Hint t={`Kho đang dùng khoảng ${chk.sizeMB.toFixed(1)} MB (GitHub cho kho riêng tới vài GB).`} />}
          {(!chk || chk === 'dang') && <Hint t="Bấm Kiểm tra kết nối để xem dung lượng kho." />}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Press label="Lưu mã" onPress={() => save(t.trim() ? t : null, r).then(() => setMsg('Đã lưu.'))} style={[s.btn, { backgroundColor: C.accent, flex: 1 }]}>
              <Text style={{ color: '#000', fontWeight: '800', fontSize: 15 }}>Lưu</Text>
            </Press>
            <Press label="Xóa mã" onPress={() => Alert.alert('Xóa mã GitHub khỏi máy?', 'App sẽ không xem được tiến độ cho tới khi dán mã mới.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: () => save('', r).then(() => setMsg('Đã xóa mã.')) }])} style={[s.btn, G.pill, { flex: 1 }]}>
              <Text style={{ color: C.red, fontWeight: '700', fontSize: 15 }}>Xóa mã</Text>
            </Press>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingVertical: 6 },
  sub: { color: C.grey, fontSize: 13, marginLeft: 4, marginTop: 4 },
  small: { paddingHorizontal: 8, minHeight: 34, justifyContent: 'center' },
});
