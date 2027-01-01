// Claude 1.1 anh: "Sửa tính năng đoạn phim thành tính năng sửa phim. Khi có bản video xem trước, video đó được đưa vô Sửa phim.
// Khoanh các lỗi như đoạn phim, khoanh xong hết. Thay gì gửi thì thành nút tạo ảnh lỗi, trong đó ghi đầy đủ thông tin để gửi lên
// bạn là bạn hiểu và sửa đúng."
// - Ô "Sửa phim" trên trang Tiến độ: video mới nhất của phim tự vào đây (chọn được video khác), số lỗi đã khoanh.
// - Màn sửa: phát, kéo thanh giờ, lùi/tới từng khung; chạm hình là dừng và hiện vòng đỏ (kéo để dời, chấm mép để to nhỏ),
//   chọn ô lỗi / gõ ghi chú, Lưu. Lỗi lưu trên máy theo phim + tên video (đóng app vẫn còn).
// - "Tạo ảnh lỗi": mỗi khung có lỗi thành 1 ảnh (TdNative.anhLoi, AnhLoi.swift): dải trên ghi tên phim, mã phim, tên video, giây,
//   số khung; vòng đỏ đánh số; dải dưới ghi từng lỗi. "Đưa vào chat" mở chat Claude, gắn sẵn các ảnh và một câu dẫn vào ô nhập
//   (anh tự bấm gửi). "Lưu vào Ảnh" để gửi chỗ khác.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule, useEvent } from 'expo';
import * as FS from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Photos from 'expo-media-library/legacy';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, PanResponder, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Conn, type Video, videoSource } from './api';
import { VongKhoanh } from './DoanPhim';
import { AM, Text } from './fs';
import { Ico } from './ico';
import { MA_LOI, type NhomLoi } from './maloi';

const FPS = 30;
const TD = requireOptionalNativeModule<{ anhLoi?: (o: object) => Promise<string> }>('TdNative');

export type LoiSua = { id: string; t: number; k: number; x: number; y: number; r: number; text: string; at: number };
export type AnhChat = { ten: string; loai: string; b64: string };
/** Chat Claude và trang Tiến độ nghe: đưa ảnh lỗi + câu dẫn vào ô nhập chat. */
export const duaVaoChat = new Set<(anh: AnhChat[], chu: string) => void>();

const khoa = (film: string, v: string) => `suaphim:v1:${film}:${v}`;
const nghe = new Map<string, Set<(l: LoiSua[]) => void>>();
async function docLoi(film: string, v: string): Promise<LoiSua[]> {
  try { return JSON.parse((await AsyncStorage.getItem(khoa(film, v))) ?? '[]'); } catch { return []; }
}
async function ghiLoi(film: string, v: string, ds: LoiSua[]) {
  await AsyncStorage.setItem(khoa(film, v), JSON.stringify(ds)).catch(() => {});
  nghe.get(khoa(film, v))?.forEach((f) => f(ds));
}
function useLoiSua(film: string, v: string | undefined) {
  const [ds, setDs] = useState<LoiSua[]>([]);
  useEffect(() => {
    if (!v) return setDs([]);
    const k = khoa(film, v);
    let song = true;
    void docLoi(film, v).then((x) => song && setDs(x));
    const s = nghe.get(k) ?? new Set();
    nghe.set(k, s);
    s.add(setDs);
    return () => { song = false; s.delete(setDs); };
  }, [film, v]);
  return ds;
}

