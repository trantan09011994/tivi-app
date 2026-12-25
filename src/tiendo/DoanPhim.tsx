// 4.8.4 anh: "Như app pc đoạn 1 2 3 4 để tôi thấy trước để tiện sửa cảnh, hông đợi tới xong mới sửa".
// Màu đã chốt + nháp: viền nét đứt, nhãn NHÁP tím nhạt. Đoạn = câu thoại, chia y như app Tiny Life Studio trên PC (tiendo/doan.py dùng chính hàm của app đó).
// - Hàng ô đoạn trên trang chính, đúng thứ tự 1 2 3..., chỉ khác màu: xanh xong, vàng đang render, xám chưa,
//   xanh dương mới sửa, đỏ có lỗi chờ sửa. Dải luôn bắt đầu từ đoạn 1.
// - Chạm ô: xem to toàn màn (video 720 px H.264, PC chỉ ghép khi bấm). Hết đoạn tự sang đoạn xong kế; PC ghép sẵn đoạn kế.
// - 4.9.2: chạm vào hình là hiện vòng đỏ ngay (khoanh trên video 720 đang dừng, không tải khung gốc), gõ lỗi, Lưu. Lỗi lưu trên máy (đóng app vẫn còn),
//   gửi một lần cho phiên Claude của phim (PC lưu ảnh khung có vòng đỏ, chỉ render lại đoạn sai).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ScrollViewInstance, ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, PanResponder, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ico } from './ico';
import { MA_LOI, type NhomLoi } from './maloi';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppActive } from '../apps/active';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Conn } from './api';
import { AM, Text } from './fs';

export type Doan = { i: number; text: string; t0: number; t1: number; f0: number; n: number; k: number; st: 'xong' | 'dang' | 'chua' | 'loi'; ink: boolean; v: number; ban: 'dep' | 'nhap'; coNhap?: boolean };
type GopyLoi = { so: number; doan: number; khung_phim: number; loi: string; st: 'gui' | 'cho' | 'dang' | 'xong'; ban?: 'dep' | 'nhap'; pham?: 'ca' | 'doan'; ap?: number[] };
type Gopy = { lan: string; gui_luc: number; cho: boolean; loi: GopyLoi[] };
type DS = { luu?: Loi[]; xoa?: string[]; co: boolean; tls?: string; run?: string; dur?: number; doan?: Doan[]; gopy?: Gopy[] };
export type Loi = { id: string; doan: number; ban?: 'dep' | 'nhap'; pham?: 'ca' | 'doan'; k: number; x: number; y: number; r: number; text: string; at: number; ma?: string };

