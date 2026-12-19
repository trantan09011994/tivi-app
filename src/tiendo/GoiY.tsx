// 4.5.6: thẻ "Gợi ý": Claude trên PC gửi vài chủ đề phim (tiendo/goi_y.py), anh bấm một cái để ra lệnh làm.
// PC nhận lệnh thì tạo phim mới ngay, app tự chuyển sang phim đó; phiên đang chờ trên PC đọc lựa chọn và bắt đầu.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Switch, TextInput, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, thud } from '../ui';
import { type Idea, type Status, type TopicSet } from './api';
import { AM, scaled, Text, useScale } from './fs';

export const choosing = (x?: TopicSet) => !!x && !x.pick && !x.other && !x.closed;
const hm = (t: number) => {
  const d = new Date(t * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
};
const box = { borderRadius: 16, padding: 14, gap: 10 } as const;

type Props = { tu?: Status['tu']; hang?: Status['hang']; busy: number; idea?: Idea | null; sets: TopicSet[]; cmd: (c: Record<string, unknown>, done: string) => Promise<void>; onPick: (film: string) => void };
export function GoiY({ sets, idea, tu, hang, busy, cmd, onPick }: Props) {
  const now = sets.find(choosing);
  const old = sets.filter((x) => x !== now && (x.pick || x.other));
  return (
    <View style={{ gap: 12 }}>
      <YCuaBan idea={idea} cmd={cmd} />
      {now ? (
        <Chon key={now.id} x={now} queued={(hang?.items ?? []).map((q) => q.film)} cmd={cmd} onPick={onPick} />
      ) : (
        <View style={[box, G.card, { alignItems: 'center', gap: 6 }]}>
          <Text style={{ fontSize: 30 }}>💡</Text>
          <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>Chưa có gợi ý mới</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: C.grey, textAlign: 'center' }}>Gõ ý của bạn ở ô trên, hoặc nhờ Claude trên PC gợi ý, các chủ đề sẽ hiện ở đây để bạn chọn.</Text>
        </View>
      )}
      {hang && <HangCho hang={hang} busy={busy} cmd={cmd} />}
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
      {tu && <TuMo tu={tu} cmd={cmd} />}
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

/** 4.5.8: bật tắt việc PC tự mở Claude khi không có Claude nào nhận lệnh. */
function TuMo({ tu, cmd }: { tu: NonNullable<Status['tu']>; cmd: Props['cmd'] }) {
  const [want, setWant] = useState<boolean | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => setWant(null), [tu.on]);
  return (
    <View style={[box, G.card]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: C.text }}>PC tự mở Claude khi không ai nhận lệnh</Text>
        <Switch value={want ?? tu.on} onValueChange={(v) => (tap(), setWant(v), setErr(''), void cmd({ type: 'tu', do: v ? 'bat' : 'tat' }, v ? 'Đã bật tự mở Claude.' : 'Đã tắt tự mở Claude.').catch((e) => (setWant(null), setErr(String((e as Error).message || e)))))} trackColor={{ true: C.accent }} />
      </View>
      <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>Chỉ nghiên cứu và viết kịch bản rồi gửi bạn duyệt cổng A. Không chạy lệnh trên PC, không render, không tốn tiền giọng đọc.</Text>
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}

