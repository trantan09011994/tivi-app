// 4.5.5: thẻ "Đang chạy" của một phim: bước nào, chạy bao lâu rồi (nhảy từng giây), đang render cảnh nào,
// xong bao nhiêu, dự kiến xong lúc nào, lỗi gì (đã sửa chưa), đang sửa gì, việc tiếp theo.
// Dữ liệu `run` do PC tính ngay lúc app hỏi (tiendo/dang_chay.py), app hỏi 2 giây một lần.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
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

type Cmd = (c: Record<string, unknown>, done: string) => Promise<void>;
/** 4.5.8: tạm dừng / chạy tiếp / ưu tiên render của phim này. PC cho Blender đứng yên tại chỗ, không tắt, nên không mất gì. */
// 4.7.1 anh dặn: luôn đủ 4 nút Ưu tiên, Tạm dừng, Nhắc làm, Theo dõi sát cho phim chưa xong (không chỉ lúc đang render)
export function DieuKhien({ f, cmd }: { f: Film; cmd: Cmd }) {
  const [wait, setWait] = useState('');
  const [err, setErr] = useState('');
  const d = f.dk;
  useEffect(() => setWait(''), [d?.dung, d?.uu, d?.sat, f.nhac?.bam]);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(''), 30_000);
    return () => clearTimeout(t);
  }, [wait]);
  if (!d) return null;
  const go = (k: string, done: string) => {
    if (wait) return;
    tap();
    setErr('');
    setWait(k);
    cmd(k === 'nhac' ? { type: 'nhac', film: f.id } : { type: 'dk', film: f.id, do: k }, done).catch((e) => (setWait(''), setErr(String((e as Error).message || e))));
  };
  const B = (k: string, t: string, done: string, on: boolean) => (
    <Press label={t} onPress={() => go(k, done)} style={{ flex: 1, minHeight: 44, borderRadius: 13, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? AM : C.line, backgroundColor: on ? 'rgba(245,196,81,0.16)' : 'rgba(255,255,255,0.05)' }}>
      {wait === k && <ActivityIndicator color={AM} />}
      <Text style={{ fontSize: 14, fontWeight: '700', color: on ? AM : C.text }}>{t}</Text>
    </Press>
  );
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {d.dung ? B('chay', '▶ Chạy tiếp', 'Đã gửi lệnh chạy tiếp.', true) : B('dung', '⏸ Tạm dừng', 'Đã gửi lệnh tạm dừng.', false)}
        {d.uu ? B('thoi_uu', '★ Đang ưu tiên', 'Đã thôi ưu tiên.', true) : B('uu', '☆ Ưu tiên', 'Đã gửi lệnh ưu tiên.', false)}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {f.nhac && f.nhac.bam > f.nhac.toi ? B('nhac', `Đã nhắc ${hm(f.nhac.bam)}`, 'Đã gửi lời nhắc.', true) : B('nhac', '🔔 Nhắc làm', 'Đã gửi lời nhắc.', false)}
        {d.sat ? B('thoi_sat', '👁 Đang theo dõi sát', 'Đã thôi theo dõi sát.', true) : B('sat', '👁 Theo dõi sát', 'PC sẽ tự nhắc khi phim nghỉ quá 10 phút.', false)}
      </View>
      {d.sat && <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>Phim nghỉ quá 10 phút (không phải chờ duyệt) là PC tự bấm Nhắc làm, 15 phút một lần.</Text>}
      {/* 4.7.6: bỏ dòng "Render của phim này đang đứng yên…": thẻ trên đã ghi Tạm dừng render */}
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}

/** 4.6.3: phim chưa xong mà phiên Claude đang nghỉ: nói đang chờ việc gì, và nút nhắc PC làm tiếp. */
export function NhacLam({ f, cmd }: { f: Film; cmd: Cmd }) {
  const [gui, setGui] = useState(0); // lúc vừa bấm, trước khi PC báo đã nhận
  const [err, setErr] = useState('');
  const n = f.nhac;
  useEffect(() => {
    if (!gui) return;
    const t = setTimeout(() => setGui(0), 30_000);
    return () => clearTimeout(t);
  }, [gui]);
  useEffect(() => setGui(0), [n?.bam]);
  if (!n || f.dk?.dung || (f.claude?.s !== 'nghi' && f.claude?.s !== 'tat')) return null;
  const cho = n.bam > n.toi; // đã bấm, lời nhắc chưa tới phiên
  const xong = !cho && n.toi > 0 && n.toi > (f.claude?.last ?? 0) - 60;
  const go = () => {
    tap();
    setErr('');
    setGui(Date.now());
    cmd({ type: 'nhac', film: f.id }, 'Đã gửi lời nhắc.').catch((e) => (setGui(0), setErr(String((e as Error).message || e))));
  };
  return (
    <View style={[{ borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: C.line }, G.card]}>
      <View style={{ gap: 3 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: AM }}>{`Phim đang dừng${f.claude.last ? ` · làm lần cuối lúc ${hm(f.claude.last)}` : ''}`}</Text>
        {!!n.cho && <Text style={{ fontSize: 14, lineHeight: 20, color: C.text }} numberOfLines={4}>{`Việc kế: ${n.cho}`}</Text>}
      </View>
      {/* 4.7.1: nút Nhắc làm nằm ở hàng 4 nút bên trên, khung này chỉ còn báo phim đang dừng */}
      {f.claude.s === 'tat' ? <Text style={{ fontSize: 13, lineHeight: 18, color: C.red }}>App Claude trên PC đang tắt. Mở app đó lên thì lời nhắc mới tới được.</Text>
        : cho ? <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>PC đang gọi phiên của phim này dậy: vài giây nếu phiên còn thức, chậm nhất khoảng 30 phút nếu phiên đã ngủ.</Text>
        : xong ? <Text style={{ fontSize: 13, lineHeight: 18, color: C.accent }}>{`Lời nhắc đã chuyển đi lúc ${hm(n.toi)}.`}</Text> : null}
      {!!err && <Text style={{ fontSize: 13, color: C.red }}>{err}</Text>}
    </View>
  );
}

