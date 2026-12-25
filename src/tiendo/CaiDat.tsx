import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { basePx, Text } from './fs';
import { checkConn, type Conn, DEF_REPO, driveFiles, type DriveFile, type Prefs, setPrefs, type Status, usePrefs, type Video } from './api';
import { ago } from './TienDo';
import { buzz } from './rung';
import { BatPcBang } from './BatPc';
import { ChatClaude, taiLaiChat } from './ChatClaude';
import { s } from './TienDo';
import { useTai } from './luuanh';
const AMB = '#f0b84a';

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

function Line({ t, v, first, open, dot, onPress }: { t: string; v?: string; first?: boolean; open?: boolean; dot?: string; onPress: () => void }) {
  return (
    <Press label={t} onPress={onPress} style={[st.row, !first && s.sep]}>
      {!!dot && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} />}
      <Text style={{ color: C.text, fontSize: 15, flex: 1 }}>{t}</Text>
      {!!v && <Text style={{ color: C.grey, fontSize: 14 }}>{v}</Text>}
      <Text style={{ color: C.dim, fontSize: 16, marginLeft: 2 }}>{open ? '⌄' : '›'}</Text>
    </Press>
  );
}

export function Settings({ shown, repo, token, conn, videos, hw, close, save, status, onPlay, onSave, tuDuyet }: {
  shown: boolean; repo: string; token: string; conn: Conn | null; videos: string[]; hw?: string; close: () => void; save: (token: string | null, repo: string) => Promise<void>;
  status?: Status | null; onPlay?: (v: Video) => void; onSave?: (v: Video) => void; tuDuyet?: React.ReactNode;
}) {
  const [ds, setDs] = useState<DriveFile[] | null>(null); // 4.7.2: phim trên Google Drive
  const p = usePrefs();
  const tai = useTai();
  const [t, setT] = useState('');
  const [dn, setDn] = useState(false); // 4.7.1: trang đăng nhập Claude cho thẻ Chat
  const [bp, setBp] = useState(false); // 4.7.4: Bật PC từ xa, ghép iPhone 6s lúc PC đang bật
  const [mo, setMo] = useState(''); // 4.7.1: dòng đang mở ra (Cài đặt gọn: mỗi dòng 1 giá trị, bấm mới mở phần chọn)
  const xo = (k: string) => (tap(), setMo(mo === k ? '' : k));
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
    driveFiles(status).then(setDs).catch(() => setDs([]));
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

          {/* 4.8.1: Duyệt tự động (dùng chung mọi phim) dời từ trang phim vào đây cho trang phim gọn */}
          {!!tuDuyet && <Head t="DUYỆT PHIM" />}
          {tuDuyet}

          {/* 4.7.1 anh chọn bản gọn: 4 nhóm, mỗi nhóm 1 khung, bấm dòng nào mới mở phần chọn của dòng đó */}
          <Head t="TÀI KHOẢN" />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            <Line t="Đăng nhập Claude" v="mở trang" first onPress={() => (tap(), setDn(true))} />
          </View>
          <Hint t="Đăng nhập Claude một lần (cả Google, Apple, email), dùng chung cho thẻ Chat. App giữ trong máy, không tự thoát." />

          <Head t="MỞ APP" />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            <Line t="Mở app vào" v={(p.moVao ?? 'claude') === 'claude' ? 'Claude' : 'Tiến độ phim'} first open={mo === 'mv'} onPress={() => xo('mv')} />
            {mo === 'mv' && <View style={{ paddingBottom: 12 }}><Seg<'claude' | 'phim'> items={[['claude', 'Claude'], ['phim', 'Tiến độ phim']]} value={p.moVao ?? 'claude'} pick={(v) => setPrefs({ moVao: v })} /></View>}
          </View>
          <Hint t="Bấm widget hay link phim thì luôn vào Tiến độ phim. Vuốt phải ở trang Claude là về Tiến độ phim." />

          <Head t="THÔNG BÁO" />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            <Row t="Rung khi có việc mới" first>
              <Switch value={p.rung} onValueChange={(v) => { setPrefs({ rung: v }); if (v) buzz(); }} trackColor={{ true: C.accent }} />
            </Row>
          </View>

          <Head t="XEM PHIM" />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            <Line t="Video" v={{ goc: 'Luôn file gốc', nhe4g: 'Bản nhẹ khi 4G', nhe: 'Luôn bản nhẹ' }[p.video]} first open={mo === 'vd'} onPress={() => xo('vd')} />
            {mo === 'vd' && <View style={{ paddingBottom: 12 }}><Seg<Prefs['video']> items={[['goc', 'Luôn file gốc'], ['nhe4g', 'Nhẹ khi 4G'], ['nhe', 'Luôn bản nhẹ']]} value={p.video} pick={(v) => setPrefs({ video: v })} /></View>}
            <Row t="Tự lưu cả video nháp vào Ảnh">{/* 4.8.4: phim xong (_share) luôn tự lưu theo lệnh 4.7.1; công tắc này chỉ thêm các video khác */}
              <Switch value={p.autoSave} onValueChange={(v) => setPrefs(v ? { autoSave: true, savedVids: [...new Set([...p.savedVids, ...videos])] } : { autoSave: false })} trackColor={{ true: C.accent }} />
            </Row>
            <Line t="Tải lại trang Claude" onPress={() => (taiLaiChat.forEach((f) => f()), Alert.alert('Đã tải lại trang Claude'))} />
            <Line t="Cỡ chữ" v={`${basePx(p)}`} open={mo === 'cz'} onPress={() => xo('cz')} />
            {mo === 'cz' && (
              <View style={{ gap: 8, paddingBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Press label="Chữ nhỏ hơn" onPress={() => (tap(), setPrefs({ fontPx: Math.max(12, basePx(p) - 1) }))} style={st.step}>
                    <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>A−</Text>
                  </Press>
                  <Text style={{ flex: 1, textAlign: 'center', color: C.text, fontSize: 22, fontWeight: '800' }}>{`${basePx(p)}`}</Text>
                  <Press label="Chữ to hơn" onPress={() => (tap(), setPrefs({ fontPx: Math.min(26, basePx(p) + 1) }))} style={st.step}>
                    <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>A+</Text>
                  </Press>
                </View>
                <Seg<Prefs['font']> items={[['nho', 'Nhỏ 14'], ['vua', 'Vừa 16'], ['lon', 'Lớn 18'], ['rlon', 'Rất lớn 21']]} value={p.fontPx == null ? p.font : ('' as Prefs['font'])} pick={(v) => setPrefs({ font: v, fontPx: undefined })} />
              </View>
            )}
          </View>

          {/* 4.7.2 anh hỏi: Drive nằm đâu. Phim xong PC đưa lên Google Drive, PC tắt vẫn xem, tải được */}
          <Head t="GOOGLE DRIVE" />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            {(() => {
              const d = status?.drive;
              const gb = (b: number) => `${(b / 2 ** 30).toFixed(1).replace('.', ',')} GB`;
              return (
                <View style={[st.row, { flexDirection: 'column', alignItems: 'flex-start', gap: 2 }]}>
                  <Text style={{ color: C.text, fontSize: 16 }}>{`Thư mục "Tien do phim" · ${ds?.length ?? d?.n ?? 0} phim`}</Text>
                  {!!d?.total && <Text style={s.meta}>{`Drive đã dùng ${gb(d.used ?? 0)} / ${gb(d.total)} · tới 80% PC tự xóa phim cũ nhất trong thư mục này`}</Text>}
                  {!!d?.loi && <Text style={[s.meta, { color: C.red }]}>{d.loi}</Text>}
                </View>
              );
            })()}
            {ds === null && <ActivityIndicator color={C.grey} style={{ marginVertical: 10 }} />}
            {(ds ?? []).map((f) => {
              const v: Video = { name: f.name, p: f.url, at: f.mtime, size: f.size, f: null, drive: f.url };
              return (
                <View key={f.name} style={[st.row, s.sep, { gap: 10 }]}>
                  <Press label={`Xem ${f.name}`} onPress={() => (tap(), onPlay?.(v))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ color: C.accent, fontSize: 18 }}>▶</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: C.text, fontSize: 15 }} numberOfLines={1}>{f.name.replace(/^us_/, '').replace(/_share\.mp4$/, '')}</Text>
                      <Text style={s.meta}>{`${Math.round(f.size / 2 ** 20)} MB · lên Drive ${ago(f.at)}`}</Text>
                    </View>
                  </Press>
                  {/* 4.8.4 anh: bấm Tải về phải có phản hồi, thấy tiến độ ngay trên dòng */}
                  {(() => {
                    const t = tai[f.name];
                    const chu = !t ? 'Tải về' : t.st === 'tai' ? (t.pt ? `${t.pt}%` : 'Đang nối…') : t.st === 'xong' ? '✓ Đã lưu' : t.st === 'co' ? '✓ Đã có' : 'Thử lại';
                    const mau = t?.st === 'tai' ? AMB : t?.st === 'xong' || t?.st === 'co' ? C.accent : t?.st === 'loi' ? C.red : C.text;
                    return (
                      <Press label={`Tải ${f.name} về Ảnh`} onPress={() => t?.st !== 'tai' && (tap(), onSave?.(v))} style={[st.mini, G.pill, { minWidth: 92, alignItems: 'center', overflow: 'hidden' }, t?.st === 'tai' && { borderColor: AMB, borderWidth: 1 }]}>
                        {t?.st === 'tai' && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${t.pt}%`, backgroundColor: 'rgba(240,184,74,0.25)' }} />}
                        <Text style={{ color: mau, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{chu}</Text>
                      </Press>
                    );
                  })()}
                </View>
              );
            })}
            {ds?.length === 0 && <Text style={[s.meta, { paddingVertical: 10 }]}>Chưa có phim nào trên Drive. Phim xong PC tự đưa lên.</Text>}
          </View>

          <Head t="MÁY PC" />
          <View style={[s.card, G.card, { paddingVertical: 2 }]}>
            <Line
              t={conn?.pc ? 'Đang nối thẳng PC' : 'Chưa nối thẳng PC'}
              dot={conn?.pc ? C.accent : C.red}
              v={chk === 'dang' ? 'đang thử…' : 'Kiểm tra'}
              first
              onPress={() => (tap(), test())}
            />
            {!!chk && chk !== 'dang' && (
              <View style={{ gap: 2, paddingBottom: 10 }}>
                <Text style={s.meta}>{`Nối thẳng PC: ${conn?.pc ? ms(chk.pc) : 'chưa có (PC tắt, hoặc Tien do phim chưa chạy)'}`}</Text>
                <Text style={s.meta}>{`GitHub: ${ms(chk.github)}${chk.sizeMB != null ? ` · kho ${chk.sizeMB.toFixed(1)} MB` : ''}`}</Text>
              </View>
            )}
            {!!hw && <Text style={[s.meta, { fontSize: 13, paddingVertical: 10 }, s.sep]}>{hw}</Text>}
            <Line t="Bật PC từ xa" v="qua iPhone 6s" onPress={() => setBp(true)} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {dn && <ChatClaude login close={() => setDn(false)} />}
      <BatPcBang open={bp} online={!!conn?.pc} close={() => setBp(false)} />
    </Modal>
  );
}

const st = StyleSheet.create({
  step: { width: 54, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingVertical: 6 },
  mini: { paddingHorizontal: 12, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sub: { color: C.grey, fontSize: 13, marginLeft: 4, marginTop: 4 },
  small: { paddingHorizontal: 8, minHeight: 34, justifyContent: 'center' },
});
