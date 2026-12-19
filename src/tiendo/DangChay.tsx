// 4.5.5: thẻ "Đang chạy" của một phim: bước nào, chạy bao lâu rồi (nhảy từng giây), đang render cảnh nào,
// xong bao nhiêu, dự kiến xong lúc nào, lỗi gì (đã sửa chưa), đang sửa gì, việc tiếp theo.
// Dữ liệu `run` do PC tính ngay lúc app hỏi (tiendo/dang_chay.py), app hỏi 2 giây một lần.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press } from '../ui';
import { type Conn, type Film, type Run } from './api';
import { KhungHinh } from './KhungHinh';
import { AM, Text } from './fs';

const two = (n: number) => String(n).padStart(2, '0');
const hm = (t: number) => { const d = new Date(t * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const span = (s: number) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
};

/** Đồng hồ nhảy từng giây; tách riêng để chỉ dòng này vẽ lại. */
function Dem({ since, skew, size }: { since: number; skew: number; size: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor(Date.now() / 1000 + skew - since));
  const h = Math.floor(s / 3600);
  return <Text style={{ fontSize: size, fontWeight: '800', color: AM, fontVariant: ['tabular-nums'] }}>{`${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`}</Text>;
}

function Chip({ t, col, full }: { t: string; col: string; full?: boolean }) {
  return (
    <View style={{ borderRadius: 7, borderWidth: 1, borderColor: col, backgroundColor: full ? col : 'transparent', paddingHorizontal: 7, paddingVertical: 2 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: full ? '#000' : col, fontVariant: ['tabular-nums'] }}>{t}</Text>
    </View>
  );
}

const Muc = ({ t, col = C.grey }: { t: string; col?: string }) => <Text style={{ fontSize: 13, fontWeight: '700', color: col }}>{t}</Text>;

// các lệnh của Claude ghi bằng tiếng Anh: đổi động từ đầu câu ra việc đang làm
function viec(a: Run['acts'][number]) {
  if (a.k === 'sua') return a.t;
  const w = a.t.split(' ')[0].toLowerCase();
  if (/^(render|rerun|run|start|launch|make)/.test(w)) return 'Chạy lệnh, render';
  if (/^(fix|edit|change|add|apply|update|replace|patch|move|write|set|remove)/.test(w)) return 'Sửa mã cảnh';
  if (/^(check|test|verify|compare|measure|probe|wait)/.test(w)) return 'Kiểm tra kết quả';
  return 'Đọc, soát mã và kết quả';
}

export function DangChay({ f, conn }: { f: Film; conn: Conn }) {
  const direct = !!conn.pc;
  const r = f.run as Run; // chỉ gọi khi có run
  const [all, setAll] = useState(false);
  // lệch giờ giữa điện thoại và PC; qua GitHub thì dữ liệu cũ vài chục giây nên dùng giờ điện thoại
  const sk = useRef(0);
  const d = direct ? r.now - Date.now() / 1000 : 0;
  if (Math.abs(d - sk.current) > 3) sk.current = d; // lệch dưới 3 giây thì giữ, để đồng hồ không giật lùi
  const skew = sk.current;
  const step = f.steps.find((x) => x.n === r.step);
  const j = r.job;
  const col = r.idle ? C.grey : AM;
  const now = r.list.filter((x) => x.s === '✱');
  const next = r.list.find((x) => x.s === '○');
  const bad = r.errs.filter((x) => x.fixed === 0);
  const other = r.errs.filter((x) => x.fixed !== 0);
  const errs = all ? [...bad, ...other] : [...bad, ...other].slice(0, 2);
  const pct = j?.frac != null ? Math.round(j.frac * 100) : null;
  const act = r.acts[0];
  return (
    <View style={[{ borderRadius: 16, padding: 14, gap: 10, borderWidth: 1 }, G.card, { borderColor: r.idle ? C.line : 'rgba(245,196,81,0.55)' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: col }} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: col }}>{r.idle ? 'Đang nghỉ' : 'Đang chạy'}</Text>
        {!r.idle && r.since > 0 && <Dem since={r.since} skew={skew} size={21} />}
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{`Bước ${r.step}. ${step?.name ?? ''}`}</Text>
        <Text style={{ fontSize: 13, color: C.grey }}>
          {[r.idle ? (r.last ? `làm lần cuối lúc ${hm(r.last)}` : 'chưa làm tiếp') : r.since ? `bắt đầu ${hm(r.since)}` : '', r.prev ? `trước đó đã làm ${span(r.prev * 60)}` : ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {j && (
        <View style={{ gap: 7 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: C.text }}>{j.text}{j.total ? ` · xong ${j.done.length}/${j.total} cảnh` : ''}</Text>
            {pct != null && <Text style={{ fontSize: 15, fontWeight: '800', color: AM }}>{`${pct}%`}</Text>}
          </View>
          {pct != null && (
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: '100%', backgroundColor: AM }} />
            </View>
          )}
          <Text style={{ fontSize: 13, color: C.text }}>
            {`Đã chạy ${span(r.now - j.start)} · `}{j.eta ? `xong khoảng ${hm(j.eta)} (còn ${span(j.eta - r.now)})` : j.total ? 'đang tính giờ xong' : `từ ${hm(j.start)}`}
          </Text>
          {j.total > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
              {j.done.map((x) => <Chip key={`d${x}`} t={`✓ ${x + 1}`} col={C.accent} />)}
              {j.err.map((x) => <Chip key={`e${x}`} t={`✕ ${x + 1}`} col={C.red} full />)}
              {j.doing.map((x) => <Chip key={`r${x.s}`} t={`Cảnh ${x.s + 1}${x.n ? `: ${x.k}/${x.n}` : ''}`} col={AM} full />)}
            </View>
          )}
        </View>
      )}
      {!!f.hinh?.length && <KhungHinh film={f.id} hinh={f.hinh} conn={conn} />}
      {r.errs.length > 0 && (
        <Press label="Lỗi" onPress={() => setAll(!all)} style={{ gap: 4 }}>
          <Muc t={bad.length ? `Lỗi chưa sửa: ${bad.length}` : 'Lỗi đã gặp'} col={bad.length ? C.red : C.grey} />
          {errs.map((x, i) => (
            <Text key={i} numberOfLines={all ? undefined : 2} style={{ fontSize: 14, lineHeight: 20, color: C.text }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: x.fixed ? C.accent : x.fixed === 0 ? C.red : C.grey }}>{x.fixed ? `✓ Đã sửa ${hm(x.fixed)} ` : `${hm(x.at)} `}</Text>
              {x.scene != null ? `Cảnh ${x.scene + 1}: ` : ''}{x.text}
            </Text>
          ))}
          {r.errs.length > 2 && !all && <Text style={{ fontSize: 12, color: C.accent }}>{`Xem cả ${r.errs.length} lỗi`}</Text>}
        </Press>
      )}
      {now.length > 0 && (
        <View style={{ gap: 4 }}>
          <Muc t={r.idle ? 'Đang làm dở' : 'Đang làm, đang sửa'} />
          {now.map((x, i) => <Text key={i} style={{ fontSize: 14, lineHeight: 20, color: C.text }}>{`• ${x.t}`}</Text>)}
        </View>
      )}
      {next && (
        <View style={{ gap: 4 }}>
          <Muc t="Tiếp theo" />
          <Text style={{ fontSize: 14, lineHeight: 20, color: C.grey }} numberOfLines={3}>{next.t}</Text>
        </View>
      )}
      {!r.idle && act && <Text style={{ fontSize: 12, color: C.grey }}>{`Việc mới nhất lúc ${hm(act.at)}: ${viec(act)}`}</Text>}
    </View>
  );
}
