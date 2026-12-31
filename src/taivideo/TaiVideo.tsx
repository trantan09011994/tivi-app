import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as MediaLibrary from 'expo-media-library/legacy';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';
import { WebView } from 'react-native-webview';
import { useAppActive } from '../apps/active';
import { EdgeHold } from '../edgehold';
import { File } from 'expo-file-system';
import { onSend, onShared, sendDir, takeSend, takeShared } from './inbox';
import Svg, { Path as SvgPath, Rect as SvgRect } from 'react-native-svg';

import { AGENT, readPost, type Post } from './caption';
import { channelOf, channelScript, channelUrl, PAGES, scanScript, videoUrl, type ChanInfo, type ChanMessage, type ChanVideo } from './channel';
import { readDirect, type Direct } from './direct';
import { pageScript, pickScript, TICK, type Gate, type Option, type PageMessage } from './inject';
import { heightLabel, mbText, useLan, ytFile, ytInfo, ytStart, ytStatus, type LanState, type YtInfo, type YtStatus } from './lan';
import { findLink, platformOf, ytThumb, type Platform } from './platforms';
import { isActive, partOf, readItems, statusOf, VideoQueue, type QueueItem } from './queue';
import { Button, type Row } from './QueueList';
import { Screen, type ScreenProps } from './Screen';
import type { Phase } from './Stage';

const PAGE_TIMEOUT = 60_000;
const POST_TIMEOUT = 6_000;
const START_TIMEOUT = 4_000;
/** Phần của thanh tiến trình dành cho lúc tìm link, còn lại là lúc tải file. */
const FIND = 0.25;
/** loader.to phải chuẩn bị video trước, phần này dài hơn lúc tải file về. */
const PREP = 0.6;
const GATE = { tap: 'Sẵn sàng để tải', busy: 'Đang chuẩn bị', ready: 'Chuẩn bị xong', fail: 'Trang chưa chuẩn bị được' };
const CUT_OFF = 'Bị ngắt giữa chừng.';
/** Tên dùng khi trang tải không cho biết caption của bài đăng. */
const plainName = (platform: string) => {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `Video ${platform} ${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`;
};
const started = Date.now();
const IDLE = 'Copy link video rồi mở app,\nhoặc bấm Chia sẻ rồi chọn Tải Video.';
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Một link đang chờ tìm file video. Hàng chờ tải file nằm ở phần native. */
type Job = {
  id: string;
  link: string;
  platform: Platform;
  index: number;
  title?: string;
  /** Tên đã lấy đủ caption và hashtag từ chính nền tảng. */
  named?: boolean;
  /** Đã đọc xong bài đăng. TikTok phải chờ bước này để biết là video hay bộ ảnh. */
  ready?: boolean;
  thumb?: string;
  /** Số video đã lấy được, khi một bài đăng có nhiều video. */
  count: number;
  /** Đã có hình, đang chờ file tiếng cho mục này. */
  audioFor?: string;
  /** File đọc thẳng được, nhỏ hơn 1080p. Giữ lại để dùng khi trang tải không đưa được bản 1080p. */
  lite?: Direct;
  /** Đang hỏi: tải ngay bản nhỏ, hay chờ bản 1080p. */
  ask?: boolean;
  /** Tên kênh TikTok khi video nằm trong một lượt tải cả kênh. */
  batch?: string;
};

/** Link kênh TikTok đang mở: đọc thông tin, chờ chọn, rồi quét danh sách. */
type Chan = {
  id: string;
  user: string;
  phase: 'load' | 'choose' | 'scan' | 'error';
  info?: ChanInfo;
  want?: keyof typeof PAGES;
  got: ChanVideo[];
  error?: string;
};
/** Mỗi video của kênh mất khoảng chừng này giây để tìm file và tải về (đo trên máy tính, chưa đo trên iPhone). */
const PER_VIDEO = 5;
const minutes = (s: number) => (s < 90 ? `${Math.max(1, Math.round(s))} giây` : s < 5400 ? `${Math.round(s / 60)} phút` : `${(s / 3600).toFixed(1).replace('.', ',')} giờ`);
const ROWS_SHOWN = 30;
type Note = { text: string; link?: string; done?: boolean; bad?: boolean };

/** Link YouTube nhờ app PC tải bằng yt-dlp. */
type PcJob = {
  id: string;
  link: string;
  platform: Platform;
  ip: string;
  info?: YtInfo;
  height?: number;
  remote?: string;
  status?: YtStatus;
};


const mb = (n: number) => (n / 1048576).toFixed(1);

/** Dòng bên phải số phần trăm: đã tải bao nhiêu, hoặc đang làm bước nào. */
const progressOf = (i: QueueItem) => {
  if (i.state === 'saving' || i.audioUrl) return statusOf(i);
  if (i.photos) return i.written ? statusOf(i) : 'Đang tải ảnh';
  if (i.written === 0) return 'Đang bắt đầu tải';
  return i.total > 0 ? `${mb(i.written)} / ${mbText(i.total)}` : mbText(i.written);
};

/** Tốc độ và thời gian còn lại, tính từ các lần native báo về. */
type Pace = { key: string; bytes: number; at: number; rate: number };
const bytesOf = (i: QueueItem) => (i.audioUrl ? (i.audioWritten ?? 0) : i.written);
function paceText(i: QueueItem, rate = 0): string | undefined {
  if (i.state !== 'loading' || i.photos || rate <= 0) return undefined;
  const speed = `${(rate / 1048576).toFixed(1)} MB/s`;
  const total = i.audioUrl ? (i.audioTotal ?? 0) : i.total;
  if (total <= 0) return speed;
  const left = Math.max(1, Math.ceil((total - bytesOf(i)) / rate));
  return `${speed} · còn ${left < 60 ? `${left} giây` : `${Math.ceil(left / 60)} phút`}`;
}

/** Các nhãn chỉ ghi điều đã đo được từ file. */
const soundOf = (i: QueueItem) => (i.photos || i.sound === undefined || i.sound === null ? '' : i.sound ? 'Có tiếng' : 'Không có tiếng');
const tagsOf = (i: QueueItem) => [soundOf(i)].filter(Boolean);
const sizeOf = (i: QueueItem) => (i.photos || !i.written ? '' : mbText(i.written + (i.audioWritten ?? 0)));
const savedText = (i: QueueItem) => i.note ?? ([soundOf(i).toLowerCase(), sizeOf(i)].filter(Boolean).join(' · ') || 'đã lưu');

let serial = 0;
const newId = () => `${Date.now().toString(36)}${(serial++).toString(36)}`;

/** Hộp thoại xin quyền làm app tạm "inactive"; chờ app hoạt động lại rồi mới đọc link. */
function untilActive(): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      sub.remove();
      resolve();
    });
  });
}