/** Trên trang phim: phiên tự mở đang tới đâu, có nút dừng ngay. */
export function TuMoPhim({ film, tu, cmd }: { film: string; tu?: Status['tu']; cmd: Props['cmd'] }) {
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const a = tu?.films[film];
  useEffect(() => setSent(false), [a?.s]);
  if (!a || a.got || a.s === 'cho') return null;
  const t = { chay: `Claude tự mở lúc ${hm(a.start).split(' ')[0]}, đang nghiên cứu và viết kịch bản`, duyet: 'Kịch bản đã duyệt, chờ Claude dựng phim nhận tiếp', loi: `Claude tự mở bị lỗi: ${a.err}`, dung: 'Đã dừng phiên Claude tự mở' }[a.s];
  const go = (k: string, done: string) => (tap(), setErr(''), setSent(true), void cmd({ type: 'tu', do: k, film }, done).catch((e) => (setSent(false), setErr(String((e as Error).message || e)))));
  return (
    <View style={[box, G.card, { borderColor: a.s === 'loi' ? C.red : AM }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {a.s === 'chay' && <ActivityIndicator color={AM} />}
        <Text style={{ flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700', color: a.s === 'loi' ? C.red : AM }}>{t}</Text>
      </View>
      {a.s === 'duyet' && <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>Mở Claude trên PC rồi nhắn "nhận phim từ app", Claude làm tiếp từ giọng đọc.</Text>}
      {a.s !== 'duyet' && (
        <Press label={a.s === 'chay' ? 'Dừng ngay' : 'Chạy lại'} onPress={() => !sent && (a.s === 'chay' ? go('dung', 'Đã gửi lệnh dừng.') : go('lai', 'Đã gửi lệnh chạy lại.'))} style={{ minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{sent ? 'Đã gửi, chờ PC…' : a.s === 'chay' ? 'Dừng ngay' : 'Chạy lại'}</Text>
        </Press>
      )}
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}

/** 4.5.8: hàng chờ: phim đang làm xong thì PC tự ra lệnh phim đầu hàng. */
function HangCho({ hang, busy, cmd }: { hang: NonNullable<Status['hang']>; busy: number; cmd: Props['cmd'] }) {
  const [err, setErr] = useState('');
  const [n, setN] = useState<number | null>(null);
  useEffect(() => setN(null), [hang.n]);
  const run = (c: Record<string, unknown>, done: string) => (tap(), setErr(''), void cmd({ type: 'hang', ...c }, done).catch((e) => (setN(null), setErr(String((e as Error).message || e)))));
  const cur = n ?? hang.n;
  const sm = { minWidth: 44, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' } as const;
  return (
    <View style={[box, G.card]}>
      <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{`Hàng chờ${hang.items.length ? ` · ${hang.items.length} phim` : ''}`}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 14, color: C.text }}>Số phim làm cùng lúc</Text>
        {[1, 2, 3].map((x) => (
          <Press key={x} label={`Làm cùng lúc ${x} phim`} onPress={() => cur !== x && (setN(x), run({ do: 'n', n: x }, `Làm cùng lúc ${x} phim.`))} style={[sm, cur === x && { backgroundColor: C.text }]}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: cur === x ? '#000' : C.grey }}>{x}</Text>
          </Press>
        ))}
      </View>
      <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>
        {hang.items.length ? (busy >= hang.n ? `Đang làm ${busy} phim. Khi còn dưới ${hang.n} phim thì PC tự ra lệnh phim đầu hàng.` : 'PC sắp ra lệnh phim đầu hàng.') : 'Chọn một gợi ý rồi bấm "Vào hàng chờ", phim đang làm xong thì PC tự làm tiếp phim đó.'}
      </Text>
      {hang.items.map((x, i) => (
        <View key={x.film} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: C.text }}>{`${i + 1}. ${x.name}`}</Text>
          {i > 0 && <Press label={`Đưa ${x.name} lên trước`} onPress={() => run({ do: 'len', film: x.film }, 'Đã đưa lên trước.')} style={sm}><Text style={{ fontSize: 17, color: C.text }}>↑</Text></Press>}
          <Press label={`Bỏ ${x.name} khỏi hàng chờ`} onPress={() => run({ do: 'bo', film: x.film }, 'Đã bỏ khỏi hàng chờ.')} style={sm}><Text style={{ fontSize: 16, color: C.red }}>✕</Text></Press>
        </View>
      ))}
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}

function Chon({ x, queued, cmd, onPick }: { x: TopicSet; queued: string[]; cmd: Props['cmd']; onPick: Props['onPick'] }) {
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
  const wait = async (it: TopicSet['items'][number]) => {
    if (busy || sent) return;
    thud();
    setBusy(true);
    setErr('');
    try {
      await cmd({ type: 'hang', do: 'them', set: x.id, film: it.film, note: note.trim() }, `Đã cho ${it.name} vào hàng chờ.`);
      (setSel(null), setNote(''));
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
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
            {on && !queued.includes(it.film) && !sent && (
              <Press label="Vào hàng chờ" onPress={() => wait(it)} style={{ minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>Vào hàng chờ, làm sau</Text>
              </Press>
            )}
            {queued.includes(it.film) && <Text style={{ fontSize: 13, fontWeight: '700', color: AM }}>Đang ở trong hàng chờ</Text>}
            {on && form('Làm phim này', 'Dặn thêm gì thì ghi vào đây (không bắt buộc)')}
          </View>
        );
      })}
    </View>
  );
}
