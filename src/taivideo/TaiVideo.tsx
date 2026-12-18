import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import * as MediaLibrary from 'expo-media-library/legacy';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';
import { WebView } from 'react-native-webview';
import { EdgeHold } from '../edgehold';
import { File } from 'expo-file-system';
import { onSend, onShared, sendDir, takeSend, takeShared } from './inbox';
import Svg, { Path as SvgPath, Rect as SvgRect } from 'react-native-svg';

import { AGENT, readPost, type Post } from './caption';
import { pageScript, pickScript, type Option, type PageMessage } from './inject';
import { heightLabel, useLan, ytFile, ytInfo, ytStart, ytStatus, type LanState, type YtInfo, type YtStatus } from './lan';
import { findLink, platformOf, type Platform } from './platforms';
import { isActive, partOf, readItems, statusOf, VideoQueue, type QueueItem } from './queue';
import type { Row } from './QueueList';
import { Screen, type ScreenProps } from './Screen';
import type { Phase } from './Stage';

const PAGE_TIMEOUT = 60_000;
const POST_TIMEOUT = 6_000;
const START_TIMEOUT = 4_000;
/** Phần của thanh tiến trình dành cho lúc tìm link, còn lại là lúc tải file. */
const FIND = 0.25;
const CUT_OFF = 'Bị ngắt giữa chừng.';
const started = Date.now();
/** Tên dùng khi trang tải không cho biết caption của bài đăng. */
const plainName = (platform: string) => {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `Video ${platform} ${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`;
};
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
};
type Note = { text: string; link?: string; done?: boolean; idle?: boolean };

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


const progressOf = (i: QueueItem) => {
  const text = statusOf(i);
  const what = i.photos ? 'Đang tải ảnh' : 'Đang tải video';
  if (i.written === 0) return what;
  return text.startsWith('Đang') ? text : `${what}  ${text}`;
};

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