const XANH = '#41d67c';
const DUONG = '#5ab0ff';
const DO = '#ff5b4f';
const TIM = '#c9b8ff';
const GRAY = 'rgba(255,255,255,0.14)';
const FPS = 30;
const KEY = 'td.loi.v1';
const q = (c: Conn) => `k=${encodeURIComponent(c.pc!.key)}`;
const mp4 = (c: Conn, film: string, d: Doan) => `${c.pc!.url}/doan/mp4?film=${film}&i=${d.i}&ban=${d.ban}&v=${d.v}_${d.k}&${q(c)}`;
const khung = (c: Conn, film: string, d: Doan, k: number, w: number) => `${c.pc!.url}/doan/khung?film=${film}&i=${d.i}&ban=${d.ban}&f=${k}&w=${w}&v=${d.v}_${d.k}&${q(c)}`;
const giay = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- lỗi đã lưu trên máy ----------
const nghe = new Set<() => void>();
let BO: Record<string, Loi[]> | null = null;
async function boLoi() {
  if (!BO) BO = JSON.parse((await AsyncStorage.getItem(KEY).catch(() => null)) || '{}') || {};
  return BO!;
}
async function ghiLoi(film: string, ds: Loi[]) {
  const b = await boLoi();
  b[film] = ds;
  await AsyncStorage.setItem(KEY, JSON.stringify(b)).catch(() => {});
  nghe.forEach((f) => f());
}
// Danh sách lỗi chưa gửi dùng chung với app PC (PC giữ notes\gopy_<phim>\luu.json). Máy mất nối PC: vẫn lưu tại máy,
// việc thêm/sửa/xoá xếp vào hàng chờ, nối lại thì đẩy lên theo id (không mất, không nhân đôi; id đã xoá không sống lại).
type Op = { t: 'luu'; loi: Loi } | { t: 'xoa'; id: string };
const KEY_CHO = 'td.loi.cho.v1';
async function hangCho(): Promise<Record<string, Op[]>> {
  return JSON.parse((await AsyncStorage.getItem(KEY_CHO).catch(() => null)) || '{}') || {};
}
async function dayLen(film: string, conn: Conn, op: Op) {
  if (!conn.pc) return false;
  try {
    const r = await fetch(`${conn.pc.url}/lenh`, { method: 'POST', headers: { 'X-Key': conn.pc.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(op.t === 'luu' ? { type: 'loi_luu', film, loi: op.loi } : { type: 'loi_xoa', film, id: op.id }) });
    return r.ok;
  } catch {
    return false;
  }
}
async function lamLoi(film: string, conn: Conn, op: Op) {
  const b = await boLoi();
  const cu = b[film] ?? [];
  await ghiLoi(film, op.t === 'luu' ? [...cu.filter((x) => x.id !== op.loi.id), op.loi] : cu.filter((x) => x.id !== op.id));
  if (await dayLen(film, conn, op)) return;
  const h = await hangCho();
  h[film] = [...(h[film] ?? []), op].slice(-100);
  await AsyncStorage.setItem(KEY_CHO, JSON.stringify(h)).catch(() => {});
}
/** Mỗi lần lấy danh sách đoạn từ PC: đẩy hàng chờ lên trước, xong thì lấy danh sách của PC làm chuẩn. */
async function dongBo(film: string, conn: Conn, d: DS) {
  const h = await hangCho();
  const ops = h[film] ?? [];
  let i = 0;
  for (; i < ops.length; i++) if (!(await dayLen(film, conn, ops[i]))) break;
  if (i) (h[film] = ops.slice(i), await AsyncStorage.setItem(KEY_CHO, JSON.stringify(h)).catch(() => {}));
  if (i < ops.length || !d.luu) return false; // còn việc chưa đẩy được: giữ danh sách trên máy
  const b = await boLoi();
  if (JSON.stringify(b[film] ?? []) !== JSON.stringify(d.luu)) await ghiLoi(film, d.luu);
  return i > 0; // có đẩy lên thì lấy lại danh sách cho khớp
}
export function useLoi(film: string) {
  const [ds, setDs] = useState<Loi[]>([]);
  useEffect(() => {
    const f = () => void boLoi().then((b) => setDs([...(b[film] ?? [])]));
    f();
    nghe.add(f);
    return () => void nghe.delete(f);
  }, [film]);
  return ds;
}

// ---------- danh sách đoạn từ PC ----------
const NHO: Record<string, DS> = {};
export function useDoan(film: string, conn: Conn) {
  const [d, setD] = useState<DS | null>(NHO[film] ?? null);
  const hien = useAppActive();
  const cu = useRef('');
  const lay = useCallback(async () => {
    if (!conn.pc) return;
    try {
      const r = await fetch(`${conn.pc.url}/doan?film=${film}&${q(conn)}`, { headers: { 'X-Key': conn.pc.key } });
      if (r.ok) {
        const txt = await r.text();
        const j = JSON.parse(txt) as DS;
        NHO[film] = j;
        // 4.9.4 (mượt): 5 giây hỏi một lần nhưng chỉ vẽ lại khi PC có gì mới (trước mỗi lần hỏi là vẽ lại cả dải ô và màn xem)
        if (cu.current !== txt) (cu.current = txt, setD(j));
        if (await dongBo(film, conn, j)) setTimeout(() => void lay(), 300);
      }
    } catch {}
  }, [film, conn.pc?.url, conn.pc?.key]);
  useEffect(() => {
    if (!hien || !conn.pc) return;
    void lay();
    const t = setInterval(lay, 5_000); // 4.9.2: 5 giây cho màu ô đoạn theo kịp PC; chỉ khi app đang mở trang này; khóa máy hay rời trang là thôi hỏi
    return () => clearInterval(t);
  }, [hien, lay, conn.pc]);
  return { d, lay };
}

/** Màu ô đoạn: đỏ có lỗi chờ sửa > xanh dương mới sửa > theo trạng thái render. */
function mau(d: Doan, cho: Set<number>, moiSua: Set<number>) {
  if (d.st === 'dang') return AM; // 4.9.2 (giống app PC): đang render luôn vàng, lỗi thấy ở ký hiệu dưới ô
  if (cho.has(d.i)) return DO;
  if (moiSua.has(d.i)) return DUONG;
  if (d.ban === 'nhap' && d.st === 'xong') return TIM; // nháp: tím như chú thích, không lẫn với bản đẹp
  return d.st === 'xong' ? XANH : d.st === 'loi' ? DO : GRAY;
}

function tinhLoi(d: DS | null, luu: Loi[]) {
  const cho = new Set(luu.map((x) => x.doan));
  const moiSua = new Set<number>();
  for (const g of d?.gopy ?? []) for (const x of g.loi) {
    (x.st === 'xong' ? moiSua : cho).add(x.doan - 1);
    if (x.st === 'xong') for (const a of x.ap ?? []) moiSua.add(a - 1); // đoạn áp cùng cách sửa
  }
  for (const i of moiSua) if (luu.some((x) => x.doan === i)) moiSua.delete(i);
  return { cho, moiSua };
}

/** Hàng ô đoạn trên trang chính. */
export function DoanHang({ film, conn, w }: { film: string; conn: Conn; w: number }) {
  const { d } = useDoan(film, conn);
  const luu = useLoi(film);
  const [mo, setMo] = useState<number | null>(null);
  useEffect(() => setMo(null), [film]); // đổi phim ở ▾: không mở nhầm đoạn của phim trước
  const sv = useRef<ScrollViewInstance>(null);
  const daCuon = useRef('');
  const ds = d?.doan ?? [];
  const { cho, moiSua } = useMemo(() => tinhLoi(d, luu), [d, luu]);
  const W = Math.floor((w - 2 * 9) / 2.6); // 4.8.4 anh: ô to hơn, dùng khoảng trống dưới
  const H = Math.round(W * 16 / 9);
  const dang = ds.findIndex((x) => x.st === 'dang');
  // có nháp mới lúc đang mở trang: báo một dòng
  const nhapTruoc = useRef<Set<number> | null>(null);
  const [moiNhap, setMoiNhap] = useState<number[]>([]);
  useEffect(() => {
    const nay = new Set(ds.filter((x) => x.ban === 'nhap' && x.st === 'xong').map((x) => x.i));
    if (nhapTruoc.current) {
      const moi = [...nay].filter((i) => !nhapTruoc.current!.has(i));
      if (moi.length) (setMoiNhap(moi), tap());
    }
    nhapTruoc.current = nay;
  }, [ds.map((x) => `${x.ban}${x.st}`).join()]);
  // 4.8.4 anh: dải đoạn luôn bắt đầu từ đoạn 1 (trước tự cuộn tới đoạn đang render, nhìn như đoạn 4, 5, 6 đứng đầu)
  useEffect(() => {
    if (daCuon.current === film) return;
    daCuon.current = film;
    sv.current?.scrollTo({ x: 0, animated: false });
  }, [film]);
  if (!conn.pc || !d?.co || !ds.length) return null;
  const xong = ds.filter((x) => x.st === 'xong');
  const xem = xong.reduce((a, x) => a + x.t1 - x.t0, 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <Text style={{ fontSize: 15.5, fontWeight: '800', color: C.text }}>Đoạn phim</Text>
        <Text style={{ flex: 1, fontSize: 12.5, color: C.grey }} numberOfLines={1}>{`đẹp ${xong.filter((x) => x.ban !== 'nhap').length} · nháp ${xong.filter((x) => x.ban === 'nhap').length} / ${ds.length} · xem được ${giay(xem)} / ${giay(d.dur ?? 0)}`}</Text>
        {!!xong.length && (
          <Press label="Phát nối các đoạn đã xong" onPress={() => (tap(), setMo(xong[0].i))}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Ico k="chay" col={AM} s={13} /><Text style={{ fontSize: 13.5, fontWeight: '800', color: AM }}>Phát nối</Text></View>
          </Press>
        )}
      </View>
      {!!moiNhap.length && (
        <Press label="Xem nháp mới" onPress={() => (tap(), setMo(moiNhap[0]), setMoiNhap([]))} style={{ borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: 'rgba(201,184,255,0.16)' }}>
          <Text style={{ fontSize: 13.5, color: '#c9b8ff', fontWeight: '700' }}>{`Có nháp mới: đoạn ${moiNhap.map((i) => i + 1).join(', ')} · chạm để xem ›`}</Text>
        </Press>
      )}
      <ScrollView ref={sv} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {ds.map((x) => {
          const m = mau(x, cho, moiSua);
          const coHinh = x.k > 0;
          return (
            <Press key={x.i} label={`Đoạn ${x.i + 1}`} onPress={() => (tap(), coHinh ? setMo(x.i) : Alert.alert(`Đoạn ${x.i + 1}`, 'Đoạn này chưa render khung nào.'))}
              style={{ width: W, height: H, borderRadius: 11, overflow: 'hidden', borderWidth: 2, borderColor: m, borderStyle: x.ban === 'nhap' ? 'dashed' : 'solid', backgroundColor: '#111' }}>
              {coHinh && <Image source={{ uri: khung(conn, film, x, x.st === 'dang' ? x.k - 1 : Math.floor(x.k / 2), 240) }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: x.st === 'xong' ? 1 : 0.55 }} resizeMode="cover" />}
              <View style={{ position: 'absolute', left: 5, top: 5, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: coHinh ? '#fff' : C.dim }}>{x.i + 1}</Text>
              </View>
              {/* 4.8.4 anh "Nháp bắt lỗi liền chứ": đoạn mới có bản nháp thì hiện nháp (viền nét đứt + nhãn NHÁP), khoanh lỗi được ngay */}
              {coHinh && x.ban === 'nhap' && (
                <View style={{ position: 'absolute', right: 5, top: 5, backgroundColor: '#c9b8ff', borderRadius: 6, paddingHorizontal: 5 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#000' }}>NHÁP</Text>
                </View>
              )}
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 3, backgroundColor: 'rgba(0,0,0,0.62)' }}>
                <Text style={{ textAlign: 'center', fontSize: 11.5, fontWeight: '700', color: m === 'rgba(255,255,255,0.14)' ? C.grey : m, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                  {x.st === 'dang' ? `${x.k}/${x.n}` : x.st === 'xong' ? `${(x.t1 - x.t0).toFixed(1)}s` : x.st === 'loi' ? 'lỗi render' : 'chưa'}
                </Text>
              </View>
            </Press>
          );
        })}
      </ScrollView>
      {mo != null && <XemDoan film={film} conn={conn} ds={ds} dau={mo} close={() => setMo(null)} cho={cho} moiSua={moiSua} gopy={d?.gopy ?? []} />}
    </View>
  );
}

/** Trình xem toàn màn + khoanh lỗi. 4.9.2 anh: làm giống app PC.
 *  - Đầu màn: ✕ và dòng "Đoạn 1/17" nằm gọn dưới tai thỏ, không đè lên hình (trước vắt nửa trên mép hình).
 *  - Dưới: dải ô video có hình, dài theo thời lượng đoạn, viền màu tự đổi theo PC (xanh lá xong bản đẹp, tím nháp,
 *    vàng đang render kèm số khung, đỏ có lỗi đánh dấu, xanh dương vừa sửa xong, xám chưa làm); ô có lỗi đã khoanh hiện ⚑ số lỗi.
 *  - Chạm vào hình: dừng ngay khung đó và hiện vòng tròn đỏ tại chỗ chạm (kéo vòng để dời, kéo chấm ở mép để to nhỏ),
 *    bảng lỗi hiện liền. Lưu xong trở ra màn xem, chạm hình để khoanh tiếp; cuối cùng Gửi một lần.
 *  - Không tải khung gốc 1080 nữa: khoanh ngay trên video 720 đang dừng (nhẹ, mượt), lùi/tới từng khung bằng tua video. */
function XemDoan({ film, conn, ds, dau, close, cho, moiSua, gopy }: { film: string; conn: Conn; ds: Doan[]; dau: number; close: () => void; cho: Set<number>; moiSua: Set<number>; gopy: Gopy[] }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const xong = ds.filter((x) => x.k > 0);
  const [i, setI] = useState(dau);
  const d = ds.find((x) => x.i === i) ?? xong[0];
  const luu = useLoi(film);
  const [khoanh, setKhoanh] = useState<{ k: number; x: number; y: number } | null>(null);
  const [bao, setBao] = useState('');
  const tuaToi = useRef<{ i: number; k: number } | null>(null);
  // 4.9.2 anh "kéo qua lại các đoạn mượt": địa chỉ video giữ cố định theo đoạn (trước đoạn đang render đổi số khung mỗi
  // 5 giây là nạp lại video giữa chừng); một trình phát dùng suốt, đổi đoạn bằng replace (không tạo lại), có ảnh khung đầu
  // của đoạn mới che lên tới khi video có hình (khỏi nháy đen).
  const nguon = useMemo(() => (d ? mp4(conn, film, d) : null), [film, d?.i, d?.ban, d?.st === 'xong' ? d?.v : 0]);
  const player = useVideoPlayer(nguon ? { uri: nguon } : null, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.play();
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const [coHinh, setCoHinh] = useState(false);
  const daDoi = useRef(false);
  useEffect(() => { setCoHinh(false); daDoi.current = true; }, [nguon]);
  useEffect(() => {
    if (status !== 'readyToPlay' || !daDoi.current) return;
    daDoi.current = false;
    if (!tuaToi.current && !khoanh) player.play();
    const t = setTimeout(() => setCoHinh(true), 180);
    return () => clearTimeout(t);
  }, [status, nguon]);
  // ảnh khung đầu của đoạn kề nạp sẵn (che chỗ đổi đoạn)
  const anhDau = (x: Doan) => khung(conn, film, x, 0, 360);
  useEffect(() => {
    const j = ds.findIndex((x) => x.i === i);
    for (const x of [ds[j - 1], ds[j + 1]]) if (x && x.k > 0) Image.prefetch(anhDau(x)).catch(() => {});
  }, [i]);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  // 4.9.4 anh "khoanh lỗi chưa mượt": trước đây giờ phát (10 lần/giây) nằm ở đây nên cả màn (dải ô, ảnh, nút) vẽ lại 10 lần/giây
  // lúc video chạy. Giờ chỉ 3 chỗ nhỏ cần giờ (chữ giờ, thanh, vạch dọc trên ô) tự nghe giờ phát.
  const ke = xong.find((x) => x.i > i && x.st === 'xong');
  useEffect(() => {
    const s = player.addListener('playToEnd', () => ke && !khoanh && setI(ke.i));
    return () => s.remove();
  }, [player, ke?.i, !!khoanh]);
  useEffect(() => {
    if (ke) fetch(mp4(conn, film, ke), { headers: { Range: 'bytes=0-1' } }).catch(() => {});
  }, [ke?.i]);
  useEffect(() => () => player.pause(), [player]);
  // chạm ký hiệu lỗi dưới ô: về đúng khung lỗi (đổi đoạn thì chờ video sẵn sàng rồi mới tua)
  // hàm cho dải ô giữ nguyên qua các lần vẽ (dải ô chỉ vẽ lại khi đoạn, lỗi hay đoạn đang xem đổi)
  const chon = useCallback((j: number) => setI(j), []);
  const veKRef = useRef<(j: number, k: number) => void>(() => {});
  const veK = useCallback((j: number, k: number) => veKRef.current(j, k), []);
  const veKhung = (j: number, k: number) => {
    tap();
    tuaToi.current = { i: j, k };
    if (j !== i) return setI(j);
    player.pause();
    player.currentTime = (k + 0.5) / FPS;
    tuaToi.current = null;
  };
  veKRef.current = veKhung;
  useEffect(() => {
    const t = tuaToi.current;
    if (status !== 'readyToPlay' || !t || t.i !== i) return;
    player.pause();
    player.currentTime = (t.k + 0.5) / FPS;
    tuaToi.current = null;
  }, [status, i, player]);
  // lỗi theo đoạn: chờ gửi (trên máy), đã gửi đang sửa, đã sửa
  const loiDoan = useMemo(() => {
    const m: Record<number, { cho: number[]; gui: number[]; xong: number[] }> = {};
    const o = (j: number) => (m[j] ??= { cho: [], gui: [], xong: [] });
    for (const x of luu) o(x.doan).cho.push(x.k);
    for (const g of gopy) for (const x of g.loi) (x.st === 'xong' ? o(x.doan - 1).xong : o(x.doan - 1).gui).push(Math.max(0, x.khung_phim - 1));
    return m;
  }, [luu, gopy]);
  useEffect(() => { if (!bao) return; const t = setTimeout(() => setBao(''), 2500); return () => clearTimeout(t); }, [bao]);
  // ô hình video (9:16, vừa khung) để đổi chỗ chạm ra toạ độ trên hình
  const [hop, setHop] = useState({ w: SW, h: SW * 16 / 9 });
  const hinh = useMemo(() => {
    const w = Math.min(hop.w, (hop.h * 9) / 16), h = (w * 16) / 9;
    return { w, h, x: (hop.w - w) / 2, y: (hop.h - h) / 2 };
  }, [hop]);
  const sv = useRef<ScrollViewInstance>(null);
  // dải ô: rộng theo thời lượng (ít nhất 46 px), cuộn theo đoạn đang xem
  const PX = 13;
  const rong = (x: Doan) => Math.max(46, Math.round((x.t1 - x.t0) * PX));
  const viTri = useMemo(() => { let a = 0; return ds.map((x) => { const v = a; a += rong(x) + 4; return v; }); }, [ds]);
  useEffect(() => { const j = ds.findIndex((x) => x.i === i); if (j >= 0) sv.current?.scrollTo({ x: Math.max(0, viTri[j] - SW / 2 + rong(ds[j]) / 2), animated: true }); }, [i, ds.length]);
  if (!d) return null;
  const dai = Math.max(0.1, d.k / FPS);
  const chamHinh = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    const { locationX: lx, locationY: ly } = e.nativeEvent;
    const x = (lx - hinh.x) / hinh.w, y = (ly - hinh.y) / hinh.h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    tap();
    player.pause();
    setKhoanh({ k: Math.max(0, Math.min(d.k - 1, Math.round(player.currentTime * FPS))), x, y });
  };
  const nutTron = { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: 'rgba(255,255,255,0.1)' };
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={close} supportedOrientations={['portrait']}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top }}>
        <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
          <Press label={khoanh ? 'Bỏ khoanh' : 'Đóng'} onPress={() => (tap(), khoanh ? setKhoanh(null) : close())} style={nutTron}>
            <Ico k={khoanh ? 'quay' : 'dong'} col="#fff" s={18} />
          </Press>
          <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: '#fff', fontWeight: '700', fontSize: 14.5, fontVariant: ['tabular-nums'] }}>
            {khoanh ? `Đoạn ${d.i + 1}${d.ban === 'nhap' ? ' nháp' : ''} · khung ${khoanh.k + 1}` : <>{`Đoạn ${d.i + 1} / ${ds.length} · ${d.ban === 'nhap' ? 'Nháp' : 'Bản đẹp'} · `}<GioChu player={player} />{` / ${giay(dai)}`}</>}
          </Text>
          {khoanh ? (
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {([['lui', -1], ['chay', 1]] as const).map(([t, st]) => (
                <Press key={t} label={st === -1 ? 'Lùi một khung' : 'Tới một khung'} onPress={() => { tap(); const k = Math.max(0, Math.min(d.k - 1, khoanh.k + st)); player.currentTime = (k + 0.5) / FPS; setKhoanh({ ...khoanh, k }); }}
                  style={nutTron}>
                  <Ico k={t} col="#fff" s={16} />
                </Press>
              ))}
            </View>
          ) : <View style={{ width: 40 }} />}
        </View>
        <View style={{ flex: 1 }} onLayout={(e) => setHop({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          <VideoView player={player} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} />
          {!coHinh && d.k > 0 && <Image source={{ uri: anhDau(d) }} resizeMode="contain" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />}
          {status === 'loading' && <ActivityIndicator style={{ position: 'absolute', alignSelf: 'center', top: '45%' }} color="#fff" />}
          {status === 'error' && <Text style={{ position: 'absolute', top: '45%', alignSelf: 'center', color: C.grey }}>PC chưa ghép được đoạn này. Thử lại sau.</Text>}
          {khoanh ? (
            <VongKhoanh hinh={hinh} v={khoanh} doi={(x, y, r) => setKhoanh((o) => o && { ...o, x, y, r } as typeof o)} />
          ) : (
            <View accessibilityLabel="Chạm vào hình để khoanh lỗi" onStartShouldSetResponder={() => true} onResponderRelease={chamHinh} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          )}
          {!!bao && (
            <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', bottom: 14, backgroundColor: 'rgba(0,0,0,0.75)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}>
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{bao}</Text>
            </View>
          )}
        </View>
        {khoanh ? (
          <BangLoi film={film} conn={conn} d={d} v={khoanh} xong={(da) => { setKhoanh(null); if (da) setBao('Đã lưu · chạm hình để khoanh tiếp'); }} />
        ) : (
          <View style={{ paddingTop: 8, paddingBottom: insets.bottom + 6, gap: 9 }}>
            <ThanhGio player={player} dai={dai} />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 4 }}>
              {([
                ['truoc', 'Đoạn trước', () => { const t = [...xong].reverse().find((x) => x.i < i); if (t) setI(t.i); }],
                [isPlaying ? 'dung' : 'chay', 'Phát hay dừng', () => (player.playing ? player.pause() : player.play())],
                ['sau', 'Đoạn sau', () => { const t = xong.find((x) => x.i > i); if (t) setI(t.i); }],
              ] as const).map(([t, l, f]) => (
                <Press key={l} label={l} onPress={() => (tap(), f())} style={{ width: 48, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' }}>
                  <Ico k={t} col="#fff" s={20} />
                </Press>
              ))}
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                {luu.length > 0 ? <NutGui film={film} conn={conn} gon /> : <Text style={{ color: C.grey, fontSize: 13 }}>Chạm vào hình để khoanh lỗi</Text>}
              </View>
            </View>
            <DaiO sv={sv} ds={ds} i={i} cho={cho} moiSua={moiSua} loiDoan={loiDoan} conn={conn} film={film} player={player} dai={dai} chon={chon} veKhung={veK} />
          </View>
        )}
      </View>
    </Modal>
  );
}


