import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FS from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppActive } from '../apps/active';
import * as Photos from 'expo-media-library/legacy';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type ScrollViewInstance, ActivityIndicator, Animated, AppState, Linking, PanResponder, FlatList, Image, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, TiviBack } from '../apps/kit';
import { G } from '../glass';
import { Press, tap, thud, Text as FixText } from '../ui';
import { AM, basePx, getPc, Scale, scaled, Text, useScale } from './fs';
import { CACHE, FONT, vidKind, vidKey, getPrefs, setPrefs, usePrefs, type Conn, DEF_REPO, type Film, type Gate, getRepo, getToken, loadStatus, onFilmLink, takeChat, takeFilm, type Msg, type Pic, picSource, screenSource, send, setRepo, setToken, type Status, type Video, videoSource, tenDuAn } from './api';
import * as Network from 'expo-network';

import { KbView } from './kb';
import { guiWidget } from './widget';
import { Md } from './md';
import { Settings } from './CaiDat';
import { ChatClaude } from './ChatClaude';
import { CHU_NUT, Ico, NUT } from './ico';
import { DangChay, DieuKhien, NhacLam } from './DangChay';
import { TuMoPhim } from './GoiY';
import { BangCanh } from './BangCanh';
import { DemNguoc, TuDuyet } from './TuDuyet';
import { KhungHinh } from './KhungHinh';
import { rungKhiCoViec } from './rung';
import { DriveDs } from './DriveDs';
import { QuetDuAn } from './QuetDuAn';
import { ThanhMay } from './ThanhMay';
import { duaVaoChat, SuaPhimThe } from './SuaPhim';
import { MenuPhim, nhom, type Nhom, OPhim, tenNgan } from './OPhim';
import { TimLuong } from './TimLuong';
import { keepMac } from './wolkey';
import { coTrong, datTai, taiLuu } from './luuanh';

// Ngăn "Tiến độ phim": xem PC đang dựng phim tới đâu (10 bước, ảnh, video, log, màn hình PC), duyệt cổng A/B/C
// và nhắn tin kèm ảnh cho phiên dựng phim, từ xa.
// 4.4.6: nối thẳng PC qua đường hầm Cloudflare (ảnh + video gốc nguyên vẹn), không được thì qua GitHub như 4.4.5.
// 4.4.6: thêm thẻ "Chat dự án": chat với Claude trên PC trong một thư mục dự án đã ghim (DuAn.tsx).
const POLL = 2_000; // nối thẳng PC: 2 giây (4.5.1, PC dựng lại trạng thái ngay khi file đổi); qua GitHub vẫn 10 giây (POLL_GH)
const POLL_GH = 10_000;
const LIVE_EVERY = 150_000;
const TITLES: Record<string, string> = { gator: 'Cá sấu trong hồ bơi', flash: 'Lũ quét', turtle: 'Rùa qua đường', hotcar: 'Chó trong xe nóng', stray: 'Chó hoang', doghouse: 'Nhà chó', xmas: 'Giáng sinh' };
// Quy trình 10 bước bản 18/12 tối: 4 lần anh duyệt
const GATE_NAME: Record<string, string> = { A: 'Kịch bản', B: 'Con vật, nhân vật, bối cảnh', C: 'Dáng người + ảnh từng cảnh', D: 'Bản nháp có giọng (trước render 4K)' };
export type Open = (list: (Pic | string)[], i: number) => void;

const two = (n: number) => String(n).padStart(2, '0');
export function ago(sec: number) {
  const s = Math.max(0, Math.round(Date.now() / 1000 - sec));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  const d = new Date(sec * 1000);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}
export const clock = (sec: number) => {
  const d = new Date(sec * 1000);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};
const mb = (b: number) => `${(b / 2 ** 20).toFixed(b > 100 * 2 ** 20 ? 0 : 1)} MB`;
const nameOf = (x: Pic | string) => (typeof x === 'string' ? x.split('/').pop() ?? x : x.name);

