// Ghi nhớ ai đánh bi nào, số lá mỗi người và bài của A.
export type P = 'A' | 'B' | 'C';
export type Opp = 'B' | 'C';
export type Ev =
  | { t: 'tap'; p: P; b: number } // p đánh bi b vào lỗ và hạ lá b; chạm bi đã vào lỗ là p hạ theo
  | { t: 'down'; b: number } // A hạ lá b, chạm lại thì lấy về
  | { t: 'back'; p: P; b: number } // ghi nhầm: trả bi b trong ô của p về khay
  // Các việc bên dưới có từ bản cũ, 'hit' và 'last' chỉ còn để đọc ván đã lưu.
  | { t: 'hit'; p: P; b: number; in: boolean; ke?: P[]; f?: 1 | 2; d?: number } // ke: chỉ có ở ván lưu từ bản cũ; f: bốc 1 lá phạt (d là lá A bốc); 1 = mất lượt, 2 = rớt bi lạ, vẫn giữ lượt
  | { t: 'adj'; p: P; n: 1 | -1; d?: number } // sửa số lá bằng tay, không đổi lượt
  | { t: 'draw'; p: P; f?: 1; d?: number }
  | { t: 'turn'; p: P }
  | { t: 'last'; p: Opp; b: number };

export type Saved = {
  phase: 'setup' | 'play';
  n: number; // số lá của ván này
  dn: number; // số lá chọn trong Cài đặt, dùng từ ván sau
  a: number[];
  brk: P;
  game: number;
  sc: Record<P, number>;
  nm: Record<P, string>; // tên tự đặt, rỗng là chưa đặt
  ord: 1 | -1; // thứ tự đánh: 1 là A, B, C; -1 là A, C, B
  ev: Ev[];
};

export type State = {
  turn: P;
  pot: Set<number>;
  cnt: Record<P, number>;
  a: number[];
  hand: number[]; // mọi lá A từng cầm trong ván, theo thứ tự, gồm cả lá đã hạ
  kn: Record<Opp, Set<number>>;
  last: Record<Opp, number | null>;
  out: Record<P, number[]>;
  hit: Record<P, number[]>;
  over: P | null;
};

const NX: Record<P, P> = { A: 'B', B: 'C', C: 'A' }; // ván lưu từ bản cũ luôn theo thứ tự này
export const order = (s: Saved): P[] => (s.ord === 1 ? ['A', 'B', 'C'] : ['A', 'C', 'B']);
export const next = (s: Saved, p: P): P => { const o = order(s); return o[(o.indexOf(p) + 1) % 3]; };
export const NAME_MAX = 8;
const clean = (x: unknown) => (typeof x === 'string' ? [...x.normalize('NFC')].slice(0, NAME_MAX).join('') : '');
export const setName = (s: Saved, p: P, x: string): Saved => ({ ...s, nm: { ...s.nm, [p]: clean(x) } });
export const name = (s: Saved, p: P) => s.nm[p].trim() || p;
// Tên rút gọn cho dòng điểm: ít chữ nhất mà ba người vẫn khác nhau.
export function tag(s: Saved, p: P): string {
  const cut = (q: P, k: number) => [...name(s, q)].slice(0, k).join('');
  let k = 1;
  while (k < NAME_MAX && new Set([cut('A', k), cut('B', k), cut('C', k)]).size < 3) k++;
  return cut(p, k);
}
export const R = (r: number) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[r] ?? String(r);
export const CHAIN = 30; // ai tới mốc này thì chuỗi ván kết thúc
export const OPPS: Opp[] = ['B', 'C'];

export function newGame(prev?: Saved): Saved {
  return {
    phase: 'setup',
    n: prev?.dn ?? 6,
    dn: prev?.dn ?? 6,
    a: [],
    brk: prev?.brk ?? 'A',
    game: prev ? prev.game : 1,
    sc: prev?.sc ?? { A: 0, B: 0, C: 0 },
    nm: prev?.nm ?? { A: '', B: '', C: '' },
    ord: prev?.ord ?? 1,
    ev: [],
  };
}

// Đổi số lá: đang chia bài thì áp dụng ngay, đang chơi thì để ván sau.
export function setCards(s: Saved, n: number): Saved {
  return s.phase === 'setup' ? { ...s, n, dn: n, a: s.a.slice(0, n) } : { ...s, dn: n };
}

const int = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
const isP = (x: unknown): x is P => x === 'A' || x === 'B' || x === 'C';

const okD = (d: unknown) => d === undefined || int(d, 1, 13);

