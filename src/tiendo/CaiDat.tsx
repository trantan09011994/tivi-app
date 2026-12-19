import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Modal, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { basePx, Text } from './fs';
import { checkConn, type Conn, DEF_REPO, type Prefs, type Status, setPrefs, usePrefs } from './api';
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

export function Settings({ shown, repo, token, conn, bao, cmd, videos, close, save }: {
  shown: boolean; repo: string; token: string; conn: Conn | null; bao?: Status['bao']; cmd: (c: Record<string, unknown>, done: string) => Promise<void>; videos: string[]; close: () => void; save: (token: string | null, repo: string) => Promise<void>;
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
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 60, gap: 8 }} keyboardShouldPersistTaps="handled">
          {!!msg && <Text style={[s.meta, { color: C.accent }]}>{msg}</Text>}

          <Head t="CHỮ" />
          <Text style={st.sub}>Cỡ chữ (cả ngăn Claude)</Text>
          <View style={[s.card, G.card, { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8, gap: 8 }]}>
            <Press label="Chữ nhỏ hơn" onPress={() => (tap(), setPrefs({ fontPx: Math.max(12, basePx(p) - 1) }))} style={st.step}>
              <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>A−</Text>
            </Press>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>{`${basePx(p)}`}</Text>
              <Text style={[s.meta, { fontSize: 11 }]}>cỡ chữ, từ 12 tới 26</Text>
            </View>
            <Press label="Chữ to hơn" onPress={() => (tap(), setPrefs({ fontPx: Math.min(26, basePx(p) + 1) }))} style={st.step}>
              <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>A+</Text>
            </Press>
          </View>
          <Seg<Prefs['font']> items={[['nho', 'Nhỏ 14'], ['vua', 'Vừa 16'], ['lon', 'Lớn 18'], ['rlon', 'Rất lớn 21']]} value={p.fontPx == null ? p.font : ('' as Prefs['font'])} pick={(v) => setPrefs({ font: v, fontPx: undefined })} />

          <Head t="THÔNG BÁO" />
          <Bao bao={bao} cmd={cmd} />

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

/** 4.5.7: báo về điện thoại. App cài bằng Apple ID miễn phí không được nhận thông báo đẩy, nên đi nhờ app ntfy trên App Store. */
function Bao({ bao, cmd }: { bao?: Status['bao']; cmd: (c: Record<string, unknown>, done: string) => Promise<void> }) {
  const [want, setWant] = useState<boolean | null>(null); // vừa gạt, chờ PC báo lại
  const [m, setM] = useState('');
  useEffect(() => setWant(null), [bao?.on]);
  const on = want ?? !!bao?.on;
  const run = (c: Record<string, unknown>, done: string) => { setM(''); cmd(c, done).then(() => setM(done)).catch((e) => (setWant(null), setM(String((e as Error).message || e)))); };
  const B = ({ t, go }: { t: string; go: () => void }) => (
    <Press label={t} onPress={() => (tap(), go())} style={[s.btn, G.pill, { minHeight: 44 }]}><Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }}>{t}</Text></Press>
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={[s.card, G.card, { paddingVertical: 2 }]}>
        <Row t="Báo khi chờ duyệt, lỗi, xong phim" first>
          <Switch value={on} disabled={!bao} onValueChange={(v) => (setWant(v), run({ type: 'bao', on: v }, v ? 'Đã bật trên PC.' : 'Đã tắt trên PC.'))} trackColor={{ true: C.accent }} />
        </Row>
      </View>
      <Hint t="Tin đi qua app ntfy (miễn phí, có trên App Store) và máy chủ ntfy.sh, chỉ gồm tên phim và việc cần làm. Tên kênh là chuỗi ngẫu nhiên, đừng đưa cho ai." />
      {on && !!bao?.topic && (
        <>
          <B t="1. Cài app ntfy" go={() => void Linking.openURL('https://apps.apple.com/app/id1625396347').catch(() => setM('Không mở được App Store.'))} />
          <B t="2. Chép tên kênh" go={() => void Clipboard.setStringAsync(bao.topic).then(() => setM('Đã chép. Mở ntfy, bấm dấu +, dán vào ô tên kênh rồi bấm Subscribe.'))} />
          <B t="3. Gửi thử" go={() => run({ type: 'bao', test: true }, 'Đã gửi thử, điện thoại sẽ báo trong ít giây.')} />
          {!!bao.err && <Text style={[s.meta, { color: C.red }]}>{`Gửi chưa được: ${bao.err}`}</Text>}
        </>
      )}
      {!!m && <Text style={[s.meta, { color: C.accent }]}>{m}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  step: { width: 54, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingVertical: 6 },
  sub: { color: C.grey, fontSize: 13, marginLeft: 4, marginTop: 4 },
  small: { paddingHorizontal: 8, minHeight: 34, justifyContent: 'center' },
});
