// 4.8.1 anh chọn mẫu B: dưới thanh CPU luôn chỉ 3 ô phim (ô 1 = phim đang chạy VGA, ô 2-3 = phim đang đợi),
// chạm ô là đổi phim. Hai tập làm chung một phiên (gấu Bắc Cực tập A + phần 2) gộp một ô.
// Ô của phim đang xem gói đủ tin: đang làm gì, chạy bao lâu, render tới đâu, chờ card, xong lúc nào, và 1 hàng nút nhỏ.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Film } from './api';

import { AM, Text } from './fs';
import { CHU_NUT, Ico, NUT, type TenIco } from './ico';

type Cmd = (c: Record<string, unknown>, done: string) => Promise<void>;
const two = (n: number) => String(n).padStart(2, '0');
const hm = (t: number) => { const d = new Date(t * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

export type Nhom = { key: string; films: Film[]; main: Film; hang: number; vga: boolean; cho: boolean };

// thứ tự (khớp widget, wg.py trên PC): Claude đang làm/sửa > Ưu tiên > chờ bạn duyệt > đang chạy VGA > đang làm việc nhẹ > đứng yên.
// 2026-12-24: PC tự chuyển Ưu tiên sang phim khác khi render xong trong lúc Claude vẫn sửa phim cũ, nên phim Claude đang làm đứng đầu.
const hang = (x: Film) =>
  x.claude?.s === 'lam' ? 0 : x.dk?.uu ? 1 : x.gates.some((g) => g.state === 'cho') ? 2 : x.vga ? 3 : x.run && !x.run.idle ? 4 : 5;
const moiNhat = (x: Film) => Math.max(x.updated, x.ds?.at ?? 0, x.run?.last ?? 0, x.claude?.last ?? 0);

export function nhom(films: Film[]): Nhom[] {
  const m = new Map<string, Film[]>();
  for (const x of films) {
    const k = x.ds?.ref && films.some((y) => y.id === x.ds!.ref) ? x.ds.ref : x.id;
    m.set(k, [...(m.get(k) ?? []), x]);
  }
  return [...m.entries()]
    .map(([key, fs]) => {
      const main = fs.find((x) => x.gates.some((g) => g.state === 'cho')) ?? fs.find((x) => x.id === key) ?? fs[0];
      return { key, films: fs, main, hang: Math.min(...fs.map(hang)), vga: fs.some((x) => x.vga), cho: fs.some((x) => x.gates.some((g) => g.state === 'cho')) };
    })
    .sort((a, b) => (Math.min(...a.films.map((x) => x.ghim || 999)) - Math.min(...b.films.map((x) => x.ghim || 999))) || a.hang - b.hang || Math.max(...b.films.map(moiNhat)) - Math.max(...a.films.map(moiNhat)));
}

/** Tên ngắn cho ô: lấy từ tiêu đề bảng việc ("Phim hải ly và sói bản 16: sửa…" -> "Hải ly và sói bản 16"). */
export function tenNgan(n: Nhom, ten: (x: Film) => string) {
  const ds = n.films.map((x) => x.ds).find((d) => d && !d.ref && d.title);
  let t = ds ? ds.title.split(':')[0].replace(/^(?:làm\s+)?phim\s+/i, '').trim() : ten(n.main);
  t = t.replace(/\s+bản\s+\d+\s*$/i, ''); // "Hải ly và sói bản 16" -> "Hải ly và sói": ô nhỏ, số bản xem ở ô bên dưới
  if (n.films.length > 1) t = t.replace(/\s*[,(]?\s*(tập|phần)\s.*$/i, '');
  return t.slice(0, 1).toUpperCase() + t.slice(1);
}

export function trangNgan(n: Nhom) {
  const x = n.main;
  const ds = n.films.map((y) => y.ds).find((d) => d && !d.ref && d.list.length);
  const cur = ds?.list.find((y) => y.s === '✱');
  if (n.cho) return { t: 'Chờ bạn duyệt', col: AM };
  if (n.films.some((y) => y.dk?.dung)) return { t: 'Tạm dừng', col: C.grey };
  if (n.films.some((y) => y.doi)) return { t: 'Chờ card', col: C.grey };
  if (n.films.some((y) => y.run?.job)) return { t: 'Đang render', col: C.accent };
  if (cur) return { t: cur.t, col: n.vga ? C.accent : x.run && !x.run.idle ? AM : C.grey };
  if (x.steps.every((y) => y.state === 'done')) return { t: 'Đã xong phim', col: C.accent };
  return { t: 'Đang nghỉ', col: C.grey };
}

export function BaO({ ds, cur, pick, cat, ten }: { ds: Nhom[]; cur?: string; pick: (id: string) => void; cat: (ids: string[]) => void; ten: (x: Film) => string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 7 }}>
      {ds.slice(0, 3).map((n) => {
        const on = n.films.some((x) => x.id === cur);
        const tt = trangNgan(n);
        const t = tenNgan(n, ten);
        return (
          <Press
            key={n.key}
            label={`Mở phim ${t}`}
            onPress={() => (tap(), pick(n.main.id))}
            onLongPress={() => Alert.alert(`Cất ${t}?`, 'Chỉ ẩn trong app, PC vẫn làm tiếp, file vẫn còn. Xem lại ở mục Phim khác.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Cất', onPress: () => cat(n.films.map((x) => x.id)) }])}
            style={[{ flex: 1, minWidth: 0, minHeight: 58, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 7, gap: 2, borderWidth: 1.5, borderColor: on ? (n.vga ? C.accent : 'rgba(255,255,255,0.45)') : 'rgba(255,255,255,0.08)' }, G.pill, on && { backgroundColor: n.vga ? 'rgba(65,214,124,0.13)' : 'rgba(255,255,255,0.10)' }]}
          >
            <Text style={{ color: C.text, fontSize: 13, fontWeight: '800' }} numberOfLines={1}>{t}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {n.vga && <View style={{ backgroundColor: C.accent, borderRadius: 4, paddingHorizontal: 3 }}><Text style={{ color: '#000', fontSize: 9.5, fontWeight: '900' }}>VGA</Text></View>}
              <Text style={{ flex: 1, color: tt.col, fontSize: 11.5 }} numberOfLines={1}>{tt.t}</Text>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

/** Đồng hồ nhảy từng giây (chỉ dòng này vẽ lại). */
function Dem({ since }: { since: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor(Date.now() / 1000 - since));
  const h = Math.floor(s / 3600);
  return <Text style={{ fontSize: 15, fontWeight: '800', color: AM, fontVariant: ['tabular-nums'] }}>{`${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`}</Text>;
}

/** 4.10.1 anh (mẫu mau_dt_frame_render.png): "thanh tiến ... chạy số fame xong và số fame hết màu xanh chạy 1 dòng",
 *  "không cần thời gian thực nhưng tiến độ chạy trên app gần như thực". PC báo frame xong / tổng và tốc độ; giữa hai lần hỏi
 *  app tự cho số nhích theo tốc độ đó (không vượt quá 90 giây dự đoán, không vượt tổng), lần báo sau thì khớp lại số thật. */
function DongFrame({ fr, dung }: { fr: NonNullable<Film['frame']>; dung: boolean }) {
  const [, setT] = useState(0);
  const hien = useRef(fr.k);
  useEffect(() => {
    const t = setInterval(() => setT((x) => x + 1), 500);
    return () => clearInterval(t);
  }, []);
  const nhan = useRef({ at: 0, t: 0 }); // giờ app nhận số mới (không dùng đồng hồ PC: đồng hồ điện thoại có thể lệch)
  if (nhan.current.at !== fr.at) nhan.current = { at: fr.at, t: Date.now() };
  const troi = Math.min(90, Math.max(0, (Date.now() - nhan.current.t) / 1000));
  const doan = dung ? fr.k : Math.min(fr.n, Math.floor(fr.k + fr.v * troi));
  // số không tụt lùi khi lần báo sau thấp hơn số đã đoán một chút; lệch nhiều (lượt render mới) thì nhận số thật
  hien.current = doan >= hien.current || hien.current - doan > 40 ? doan : hien.current;
  const k = hien.current;
  const xong = k >= fr.n;
  const pt = fr.n ? Math.min(100, (k / fr.n) * 100) : 0;
  const phut = Math.round(fr.v * 60);
  return (
    <View style={{ gap: 3 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Text style={{ fontSize: 14.5, fontWeight: '800', color: C.text, fontVariant: ['tabular-nums'] }}>
          <Text style={{ color: '#3ecf8e' }}>{xong ? '✓ ' : ''}{k}</Text>
          <Text style={{ color: C.grey, fontWeight: '600' }}>{` / ${fr.n} frame`}</Text>
        </Text>
        <View style={{ flex: 1, height: 11, borderRadius: 6, backgroundColor: '#1d2b24', overflow: 'hidden' }}>
          <View style={{ width: `${pt}%`, height: '100%', borderRadius: 6, backgroundColor: '#34c47f', overflow: 'hidden', alignItems: 'flex-end' }}>
            {!xong && !dung && <View style={{ width: 26, height: '100%', backgroundColor: 'rgba(255,255,255,0.35)' }} />}
          </View>
        </View>
        <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#3ecf8e', fontVariant: ['tabular-nums'] }}>{`${Math.floor(pt)}%`}</Text>
      </View>
      <Text style={{ fontSize: 12, color: C.grey }} numberOfLines={1}>
        {xong ? `Đã render xong ${fr.n} frame` : dung ? 'Đang dừng, số frame đứng yên' : [phut > 0 && `~${phut} frame/phút`, fr.eta && `xong khoảng ${hm(fr.eta)}`, fr.canh.length && fr.canh.length < 16 && `cảnh ${fr.canh.join(', ')}`].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

/** Ô thông tin của phim đang xem: thay thẻ "Đã xong x bước", thẻ Đang chạy, khung Phim đang dừng và 4 nút to. */
export function OPhim({ n, f, pick, cmd, nameOf, moBuoc, onBuoc }: { n?: Nhom; f: Film; pick: (id: string) => void; cmd: Cmd; nameOf: (id: string) => string; moBuoc?: boolean; onBuoc?: () => void }) {
  const r = f.run;
  const ds = (n?.films ?? [f]).map((x) => x.ds).find((d) => d && !d.ref && d.list.length) ?? null;
  const ok = ds ? ds.list.filter((x) => x.s === '✓').length : f.steps.filter((x) => x.state === 'done').length;
  const all = ds ? ds.list.length : 10;
  const dang = ds ? ds.list.filter((x) => x.s === '✱') : r ? r.list.filter((x) => x.s === '✱') : [];
  const ke = (ds ?? r)?.list.find((x) => x.s === '○');
  const j = r?.job;
  const pct = j?.frac != null ? Math.round(j.frac * 100) : null;
  const bad = r?.errs.filter((x) => x.fixed === 0) ?? [];
  const nghi = !r || r.idle;
  const doneAll = f.steps.every((x) => x.state === 'done') && !f.sua;
  const head = f.dk?.dung ? 'Tạm dừng' : f.sua ? 'Đang sửa lại' : doneAll ? 'Đã xong phim' : f.vga ? 'Đang chạy VGA' : nghi ? 'Đang nghỉ' : 'Đang làm';
  const col = f.dk?.dung || (nghi && !f.vga) ? C.grey : f.vga ? C.accent : AM;
  const phu = [
    r && !r.idle && r.since ? `từ ${hm(r.since)}` : f.claude?.last ? `làm lần cuối ${hm(f.claude.last)}` : '',
    f.eta && !doneAll && !f.sua && !f.redo ? `phim xong ~${hm(f.eta.at)}` : '',
  ].filter(Boolean).join(' · ');
  return (
    <View style={[{ borderRadius: 16, padding: 12, gap: 8, borderWidth: 1, borderColor: f.vga ? 'rgba(65,214,124,0.5)' : C.line }, G.card]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }} numberOfLines={1}>{nameOf(f.id)}</Text>
          <Text style={{ fontSize: 12.5, color: col, fontWeight: '700' }} numberOfLines={1}>{head}{phu ? <Text style={{ fontWeight: '400', color: C.grey }}>{` · ${phu}`}</Text> : null}</Text>
        </View>
        {r && !r.idle && r.since > 0 ? <Dem since={r.since} /> : null}
      </View>
      {(n?.films.length ?? 0) > 1 && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {n!.films.map((x) => (
            <Press key={x.id} label={`Xem ${nameOf(x.id)}`} onPress={() => (tap(), pick(x.id))} style={{ flex: 1, minHeight: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: x.id === f.id ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.05)' }}>
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: x.id === f.id ? C.text : C.grey }}>{`${x.vga ? 'VGA · ' : ''}${nameOf(x.id).replace(/^.*?(tập|phần)\s/i, (m, k) => `${k[0].toUpperCase()}${k.slice(1)} `)}`}</Text>
            </Press>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }}>
          <View style={{ width: `${(ok / all) * 100}%`, height: '100%', backgroundColor: C.accent }} />
        </View>
        <Text style={{ fontSize: 12.5, color: C.grey, fontVariant: ['tabular-nums'] }}>{`${ok}/${all}`}</Text>
      </View>
      {!!f.frame && !!j && <DongFrame fr={f.frame} dung={!!(f.dk?.dung || f.dk?.cho)} />}
      {/* 4.8.4 anh: thẻ trên và ô Bước dưới trùng ý. Thẻ chỉ còn MỘT dòng nói phim đang làm gì hay đang chờ gì;
          danh sách việc xem ở ô Bước. Thứ tự: lệnh đang chạy > đang chờ gì > việc đang làm (✱) > việc kế. */}
      {/* 4.8.4 anh: hai ô trùng ý gộp còn dòng này; chạm để bung danh sách việc ngay dưới ô phim */}
      <Press label={moBuoc ? 'Thu danh sách việc' : 'Xem danh sách việc'} onPress={() => (tap(), onBuoc?.())}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)' }}>
      <View style={{ flex: 1 }}>
      {(() => {
        const S = { fontSize: 13.5, lineHeight: 19, color: C.text } as const;
        if (j) return (
          <Text style={S} numberOfLines={1}>
            <Text style={{ fontWeight: '700', color: AM }}>{pct != null ? `${pct}% ` : '✱ '}</Text>
            {`${j.text}${j.total ? ` · xong ${j.done.length}/${j.total} cảnh` : ''}${f.dk?.dung || f.dk?.cho ? ' · đang đứng chờ' : j.eta ? ` · xong khoảng ${hm(j.eta)}` : ''}`}
          </Text>
        );
        if (f.doi) return <Text style={{ ...S, color: AM }} numberOfLines={1}>{`${f.doi.ly === 'uu' ? 'Nhường phim làm trước' : 'Chờ card'}: ${nameOf(f.doi.film)}${f.doi.den > Date.now() / 1000 ? ` tới khoảng ${hm(f.doi.den)}` : ''}`}</Text>;
        if (f.dk?.cho) return <Text style={{ ...S, color: AM }} numberOfLines={1}>{`Nhường máy cho ${nameOf(f.dk.cho)}`}</Text>;
        if (dang.length) return <Text style={S} numberOfLines={1}><Text style={{ color: AM, fontWeight: '800' }}>{'✱ '}</Text>{dang[0].t}</Text>;
        if (f.nhac?.cho || ke) return <Text style={S} numberOfLines={1}><Text style={{ color: C.grey }}>Việc kế: </Text>{f.nhac?.cho || ke?.t}</Text>;
        return <Text style={{ ...S, color: C.grey }} numberOfLines={1}>{doneAll ? 'Đã xong các việc' : 'Danh sách việc'}</Text>;
      })()}
      </View>
      <Text style={{ fontSize: 12.5, color: C.grey, fontVariant: ['tabular-nums'] }}>{`${ok}/${all} việc ${moBuoc ? '⌄' : '›'}`}</Text>
      </Press>
      {bad.length > 0 && <Text style={{ fontSize: 13, color: C.red }} numberOfLines={1}>{`Lỗi chưa sửa: ${bad.length} · ${bad[0].scene != null ? `cảnh ${bad[0].scene + 1}: ` : ''}${bad[0].text}`}</Text>}
      {f.claude?.s === 'tat' && <Text style={{ fontSize: 13, color: C.red }}>App Claude trên PC đang tắt, nhắc làm chưa tới được.</Text>}
      {!doneAll && !f.moi && <Nut f={f} cmd={cmd} />}
    </View>
  );
}

/** Chữ trong nút: vừa thì đứng giữa, dài hơn nút thì chạy qua lại để đọc hết. */
function ChuChay({ t, col }: { t: string; col: string }) {
  const [cw, setCw] = useState(0);
  const [tw, setTw] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const tran = cw > 0 && tw > cw + 1;
  useEffect(() => {
    x.setValue(0);
    if (!tran) return;
    const d = tw - cw;
    const a = Animated.loop(Animated.sequence([
      Animated.delay(900),
      Animated.timing(x, { toValue: -d, duration: d * 45, easing: Easing.linear, useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(x, { toValue: 0, duration: d * 45, easing: Easing.linear, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [tran, tw, cw, x]);
  const st = { ...CHU_NUT, color: col }; // 4.9.4: một cỡ chữ cho mọi nút
  return (
    <View style={{ alignSelf: 'stretch', overflow: 'hidden', alignItems: tran ? 'flex-start' : 'center' }} onLayout={(e) => setCw(e.nativeEvent.layout.width)}>
      {/* đo bề rộng thật của chữ (ẩn) */}
      <View style={{ position: 'absolute', width: 400, opacity: 0 }} pointerEvents="none">
        <Text style={[st, { alignSelf: 'flex-start' }]} onLayout={(e) => setTw(e.nativeEvent.layout.width)}>{t}</Text>
      </View>
      <Animated.View style={{ width: tran ? tw : undefined, transform: [{ translateX: x }] }}>
        <Text numberOfLines={1} style={st}>{t}</Text>
      </Animated.View>
    </View>
  );
}

/** 4.8.4 anh: còn 3 nút một hàng: Dừng (bật thì thành Chạy tiếp), Làm trước (lên đầu hàng luân phiên), Ra widget
 *  (widget màn hình chính theo phim này, một phim một lúc). Nhắc bỏ khỏi hàng nút vì PC tự luân phiên nhắc; vẫn còn dòng
 *  chữ nhỏ "Nhắc Claude làm ngay" dưới hàng nút cho lúc cần nhắc tay (phim ngoài luân phiên, phim PC đã thôi nhắc). */
function Nut({ f, cmd }: { f: Film; cmd: Cmd }) {
  const [wait, setWait] = useState('');
  const [err, setErr] = useState('');
  const d = f.dk;
  const k0 = `${d?.dung}${d?.uu}${d?.sat}${f.nhac?.bam}`;
  const prev = useRef(k0);
  useEffect(() => {
    if (prev.current !== k0) (prev.current = k0, setWait(''));
  }, [k0]);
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
  const daNhac = !!f.nhac && f.nhac.bam > f.nhac.toi;
  // Bấm: nút lún + rung, quay vòng tới khi PC nhận. Đang bật: nền vàng đặc, chữ đen.
  const B = (k: string, t: string, done: string, on: boolean, ico: TenIco) => (
    <Pressable key={k} accessibilityRole="button" accessibilityLabel={t} accessibilityState={{ selected: on, busy: wait === k }} onPress={() => go(k, done)}
      style={({ pressed }) => [NUT, { flex: 1, borderColor: on ? AM : C.line, backgroundColor: on ? AM : 'rgba(255,255,255,0.05)' },
        pressed && { transform: [{ scale: 0.95 }], backgroundColor: on ? '#d9a93a' : 'rgba(255,255,255,0.16)' }, !!wait && wait !== k && { opacity: 0.5 }]}>
      {wait === k ? <ActivityIndicator size="small" color={on ? '#000' : AM} /> : <><Ico k={ico} col={on ? '#000' : C.text} s={15} /><View style={{ flexShrink: 1 }}><ChuChay t={t} col={on ? '#000' : C.text} /></View></>}
    </Pressable>
  );
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {d.dung ? B('chay', 'Chạy tiếp', 'Đã gửi lệnh chạy tiếp.', true, 'chay') : B('dung', 'Dừng', 'Đã gửi lệnh tạm dừng.', false, 'dung')}
        {d.uu ? B('thoi_uu', 'Làm trước', 'Đã thôi làm trước.', true, 'len') : B('uu', 'Làm trước', 'Phim này lên đầu hàng luân phiên.', false, 'len')}
        {d.sat ? B('thoi_sat', 'Ra widget', 'Widget thôi theo phim này.', true, 'widget') : B('sat', 'Ra widget', 'Widget sẽ theo phim này.', false, 'widget')}
      </View>
      {/* 4.9.4 anh: bỏ hẳn dòng "Nhắc Claude làm ngay" (PC tự nhắc theo luân phiên), ô gọn lại */}
      {!!wait && wait !== 'nhac' && <Text style={{ fontSize: 12.5, color: AM }}>Đang gửi lệnh cho PC…</Text>}
      {!!err && <Text style={{ fontSize: 12.5, color: C.red }}>{err}</Text>}
    </View>
  );
}



/** 4.8.1 anh: chỗ trên cùng là tên phim đang xem ▾ (như mẫu A); bấm vào sổ menu đủ các phim 1, 2, 3, 4, 5, 6…, phim đã cất ở cuối. */
function hoiNao(at: number) {
  const m = Math.max(0, Math.round((Date.now() / 1000 - at) / 60));
  return m < 60 ? `${m} phút trước` : m < 48 * 60 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`;
}

export function MenuPhim({ shown, close, ds, cats, nghi = [], cur, pick, cat, boCat, ten, them = [], onThem, ghim, onGhim, onTimLuong }: {
  shown: boolean; close: () => void; ds: Nhom[]; cats: Film[]; nghi?: Film[]; cur?: string; pick: (id: string, daCat: boolean) => void; onTimLuong?: () => void;
  cat: (ids: string[]) => void; boCat: (id: string) => void; ten: (x: Film) => string;
  them?: { id: string; title: string; at: number }[]; onThem?: (id: string, title: string) => void;
  ghim?: string[]; onGhim?: (id: string, on: boolean) => void;
}) {
  const gh = ghim ?? [];
  const [moKhac, setMoKhac] = useState(false);
  const dangLam = (n: Nhom) => n.films.some((x) => gh.includes(x.id) || x.id === cur || hang(x) <= 4);
  const lam = ds.filter(dangLam);
  const khac = ds.filter((n) => !dangLam(n));
  const insets = useSafeAreaInsets();
  const Dong = ({ k, i, t, sub, col, on, vga, go, nut, nutT, ghimId }: { k: string; i: string; t: string; sub: string; col: string; on: boolean; vga?: boolean; go: () => void; nut: () => void; nutT: string; ghimId?: string }) => (
    <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Mở ${t}`} onPress={() => (tap(), go(), close())} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 12, borderRadius: 12 }, on && { backgroundColor: 'rgba(255,255,255,0.10)' }, pressed && { opacity: 0.6 }]}>
      <Text style={{ width: 20, textAlign: 'center', color: ghimId && gh.includes(ghimId) ? C.accent : C.grey, fontSize: 14, fontWeight: '800' }}>{ghimId && gh.includes(ghimId) ? '📌' : i}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>{t}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {vga && <View style={{ backgroundColor: C.accent, borderRadius: 4, paddingHorizontal: 3 }}><Text style={{ color: '#000', fontSize: 9.5, fontWeight: '900' }}>VGA</Text></View>}
          <Text style={{ flex: 1, color: col, fontSize: 12.5 }} numberOfLines={1}>{sub}</Text>
        </View>
      </View>
      {!!ghimId && !!onGhim && (() => {
        const da = gh.includes(ghimId);
        return (
          <Press label={`${da ? 'Bỏ ghim' : 'Ghim'} ${t}`} onPress={() => (tap(), onGhim(ghimId, !da))} style={[{ height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: 'center', borderWidth: 1, borderColor: C.line }, da && { backgroundColor: C.accent, borderColor: C.accent }]}>
            <Text style={{ color: da ? '#000' : C.grey, fontSize: 12.5, fontWeight: '800' }}>{da ? 'Đã ghim' : 'Ghim'}</Text>
          </Press>
        );
      })()}
      <Press label={`${nutT} ${t}`} onPress={nut} style={{ height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: 'center', borderWidth: 1, borderColor: C.line }}>
        <Text style={{ color: C.grey, fontSize: 12.5, fontWeight: '700' }}>{nutT}</Text>
      </Press>
    </Pressable>
  );
  return (
    <Modal visible={shown} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} onPress={close}>
        <View style={[{ marginTop: insets.top + 58, marginHorizontal: 10, maxHeight: '75%', borderRadius: 18, paddingVertical: 6, backgroundColor: '#1c1c1e', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }]}>
          <ScrollView>
            {/* 4.10.0 anh: nút tự bấm tìm luồng đang làm phim, nối luồng với đúng phim (TimLuong.tsx) */}
            {!!onTimLuong && (
              <Pressable accessibilityRole="button" accessibilityLabel="Tìm luồng đang làm" onPress={() => (tap(), close(), onTimLuong())}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 12, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' }, pressed && { opacity: 0.6 }]}>
                <Text style={{ width: 20, textAlign: 'center', fontSize: 15 }}>🔍</Text>
                <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: '700' }}>Tìm luồng đang làm</Text>
                <Text style={{ color: C.grey, fontSize: 12.5 }}>nối luồng với phim</Text>
              </Pressable>
            )}
            {/* 4.10.0 anh: "bỏ bớt menu dưới", "cần dọn dể nhìn đúng luồn làm": chỉ hiện phim đang làm (Claude làm, render, chờ duyệt)
                và phim ghim; phim xong, đang nghỉ, đứng yên, đã cất gập vào một dòng "Phim khác" */}
            {lam.map((n, i) => {
              const tt = trangNgan(n);
              return Dong({ k: n.key, i: String(i + 1), t: tenNgan(n, ten), sub: tt.t, col: tt.col, on: n.films.some((x) => x.id === cur), vga: n.vga, go: () => pick(n.main.id, false), nut: () => (close(), cat(n.films.map((x) => x.id))), nutT: 'Cất', ghimId: n.main.id });
            })}
            {khac.length + nghi.length + cats.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Phim khác" onPress={() => (tap(), setMoKhac(!moKhac))} style={({ pressed }) => [{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 }, pressed && { opacity: 0.6 }]}>
                <Text style={{ color: C.grey, fontSize: 12.5, fontWeight: '800' }}>{`${moKhac ? '▾' : '▸'} PHIM KHÁC: XONG, NGHỈ, ĐÃ CẤT (${khac.length + nghi.length + cats.length})`}</Text>
              </Pressable>
            )}
            {moKhac && khac.map((n, i) => {
              const tt = trangNgan(n);
              return Dong({ k: n.key, i: String(lam.length + i + 1), t: tenNgan(n, ten), sub: tt.t, col: tt.col, on: n.films.some((x) => x.id === cur), vga: n.vga, go: () => pick(n.main.id, false), nut: () => (close(), cat(n.films.map((x) => x.id))), nutT: 'Cất', ghimId: n.main.id });
            })}
            {moKhac && nhom(nghi).map((n, i) => {
              const tt = trangNgan(n);
              return Dong({ k: n.key, i: String(ds.length + i + 1), t: tenNgan(n, ten), sub: `Đứng yên · ${tt.t}`, col: C.grey, on: n.films.some((x) => x.id === cur), vga: n.vga, go: () => pick(n.main.id, true), nut: () => (close(), cat(n.films.map((x) => x.id))), nutT: 'Cất', ghimId: n.main.id });
            })}
            {moKhac && cats.length > 0 && <Text style={{ color: C.grey, fontSize: 12, fontWeight: '700', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 }}>{`ĐÃ CẤT (${cats.length})`}</Text>}
            {moKhac && cats.map((x) => {
              const n1 = nhom([x])[0];
              const tt = trangNgan(n1);
              return Dong({ k: x.id, i: '·', t: tenNgan(n1, ten), sub: tt.t, col: tt.col, on: x.id === cur, vga: x.vga, go: () => pick(x.id, true), nut: () => (close(), boCat(x.id)), nutT: 'Đưa lên' });
            })}
            {/* 4.9.5 anh: "làm sao tôi tự đưa vô để xem": phim có trên PC (có bảng cảnh) mà chưa hiện, bấm Thêm là PC đưa vào danh sách */}
            {/* 4.10.0 anh: "bỏ bớt menu dưới", "cần dọn dể nhìn đúng luồn làm": bỏ mục Thêm phim từ PC (PC tự thấy phim mới, nút Tìm luồng thay) */}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}
