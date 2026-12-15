import { ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, LinearGradient, Polygon, Polyline, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

// Hình học bàn: nỉ 200 x 100, gốc ở góc trên trái.
export type V = [number, number];
export const GOLD = '#ffd23f';
const FH = 100;
const BR = 5.6;
const COL = ['#f1ede4', '#f2c200', '#1f56c9', '#d42323', '#5b2a9a', '#f07316', '#138a4a', '#7a1d1d', '#151515'];
const PK: V[] = [[-1.5, -1.5], [100, -4], [201.5, -1.5], [-1.5, 101.5], [100, 104], [201.5, 101.5]];
const TR = PK[2];
const SP = PK[1];
const ORANGE = '#ffb070';
const BLUE = '#7fd1ff';

const U = (a: V, b: V): V => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};
const along = (a: V, u: V, k: number): V => [a[0] + u[0] * k, a[1] + u[1] * k];
const ghostOf = (o: V, pk: V): V => along(o, U(o, pk), -2 * BR);
const str = (pts: V[]) => pts.map((p) => p.join(',')).join(' ');

function Arrow({ a, b, c = GOLD, w = 1.4, o = 1 }: { a: V; b: V; c?: string; w?: number; o?: number }) {
  const u = U(a, b);
  const h = w * 3.2;
  const m = along(b, u, -h);
  const n: V = [-u[1] * h * 0.55, u[0] * h * 0.55];
  return (
    <G opacity={o}>
      <Line x1={a[0]} y1={a[1]} x2={m[0]} y2={m[1]} stroke={c} strokeWidth={w} strokeLinecap="round" />
      <Polygon points={str([b, [m[0] + n[0], m[1] + n[1]], [m[0] - n[0], m[1] - n[1]]])} fill={c} />
    </G>
  );
}
const ToPk = ({ o, p = TR }: { o: V; p?: V }) => <Arrow a={along(o, U(o, p), BR + 1.5)} b={along(p, U(o, p), -3)} />;

// Vệt sáng mờ dần bằng vài nét chồng nhau, nhẹ hơn bộ lọc làm mờ.
const Path = ({ pts, c }: { pts: V[]; c?: string }) => (
  <G>
    {[6.4, 4.6, 3].map((w) => (
      <Polyline key={w} points={str(pts)} fill="none" stroke={c ?? GOLD} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={0.11} />
    ))}
    <Polyline points={str(pts)} fill="none" stroke={c ?? '#fff'} strokeWidth={1.3} strokeDasharray={c ? '2.5 2' : '4 2.6'} strokeLinejoin="round" />
  </G>
);

function Label({ x, y, t, c = '#fff', s = 6, a = 'middle' }: { x: number; y: number; t: string; c?: string; s?: number; a?: 'middle' | 'start' | 'end' }) {
  const p = { x, y, fontSize: s * 1.25, fontWeight: '800' as const, textAnchor: a };
  return (
    <G>
      <SvgText {...p} fill="#08130d" stroke="#08130d" strokeWidth={2} strokeLinejoin="round" opacity={0.8}>{t}</SvgText>
      <SvgText {...p} fill={c}>{t}</SvgText>
    </G>
  );
}

const Mark = ({ x, y }: { x: number; y: number }) => (
  <G>
    <Circle cx={x} cy={y} r={5} fill="#fff" opacity={0.25} />
    <Circle cx={x} cy={y} r={2.6} fill="#fff" />
    <Circle cx={x} cy={y} r={1.1} fill="#d42323" />
  </G>
);
const Ghost = ({ p }: { p: V }) => <Circle cx={p[0]} cy={p[1]} r={BR} fill="rgba(255,255,255,0.12)" stroke="#fff" strokeWidth={0.8} strokeDasharray="2 1.4" />;
const Dash = ({ a, b, c = '#ff8fa6', w, d = '3.5 2.5', o = 1 }: { a: V; b: V; c?: string; w: number; d?: string; o?: number }) => (
  <Line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeDasharray={d} opacity={o} />
);

