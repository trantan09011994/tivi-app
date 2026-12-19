// 4.5.6: thẻ "Gợi ý": Claude trên PC gửi vài chủ đề phim (tiendo/goi_y.py), anh bấm một cái để ra lệnh làm.
// PC nhận lệnh thì tạo phim mới ngay, app tự chuyển sang phim đó; phiên đang chờ trên PC đọc lựa chọn và bắt đầu.
import { useEffect, useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, thud } from '../ui';
import { type Idea, type TopicSet } from './api';
import { AM, scaled, Text, useScale } from './fs';

export const choosing = (x?: TopicSet) => !!x && !x.pick && !x.other && !x.closed;
const hm = (t: number) => {
  const d = new Date(t * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
};
const box = { borderRadius: 16, padding: 14, gap: 10 } as const;

type Props = { idea?: Idea | null; sets: TopicSet[]; cmd: (c: Record<string, unknown>, done: string) => Promise<void>; onPick: (film: string) => void };
export function GoiY({ sets, idea, cmd, onPick }: Props) {
  const now = sets.find(choosing);
  const old = sets.filter((x) => x !== now && (x.pick || x.other));
  return (
    <View style={{ gap: 12 }}>
      <YCuaBan idea={idea} cmd={cmd} />
      {now ? (
        <Chon key={now.id} x={now} cmd={cmd} onPick={onPick} />
      ) : (
        <View style={[box, G.card, { alignItems: 'center', gap: 6 }]}>
          <Text style={{ fontSize: 30 }}>💡</Text>
          <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>Chưa có gợi ý mới</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: C.grey, textAlign: 'center' }}>Gõ ý của bạn ở ô trên, hoặc nhờ Claude trên PC gợi ý, các chủ đề sẽ hiện ở đây để bạn chọn.</Text>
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

/** 4.5.7: ô gõ luôn có sẵn: anh ghi một ý, Claude trên PC nghĩ 3 gợi ý từ ý đó (khoảng 10-30 giây) rồi tự hiện bên dưới. */
function YCuaBan({ idea, cmd }: { idea?: Idea | null; cmd: Props['cmd'] }) {
  const k = useScale();
  const [text, setText] = useState('');
  const [sent, setSent] = useState(''); // ý vừa gửi, chờ PC báo đang nghĩ
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!sent) return;
    if (idea?.text === sent) return setSent('');
    const t = setTimeout(() => (setSent(''), setText((x) => x || sent), setErr('PC chưa nhận được, bấm gửi lại giúp.')), 60_000);
    return () => clearTimeout(t);
  }, [sent, idea?.id]);
  const think = sent || (idea?.state === 'nghi' ? idea.text : '');
  const go = async () => {
    const v = text.trim();
    if (think) return;
    if (!v) return setErr('Ghi ý của bạn vào ô trên trước.');
    thud();
    setErr('');
    setSent(v);
    setText('');
    try {
      await cmd({ type: 'idea', text: v }, 'Đã gửi ý của bạn.');
    } catch (e) {
      setSent('');
      setText(v);
      setErr(String((e as Error).message || e));
    }
  };
  return (
    <View style={[box, G.card]}>
      <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>Ý của bạn</Text>
      {think ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
          <ActivityIndicator color={C.accent} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: C.text }}>{`Claude đang nghĩ 3 gợi ý từ: ${think}`}</Text>
        </View>
      ) : (
        <>
          <TextInput value={text} onChangeText={setText} multiline maxLength={600} placeholder="Ví dụ: gấu đen vào bếp, mùa đông có tuyết" placeholderTextColor={C.dim} style={[INPUT, scaled({ fontSize: 15 }, k)]} />
          {!!(err || idea?.state === 'loi') && <Text style={{ fontSize: 13, lineHeight: 18, color: C.red }}>{err || `Chưa nghĩ được cho ý "${idea?.text}": ${idea?.err ?? ''}`}</Text>}
          <Press label="Gợi ý từ ý này" onPress={go} style={{ minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent, opacity: text.trim() ? 1 : 0.5 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: '#000' }}>Gợi ý từ ý này</Text>
          </Press>
        </>
      )}
    </View>
  );
}

const INPUT = { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.05)', color: C.text, paddingHorizontal: 12, paddingVertical: 10 } as const;

function Chon({ x, cmd, onPick }: { x: TopicSet; cmd: Props['cmd']; onPick: Props['onPick'] }) {
  const k = useScale();
  const [sel, setSel] = useState<string | null>(null); // mã phim đang chọn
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
    thud();
    setBusy(true);
    setErr('');
    try {
      await cmd({ type: 'topic', set: x.id, film: sel, note: note.trim() }, `Đã gửi lệnh làm phim ${x.items.find((i) => i.film === sel)?.name ?? ''}.`);
      setSent(true);
      onPick(sel);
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
        style={[INPUT, scaled({ fontSize: 15 }, k)]} />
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
              {!!it.idea && <Text style={{ fontSize: 13, color: AM }} numberOfLines={2}>{`Từ ý của bạn: ${it.idea}`}</Text>}
              {it.best && <Text style={{ fontSize: 13, fontWeight: '700', color: C.accent }}>★ Claude đề xuất</Text>}
              <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{`${i + 1}. ${it.name}`}</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: C.text }}>{it.text}</Text>
              {!on && <Text style={{ fontSize: 13, fontWeight: '700', color: C.accent }}>Bấm để chọn</Text>}
            </Press>
            {on && form('Làm phim này', 'Dặn thêm gì thì ghi vào đây (không bắt buộc)')}
          </View>
        );
      })}
    </View>
  );
}
