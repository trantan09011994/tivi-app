// 4.6.1: duyệt tự động. PC tự bấm giờ: cổng chờ quá số phút đã chọn mà chưa ai trả lời thì PC duyệt luôn, không cần điện thoại hay mạng.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';

import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Gate, type TuDuyetCfg } from './api';
import { AM, Text } from './fs';

type Cmd = (c: Record<string, unknown>, done: string) => Promise<void>;
const PHUT = [5, 10]; // 4.7.1 anh dặn: chỉ 5 và 10 phút
const CONG: [Gate['id'], string][] = [['A', 'A. Kịch bản'], ['B', 'B. Con vật, nhân vật, bối cảnh'], ['C', 'C. Ảnh từng cảnh'], ['D', 'D. Bản nháp']];
const two = (n: number) => String(n).padStart(2, '0');

function Chon({ t, on, go }: { t: string; on: boolean; go: () => void }) {
  return (
    <Press label={t} onPress={() => (tap(), go())} style={{ minHeight: 44, borderRadius: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? AM : C.line, backgroundColor: on ? 'rgba(245,196,81,0.16)' : 'rgba(255,255,255,0.05)' }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: on ? AM : C.text }}>{t}</Text>
    </Press>
  );
}

/** Thẻ cài đặt, nằm trên trang phim, dùng chung cho mọi phim. */
export function TuDuyet({ v, cmd }: { v: TuDuyetCfg; cmd: Cmd }) {
  const [mo, setMo] = useState(false);
  const [want, setWant] = useState<TuDuyetCfg | null>(null); // vừa đổi, chờ PC báo lại
  const [err, setErr] = useState('');
  const key = `${v.on}${v.phut}${v.cong.join()}`;
  useEffect(() => setWant(null), [key]);
  useEffect(() => {
    if (!want) return;
    const t = setTimeout(() => setWant(null), 30_000);
    return () => clearTimeout(t);
  }, [want]);
  const s0 = want ?? v;
  const s = { ...s0, phut: s0.phut <= 5 ? 5 : 10 }; // 4.7.1 anh dặn: chỉ 5 hoặc 10 phút, PC còn mức cũ thì hiện theo mức gần nhất
  const dat = (p: Partial<TuDuyetCfg>) => {
    const n = { ...s, ...p };
    if (!n.cong.length) n.on = false;
    setErr('');
    setWant(n);
    cmd({ type: 'td', do: 'dat', ...n }, n.on ? `PC sẽ tự duyệt sau ${n.phut} phút.` : 'Đã tắt duyệt tự động.').catch((e) => (setWant(null), setErr(String((e as Error).message || e))));
  };
  return (
    <View style={[{ borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 }, G.card, s.on && { borderColor: 'rgba(245,196,81,0.55)' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Press label="Duyệt tự động" onPress={() => (tap(), setMo(!mo))} style={{ flex: 1, minHeight: 44, justifyContent: 'center', gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{`Duyệt tự động ${mo ? '▴' : '▾'}`}</Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: s.on ? AM : C.grey }}>{s.on ? `Quá ${s.phut} phút thì PC tự duyệt cổng ${s.cong.join(', ')}` : 'Đang tắt, phim chờ tới khi bạn duyệt'}</Text>
        </Press>
        {!!want && <ActivityIndicator color={AM} />}
        <Switch accessibilityLabel="Bật duyệt tự động" value={s.on} onValueChange={(on) => (tap(), on && setMo(true), dat({ on, cong: s.cong.length ? s.cong : ['B', 'C', 'D'] }))} trackColor={{ true: C.accent }} />
      </View>
      {mo && (
        <>
          <Text style={{ fontSize: 13, fontWeight: '700', color: C.grey }}>Chờ bạn bao lâu</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PHUT.map((p) => <Chon key={p} t={`${p} phút`} on={s.phut === p} go={() => dat({ phut: p })} />)}
          </View>
          <Text style={{ fontSize: 13, fontWeight: '700', color: C.grey }}>Cổng được tự duyệt</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CONG.map(([g, t]) => <Chon key={g} t={t} on={s.cong.includes(g)} go={() => dat({ cong: s.cong.includes(g) ? s.cong.filter((x) => x !== g) : CONG.map(([x]) => x).filter((x) => x === g || s.cong.includes(x)) })} />)}
          </View>
          <Text style={{ fontSize: 13, lineHeight: 18, color: s.cong.includes('A') ? AM : C.grey }}>Cổng A duyệt xong là tạo giọng đọc ElevenLabs, có tốn tiền. Chọn A nghĩa là đồng ý cho PC tự chi khoản này.</Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>Áp dụng cho mọi phim. PC tự bấm giờ nên điện thoại tắt hay mất mạng vẫn duyệt. Đổi cài đặt thì giờ chờ tính lại từ đầu.</Text>
        </>
      )}
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}

/** Trong khung chờ duyệt: đếm ngược tới lúc PC tự duyệt, có nút giữ lại để mình duyệt. */
export function DemNguoc({ film, g, cmd }: { film: string; g: Gate; cmd: Cmd }) {
  const [, tick] = useState(0);
  const [wait, setWait] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => setWait(false), [g.tuLuc, g.giu]);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!g.tuLuc && !g.giu) return null;
  const con = Math.max(0, Math.round((g.tuLuc ?? 0) - Date.now() / 1000));
  const d = new Date((g.tuLuc ?? 0) * 1000);
  const go = () => {
    if (wait) return;
    tap();
    setErr('');
    setWait(true);
    cmd({ type: 'td', do: g.giu ? 'thoi' : 'giu', film, gate: g.id }, g.giu ? 'PC sẽ tự duyệt lại, tính giờ từ đầu.' : 'PC sẽ đợi bạn duyệt cổng này.').catch((e) => (setWait(false), setErr(String((e as Error).message || e))));
  };
  return (
    <View style={{ borderRadius: 11, padding: 10, gap: 8, backgroundColor: 'rgba(245,196,81,0.12)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: AM, fontVariant: ['tabular-nums'] }}>
          {g.giu ? 'Cổng này đang đợi bạn, PC không tự duyệt' : con ? `PC tự duyệt lúc ${two(d.getHours())}:${two(d.getMinutes())}, còn ${Math.floor(con / 60)}:${two(con % 60)}` : 'PC đang tự duyệt'}
        </Text>
        <Press label={g.giu ? 'Cho tự duyệt lại' : 'Đợi tôi duyệt'} onPress={go} style={[{ minHeight: 44, borderRadius: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' }, G.pill]}>
          {wait ? <ActivityIndicator color={AM} /> : <Text style={{ fontSize: 14, fontWeight: '700', color: C.text }}>{g.giu ? 'Cho tự duyệt lại' : 'Đợi tôi duyệt'}</Text>}
        </Press>
      </View>
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}