// 4.7.6: Claude được giữ sống khi ẩn (ngăn ứng dụng): lúc ẩn thì thôi hỏi PC, hiện lại là hỏi ngay.
let dangHien = true;
const onNow = () => dangHien;
// Claude 1.1 (2026-12-31 anh): app riêng, mở lên là Chat, kéo qua (vuốt sang phải) mới tới trang Tiến độ; không còn nút về Xem Tivi.
export function TienDo({ onBack }: { onBack?: () => void } = {}) {
  const hien = useAppActive();
  dangHien = hien;
  const insets = useSafeAreaInsets();
  // 4.5.3: Luồng là một trang riêng toàn màn hình, chỉ có nút Trở về
  const [luong, setLuong] = useState<string | null>(null);
  // 4.7.4: dựng sẵn trang chat ẩn sau 1,5 giây để bấm Chat là hiện liền
  const [chatOn, setChatOn] = useState(true);
  const [chat, setChat] = useState(true);
  // 4.7.9 anh: vuốt qua mượt như app gốc: trang Claude chạy theo ngón tay từ lúc bắt đầu vuốt (trước chỉ hiện khi nhấc tay).
  const { width } = useWindowDimensions();
  const chatX = useRef(new Animated.Value(0)).current;
  const dongChat = useRef(() => setChat(false)).current; // 0 = trang Claude đang hiện, 1 = nằm ngoài mép phải
  const wRef = useRef(width);
  wRef.current = width;
  const moChat = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => g.dx < -8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => setChatOn(true),
      onPanResponderMove: (_e, g) => chatX.setValue(Math.min(1, Math.max(0, 1 + g.dx / wRef.current))),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -wRef.current / 4 || g.vx < -0.4) return void (tap(), setChat(true));
        Animated.spring(chatX, { toValue: 1, useNativeDriver: true, damping: 26, stiffness: 260, overshootClamping: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(chatX, { toValue: 1, useNativeDriver: true, overshootClamping: true }).start(),
    }),
  ).current;
  // 4.7.9: dựng sẵn trang Claude ngay khi mở Tiến độ (trước chờ 1,5 giây) để vuốt sang là có trang, không chờ nạp
  useEffect(() => {
    // 4.8.1 anh: vào app Claude là nạp trang chat liền (ngầm), kéo qua là có chữ. Đang xem tivi thì app này chưa mở nên không nạp gì.
    const t = setTimeout(() => setChatOn(true), 0);
    return () => clearTimeout(t);
  }, []);
  const [token, setTok] = useState<string | null | undefined>(undefined);
  const [repo, setRep] = useState(DEF_REPO);
  const [st, setSt] = useState<Status | null>(null);
  const [conn, setConn] = useState<Conn | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  const [gal, setGal] = useState<{ list: (Pic | string)[]; i: number } | null>(null);
  const [vid, setVid] = useState<Video | null>(null);
  const [sent, setSent] = useState('');
  // 4.8.4 anh: dòng báo nhỏ (đã lưu, đang tải, lệnh đã gửi...) đi chung vùng thông báo 1 dòng, ghi tên phim thay tên file, 6 giây tự ẩn
  useEffect(() => {
    if (!sent || /^Đang tải/.test(sent)) return;
    const t = setTimeout(() => setSent(''), 6000);
    return () => clearTimeout(t);
  }, [sent]);
  const lastLive = useRef(0);
  const lastGh = useRef(0);
  const lastOk = useRef(0); // 4.8.2: lần cuối hỏi thẳng PC được (chấm PC xanh theo cái này, không theo giờ PC ghi file)
  const saving = useRef(false);
  const dangTai = useRef(''); // tên video đang tải (tự tải hay bấm Tải về)
  const [filmId, setFilmId] = useState<string | null>(null);
  const [xemId, setXemId] = useState<string | null>(null); // phim đã cất mà anh đang mở xem lại
  const [duan, setDuan] = useState(''); // Claude 1.2: dự án đang xem (Làm Phim, Phim POV...)
  const [quet, setQuet] = useState(false);
  const prefs = usePrefs();
  const px = basePx(prefs);
  const scale = px / 16;

  useEffect(() => {
    (async () => {
      const [t, r, c] = await Promise.all([getToken(), getRepo(), AsyncStorage.getItem(CACHE).catch(() => null)]);
      setRep(r);
      setTok(t);
      if (c) try { setSt(JSON.parse(c)); setConn({ repo: r, token: t ?? '', pc: null }); } catch {}
      // Claude 1.3 anh: "mở lên nó cứ vô trang này" (Cài đặt): app ghép PC bằng link, không cần mã GitHub, nên không tự mở Cài đặt nữa
    })();
  }, []);

  // Tự lưu video mới vào Ảnh (Cài đặt). Chỉ khi nối thẳng PC (bản gốc), mỗi video một lần.
  // 4.7.1 anh dặn: phim xong thì luôn tự tải về, kể cả lúc PC tắt (bản gốc trên Google Drive).
  // 4.7.2: tải một video về Ảnh (nút Tải về ở mục Google Drive)
  const tenV = (v: Video, ss: Status | null | undefined = st) => {
    const f = ss?.films.find((x) => (x.videos ?? []).some((y) => y.name === v.name));
    return f ? nameFilm(f) : v.name.replace(/_share\.mp4$/i, '');
  };
  const saveVid = async (v: Video) => {
    // 4.9.5 (ảnh anh: 2 phim mới nhất hiện "Thử lại"): app đang tự tải phim mới về Ảnh mà anh bấm Tải về phim khác thì trước báo lỗi
    // ngay. Giờ: đúng phim đang tự tải thì nút hiện % của lần tải đó; phim khác thì xếp hàng, tải xong phim trước là tải tiếp.
    if (dangTai.current === v.name) return;
    if (saving.current) {
      datTai(v.name, { st: 'tai', pt: 0 });
      setSent(`Chờ tải xong ${dangTai.current ? tenV({ name: dangTai.current } as Video) : 'video trước'} rồi tải ${tenV(v)}`);
      const t0 = Date.now();
      while (saving.current && Date.now() - t0 < 30 * 60_000) await new Promise((r) => setTimeout(r, 700));
      if (saving.current) return (datTai(v.name, { st: 'loi', pt: 0 }), setSent('Video trước tải quá lâu, bấm lại sau'));
    }
    saving.current = true;
    dangTai.current = v.name;
    datTai(v.name, { st: 'tai', pt: 0 });
    setSent(`Đang tải ${tenV(v)}…`);
    try {
      if (!(await Photos.requestPermissionsAsync(true)).granted) return (datTai(v.name, { st: 'loi', pt: 0 }), setSent('Chưa cho app lưu vào Ảnh.'));
      const src = videoSource({ repo, token: token ?? '', pc: null }, v);
      if (!src) return datTai(v.name, { st: 'loi', pt: 0 });
      let lan = 0;
      const r = await taiLuu(src.uri, v.name, src.headers, (pt) => { if (pt !== lan) (lan = pt, datTai(v.name, { st: 'tai', pt })); });
      if (r === 'luu' || r === 'co') {
        datTai(v.name, { st: r === 'co' ? 'co' : 'xong', pt: 100 });
        setSent(r === 'co' ? `${tenV(v)} đã có trong Ảnh` : `Đã lưu Ảnh: ${tenV(v)}`);
        if (!coTrong(getPrefs().savedVids, v)) setPrefs({ savedVids: [...getPrefs().savedVids, v.name].slice(-200) });
      } else (datTai(v.name, { st: 'loi', pt: 0 }), setSent(`Chưa tải được ${tenV(v)} (mã ${r}), bấm lại`));
    } catch {
      datTai(v.name, { st: 'loi', pt: 0 });
      setSent(`Mất mạng, chưa tải xong ${tenV(v)}. Bấm lại`);
    } finally {
      saving.current = false;
      dangTai.current = '';
    }
  };

  const autoSave = async (st: Status, c: Conn) => {
    const p = getPrefs();
    // 4.10.0 anh: "tôi hông bật tự lưu file vào đt mà nó cự lưu", "bật mới tự tải tự lưu": công tắc tắt thì không tự tải gì cả,
    // kể cả phim xong (trước phim xong luôn tự tải theo lệnh 4.7.1)
    if (saving.current || !p.autoSave) return;
    const from = p.autoFrom ?? (setPrefs({ autoFrom: Date.now() / 1000 - 12 * 3600 }), Date.now() / 1000 - 12 * 3600);
    const v = st.films.flatMap((f) => f.videos ?? []).find((x) => !coTrong(p.savedVids, x) &&
      (!!c.pc || (vidKind(x) === 'xong' && x.at > from && (!!c.pc || !!x.drive))));
    if (!v) return;
    saving.current = true;
    dangTai.current = v.name;
    try {
      if (!(await Photos.requestPermissionsAsync(true)).granted) return;
      const src = videoSource({ ...c, light: false }, v);
      if (!src) return;
      // tự tải cũng hiện % trên nút của phim đó ở mục Google Drive (trước nút vẫn ghi Tải về, bấm vào là báo lỗi)
      let lan = -1;
      const r = await taiLuu(src.uri, v.name, src.headers, (pt) => { if (pt !== lan) (lan = pt, datTai(v.name, { st: 'tai', pt })); });
      if (r === 'luu' || r === 'co') {
        datTai(v.name, { st: r === 'co' ? 'co' : 'xong', pt: 100 });
        if (r === 'luu') setSent(`Đã tự lưu Ảnh: ${tenV(v, st)}`);
        setPrefs({ savedVids: [...getPrefs().savedVids, v.name].slice(-200) });
      } else (datTai(v.name, { st: 'loi', pt: 0 }), setSent(`Chưa tải được ${tenV(v, st)}, sẽ thử lại`));
    } catch {
      datTai(v.name, { st: 'loi', pt: 0 });
    } finally {
      saving.current = false;
      dangTai.current = '';
    }
  };

  const refresh = useCallback(async (pull = false) => {
    if (token === undefined) return; // 4.7.2: không có mã GitHub vẫn nối thẳng PC / tìm PC qua Drive
    // không nối thẳng được PC thì chỉ hỏi GitHub 10 giây một lần
    if (!pull && !conn?.pc && Date.now() - lastGh.current < POLL_GH - 500) return;
    lastGh.current = Date.now();
    if (pull) setBusy(true);
    try {
      const { s, c } = await loadStatus(repo, token ?? '');
      const p = getPrefs();
      if (p.video === 'nhe') c.light = true;
      else if (p.video === 'nhe4g') c.light = await Network.getNetworkStateAsync().then((n) => n.type === Network.NetworkStateType.CELLULAR).catch(() => false);
      if (c.pc) lastOk.current = Date.now();
      if (c.pc) void guiWidget(c.pc);
      setSt(s);
      setConn(c);
      setErr('');
      if (Date.now() - lastLive.current > LIVE_EVERY) {
        lastLive.current = Date.now();
        send(c, { type: 'live', secs: 180, screen: 'off' }).catch(() => (lastLive.current = 0));
      }
      AsyncStorage.setItem(CACHE, JSON.stringify(s)).catch(() => {});
      autoSave(s, c);
      baoMoi(s);
      rungKhiCoViec(s).catch(() => {});
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }, [token, repo, conn?.pc]);

  useEffect(() => {
    if (token === undefined) return;
    refresh();
    const t = setInterval(() => AppState.currentState === 'active' && onNow() && refresh(), POLL);
    const sub = AppState.addEventListener('change', (a) => a === 'active' && ((lastLive.current = 0), refresh(true)));
    return () => (clearInterval(t), sub.remove());
  }, [token, refresh]);
  useEffect(() => {
    if (hien && token !== undefined) refresh(true);
  }, [hien]);

  // đổi tốc độ ảnh màn hình trong Cài đặt: báo PC ngay

  // 4.7.1: thông báo đầu app chỉ cho phim xong và bản nháp đã sửa; lần đầu mở bản này thì coi như đã xem hết
  const [bao, setBao] = useState<{ film: string; v: Video; kind: 'xong' | 'nhap' }[]>([]);
  const baoMoi = (s: Status) => {
    const p = getPrefs();
    const all = s.films.flatMap((x) => (x.videos ?? []).map((v) => ({ film: x.id, v, kind: vidKind(v) }))).filter((x): x is { film: string; v: Video; kind: 'xong' | 'nhap' } => !!x.kind);
    if (!p.seenVids) return void setPrefs({ seenVids: all.map((x) => vidKey(x.v)) });
    // 4.8.4: một video (cùng tên file) chỉ báo một lần, dù nằm ở nhiều chỗ hay giờ sửa file đổi
    const fresh = all.filter((x, i) => !coTrong(p.seenVids, x.v) && all.findIndex((y) => y.v.name === x.v.name) === i);
    if (!fresh.length) return;
    setPrefs({ seenVids: [...p.seenVids, ...fresh.map((x) => vidKey(x.v))].slice(-300) });
    setBao((b) => [...fresh, ...b.filter((y) => !fresh.some((x) => x.v.name === y.v.name))].slice(0, 8));
    thud();
  };

  const cmd = async (c: Record<string, unknown>, done: string) => {
    if (!conn) throw new Error('Chưa nối được');
    thud();
    const via = await send(conn, c);
    setSent(`${done} ${via === 'pc' ? 'PC đã nhận.' : via === 'cho' ? 'PC đang tắt: lệnh giữ trên máy, PC bật lại là tự gửi.' : 'Gửi qua GitHub, PC nhận trong khoảng 10-20 giây.'}`);
    setTimeout(() => refresh(), via === 'pc' ? 1500 : 15_000);
  };

  // 4.8.2 anh: chấm PC hay đỏ dù PC vẫn mở. PC ghi trạng thái khoảng 67 giây một lần (lâu hơn lúc render nặng) mà app đòi dưới 60 giây.
  // Giờ: hỏi thẳng PC trả lời được trong 30 giây là PC đang mở; không nối thẳng được thì mới xét giờ PC ghi (qua GitHub, 4 phút).
  const online = !!st && (Date.now() - lastOk.current < 30_000 || Date.now() / 1000 - st.at < (conn?.pc ? 180 : 240));
  useEffect(() => keepMac(st?.pc?.wol?.mac), [st?.pc?.wol?.mac]);
  const w = width - 32;

  // 4.4.9: anh bỏ phần chat; ngăn này chỉ còn xem trước ảnh, video và duyệt cảnh.
  // thứ tự cố định theo lúc bắt đầu (PC xếp theo lần sửa cuối, để vậy thì trang tiêu đề nhảy chỗ khi đang kéo)
  // 4.9.5 anh: phim ghim luôn đứng đầu (mở app là vào phim ghim đầu); còn lại như cũ, mới làm trước
  // Claude 1.2 anh: "liên kết với 3D MỚI Làm Phim POV để theo dõi 2 bên": mỗi lần xem phim của một dự án, đổi ở hàng nút đầu trang
  const daDs = st?.duAn?.theo ?? [];
  const daChon = daDs.some((x) => x.id === duan) ? duan : daDs[0]?.id ?? '';
  const daGoc = st?.duAn?.goc ?? daDs[0]?.id ?? ''; // phim PC chưa gắn dự án thì thuộc dự án gốc (Làm Phim)
  const cuaDa = (x: Film) => !daChon || (x.duan || daGoc) === daChon;
  const all = [...(st?.films ?? []).filter(cuaDa), ...(st?.nghi ?? []).filter((x) => cuaDa(x) && xemId === x.id || filmId === x.id)].sort((a, b) => (a.ghim || 999) - (b.ghim || 999) || b.started - a.started || a.id.localeCompare(b.id));
  // 4.6.2: phim đã cất không hiện trên tiêu đề nữa.
  // 4.8.0 anh: cất được cả phim đang làm (nút Cất ở mỗi dòng dự án). Cất chỉ là ẩn trong app: việc trên PC vẫn chạy, file vẫn còn.
  // Phim đã cất mà cần duyệt hay đang chạy VGA thì mục Đã cất ghi một dòng nhỏ, không tự nhảy lại danh sách.
  const isCat = (x: Film) => prefs.cat.includes(x.id) && !x.ghim; // 4.9.5: phim ghim không bị cất
  const films = all.filter((x) => !isCat(x));
  const xongs = all.filter(isCat);
  // 4.8.1 anh: luôn chỉ 3 ô phim (VGA trước, rồi phim đang đợi); phim thứ 4 trở đi và phim đã cất vào mục "Phim khác"
  const nhoms = nhom(films);
  const khac = [...nhoms.slice(3).flatMap((x) => x.films), ...xongs];
  // 4.9.5 anh: "bấm vô ra cái khác, nhảy lung tung phim". Trước: phim đang xem mà một lần làm mới PC chưa gửi (bị gộp, quá giờ ẩn...)
  // là app chọn phim đầu danh sách và ghi đè luôn phim anh chọn. Giờ phim anh chọn giữ theo mã: lỡ một lần làm mới thiếu thì vẫn hiện
  // bản lần trước, có lại là cập nhật tiếp; chỉ khi chưa chọn phim nào app mới tự chọn.
  const daThay = useRef<Record<string, Film>>({});
  for (const x of all) daThay.current[x.id] = x;
  const chon = filmId ? all.find((x) => x.id === filmId && (!isCat(x) || xemId === x.id)) ?? (prefs.cat.includes(filmId) && xemId !== filmId ? undefined : daThay.current[filmId]) : undefined;
  const f = chon ?? nhoms[0]?.main ?? films[0];
  useEffect(() => {
    if (f && !filmId) setFilmId(f.id);
  }, [f?.id, filmId]);
  // 4.5.6: thẻ đang mở (giữ khi đổi phim), và phim vừa ra lệnh làm: PC thêm xong là chuyển sang luôn
  const [sec, setSec] = useState<Sec>('buoc');
  const [newFilm, setNewFilm] = useState<string | null>(null);
  useEffect(() => {
    if (newFilm && films.some((x) => x.id === newFilm)) (setFilmId(newFilm), setSec('buoc'), setNewFilm(null));
  }, [newFilm, films.map((x) => x.id).join()]);
  const [moXong, setMoXong] = useState(false);
  const [menu, setMenu] = useState(false);
  const [timL, setTimL] = useState(false); // 4.10.0 bảng Tìm luồng đang làm
  // Claude 1.2 anh: "mở lên là như cũ lúc thoát app thì về như cũ": nhớ trang (Chat hay Tiến độ), dự án, phim, mục đang mở.
  // Trang chat claude.ai đang đọc đã nhớ sẵn (prefs.chatUrl). Đọc lại một lần lúc mở, rồi ghi mỗi lần đổi.
  const [daNap, setDaNap] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CHO)
      .then((v) => {
        const o = JSON.parse(v || '{}') as { film?: string | null; xem?: string | null; sec?: Sec; duan?: string };
        // Claude 1.3 anh: "mở xong vào thẳng chat": luôn mở trang Chat; phim, dự án, mục đang mở bên Tiến độ vẫn nhớ
        if (o.duan) setDuan(o.duan);
        if (o.film) setFilmId(o.film);
        if (o.xem) setXemId(o.xem);
        if (o.sec) setSec(o.sec);
      })
      .catch(() => {})
      .finally(() => setDaNap(true));
  }, []);
  useEffect(() => {
    if (daNap) AsyncStorage.setItem(CHO, JSON.stringify({ film: filmId, xem: xemId, sec: sec === 'luong' ? 'buoc' : sec, duan })).catch(() => {});
  }, [daNap, filmId, xemId, sec, duan]);
  const cat = (id: string) => {
    thud();
    setPrefs({ cat: [...getPrefs().cat.filter((x) => x !== id), id].slice(-100) });
    if (id !== f?.id) return; // cất phim khác trong danh sách: phim đang xem giữ nguyên
    setXemId(null);
    setFilmId(null);
    setSec('buoc');
  };
  const boCat = (id: string) => (thud(), setPrefs({ cat: getPrefs().cat.filter((x) => x !== id) }), setFilmId(id));
  const xemCat = !!f && isCat(f);
  // 4.5.7: mở từ thông báo thì sang đúng phim đó
  // Claude 1.1: ảnh lỗi từ Sửa phim: mở chat (chat tự gắn ảnh + câu dẫn vào ô nhập)
  useEffect(() => {
    const f = () => (setChatOn(true), setChat(true));
    duaVaoChat.add(f);
    return () => void duaVaoChat.delete(f);
  }, []);
  useEffect(() => {
    const go = () => { const x = takeFilm(); if (x) (setChat(false), setXemId(x), setFilmId(x), setSec('buoc')); if (takeChat()) (setChatOn(true), setChat(true)); };
    go();
    return onFilmLink(go);
  }, []);
  // gợi ý đã đưa vào hàng chờ thì không đếm là đang chờ chọn nữa
  // gọi như hàm (không dùng <FilmsView />) để ô ghi sửa và thẻ đang mở không bị dựng lại mỗi lần cập nhật
  const FilmsView = () => (
    <KbView bottom={0}>
      <View style={s.top}>
        {/* 4.8.1 anh: nút về Tivi là icon ‹ to bằng nút Cài đặt; Cài đặt to hơn, icon khác (thanh trượt). Tên phim nằm ở 3 ô bên dưới. */}
        {onBack ? <NutTron label="Về Xem Tivi" onPress={onBack} d="M15 4.5 7.5 12l7.5 7.5" /> : <View style={{ width: 38 }} />}
        <View style={{ flex: 1, alignItems: 'center', minWidth: 0 }}>
          {/* 4.8.1 anh: trên cùng là tên phim đang làm (như mẫu A), bấm vào sổ menu các phim 1, 2, 3, 4… */}
          <Press label="Chọn phim" onPress={() => (tap(), setMenu(true))} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' }}>
            <Text style={{ flexShrink: 1, color: C.text, fontSize: 19, fontWeight: '800' }} numberOfLines={1}>{f ? tenNgan(nhoms.find((x) => x.films.some((y) => y.id === f.id)) ?? nhom([f])[0], nameFilm) : 'Tiến độ phim'}</Text>
            <Text style={{ color: C.grey, fontSize: 14 }}>▾</Text>
          </Press>
          {!!st && !!conn && (
            // 4.7.1 anh dặn: PC và Claude gộp 1 dòng dưới tên phim, chấm xanh = ổn, chấm đỏ = chưa
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={[s.dot, { width: 7, height: 7, backgroundColor: online ? C.accent : C.red }]} />
              <Text style={{ color: online ? C.grey : C.red, fontSize: 12, fontWeight: '700' }}>PC</Text>
              <View style={[s.dot, { width: 7, height: 7, marginLeft: 4, backgroundColor: online && f?.claude?.s !== 'tat' ? C.accent : C.red }]} />
              <Text style={{ color: C.grey, fontSize: 12, fontWeight: '700' }}>Claude</Text>
              <Text style={{ color: online ? C.grey : C.red, fontSize: 12 }} numberOfLines={1}>
                {` · ${Date.now() / 1000 - st.at < 15 ? 'vừa cập nhật' : `cập nhật ${ago(st.at)}`}`}
              </Text>
            </View>
          )}
        </View>
        <NutTron label="Cài đặt" onPress={() => (tap(), setSetup(true))} d="M3.5 7h10M18.5 7h2M3.5 17h3M11.5 17h9" dots={[[16, 7], [9, 17]]} />
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: insets.bottom + 24, gap: 12 }}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => ((lastLive.current = 0), refresh(true))} tintColor={C.grey} />}
      >
        {!st || !conn ? (
          <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* 4.8.1: phim khác chờ duyệt đã hiện ngay trên ô của nó (3 ô dưới thanh CPU), bỏ dải nhắc riêng */}
            {/* 4.8.4 anh: thông báo xanh chỉ 1 dòng. Nhiều thông báo thì lần lượt trượt lên thay nhau trong dòng đó ("1/3"). */}
            {(bao.length > 0 || !!sent) && (
              <BaoChay
                ds={[...(sent ? [{ k: 'sent', icon: '✓', chu: sent }] : []), ...bao.map((b) => { const x = all.find((y) => y.id === b.film); const t = x ? nameFilm(x) : b.film;
                  return { k: vidKey(b.v), icon: b.kind === 'xong' ? '🎬' : '✏️', chu: b.kind === 'xong' ? `${t} · xong${coTrong(getPrefs().savedVids, b.v) ? ', đã lưu Ảnh' : ', đang tải'}` : `${t} · có nháp đã sửa` }; })]}
                mo={(n) => { if (sent && n === 0) return setSent(''); const b = bao[sent ? n - 1 : n]; if (!b) return; tap(); setFilmId(b.film); setSec('anh'); setVid(b.v); setBao((l) => l.filter((y) => y !== b)); }}
                dong={() => (tap(), setBao([]), setSent(''))}
              />
            )}
            {/* Claude 1.2: hàng nút dự án + nút Quét */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {daDs.map((d) => {
                const on = d.id === daChon;
                const n = (st.films ?? []).filter((x) => (x.duan || daGoc) === d.id).length;
                return (
                  <Press key={d.id} label={`Xem phim dự án ${d.ten}`} onPress={() => (tap(), setDuan(d.id), setFilmId(null), setXemId(null), setSec('buoc'))} style={[{ height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 }, on ? { backgroundColor: C.accent } : G.pill]}>
                    <Text style={{ color: on ? '#000' : C.text, fontSize: 14, fontWeight: '700' }}>{tenDuAn(d)}</Text>
                    {n > 0 && <Text style={{ color: on ? 'rgba(0,0,0,0.6)' : C.grey, fontSize: 13, fontWeight: '700' }}>{n}</Text>}
                  </Press>
                );
              })}
              <Press label="Quét dự án mới" onPress={() => (tap(), setQuet(true))} style={[{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center' }, G.pill]}>
                <Text style={{ color: C.text, fontSize: 14, fontWeight: '700' }}>+ Quét</Text>
              </Press>
            </ScrollView>
            {/* Claude 1.2 anh: bỏ Bật PC; PC tắt thì phim trên Google Drive hiện ngay, xem và tải thẳng từ Google */}
            {!online && (
              <View style={[s.strip, G.pill, { flexDirection: 'column', alignItems: 'stretch', gap: 2 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 }}>
                  <View style={[s.dot, { width: 9, height: 9, backgroundColor: C.red }]} />
                  <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: C.text }} numberOfLines={1}>PC đang tắt hay mất mạng</Text>
                </View>
                <Text style={{ color: C.grey, fontSize: 12, fontWeight: '700' }}>PHIM TRÊN GOOGLE DRIVE · xem, tải được khi PC tắt</Text>
                <DriveDs status={st} onPlay={setVid} onSave={saveVid} gioiHan={6} />
              </View>
            )}
            <View style={[s.strip, G.pill, { flexDirection: 'column', alignItems: 'stretch', gap: 5 }]}>
              {/* Bản sau 4.8.4 anh: thanh máy kiểu mẫu v4 cách A (ThanhMay.tsx). Bỏ 2 hàng 6 số cũ. */}
              <ThanhMay pc={st.pc} hien={hien} tuoi={conn?.pc ? (Date.now() - lastOk.current) / 1000 : Date.now() / 1000 - st.at}
                mat={conn?.pc ? Date.now() - lastOk.current > 15_000 : !online}
                duoi={st.pc.diskFreeGB != null ? <OCung free={st.pc.diskFreeGB} total={st.pc.diskTotalGB} tat={st.pc.tat} cmd={cmd} /> : null} />
            </View>
            {/* 4.9.2 anh: "bỏ 3 ô phim dưới mỗi lần coi 1 phim đang làm thôi": đổi phim ở tên phim trên cùng (▾) */}
            {f && xemCat && (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {films.length > 0 && (
                  <Press label="Về phim đang làm" onPress={() => (tap(), setFilmId(null), setSec('buoc'))} style={[s.cat, G.pill]}>
                    <Text style={s.catT}>‹ Về phim đang làm</Text>
                  </Press>
                )}
                <Press label="Đưa phim lên lại" onPress={() => boCat(f.id)} style={[s.cat, G.pill]}>
                  <Text style={s.catT}>Đưa lên lại</Text>
                </Press>
              </View>
            )}
            {f && !xemCat && f.steps.every((x) => x.state === 'done') && (
              <Press label="Cất phim vào mục Đã cất" onPress={() => cat(f.id)} style={[s.cat, { backgroundColor: C.accent, flex: undefined }]}>
                <Text style={[s.catT, { color: '#000' }]}>✓ Cất vào mục Đã cất</Text>
              </Press>
            )}
            {!!err && <Text style={[s.meta, { color: C.red }]}>{err}</Text>}
            {f ? (
              <FilmCard key={f.id} chon={(id) => (setXemId(null), setFilmId(id))} n={nhoms.find((x) => x.films.some((y) => y.id === f.id))} f={f} w={w} conn={conn} st={st} open={(list, i) => setGal({ list, i })} play={setVid} cmd={cmd} font={px} onLuong={setLuong} sec={sec} setSec={setSec} onPick={setNewFilm} />
            ) : (
              <>
                <Empty icon="🎬" title="Chưa có phim nào đang làm" text="Phim làm trong 3 ngày gần nhất sẽ hiện ở đây. Muốn làm phim mới thì nhắn trong Chat." />
                <Press label="Mở Chat" onPress={() => (tap(), setChatOn(true), setChat(true))} style={[s.btn, G.pill, { minHeight: 44 }]}>
                  <Text style={{ color: C.text, fontWeight: '700' }}>💬 Mở Chat</Text>
                </Press>
              </>
            )}
          </>
        )}
      </ScrollView>
    </KbView>
  );

  return (
    <Scale.Provider value={scale}>
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      {token === undefined ? null : !conn ? (
        <View style={{ flex: 1 }}>
          <View style={s.top}>
            {onBack ? <TiviBack onBack={onBack} /> : null}
            <View style={{ flex: 1 }} />
            <Press label="Cài đặt" onPress={() => (tap(), setSetup(true))} style={s.gear}>
              <Text style={{ color: C.grey, fontSize: 20 }}>⚙︎</Text>
            </Press>
          </View>
          {err ? <Empty icon="⚠️" title="Chưa nối được" text={err} /> : <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} />}
          {/* Claude 1.2: chưa nối được PC thì vẫn xem, tải được phim trên Google Drive */}
          {!!err && (
            <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}>
              <Text style={{ color: C.grey, fontSize: 12, fontWeight: '700', paddingVertical: 8 }}>PHIM TRÊN GOOGLE DRIVE · xem, tải được khi PC tắt</Text>
              <DriveDs status={st} onPlay={setVid} onSave={saveVid} />
            </ScrollView>
          )}
        </View>
      ) : (
        FilmsView()
      )}
      <MenuPhim shown={menu} close={() => setMenu(false)} ds={nhoms} cats={xongs} nghi={(st?.nghi ?? []).filter((x) => !films.some((y) => y.id === x.id) && !isCat(x))} cur={f?.id} ten={nameFilm} cat={(ids) => ids.forEach(cat)} boCat={boCat}
        pick={(id, daCat) => (setXemId(daCat ? id : null), setFilmId(id), setSec('buoc'))}
        ghim={st?.ghim} onGhim={(id, on) => void cmd({ type: 'phim_ghim', film: id, on }, on ? `Đã ghim ${nameFilm(all.find((x) => x.id === id) ?? ({ id } as Film))}.` : 'Đã bỏ ghim.').then(() => on && (setXemId(null), setFilmId(id))).catch(() => {})}
        them={st?.ungVien} onThem={(id, t) => void cmd({ type: 'phim_them', film: id, title: t }, `Đã thêm ${t || id}, PC đưa vào danh sách trong ít giây`).then(() => setNewFilm(id)).catch(() => {})}
        onTimLuong={() => setTimL(true)} />
      <TimLuong shown={timL} close={() => setTimL(false)} conn={conn} />
      {conn && <Gallery g={gal} conn={conn} screen={st?.screen} close={() => setGal(null)} />}
      {(conn || vid?.drive) && <VideoBox v={vid} conn={conn ?? { repo: repo, token: token ?? '', pc: null }} close={() => setVid(null)} />}
      <QuetDuAn shown={quet} close={() => setQuet(false)} st={st} cmd={cmd} lamMoi={() => refresh(true)} />
      <Settings
        shown={setup}
        repo={repo}
        token={token ?? ''}
        conn={conn}
        hw={st?.pc ? [st.pc.gpu && `GPU ${st.pc.gpu.use}% ${st.pc.gpu.temp}°C`, st.pc.gpu && `VRAM ${Math.round(st.pc.gpu.mem / 1024)}/${Math.round(st.pc.gpu.memTotal / 1024)}G`, st.pc.cpu != null && `CPU ${st.pc.cpu}%`, st.pc.ram && `RAM ${st.pc.ram[0]}/${st.pc.ram[1]}G`, st.pc.blender ? `${st.pc.blender} Blender` : '', st.pc.diskFreeGB != null && `ổ ${Math.round(st.pc.diskFreeGB)}G`].filter(Boolean).join(' · ') : ''}
        videos={(st?.films ?? []).flatMap((f) => f.videos ?? []).map((v) => v.name)}
        close={() => setSetup(false)}
        status={st}
        tuDuyet={!!st?.tuDuyet && <TuDuyet v={st.tuDuyet} cmd={cmd} />}
        onPlay={(v) => (setSetup(false), setTimeout(() => setVid(v), 450))}
        onSave={saveVid}
        save={async (t, r) => {
          await setRepo(r);
          setRep(r || DEF_REPO);
          if (t !== null) {
            await setToken(t);
            setTok(t.trim() || null);
          }
        }}
      />
      {/* 4.7.6: Chat không còn là thẻ: vuốt sang trái từ mép phải (hay chạm tay nắm "‹") là trang Claude trượt vào. */}
      {/* 4.8.0 anh: bỏ tay nắm: chỉ vuốt sang trái từ mép phải là qua chat, vuốt sang phải là về. */}
      {!chat && <View accessibilityLabel="Vuốt sang trái để mở chat Claude" accessibilityActions={[{ name: 'activate', label: 'Mở chat Claude' }]} onAccessibilityAction={() => (setChatOn(true), setChat(true))} style={{ position: 'absolute', right: 0, top: '12%', bottom: '12%', width: 24, zIndex: 50 }} {...moChat.panHandlers} />}
      {(chatOn || chat) && <ChatClaude pos={chatX} open={chat} close={dongChat} />}
      {luong && conn && (() => {
        const lf = (st?.films ?? []).find((x) => x.id === luong);
        return lf ? <Luong f={lf} conn={conn} font={px} close={() => setLuong(null)} open={(list, i) => setGal({ list, i })} play={setVid} /> : null;
      })()}
    </View>
    </Scale.Provider>
  );
}