function TBall({ p: [x, y], n = 0, id }: { p: V; n?: number; id: string }) {
  const stripe = n > 8;
  const c = COL[stripe ? n - 8 : n];
  return (
    <G>
      <Ellipse cx={x + 0.9} cy={y + 1.6} rx={BR} ry={BR * 0.92} fill="#000" opacity={0.35} />
      {stripe && <Defs><ClipPath id={`${id}b${n}`}><Circle cx={x} cy={y} r={BR} /></ClipPath></Defs>}
      <Circle cx={x} cy={y} r={BR} fill={stripe ? '#f6f2e8' : c} />
      {stripe && <G clipPath={`url(#${id}b${n})`}><Ellipse cx={x} cy={y} rx={BR * 1.05} ry={BR * 0.5} fill={c} /></G>}
      {n > 0 && <Circle cx={x} cy={y} r={BR * 0.52} fill="#fff" />}
      {n > 0 && <SvgText x={x} y={y + (n > 9 ? 1.45 : 1.65)} fontSize={n > 9 ? 4 : 4.6} fontWeight="800" fill="#111" textAnchor="middle">{n}</SvgText>}
      <Ellipse cx={x - 1.9} cy={y - 3} rx={1.7} ry={1} fill="#fff" opacity={0.65} transform={`rotate(-28 ${x - 1.9} ${y - 3})`} />
    </G>
  );
}