// 4.4: app Tải Video 1.7 gộp vào Xem Tivi, giữ nguyên tính năng và giao diện. Mở từ ngăn ứng dụng, từ menu giữ biểu tượng
// Xem Tivi trên màn hình chính, hoặc bằng link xemtivi://taivideo?url=... (Phím tắt "Tải Video" trong bảng Chia sẻ).
// Về Tivi: vuốt mép trái giữ 1 giây như Trình duyệt.
export function TaiVideo({ onBack }: { onBack: () => void }) {
  useKeepAwake();
  const [items, setItems] = useState<QueueItem[]>(readItems);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [step, setStep] = useState({ p: 0, text: 'Đang tải video' });
  const [options, setOptions] = useState<Option[]>();
  const [showPage, setShowPage] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [broken, setBroken] = useState<(Job & { error: string })[]>([]); // link không tìm được video
  const [party, setParty] = useState<QueueItem | null>(null); // video vừa lưu xong, đang ăn mừng
  const [pc, setPc] = useState<PcJob[]>([]);
  const lan = useLan();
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

  const enqueue = useCallback((link: string, platform: Platform, index = 0, audioFor?: string, noPc = false) => {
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
        : [...old, { id: newId(), link, platform, index, count: 0, audioFor }],
    );
  }, []);

  const intake = useCallback(async (shared?: string) => {
    if (shared !== undefined) sharedAt.current = Date.now();
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) {
        return setNote({ text: 'App chưa được phép lưu vào Ảnh.\nBật trong Cài đặt > Xem Tivi > Ảnh, rồi mở lại app.' });
      }
      await untilActive();
      if (shared === undefined) {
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
              ? { text: 'Copy link video rồi mở app,\nhoặc bấm Chia sẻ rồi chọn phím tắt Tải Video.', idle: true }
              : { text: 'Nội dung vừa chia sẻ không có link video nào app hỗ trợ.' },
          );
        }
        return;
      }
      const { link, platform } = found;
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
      setNote({ text: e instanceof Error ? e.message : String(e) });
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
        intake(); // có thể người dùng vừa copy link khác
      }
    });
    return () => {
      changes?.remove();
      links.remove();
      sub.remove();
    };
  }, [intake]);

  // ---- Tìm file video trong trang tải, từng link một ----

  useEffect(() => {
    setStep({ p: 0.05, text: 'Đang tải video' });
    setOptions(undefined);
    setShowPage(false);
  }, [job?.id, job?.index]);

  const resolving = jobs.length > 0 || pc.length > 0;
  useEffect(() => {
    // Người dùng thoát app sớm thì iOS vẫn cho khoảng 30 giây để tìm xong link.
    if (!resolving) return;
    VideoQueue?.beginGrace();
    return () => VideoQueue?.endGrace();
  }, [resolving]);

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

  const nextSource = useCallback((from: Job, reason: string) => {
    const at = state.current.jobs[0];
    if (!at || at.id !== from.id || at.index !== from.index) return;
    if (!from.audioFor && from.index + 1 < from.platform.sources.length) {
      setJobs((old) => old.map((j) => (j.id === from.id ? { ...j, index: from.index + 1 } : j)));
      return;
    }
    if (!from.audioFor) {
      setBroken((old) => [...old, { ...at, error: reason }]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    setJobs((old) => old.filter((j) => j.id !== from.id));
  }, []);

  const onFile = useCallback(
    (from: Job, m: Extract<PageMessage, { t: 'url' }>) => {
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
        title: at.title?.trim() || plainName(at.platform.name),
        thumb: at.thumb,
        quality: m.quality,
        url: m.url,
        userAgent: m.ua,
        referer: at.platform.sources[at.index].url,
        fallbacks: m.fallbacks,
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
      } else if (m.t === 'choose') {
        if (AppState.currentState === 'background') {
          // Không có ai để chọn: lấy bản cao nhất đang có.
          web.current?.injectJavaScript(pickScript(0));
        } else {
          setOptions(m.options);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        }
      } else if (m.t === 'url') onFile(from, m);
      else if (m.t === 'error') nextSource(from, m.text);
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
    if (!job || showPage || options) return;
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

  // Video vừa lưu xong trong lúc đang mở app: ăn mừng một chút.
  const finished = useRef(new Set(items.filter((i) => i.state === 'done').map((i) => i.id)));
  useEffect(() => {
    for (const item of items) {
      if (item.state !== 'done' || finished.current.has(item.id)) continue;
      finished.current.add(item.id);
      if ((item.doneAt ?? 0) < activeSince.current) continue;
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
      if (!live || !from) return;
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

  // ---- Vẽ ----

  // Màn hình chính theo một video cho tới khi xong, video khác nằm ở hàng chờ bên dưới.
  const focus = items.find(isActive);
  const lastBroken = broken[broken.length - 1];
  const troubled = items.filter((i) => i.state === 'failed' || i.state === 'unsaved' || i.state === 'needAudio');
  const view: Pick<ScreenProps, 'stage' | 'options' | 'buttons' | 'hint'> = (() => {
    if (party) {
      return {
        stage: {
          id: party.id, p: 1, phase: 'done' as Phase, text: statusOf(party), platform: platformOf(party.platform),
          title: party.title, thumb: party.thumb, quality: party.quality,
        },
        buttons: [],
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
          text: options ? 'Video này không có bản 1080p.\nBạn muốn tải bản nào?' : 'Đang tải video',
          platform: job.platform, title: job.title, thumb: job.thumb,
        },
        options,
        buttons: [],
        hint: cameFrom.current && !options ? `Nhận link xong sẽ quay lại ${cameFrom.current.name}.` : undefined,
      };
    }
    if (focus) {
      return {
        stage: {
          id: focus.id,
          p: focus.state === 'saving' ? 0.97 : FIND + partOf(focus) * (0.95 - FIND),
          phase: 'download', text: progressOf(focus), platform: platformOf(focus.platform),
          title: focus.title, thumb: focus.thumb, quality: focus.quality,
        },
        buttons: [],
        hint: 'Bạn có thể thoát app, video vẫn tải tiếp.',
      };
    }
    if (lastBroken) {
      return {
        stage: {
          id: lastBroken.id, p: 0, phase: 'failed', text: `Chưa tải được video.\n${lastBroken.error}`,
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
          id: `done-${item?.id}`, p: 1, phase: 'done', text: note.text, platform,
          title: item?.title, thumb: item?.thumb, quality: item?.quality,
        },
        buttons: [
          { label: 'Mở Ảnh', run: () => void Linking.openURL('photos-redirect://').catch(() => {}) },
          { label: 'Tải lại', run: () => platform && enqueue(note.link!, platform) },
        ],
      };
    }
    if (note?.idle && !troubled.length) {
      return { stage: { id: 'idle', p: 0, phase: 'idle', text: note.text }, buttons: [] };
    }
    if (note || troubled.length) {
      return {
        stage: { id: 'note', p: 0, phase: 'failed', text: note?.text ?? 'Có video chưa xong, xem bên dưới.' },
        buttons: note ? [{ label: 'Đọc lại link', run: () => { setNote(null); intake(); } }] : [],
      };
    }
    return { stage: { id: 'start', p: 0, phase: 'prepare', text: step.text }, buttons: [] };
  })();

  const busy = resolving || !!focus;
  const pcRows: Row[] = pc.filter((j) => j.id !== view.stage.id).map((j) => ({
    id: j.id, platform: 'youtube', title: j.info?.title ?? j.link, thumb: j.info?.thumb,
    status: j.status?.stage ?? 'Chờ máy tính tải', p: j.status?.p ?? 0, onRemove: () => dropPc(j.id),
  }));
  const rows: Row[] = [
    ...pcRows,
    ...jobs.filter((j) => (j.audioFor ?? j.id) !== view.stage.id).map((j) => ({
      id: j.id, platform: j.platform.id, title: j.title ?? j.link, thumb: j.thumb,
      status: 'Đang chờ tải', p: j === job ? step.p * FIND : 0, onRemove: () => closeJob(j.id),
    })),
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
    // Lúc bận chỉ hiện video xong trong lần mở này; lúc rảnh hiện cả các video gần đây.
    ...items
      .filter((i) => i.state === 'done' && i.id !== view.stage.id && `done-${i.id}` !== view.stage.id)
      .filter((i) => !busy || (i.doneAt ?? 0) > started)
      .reverse()
      .map((i): Row => ({
        id: i.id, platform: i.platform, title: i.title, thumb: i.thumb, quality: i.quality,
        status: statusOf(i), tone: 'good', onRemove: () => VideoQueue?.remove(i.id),
      })),
  ];

  const pageOpen = showPage && !!job;
  const open = !!job && (job.ready || job.platform.id !== 'tiktok');
  const script = useMemo(() => (job && source ? pageScript(source, job.link) : ''), [job?.link, source]);

  return (
    <View style={styles.screen}>
      <StatusBar style={pageOpen ? 'dark' : 'light'} />
      {open && job && source && (
        <View style={StyleSheet.absoluteFill} pointerEvents={pageOpen ? 'auto' : 'none'}>
          <View style={styles.top}>
            <Text style={styles.notice}>
              {job.audioFor
                ? 'Video này chỉ có hình. Bấm tải thêm file âm thanh (M4A hoặc MP3), app sẽ tự ghép vào.'
                : job.platform.id === 'youtube'
                  ? 'Trang này cần bạn tự xác minh. Link đã dán sẵn: bấm tải, rồi chọn bản MP4 cao nhất.'
                  : 'Trang này cần bạn tự xác minh. Link đã dán sẵn: bấm tải, rồi chọn chất lượng video.'}
            </Text>
            <Pressable accessibilityRole="button" style={styles.close} onPress={() => nextSource(job, 'Bạn đã đóng trang tải.')}>
              <Text style={styles.closeText}>Đóng</Text>
            </Pressable>
          </View>
          <WebView
            ref={web}
            key={`${job.id}-${job.index}`}
            style={styles.page}
            source={{ uri: source.url }}
            injectedJavaScriptBeforeContentLoaded={script}
            onMessage={(e) => onMessage(job, e.nativeEvent.data)}
            onFileDownload={(e) => {
              // Trang tự bấm có thể mở thẳng file thay vì dùng nút tải.
              if (source.kind === 'manual') onFile(job, { t: 'url', url: e.nativeEvent.downloadUrl, ua: agent.current });
            }}
            onError={(e) => nextSource(job, e.nativeEvent.description)}
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures={false}
          />
        </View>
      )}
      {!pageOpen && (
        <Screen
          {...view}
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
          rows={rows}
        />
      )}
      <EdgeHold top={0} bottom={0} icon={<TvIcon />} onDone={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  page: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingTop: 58, paddingBottom: 8, paddingLeft: 20 },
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