/** 4.5.7: đèn báo PC, đường truyền và phiên Claude của phim đang xem. Xanh = chạy, vàng = chờ bạn hoặc chạy đường chậm, xám = nghỉ, đỏ = tắt. */
function Den({ st, f, online, direct }: { st: Status; f?: Film; online: boolean; direct: boolean }) {
  const c = f?.claude;
  const claude: [string, string] = !online || !c?.s ? ['Claude: chưa rõ', C.grey]
    : c.s === 'lam' ? ['Claude đang làm', C.accent]
    : c.s === 'cho' ? ['Claude chờ bạn duyệt', AM]
    : c.s === 'tat' ? ['Claude chưa mở', C.red]
    : ['Claude đang nghỉ', C.grey];
  const ds: [string, string][] = [
    ...(online ? [['PC bật', C.accent] as [string, string]] : []), // 4.7.1: mất tín hiệu chỉ báo 1 dòng đỏ dưới tên phim
    ...(online ? [(direct ? ['Nối thẳng', C.accent] : ['Qua GitHub, chậm hơn', AM]) as [string, string]] : []),
    claude,
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 3 }}>
      {ds.map(([t, col]) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={[s.dot, { backgroundColor: col }]} />
          <Text style={{ fontSize: 13, fontWeight: '700', color: col === C.grey ? C.grey : C.text }}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

type CardProps = { n?: Nhom; chon: (id: string) => void; onLuong: (film: string) => void; sec: Sec; setSec: (s: Sec) => void; onPick: (film: string) => void; f: Film; w: number; conn: Conn; st: Status; open: Open; play: (v: Video) => void; cmd: (c: Record<string, unknown>, done: string) => Promise<void>; font: number };
type Sec = 'buoc' | 'anh' | 'duyet' | 'luong' | 'chat' | 'loi'; // 4.8.4: Bước vào dòng gộp trong ô phim, thêm Lỗi đã lưu // 4.7.1: bỏ Gợi ý, gộp Ảnh + Video

const CHO = 'claude:cho:v1';
export const nameFilm = (x: Film) => x.title || TITLES[x.id] || x.id;

/** 4.5.5: tên phim ở trên cùng, kéo qua lại (hoặc bấm) để đổi phim; chấm bên dưới cho biết đang ở phim nào, chấm vàng = phim đang chờ duyệt. */
function FilmPager({ films, id, pick }: { films: Film[]; id: string; pick: (id: string) => void }) {
  const [w, setW] = useState(0);
  const ref = useRef<ScrollViewInstance>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drag = useRef(false);
  const i = Math.max(0, films.findIndex((x) => x.id === id));
  const ids = films.map((x) => x.id).join();
  const at = useRef(0);
  useEffect(() => {
    if (w && Math.round(at.current / w) !== i) ref.current?.scrollTo({ x: i * w, animated: at.current > 0 || i > 0 });
  }, [i, w, ids]);
  useEffect(() => () => clearTimeout(wait.current), []);
  const settle = () => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => {
      if (drag.current || !w) return;
      const x = films[Math.round(at.current / w)];
      if (x && x.id !== id) (tap(), pick(x.id));
    }, 90);
  };
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center' }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {w > 0 && (
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          scrollEnabled={films.length > 1}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => (drag.current = true)}
          onScrollEndDrag={() => ((drag.current = false), settle())}
          onScroll={(e) => ((at.current = e.nativeEvent.contentOffset.x), settle())}
          style={{ width: w, flexGrow: 0 }}
        >
          {films.map((x) => (
            <Pressable key={x.id} accessibilityLabel={`Phim ${nameFilm(x)}, kéo ngang để đổi`} onPress={() => films.length > 1 && (tap(), pick(films[(i + 1) % films.length].id))} style={{ width: w, paddingHorizontal: 4, paddingVertical: 3, alignItems: 'center' }}>
              <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{nameFilm(x)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {films.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 6, paddingVertical: 3 }}>
          {films.map((x) => (
            <View key={x.id} style={{ width: x.id === id ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: x.gates.some((g) => g.state === 'cho') ? AM : x.id === id ? C.accent : C.dim }} />
          ))}
        </View>
      )}
    </View>
  );
}