// Claude 1.4.4 anh: "mục Sửa phim thêm nút nhập, nhập phim đã xong để tôi sửa 1 lần, ra ảnh lưu thư viện" + "nhập từ thư viện ảnh luôn cho lẹ".
// Phim nhập chép vào Documents/sua-nhap (không cần PC), danh sách lưu theo phim; ảnh lỗi của phim nhập tự lưu vào Ảnh.
const khoaNhap = (film: string) => `suaphim:nhap:v1:${film}`;
const ngheNhap = new Map<string, Set<(l: Video[]) => void>>();
const laNhap = (v: Video) => v.p.startsWith('file:');
async function docNhap(film: string): Promise<Video[]> {
  try { return JSON.parse((await AsyncStorage.getItem(khoaNhap(film))) ?? '[]'); } catch { return []; }
}
async function ghiNhap(film: string, ds: Video[]) {
  await AsyncStorage.setItem(khoaNhap(film), JSON.stringify(ds)).catch(() => {});
  ngheNhap.get(film)?.forEach((f) => f(ds));
}
function useNhap(film: string) {
  const [ds, setDs] = useState<Video[]>([]);
  useEffect(() => {
    let song = true;
    void docNhap(film).then((x) => song && setDs(x));
    const s = ngheNhap.get(film) ?? new Set();
    ngheNhap.set(film, s);
    s.add(setDs);
    return () => { song = false; s.delete(setDs); };
  }, [film]);
  return ds;
}
async function nhapPhim(film: string): Promise<Video | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: false, quality: 1,
    videoExportPreset: ImagePicker.VideoExportPreset.Passthrough, presentationStyle: ImagePicker.UIImagePickerPresentationStyle.PAGE_SHEET }).catch(() => null);
  const a = r && !r.canceled ? r.assets?.[0] : null;
  if (!a?.uri) return null;
  const dir = `${FS.documentDirectory}sua-nhap/`;
  await FS.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const duoi = (a.uri.match(/\.([a-z0-9]+)$/i)?.[1] || 'mp4').toLowerCase();
  const ten = (a.fileName || `phim-nhap-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.${duoi}`).replace(/[\\/:]/g, '-');
  const dich = `${dir}${Date.now().toString(36)}-${ten}`;
  try { await FS.moveAsync({ from: a.uri, to: dich }); } catch { await FS.copyAsync({ from: a.uri, to: dich }); }
  const v: Video = { name: ten, p: dich, at: Date.now(), size: a.fileSize ?? 0, f: null };
  await ghiNhap(film, [v, ...(await docNhap(film)).filter((x) => x.name !== ten)].slice(0, 8));
  return v;
}
async function boNhap(film: string, v: Video) {
  await ghiNhap(film, (await docNhap(film)).filter((x) => x.p !== v.p));
  void FS.deleteAsync(v.p, { idempotent: true }).catch(() => {});
}

const giay = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
/** Video xem trước của phim, mới nhất trước (bản nhỏ _nho bỏ qua). */
export const videoSua = (vs: Video[] | undefined) => [...(vs ?? [])].filter((v) => /\.mp4$/i.test(v.name) && !/_nho\b/i.test(v.name)).sort((a, b) => b.at - a.at);

/** Ô "Sửa phim" trên trang Tiến độ. */
export function SuaPhimThe({ film, ten, videos, conn }: { film: string; ten: string; videos: Video[] | undefined; conn: Conn }) {
  const nhap = useNhap(film);
  const ds = useMemo(() => [...nhap, ...videoSua(videos)], [nhap, videos]);
  const [chon, setChon] = useState<string | null>(null);
  const [dangNhap, setDangNhap] = useState(false);
  const bamNhap = async () => {
    if (dangNhap) return;
    tap();
    setDangNhap(true);
    const x = await nhapPhim(film).catch(() => null);
    setDangNhap(false);
    if (x) { setChon(x.name); setMo(true); }
  };
  const v = ds.find((x) => x.name === chon) ?? ds[0];
  const loi = useLoiSua(film, v?.name);
  const [mo, setMo] = useState(false);
  return (
    <View style={[G.card, { borderRadius: 16, padding: 12, gap: 9 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 16.5, fontWeight: '800', color: C.text }}>Sửa phim</Text>
        {loi.length > 0 && <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#ff6b5e' }}>{`${loi.length} lỗi đã khoanh`}</Text>}
        <Press label="Nhập phim từ thư viện Ảnh" onPress={() => void bamNhap()} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: AM, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {dangNhap ? <ActivityIndicator color="#000" size="small" /> : <Text style={{ fontSize: 14, fontWeight: '800', color: '#000' }}>⤓ Nhập phim</Text>}
        </Press>
      </View>
      {!v ? (
        <Text style={{ fontSize: 14, color: C.grey }}>Chưa có video xem trước. Có bản video mới là nó tự vào đây để khoanh lỗi, hoặc bấm Nhập phim để lấy phim từ thư viện Ảnh.</Text>
      ) : (
        <>
          {ds.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {ds.slice(0, 6).map((x) => (
                <Press key={x.p} label={x.name} onPress={() => (tap(), setChon(x.name))}
                  onLongPress={laNhap(x) ? () => Alert.alert('Bỏ phim nhập này?', x.name, [{ text: 'Thôi', style: 'cancel' }, { text: 'Bỏ', style: 'destructive', onPress: () => void boNhap(film, x) }]) : undefined}
                  style={{ height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: 'center', borderWidth: 1.5, borderColor: x.name === v.name ? AM : '#3a3a3e', backgroundColor: x.name === v.name ? 'rgba(240,184,74,0.18)' : 'transparent' }}>
                  <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: x.name === v.name ? AM : C.grey }}>{laNhap(x) ? `✓ ${x.name.replace(/\.[a-z0-9]+$/i, '')} (nhập)` : x.name.replace(/\.mp4$/i, '')}</Text>
                </Press>
              ))}
            </ScrollView>
          )}
          <Press label={`Mở Sửa phim ${v.name}`} onPress={() => (tap(), setMo(true))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center' }}>
              <Ico k="chay" col="#fff" s={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '800', color: C.text }}>{laNhap(v) ? `${v.name} (nhập từ Ảnh)` : v.name}</Text>
              <Text numberOfLines={1} style={{ fontSize: 13, color: C.grey }}>{loi.length ? 'Chạm để khoanh tiếp hoặc tạo ảnh lỗi' : 'Chạm để xem và khoanh lỗi'}</Text>
            </View>
          </Press>
        </>
      )}
      {mo && v && <SuaPhimMan film={film} ten={ten} v={v} conn={conn} close={() => setMo(false)} />}
    </View>
  );
}