export function Table({ id, w, children }: { id: string; w: number; children: ReactNode }) {
  const dia: V[] = [];
  for (let i = 1; i < 8; i++) if (i !== 4) dia.push([25 * i, -4.5], [25 * i, 104.5]);
  for (let i = 1; i < 4; i++) dia.push([-4.5, 25 * i], [204.5, 25 * i]);
  return (
    <Svg width={w} height={(w * 118) / 218} viewBox="-9 -9 218 118">
      <Defs>
        <LinearGradient id={`${id}rail`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#3a2a22" /><Stop offset="1" stopColor="#231812" /></LinearGradient>
        <LinearGradient id={`${id}felt`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#1f8a5e" /><Stop offset="1" stopColor="#176d4a" /></LinearGradient>
      </Defs>
      <Rect x={-9} y={-9} width={218} height={118} rx={9} fill={`url(#${id}rail)`} />
      <Rect x={0} y={0} width={200} height={100} fill={`url(#${id}felt)`} stroke="rgba(0,0,0,0.35)" strokeWidth={1.6} />
      {dia.map(([x, y]) => <Circle key={`${x},${y}`} cx={x} cy={y} r={0.9} fill="#e8dcc0" />)}
      {PK.map(([x, y], i) => {
        const r = i % 3 === 1 ? 6 : 7.2;
        return <G key={i}><Circle cx={x} cy={y} r={r + 1.6} fill="#0f0b09" /><Circle cx={x} cy={y} r={r} fill="#020304" /></G>;
      })}
      {children}
    </Svg>
  );
}

// Điểm đặt đầu cơ trên bi trắng: x, y từ -1 tới 1, y dương là dưới tâm.
export function Spin({ at: [x, y], size = 56, id }: { at: V; size?: number; id: string }) {
  const r = size / 2;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="36%" cy="30%" r="80%"><Stop offset="0" stopColor="#fff" /><Stop offset="0.6" stopColor="#ece7dc" /><Stop offset="1" stopColor="#b3ac9d" /></RadialGradient>
      </Defs>
      <Circle cx={r} cy={r} r={r - 0.5} fill={`url(#${id})`} />
      <Line x1={r} y1={4} x2={r} y2={size - 4} stroke="#000" strokeOpacity={0.22} />
      <Line x1={4} y1={r} x2={size - 4} y2={r} stroke="#000" strokeOpacity={0.22} />
      <Circle cx={r + x * r * 0.72} cy={r + y * r * 0.72} r={size * 0.1} fill="#d42323" stroke="#fff" strokeWidth={1.2} />
    </Svg>
  );
}

// Trong chữ: <em> là vàng, <b> là trắng đậm. cb: bi trắng ra sao sau khi đánh.
export type Tip = { t: string; tag: string; use: string; draw: (id: string) => ReactNode; steps: string[] } & (
  | { spin: V; how: string; cb: string }
  | { two: { t: string; at: V; how: string }[] }
);

export const TIPS: Tip[] = [
  {
    t: 'Tam giác cân', tag: 'Thoát thế chắn', use: 'Bị bi khác <em>chắn đường thẳng</em>: dội 1 băng để chạm bi.',
    draw: (id) => {
      const o: V = [186, BR + 1], g = ghostOf(o, TR), c: V = [62, g[1]], ap: V = [(c[0] + g[0]) / 2, FH - BR];
      return (
        <>
          <Dash a={c} b={g} w={0.8} />
          <Label x={ap[0]} y={g[1] + 11} t="đo khoảng giữa" c="#ffc2cf" s={5.5} />
          <TBall id={id} p={[112, g[1]]} n={12} />
          <Path pts={[c, ap, g]} />
          <Ghost p={g} />
          <Mark x={ap[0]} y={FH - 1.5} />
          <Label x={ap[0] + 5} y={FH - 7} t="ngắm đây" a="start" />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={5} />
        </>
      );
    },
    spin: [0, 0.3], how: 'Giữa, thấp nhẹ. Lực vừa.', cb: 'dội về chạm bi rồi dừng gần đó.',
    steps: ['Bi trắng và <b>bi ảo</b> cách băng xa bằng nhau.', 'Ngắm <b>điểm giữa</b> ở băng đối diện.', 'Góc tới bằng góc dội: bi trắng về đúng bi ảo.'],
  },
  {
    t: 'Bi sát băng', tag: 'Vào lỗ góc', use: 'Bi của bạn <em>dính sát băng</em>, gần lỗ góc.',
    draw: (id) => {
      const o: V = [150, BR], c: V = [60, 48], g = ghostOf(o, TR);
      return (
        <>
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <Path pts={[g, [g[0] - 0.137 * 30, g[1] + 0.99 * 30]]} c={BLUE} />
          <Label x={g[0] + 4} y={g[1] + 16} t="chạm băng + bi" s={5.5} a="start" />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={7} />
        </>
      );
    },
    spin: [-0.5, 0], how: 'Lệch về phía băng (áp phê nghịch). Lực vừa.', cb: 'dội băng ra giữa bàn.',
    steps: ['Ngắm để bi trắng <b>chạm băng và bi cùng lúc</b>.', 'Áp phê về phía băng, bi đi sát băng.', 'Đánh vừa lực, mạnh quá bi nảy khỏi băng.'],
  },
  {
    t: 'Bi gần băng', tag: 'Chọn áp phê', use: 'Sau khi chạm, bi trắng <em>có đụng băng</em> hay không?',
    draw: (id) => {
      const o: V = [160, 34], g = ghostOf(o, TR), c: V = [g[0] - 0.334 * 50, g[1] + 0.943 * 50], u = U(o, TR);
      const tg: V = [u[1], -u[0]], k = (g[1] - BR) / -tg[1];
      const r1: V = [g[0] + tg[0] * k, BR], r2: V = [r1[0] + tg[0] * 30, BR - tg[1] * 30], dw: V = [g[0] - 29.5, g[1] + 5.2];
      return (
        <>
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <ToPk o={o} />
          <Path pts={[g, r1, r2]} c={ORANGE} />
          <Label x={r2[0] - 3} y={r2[1] + 3} t="đụng băng" c={ORANGE} s={5.5} a="end" />
          <Path pts={[g, dw]} c={BLUE} />
          <Label x={dw[0] + 6} y={dw[1] + 12} t="không đụng" c={BLUE} s={5.5} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={3} />
        </>
      );
    },
    two: [{ t: 'Đụng băng', at: [0.5, 0], how: 'nghịch' }, { t: 'Không đụng', at: [-0.5, 0.4], how: 'bên băng, thấp' }],
    steps: ['Đánh giữa: bi trắng đi <b>vuông góc</b> hướng bi, đụng băng.', 'Đụng băng: <b>áp phê nghịch</b> để khỏi dội lệch.', 'Không muốn đụng: <b>thấp + bên băng</b>, bi trắng kéo ra.'],
  },
  {
    t: 'Ngắm bi ảo', tag: 'Cắt góc', use: 'Bi <em>không thẳng hàng</em> với lỗ: ngắm điểm chạm.',
    draw: (id) => {
      // Góc cắt khoảng 30 độ.
      const o: V = [130, 40], g = ghostOf(o, TR), c: V = [g[0] - 82, g[1]], u = U(o, TR), tg: V = [g[0] - u[1] * 34, g[1] + u[0] * 34];
      return (
        <>
          <Dash a={TR} b={[o[0] - (TR[0] - o[0]) * 0.25, o[1] - (TR[1] - o[1]) * 0.25]} w={0.7} d="2 2" />
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <Label x={g[0] - 12} y={g[1] - 7} t="bi ảo" />
          <Path pts={[g, tg]} c={BLUE} />
          <Label x={tg[0] + 4} y={tg[1] + 10} t="bi trắng đi" c={BLUE} s={5.5} />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={4} />
        </>
      );
    },
    spin: [0, 0], how: 'Chính giữa. Lực vừa.', cb: 'đi gần vuông góc với hướng bi vào lỗ.',
    steps: ['Kẻ đường từ <b>lỗ qua giữa bi</b>.', 'Bi ảo nằm sát sau bi, trên đường đó.', 'Đánh bi trắng vào <b>tâm bi ảo</b>.'],
  },
  {
    t: 'Đánh dừng', tag: 'Giữ chỗ', use: 'Bi <em>thẳng hàng</em> với lỗ, muốn bi trắng đứng lại.',
    draw: (id) => {
      const o: V = [160, 20], g = ghostOf(o, TR), c = along(g, U(o, TR), -80);
      return (
        <>
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <Label x={g[0] - 4} y={g[1] + 15} t="bi trắng dừng đây" s={5.5} />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={2} />
        </>
      );
    },
    spin: [0, 0.55], how: 'Dưới tâm một chút. Lực chắc tay.', cb: 'đứng yên ngay chỗ chạm.',
    steps: ['Bi trắng, bi và lỗ <b>thẳng hàng</b>.', 'Đánh <b>dưới tâm</b>, lực chắc.', 'Xa thì đánh thấp hơn, gần thì thấp ít.'],
  },
  {
    t: 'Đánh lùi', tag: 'Khỏi rớt bi trắng', use: 'Bi <em>sát miệng lỗ</em>: đánh thẳng dễ rớt theo bi trắng, bị phạt.',
    draw: (id) => {
      const o: V = [180, 10], g = ghostOf(o, TR), u = U(o, TR), c = along(g, u, -50), bk = along(g, u, -80);
      return (
        <>
          <Path pts={[c, g]} />
          <Path pts={[[g[0] - u[1] * 3, g[1] + u[0] * 3], [bk[0] - u[1] * 3, bk[1] + u[0] * 3]]} c={BLUE} />
          <Label x={bk[0] + 2} y={bk[1] + 13} t="bi trắng lùi về" c={BLUE} s={5.5} />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={6} />
        </>
      );
    },
    spin: [0, 0.85], how: 'Thấp hẳn dưới tâm. Ra cơ dứt khoát.', cb: 'kéo lùi lại theo đường thẳng.',
    steps: ['Đánh <b>thấp hẳn</b> dưới tâm.', 'Bi vào lỗ, bi trắng kéo lùi lại.', 'Không bị rớt bi trắng, không bị phạt.'],
  },
  {
    t: 'Đôn bi 14, 15', tag: 'Luật bida bài', use: 'Bi 14/15 <em>nằm chắn trước</em> bi của bạn.',
    draw: (id) => {
      const o: V = [172, 14], b = ghostOf(o, TR), u = U(o, TR), g = ghostOf(b, o), c = along(g, u, -70);
      return (
        <>
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={b} n={14} />
          <TBall id={id} p={o} n={9} />
          <Label x={b[0] - 6} y={b[1] + 15} t="14 đẩy 9" s={5.5} />
        </>
      );
    },
    spin: [0, 0.3], how: 'Giữa, thấp nhẹ. Lực vừa.', cb: 'dừng sau 14/15.',
    steps: ['Chỉ đôn khi <b>14/15 và bi của bạn</b> thẳng hướng lỗ.', 'Đánh thẳng vào 14/15, nó đẩy bi của bạn vào.', 'Hợp lệ: <b>hạ lá</b> và đánh tiếp.'],
  },
  {
    t: 'Chạm an toàn', tag: 'Khỏi bị phạt', use: '<em>Không có cú chắc</em>: đừng ăn liều, chạm nhẹ cho hợp lệ.',
    draw: (id) => {
      const c: V = [60, 60], o: V = [118, 86], u: V = [0.8, 0.6], g = along(o, u, -2 * BR), t: V = [g[0] + 0.6 * 14, g[1] - 0.8 * 14];
      return (
        <>
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <Arrow a={along(o, u, BR + 1)} b={along(o, u, (FH - BR - o[1]) / u[1])} />
          <Label x={o[0] + 17} y={FH - 3} t="chạm băng" s={5.5} a="start" />
          <Path pts={[g, t]} c={BLUE} />
          <Label x={t[0] - 30} y={t[1] + 2} t="bi trắng nấp" c={BLUE} s={5.5} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={1} />
          <TBall id={id} p={[t[0] + 9, t[1] - 7]} n={11} />
          <TBall id={id} p={[162, 60]} n={13} />
        </>
      );
    },
    spin: [0, 0.2], how: 'Giữa, thấp nhẹ. Lực nhẹ, vừa đủ tới băng.', cb: 'lăn nhẹ ra, nấp sau bi khác.',
    steps: ['Chạm <b>đúng bi của bạn</b> trước.', 'Cho <b>1 bi chạm băng</b> là hợp lệ.', 'Để bi trắng dừng sau bi khác, khó cho người sau.'],
  },
  {
    t: 'Đánh theo', tag: 'Điều bi trắng', use: 'Muốn bi trắng <em>chạy tới</em> chỗ đánh bi kế tiếp.',
    draw: (id) => {
      const o: V = [150, 26], g = ghostOf(o, TR), u = U(o, TR), a = Math.atan2(u[1], u[0]) + Math.PI / 6, a2 = a + Math.PI / 6;
      const d: V = [Math.cos(a), Math.sin(a)], c = along(g, d, -70), nx = along(g, [Math.cos(a2), Math.sin(a2)], 34);
      return (
        <>
          <Path pts={[c, g]} />
          <Dash a={g} b={along(g, d, 30)} c="#fff" w={0.6} d="1.5 2" o={0.6} />
          <Path pts={[g, nx]} c={BLUE} />
          <Ghost p={g} />
          <Ghost p={nx} />
          <Label x={nx[0] - 6} y={nx[1] + 14} t="bi trắng tới đây" c={BLUE} s={5.5} />
          <ToPk o={o} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={8} />
          <TBall id={id} p={[186, 72]} n={10} />
        </>
      );
    },
    spin: [0, -0.6], how: 'Trên tâm. Lực vừa, ra cơ dài.', cb: 'chạy tới, lệch khoảng 30° so với hướng đánh.',
    steps: ['Đánh <b>trên tâm</b> bi trắng.', 'Cắt góc vừa: bi trắng lệch khoảng <b>30°</b> rồi lăn tới.', 'Bi thẳng hàng thì bi trắng chạy theo vào lỗ: <b>đừng</b> đánh theo.'],
  },
  {
    t: 'Cân bi lỗ giữa', tag: 'Lỗ hẹp', use: 'Bi <em>gần lỗ giữa</em>: cân cho bi vào giữa hai mép lỗ.',
    draw: (id) => {
      const o: V = [112, 22], g = ghostOf(o, SP), u = U(o, SP), c: V = [g[0] - u[0] * 60 + 14, g[1] - u[1] * 60], tg: V = [g[0] + u[1] * 26, g[1] - u[0] * 26];
      return (
        <>
          <Polygon points={str([SP, [SP[0] - 34, 42], [SP[0] + 34, 42]])} fill={GOLD} opacity={0.12} />
          <Label x={SP[0] - 36} y={46} t="vùng vào chắc" c="#ffe27a" s={5.5} />
          <Dash a={SP} b={[o[0] - (SP[0] - o[0]) * 0.6, o[1] - (SP[1] - o[1]) * 0.6]} w={0.7} d="2 2" />
          <Path pts={[c, g]} />
          <Ghost p={g} />
          <Path pts={[g, tg]} c={BLUE} />
          <ToPk o={o} p={SP} />
          <TBall id={id} p={c} />
          <TBall id={id} p={o} n={11} />
        </>
      );
    },
    spin: [0, 0.3], how: 'Giữa, thấp nhẹ. Lực nhẹ đến vừa.', cb: 'đi ngang, ở lại giữa bàn.',
    steps: ['Bi phải nằm trong <b>vùng vàng</b>, xéo quá là dội mép.', 'Kẻ đường từ <b>giữa miệng lỗ qua bi</b>, ngắm bi ảo.', 'Đánh nhẹ: bi vào lỗ giữa không cần mạnh.'],
  },
];