function Empty({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingVertical: 40, paddingHorizontal: 24 }}>
      <Text style={{ fontSize: 34 }}>{icon}</Text>
      <Text style={s.b}>{title}</Text>
      <Text style={[s.meta, { textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

// 4.7.4 anh dặn: khu vực CPU thêm mức ổ cứng; ổ dâng cao thì cảnh báo và nhắc phiên làm phim dọn.
// PC tự nhắc khi ổ E còn dưới 80 GB (mỗi phim 3 giờ một lần); nút Nhắc dọn để anh nhắc ngay. PC không tự xóa gì.
// 4.8.1 anh: ổ đĩa chỉ hiện % đã dùng (bỏ "còn 204/932 GB"). Xanh = còn nhiều, vàng = đầy dần, đỏ = gần đầy.
/** Màu số máy: dưới `vang` là xanh, dưới `do` là vàng, còn lại đỏ. */
function muc(v: number, vang: number, doo: number) {
  return v >= doo ? C.red : v >= vang ? AM : C.accent;
}

// 4.8.2 anh: ổ cứng gọn thành 1 hàng 3 ô như GPU/Nhiệt/VRAM: "Ổ đĩa 91%" | vạch | Nhắc dọn.
// 4.9.3 anh: "2 nút 2 bên cân đối", nút phải "Tắt máy khi xong", bấm đổi màu, bấm lại là hủy.
// PC tắt khi render xong, CPU nghỉ, rồi đủ 10 phút không có việc (10 phút đó là đếm ngược hiện trên nút).
function OCung({ free, total, tat, cmd }: { free: number; total?: number; tat?: Status['pc']['tat']; cmd: (c: Record<string, unknown>, done: string) => Promise<void> }) {
  const [gui, setGui] = useState(false);
  const [moi, setMoi] = useState<{ bat: boolean; at: number } | null>(null); // bấm rồi, chờ PC báo lại
  const used = total ? Math.max(0, Math.min(1, 1 - free / total)) : 0;
  const pct = Math.round(used * 100);
  const mucO = pct >= 90 || free < 40 ? 'do' : pct >= 80 || free < 80 ? 'vang' : 'ok';
  const mau = mucO === 'do' ? C.red : mucO === 'vang' ? AM : C.accent;
  const bat = moi && Date.now() - moi.at < 15000 ? moi.bat : !!tat?.bat;
  const con = bat && tat?.bat && tat.con != null ? tat.con : null;
  const demNguoc = con != null;
  const mauTat = demNguoc ? C.red : AM;
  const nut = (on: boolean, col: string) => [ct2.nut, on && { backgroundColor: col, borderColor: col }];
  const bamTat = () => {
    tap();
    const b = !bat;
    setMoi({ bat: b, at: Date.now() });
    cmd({ type: 'tat_khi_xong', bat: b }, b ? 'PC sẽ tắt khi render xong 10 phút.' : 'Đã hủy tắt máy.').catch(() => setMoi(null));
  };
  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Press label={mucO === 'ok' ? 'Nhắc dọn ổ' : 'Ổ sắp đầy, nhắc dọn ổ'} onPress={() => (tap(), setGui(true), cmd({ type: 'don' }, 'Đã nhắc phiên làm phim dọn ổ.').catch(() => setGui(false)))}
          style={[ct2.nut, { borderColor: mucO === 'ok' ? C.line : mau }]}>
          <FixText numberOfLines={1} style={{ ...CHU_NUT, color: mucO === 'ok' ? C.text : mau }}>{gui ? '✓ Đã nhắc' : 'Nhắc dọn'}</FixText>
        </Press>
        <View style={{ flex: 1.15, alignItems: 'center', gap: 3, marginTop: -6 }}>{/* 4.9.4 anh: cụm Ổ đĩa nâng lên, cân giữa với 2 nút */}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
            <FixText numberOfLines={1} style={{ fontSize: 13.5, color: C.grey }}>Ổ đĩa</FixText>
            <FixText numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '700', color: mau, fontVariant: ['tabular-nums'] }}>{`${pct}%`}</FixText>
          </View>
          <View style={{ width: '90%', height: 7, borderRadius: 3.5, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
            <View style={{ width: `${pct}%`, height: '100%', backgroundColor: mau }} />
          </View>
        </View>
        <Press label={bat ? 'Hủy tắt máy khi xong' : 'Tắt máy khi render xong'} onPress={bamTat} style={nut(bat, mauTat)}>
          <Ico k="tat" col={bat ? '#000' : C.text} s={17} />
          <FixText numberOfLines={1} style={{ ...CHU_NUT, color: bat ? '#000' : C.text, fontVariant: ['tabular-nums'] }}>
            {demNguoc ? `Tắt sau ${Math.floor(con! / 60)}:${two(con! % 60)}` : 'Tắt khi xong'}
          </FixText>
        </Press>
      </View>
      {bat && (
        <FixText numberOfLines={1} style={{ fontSize: 12.5, color: mauTat, textAlign: 'right' }}>
          {demNguoc ? 'Hết việc, máy tắt khi hết giờ · bấm nút để hủy' : tat?.bat && tat.ly ? `Chờ xong: ${tat.ly}` : 'Tắt khi render xong và máy nghỉ đủ 10 phút'}
        </FixText>
      )}
      {!bat && !!tat?.da_tat && Date.now() / 1000 - tat.da_tat < 3600 && (
        <FixText numberOfLines={1} style={{ fontSize: 12.5, color: C.grey, textAlign: 'right' }}>PC đã tắt · phải về mở máy, chưa bật từ xa được</FixText>
      )}
    </View>
  );
}
const ct2 = StyleSheet.create({
  nut: { ...NUT, flex: 1, borderColor: C.line, backgroundColor: 'rgba(255,255,255,0.05)' }, // 4.9.4: cùng kiểu nút thẻ phim
});

/** Nút tròn trên đầu (về Tivi, Cài đặt): cùng cỡ 38, icon 22 (4.8.1 anh: nhỏ lại xíu). */
function NutTron({ label, onPress, d, dots }: { label: string; onPress: () => void; d: string; dots?: [number, number][] }) {
  return (
    <Press label={label} onPress={onPress} style={[{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }, G.pill]}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path d={d} stroke={C.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {dots?.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2.6} stroke={C.text} strokeWidth={2.2} fill="none" />)}
      </Svg>
    </Press>
  );
}

function FilmCard({ n, chon, f, w, conn, st, open, play, cmd, font, onLuong, sec, setSec, onPick }: CardProps) {
  const done = f.steps.filter((x) => x.state === 'done').length;
  const doing = f.steps.find((x) => x.state === 'doing') ?? f.steps.find((x) => x.state === 'todo');
  const wait = f.gates.find((g) => g.state === 'cho');
  const last = (f.chat ?? []).slice(-1)[0];
  const [moBuoc, setMoBuoc] = useState(false);
  const tabs: { id: Sec; t: string; n?: number; dot?: boolean }[] = [
    // 4.7.4: bỏ Luồng (anh không dùng nữa). 4.7.6: bỏ thẻ Chat, vuốt sang trái để mở chat Claude.
    // 4.8.4 anh: ô Bước trùng ý với ô phim: danh sách việc bung ra khi chạm dòng "đang làm gì" trong ô phim.
    { id: 'anh', t: 'Ảnh·Video' },
    { id: 'duyet', t: 'Duyệt', n: f.history?.length ?? 0 },
  ];
  const coi = sec === 'buoc' ? 'anh' : sec;
  const eta = f.eta && done < 10 ? `xong khoảng ${clock(f.eta.at)} (còn ${f.eta.min >= 60 ? `${Math.floor(f.eta.min / 60)} giờ ${f.eta.min % 60} phút` : `${f.eta.min} phút`})` : '';
  return (
    <View style={{ gap: 12 }}>
      {/* 4.8.1 anh: gói hết vào 1 ô (đang làm gì, render tới đâu, chờ card, giờ xong, 4 nút nhỏ) cho vừa 1 trang iPhone 15 Pro Max.
          Danh sách việc đầy đủ nằm ở thẻ Bước, khung hình đang render ở thẻ Ảnh·Video, Duyệt tự động trong Cài đặt. */}
      <OPhim n={n} f={f} pick={chon} cmd={cmd} moBuoc={moBuoc} onBuoc={() => setMoBuoc((x) => !x)} nameOf={(id) => { const x = st.films.find((y) => y.id === id); return x ? nameFilm(x) : id; }} />
      {moBuoc && <CacBuoc f={f} st={st} onPick={chon} />}
      {moBuoc && !f.moi && !(f.ds?.list.length || f.ds?.ref) && <Steps f={f} />}
      {moBuoc && !!f.bang?.rows.length && <BangCanh b={f.bang} />}
      {/* Claude 1.1 anh: "trang tiến độ bây h làm bỏ Đoạn phim đi": bỏ hàng Đoạn phim (xem đoạn, khoanh lỗi chỉ còn trên app PC) */}
      {/* Claude 1.1 anh: Đoạn phim đổi thành Sửa phim: video xem trước mới nhất tự vào, khoanh lỗi, tạo ảnh lỗi gửi vào chat */}
      {conn && <SuaPhimThe film={f.id} ten={nameFilm(f)} videos={f.videos} conn={conn} />}
      {wait && <GateBox f={f} g={wait} w={w} conn={conn} open={open} cmd={cmd} play={play} />}
      {!f.moi && <TuMoPhim film={f.id} tu={st.tu} cmd={cmd} />}
      <View style={[s.tabs, G.pill]}>
        {tabs.map((t) => (
          <Press key={t.id} label={t.t} onPress={() => (tap(), t.id === 'luong' ? onLuong(f.id) : setSec(t.id))} style={[s.tab, coi === t.id && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 13.5, fontWeight: '700', color: coi === t.id ? C.text : C.grey }}>{t.t}{t.n ? <Text style={{ fontWeight: '500', color: C.dim }}>{` ${t.n}`}</Text> : null}</Text>
            {t.dot && <View style={s.badge} />}
          </Press>
        ))}
      </View>
      {sec === 'duyet' && <History f={f} />}
      {coi === 'anh' && (
        <View style={{ gap: 8 }}>
          {/* 4.8.1: khung "Đang sửa lại" (bản xong trước, đang sửa gì) dời vào đây, ô phim trên đầu đã ghi Đang sửa lại */}
          {!!f.sua && <SuaLai f={f} play={play} />}
          <Pics f={f} w={w} conn={conn} open={open} />
          {!!f.hinh?.length && <View style={{ marginBottom: 8 }}><KhungHinh film={f.id} hinh={f.hinh} conn={conn} w={w} /></View>}
          {(f.videos ?? []).map((v) => {
            const ok = !!videoSource(conn, v);
            return (
              <Press key={v.p} label={`Xem ${v.name}`} onPress={() => ok && play(v)} style={[s.vrow, G.pill]}>
                <View style={[s.play, { backgroundColor: ok ? C.accent : C.line }]}><Ico k="chay" col="#000" s={15} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{v.name}</Text>
                  <Text style={s.meta}>{`${ago(v.at)} · ${conn.pc ? `bản gốc ${mb(v.size)}` : v.f ? 'bản 720p qua GitHub' : 'đang nén bản 720p'}`}</Text>
                </View>
              </Press>
            );
          })}
          {!f.videos?.length && !f.hinh?.length && !f.images.length && <Empty icon="🎞️" title="Chưa có ảnh, video" text="Ảnh duyệt và video xuất ra thư mục final sẽ tự hiện ở đây." />}
        </View>
      )}
    </View>
  );
}

// 4.7.8 anh: mở lên là thấy mọi dự án đang làm (cả dự án mới khởi tạo), mỗi dự án một dòng: tên, đang làm gì, xong mấy việc.
function trangThai(x: Film, films: Film[]) {
  const ds = x.ds?.ref ? films.find((y) => y.id === x.ds!.ref)?.ds ?? null : x.ds ?? null;
  const cur = ds?.list.find((y) => y.s === '✱');
  if (x.gates.some((g) => g.state === 'cho')) return { t: 'Đang chờ bạn duyệt', col: AM };
  if (x.sua) return { t: `Đang sửa lại: ${cur?.t ?? x.sua.viec}`, col: AM };
  if (cur) return { t: cur.t, col: x.run && !x.run.idle ? AM : C.text };
  if (ds && ds.list.every((y) => y.s === '✓')) return { t: 'Đã xong các việc đang có', col: C.accent };
  if (x.steps.every((y) => y.state === 'done')) return { t: 'Đã xong phim', col: C.accent };
  if (/TẠM DỪNG|đang dừng/i.test(x.ds?.title ?? '')) return { t: 'Tạm dừng', col: C.grey };
  const st = x.steps.find((y) => y.state === 'doing') ?? x.steps.find((y) => y.state === 'todo');
  return { t: st ? `${st.state === 'doing' ? 'Đang' : 'Tiếp theo'}: ${st.name}` : '', col: C.grey };
}
// 4.8.0 anh: xếp theo việc quan trọng: đang chạy VGA (nổi bật) > chờ duyệt > đang làm việc nhẹ > đứng yên.
  const hang = (x: Film) => (x.claude?.s === 'lam' ? 0 : x.dk?.uu ? 1 : x.gates.some((g) => g.state === 'cho') ? 2 : x.vga ? 3 : x.run && !x.run.idle ? 4 : 5);
function DuAnList({ films, cur, pick, cat }: { films: Film[]; cur: string; pick: (id: string) => void; cat: (id: string) => void }) {
  const ds0 = [...films].sort((a, b) => hang(a) - hang(b) || b.updated - a.updated);
  return (
    <View style={[s.card, G.card, { paddingVertical: 4, gap: 0 }]}>
      <Text style={[s.meta, { paddingTop: 6, paddingBottom: 2 }]}>{`Dự án đang có (${films.length})`}</Text>
      {ds0.map((x, i) => {
        const tt = trangThai(x, films);
        const ds = x.ds?.ref ? films.find((y) => y.id === x.ds!.ref)?.ds ?? null : x.ds ?? null;
        const ok = ds ? ds.list.filter((y) => y.s === '✓').length : x.steps.filter((y) => y.state === 'done').length;
        const n = ds ? ds.list.length : 10;
        return (
          <Press key={x.id} label={`Mở dự án ${nameFilm(x)}`} onPress={() => pick(x.id)} style={[s.xrow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }, x.id === cur && { backgroundColor: 'rgba(255,255,255,0.06)', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 10 }]}>
            <View style={{ flex: 1, gap: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {x.vga && <View style={s.vga}><Text style={{ color: '#000', fontSize: 11, fontWeight: '900' }}>VGA</Text></View>}
                <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: x.vga ? '900' : '700' }} numberOfLines={1}>{nameFilm(x)}</Text>
              </View>
              <Text style={{ color: x.vga ? C.accent : tt.col, fontSize: 13 }} numberOfLines={2}>{x.vga ? `Đang chạy VGA · ${tt.t}` : tt.t}</Text>
            </View>
            <Text style={{ fontSize: 13, color: C.grey, fontVariant: ['tabular-nums'] }}>{`${ok}/${n}`}</Text>
            <Press label={`Cất dự án ${nameFilm(x)}`} onPress={() => cat(x.id)} style={s.catNho}>
              <Text style={{ color: C.grey, fontSize: 12.5, fontWeight: '700' }}>Cất</Text>
            </Press>
          </Press>
        );
      })}
    </View>
  );
}