/** Giờ phát, thanh giờ, vạch dọc: tự nghe giờ phát (vẽ lại riêng, không kéo cả màn). */
type Pl = ReturnType<typeof useVideoPlayer>;
const T0 = { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 };
function GioChu({ player }: { player: Pl }) {
  const { currentTime } = useEvent(player, 'timeUpdate', T0);
  return <>{giay(currentTime)}</>;
}
function ThanhGio({ player, dai }: { player: Pl; dai: number }) {
  const { currentTime } = useEvent(player, 'timeUpdate', T0);
  return (
    <View style={{ height: 4, marginHorizontal: 14, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)' }}>
      <View style={{ width: `${Math.min(100, (currentTime / dai) * 100)}%`, height: '100%', borderRadius: 2, backgroundColor: '#fff' }} />
    </View>
  );
}
function DauDoc({ player, dai }: { player: Pl; dai: number }) {
  const { currentTime } = useEvent(player, 'timeUpdate', T0);
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#fff', left: `${Math.min(100, (currentTime / dai) * 100)}%` }} />;
}

/** Dải ô đoạn dưới màn xem: memo, chỉ vẽ lại khi dữ liệu đổi. */
const DaiO = memo(function DaiO({ sv, ds, i, cho, moiSua, loiDoan, conn, film, player, dai, chon, veKhung }: {
  sv: React.RefObject<ScrollViewInstance | null>; ds: Doan[]; i: number; cho: Set<number>; moiSua: Set<number>;
  loiDoan: Record<number, { cho: number[]; gui: number[]; xong: number[] }>; conn: Conn; film: string; player: Pl; dai: number;
  chon: (j: number) => void; veKhung: (j: number, k: number) => void;
}) {
  const rong = (x: Doan) => Math.max(46, Math.round((x.t1 - x.t0) * 13));
  return (
            <ScrollView ref={sv} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingHorizontal: 10 }}>
              {ds.map((x) => {
                const m = mau(x, cho, moiSua);
                const w = rong(x);
                const L = loiDoan[x.i];
                const n = x.k > 0 ? Math.max(1, Math.round(w / 40)) : 0;
                const dangXem = x.i === i;
                return (
                  <View key={x.i} style={{ width: w, gap: 4 }}>
                  <Press label={`Đoạn ${x.i + 1}`} onPress={() => x.k > 0 && (tap(), chon(x.i))}
                    style={{ width: w, height: 70, borderRadius: 9, overflow: 'hidden', borderWidth: dangXem ? 2.5 : 2, borderColor: dangXem ? '#fff' : m, borderStyle: x.ban === 'nhap' && !dangXem ? 'dashed' : 'solid', backgroundColor: '#161618', flexDirection: 'row' }}>
                    {Array.from({ length: n }, (_, j) => {
                      // khung cố định theo tổng số khung của đoạn: đoạn đang render không đổi ảnh đã có mỗi lần làm mới (khỏi giật)
                      const tong = x.st === 'xong' ? x.k : Math.max(x.k, x.n);
                      const kk = Math.floor(((j + 0.5) / n) * tong);
                      return kk < x.k
                        ? <Image key={j} source={{ uri: khung(conn, film, { ...x, v: x.st === 'xong' ? x.v : 0, k: tong }, kk, 120) }} style={{ flex: 1, height: '100%', opacity: x.st === 'xong' ? 1 : 0.55 }} resizeMode="cover" />
                        : <View key={j} style={{ flex: 1 }} />;
                    })}
                    <View style={{ position: 'absolute', left: 3, top: 3, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 5, paddingHorizontal: 4 }}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: x.k > 0 ? '#fff' : C.dim }}>{x.i + 1}</Text>
                    </View>
                    <View style={{ position: 'absolute', left: 3, bottom: 3, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 5, paddingHorizontal: 4 }}>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: m === GRAY ? C.grey : m, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                        {x.st === 'dang' ? `${x.k}/${x.n}` : x.st === 'xong' ? `${(x.t1 - x.t0).toFixed(1)}s` : x.st === 'loi' ? 'lỗi' : ''}
                      </Text>
                    </View>
                    {dangXem && <DauDoc player={player} dai={dai} />}
                    {/* tam giác ở mép dưới: chỗ từng lỗi trong đoạn */}
                    {L && x.k > 0 && ([[L.cho, DO], [L.gui, AM], [L.xong, DUONG]] as const).flatMap(([ks, c]) => ks.map((k, j) => (
                      <View key={`${c}${j}`} pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: Math.min(w - 9, Math.max(0, (k / Math.max(1, x.n || x.k)) * w - 5)), width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: c }} />
                    )))}
                  </Press>
                  <View style={{ flexDirection: 'row', gap: 3, height: 20 }}>
                    {L && ([['⚑', L.cho, DO, '#fff'], ['➤', L.gui, AM, '#000'], ['✓', L.xong, DUONG, '#fff']] as const).map(([t, ks, c, ch]) => ks.length > 0 && (
                      <Press key={t} label={`${ks.length} lỗi, về khung lỗi`} onPress={() => veKhung(x.i, ks[0])} style={{ height: 20, borderRadius: 6, paddingHorizontal: 5, backgroundColor: c, justifyContent: 'center' }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: ch }}>{`${t}${ks.length}`}</Text>
                      </Press>
                    ))}
                  </View>
                  </View>
                );
              })}
            </ScrollView>
  );
});