// 4.9: cập nhật lên bản 1.9 của app riêng. Màn này được giữ sống khi về Tivi (hàng chờ tìm file chạy tiếp); lúc ẩn thì không đọc
// bộ nhớ tạm, không ăn mừng, không thu app, không giữ kết nối PC (trừ khi đang chuyển file).
// 4.4: app Tải Video 1.7 gộp vào Xem Tivi, giữ nguyên tính năng và giao diện. Mở từ ngăn ứng dụng, từ menu giữ biểu tượng
// Xem Tivi trên màn hình chính, hoặc bằng link xemtivi://taivideo?url=... (Phím tắt "Tải Video" trong bảng Chia sẻ).
// Về Tivi: vuốt mép trái giữ 1 giây như Trình duyệt.
export function TaiVideo({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<QueueItem[]>(readItems);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [step, setStep] = useState({ p: 0, text: 'Đang tải video' });
  const [options, setOptions] = useState<Option[]>();
  const [showPage, setShowPage] = useState(false);
  const [chan, setChan] = useState<Chan | null>(null);
  const chanWeb = useRef<WebView<object>>(null);
  const chans = useRef(new Set<string>());
  /** Nút của loader.to đang ở bước nào. Trống khi trang chưa mở xong. */
  const [gate, setGate] = useState<Gate>();
  const [note, setNote] = useState<Note | null>(null);
  const [broken, setBroken] = useState<(Job & { error: string })[]>([]); // link không tìm được video
  const [party, setParty] = useState<QueueItem | null>(null); // video vừa lưu xong, đang ăn mừng
  const [pc, setPc] = useState<PcJob[]>([]);
  const pace = useRef<Pace | null>(null);
  const on = useAppActive();
  const onRef = useRef(on);
  onRef.current = on;
  const lan = useLan(on);
  const lanRef = useRef<LanState>(lan);
  lanRef.current = lan;

  /** Tăng khi link đang tải dở được chia sẻ lại, để app quay về lần nữa. */
  const [visit, setVisit] = useState(0);

  const web = useRef<WebView<object>>(null);
  const agent = useRef('');
  // Infinity khi app đang ở nền: video xong lúc đó không ăn mừng và không đóng app.
  const activeSince = useRef(AppState.currentState === 'background' ? Infinity : Date.now());
  const asked = useRef<Promise<unknown>>(Promise.resolve());
  /** Chia sẻ vừa gửi vào app: lần này không đọc bộ nhớ tạm nữa. */
  const sharedAt = useRef(0);
  /** Nền tảng vừa gửi link từ menu Chia sẻ: nhận xong thì quay lại app đó. */
  const cameFrom = useRef<Platform | null>(null);
  /** Các mục vừa nhận từ menu Chia sẻ, chờ bắt đầu tải được rồi mới quay về. */
  const sent = useRef(new Set<string>());
  const warm = useRef(false);
  const audioOpened = useRef(new Set<string>());
  const state = useRef({ items, jobs, pc });
  state.current = { items, jobs, pc };

  const job = jobs[0];
  const source = job?.platform.sources[job.index];

  // ---- Nhận link ----

  const enqueue = useCallback((link: string, platform: Platform, index = 0, audioFor?: string, noPc = false, extra?: Partial<Job>) => {
    setNote(null);
    setBroken((old) => old.filter((b) => b.link !== link));
    // Có app PC đang mở: nhờ PC tải YouTube bằng yt-dlp, chọn được độ phân giải và tiếng.
    const host = lanRef.current.peers[0];
    if (platform.id === 'youtube' && !audioFor && !noPc && index === 0 && host) {
      setPc((old) => (old.some((j) => j.link === link) ? old : [...old, { id: newId(), link, platform, ip: host.ip }]));
      return;
    }
    setJobs((old) =>
      !audioFor && old.some((j) => j.link === link)
        ? old
        : [...old, { id: newId(), link, platform, index, count: 0, audioFor, thumb: platform.id === 'youtube' ? ytThumb(link) : undefined, ...extra }],
    );
  }, []);

  /** pasted: người dùng bấm nút Dán, đọc bộ nhớ tạm ngay. */
  const intake = useCallback(async (shared?: string, pasted = false) => {
    if (shared !== undefined) sharedAt.current = Date.now();
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) {
        return setNote({ text: 'App chưa được phép lưu vào Ảnh.\nBật trong Cài đặt > Xem Tivi > Ảnh, rồi mở lại app.', bad: true });
      }
      await untilActive();
      if (shared === undefined && !pasted) {
        // Chỉ khi quay lại app: chờ xem có link gửi từ menu Chia sẻ không.
        if (warm.current) await wait(400);
        if (Date.now() - sharedAt.current < 5000) return;
      }
      const found = findLink(shared ?? (await Clipboard.getStringAsync()));
      const now = { items: readItems(), jobs: state.current.jobs };
      setItems(now.items);
      const busy = now.jobs.length > 0 || state.current.pc.length > 0 || now.items.some(isActive);
      if (!found) {
        if (!busy) {
          setNote(
            shared === undefined
              ? { text: pasted ? 'Chưa thấy link video nào vừa copy. Copy link rồi bấm Dán.' : IDLE, bad: pasted }
              : { text: 'Nội dung vừa chia sẻ không có link video nào app hỗ trợ.', bad: true },
          );
        }
        return;
      }
      const { link, platform } = found;
      const user = platform.id === 'tiktok' ? channelOf(link) : null;
      if (user) {
        // Link kênh: hiện các lựa chọn. Mở lại app với cùng link trong bộ nhớ tạm thì không hỏi lại.
        if (!pasted && shared === undefined && chans.current.has(user)) return;
        chans.current.add(user);
        setNote(null);
        setChan((old) => (old?.user === user ? old : { id: newId(), user, phase: 'load', got: [] }));
        return;
      }
      if (shared !== undefined) cameFrom.current = platform;
      if (now.jobs.some((j) => j.link === link) || state.current.pc.some((j) => j.link === link)) return;
      const same = now.items.filter((i) => i.link === link);
      const running = same.filter((i) => i.state !== 'done' && i.state !== 'failed');
      if (running.length) {
        if (shared !== undefined) {
          running.forEach((i) => sent.current.add(i.id));
          setVisit((n) => n + 1);
        }
        return setItems(readItems());
      }
      if (same.some((i) => i.state === 'done')) {
        if (!busy) setNote({ text: 'Bài này đã lưu vào Ảnh rồi', link, done: true });
        return;
      }
      same.forEach((i) => VideoQueue?.remove(i.id));
      enqueue(link, platform);
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : String(e), bad: true });
    }
  }, [enqueue]);

  useEffect(() => {
    const changes = VideoQueue?.addListener('onChange', (e) => setItems(JSON.parse(e.json)));
    intake(takeShared() || undefined);
    const links = onShared((text) => intake(text || undefined));
    let left = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') {
        left = true;
        cameFrom.current = null;
        sent.current.clear();
        activeSince.current = Infinity;
      }
      if (s === 'active' && activeSince.current === Infinity) activeSince.current = Date.now();
      if (s === 'active' && left) {
        left = false;
        warm.current = true;
        VideoQueue?.retrySaves();
        if (onRef.current) intake(); // có thể người dùng vừa copy link khác
      }
    });
    return () => {
      changes?.remove();
      links.remove();
      sub.remove();
    };
  }, [intake]);

  // Từ Tivi hay app khác trong ngăn quay lại màn này: xem có link mới copy không, như lúc mở lại app riêng.
  const seen = useRef(on);
  useEffect(() => {
    if (on && !seen.current) {
      warm.current = true;
      activeSince.current = Date.now();
      intake();
    }
    seen.current = on;
  }, [on, intake]);

  // ---- Tìm file video trong trang tải, từng link một ----

  useEffect(() => {
    setStep({ p: 0.05, text: 'Đang tải video' });
    setOptions(undefined);
    setShowPage(false);
    setGate(undefined);
  }, [job?.id, job?.index]);

  const resolving = jobs.length > 0 || pc.length > 0;
  useEffect(() => {
    // Người dùng thoát app sớm thì iOS vẫn cho khoảng 30 giây để tìm xong link.
    if (!resolving) return;
    VideoQueue?.beginGrace();
    return () => VideoQueue?.endGrace();
  }, [resolving]);

  // Đang chờ bản 1080p: người dùng sang app khác thì vẫn chờ tiếp rồi tải. iOS chỉ cho sẵn khoảng 30 giây, mà dựng mất cả phút.
  const longWait = !!job?.lite && !job.ask;
  useEffect(() => {
    if (!longWait) return;
    VideoQueue?.holdAwake();
    const beat = setInterval(() => {
      if (AppState.currentState !== 'active') web.current?.injectJavaScript(TICK);
    }, 1000);
    return () => {
      clearInterval(beat);
      VideoQueue?.releaseAwake();
    };
  }, [longWait]);

  const addItem = useCallback((item: QueueItem) => {
    VideoQueue?.add(JSON.stringify(item));
    if (cameFrom.current) sent.current.add(item.id);
    setItems((old) => (old.some((i) => i.id === item.id) ? old : [...old, item]));
    asked.current = VideoQueue?.askNotifications().catch(() => {}) ?? Promise.resolve();
  }, []);

  /** Bài đăng ảnh TikTok: tải thẳng ảnh gốc, không cần trang tải. */
  const addPhotos = useCallback(
    (at: Job, photos: string[]) => {
      addItem({
        id: at.id,
        link: at.link,
        platform: at.platform.id,
        source: at.index,
        title: at.title || plainName(at.platform.name).replace('Video', 'Ảnh'),
        thumb: photos[0],
        quality: `${photos.length} ảnh`,
        url: photos[0],
        photos,
        userAgent: AGENT,
        referer: 'https://www.tiktok.com/',
        state: 'loading',
        written: 0,
        total: photos.length,
        createdAt: Date.now(),
      });
      setJobs((old) => old.filter((j) => j.id !== at.id));
    },
    [addItem],
  );

  // Trang tải có thể bỏ mất hashtag: đọc caption từ chính bài đăng.
  useEffect(() => {
    if (!job || job.named) return;
    let live = true;
    // Không đọc được thì cứ tải như thường, dùng tên mà trang tải đưa.
    Promise.race([readPost(job.platform.id, job.link), wait(POST_TIMEOUT)])
      .catch(() => {})
      .then((post: Post | void) => {
        if (!live) return;
        const title = post?.caption;
        if (post?.photos.length && !job.audioFor) return addPhotos({ ...job, title }, post.photos);
        setJobs((old) =>
          old.map((j) => (j.id === job.id ? { ...j, ready: true, ...(title ? { title, named: true } : {}) } : j)),
        );
      });
    return () => {
      live = false;
    };
  }, [job?.id]);

  // ---- YouTube qua app PC ----

  const pcJob = pc[0];
  const pcStep = !pcJob ? '' : !pcJob.info ? 'info' : !pcJob.height ? 'choose' : !pcJob.remote ? 'start' : 'wait';
  const dropPc = useCallback((id: string) => setPc((old) => old.filter((j) => j.id !== id)), []);
  const patchPc = useCallback((id: string, change: Partial<PcJob>) => setPc((old) => old.map((j) => (j.id === id ? { ...j, ...change } : j))), []);
  useEffect(() => {
    if (!pcJob) return;
    let live = true;
    const fallback = () => {
      // PC không tải được: quay về cách tải cũ trên iPhone.
      dropPc(pcJob.id);
      enqueue(pcJob.link, pcJob.platform, 0, undefined, true);
    };
    if (pcStep === 'info') {
      ytInfo(pcJob.ip, pcJob.link)
        .then((info) => {
          if (!live) return;
          if (!info.heights.length) return fallback();
          // Không có ai để chọn khi app ở nền: lấy bản cao nhất.
          patchPc(pcJob.id, { info, ...(AppState.currentState === 'background' ? { height: info.heights[0] } : {}) });
          if (AppState.currentState !== 'background') Haptics.selectionAsync().catch(() => {});
        })
        .catch(() => live && fallback());
    } else if (pcStep === 'start') {
      ytStart(pcJob.ip, pcJob.link, pcJob.height!, lanRef.current.name)
        .then((r) => live && patchPc(pcJob.id, { remote: r.id }))
        .catch(() => live && fallback());
    } else if (pcStep === 'wait') {
      let misses = 0;
      const timer = setInterval(() => {
        ytStatus(pcJob.ip, pcJob.remote!)
          .then((status) => {
            if (!live) return;
            misses = 0;
            if (status.error) {
              clearInterval(timer);
              setBroken((old) => [...old, { id: pcJob.id, link: pcJob.link, platform: pcJob.platform, index: 0, count: 0, title: pcJob.info?.title, thumb: pcJob.info?.thumb, error: `PC chưa tải được: ${status.error}` }]);
              return dropPc(pcJob.id);
            }
            if (!status.ready) return patchPc(pcJob.id, { status });
            clearInterval(timer);
            addItem({
              id: pcJob.id,
              link: pcJob.link,
              platform: 'youtube',
              source: -1,
              title: status.title || pcJob.info?.title || plainName('YouTube'),
              thumb: pcJob.info?.thumb,
              quality: heightLabel(pcJob.height!),
              url: ytFile(pcJob.ip, pcJob.remote!),
              userAgent: 'TaiVideo',
              referer: '',
              state: 'loading',
              written: 0,
              total: status.size,
              createdAt: Date.now(),
            });
            dropPc(pcJob.id);
          })
          .catch(() => {
            if (!live || ++misses < 20) return;
            clearInterval(timer);
            setBroken((old) => [...old, { id: pcJob.id, link: pcJob.link, platform: pcJob.platform, index: 0, count: 0, title: pcJob.info?.title, error: 'Mất kết nối với máy tính.' }]);
            dropPc(pcJob.id);
          });
      }, 1000);
      return () => {
        live = false;
        clearInterval(timer);
      };
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcJob?.id, pcStep]);

  const closeJob = useCallback((id: string) => setJobs((old) => old.filter((j) => j.id !== id)), []);

  const onFile = useCallback(
    (from: Job, m: Extract<PageMessage, { t: 'url' }>, post?: { title?: string; thumb?: string; referer: string; note?: string }) => {
      const at = state.current.jobs[0];
      if (!at || at.id !== from.id) return;
      if (at.audioFor) {
        VideoQueue?.addAudio(at.audioFor, m.url, m.ua);
        return closeJob(at.id);
      }
      const id = at.count ? `${at.id}.${at.count}` : at.id;
      const item: QueueItem = {
        id,
        link: at.link,
        platform: at.platform.id,
        source: at.index,
        title: at.title?.trim() || post?.title || plainName(at.platform.name),
        thumb: at.thumb ?? post?.thumb,
        quality: m.quality,
        url: m.url,
        userAgent: m.ua,
        referer: post?.referer ?? at.platform.sources[at.index].url,
        fallbacks: m.fallbacks,
        note: post?.note,
        state: 'loading',
        written: 0,
        total: 0,
        createdAt: Date.now(),
      };
      addItem(item);

      const update = (change: Partial<Job>) => {
        const jobs = state.current.jobs.map((j) => (j.id === at.id ? { ...j, ...change } : j));
        state.current = { ...state.current, jobs }; // nhiều tin có thể tới trước khi vẽ lại
        setJobs(jobs);
      };
      if (m.more) update({ count: at.count + 1 });
      else if (m.silent && at.platform.id === 'youtube') {
        // Giữ nguyên trang đang mở để người dùng bấm tiếp file tiếng.
        audioOpened.current.add(id);
        update({ audioFor: id });
        setShowPage(true);
      } else closeJob(at.id);
    },
    [addItem, closeJob],
  );

  /** Tải file đọc thẳng được từ trang của bài đăng. */
  const onLite = useCallback(
    (from: Job, d: Direct, note?: string) => {
      const [best, ...rest] = d.files;
      onFile(from, { t: 'url', url: best.url, ua: d.ua, quality: best.side ? heightLabel(best.side) : undefined, fallbacks: rest.map((f) => f.url) }, { ...d, note });
    },
    [onFile],
  );

  const nextSource = useCallback((from: Job, reason: string) => {
    const at = state.current.jobs[0];
    if (!at || at.id !== from.id || at.index !== from.index) return;
    // Không lấy được bản 1080p: vẫn còn bản nhỏ đã đọc được từ trước.
    if (at.lite) return onLite(at, at.lite, `Không lấy được 1080p, đã tải ${heightLabel(at.lite.files[0].side)}`);
    if (!from.audioFor && from.index + 1 < from.platform.sources.length) {
      setJobs((old) => old.map((j) => (j.id === from.id ? { ...j, index: from.index + 1 } : j)));
      return;
    }
    if (!from.audioFor) {
      setBroken((old) => [...old, { ...at, error: reason }]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    setJobs((old) => old.filter((j) => j.id !== from.id));
  }, [onLite]);

  // Trang đọc thẳng được: không mở trang tải nào, chỉ một hai giây là có file.
  useEffect(() => {
    if (!job || source?.kind !== 'direct') return;
    let live = true;
    setStep({ p: 0.4, text: 'Đang tìm video' });
    readDirect(job.platform.id, job.link)
      .then((d) => {
        if (!live) return;
        // Video gốc từ 1080p mà đọc thẳng chỉ có bản nhỏ hơn: hỏi. App ở nền thì không có ai để chọn, lấy bản có ngay.
        const more = (d.full ?? 0) >= 1000 && d.files[0].side < 1000 && job.index + 1 < job.platform.sources.length;
        if (!more || AppState.currentState === 'background') return onLite(job, d);
        setJobs((old) => old.map((j) => (j.id === job.id ? { ...j, lite: d, ask: true, title: j.title || d.title || undefined, thumb: j.thumb ?? d.thumb } : j)));
        Haptics.selectionAsync().catch(() => {});
      })
      .catch((e: unknown) => {
        const text = e instanceof Error ? e.message : String(e);
        if (live) nextSource(job, /network request failed/i.test(text) ? 'Không mở được trang này. Kiểm tra mạng rồi thử lại.' : text);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.index]);

  const onMessage = useCallback(
    (from: Job, raw: string) => {
      const at = state.current.jobs[0];
      if (!at || at.id !== from.id || at.index !== from.index) return;
      const m = JSON.parse(raw) as PageMessage;
      if (m.t === 'step') setStep({ p: m.p, text: m.text });
      else if (m.t === 'meta') {
        setJobs((old) =>
          old.map((j) => (j.id === at.id ? { ...j, title: j.named ? j.title : m.title || j.title, thumb: m.thumb || j.thumb } : j)),
        );
      } else if (m.t === 'choose' && at.lite) nextSource(from, 'Không có bản 1080p.');
      else if (m.t === 'choose') {
        if (AppState.currentState === 'background') {
          // Không có ai để chọn: lấy bản cao nhất đang có.
          web.current?.injectJavaScript(pickScript(0));
        } else {
          setOptions(m.options);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        }
      } else if (m.t === 'url') onFile(from, m);
      else if (m.t === 'gate') {
        setGate(m);
        if (m.title) setJobs((old) => old.map((j) => (j.id === at.id && j.title !== m.title ? { ...j, title: m.title } : j)));
      } else if (m.t === 'error') nextSource(from, m.text);
      else if (m.t === 'human') {
        agent.current = m.ua;
        // Trang cần người dùng xác minh: dùng trang dự phòng, hết trang thì hiện ra để họ tự bấm.
        if (at.index + 1 < at.platform.sources.length) nextSource(from, 'Trang tải cần xác minh.');
        else setShowPage(true);
      }
    },
    [nextSource, onFile],
  );

  useEffect(() => {
    if (!job || showPage || options || job.ask) return;
    const timer = setTimeout(() => nextSource(job, 'Trang tải phản hồi quá lâu.'), PAGE_TIMEOUT);
    return () => clearTimeout(timer);
    // step.text đổi nghĩa là trang vẫn đang làm việc: đếm lại từ đầu.
  }, [job, showPage, options, step.text, nextSource]);

  // ---- Theo dõi hàng chờ ----

  const retry = useCallback(
    (item: QueueItem, sameSource = false) => {
      const platform = platformOf(item.platform);
      if (!platform) return;
      VideoQueue?.remove(item.id);
      setItems((old) => old.filter((i) => i.id !== item.id));
      enqueue(item.link, platform, sameSource ? Math.max(item.source, 0) : (item.source + 1) % platform.sources.length);
    },
    [enqueue],
  );
  const addSound = useCallback(
    (item: QueueItem) => {
      const platform = platformOf(item.platform);
      if (platform) enqueue(item.link, platform, 0, item.id);
    },
    [enqueue],
  );

  // Video hóa ra có sẵn tiếng: không cần chờ file tiếng nữa.
  const waiting = job?.audioFor;
  const saved = !!waiting && items.some((i) => i.id === waiting && i.state === 'done');
  useEffect(() => {
    if (saved && job) closeJob(job.id);
  }, [saved, job?.id, closeJob]);

  useEffect(() => {
    if (AppState.currentState !== 'active') return;
    for (const item of items) {
      if (item.state === 'failed' && !item.id.includes('.')) {
        const sources = platformOf(item.platform)?.sources ?? [];
        const cut = item.error === CUT_OFF;
        const target = sources[cut ? item.source : item.source + 1];
        if (target && target.kind !== 'manual') return retry(item, cut);
      }
      if (item.state === 'needAudio' && !item.error && !audioOpened.current.has(item.id)) {
        audioOpened.current.add(item.id);
        return addSound(item);
      }
    }
  }, [items, retry, addSound]);

  // Rung nhẹ khi trang nhận lần bấm đầu, rung rõ khi tới lượt bấm thứ hai.
  useEffect(() => {
    if (gate?.state === 'busy') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (gate?.state === 'ready') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (gate?.state === 'fail') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }, [gate?.state]);

  // Video vừa lưu xong trong lúc đang mở app: ăn mừng một chút.
  const finished = useRef(new Set(items.filter((i) => i.state === 'done').map((i) => i.id)));
  useEffect(() => {
    for (const item of items) {
      if (item.state !== 'done' || finished.current.has(item.id)) continue;
      finished.current.add(item.id);
      if (!onRef.current || (item.doneAt ?? 0) < activeSince.current) continue;
      // Còn video khác thì màn hình chuyển thẳng sang video đó, chỉ ăn mừng video cuối.
      if (state.current.jobs.length || state.current.pc.length || items.some(isActive)) continue;
      setParty(item);
      setNote(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, [items]);

  useEffect(() => {
    if (!party) return;
    let live = true;
    (async () => {
      await wait(2000);
      await asked.current;
      await untilActive();
      if (!live) return;
      if (!onRef.current) return setParty(null);
      // Người dùng đã rời app rồi quay lại: để họ xem danh sách, đừng tắt app.
      if ((party.doneAt ?? 0) < activeSince.current) return setParty(null);
      const now = state.current;
      const lanBusy = !!lanRef.current.transfer && !lanRef.current.transfer.finished;
      if (!now.jobs.length && !now.pc.length && !lanBusy && now.items.every((i) => i.state === 'done') && !broken.length) {
        // Bản riêng tự tắt app; trong Xem Tivi chỉ thu app về màn hình chính (Tivi không bị tắt, bản ghi vẫn chạy).
        VideoQueue?.goBack([]);
      } else setParty(null);
    })();
    return () => {
      live = false;
    };
  }, [party, broken.length]);

  // Link từ menu Chia sẻ: đợi file thật sự bắt đầu tải rồi trả người dùng về app trước.
  // Nguồn hỏng thường báo lỗi ngay lúc này, khi đó app ở lại để thử nguồn khác.
  const mine = cameFrom.current && !jobs.length && !pc.length ? items.filter((i) => sent.current.has(i.id)) : [];
  const accepted = mine.length > 0 && mine.every((i) => isActive(i) || i.state === 'done');
  const going = accepted && mine.every((i) => i.state !== 'loading' || i.written > 0);
  useEffect(() => {
    if (!accepted) return;
    let live = true;
    (async () => {
      await wait(going ? 350 : START_TIMEOUT);
      await asked.current; // lần đầu iOS hỏi quyền thông báo
      await untilActive();
      const from = cameFrom.current;
      if (!live || !from || !onRef.current) return;
      cameFrom.current = null;
      sent.current.clear();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      VideoQueue?.goBack(from.app);
    })();
    return () => {
      live = false;
    };
  }, [accepted, going, visit]);

  // ---- Gửi file sang máy tính ----

  // 4.4: gửi các file Phím tắt vừa lưu vào thư mục "Gửi PC". Chờ thấy máy tính tối đa 8 giây; gửi xong không lỗi thì xóa.
  const sending = useRef<File[] | null>(null);
  const sendSaved = useCallback(async () => {
    let files: File[] = [];
    try {
      files = (sendDir()?.list() ?? []).filter((f): f is File => f instanceof File);
    } catch {}
    if (!files.length) return setNote({ text: 'Thư mục Gửi PC đang trống.' });
    for (let i = 0; i < 16 && !lanRef.current.peers.length; i++) await wait(500);
    sending.current = files;
    VideoQueue?.lanSend(files.map((f) => f.uri), files.map((f) => f.name));
  }, []);
  useEffect(() => {
    if (takeSend()) void sendSaved();
    const s = onSend(() => void sendSaved());
    return () => s.remove();
  }, [sendSaved]);
  useEffect(() => {
    const t = lan.transfer;
    if (!sending.current || !t || t.dir !== 'out' || !t.finished) return;
    if (!t.error) sending.current.forEach((f) => { try { f.delete(); } catch {} });
    sending.current = null;
  }, [lan.transfer]);

  const sendFiles = useCallback(() => {
    const go = async (kind: number) => {
      try {
        if (kind === 0) {
          const r = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images', 'videos'],
            allowsMultipleSelection: true,
            selectionLimit: 0,
            quality: 1,
            exif: false,
            preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
            videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
          });
          if (r.canceled) return;
          VideoQueue?.lanSend(r.assets.map((a) => a.uri), r.assets.map((a) => a.fileName ?? ''));
        } else {
          const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
          if (r.canceled) return;
          VideoQueue?.lanSend(r.assets.map((a) => a.uri), r.assets.map((a) => a.name));
        }
      } catch (e) {
        setNote({ text: e instanceof Error ? e.message : String(e) });
      }
    };
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Ảnh và video', 'File', 'Hủy'], cancelButtonIndex: 2, title: `Gửi tới ${lanRef.current.peers[0]?.name ?? 'máy tính'}` },
      (i) => i < 2 && void go(i),
    );
  }, []);

  // ---- Kênh TikTok ----

  const chanRef = useRef(chan);
  chanRef.current = chan;
  /** Quét xong: chọn video theo lựa chọn rồi xếp vào hàng chờ, từng video một như dán link. */
  const startBatch = useCallback(
    (c: Chan, all: ChanVideo[]) => {
      const platform = platformOf('tiktok')!;
      const saved = new Set(readItems().filter((i) => i.state === 'done').map((i) => i.link.match(/\/(?:video|photo)\/(\d+)/)?.[1]));
      const fresh = all.filter((v) => !saved.has(v.id));
      const list =
        c.want === 'top'
          ? [...fresh].sort((a, b) => b.views - a.views).slice(0, 10)
          : [...fresh].sort((a, b) => b.t - a.t).slice(0, c.want === 'new' ? 10 : undefined);
      setChan(null);
      if (!list.length) return setNote({ text: 'Các video này đã lưu vào Ảnh rồi.' });
      for (const v of list) {
        enqueue(videoUrl(c.user, v), platform, 0, undefined, true, { title: v.title.trim() || undefined, thumb: v.cover, batch: c.user });
      }
    },
    [enqueue],
  );
  const onChan = useCallback(
    (id: string, raw: string) => {
      const c = chanRef.current;
      if (!c || c.id !== id) return;
      const m = JSON.parse(raw) as ChanMessage;
      if (m.t === 'info') {
        setChan({ ...c, phase: 'choose', info: m.info });
        Haptics.selectionAsync().catch(() => {});
      } else if (m.t === 'error') setChan({ ...c, phase: 'error', error: m.text });
      else if (m.t === 'page') {
        const got = [...c.got, ...m.items];
        const next = { ...c, got };
        chanRef.current = next;
        if (!m.done) return setChan(next);
        // Hỏng giữa chừng mà đã có video: vẫn tải phần đã quét được.
        if (!got.length) return setChan({ ...c, phase: 'error', error: m.error ?? 'Không đọc được video nào của kênh.' });
        startBatch(next, got);
      }
    },
    [startBatch],
  );
  const choose = useCallback((want: keyof typeof PAGES) => {
    const c = chanRef.current;
    if (!c?.info) return;
    const go = () => {
      setChan({ ...c, phase: 'scan', want, got: [] });
      chanWeb.current?.injectJavaScript(scanScript(PAGES[want]));
    };
    const n = c.info.count;
    if (want !== 'all' || n <= 50) return go();
    Alert.alert(
      `Tải hết ${n.toLocaleString('vi-VN')} video?`,
      `Mất khoảng ${minutes(n * PER_VIDEO)} và cần chỗ trống khoảng ${((n * 7) / 1024).toFixed(1).replace('.', ',')} GB. Phải giữ app mở trong lúc tìm file từng video.`,
      [{ text: 'Thôi', style: 'cancel' }, { text: 'Tải hết', onPress: go }],
    );
  }, []);
  // Trang kênh im lặng quá lâu thì báo lỗi, để người dùng thử lại.
  const chanStep = chan && `${chan.id}|${chan.phase}|${chan.got.length}`;
  useEffect(() => {
    if (!chan || chan.phase === 'choose' || chan.phase === 'error') return;
    const timer = setTimeout(() => {
      const c = chanRef.current;
      if (!c) return;
      if (c.phase === 'scan' && c.got.length) startBatch(c, c.got);
      else setChan({ ...c, phase: 'error', error: 'TikTok không phản hồi. Thử lại sau ít phút.' });
    }, 30_000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chanStep, startBatch]);
  const batchLeft = jobs.filter((j) => j.batch).length;
  const batchName = jobs.find((j) => j.batch)?.batch;
  const dropBatch = useCallback(() => setJobs((old) => old.filter((j) => !j.batch || j === state.current.jobs[0])), []);

  // ---- Vẽ ----

  // Màn hình chính theo một video cho tới khi xong, video khác nằm ở hàng chờ bên dưới.
  const focus = items.find(isActive);
  const lastBroken = broken[broken.length - 1];
  const troubled = items.filter((i) => i.state === 'failed' || i.state === 'unsaved' || i.state === 'needAudio');
  // Tốc độ được làm mượt để con số không nhảy loạn.
  if (focus?.state === 'loading') {
    const key = focus.audioUrl ? `${focus.id}|audio` : focus.id;
    const bytes = bytesOf(focus);
    const was = pace.current;
    const now = Date.now();
    if (!was || was.key !== key || bytes < was.bytes) pace.current = { key, bytes, at: now, rate: 0 };
    else if (bytes > was.bytes && now - was.at > 400) {
      const rate = ((bytes - was.bytes) * 1000) / (now - was.at);
      pace.current = { key, bytes, at: now, rate: was.rate ? was.rate * 0.7 + rate * 0.3 : rate };
    }
  }
  // loader.to: app vẽ ảnh và tiến độ, trang chỉ góp hai nút. Trang đổi khác, không gắn được nút thì hiện cả trang.
  const loader = source?.prefix === 'loader';
  const inline = loader && !(showPage && !gate);
  const view: Pick<ScreenProps, 'stage' | 'options' | 'buttons' | 'hint'> = (() => {
    if (party) {
      return {
        stage: {
          id: party.id, p: 1, phase: 'done' as Phase, text: 'Đã lưu vào Ảnh', sub: party.note ?? sizeOf(party), platform: platformOf(party.platform),
          title: party.title, thumb: party.thumb, quality: party.quality, tags: tagsOf(party),
        },
        buttons: [],
      };
    }
    if (chan) {
      const info = chan.info;
      const scanned = chan.got.length;
      const total = chan.want === 'new' ? Math.min(info?.count ?? 0, 10) : (info?.count ?? 0);
      return {
        stage: {
          id: chan.id,
          p: chan.phase === 'scan' ? Math.min(0.95, 0.04 + (scanned / Math.max(1, total)) * 0.9) : chan.phase === 'load' ? 0.04 : 0,
          phase: chan.phase === 'error' ? 'failed' : chan.phase === 'choose' ? 'choose' : 'prepare',
          text:
            chan.phase === 'error'
              ? chan.error!
              : chan.phase === 'choose'
                ? 'Bạn muốn tải video nào?'
                : chan.phase === 'load'
                  ? 'Đang mở kênh'
                  : `Đã quét ${scanned.toLocaleString('vi-VN')} video`,
          sub: chan.phase === 'scan' && chan.want !== 'new' ? `trên ${total.toLocaleString('vi-VN')} · giữ app mở` : undefined,
          platform: platformOf('tiktok'), title: info ? `${info.name} · @${chan.user}` : `@${chan.user}`, thumb: info?.avatar,
          quality: info ? `${info.count.toLocaleString('vi-VN')} video` : undefined, tags: ['Kênh'],
        },
        buttons: chan.phase === 'error'
          ? [
              { label: 'Thử lại', run: () => setChan({ id: newId(), user: chan.user, phase: 'load', got: [] }) },
              { label: 'Bỏ qua', run: () => setChan(null) },
            ]
          : [],
        hint: chan.phase === 'choose' ? 'Chỉ tải được video công khai' : undefined,
      };
    }
    if (job && inline) {
      const at = gate?.state;
      return {
        stage: {
          id: job.audioFor ?? job.id,
          p: gate ? (gate.p / 100) * PREP : 0,
          phase: at === 'busy' ? 'prepare' : 'wait',
          text: gate?.text ?? (at ? GATE[at] : 'Đang mở'),
          sub: at === 'tap' ? 'Bấm Tải video để bắt đầu' : at === 'busy' ? 'Giữ app mở nhé' : at === 'ready' ? 'Bấm Lưu vào iPhone' : at === 'fail' ? 'Bấm Thử lại' : undefined,
          platform: job.platform, title: job.title, thumb: job.thumb, quality: 'Tối đa 1080p',
        },
        buttons: [],
        hint: 'Tải qua loader.to',
      };
    }
    if (job?.ask) {
      return {
        stage: { id: job.id, p: 0, phase: 'choose', text: 'Bạn muốn tải bản nào?', platform: job.platform, title: job.title, thumb: job.thumb },
        buttons: [],
        hint: 'Nếu không có bản 1080p, app sẽ tải bản nhỏ hơn',
      };
    }
    if (pcJob && !focus) {
      const info = pcJob.info;
      const choosing = pcStep === 'choose' && info;
      return {
        stage: {
          id: pcJob.id,
          p: choosing ? 0 : (pcJob.status?.p ?? 0) * 0.9 + 0.03,
          phase: choosing ? 'choose' : 'prepare',
          text: choosing
            ? `Chọn độ phân giải  ·  ${info.audio}`
            : pcJob.status?.stage ?? (pcStep === 'info' ? 'Máy tính đang đọc video' : 'Máy tính đang tải video'),
          platform: pcJob.platform, title: info?.title, thumb: info?.thumb,
        },
        options: choosing ? info.heights.map((h) => ({ label: heightLabel(h) })) : undefined,
        buttons: [],
        hint: choosing ? 'Máy tính tải bằng yt-dlp rồi chuyển sang iPhone.' : 'Giữ app mở tới khi máy tính tải xong.',
      };
    }
    if (job && (options || !focus)) {
      return {
        stage: {
          id: job.audioFor ?? job.id,
          p: step.p * FIND,
          phase: options ? 'choose' : 'prepare',
          text: options ? 'Video này không có bản 1080p.\nBạn muốn tải bản nào?' : step.text === 'Đang tải video' ? 'Đang tìm video' : step.text,
          platform: job.platform, title: job.title, thumb: job.thumb,
        },
        options,
        buttons: [],
        hint: longWait ? 'Sang app khác vẫn tải tiếp, đừng vuốt tắt Xem Tivi' : batchLeft > 1 ? `Kênh @${batchName}: còn ${batchLeft} video` : cameFrom.current && !options ? `Nhận link xong sẽ quay lại ${cameFrom.current.name}.` : undefined,
      };
    }
    if (focus) {
      return {
        stage: {
          id: focus.id,
          p:
            focus.state === 'saving'
              ? 0.97
              : focus.audioUrl
                ? 0.86 + 0.1 * (focus.audioTotal ? (focus.audioWritten ?? 0) / focus.audioTotal : 0)
                : focus.platform === 'youtube'
                  ? PREP + partOf(focus) * (0.85 - PREP)
                  : FIND + partOf(focus) * (0.95 - FIND),
          phase: 'download', text: progressOf(focus), sub: paceText(focus, pace.current?.rate), platform: platformOf(focus.platform),
          title: focus.title, thumb: focus.thumb,
          // loader.to không báo trước: độ phân giải thật đo từ file khi tải xong.
          quality: focus.quality ?? (focus.platform === 'youtube' && !focus.photos ? 'Tối đa 1080p' : undefined), tags: tagsOf(focus),
        },
        buttons: [],
        hint: batchLeft ? `Kênh @${batchName}: còn ${batchLeft} video, giữ app mở` : 'Thoát app vẫn tải tiếp',
      };
    }
    if (lastBroken) {
      return {
        stage: {
          id: lastBroken.id, p: 0, phase: 'failed', text: lastBroken.error,
          platform: lastBroken.platform, title: lastBroken.title, thumb: lastBroken.thumb,
        },
        buttons: [{ label: 'Thử lại', run: () => enqueue(lastBroken.link, lastBroken.platform) }],
      };
    }
    if (note?.done && note.link) {
      const item = items.find((i) => i.link === note.link);
      const platform = platformOf(item?.platform);
      return {
        stage: {
          id: `done-${item?.id}`, p: 1, phase: 'done', text: 'Đã lưu rồi', sub: item && sizeOf(item), platform,
          title: item?.title, thumb: item?.thumb, quality: item?.quality, tags: item && tagsOf(item),
        },
        buttons: [
          { label: 'Mở Ảnh', run: () => void Linking.openURL('photos-redirect://').catch(() => {}) },
          { label: 'Tải lại', run: () => platform && enqueue(note.link!, platform) },
        ],
      };
    }
    const paste = [{ label: 'Dán link', run: () => void intake(undefined, true) }];
    if (note || troubled.length) {
      return {
        stage: { id: 'note', p: 0, phase: !note || note.bad ? 'failed' : 'idle', text: note?.text ?? 'Có video chưa xong, xem bên dưới.' },
        buttons: paste,
      };
    }
    // Vừa mở app, đang đọc link: cùng hình với lúc chờ để màn hình không chớp.
    return { stage: { id: 'note', p: 0, phase: 'idle', text: IDLE }, buttons: paste };
  })();

  const pcRows: Row[] = pc.filter((j) => j.id !== view.stage.id).map((j) => ({
    id: j.id, platform: 'youtube', title: j.info?.title ?? j.link, thumb: j.info?.thumb,
    status: j.status?.stage ?? 'Chờ máy tính tải', p: j.status?.p ?? 0, onRemove: () => dropPc(j.id),
  }));
  const busy = resolving || !!focus;
  // Chỉ giữ màn hình sáng khi đang tìm file, tải hay chuyển file (bản riêng giữ sáng suốt lúc mở).
  const awake = busy || chan?.phase === 'load' || chan?.phase === 'scan' || (!!lan.transfer && !lan.transfer.finished);
  useEffect(() => {
    if (!awake) return;
    activateKeepAwakeAsync('taivideo').catch(() => {});
    return () => void deactivateKeepAwake('taivideo').catch(() => {});
  }, [awake]);
  const waitingJobs = jobs.filter((j) => (j.audioFor ?? j.id) !== view.stage.id);
  const waitingRows: Row[] = [
    ...pcRows,
    ...waitingJobs.slice(0, ROWS_SHOWN).map((j) => ({
      id: j.id, platform: j.platform.id, title: j.title ?? j.link, thumb: j.thumb,
      status: 'Đang chờ tải', p: j === job ? step.p * FIND : 0, onRemove: () => closeJob(j.id),
    })),
    // Kênh nhiều video: chỉ vẽ vài chục dòng đầu, phần còn lại gộp một dòng.
    ...(waitingJobs.length > ROWS_SHOWN
      ? [{
          id: 'more', platform: 'tiktok', title: `Còn ${(waitingJobs.length - ROWS_SHOWN).toLocaleString('vi-VN')} video nữa`,
          status: `Khoảng ${minutes(waitingJobs.length * PER_VIDEO)}`, action: { label: 'Hủy hết', run: dropBatch },
        }]
      : []),
    ...items
      .filter((i) => i.state !== 'done' && i.id !== view.stage.id)
      .map((i): Row => ({
        id: i.id, platform: i.platform, title: i.title, thumb: i.thumb, quality: i.quality, status: statusOf(i),
        ...(isActive(i) ? { p: partOf(i) } : { tone: 'bad' as const }),
        action:
          i.state === 'failed'
            ? { label: 'Thử lại', run: () => retry(i) }
            : i.state === 'unsaved'
              ? { label: 'Lưu lại', run: () => VideoQueue?.retrySaves() }
              : i.state === 'needAudio'
                ? { label: 'Thêm tiếng', run: () => addSound(i) }
                : undefined,
        onRemove: () => VideoQueue?.remove(i.id),
      })),
    ...broken
      .filter((b) => b.id !== view.stage.id)
      .map((b): Row => ({
        id: b.id, platform: b.platform.id, title: b.title ?? b.link, thumb: b.thumb, status: b.error, tone: 'bad',
        action: { label: 'Thử lại', run: () => enqueue(b.link, b.platform) },
        onRemove: () => setBroken((old) => old.filter((o) => o.id !== b.id)),
      })),
  ];
  const savedRows: Row[] = items
    .filter((i) => i.state === 'done' && i.id !== view.stage.id && `done-${i.id}` !== view.stage.id)
    // Lúc bận chỉ hiện video xong trong lần mở này; lúc rảnh hiện cả các video gần đây.
    .filter((i) => !busy || (i.doneAt ?? 0) > started)
    .reverse()
    .map((i): Row => ({
        id: i.id, platform: i.platform, title: i.title, thumb: i.thumb, quality: i.quality,
        status: savedText(i), tone: 'good',
        action: { label: 'Xem', run: () => void Linking.openURL('photos-redirect://').catch(() => {}) },
        onRemove: () => VideoQueue?.remove(i.id),
      }));

  const pageOpen = showPage && !!job && !inline;
  const open = !!job && (job.ready || job.platform.id !== 'tiktok');
  const script = useMemo(() => (job && source ? pageScript(source, job.link) : ''), [job?.link, source]);

  const page = open && job && source && source.kind !== 'direct' && (
    <WebView
      ref={web}
      key={`${job.id}-${job.index}`}
      style={[styles.page, inline && styles.clear]}
      containerStyle={inline && styles.clear}
      scrollEnabled={!inline}
      textInteractionEnabled={!inline}
      allowsLinkPreview={!inline}
      source={{ uri: source.url }}
      injectedJavaScriptBeforeContentLoaded={script}
      onMessage={(e) => onMessage(job, e.nativeEvent.data)}
      onFileDownload={(e) => {
        // Trang tự bấm có thể mở thẳng file thay vì dùng nút tải.
        if (source.kind === 'manual') onFile(job, { t: 'url', url: e.nativeEvent.downloadUrl, ua: agent.current });
      }}
      onError={(e) => nextSource(job, e.nativeEvent.description)}
      setSupportMultipleWindows={false}
      allowsBackForwardNavigationGestures={!inline}
    />
  );
  // Cùng một chỗ cho cả ba bước: mở trang, hai nút của trang, đang tải. Màn hình không nhảy.
  const chanPage = chan && (
    <View style={styles.ghost} pointerEvents="none">
      <WebView
        ref={chanWeb}
        key={chan.id}
        source={{ uri: channelUrl(chan.user) }}
        userAgent={AGENT}
        injectedJavaScript={channelScript(chan.user)}
        onMessage={(e) => onChan(chan.id, e.nativeEvent.data)}
        onError={() => setChan((c) => c && c.id === chan.id ? { ...c, phase: 'error', error: 'Không mở được TikTok. Kiểm tra mạng rồi thử lại.' } : c)}
        mediaPlaybackRequiresUserAction
        setSupportMultipleWindows={false}
      />
    </View>
  );
  const count = chan?.info?.count ?? 0;
  const slot =
    chan?.phase === 'choose' ? (
      <View style={styles.choices}>
        <Button strong label="10 video mới nhất" onPress={() => choose('new')} />
        <Button label="10 video nhiều view nhất" onPress={() => choose('top')} />
        <Button label={`Tải hết ${count.toLocaleString('vi-VN')} video`} onPress={() => choose('all')} />
        <Pressable accessibilityRole="button" onPress={() => setChan(null)} style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
          <Text style={styles.laterText}>Bỏ qua</Text>
        </Pressable>
      </View>
    ) : chan?.phase === 'scan' || chan?.phase === 'load' ? (
      <View style={styles.slot}>
        <View style={styles.tap}>
          <Text style={[styles.pill, styles.pillText]}>{chan.phase === 'load' ? 'Đang mở kênh…' : 'Đang quét kênh…'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Dừng" onPress={() => setChan(null)} style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
          <Text style={styles.skipText}>✕</Text>
        </Pressable>
      </View>
    ) : chan ? undefined
    : job?.ask && view.stage.id === job.id && view.stage.phase === 'choose' ? (
      <View style={styles.choices}>
        <Button strong label={`${heightLabel(job.lite!.files[0].side)} · tải ngay`} onPress={() => onLite(job, job.lite!)} />
        <Button
          look={job.platform}
          label="1080p · chờ khoảng 1 phút"
          onPress={() => setJobs((old) => old.map((j) => (j.id === job.id ? { ...j, ask: false, index: j.index + 1 } : j)))}
        />
        <Pressable accessibilityRole="button" onPress={() => closeJob(job.id)} style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
          <Text style={styles.laterText}>Bỏ qua</Text>
        </Pressable>
      </View>
    )
    : job && inline ? (
      <View style={styles.slot}>
        <View style={styles.tap}>
          {!gate && <Text style={[styles.pill, styles.pillText]}>Đang mở…</Text>}
          <View style={[StyleSheet.absoluteFill, !gate && styles.hidden]} pointerEvents={gate ? 'auto' : 'none'}>{page}</View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bỏ qua video này"
          onPress={() => closeJob(job.id)}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
        >
          <Text style={styles.skipText}>✕</Text>
        </Pressable>
      </View>
    ) : focus?.platform === 'youtube' && view.stage.id === focus.id ? (
      <View style={styles.slot}>
        <View style={styles.tap}>
          <Text style={[styles.pill, styles.pillText]}>{focus.state === 'saving' ? 'Đang lưu vào Ảnh…' : 'Đang tải về iPhone…'}</Text>
        </View>
      </View>
    ) : undefined;

  return (
    <View style={styles.screen}>
      <StatusBar style={pageOpen ? 'dark' : 'light'} />
      {chanPage}
      {page && !inline && (
        <View style={StyleSheet.absoluteFill} pointerEvents={pageOpen ? 'auto' : 'none'}>
          <View style={styles.top}>
            <Text style={styles.notice}>
              {job.audioFor
                ? 'Video này chỉ có hình. Bấm tải thêm file âm thanh (M4A hoặc MP3), app sẽ tự ghép vào.'
                : loader
                  ? 'Trang tải vừa đổi giao diện. Link đã dán sẵn nếu trang cho phép: bạn bấm tải ngay tại đây.'
                  : 'Trang này cần bạn tự xác minh. Link đã dán sẵn: bấm tải, rồi chọn chất lượng video.'}
            </Text>
            <Pressable accessibilityRole="button" style={styles.close} onPress={() => nextSource(job, 'Bạn đã đóng trang tải.')}>
              <Text style={styles.closeText}>Đóng</Text>
            </Pressable>
          </View>
          {page}
        </View>
      )}
      {!pageOpen && (
        <Screen
          {...view}
          slot={slot}
          onPick={(i) => {
            if (pcJob?.info && pcStep === 'choose') return patchPc(pcJob.id, { height: pcJob.info.heights[i] });
            setOptions(undefined);
            web.current?.injectJavaScript(pickScript(i));
          }}
          bar={{
            lan,
            onSend: sendFiles,
            onCancel: () => VideoQueue?.lanCancel(),
            onName: (n) => VideoQueue?.lanSetName(n),
          }}
          rowsTitle={busy ? 'Hàng chờ' : 'Gần đây'}
          rows={[...waitingRows, ...savedRows]}
        />
      )}
      <EdgeHold top={0} bottom={0} icon={<TvIcon />} onDone={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  page: { flex: 1 },
  clear: { backgroundColor: 'transparent' },
  hidden: { opacity: 0 },
  ghost: { position: 'absolute', left: 0, top: 0, width: 2, height: 2, opacity: 0 },
  choices: { width: 310, alignSelf: 'center', gap: 10, marginTop: 16 },
  later: { height: 40, alignItems: 'center', justifyContent: 'center' },
  laterText: { color: '#FFFFFFC8', fontSize: 15, fontWeight: '600' },
  slot: { flexDirection: 'row', alignSelf: 'center', width: 310, height: 54, gap: 10, marginTop: 18 },
  tap: { flex: 1 },
  pill: {
    height: 54, lineHeight: 52, borderRadius: 27, overflow: 'hidden', textAlign: 'center',
    backgroundColor: '#FFFFFF2B', borderWidth: 1, borderColor: '#FFFFFF55',
  },
  pillText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  skip: {
    width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF2B', borderWidth: 1, borderColor: '#FFFFFF55',
  },
  skipText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  pressed: { opacity: 0.6 },
  top: { flexDirection: 'row', alignItems: 'center', paddingTop: 58, paddingBottom: 8, paddingLeft: 20, backgroundColor: '#fff' }, // 4.10.2: chữ đen trên nền đen
  notice: { flex: 1, color: '#14171C', fontSize: 15, lineHeight: 21 },
  close: { minHeight: 44, paddingHorizontal: 18, justifyContent: 'center' },
  closeText: { color: '#C2261B', fontSize: 16, fontWeight: '700' },
});

export const TvIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24">
    <SvgRect x={3} y={5} width={18} height={12} rx={2.5} stroke="#fff" strokeWidth={2} fill="none" />
    <SvgPath d="M8 21h8" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
  </Svg>
);