// 4.7.8 anh: mỗi dự án hiện đủ các bước thật bằng lời dễ hiểu (Tra tin, viết hồ sơ / Viết lời đọc / Thu giọng…), theo bảng việc
// mà phiên làm phim tự ghi. Dự án chưa có bảng việc thì nói rõ là chưa có, không đoán.
function CacBuoc({ f, st, onPick }: { f: Film; st: Status; onPick: (id: string) => void }) {
  const ds = f.ds;
  if (ds?.ref) {
    const o = st.films.find((y) => y.id === ds.ref);
    return (
      <Press label="Mở bảng việc chung" onPress={() => (tap(), onPick(ds.ref!))} style={[s.card, G.card, { gap: 4 }]}>
        <Text style={s.meta}>Các bước</Text>
        <Text style={{ color: C.text, fontSize: 15 }}>{`Làm chung một lượt với ${o ? nameFilm(o) : ds.ref}: ${ds.title}. Bấm để xem các bước ›`}</Text>
      </Press>
    );
  }
  if (!ds?.list.length)
    return (
      <View style={[s.card, G.card, { gap: 4 }]}>
        <Text style={s.meta}>Các bước</Text>
        <Text style={{ color: C.grey, fontSize: 14, lineHeight: 20 }}>{f.steps.every((x) => x.state === 'done') ? 'Phim đã xong. Các bước đã làm xem ở thẻ Bước bên dưới.' : 'Dự án này chưa có danh sách bước bằng lời (phiên làm phim chưa ghi). Bên dưới là 10 bước theo sổ giờ.'}</Text>
      </View>
    );
  return <BangViec ds={ds} />;
}

