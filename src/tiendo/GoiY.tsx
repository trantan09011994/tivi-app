// 4.5.6: thẻ "Gợi ý": Claude trên PC gửi vài chủ đề phim (tiendo/goi_y.py), anh bấm một cái để ra lệnh làm.
// PC nhận lệnh thì tạo phim mới ngay, app tự chuyển sang phim đó; phiên đang chờ trên PC đọc lựa chọn và bắt đầu.
import { useEffect, useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, thud } from '../ui';
import { type TopicSet } from './api';
import { AM, scaled, Text, useScale } from './fs';

export const choosing = (x?: TopicSet) => !!x && !x.pick && !x.other && !x.closed;
const hm = (t: number) => {
  const d = new Date(t * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
};
const box = { borderRadius: 16, padding: 14, gap: 10 } as const;

type Props = { sets: TopicSet[]; cmd: (c: Record<string, unknown>, done: string) => Promise<void>; onPick: (film: string) => void };
export function GoiY({ sets, cmd, onPick }: Props) {
  const now = sets.find(choosing);
  const old = sets.filter((x) => x !== now && (x.pick || x.other));
  return (
    <View style={{ gap: 12 }}>
      {now ? (
        <Chon key={now.id} x={now} cmd={cmd} onPick={onPick} />
      ) : (
        <View style={[box, G.card, { alignItems: 'center', gap: 6 }]}>
          <Text style={{ fontSize: 30 }}>💡</Text>
          <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>Chưa có gợi ý mới</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: C.grey, textAlign: 'center' }}>Nhờ Claude trên PC gợi ý chủ đề phim, các gợi ý sẽ hiện ở đây để bạn chọn.</Text>
        </View>
      )}
      {old.map((x) => {
        const it = x.items.find((i) => i.film === x.pick);
        return (
          <View key={x.id} style={[box, G.card, { gap: 4 }]}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: it ? C.accent : AM }}>{it ? `✓ Làm phim: ${it.name}` : '✎ Muốn chủ đề khác'}</Text>
            {!!(x.note || x.other) && <Text style={{ fontSize: 14, lineHeight: 20, color: C.text }}>{`Bạn ghi: ${x.note || x.other}`}</Text>}
            <Text style={{ fontSize: 13, color: x.got ? C.grey : AM }}>{`${x.from === 'chat' ? 'Chọn trong chat' : 'Chọn trên app'} ${hm(x.pickAt ?? x.at)} · ${x.got ? 'Claude đã nhận lệnh' : 'chờ Claude trên PC đọc lệnh'}`}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Chon({ x, cmd, onPick }: { x: TopicSet; cmd: Props['cmd']; onPick: Props['onPick'] }) {
  const k = useScale();
  const [sel, setSel] = useState<string | null>(null); // mã phim đang chọn, 'khac' = chủ đề khác
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(false), 90_000); // PC không nhận thì mở lại nút
    return () => clearTimeout(t);
  }, [sent]);
  const go = async () => {
    if (busy || sent || !sel) return;
    if (sel === 'khac' && !note.trim()) return setErr('Ghi chủ đề bạn muốn vào ô trên trước.');
    thud();
    setBusy(true);
    setErr('');
    try {
      const it = x.items.find((i) => i.film === sel);
      await cmd({ type: 'topic', set: x.id, film: it?.film, note: note.trim() }, it ? `Đã gửi lệnh làm phim ${it.name}.` : 'Đã gửi chủ đề bạn muốn.');
      setSent(true);
      if (it) onPick(it.film);
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
  // gọi như hàm để ô nhập không bị dựng lại khi đang gõ
  const form = (btn: string, hint: string) => (
    <View style={{ gap: 10 }}>
      <TextInput value={note} onChangeText={setNote} editable={!sent} multiline placeholder={hint} placeholderTextColor={C.dim}
        style={[{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.05)', color: C.text, paddingHorizontal: 12, paddingVertical: 10 }, scaled({ fontSize: 15 }, k)]} />
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
      <Press label={btn} onPress={go} style={{ minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: sent ? 'rgba(255,255,255,0.08)' : C.accent }}>
        {(busy || sent) && <ActivityIndicator color={sent ? C.accent : '#000'} />}
        <Text style={{ fontSize: 15, fontWeight: '800', color: sent ? C.accent : '#000' }}>{sent ? 'Đã gửi · chờ PC nhận' : btn}</Text>
      </Press>
    </View>
  );
  const pick = (id: string) => !busy && !sent && (tap(), setErr(''), setSel(sel === id ? null : id));
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: AM }}>Chọn chủ đề phim mới</Text>
        <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>{`${x.title} · gửi ${hm(x.at)}`}</Text>
      </View>
      {x.items.map((it, i) => {
        const on = sel === it.film;
        return (
          <View key={it.film} style={[box, G.card, on && { borderColor: C.accent }]}>
            <Press label={`Gợi ý ${i + 1}: ${it.name}`} onPress={() => pick(it.film)} style={{ gap: 6 }}>
              {it.best && <Text style={{ fontSize: 13, fontWeight: '700', color: C.accent }}>★ Claude đề xuất</Text>}
              <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{`${i + 1}. ${it.name}`}</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: C.text }}>{it.text}</Text>
              {!on && <Text style={{ fontSize: 13, fontWeight: '700', color: C.accent }}>Bấm để chọn</Text>}
            </Press>
            {on && form('Làm phim này', 'Dặn thêm gì thì ghi vào đây (không bắt buộc)')}
          </View>
        );
      })}
      <View style={[box, G.card, sel === 'khac' && { borderColor: C.accent }]}>
        <Press label="Chủ đề khác" onPress={() => pick('khac')} style={{ gap: 4 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>✎ Chủ đề khác</Text>
          <Text style={{ fontSize: 13, color: C.grey }}>Ghi chủ đề bạn muốn, Claude sẽ tìm gợi ý mới theo đó.</Text>
        </Press>
        {sel === 'khac' && form('Gửi chủ đề này', 'Ví dụ: gấu đen vào bếp, cảnh mùa đông')}
      </View>
    </View>
  );
}