function okEv(e: any): e is Ev {
  if (!e || typeof e !== 'object') return false;
  if (e.t === 'hit') return isP(e.p) && int(e.b, 1, 15) && typeof e.in === 'boolean' && (e.ke === undefined || (Array.isArray(e.ke) && e.ke.every(isP))) && okD(e.d) && (e.f === undefined || e.f === 1 || e.f === 2);
  if (e.t === 'tap') return isP(e.p) && int(e.b, 1, 15);
  if (e.t === 'back') return isP(e.p) && int(e.b, 1, 15);
  if (e.t === 'down') return int(e.b, 1, 13);
  if (e.t === 'adj') return isP(e.p) && (e.n === 1 || e.n === -1) && okD(e.d);
  if (e.t === 'draw') return isP(e.p) && okD(e.d);
  if (e.t === 'turn') return isP(e.p);
  return e.t === 'last' && (e.p === 'B' || e.p === 'C') && int(e.b, 1, 13);
}

// Đọc dữ liệu đã lưu: bản cũ thì bổ sung, chỗ nào hỏng thì thay bằng mặc định.
export function load(text: string | null): Saved {
  let o: any = null;
  try {
    o = text ? JSON.parse(text) : null;
  } catch {}
  if (!o || typeof o !== 'object') return newGame();
  const n = int(o.n, 5, 8) ? o.n : 6;
  const pt = (x: unknown) => (int(x, 0, 99999) ? x : 0);
  const a = (Array.isArray(o.a) ? o.a : []).filter((r: unknown) => int(r, 1, 13)).slice(0, n) as number[];
  const s: Saved = {
    phase: o.phase === 'play' && a.length === n ? 'play' : 'setup',
    n,
    dn: int(o.dn, 5, 8) ? o.dn : n,
    a,
    brk: isP(o.brk) ? o.brk : 'A',
    game: int(o.game, 1, 99999) ? o.game : 1,
    sc: { A: pt(o.sc?.A), B: pt(o.sc?.B), C: pt(o.sc?.C) },
    nm: { A: clean(o.nm?.A), B: clean(o.nm?.B), C: clean(o.nm?.C) },
    ord: o.ord === -1 ? -1 : 1,
    ev: [],
  };
  if (s.phase === 'play' && Array.isArray(o.ev)) s.ev = o.ev.filter(okEv);
  if (s.phase === 'setup') return { ...setCards(s, s.dn), a: [...new Set(a)].slice(0, s.dn) };
  return s;
}

// Cú chạm bi b khi p đang đánh có tính không.
const taps = (st: State, p: P, b: number) => (b > 13 ? !st.pot.has(b) : p === 'A' ? st.a.includes(b) : st.cnt[p] > 0 && !st.out[p].includes(b));

// Trả bi về khay là bỏ đúng cú chạm đã ghi bi đó, kể cả khi sau nó còn việc khác.
// Lá của A luôn hạ theo bi, nên trả lá của A (hoặc bi 14, 15) là bỏ mọi cú chạm bi đó.
// Không thấy cú chạm nào (bi ghi từ bản cũ) thì giữ lại 'back' để derive tự sửa.
function live(ev: Ev[]): Ev[] {
  let out: Ev[] = [];
  for (const e of ev) {
    if (e.t !== 'back') { out.push(e); continue; }
    const all = e.p === 'A' || e.b > 13;
    const left = out.filter((x) => !((x.t === 'tap' && x.b === e.b && (all || x.p === e.p)) || (x.t === 'down' && x.b === e.b && e.p === 'A')));
    if (left.length === out.length) out.push(e);
    else out = left;
  }
  return out;
}