/** Vòng đỏ hiện ngay chỗ chạm: kéo vòng để dời, kéo chấm ở mép phải dưới để to nhỏ. */
function VongKhoanh({ hinh, v, doi }: { hinh: { w: number; h: number; x: number; y: number }; v: { x: number; y: number; r?: number }; doi: (x: number, y: number, r: number) => void }) {
  // 4.9.4 (mượt): lúc kéo chỉ vòng tự vẽ lại (trước mỗi lần nhích ngón là cả màn xem + bảng lỗi vẽ lại); thả tay mới báo lên trên.
  const [p, setP] = useState({ x: v.x, y: v.y, r: v.r ?? 0.12 });
  useEffect(() => setP({ x: v.x, y: v.y, r: v.r ?? 0.12 }), [v.x, v.y, v.r]);
  const ref = useRef({ hinh, p, doi });
  ref.current = { hinh, p, doi };
  const goc = useRef({ x: 0, y: 0, r: 0 });
  const moi = useRef({ x: 0, y: 0, r: 0 });
  const kep = (a: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, a));
  const tao = (tinh: (g: { dx: number; dy: number }, h: { w: number; h: number }) => { x: number; y: number; r: number }) => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { goc.current = { ...ref.current.p }; moi.current = { ...ref.current.p }; },
    onPanResponderMove: (_e, g) => { moi.current = tinh(g, ref.current.hinh); setP(moi.current); },
    onPanResponderRelease: () => { const m = moi.current; ref.current.doi(m.x, m.y, m.r); },
    onPanResponderTerminate: () => { const m = moi.current; ref.current.doi(m.x, m.y, m.r); },
  });
  const keo = useMemo(() => tao((g, h) => ({ x: kep(goc.current.x + g.dx / h.w, 0, 1), y: kep(goc.current.y + g.dy / h.h, 0, 1), r: goc.current.r })), []);
  const coDan = useMemo(() => tao((g, h) => ({ ...goc.current, r: kep(goc.current.r + (g.dx + g.dy) / 2 / 1.414 / h.w, 0.04, 0.45) })), []);
  const R = p.r * hinh.w, cx = hinh.x + p.x * hinh.w, cy = hinh.y + p.y * hinh.h;
  const ch = R * 0.707;
  return (
    <>
      <View {...keo.panHandlers} style={{ position: 'absolute', left: cx - R, top: cy - R, width: 2 * R, height: 2 * R, borderRadius: R, borderWidth: 3, borderColor: '#ff3b30', backgroundColor: 'rgba(255,59,48,0.06)' }} />
      <View {...coDan.panHandlers} hitSlop={14} style={{ position: 'absolute', left: cx + ch - 11, top: cy + ch - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: '#ff3b30', borderWidth: 2.5, borderColor: '#fff' }} />
    </>
  );
}