// 4.8.1 anh: ô Bước gọn cho vừa 1 trang: việc đã xong gom 1 dòng, hiện việc đang làm + 2 việc kế, bấm mới mở hết.
function BangViec({ ds }: { ds: NonNullable<Film['ds']> }) {
  const [het, setHet] = useState(false);
  const ok = ds.list.filter((x) => x.s === '✓').length;
  const con = ds.list.filter((x) => x.s !== '✓');
  const dang = con.filter((x) => x.s === '✱');
  const ke = con.filter((x) => x.s !== '✱');
  const hien = het ? ds.list : [...dang, ...ke.slice(0, Math.max(1, 3 - dang.length))];
  const an = ds.list.length - hien.length - (het ? 0 : ok);
  const Dong = ({ x }: { x: (typeof ds.list)[number] }) => {
    const col = x.s === '✓' ? C.accent : x.s === '✱' ? AM : C.dim;
    return (
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <View style={{ width: 16, height: 16, marginTop: 2, borderRadius: 8, borderWidth: 2, borderColor: col, backgroundColor: x.s === '✓' ? col : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {x.s === '✓' ? <Text style={{ fontSize: 9, fontWeight: '900', color: '#000' }}>✓</Text> : x.s === '✱' ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} /> : null}
        </View>
        <Text numberOfLines={het ? undefined : 1} style={{ flex: 1, fontSize: 13.5, lineHeight: 20, color: x.s === '○' ? C.grey : C.text, fontWeight: x.s === '✱' ? '700' : '400' }}>{x.t}</Text>
      </View>
    );
  };
  return (
    <Press label={het ? 'Thu gọn các việc' : 'Xem hết các việc'} onPress={() => (tap(), setHet(!het))} style={[s.card, G.card, { gap: 7, paddingVertical: 11 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: '800' }} numberOfLines={het ? 3 : 1}>{ds.title || 'Các bước'}</Text>
        <Text style={{ color: C.grey, fontSize: 12.5, fontVariant: ['tabular-nums'] }}>{`${ok}/${ds.list.length}`}</Text>
      </View>
      {!het && ok > 0 && <Text style={{ fontSize: 13, color: C.accent }}>{`✓ Đã xong ${ok} việc`}</Text>}
      {hien.map((x, i) => <Dong key={i} x={x} />)}
      <Text style={{ fontSize: 12, color: C.grey }}>{het ? `Thu gọn · ghi lúc ${clock(ds.at)}` : an > 0 ? `+${an} việc sau · bấm để xem hết` : 'Bấm để xem hết'}</Text>
    </Press>
  );
}

// 4.7.2 anh dặn: phim đã xong mà mở ra sửa thì hiện "Đang sửa lại", sửa cảnh nào, việc gì; bản xong trước vẫn xem được, có bản mới thì tự về "Đã xong phim".
function SuaLai({ f, play }: { f: Film; play: (v: Video) => void }) {
  const x = f.sua!;
  const ban = (f.videos ?? []).find((v) => v.name === x.ban);
  return (
    <View style={[s.card, G.card, { gap: 8, borderColor: AM, borderWidth: 1 }]}>
      <Text style={{ color: AM, fontSize: 15, fontWeight: '800' }}>{`✎ Đang sửa lại từ ${clock(x.since)}`}</Text>
      <Text style={{ color: C.text, fontSize: 15 }}>{`${x.chay ? 'PC đang: ' : 'Đã sửa, chưa xuất bản mới: '}${x.viec}${x.canh.length ? ` · cảnh ${x.canh.join(', ')}` : ''}`}</Text>
      {!!x.n && <Text style={s.meta}>{`${x.n} ảnh, nháp mới sau bản xong`}</Text>}
      {ban && (
        <Press label={`Xem bản xong trước ${ban.name}`} onPress={() => (tap(), play(ban))} style={[s.vrow, G.pill]}>
          <View style={[s.play, { backgroundColor: C.accent }]}><Ico k="chay" col="#000" s={15} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>Bản xong trước</Text>
            <Text style={s.meta} numberOfLines={1}>{`${ban.name} · ${clock(x.banAt)}`}</Text>
          </View>
        </Press>
      )}
    </View>
  );
}

// 4.7.6 anh dặn: thẻ Bước gọn lại kiểu vòng tròn: vòng % ở trái (x/10), bước đang làm ở phải,
// dưới là 10 chấm tròn (✓ xong, số vàng đang làm, xám chưa làm; chữ cổng A-D dưới chấm). Bấm chấm là đọc tên + ghi chú bước đó.
function Steps({ f }: { f: Film }) {
  const [openN, setOpenN] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const done = f.steps.filter((x) => x.state === 'done').length;
  const cur = f.steps.find((x) => x.state === 'doing') ?? f.steps.find((x) => x.state === 'todo');
  const R = 30, L = 2 * Math.PI * R;
  const dot = Math.min(32, Math.floor((width - 32 - 28 - 9 * 6) / 10));
  const o = f.steps.find((x) => x.n === openN);
  const gOf = (n: number) => f.gates.find((y) => y.after === n);
  const gCol = (st: string) => (st === 'cho' ? AM : st === 'duyet' ? C.accent : st === 'sua' ? C.red : C.dim);
  return (
    <View style={[s.card, G.card, { gap: 14 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 72, height: 72, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={72} height={72} style={{ position: 'absolute' }}>
            <Circle cx={36} cy={36} r={R} stroke={C.line} strokeWidth={7} fill="none" />
            <Circle cx={36} cy={36} r={R} stroke={done >= 10 ? C.accent : AM} strokeWidth={7} fill="none" strokeLinecap="round" strokeDasharray={`${(L * done) / 10} ${L}`} transform="rotate(-90 36 36)" />
          </Svg>
          <Text style={{ fontSize: 18, fontWeight: '800', color: C.text }}>{done}<Text style={{ fontSize: 12, color: C.grey }}>/10</Text></Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 13, color: C.grey }}>{done >= 10 ? 'Đã xong cả 10 bước' : cur?.state === 'doing' ? `Đang làm bước ${cur.n}` : cur ? `Tiếp theo: bước ${cur.n}` : ''}</Text>
          {cur && done < 10 && <Text style={{ fontSize: 16, fontWeight: '700', color: cur.state === 'doing' ? AM : C.text }} numberOfLines={2}>{cur.name}</Text>}
          {(() => { const g = f.gates.find((y) => y.state === 'cho' || y.state === 'sua'); return g ? <Text style={{ fontSize: 13, color: gCol(g.state) }}>{`Cổng ${g.id} ${g.state === 'cho' ? 'chờ duyệt' : 'đang sửa'}`}</Text> : null; })()}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {f.steps.map((x) => {
          const doing = x.state === 'doing';
          const col = x.state === 'done' ? C.accent : doing ? AM : C.dim;
          const g = gOf(x.n);
          return (
            <Press key={x.n} label={`Bước ${x.n}. ${x.name}`} onPress={() => (tap(), setOpenN(openN === x.n ? null : x.n))} style={{ alignItems: 'center', gap: 3 }}>
              <View style={{ width: dot, height: dot, borderRadius: dot / 2, borderWidth: 2, borderColor: openN === x.n ? C.text : col, backgroundColor: x.state === 'done' ? col : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: x.state === 'done' ? '#000' : col }}>{x.state === 'done' ? '✓' : x.n}</Text>
              </View>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: g && g.state !== 'chua' ? gCol(g.state) : 'transparent' }}>{g ? g.id : '·'}</Text>
            </Press>
          );
        })}
      </View>
      {o ? (
        <View style={{ gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{`${o.n}. ${o.name}`}<Text style={{ fontSize: 13, fontWeight: '400', color: C.grey }}>{o.state === 'done' && o.min && !Number.isNaN(+o.min) ? ` · ${o.min} phút` : o.state === 'doing' ? (f.run?.idle ? ' · đang nghỉ' : ' · đang chạy') : ''}</Text></Text>
          <Text style={s.note}>{o.note ? `${o.start ? `${o.start}${o.end ? `–${o.end}` : ''} · ` : ''}${o.note}` : 'Bước này chưa có ghi chú.'}</Text>
        </View>
      ) : (
        <Text style={[s.meta, { fontSize: 12, textAlign: 'center' }]}>Bấm một chấm để xem tên và ghi chú của bước đó</Text>
      )}
    </View>
  );
}

// 4.8.1 anh: chỗ trống dưới ô Bước: hiện hình mới nhất của phim (khung đang render, không thì 3 ảnh mới nhất), bấm để xem lớn.
function HinhMoi({ f, w, conn, open }: { f: Film; w: number; conn: Conn; open: Open }) {
  const moi = [...f.images].sort((a, b) => b.at - a.at).slice(0, 3);
  const tile = Math.floor((w - 24 - 12) / 3);
  if (f.hinh?.length && conn.pc)
    return (
      <View style={[s.card, G.card, { paddingVertical: 9 }]}>
        <KhungHinh film={f.id} hinh={f.hinh} conn={conn} nho />
      </View>
    );
  if (!moi.length) return null;
  return (
    <View style={[s.card, G.card, { gap: 8, paddingVertical: 11 }]}>
      <Text style={{ color: C.grey, fontSize: 12.5, fontWeight: '700' }}>{`Ảnh mới nhất · ${ago(moi[0].at)}`}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {moi.map((p) => (
          <Pressable key={p.f} accessibilityLabel={p.name} onPress={() => (tap(), open(f.images, f.images.indexOf(p)))}>
            <Image source={picSource(conn, p, true)} style={{ width: tile, height: tile, borderRadius: 8, backgroundColor: C.line }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Pics({ f, w, conn, open }: { f: Film; w: number; conn: Conn; open: Open }) {
  const tile = Math.floor((w - 12) / 3);
  if (!f.images.length) return null; // 4.7.1: chung thẻ với video, thẻ trống báo chung bên dưới
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {f.images.map((p, i) => (
          <Pressable key={p.f} accessibilityLabel={p.name} onPress={() => (tap(), open(f.images, i))}>
            <Image source={picSource(conn, p, true)} style={{ width: tile, height: tile, borderRadius: 8, backgroundColor: C.line }} />
            <Text style={[s.meta, { width: tile, fontSize: 11 }]} numberOfLines={1}>{`${p.name.replace(/\.jpg$/, '')} · ${ago(p.at).replace(' trước', '')}`}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[s.meta, { fontSize: 12 }]}>Bấm để xem lớn.</Text>
    </View>
  );
}


// 4.5.2: luồng chat của phiên Claude đang dựng đúng phim này trên PC (chỉ đọc), cập nhật 2 giây một lần
type LMedia = { id: string; kind: 'img' | 'vid' | 'file'; name: string; size: number };
type LMsg = { who: 'anh' | 'claude'; text: string; at: string; media?: LMedia[] };
type LData = { session: string | null; msgs: LMsg[] };
function Luong({ f, conn, font, close, open, play }: { f: Film; conn: Conn; font: number; close: () => void; open: Open; play: (v: Video) => void }) {
  const insets = useSafeAreaInsets();
  const [d, setD] = useState<LData | null>(null);
  const [err, setErr] = useState('');
  const [newN, setNewN] = useState(0);
  const pend = useRef<LData | null>(null);
  const dref = useRef<LData | null>(null);
  dref.current = d;
  const y = useRef(0);
  const ref = useRef<ScrollViewInstance>(null);
  // conn là object mới mỗi lần tải trạng thái (2 giây): giữ trong ref, chỉ nạp lại khi đổi đường nối
  const cref = useRef(conn);
  cref.current = conn;
  const pcKey = conn.pc ? `${conn.pc.url}|${conn.pc.key}` : '';
  const same = (a: LData, b: LData) => a.session === b.session && a.msgs.length === b.msgs.length && a.msgs[a.msgs.length - 1]?.text === b.msgs[b.msgs.length - 1]?.text;
  useEffect(() => {
    let live = true;
    const load = () =>
      getPc<LData>(cref.current, `/luong?film=${encodeURIComponent(f.id)}`)
        .then((x) => {
          if (!live) return;
          setErr('');
          const o = dref.current;
          if (o && same(o, x)) return;
          if (!o || o.session !== x.session || y.current < 40) {
            pend.current = null;
            setNewN(0);
            setD(x);
            return;
          }
          // anh đang đọc tin cũ phía dưới: không chèn tin mới lên trên làm trôi trang, chỉ báo số tin mới
          pend.current = x;
          setNewN(Math.max(1, x.msgs.length - o.msgs.length));
        })
        .catch((e) => live && setErr(String((e as Error).message || e)));
    load();
    const t = setInterval(() => AppState.currentState === 'active' && onNow() && load(), 2000);
    return () => ((live = false), clearInterval(t));
  }, [f.id, pcKey]);
  const top = () => {
    tap();
    if (pend.current) setD(pend.current);
    pend.current = null;
    setNewN(0);
    ref.current?.scrollTo({ y: 0, animated: true });
  };
  const hh = (iso: string) => {
    const x = new Date(iso);
    return isNaN(+x) ? '' : `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
  };
  const list = d ? [...d.msgs].reverse() : [];
  // ảnh, video, tệp gửi trong luồng: tải thẳng từ PC (chỉ file đã gửi trong luồng)
  const url = (x: LMedia) => (conn.pc ? `${conn.pc.url}/lm?id=${x.id}&k=${encodeURIComponent(conn.pc.key)}` : '');
  const media = (ms: LMedia[] | undefined) => {
    if (!ms?.length || !conn.pc) return null;
    const imgs = ms.filter((x) => x.kind === 'img');
    const pics: Pic[] = imgs.map((x) => ({ f: url(x), name: x.name, at: 0 }));
    return (
      <View style={{ gap: 8, marginTop: 4 }}>
        {!!imgs.length && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {imgs.map((x, j) => (
              <Press key={x.id} label={`Xem ảnh ${x.name}`} onPress={() => (tap(), open(pics, j))} style={{ borderRadius: 10, overflow: 'hidden' }}>
                <Image source={{ uri: url(x) }} style={{ width: imgs.length === 1 ? 240 : 150, height: imgs.length === 1 ? 240 : 150, backgroundColor: '#111' }} resizeMode="cover" />
              </Press>
            ))}
          </View>
        )}
        {ms.filter((x) => x.kind !== 'img').map((x) => (
          <Press
            key={x.id}
            label={`Mở ${x.name}`}
            onPress={() => (tap(), x.kind === 'vid' ? play({ name: x.name, p: url(x), at: 0, size: x.size, f: null }) : Linking.openURL(url(x)))}
            style={s.lFile}
          >
            <Text style={{ fontSize: 20 }}>{x.kind === 'vid' ? '▶︎' : '📄'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontWeight: '700' }} numberOfLines={1}>{x.name}</Text>
              <Text style={[s.meta, { fontSize: 12 }]}>{`${x.kind === 'vid' ? 'Video' : 'Tệp'} · ${mb(x.size)}`}</Text>
            </View>
          </Press>
        ))}
      </View>
    );
  };
  // 4.5.4: vuốt từ mép trái sang phải là trở về (trang trượt theo tay như iOS)
  const { width: W } = useWindowDimensions();
  const dx = useRef(new Animated.Value(0)).current;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 6,
      onPanResponderMove: (_e, g) => dx.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > 90 || g.vx > 0.6) {
          tap();
          Animated.timing(dx, { toValue: W, duration: 180, useNativeDriver: true }).start(() => close());
        } else Animated.spring(dx, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(dx, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(),
    }),
  ).current;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 50, transform: [{ translateX: dx }] }]}>
      <View style={s.top}>
        <Press label="Trở về" onPress={() => (tap(), close())} style={s.back2}>
          <Text style={{ color: C.text, fontSize: 18, fontWeight: '600' }}>‹ Trở về</Text>
        </Press>
        <View style={{ flex: 1, alignItems: 'center', minWidth: 0 }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>Luồng chat</Text>
          <Text style={[s.meta, { fontSize: 12 }]} numberOfLines={1}>{f.title || TITLES[f.id] || f.id}</Text>
        </View>
        <View style={{ width: 96 }} />
      </View>
      {err && !d ? (
        <Empty icon="💬" title="Chưa đọc được luồng chat" text={err} />
      ) : !d ? (
        <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} />
      ) : !d.session ? (
        <Empty icon="💬" title="Chưa thấy phiên Claude của phim này" text="PC tìm phiên Claude Code nào đang ghi file giờ của phim này. Phiên mới mở có thể cần vài phút." />
      ) : (
        <ScrollView
          ref={ref}
          showsVerticalScrollIndicator={false}
          onScroll={(e) => (y.current = e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={64}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 90, gap: 16 }}
        >
          <Text style={s.meta}>{`Mới nhất ở trên · ${d.msgs.length} tin · tự cập nhật`}</Text>
          {list.map((m, i) => {
            const k = `${d.msgs.length - i}`;
            return m.who === 'anh' ? (
              <View key={k} style={s.lAnh}>
                <Text style={{ fontSize: 12, color: '#7fe0b4', fontWeight: '800' }}>{`Anh nhắn · ${hh(m.at)}`}</Text>
                <Text selectable style={{ color: C.text, fontSize: 16, lineHeight: 22.4 }}>{m.text}</Text>
                {media(m.media)}
              </View>
            ) : (
              <View key={k} style={s.lClaude}>
                <Text style={{ fontSize: 12, color: '#9db8ff', fontWeight: '800' }}>{`Claude trả lời · ${hh(m.at)}`}</Text>
                <Md text={m.text} font={font} />
                {media(m.media)}
              </View>
            );
          })}
          {!d.msgs.length && <Text style={s.meta}>Phiên này chưa có tin nhắn.</Text>}
        </ScrollView>
      )}
      {newN > 0 && (
        <Press label="Xem tin mới" onPress={top} style={[s.newPill, { bottom: insets.bottom + 18 }]}>
          <Text style={{ color: '#0b0d10', fontSize: 14, fontWeight: '800' }}>{`↑ ${newN} tin mới`}</Text>
        </Press>
      )}
      <View {...pan.panHandlers} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 28 }} />
    </Animated.View>
  );
}

function Machine({ f, st, conn, w, open }: { f: Film; st: Status; conn: Conn; w: number; open: Open }) {
  const [doc, setDoc] = useState('');
  return (
    <View style={{ gap: 16 }}>
      {f.logs.slice(0, 1).map((l) => (
        <View key={l.name} style={{ gap: 6 }}>
          <Text style={s.label}>{`LOG ${l.name} · ${ago(l.at).toUpperCase()}`}</Text>
          <View style={s.log}>{l.lines.slice(-10).map((t, i) => <Text key={i} style={s.mono} numberOfLines={2}>{t}</Text>)}</View>
        </View>
      ))}
      {!!f.docs.length && (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>GHI CHÚ PHIM</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {f.docs.map((d) => (
              <Press key={d.name} label={d.name} onPress={() => setDoc(doc === d.name ? '' : d.name)} style={[s.pill, G.pill, doc === d.name && G.sel]}>
                <Text style={{ color: C.text, fontSize: 13 }}>{d.name.replace(`${f.id}_`, '').replace('.md', '')}</Text>
              </Press>
            ))}
          </View>
          {!!doc && <View style={s.log}><Text style={s.mono}>{f.docs.find((d) => d.name === doc)?.text}</Text></View>}
        </View>
      )}
      {!!st.events.length && (
        <View style={{ gap: 4 }}>
          <Text style={s.label}>ĐÃ GỬI TỪ ĐIỆN THOẠI</Text>
          {st.events.slice(-6).reverse().map((e, i) => <Text key={i} style={[s.meta, { fontSize: 12 }]}>{`${ago(e.at)}: ${e.text}`}</Text>)}
        </View>
      )}
    </View>
  );
}

// 4.5.1: các lần anh đã duyệt / yêu cầu sửa, mới nhất trên cùng, để mở lại đọc
function History({ f }: { f: Film }) {
  const h = f.history ?? [];
  const [openI, setOpenI] = useState(-1);
  if (!h.length) return <Empty icon="🗂️" title="Chưa có lần duyệt nào" text="Mỗi lần anh bấm Duyệt hay Gửi sửa sẽ được lưu ở đây, kèm ghi chú sửa." />;
  return (
    <View style={{ gap: 8 }}>
      {h.map((x, i) => (
        <Press key={`${x.at}-${i}`} label={`Cổng ${x.gate}`} onPress={() => (tap(), setOpenI(openI === i ? -1 : i))} style={[s.card, G.card, { gap: 8 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: x.ok ? C.accent : AM, fontWeight: '800', fontSize: 15 }}>{x.from === 'tu_dong' ? '⏱ Tự duyệt' : x.ok ? '✓ Duyệt' : '✎ Sửa'}</Text>
            <Text style={{ color: C.text, fontSize: 14, fontWeight: '700', flex: 1 }} numberOfLines={1}>{`Cổng ${x.gate}: ${GATE_NAME[x.gate] ?? ''}`}</Text>
            <Text style={s.meta}>{when(x.at)}</Text>
          </View>
          {!!x.note && (
            <View style={{ borderLeftWidth: 3, borderLeftColor: x.ok ? C.accent : AM, paddingLeft: 10, gap: 2 }}>
              <Text style={[s.meta, { fontWeight: '700' }]}>{x.from === 'tu_dong' ? 'PC ghi:' : x.from === 'chat' ? 'Anh nhắn trong chat:' : 'Anh nhắn kèm:'}</Text>
              <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{x.note}</Text>
            </View>
          )}
          {!x.note && <Text style={s.meta}>{x.from === 'chat' ? 'Duyệt trong chat, không ghi chú' : 'Không ghi chú, chỉ bấm nút'}</Text>}
          {openI === i && !!x.text && <Text selectable style={[s.meta, { lineHeight: 19 }]}>{`Lúc đó PC gửi: ${x.text}`}</Text>}
        </Press>
      ))}
    </View>
  );
}

function when(t: number) {
  const d = new Date(t * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}

function GateBox({ f, g, w, conn, open, cmd, play }: { f: Film; g: Gate; w: number; conn: Conn; open: Open; cmd: CardProps['cmd']; play: (v: Video) => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // 4.5.1: sau khi gửi, khung giữ trạng thái "đã gửi, chờ PC" cho tới khi PC nhận (cổng hết chờ) để biết là đã đi
  const [sent, setSent] = useState<{ ok: boolean; at: number } | null>(null);
  const [read, setRead] = useState(false);
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(null), 90000);
    return () => clearTimeout(t);
  }, [sent]);
  const go = async (ok: boolean) => {
    if (busy || sent) return;
    thud();
    setBusy(true);
    setErr('');
    try {
      await cmd({ type: 'gate', film: f.id, gate: g.id, ok, note }, ok ? `Đã gửi Duyệt cổng ${g.id}.` : `Đã gửi yêu cầu Sửa cổng ${g.id}.`);
      setNote('');
      setSent({ ok, at: Date.now() });
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
  // Ảnh để duyệt: ảnh do quy trình gửi kèm, không có thì 4 ảnh thử mới nhất. Cổng C (ảnh từng cảnh) xếp 3 cột có số.
  const vids = g.videos ?? [];
  const pics: (Pic | string)[] = g.images.length ? g.images : vids.length ? [] : f.images.slice(0, 4);
  const cols = g.id === 'C' && pics.length > 4 ? 3 : 2;
  const tile = Math.floor((w - 30 - 6 * (cols - 1)) / cols);
  return (
    <View style={s.gate}>
      <Text style={[s.b, { color: AM }]}>{`Chờ anh duyệt cổng ${g.id}: ${GATE_NAME[g.id]}${g.since ? ` · từ ${g.since}` : ''}`}</Text>
      {!sent && <DemNguoc film={f.id} g={g} cmd={cmd} />}
      {!!g.text && <Text style={{ color: C.text, fontSize: 14, lineHeight: 20 }}>{g.text}</Text>}
      {g.id === 'A' && !!f.script?.text && (
        <View style={{ gap: 6 }}>
          <Press label="Đọc kịch bản đầy đủ" onPress={() => (tap(), setRead((r) => !r))} style={[s.vrow, G.pill, { paddingVertical: 9 }]}>
            <Text style={{ fontSize: 16 }}>📄</Text>
            <Text style={{ color: C.text, fontWeight: '700', flex: 1 }}>{read ? 'Thu gọn kịch bản' : 'Đọc kịch bản đầy đủ'}</Text>
            <Text style={{ color: C.grey }}>{read ? '▴' : '▾'}</Text>
          </Press>
          {read && (
            <View style={{ borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', padding: 10 }}>
              <Md text={f.script.text} font={15} />
            </View>
          )}
        </View>
      )}
      {vids.map((v) => {
        const ok = !!videoSource(conn, v);
        return (
          <Press key={v.p} label={`Xem ${v.name}`} onPress={() => ok && play(v)} style={[s.vrow, G.pill]}>
            <View style={[s.play, { backgroundColor: ok ? C.accent : C.line }]}><Ico k="chay" col="#000" s={15} /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{v.name}</Text>
              <Text style={s.meta}>{ok ? `Bấm xem bản nháp · ${conn.pc ? mb(v.size) : 'bản 720p'}` : 'Đang nén bản 720p, chờ chút'}</Text>
            </View>
          </Press>
        );
      })}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {pics.map((p, i) => (
          <Pressable key={typeof p === 'string' ? p : p.f} accessibilityLabel="Ảnh duyệt" onPress={() => (tap(), open(pics, i))} onLongPress={() => (thud(), setNote((n) => `${n}${n ? '\n' : ''}Ảnh ${i + 1} (${nameOf(p)}): `))} style={{ width: tile }}>
            <Image source={picSource(conn, p, true)} resizeMode="contain" style={{ width: tile, height: tile, borderRadius: 8, backgroundColor: '#050506' }} />
            <View style={s.num}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{i + 1}</Text></View>
          </Pressable>
        ))}
      </View>
      {!!pics.length && <Text style={s.meta}>Bấm ảnh để xem lớn, giữ lâu để ghi sửa cho đúng ảnh đó.</Text>}
      {/* 4.4.9: ô ghi sửa luôn có sẵn ngay trong khung duyệt */}
      <TextInput value={note} onChangeText={setNote} placeholder="Cần sửa gì thì ghi vào đây rồi bấm Gửi sửa" placeholderTextColor={C.dim} multiline style={[s.input, { minHeight: 44, fontSize: 15 }]} />
      {!!err && <Text style={[s.meta, { color: C.red }]}>{err}</Text>}
      {sent ? (
        <View style={[s.btn, G.pill, { minHeight: 44, borderRadius: 13, flexDirection: 'row', gap: 8 }]}>
          <ActivityIndicator color={C.accent} />
          <Text style={{ color: C.accent, fontWeight: '700', fontSize: 15 }}>{`${sent.ok ? 'Đã gửi Duyệt' : 'Đã gửi yêu cầu sửa'} · chờ PC nhận`}</Text>
        </View>
      ) : (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Press label="Duyệt" onPress={() => !busy && go(true)} style={[s.btn, { backgroundColor: C.accent, flex: 1, minHeight: 44, borderRadius: 13 }]}>
          {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontWeight: '800', fontSize: 15 }}>Duyệt</Text>}
        </Press>
        <Press label="Gửi sửa" onPress={() => (note.trim() ? !busy && go(false) : setErr('Ghi điều cần sửa vào ô trên trước.'))} style={[s.btn, G.pill, { flex: 1, minHeight: 44, borderRadius: 13, opacity: note.trim() ? 1 : 0.5 }]}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }}>Gửi sửa</Text>
        </Press>
      </View>
      )}
    </View>
  );
}

// Tin nhắn với phiên dựng phim. Phiên dựng phim đọc sau mỗi bước, hoặc ngay nếu đang chờ cổng.
function ChatList({ f, conn, open, font }: { f: Film; conn: Conn; open: Open; font: number }) {
  const msgs = f.chat ?? [];
  return (
    <View style={{ gap: 12 }}>
      {msgs.slice(-30).map((m: Msg) =>
        m.from === 'anh' ? (
          <View key={m.id} style={[s.bub, s.mine]}>
            {!!m.text && <Text selectable style={{ color: C.text, lineHeight: font * 1.4, fontSize: font }}>{m.text}</Text>}
            <Thumbs m={m} conn={conn} open={open} />
          </View>
        ) : (
          <View key={m.id} style={{ gap: 6 }}>
            {!!m.text && <Md text={m.text} font={font} />}
            <Thumbs m={m} conn={conn} open={open} />
            <Text style={{ fontSize: 11, color: C.dim }}>{`Phiên dựng phim · ${clock(m.at)}`}</Text>
          </View>
        ),
      )}
      {!msgs.length && <Empty icon="💬" title="Chưa có tin nhắn" text={'Đây là chỗ nhắn riêng cho Claude đang dựng phim này trên PC. Ví dụ: "cá sấu to hơn", "cảnh 3 tối quá", có thể kèm ảnh bằng nút +. Claude đọc tin sau mỗi bước làm xong (hoặc ngay khi đang chờ anh duyệt) rồi sửa theo và trả lời ở đây.\n\nMuốn chat việc khác (không phải phim này) thì kéo từ trái ra chọn Chung.'} />}
    </View>
  );
}

function Thumbs({ m, conn, open }: { m: Msg; conn: Conn; open: Open }) {
  if (!m.imgs.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {m.imgs.map((p, i) => (
        <Press key={p.f} label="Ảnh trong tin" onPress={() => open(m.imgs, i)}>
          <Image source={picSource(conn, p, true)} style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: C.line }} />
        </Press>
      ))}
    </View>
  );
}

// Khung nhắn cố định ở đáy ngăn Phim (như app chat). Ảnh gửi đi giữ chất lượng gốc khi nối thẳng PC.
function FilmComposer({ f, conn, cmd, draft, setDraft, bottom }: { f: Film; conn: Conn; cmd: CardProps['cmd']; draft: string; setDraft: (t: string) => void; bottom: number }) {
  const [imgs, setImgs] = useState<{ uri: string; b64: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 6, quality: conn.pc ? 1 : 0.7, base64: true, exif: false });
      if (r.canceled) return;
      setImgs((x) => [...x, ...r.assets.filter((a) => a.base64).map((a) => ({ uri: a.uri, b64: a.base64! }))].slice(0, 6));
    } catch (e) {
      setErr(String((e as Error).message || e));
    }
  };
  const go = async () => {
    if ((!draft.trim() && !imgs.length) || busy) return;
    setBusy(true);
    setErr('');
    try {
      await cmd({ type: 'chat', film: f.id, text: draft.trim(), imgs: imgs.map((x) => x.b64) }, 'Đã gửi tin nhắn.');
      setDraft('');
      setImgs([]);
    } catch (e) {
      setErr(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
  const can = !!draft.trim() || !!imgs.length;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: bottom + 6 }}>
      {!!err && <Text style={[s.meta, { color: C.red, paddingHorizontal: 6 }]}>{err}</Text>}
      <View style={s.composer}>
        {!!imgs.length && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
            {imgs.map((x, i) => (
              <Press key={x.uri} label="Bỏ ảnh" onPress={() => setImgs((a) => a.filter((_, j) => j !== i))}>
                <Image source={{ uri: x.uri }} style={{ width: 56, height: 56, borderRadius: 10 }} />
                <View style={s.x}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>×</Text></View>
              </Press>
            ))}
          </ScrollView>
        )}
        <TextInput value={draft} onChangeText={setDraft} placeholder={`Nhắn phiên dựng phim ${TITLES[f.id] ?? f.id}…`} placeholderTextColor={C.dim} multiline style={s.cin} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Press label="Thêm ảnh" onPress={pick} style={s.cbtn}>
            <Text style={{ color: C.text, fontSize: 22, marginTop: -2 }}>+</Text>
          </Press>
          <View style={{ flex: 1 }} />
          <Press label="Gửi" onPress={go} style={[s.send, { backgroundColor: can ? C.accent : 'rgba(255,255,255,0.12)' }]}>
            {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: can ? '#000' : C.dim, fontSize: 17, fontWeight: '800' }}>↑</Text>}
          </Press>
        </View>
      </View>
    </View>
  );
}

export function Gallery({ g, conn, screen, close }: { g: { list: (Pic | string)[]; i: number } | null; conn: Conn; screen?: string; close: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [save, setSave] = useState('');
  useEffect(() => void (g && (setI(g.i), setSave(''))), [g]);
  useEffect(() => setSave(''), [i]);
  const src = (x: Pic | string) => (typeof x === 'string' && x === screen ? screenSource(conn, x) : picSource(conn, x));
  // 4.5.4: lưu ảnh đang xem vào Ảnh, như nút của video (bản gốc từ PC khi nối thẳng được)
  const keep = async () => {
    const it = g?.list[i];
    if (!it) return;
    try {
      thud();
      setSave('Đang lưu…');
      if (!(await Photos.requestPermissionsAsync(true)).granted) return setSave('Chưa cho phép lưu vào Ảnh.');
      const sc = src(it) as { uri: string; headers?: Record<string, string> };
      let name = nameOf(it).replace(/[^\w.-]+/g, '_');
      if (!/\.(jpe?g|png|webp|heic)$/i.test(name)) name += '.jpg';
      const r = await FS.downloadAsync(sc.uri, `${FS.cacheDirectory}${Date.now().toString(36)}-${name}`, { headers: sc.headers });
      if (r.status >= 400) throw new Error(`lỗi ${r.status}`);
      await Photos.saveToLibraryAsync(r.uri);
      await FS.deleteAsync(r.uri, { idempotent: true }).catch(() => {});
      setSave('Đã lưu vào Ảnh.');
    } catch (e) {
      setSave(`Lưu không được: ${String((e as Error).message || e)}`);
    }
  };
  return (
    <Modal visible={!!g} animationType="fade" transparent onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {g && (
          <FlatList
            data={g.list}
            horizontal
            pagingEnabled
            initialScrollIndex={g.i}
            getItemLayout={(_, k) => ({ length: width, offset: width * k, index: k })}
            keyExtractor={(x, k) => `${k}-${typeof x === 'string' ? x : x.f}`}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => (
              <ScrollView style={{ width, height }} maximumZoomScale={6} minimumZoomScale={1} centerContent contentContainerStyle={{ width, height, justifyContent: 'center' }} showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
                <Image source={src(item) as never} style={{ width, height }} resizeMode="contain" />
              </ScrollView>
            )}
          />
        )}
        {g && (
          <View style={[s.galTop, { top: insets.top + 8 }]} pointerEvents="box-none">
            <View style={[s.galInfo, G.btn]}>
              <Text style={{ color: '#fff', fontWeight: '700' }} numberOfLines={1}>{`${i + 1}/${g.list.length} · ${nameOf(g.list[i] ?? '')}`}</Text>
            </View>
            <Press label="Đóng" onPress={close} style={[s.close, G.btn]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Đóng</Text>
            </Press>
          </View>
        )}
        {g && (
          <View style={{ position: 'absolute', left: 14, right: 14, bottom: insets.bottom + 14, gap: 8 }} pointerEvents="box-none">
            <Press label="Lưu vào Ảnh" onPress={keep} style={[s.btn, { backgroundColor: '#1c1c1e', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' }]}>
              <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>Lưu vào Ảnh</Text>
            </Press>
            {!!save && <Text style={[s.meta, { textAlign: 'center', color: '#ddd' }]}>{save}</Text>}
          </View>
        )}
      </View>
    </Modal>
  );
}

function VideoBox({ v, conn, close }: { v: Video | null; conn: Conn; close: () => void }) {
  return (
    <Modal visible={!!v} animationType="slide" onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      {v && <VideoInner v={v} conn={conn} close={close} />}
    </Modal>
  );
}

function VideoInner({ v, conn, close }: { v: Video; conn: Conn; close: () => void }) {
  const insets = useSafeAreaInsets();
  const src = videoSource(conn, v);
  const player = useVideoPlayer(src ? { uri: src.uri, headers: src.headers } : null, (p) => {
    p.loop = true;
    p.play();
  });
  const [save, setSave] = useState('');
  const keep = async () => {
    if (!src) return;
    try {
      setSave('Đang tải về…');
      const ok = (await Photos.requestPermissionsAsync(true)).granted;
      if (!ok) return setSave('Chưa cho phép lưu vào Ảnh.');
      // 4.8.4: lưu đúng tên gốc, đã có trong Ảnh thì không lưu thêm bản nữa
      const r = await taiLuu(src.uri, v.name, src.headers, (pt) => setSave(`Đang tải về ${pt}%`));
      if (typeof r === 'number') throw new Error(`mã ${r}`);
      if (!coTrong(getPrefs().savedVids, v)) setPrefs({ savedVids: [...getPrefs().savedVids, v.name].slice(-200) });
      setSave(r === 'co' ? 'Video này đã có trong Ảnh rồi.' : `Đã lưu vào Ảnh (${src.orig ? 'bản gốc' : 'bản 720p'}).`);
    } catch (e) {
      setSave(`Lưu không được: ${String((e as Error).message || e)}`);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 }}>
        <Text style={{ flex: 1, color: '#fff', fontWeight: '700' }} numberOfLines={1}>{`${v.name} · ${src?.orig ? `bản gốc ${mb(v.size)}` : 'bản 720p'}`}</Text>
        <Press label="Đóng" onPress={close} style={[s.close, G.btn, { position: 'relative', right: 0 }]}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Đóng</Text>
        </Press>
      </View>
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls allowsPictureInPicture={false} />
      <View style={{ padding: 14, gap: 8 }}>
        <Press label="Lưu vào Ảnh" onPress={keep} style={[s.btn, { backgroundColor: '#1c1c1e', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' }]}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>Lưu vào Ảnh</Text>
        </Press>
        {!!save && <Text style={[s.meta, { textAlign: 'center' }]}>{save}</Text>}
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  top: { minHeight: 60, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  gear: { minHeight: 44, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 6 },
  seg: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  h1: { fontSize: 32, fontWeight: '800' },
  h2: { fontSize: 17, fontWeight: '800' },
  b: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 13, color: C.grey, lineHeight: 18 },
  note: { fontSize: 13, color: C.grey, lineHeight: 18, marginTop: 2 },
  card: { borderRadius: 16, padding: 14 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  tag: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  ico: { width: 18, fontSize: 15, fontWeight: '800', textAlign: 'center', marginTop: 1 },
  stepT: { fontSize: 15, fontWeight: '600' },
  gate: { borderRadius: 16, borderWidth: 1, borderColor: 'rgba(245,196,81,0.55)', backgroundColor: 'rgba(245,196,81,0.06)', padding: 14, gap: 10 },
  num: { position: 'absolute', left: 4, top: 4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  btn: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.05)', color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  lFile: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  lAnh: { alignSelf: 'flex-end', maxWidth: '88%', gap: 4, backgroundColor: 'rgba(76,201,145,0.20)', borderColor: 'rgba(76,201,145,0.55)', borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  lClaude: { gap: 4, backgroundColor: 'rgba(120,150,255,0.10)', borderLeftWidth: 3, borderLeftColor: '#7d9bff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  newPill: { position: 'absolute', alignSelf: 'center', backgroundColor: '#6fd3a5', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 },
  back2: { minHeight: 44, minWidth: 96, justifyContent: 'center' },
  jump: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  vrow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11 },
  bub: { maxWidth: '86%', borderRadius: 14, padding: 10, gap: 6 },
  mine: { alignSelf: 'flex-end', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  theirs: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.08)' },
  x: { position: 'absolute', right: 2, top: 2, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  log: { borderRadius: 10, backgroundColor: '#0a0b0c', padding: 8, gap: 1 },
  mono: { fontFamily: 'Menlo', fontSize: 10.5, color: '#b9c0c6', lineHeight: 14 },
  composer: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: '#1c1d1f', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8, gap: 4 },
  cin: { color: C.text, fontSize: 16, minHeight: 26, maxHeight: 140, paddingVertical: 2, paddingHorizontal: 2 },
  cbtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)' },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  vga: { paddingHorizontal: 5, height: 17, borderRadius: 5, justifyContent: 'center', backgroundColor: C.accent },
  catNho: { marginLeft: 8, height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  cat: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  catT: { color: C.text, fontSize: 15, fontWeight: '800' },
  xrow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingVertical: 8 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9 },
  big: { minWidth: 54, alignItems: 'center', borderRadius: 12, paddingVertical: 4, paddingHorizontal: 8, backgroundColor: 'rgba(255,255,255,0.06)' },
  tabs: { flexDirection: 'row', borderRadius: 16, padding: 3 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 13, minHeight: 38 },
  badge: { position: 'absolute', top: 5, right: 4, width: 7, height: 7, borderRadius: 4, backgroundColor: AM },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.1)' },
  circle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  play: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11.5, fontWeight: '700', color: C.grey, letterSpacing: 0.6 },
  pill: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  close: { position: 'absolute', right: 14, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9 },
  galTop: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center' },
  galInfo: { flex: 1, marginRight: 90, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
});

// 4.8.4 anh: "1 dòng thông báo thôi. Nhiều thông báo thì làm mỗi dòng chạy lên xuống."
function BaoChay({ ds, mo, dong }: { ds: { k: string; icon: string; chu: string }[]; mo: (n: number) => void; dong: () => void }) {
  const [n, setN] = useState(0);
  const y = useRef(new Animated.Value(0)).current;
  const i = ds.length ? n % ds.length : 0;
  useEffect(() => setN(0), [ds[0]?.k, ds[0]?.chu]); // tin mới (vừa lưu, vừa gửi) hiện ngay
  useEffect(() => {
    if (ds.length < 2) return;
    const t = setInterval(() => {
      Animated.timing(y, { toValue: -24, duration: 260, useNativeDriver: true }).start(() => {
        setN((x) => x + 1);
        y.setValue(24);
        Animated.timing(y, { toValue: 0, duration: 260, useNativeDriver: true }).start();
      });
    }, 3500);
    return () => clearInterval(t);
  }, [ds.length]);
  const b = ds[i];
  if (!b) return null;
  return (
    <View style={[s.strip, G.pill, { borderColor: C.accent, borderWidth: 1, height: 42, paddingVertical: 0, gap: 8 }]}>
      <Press label={`Xem ${b.chu}`} onPress={() => mo(i)} style={{ flex: 1, height: 24, overflow: 'hidden' }}>
        <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, transform: [{ translateY: y }] }}>
          <Text style={{ fontSize: 14 }}>{b.icon}</Text>
          <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: C.accent }} numberOfLines={1}>{b.chu}</Text>
        </Animated.View>
      </Press>
      {ds.length > 1 && <Text style={{ fontSize: 12, fontWeight: '700', color: C.grey, fontVariant: ['tabular-nums'] }}>{`${i + 1}/${ds.length}`}</Text>}
      <Press label="Đóng thông báo" onPress={dong} style={{ paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 14, color: C.grey }}>✕</Text>
      </Press>
    </View>
  );
}