export function derive(S: Saved): State {
  const ev = live(S.ev);
  const st: State = {
    turn: S.brk,
    pot: new Set(),
    cnt: { A: S.n, B: S.n, C: S.n },
    a: [...S.a],
    hand: [],
    kn: { B: new Set(), C: new Set() },
    last: { B: null, C: null },
    out: { A: [], B: [], C: [] },
    hit: { A: [], B: [], C: [] },
    over: null,
  };
  const drop = (p: P, b: number) => {
    if (p === 'A') {
      st.a = st.a.filter((r) => r !== b); // bi đã vào lỗ thì mọi lá cùng số đều hạ
    } else {
      st.cnt[p] = Math.max(0, st.cnt[p] - 1);
      st.kn[p].delete(b);
    }
    if (!st.out[p].includes(b)) st.out[p].push(b);
  };
  for (const e of ev) {
    if (e.t === 'tap') {
      const { p, b } = e;
      if (!taps(st, p, b)) continue;
      st.pot.add(b);
      if (b > 13) continue;
      // Ăn theo: A có lá này, hoặc app biết chắc B, C đang cầm, thì tự hạ.
      const who = new Set<P>([p, ...OPPS.filter((q) => st.kn[q].has(b))]);
      if (st.a.includes(b)) who.add('A');
      for (const q of who) {
        drop(q, b);
        if (!st.hit[q].includes(b)) st.hit[q].push(b);
      }
    } else if (e.t === 'back') {
      const { p, b } = e;
      st.hit[p] = st.hit[p].filter((r) => r !== b);
      if (st.out[p].includes(b)) {
        st.out[p] = st.out[p].filter((r) => r !== b);
        if (p === 'A') st.a.push(b);
        else st.cnt[p]++;
      }
      if (!(['A', 'B', 'C'] as P[]).some((q) => st.out[q].includes(b))) st.pot.delete(b);
    } else if (e.t === 'down') {
      if (st.a.includes(e.b)) drop('A', e.b);
      else if (st.out.A.includes(e.b)) {
        st.out.A = st.out.A.filter((r) => r !== e.b);
        st.a.push(e.b);
      }
    } else if (e.t === 'hit') {
      const { p, b } = e;
      if (st.pot.has(b)) continue; // bi đã vào lỗ, bỏ qua lần ghi trùng
      if (b <= 13 && !st.hit[p].includes(b)) st.hit[p].push(b);
      if (p !== 'A' && b <= 13 && !e.in) st.kn[p].add(b);
      if (e.in) {
        st.pot.add(b);
        if (b <= 13) {
          // Ăn ké tự động: ai chắc chắn đang cầm lá này (đã đánh bi đó mà chưa vào) thì hạ theo.
          const who = new Set<P>([p, ...(e.ke ?? []), ...OPPS.filter((q) => st.kn[q].has(b))]);
          if (st.a.includes(b)) who.add('A');
          for (const q of who) drop(q, b);
          for (const q of OPPS) st.kn[q].delete(b);
        }
      }
      if (e.f) {
        if (p !== 'A') st.cnt[p]++;
        else if (e.d) st.a.push(e.d);
      }
      st.turn = e.in && e.f !== 1 ? p : NX[p];
    } else if (e.t === 'adj') {
      if (e.p !== 'A') st.cnt[e.p] = Math.max(0, st.cnt[e.p] + e.n);
      else if (e.d && e.n === 1) st.a.push(e.d);
      else if (e.d) {
        const i = st.a.lastIndexOf(e.d);
        if (i >= 0) st.a.splice(i, 1);
      }
    } else if (e.t === 'draw') {
      if (e.p === 'A') {
        if (e.d) st.a.push(e.d);
      } else st.cnt[e.p]++;
      if (e.f) st.turn = NX[e.p];
    } else if (e.t === 'turn') st.turn = e.p;
    else if (e.t === 'last') {
      st.kn[e.p] = new Set([e.b]);
      st.cnt[e.p] = 1;
      st.last[e.p] = e.b;
    }
  }
  for (const p of OPPS) if (st.last[p] && (st.cnt[p] !== 1 || !st.kn[p].has(st.last[p]!))) st.last[p] = null;
  st.cnt.A = st.a.length;
  const all = [...S.a, ...S.ev.map((e) => ((e.t === 'hit' || e.t === 'adj' || e.t === 'draw') && e.p === 'A' && e.d) || 0)];
  st.hand = [...new Set(all)].filter((r) => st.a.includes(r) || st.out.A.includes(r));
  // Ai hết bài thì thắng ván: ưu tiên người vừa đánh (dọn sạch trong lượt của mình).
  const zero = (['A', 'B', 'C'] as P[]).filter((p) => st.cnt[p] === 0);
  if (zero.length) {
    const lastHit = [...ev].reverse().find((e) => e.t === 'hit' || e.t === 'tap');
    st.over = lastHit && 'p' in lastHit && zero.includes(lastHit.p) ? lastHit.p : zero[0];
  }
  return st;
}

// Lá A có thể bốc: không trùng lá đang cầm hay số đã hạ.
export const drawable = (st: State, no?: number) =>
  Array.from({ length: 13 }, (_, i) => i + 1).filter((r) => r !== no && !st.pot.has(r) && !st.a.includes(r) && !st.out.A.includes(r));

// Việc e có làm đổi gì trên màn hình không.
export function changes(S: Saved, e: Ev): boolean {
  if (e.t !== 'tap' && e.t !== 'turn' && e.t !== 'back') return true;
  const st = derive(S);
  if (e.t === 'back') return e.b > 13 ? st.pot.has(e.b) : st.hit[e.p].includes(e.b) || st.out[e.p].includes(e.b);
  if (e.t === 'turn') return st.turn !== e.p;
  return !st.over && taps(st, e.p, e.b);
}