/** Bảng lỗi (mẫu đã duyệt 4.8.4): 8 ô nhóm lỗi, lỗi chi tiết, ✎ ghi thêm, Cả phim / Đoạn này, Lưu. Nằm dưới hình, không che vòng. */
function BangLoi({ film, conn, d, v, xong }: { film: string; conn: Conn; d: Doan; v: { k: number; x: number; y: number; r?: number }; xong: (da: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const [nhom, setNhom] = useState<NhomLoi | null>(null);
  const [chi, setChi] = useState<string | null>(null);
  const [chu, setChu] = useState('');
  const [go, setGo] = useState(false);
  const [pham, setPham] = useState<'ca' | 'doan'>('ca');
  const chon = (g: NhomLoi) => {
    tap();
    setNhom(g);
    setChi(null);
    setPham(g.pham);
    if (!g.chi.length) setGo(true);
  };
  const luuLoi = async () => {
    const ten = nhom ? (chi ? nhom.chi.find((c) => c.ma === chi)?.ten : '') : '';
    if (!nhom && !chu.trim()) return Alert.alert('Chọn một ô lỗi trước đã');
    if (nhom?.ma === 'KHAC' && !chu.trim()) return (setGo(true), Alert.alert('Gõ vài chữ lỗi gì'));
    tap();
    const dau = nhom && nhom.ma !== 'KHAC' ? `${nhom.ten}${ten ? ` · ${ten}` : ''}` : '';
    const text = dau && chu.trim() ? `${dau}: ${chu.trim()}` : dau || chu.trim();
    await lamLoi(film, conn, { t: 'luu', loi: { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, doan: d.i, ban: d.ban, pham, k: v.k, x: v.x, y: v.y, r: v.r ?? 0.12, text, ma: chi ?? nhom?.ma ?? '', at: Date.now() } });
    xong(true);
  };
  const nut = { borderRadius: 14, borderWidth: 1.5, borderColor: '#3a3a3e', backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center' as const, justifyContent: 'center' as const };
  const bat = { borderColor: AM, backgroundColor: 'rgba(240,184,74,0.22)' };
  return (
    <KeyboardAvoidingView behavior="padding">
      <View style={{ backgroundColor: 'rgba(14,14,16,0.97)', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1, borderColor: '#2a2a2e', padding: 12, paddingBottom: insets.bottom + 8, gap: 9 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {MA_LOI.map((g) => (
            <Press key={g.ma} label={g.ten} onPress={() => chon(g)} style={[nut, { width: (SW - 24 - 21) / 4, height: 60, gap: 1 }, nhom?.ma === g.ma && bat]}>
              <Text style={{ fontSize: 21, lineHeight: 25 }}>{g.icon}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 14, fontWeight: '800', color: nhom?.ma === g.ma ? AM : '#fff' }}>{g.ten}</Text>
            </Press>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 7 }} style={{ height: 40, flexGrow: 0 }}>
          {!nhom ? (
            <View style={{ height: 40, justifyContent: 'center' }}><Text style={{ color: C.grey, fontSize: 14.5 }}>Kéo vòng đỏ cho đúng chỗ, rồi chọn 1 ô lỗi</Text></View>
          ) : nhom.chi.length ? nhom.chi.map((c) => (
            <Press key={c.ma} label={c.ten} onPress={() => (tap(), setChi((x) => (x === c.ma ? null : c.ma)))} style={[nut, { height: 40, paddingHorizontal: 14, borderRadius: 20 }, chi === c.ma && bat]}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: chi === c.ma ? AM : '#fff' }}>{c.ten}</Text>
            </Press>
          )) : (
            <View style={{ height: 40, justifyContent: 'center' }}><Text style={{ color: C.grey, fontSize: 14.5 }}>Gõ lỗi gì ở ô dưới</Text></View>
          )}
        </ScrollView>
        {go && (
          <TextInput value={chu} onChangeText={setChu} autoFocus placeholder={nhom?.ma === 'KHAC' ? 'Lỗi gì? (bắt buộc)' : 'Ghi thêm nếu cần'} placeholderTextColor="#777"
            style={{ color: '#fff', fontSize: 16, height: 46, borderWidth: 1.5, borderColor: '#3a3a3e', borderRadius: 12, paddingHorizontal: 12, backgroundColor: '#0b0b0c' }} />
        )}
        <View style={{ flexDirection: 'row', gap: 7, height: 52 }}>
          <Press label="Ghi thêm" onPress={() => (tap(), setGo((x) => !x))} style={[nut, { width: 52 }, (go || !!chu) && bat]}>
            <Text style={{ fontSize: 20, color: '#fff' }}>✎</Text>
          </Press>
          <View style={{ flex: 1, flexDirection: 'row', borderRadius: 14, padding: 3, backgroundColor: 'rgba(255,255,255,0.07)' }}>
            {([['ca', 'Cả phim'], ['doan', 'Đoạn này']] as const).map(([val, t]) => (
              <Press key={val} label={val === 'ca' ? 'Tìm cả phim, sửa các đoạn cùng lỗi' : 'Chỉ đoạn này'} onPress={() => (tap(), setPham(val))} style={{ flex: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: pham === val ? 'rgba(240,184,74,0.22)' : 'transparent' }}>
                <Text style={{ fontSize: 15.5, fontWeight: '700', color: pham === val ? AM : C.grey }}>{t}</Text>
              </Press>
            ))}
          </View>
          <Press label="Lưu lỗi" onPress={luuLoi} style={{ width: 92, borderRadius: 14, backgroundColor: AM, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#000', fontWeight: '800', fontSize: 17 }}>Lưu</Text>
          </Press>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function NutGui({ film, conn, gon }: { film: string; conn: Conn; gon?: boolean }) {
  const luu = useLoi(film);
  const [dang, setDang] = useState(false);
  if (!luu.length) return null;
  const gui = async () => {
    if (dang) return;
    tap();
    setDang(true);
    try {
      // gửi thẳng PC (không xếp hàng GitHub): PC trả chua_phien khi phim chưa có phiên Claude ghi cứng, lúc đó không gửi đại
      if (!conn.pc) throw new Error('Lỗi chỉ gửi khi app nối thẳng PC. Lỗi vẫn còn trên máy, thử lại sau.');
      const rq = await fetch(`${conn.pc.url}/lenh`, { method: 'POST', headers: { 'X-Key': conn.pc.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'gopy', film, ids: luu.map((x) => x.id), items: luu.map((x) => ({ doan: x.doan, ban: x.ban ?? 'dep', pham: x.pham ?? 'ca', khung: x.k, x: x.x, y: x.y, r: x.r, text: x.text, ma: x.ma })) }) });
      const j = await rq.json().catch(() => ({}));
      if (j.chua_phien) {
        Alert.alert('Chưa gửi', 'Chưa biết phiên Claude của phim này nên chưa gửi, để khỏi tới nhầm phiên. Lỗi vẫn lưu, gửi lại sau.');
        setDang(false);
        return;
      }
      const r = rq.ok && j.ok ? 'pc' : 'loi';
      if (r === 'pc') {
        const b = await boLoi(); // PC đã gỡ đúng các lỗi vừa gửi; trên máy cũng gỡ đúng các lỗi đó
        await ghiLoi(film, (b[film] ?? []).filter((x) => !luu.some((y) => y.id === x.id)));
        Alert.alert('Đã gửi', `${luu.length} lỗi đã tới phiên Claude của phim. Đoạn nào sửa xong sẽ đổi màu xanh dương.`);
      } else Alert.alert('Chưa gửi được', 'PC chưa nhận lỗi. Lỗi vẫn còn trên máy, thử lại sau.');
    } catch (e) {
      Alert.alert('Chưa gửi được', String((e as Error).message || e));
    }
    setDang(false);
  };
  return (
    <Press label={`Gửi ${luu.length} lỗi cho Claude`} onPress={gui} style={{ height: gon ? 40 : 46, paddingHorizontal: gon ? 14 : 0, borderRadius: 12, backgroundColor: AM, alignItems: 'center', justifyContent: 'center' }}>
      {dang ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontWeight: '800', fontSize: 15.5 }}>{`Gửi ${luu.length} lỗi ở ${new Set(luu.map((x) => x.doan)).size} đoạn`}</Text>}
    </Press>
  );
}

const TEN_ST: Record<GopyLoi['st'], [string, string]> = { gui: ['Đã gửi', C.grey], cho: ['Chờ phim chạy tiếp', AM], dang: ['Đang sửa', AM], xong: ['Đã sửa', DUONG] };

/** Thẻ "Lỗi đã lưu": lỗi chưa gửi (sửa chữ, xoá, gửi) và lỗi đã gửi với trạng thái. */
export function DanhSachLoi({ film, conn }: { film: string; conn: Conn }) {
  const luu = useLoi(film);
  const { d } = useDoan(film, conn);
  const ds = d?.doan ?? [];
  const sua = (x: Loi) => Alert.prompt('Sửa lỗi', `Đoạn ${x.doan + 1} · khung ${x.k + 1}`, (t) => t?.trim() && void lamLoi(film, conn, { t: 'luu', loi: { ...x, text: t.trim(), at: x.at } }), 'plain-text', x.text);
  const xoa = (x: Loi) => Alert.alert('Xoá lỗi này?', x.text, [{ text: 'Thôi', style: 'cancel' }, { text: 'Xoá', style: 'destructive', onPress: () => void lamLoi(film, conn, { t: 'xoa', id: x.id }) }]);
  const da = (d?.gopy ?? []).flatMap((g) => g.loi.map((x) => ({ ...x, lan: g.lan })));
  return (
    <View style={[{ borderRadius: 16, padding: 12, gap: 4 }, G.card]}>
      <Text style={{ fontSize: 12.5, color: C.grey, fontWeight: '700' }}>{luu.length ? `CHƯA GỬI · ${luu.length}` : 'Chưa có lỗi nào chưa gửi. Mở một đoạn, bấm ⚑ Khoanh lỗi.'}</Text>
      {luu.map((x) => {
        const dd = ds.find((y) => y.i === x.doan);
        return (
          <View key={x.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 7, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' }}>
            {dd && conn.pc ? <Image source={{ uri: khung(conn, film, { ...dd, ban: x.ban ?? 'dep' }, x.k, 240) }} style={{ width: 40, height: 71, borderRadius: 6 }} /> : <View style={{ width: 40, height: 71 }} />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', fontSize: 14, color: C.text }}>{`Đoạn ${x.doan + 1}${x.ban === 'nhap' ? ' (nháp)' : ''} · khung ${x.k + 1}`}</Text>
              <Text style={{ fontSize: 14, color: C.text }} numberOfLines={3}>{x.text}</Text>
              <Text style={{ fontSize: 12, color: C.grey }}>{x.pham === 'doan' ? 'Chỉ đoạn này' : 'Tìm cả phim'}</Text>
              <View style={{ flexDirection: 'row', gap: 14, marginTop: 3 }}>
                <Press label="Sửa" onPress={() => sua(x)}><Text style={{ color: DUONG, fontSize: 13 }}>Sửa</Text></Press>
                <Press label="Xoá" onPress={() => xoa(x)}><Text style={{ color: DUONG, fontSize: 13 }}>Xoá</Text></Press>
              </View>
            </View>
          </View>
        );
      })}
      {luu.length > 0 && <View style={{ marginTop: 6 }}><NutGui film={film} conn={conn} /></View>}
      {da.length > 0 && <Text style={{ fontSize: 12.5, color: C.grey, fontWeight: '700', marginTop: 12 }}>ĐÃ GỬI</Text>}
      {da.map((x) => {
        const [t, m] = TEN_ST[x.st];
        return (
          <View key={`${x.lan}${x.so}`} style={{ paddingVertical: 7, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' }}>
            <Text style={{ fontSize: 14, color: C.text }}>
              <Text style={{ fontWeight: '800' }}>{`Đoạn ${x.doan}${x.ban === 'nhap' ? ' (nháp)' : ''} · khung ${x.khung_phim}  `}</Text>
              <Text style={{ color: m, fontWeight: '700', fontSize: 12.5 }}>{t}</Text>
            </Text>
            <Text style={{ fontSize: 13.5, color: C.grey }} numberOfLines={2}>{x.loi}</Text>
            {!!x.ap?.length && <Text style={{ fontSize: 12.5, color: DUONG }}>{`Áp cho đoạn ${x.ap.join(', ')}`}</Text>}
          </View>
        );
      })}
    </View>
  );
}

export function soLoiLuu(film: string) {
  return BO?.[film]?.length ?? 0;
}