export function DangChay({ f, conn, cmd, many, nameOf, done, eta }: { f: Film; conn: Conn; cmd: Cmd; many: boolean; nameOf: (id: string) => string; done?: number; eta?: string }) {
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
  // 4.7.8: bảng việc đầy đủ đã hiện ở thẻ "Các bước" thì ở đây không nhắc lại; tiến độ đếm theo bảng việc (trước lệch: bước 7/10 mà Xong 9/10)
  const ds = f.ds && !f.ds.ref && f.ds.list.length ? f.ds : null;
  const now = ds ? [] : r.list.filter((x) => x.s === '✱');
  const next = ds ? undefined : r.list.find((x) => x.s === '○');
  const okN = ds ? ds.list.filter((x) => x.s === '✓').length : done ?? 0;
  const allN = ds ? ds.list.length : 10;
  const bad = r.errs.filter((x) => x.fixed === 0);
  const other = r.errs.filter((x) => x.fixed !== 0);
  const errs = all ? [...bad, ...other] : [...bad, ...other].slice(0, 2);
  const pct = j?.frac != null ? Math.round(j.frac * 100) : null;
  const act = r.acts[0];
  return (
    <View style={[{ borderRadius: 16, padding: 14, gap: 10, borderWidth: 1 }, G.card, { borderColor: r.idle ? C.line : 'rgba(245,196,81,0.55)' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: col }} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: col }}>{`${f.dk?.dung ? 'Tạm dừng render' : r.idle ? 'Đang nghỉ' : 'Đang chạy'} · ${f.sua || f.redo ? `sửa lại bước ${r.step}` : `bước ${r.step}/10`}`}</Text>
        {!r.idle && r.since > 0 && <Dem since={r.since} skew={skew} size={21} />}
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{step?.name ?? ''}</Text>
        <Text style={{ fontSize: 13, color: C.grey }}>
          {[r.idle ? (r.last ? `làm lần cuối lúc ${hm(r.last)}` : 'chưa làm tiếp') : r.since ? `từ ${hm(r.since)}` : '', r.prev ? `trước đó đã làm ${span(r.prev * 60)}` : ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {/* 4.7.6: tiến độ cả phim gộp vào đây (trước là thẻ "Đã xong x bước" riêng) */}
      {done != null && (
        <View style={{ gap: 6 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
            <View style={{ width: `${(okN / allN) * 100}%`, height: '100%', backgroundColor: C.accent }} />
          </View>
          <Text style={{ fontSize: 13, color: C.grey }}>{`Xong ${okN}/${allN} ${ds ? 'việc' : 'bước'}${eta && !f.sua && !f.redo ? ` · cả phim ${eta}` : ''}`}</Text>
        </View>
      )}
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
            {`Đã chạy ${span(r.now - j.start)} · `}{f.dk?.dung || f.dk?.cho ? 'đang đứng chờ' : j.eta ? `xong khoảng ${hm(j.eta)} (còn ${span(j.eta - r.now)})` : j.total ? 'đang tính giờ xong' : `từ ${hm(j.start)}`}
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
      {f.doi ? (
        <View style={{ borderRadius: 11, padding: 10, gap: 2, backgroundColor: 'rgba(245,196,81,0.12)' }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: AM }}>{`${f.doi.ly === 'uu' ? 'Đang nhường phim được ưu tiên' : 'Đang chờ card đồ họa'} · đã chờ ${span(r.now - f.doi.tu)}`}</Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: C.text }}>
            {`Phim ${nameOf(f.doi.film)} đang dùng${f.doi.text ? `: ${f.doi.text}` : ''}${f.doi.den > r.now ? `, tới khoảng ${hm(f.doi.den)}` : ''}. ${f.doi.ly === 'uu' ? 'Phim đó render xong là phim này tự chạy tiếp.' : 'Việc không cần card vẫn làm tiếp.'}`}
          </Text>
        </View>
      ) : !!f.dk?.cho && <Text style={{ fontSize: 13, lineHeight: 18, color: AM }}>{`Đang nhường máy cho phim ${nameOf(f.dk.cho)}, phim đó render xong là tự chạy tiếp.`}</Text>}
      {!!f.giu?.length && <Text style={{ fontSize: 13, lineHeight: 18, color: AM }}>{`Vì ưu tiên phim này nên render của phim ${f.giu.map(nameOf).join(', ')} đang phải đứng chờ.`}</Text>}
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
        <Text style={{ fontSize: 14, lineHeight: 20, color: C.text }} numberOfLines={3}><Text style={{ color: C.grey }}>Tiếp theo: </Text>{next.t}</Text>
      )}
      {/* 4.7.6: bỏ khi trùng giờ bắt đầu (cùng một việc) */}
      {!r.idle && act && act.at - r.since > 120 && <Text style={{ fontSize: 12, color: C.grey }}>{`Việc mới nhất lúc ${hm(act.at)}: ${viec(act)}`}</Text>}
    </View>
  );
}