type Khoanh = { t: number; k: number; x: number; y: number; r?: number };

/** Màn Sửa phim toàn màn. */
export function SuaPhimMan({ film, ten, v, conn, close }: { film: string; ten: string; v: Video; conn: Conn; close: () => void }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const src = useMemo(() => (laNhap(v) ? { uri: v.p, orig: true } as ReturnType<typeof videoSource> : videoSource(conn, v)), [conn, v.name, v.p]);
  const player = useVideoPlayer(src ? { uri: src.uri, headers: src.headers } : null, (p) => { p.timeUpdateEventInterval = 0.1; p.loop = false; });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const loi = useLoiSua(film, v.name);
  const [khoanh, setKhoanh] = useState<Khoanh | null>(null);
  // 1.4.6 anh: "phần sửa lỗi làm dễ xài": bấm lỗi đã lưu rồi bấm Sửa để đổi vòng hay chữ (giữ số lỗi, không thêm lỗi mới)
  const [suaId, setSuaId] = useState<string | null>(null);
  const [chuCu, setChuCu] = useState('');
  const [xem, setXem] = useState<LoiSua | null>(null);
  const [anh, setAnh] = useState<string[] | null>(null);
  const [dang, setDang] = useState('');
  const [bao, setBao] = useState('');
  useEffect(() => { if (!bao) return; const t = setTimeout(() => setBao(''), 2500); return () => clearTimeout(t); }, [bao]);
  useEffect(() => () => player.pause(), [player]);
  const [hop, setHop] = useState({ w: SW, h: SW * 16 / 9 });
  // 1.4.5 rà lỗi: phim nhập có thể là phim ngang (16:9); trước luôn coi là phim dọc nên vòng khoanh lệch chỗ trên ảnh lỗi
  const { videoTrack } = useEvent(player, 'videoTrackChange', { videoTrack: player.videoTrack });
  const tl = videoTrack?.size?.width && videoTrack.size.height ? videoTrack.size.width / videoTrack.size.height : 9 / 16;
  const hinh = useMemo(() => {
    const w = Math.min(hop.w, hop.h * tl), h = w / tl;
    return { w, h, x: (hop.w - w) / 2, y: (hop.h - h) / 2 };
  }, [hop, tl]);
  const coDai = player.duration > 0;
  const dai = coDai ? player.duration : 0.1;
  // video chưa nạp xong thì chưa biết độ dài: không kẹp số khung (trước kẹp về khung 2 nếu chạm hình quá sớm)
  const kMax = coDai ? Math.max(1, Math.round(dai * FPS)) : 1e7;
  const toi = (k: number) => { player.currentTime = (k + 0.5) / FPS; };
  const chamHinh = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    const { locationX: lx, locationY: ly } = e.nativeEvent;
    const x = (lx - hinh.x) / hinh.w, y = (ly - hinh.y) / hinh.h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (status !== 'readyToPlay') return setBao('Chờ video mở xong rồi khoanh');
    tap();
    player.pause();
    setXem(null);
    const k = Math.max(0, Math.min(kMax - 1, Math.floor(player.currentTime * FPS)));
    setKhoanh({ t: (k + 0.5) / FPS, k, x, y });
  };
  const luu = async (text: string) => {
    if (!khoanh) return;
    const cu = suaId ? loi.find((x) => x.id === suaId) : undefined;
    const moi: LoiSua = { id: cu?.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, t: khoanh.t, k: khoanh.k, x: khoanh.x, y: khoanh.y, r: khoanh.r ?? 0.12, text, at: cu?.at ?? Date.now() };
    await ghiLoi(film, v.name, [...loi.filter((x) => x.id !== moi.id), moi].sort((a, b) => a.k - b.k || a.at - b.at));
    setKhoanh(null);
    setSuaId(null);
    setXem(cu ? moi : null);
    setBao(cu ? 'Đã sửa lỗi' : 'Đã lưu · chạm hình để khoanh tiếp');
  };
  const moSua = (x: LoiSua) => { tap(); player.pause(); toi(x.k); setSuaId(x.id); setChuCu(x.text); setKhoanh({ t: x.t, k: x.k, x: x.x, y: x.y, r: x.r }); };
  const boKhoanh = () => { tap(); setKhoanh(null); setSuaId(null); };
  // nút Trở về: đang khoanh thì bỏ khoanh, đang xem một lỗi thì bỏ chọn, còn lại thì ra khỏi Sửa phim
  const troVe = () => { if (khoanh) return boKhoanh(); if (xem) return (tap(), setXem(null)); tap(); close(); };
  const bo = (x: LoiSua) => Alert.alert('Bỏ lỗi này?', x.text, [{ text: 'Thôi', style: 'cancel' }, { text: 'Bỏ', style: 'destructive', onPress: () => void ghiLoi(film, v.name, loi.filter((y) => y.id !== x.id)).then(() => setXem(null)) }]);
  // mỗi khung có lỗi là 1 ảnh, số vòng chạy liền 1..n qua các ảnh
  const nhom = useMemo(() => {
    const m = new Map<number, LoiSua[]>();
    for (const x of loi) m.set(x.k, [...(m.get(x.k) ?? []), x]);
    let so = 0;
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, ds]) => ({ k, ds: ds.map((x) => ({ ...x, so: ++so })) }));
  }, [loi]);
  const soCua = (x: LoiSua) => nhom.flatMap((g) => g.ds).find((y) => y.id === x.id)?.so ?? 0;
  const tenVideo = v.name.replace(/\.mp4$/i, '');
  const taoAnh = async () => {
    if (!nhom.length || !src || dang) return;
    if (!TD?.anhLoi) return Alert.alert('Bản app này chưa tạo được ảnh lỗi');
    tap();
    player.pause();
    const ra: string[] = [];
    for (const [i, g] of nhom.entries()) {
      setDang(`Đang tạo ảnh ${i + 1}/${nhom.length}`);
      try {
        ra.push(await TD.anhLoi({
          uri: src.uri, headers: src.headers ?? {}, t: (g.k + 0.5) / FPS, ten: `loi-${film}-${i + 1}`,
          dau: `Ảnh lỗi ${i + 1}/${nhom.length} · ${ten}`,
          phu: `Mã phim: ${film} · video: ${v.name}\nGiây ${((g.k + 0.5) / FPS).toFixed(2)} (${giay((g.k + 0.5) / FPS)}) · khung ${g.k + 1}${coDai ? `/${kMax}` : ''} của cả video\n(khung đếm từ 1, ${FPS} khung/giây)`,
          vong: g.ds.map((x) => ({ x: x.x, y: x.y, r: x.r, so: x.so })),
          ghi: g.ds.map((x) => `${x.so}. ${x.text}`),
        }));
      } catch (e) {
        setDang('');
        return Alert.alert('Chưa tạo được ảnh lỗi', `${(e as Error)?.message ?? e}.${laNhap(v) ? '' : ' PC cần đang mở để lấy khung hình gốc.'}`);
      }
    }
    setDang('');
    setAnh(ra);
  };
  const [daLuu, setDaLuu] = useState(false);
  useEffect(() => setDaLuu(false), [anh]);
  // 1.4.5: đóng bảng ảnh lỗi thì xóa ảnh tạm (chưa lưu thì bỏ, đã lưu thì đã nằm trong Ảnh)
  const dongAnh = () => { tap(); if (anh) for (const u of anh) void FS.deleteAsync(u, { idempotent: true }).catch(() => {}); setAnh(null); };
  const vaoAnh = async () => {
    if (!anh || daLuu) return;
    tap();
    const p = await Photos.requestPermissionsAsync(true).catch(() => null);
    if (!p?.granted) return Alert.alert('Cần quyền lưu vào Ảnh', 'Vào Cài đặt iPhone > Claude > Ảnh để cho phép.');
    let n = 0;
    for (const u of anh) await Photos.saveToLibraryAsync(u).then(() => n++).catch(() => {});
    if (n < anh.length) return Alert.alert('Chưa lưu đủ', `Lưu được ${n}/${anh.length} ảnh. Bấm Lưu lần nữa.`);
    setDaLuu(true);
    setBao(`Đã lưu ${n} ảnh vào Ảnh`);
  };
  const nutTron = { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: 'rgba(255,255,255,0.1)' };
  const vongXem = (x: LoiSua) => {
    const R = x.r * hinh.w;
    return (
      <View key={x.id} pointerEvents="none" style={{ position: 'absolute', left: hinh.x + x.x * hinh.w - R, top: hinh.y + x.y * hinh.h - R, width: 2 * R, height: 2 * R, borderRadius: R, borderWidth: 3, borderColor: '#ff3b30', backgroundColor: 'rgba(255,59,48,0.06)' }}>
        <View style={{ position: 'absolute', left: R * 0.29 - 13, top: R * 0.29 - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: '#ff3b30', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 }}>{soCua(x)}</Text>
        </View>
      </View>
    );
  };
  // lỗi cùng khung đang xem: vòng hiện nằm yên trên hình
  const kNay = xem?.k;
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={troVe} supportedOrientations={['portrait']}>
      <View style={{ flex: 1, width: SW, overflow: 'hidden', backgroundColor: '#000', paddingTop: insets.top }}>
        <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
          {/* 1.4.6 anh: "có nút trở về": nút chữ rõ ràng góc trái */}
          <Press label={khoanh ? (suaId ? 'Thôi sửa' : 'Bỏ khoanh') : xem ? 'Bỏ chọn lỗi' : 'Trở về'} onPress={troVe}
            style={{ height: 40, paddingLeft: 8, paddingRight: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(255,255,255,0.12)' }}>
            <Text style={{ color: '#fff', fontSize: 24, lineHeight: 26, marginTop: -2 }}>‹</Text>
            <Text style={{ color: '#fff', fontSize: 15.5, fontWeight: '700' }}>{khoanh ? (suaId ? 'Thôi sửa' : 'Bỏ khoanh') : xem ? 'Bỏ chọn' : 'Trở về'}</Text>
          </Press>
          <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: '#fff', fontWeight: '700', fontSize: 14, fontVariant: ['tabular-nums'] }}>
            {khoanh ? `${suaId ? 'Sửa · ' : ''}Khung ${khoanh.k + 1} · ${khoanh.t.toFixed(2)}s` : <><GioChu player={player} />{` / ${giay(dai)}`}</>}
          </Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {([['lui', -1], ['chay', 1]] as const).map(([t, st]) => (
              <Press key={t} label={st === -1 ? 'Lùi một khung' : 'Tới một khung'} onPress={() => {
                tap(); player.pause();
                const k = Math.max(0, Math.min(kMax - 1, (khoanh ? khoanh.k : Math.floor(player.currentTime * FPS)) + st));
                toi(k); if (khoanh) setKhoanh({ ...khoanh, k, t: (k + 0.5) / FPS });
              }} style={nutTron}>
                <Ico k={t} col="#fff" s={16} />
              </Press>
            ))}
          </View>
        </View>
        {!khoanh && !loi.length && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 8, rowGap: 4, paddingHorizontal: 8, paddingBottom: 6 }}>
            {['Dừng chỗ lỗi', 'Chạm khoanh', 'Chọn · Lưu', 'Tạo ảnh'].map((x, i) => (
              <View key={x} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: AM, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#000', fontSize: 11, fontWeight: '900' }}>{i + 1}</Text></View>
                <Text style={{ color: '#ddd', fontSize: 11.5, fontWeight: '600' }}>{x}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setHop({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          <VideoView player={player} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} />
          {status === 'loading' && <ActivityIndicator style={{ position: 'absolute', alignSelf: 'center', top: '45%' }} color="#fff" />}
          {status === 'error' && <Text style={{ position: 'absolute', top: '45%', alignSelf: 'center', color: C.grey }}>{laNhap(v) ? 'Chưa mở được phim nhập này.' : 'Chưa mở được video. PC cần đang mở.'}</Text>}
          {!khoanh && kNay != null && loi.filter((x) => x.k === kNay).map(vongXem)}
          {khoanh ? (
            <VongKhoanh hinh={hinh} v={khoanh} doi={(x, y, r) => setKhoanh((o) => o && { ...o, x, y, r })} />
          ) : (
            <View accessibilityLabel="Chạm vào hình để khoanh lỗi" onStartShouldSetResponder={() => true} onResponderRelease={chamHinh} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          )}
          {!!(bao || dang) && (
            <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', bottom: 14, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.78)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}>
              {!!dang && <ActivityIndicator color="#fff" size="small" />}
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{dang || bao}</Text>
            </View>
          )}
        </View>
        {khoanh ? (
          <GhiLoi key={suaId ?? 'moi'} luu={luu} chuDau={suaId ? chuCu : ''} sua={!!suaId} />
        ) : (
          <View style={{ paddingTop: 8, paddingBottom: insets.bottom + 6, gap: 9 }}>
            <ThanhKeo player={player} dai={dai} loi={loi} keo={() => setXem(null)} />
            {loi.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 10 }}>
                {loi.map((x) => (
                  <Press key={x.id} label={`Lỗi ${soCua(x)}: ${x.text}`} onPress={() => { tap(); if (xem?.id === x.id) return setXem(null); player.pause(); toi(x.k); setXem(x); }} onLongPress={() => bo(x)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingLeft: 5, paddingRight: 11, borderRadius: 17, maxWidth: SW * 0.7, borderWidth: 1.5, borderColor: xem?.id === x.id ? '#ff3b30' : '#3a3a3e', backgroundColor: xem?.id === x.id ? 'rgba(255,59,48,0.18)' : 'rgba(255,255,255,0.06)' }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 12.5 }}>{soCua(x)}</Text></View>
                    <Text numberOfLines={1} style={{ flexShrink: 1, color: '#fff', fontSize: 13.5, fontWeight: '600' }}>{`${giay(x.t)} · ${x.text}`}</Text>
                  </Press>
                ))}
              </ScrollView>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 8 }}>
              <Press label="Phát hay dừng" onPress={() => (tap(), setXem(null), player.playing ? player.pause() : player.play())} style={{ width: 52, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' }}>
                <Ico k={isPlaying ? 'dung' : 'chay'} col="#fff" s={20} />
              </Press>
              {xem ? (
                <>
                  <Press label="Sửa lỗi đang chọn" onPress={() => moSua(xem)} style={{ height: 46, paddingHorizontal: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}>
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>✎ Sửa</Text>
                  </Press>
                  <Press label="Bỏ lỗi đang chọn" onPress={() => bo(xem)} style={{ height: 46, paddingHorizontal: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' }}>
                    <Text style={{ color: '#ff6b5e', fontWeight: '800', fontSize: 15 }}>Bỏ</Text>
                  </Press>
                </>
              ) : null}
              <View style={{ flex: 1 }}>
                {loi.length > 0 ? (
                  <Press label="Tạo ảnh lỗi" onPress={() => void taoAnh()} style={{ height: 46, borderRadius: 14, backgroundColor: AM, alignItems: 'center', justifyContent: 'center' }}>
                    {dang ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontWeight: '900', fontSize: 16 }}>{`Tạo ${nhom.length} ảnh lỗi (${loi.length} lỗi)`}</Text>}
                  </Press>
                ) : <Text style={{ color: C.grey, fontSize: 14, textAlign: 'right' }}>Dừng ở chỗ lỗi, chạm vào hình để khoanh</Text>}
              </View>
            </View>
          </View>
        )}
        {anh && (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
              <Press label="Trở về sửa tiếp" onPress={dongAnh} style={{ height: 40, paddingLeft: 8, paddingRight: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(255,255,255,0.12)' }}>
                <Text style={{ color: '#fff', fontSize: 24, lineHeight: 26, marginTop: -2 }}>‹</Text>
                <Text style={{ color: '#fff', fontSize: 15.5, fontWeight: '700' }}>Sửa tiếp</Text>
              </Press>
              <Text style={{ flex: 1, textAlign: 'right', color: '#fff', fontSize: 17, fontWeight: '800' }}>{`${anh.length} ảnh lỗi`}</Text>
            </View>
            <ScrollView horizontal pagingEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 14 }} style={{ flex: 1 }}>
              {anh.map((u) => <Image key={u} source={{ uri: u }} resizeMode="contain" style={{ width: SW * 0.72, height: '100%', borderRadius: 12, backgroundColor: '#111' }} />)}
            </ScrollView>
            <Text style={{ color: C.grey, fontSize: 13.5, paddingHorizontal: 14 }}>Mỗi ảnh có tên phim, mã phim, giây, số khung, vòng đỏ đánh số và ghi chú lỗi. Lưu vào Ảnh rồi gửi ảnh lên chat để sửa.</Text>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14 }}>
              <Press label="Lưu vào Ảnh" onPress={() => void vaoAnh()} style={{ flex: 1, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: daLuu ? 'rgba(255,255,255,0.1)' : AM }}>
                <Text style={{ color: daLuu ? '#fff' : '#000', fontWeight: '900', fontSize: 17 }}>{daLuu ? `✓ Đã lưu ${anh.length} ảnh` : `Lưu ${anh.length} ảnh vào Ảnh`}</Text>
              </Press>
              {daLuu && (
                <Press label="Xong, ra khỏi Sửa phim" onPress={() => (dongAnh(), close())} style={{ flex: 1, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: AM }}>
                  <Text style={{ color: '#000', fontWeight: '900', fontSize: 17 }}>Xong</Text>
                </Press>
              )}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

type Pl = ReturnType<typeof useVideoPlayer>;
const T0 = { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 };
function GioChu({ player }: { player: Pl }) {
  const { currentTime } = useEvent(player, 'timeUpdate', T0);
  return <>{giay(currentTime)}</>;
}
/** Thanh giờ kéo được (kéo là tua, dừng phát), vạch đỏ ở chỗ có lỗi. */
function ThanhKeo({ player, dai, loi, keo }: { player: Pl; dai: number; loi: LoiSua[]; keo: () => void }) {
  const { currentTime } = useEvent(player, 'timeUpdate', T0);
  const [rong, setRong] = useState(1);
  const [tam, setTam] = useState<number | null>(null);
  const ref = useRef({ rong, dai, keo });
  ref.current = { rong, dai, keo };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => { player.pause(); ref.current.keo(); const t = Math.max(0, Math.min(1, e.nativeEvent.locationX / ref.current.rong)) * ref.current.dai; setTam(t); player.currentTime = t; },
    onPanResponderMove: (e) => { const t = Math.max(0, Math.min(1, e.nativeEvent.locationX / ref.current.rong)) * ref.current.dai; setTam(t); player.currentTime = t; },
    onPanResponderRelease: () => setTam(null),
    onPanResponderTerminate: () => setTam(null),
  }), [player]);
  const pt = Math.min(100, ((tam ?? currentTime) / dai) * 100);
  return (
    <View {...pan.panHandlers} onLayout={(e) => setRong(e.nativeEvent.layout.width)} style={{ height: 28, marginHorizontal: 14, justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)' }}>
        <View style={{ width: `${pt}%`, height: '100%', borderRadius: 3, backgroundColor: '#fff' }} />
      </View>
      {loi.map((x) => <View key={x.id} pointerEvents="none" style={{ position: 'absolute', left: `${Math.min(100, (x.t / dai) * 100)}%`, top: 4, width: 3, height: 20, marginLeft: -1.5, borderRadius: 1.5, backgroundColor: '#ff3b30' }} />)}
      <View pointerEvents="none" style={{ position: 'absolute', left: `${pt}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' }} />
    </View>
  );
}

/** Bảng ghi lỗi dưới hình: 8 ô nhóm lỗi (bảng mã chung với app PC), lỗi chi tiết, ghi thêm, Lưu. */
function GhiLoi({ luu, chuDau = '', sua = false }: { luu: (text: string) => Promise<void>; chuDau?: string; sua?: boolean }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const [nhom, setNhom] = useState<NhomLoi | null>(null);
  const [chi, setChi] = useState<string | null>(null);
  // 1.4.6: sửa lỗi đã lưu: chữ cũ hiện sẵn trong ô ghi chú, đổi gì thì đổi
  const [chu, setChu] = useState(chuDau);
  const [go, setGo] = useState(!!chuDau);
  const chon = (g: NhomLoi) => { tap(); setNhom(g); setChi(null); if (sua && chu === chuDau) setChu(''); if (!g.chi.length) setGo(true); };
  const bam = () => {
    if (!nhom && !chu.trim()) return Alert.alert('Chọn một ô lỗi hoặc gõ lỗi gì');
    if (sua && !nhom) return (tap(), void luu(chu.trim()));
    if (nhom?.ma === 'KHAC' && !chu.trim()) return (setGo(true), Alert.alert('Gõ vài chữ lỗi gì'));
    tap();
    const ten = nhom && chi ? nhom.chi.find((c) => c.ma === chi)?.ten : '';
    const dau = nhom && nhom.ma !== 'KHAC' ? `${nhom.ten}${ten ? ` · ${ten}` : ''}` : '';
    void luu(dau && chu.trim() ? `${dau}: ${chu.trim()}` : dau || chu.trim());
  };
  const nut = { borderRadius: 14, borderWidth: 1.5, borderColor: '#3a3a3e', backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center' as const, justifyContent: 'center' as const };
  const bat = { borderColor: AM, backgroundColor: 'rgba(240,184,74,0.22)' };
  return (
    <KeyboardAvoidingView behavior="padding">
      <View style={{ backgroundColor: 'rgba(14,14,16,0.97)', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1, borderColor: '#2a2a2e', padding: 12, paddingBottom: insets.bottom + 8, gap: 9 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {MA_LOI.map((g) => (
            <Press key={g.ma} label={g.ten} onPress={() => chon(g)} style={[nut, { width: (SW - 24 - 21) / 4, height: 58, gap: 1 }, nhom?.ma === g.ma && bat]}>
              <Text style={{ fontSize: 20, lineHeight: 24 }}>{g.icon}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 14, fontWeight: '800', color: nhom?.ma === g.ma ? AM : '#fff' }}>{g.ten}</Text>
            </Press>
          ))}
        </View>
        {!!nhom?.chi.length && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 7 }} style={{ height: 40, flexGrow: 0 }}>
            {nhom.chi.map((c) => (
              <Press key={c.ma} label={c.ten} onPress={() => (tap(), setChi((x) => (x === c.ma ? null : c.ma)))} style={[nut, { height: 40, paddingHorizontal: 14, borderRadius: 20 }, chi === c.ma && bat]}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: chi === c.ma ? AM : '#fff' }}>{c.ten}</Text>
              </Press>
            ))}
          </ScrollView>
        )}
        {go && (
          <TextInput value={chu} onChangeText={setChu} autoFocus={!sua} placeholder="Lỗi gì, muốn sửa ra sao" placeholderTextColor="#777"
            style={{ color: '#fff', fontSize: 16, height: 46, borderWidth: 1.5, borderColor: '#3a3a3e', borderRadius: 12, paddingHorizontal: 12, backgroundColor: '#0b0b0c' }} />
        )}
        <View style={{ flexDirection: 'row', gap: 7, height: 52 }}>
          <Press label="Ghi thêm" onPress={() => (tap(), setGo((x) => !x))} style={[nut, { flex: 1, flexDirection: 'row', gap: 6 }, (go || !!chu) && bat]}>
            <Text style={{ fontSize: 18, color: '#fff' }}>✎</Text>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#fff' }}>Ghi chú</Text>
          </Press>
          <Press label="Lưu lỗi" onPress={bam} style={{ flex: 1, borderRadius: 14, backgroundColor: AM, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#000', fontWeight: '800', fontSize: 17 }}>{sua ? 'Lưu sửa' : 'Lưu lỗi'}</Text>
          </Press>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
