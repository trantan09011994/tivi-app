import { useVideoPlayer, VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing } from 'react-native';
import type { WebView } from 'react-native-webview';
import { chosen, getSources, isWeak, noteStall, Source } from './api';
import { prefs } from './prefs';
import { byId, Channel, hasStream, isReplay } from './channels';
import { heal } from './fix';

export type Phase = 'off' | 'loading' | 'ok' | 'dead';
// Trang đài được nạp ngầm (op = 0) và chỉ hiện khi hình trong trang đã chạy thật.
export type Page = { key: number; ch: Channel; url: string; op: Animated.Value };
export type Ad = { left: number; total: number; skip: number; wait: number };
// Đồng hồ quảng cáo đổi liên tục nên để riêng, chỉ con chip vẽ lại chứ không phải cả app.
export class AdClock {
  now: Ad | null = null;
  subs = new Set<() => void>();
  set(a: Ad | null) {
    this.now = a;
    this.subs.forEach((f) => f());
  }
  listen = (f: () => void) => {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  };
  get = () => this.now;
}
const PAGE_WAIT = 15e3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FADE = 380;
// Khung không có tiếng lúc xem 2 kênh chỉ lấy tới mức này.
const LOW = 480;
const setup = (p: VideoPlayer) => {
  p.muted = true;
  p.keepScreenOnWhilePlaying = true;
  p.staysActiveInBackground = false; // bản 6s: thoát app là tắt tiếng (23/12/2026); chỉ cửa sổ nhỏ tự bấm mới phát tiếp
};

// Hai trình phát: kênh/nguồn mới nạp ở trình phát đang ẩn, có hình rồi mới mờ chéo sang.
// App có hai bộ như vậy cho chế độ xem 2 kênh; bộ không có tiếng (quiet) tự im và nghỉ khi ra ngoài app.
export function useEngine(first: string, idle = false) {
  const a = useVideoPlayer(null, setup);
  const b = useVideoPlayer(null, setup);
  const players = useRef([a, b]);
  players.current = [a, b];
  const op = useRef([new Animated.Value(0), new Animated.Value(0)]).current;

  const [ch, setCh] = useState<Channel>(() => byId(first));
  const [front, setFront] = useState(0);
  const [phase, setPhase] = useState<Phase>(idle ? 'off' : 'loading');
  const [pages, setPages] = useState<Page[]>([]);
  const [web, setWeb] = useState(0); // khoá của trang đang hiện, 0 là đang xem luồng thẳng
  const [cinema, setCinema] = useState(false); // hình của trang đã đầy khung
  const [ad, setAdOn] = useState(false); // đang có quảng cáo
  const [res, setRes] = useState(0); // độ phân giải video trang đài đang phát
  useEffect(() => setRes(0), [web, ch]);
  const [pipSay, setPipSay] = useState(''); // kết quả lần bấm cửa sổ nhỏ trong trang đài
  const [halt, setHaltOn] = useState(false); // video trong trang đài đang đứng (iPhone dừng khi ra nền...)
  const setHalt = (h: boolean) => {
    r.halt = h ? r.halt || Date.now() : 0;
    setHaltOn(h);
  };
  const adClock = useRef<AdClock>(null as unknown as AdClock);
  adClock.current ??= new AdClock();
  const setAd = (a: Ad | null) => {
    adClock.current.set(a);
    setAdOn(!!a);
  };
  const refs = useRef<Record<number, WebView<object> | null>>({}).current;
  const [sources, setSources] = useState<Source[]>([]);
  const [idx, setIdx] = useState(0);
  const [trying, setTrying] = useState(0);
  const [health, setHealth] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(false);
  const [retryIn, setRetryIn] = useState(0);

  const token = useRef(0);
  const fading = useRef<ReturnType<typeof setInterval> | null>(null);
  const fadeFrom = useRef<number | null>(null); // trình phát đang nhỏ dần trong lần mờ chéo đang chạy
  const soundT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined); // hẹn bật/tắt tiếng trang đài giữa lúc mờ chéo
  const lastTune = useRef(0);
  const wantSound = useRef(() => {}); // khung đang im mà người xem bật tiếng ngay trong trang
  const lvlT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined); // hẹn đổi mức hình khi chuyển tiếng giữa 2 khung
  const srcs = useRef<Source[]>([]); // nguồn của kênh đang xem
  const small = useRef(false); // đang phát trong cửa sổ nhỏ
  const away = () => AppState.currentState === 'background' && !small.current;
  const r = useRef({ ch, front: 0, idx: 0, muted: false, web: 0, shown: false, pages: [] as Page[], key: 0, on: {} as Record<number, (ok: boolean) => void>, full: {} as Record<number, boolean>, phase: (idle ? 'off' : 'loading') as Phase, quiet: idle, low: false, move: Date.now(), last: -1, revived: 0, good: {} as Record<string, { i: number; at: number }>, bad: {} as Record<string, number>, host: '', halt: 0, kick: 0, gone: false, back: 0, auto: '', hints: 0, weak: false, late: false }).current;
  const phaseTo = (p: Phase) => setPhase((r.phase = p));
  const mute = () => r.muted || r.quiet;

  const probe = useCallback(async (url: string, tk: number, wait: number) => {
    const slot = r.front === 0 ? 1 : 0;
    const p = players.current[slot];
    // Đang mờ chéo dở mà đổi tiếp: chờ tiếng kênh cũ nhỏ hết (tối đa 0,38 giây) rồi mới dùng lại trình phát của nó.
    // 3.1: trước đây cắt ngang (tiếng đang 60% tắt phụt, kênh đang hiện nhảy lên 100%), nghe giựt một cái.
    for (const until = Date.now() + FADE + 60; fading.current && Date.now() < until; ) await sleep(30);
    if (tk !== token.current) return -1;
    if (fading.current) {
      clearInterval(fading.current);
      fading.current = null;
      if (fadeFrom.current != null && fadeFrom.current !== r.front) players.current[fadeFrom.current].muted = true;
      if (!r.web) players.current[r.front].volume = 1;
    }
    op[r.front].stopAnimation();
    if (r.shown && !r.web) op[r.front].setValue(1);
    op[slot].setValue(0);
    p.muted = true;
    const end = Date.now() + wait;
    try {
      await Promise.race([p.replaceAsync({ uri: url, contentType: 'hls' }), sleep(wait)]);
      if (tk !== token.current) return -1;
      p.play();
      const t0 = Date.now();
      let last = p.currentTime;
      let moves = 0;
      let ticks = 0;
      while (Date.now() < end) {
        await sleep(120);
        if (tk !== token.current) return -1;
        // Vài trăm ms đầu trạng thái có thể còn là lỗi của link cũ.
        if (p.status === 'error' && Date.now() - t0 > 500) return -1;
        if (++ticks % 8 === 0 && !moves) p.play(); // nhắc lại nếu lệnh phát đầu bị ngắt lúc nạp
        const t = p.currentTime;
        if (p.status === 'readyToPlay' && t !== last && ++moves >= 2) return slot;
        last = t;
      }
    } catch {}
    return -1;
  }, []);

  // Tiếng kênh cũ nhỏ dần trong lúc tiếng kênh mới lớn dần, không có khoảng lặng.
  const fadeAudio = useCallback((from: number | null, to: number | null) => {
    if (fading.current) clearInterval(fading.current);
    const pa = from == null ? null : players.current[from];
    const pb = to == null ? null : players.current[to];
    const v0 = pa && !pa.muted ? pa.volume : 0;
    // Kênh mới đang có tiếng dở (lần mờ trước bị ngắt) thì lớn tiếp từ mức đó, không tụt về 0.
    const b0 = pb && !pb.muted ? pb.volume : 0;
    if (pb) {
      pb.volume = b0;
      pb.muted = mute();
    }
    fadeFrom.current = from;
    // Tiến theo thời gian nhưng mỗi nhịp tối đa 45 ms: máy khựng (đang mở trang mới) thì tiếng vẫn đổi đều, không nhảy bậc.
    let k = 0;
    let t = Date.now();
    const step = () => {
      const now = Date.now();
      k = Math.min(1, k + Math.min(now - t, 45) / FADE);
      t = now;
      if (pb) pb.volume = b0 + (1 - b0) * Math.sin((k * Math.PI) / 2);
      if (pa) pa.volume = v0 * Math.cos((k * Math.PI) / 2);
      if (k < 1) return;
      if (pa) pa.muted = true;
      fadeFrom.current = null;
      if (fading.current) clearInterval(fading.current);
      fading.current = null;
    };
    fading.current = setInterval(step, 30);
    step();
  }, []);

  const js = (key: number, code: string) => refs[key]?.injectJavaScript(`${code};true;`);
  const keep = (list: Page[]) => {
    r.pages = list;
    for (const k of Object.keys(r.full)) if (!list.some((p) => p.key === +k)) delete r.full[+k];
    setPages(list);
  };

  // Nạp trang đài phía dưới, kênh cũ vẫn phát bình thường. Trả về true khi hình trong trang đã chạy.
  const openPage = useCallback(async (next: Channel, url: string, tk: number) => {
    const page: Page = { key: ++r.key, ch: next, url, op: new Animated.Value(0) };
    keep([...r.pages.filter((p) => p.key === r.web), page]);
    const ok = await Promise.race([new Promise<boolean>((res) => (r.on[page.key] = res)), sleep(next.group === 'DP' ? 2 * PAGE_WAIT : PAGE_WAIT).then(() => true)]);
    delete r.on[page.key];
    if (tk !== token.current) return false;
    if (!ok) {
      keep(r.pages.filter((p) => p.key !== page.key));
      return false;
    }
    const old = r.front;
    const was = r.web;
    r.web = page.key;
    r.shown = true;
    setWeb(page.key);
    setAd(null);
    setHalt(false);
    setCinema(!!r.full[page.key]);
    // Trang đài không chỉnh được âm lượng (iPhone chỉ cho bật/tắt): tiếng kênh cũ nhỏ dần, tới giữa chừng mới bật tiếng trang,
    // khỏi hai tiếng chồng nhau lúc đầu (3.1). Trang sang trang thì đổi ngay như cũ.
    clearTimeout(soundT.current);
    if (was) {
      js(was, 'window.__xtSound&&__xtSound(false)');
      js(page.key, `window.__xtSound&&__xtSound(${!mute()})`);
    } else {
      fadeAudio(old, null);
      soundT.current = setTimeout(() => r.web === page.key && js(page.key, `window.__xtSound&&__xtSound(${!mute()})`), FADE / 2);
    }
    Animated.timing(page.op, { toValue: 1, duration: FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      if (r.web !== page.key) return;
      keep(r.pages.filter((p) => p.key >= page.key));
      // Trình phát có thể đã được dùng để nạp kênh kế tiếp thì không đụng vào.
      if (tk !== token.current) return;
      players.current[old].pause();
      op[old].setValue(0);
      players.current[old].replaceAsync(null).catch(() => {});
    });
    return true;
  }, []);

  // Tin từ trang đài.
  const pageSays = useCallback((key: number, m: string) => {
    if (m === 'cinema' || m === 'page') {
      r.full[key] = m === 'cinema';
      if (m === 'cinema') r.on[key]?.(true);
      if (key === r.web) {
        setCinema(m === 'cinema');
        js(key, `window.__xtSound&&__xtSound(${!mute()})`);
      }
    } else if (m.startsWith('res:')) {
      if (key === r.web) setRes(Number(m.slice(4)) || 0);
    } else if (m === 'tieng:1' || m === 'tieng:0') {
      // Người xem bấm loa ngay trong trình phát YouTube: nút loa của app đổi theo; khung đang im thì nhận tiếng.
      if (key !== r.web) return;
      const on = m === 'tieng:1';
      if (r.quiet) return void (on && wantSound.current());
      r.muted = !on;
      setMuted(!on);
    } else if (m.startsWith('pipauto:')) {
      // Kết quả tự mở cửa sổ nhỏ lúc rời app (kênh trang đài): không được thì lúc quay lại nhắc dùng nút Cửa sổ nhỏ.
      if (key === r.web && AppState.currentState !== 'active') r.auto = m.slice(8);
    } else if (m.startsWith('pip:')) {
      if (key === r.web) setPipSay(m.slice(4) + '@' + Date.now());
    } else if (m === 'run:0' || m === 'run:1') {
      if (key === r.web) setHalt(m === 'run:0');
    } else if (key === r.web && m.startsWith('ad:')) {
      const [left, total, skip] = m.slice(3).split(':').map(Number);
      const a = adClock.current.now;
      setAd(m === 'ad:off' ? null : { left, total, skip, wait: Math.max(skip, a && a.total === total ? a.wait : 0) });
    }
  }, []);

  const show = useCallback((slot: number, tk: number) => {
    const old = r.front;
    const page = r.pages.find((p) => p.key === r.web);
    r.front = slot;
    r.shown = true;
    r.web = 0;
    r.move = Date.now();
    r.last = -1;
    setFront(slot);
    setAd(null);
    setHalt(false);
    fadeAudio(old, slot);
    if (page) {
      // Hình mới nằm sẵn bên dưới, trang đài mờ dần đi; tiếng trang tắt khi tiếng kênh mới đã lên nửa chừng.
      clearTimeout(soundT.current);
      soundT.current = setTimeout(() => js(page.key, 'window.__xtSound&&__xtSound(false)'), FADE / 2);
      op[old].setValue(0);
      op[slot].setValue(1);
      Animated.timing(page.op, { toValue: 0, duration: FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
        if (r.web === page.key) return;
        keep(r.pages.filter((p) => p.key > page.key));
        if (tk === token.current) setWeb(0);
      });
    } else keep([]);
    Animated.timing(op[slot], { toValue: 1, duration: FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      if (tk !== token.current) return;
      if (!page) setWeb(0);
      op[old].setValue(0);
      players.current[old].muted = true;
      players.current[old].pause();
      players.current[old].replaceAsync(null).catch(() => {});
    });
  }, []);

  const tune = useCallback(async (next: Channel, opt: { pick?: number; skip?: number; fresh?: boolean; page?: boolean; healed?: boolean; stream?: boolean } = {}): Promise<void> => {
    // Đã thoát app: không mở gì thêm (mở là có tiếng), quay lại app mới mở.
    if (away()) {
      ++token.current;
      r.ch = next;
      setCh(next);
      phaseTo('loading');
      return void (r.late = true);
    }
    r.late = false;
    const tk = ++token.current;
    r.weak = !prefs().view && isWeak();
    const asleep = r.phase === 'off';
    const changed = next.id !== r.ch.id;
    const rapid = Date.now() - lastTune.current < 500;
    lastTune.current = Date.now();
    r.ch = next;
    setCh(next);
    setRetryIn(0);
    phaseTo('loading');
    if (changed || asleep) {
      setSources([]);
      setHealth({});
      setTrying(0);
    }
    // Bấm đổi kênh liên tục: chờ người xem dừng tay rồi mới nạp, khỏi nạp thừa.
    if (rapid) {
      await sleep(220);
      if (tk !== token.current) return;
    }
    const list = await getSources(next, opt.fresh).catch((): Source[] => [{ kind: 'web', url: next.web, q: 'Trang đài', host: '' }]);
    if (tk !== token.current) return;
    setSources((srcs.current = list));
    const n = list.length - 1; // nguồn cuối luôn là trang đài
    const good = r.good[next.id];
    const from = opt.pick ?? (opt.skip != null ? opt.skip + 1 : good && Date.now() - good.at < 30 * 60e3 ? good.i : 0);
    const order: number[] = [];
    // Kênh ưu tiên trang đài (THVL1 1080p, người xem chọn 16/12/2026): mở trang trước, trang lỗi thì về luồng thẳng.
    const pageFirst = !!next.pageFirst && n > 0 && opt.pick == null && opt.skip == null && !opt.page && !opt.stream;
    if (opt.page || !n || pageFirst) order.push(n);
    else {
      for (let k = 0; k < n; k++) order.push((from + k) % n);
      // Nguồn vừa đứng hình trong 10 phút qua thì để sau cùng, khỏi nhảy qua nhảy lại giữa hai nguồn hỏng.
      const bad = (i: number) => +(opt.pick !== i && Date.now() - (r.bad[next.id + list[i].host] ?? 0) < 600e3);
      order.sort((x, y) => bad(x) - bad(y));
      order.push(n);
    }
    for (const i of order) {
      setTrying(i);
      const s = list[i];
      if (s.kind === 'web') {
        // Mọi luồng đều trượt bằng link cũ: xin link mới thử thêm một vòng.
        if (n && !opt.page && !opt.fresh && !pageFirst) return tune(next, { fresh: true, pick: 0 });
        // Kênh có luồng thẳng thì không tự nhảy sang trang đài; người xem vẫn chọn được trong bảng nguồn.
        // Trước khi báo lỗi: âm thầm cố sửa link (bảng sửa link chung, link gốc, trang của đài), sửa được thì mở lại, hình cũ vẫn giữ.
        if (hasStream(next) && !opt.page && !pageFirst) {
          if (!opt.healed && (await heal(next))) {
            if (tk !== token.current) return;
            return tune(next, { fresh: true, pick: 0, healed: true });
          }
          if (tk !== token.current) return;
          return fail(Math.max(0, i - 1));
        }
        const ok = await openPage(next, s.url, tk);
        if (tk !== token.current) return;
        r.idx = i;
        setIdx(i);
        if (ok) return phaseTo('ok');
        if (pageFirst) return tune(next, { stream: true, pick: 0 });
        return fail(i);
      }
      const light = r.quiet;
      const slot = await probe(chosen(s, light ? LOW : 0).url, tk, next.group === 'DP' ? 14e3 : 8000);
      if (tk !== token.current) return;
      setHealth((h) => ({ ...h, [i]: slot >= 0 }));
      if (slot < 0) continue;
      r.low = light;
      r.good[next.id] = { i, at: Date.now() };
      r.host = s.host;
      r.idx = i;
      setIdx(i);
      show(slot, tk);
      phaseTo('ok');
      level(); // tiếng vừa được chuyển trong lúc đang nạp thì mức hình phải đổi theo
      return;
    }
  }, []);

  // Bản 6s: khung có tiếng xem mức nét, khung im xem 480p. Khung vừa mất tiếng xuống mức nhẹ trước, khung vừa có tiếng
  // lên mức nét sau, để máy không phải giải mã nhiều luồng 1080p một lúc. Hình cũ giữ tới khi hình mới chạy.
  const level = () => {
    clearTimeout(lvlT.current);
    if (r.low === r.quiet) return;
    lvlT.current = setTimeout(() => {
      const s = srcs.current[r.idx];
      if (r.low === r.quiet || r.web || r.phase !== 'ok' || isReplay(r.ch) || !s) return;
      // Nguồn chỉ có một mức hình thì nạp lại cũng vậy.
      if (chosen(s, LOW).url === chosen(s).url) return void (r.low = r.quiet);
      void tune(r.ch, { pick: r.idx });
    }, r.quiet ? FADE + 100 : 2500);
  };

  // Trang đài cũng lỗi: báo rõ, 30 giây sau tự thử lại từ đầu.
  const fail = (i: number) => {
    setHealth((h) => ({ ...h, [i]: false }));
    if (!r.web) fadeAudio(r.front, null);
    phaseTo('dead');
    setRetryIn(hasStream(r.ch) ? 12 : 30);
  };
  // iPhone thu hồi trang đài (thường lúc app ở nền lâu hay máy thiếu bộ nhớ): không báo lỗi,
  // nạp lại trang ngay nếu đang mở app, còn ở nền thì đợi lúc mở lại app.
  const webGone = useCallback((key: number) => {
    if (key !== r.web || r.on[key]) return webFailed(key);
    if (AppState.currentState === 'active') tune(r.ch, { page: true, pick: r.idx });
    else r.gone = true;
  }, []);
  const webFailed = useCallback((key: number) => {
    if (r.on[key]) return r.on[key](false);
    if (key !== r.web) return;
    ++token.current;
    r.web = 0;
    r.shown = false;
    setWeb(0);
    setAd(null);
    keep([]);
    fail(r.idx);
  }, []);
  useEffect(() => {
    if (phase !== 'dead' || retryIn <= 0) return;
    const t = setTimeout(() => (retryIn === 1 ? tune(r.ch, { fresh: true, pick: 0 }) : setRetryIn(retryIn - 1)), 1000);
    return () => clearTimeout(t);
  }, [phase, retryIn]);

  // App ở nền mà đứt luồng: nạp link mới ngay trong trình phát đang chạy để không mất cửa sổ nhỏ.
  const revive = useCallback(async () => {
    const tk = token.current;
    const p = players.current[r.front];
    const list = (await getSources(r.ch, true).catch(() => [] as Source[])).filter((s) => s.kind === 'hls');
    if (tk !== token.current || AppState.currentState === 'active' || !list.length) return;
    const i = r.revived++ % list.length;
    await p.replaceAsync({ uri: chosen(list[i]).url, contentType: 'hls' }).catch(() => {});
    if (tk === token.current) p.play();
  }, []);

  // Canh đứng hình.
  useEffect(() => {
    let stuck = Date.now();
    const t = setInterval(() => {
      // Trang đài: video của trang đứng thì nhắc phát (lệnh từ app được iPhone coi như người xem bấm),
      // 9 giây vẫn đứng thì nạp lại trang, trang cũ giữ hình tới khi trang mới lên.
      if (r.phase === 'ok' && r.web && r.halt && AppState.currentState === 'active') {
        const t = Date.now() - r.halt;
        // Vừa mở lại app thì chờ ngắn hơn (4 giây) rồi nạp lại trang cho nhanh có hình.
        if (t > (Date.now() - r.back < 20e3 ? 4e3 : 9e3)) {
          r.halt = 0;
          setHaltOn(false);
          tune(r.ch, { page: true, pick: r.idx });
        } else if (Date.now() - r.kick > 2500) {
          r.kick = Date.now();
          js(r.web, 'window.__xtResume&&__xtResume()');
        }
      }
      if (r.phase !== 'ok' || r.web || AppState.currentState !== 'active') {
        r.move = Date.now();
        // Người xem tự tạm dừng thì trạng thái vẫn là readyToPlay, không đụng tới.
        const bad = small.current && r.phase === 'ok' && !r.web && AppState.currentState === 'background' && !r.quiet && players.current[r.front].status !== 'readyToPlay';
        if (!bad) stuck = Date.now();
        else if (Date.now() - stuck > 10e3) {
          stuck = Date.now();
          revive();
        }
        return;
      }
      stuck = Date.now();
      const p = players.current[r.front];
      const now = p.currentTime;
      if (now !== r.last) {
        r.last = now;
        r.move = Date.now();
        return;
      }
      // Đã hạ mức vì mạng yếu, hết 10 phút: lên lại 1080p ngay trên nguồn đang xem.
      if (r.weak && !isWeak() && !prefs().view && !isReplay(r.ch)) {
        r.weak = false;
        return void tune(r.ch, { pick: r.idx });
      }
      // Video xem lại: người xem tự dừng hoặc đã xem hết thì để yên, không coi là đứng hình.
      if (isReplay(r.ch) && p.status === 'readyToPlay' && (!p.playing || (p.duration > 0 && p.duration - now < 3))) {
        r.move = Date.now();
        return;
      }
      const still = Date.now() - r.move;
      // Máy chủ đài tỉnh hay ra đoạn mới trễ vài giây: chờ thêm cho nó tự chạy tiếp, khỏi nạp đi nạp lại.
      if (p.status === 'error' || still > (r.ch.group === 'DP' ? 12e3 : 4000)) {
        setHealth((h) => ({ ...h, [r.idx]: false }));
        r.bad[r.ch.id + r.host] = Date.now();
        noteStall();
        tune(r.ch, { skip: r.idx, fresh: true });
      } else if (still > 1500) {
        p.play();
      }
    }, 500);
    let left = 0;
    let pos = 0;
    const sub = AppState.addEventListener('change', (s) => {
      // 3.0: rời app khi đang xem trang đài thì KHÔNG tự bật toàn màn hình hay cửa sổ nhỏ nữa
      // (kéo nhẹ thanh home làm khung bung toàn màn hình). Muốn cửa sổ nhỏ thì tự bấm nút Cửa sổ nhỏ.
      if (s === 'active') r.auto = '';
      if (s === 'active' && r.gone) {
        r.gone = false;
        if (r.web) tune(r.ch, { page: true, pick: r.idx });
      } else if (s === 'active' && r.web) js(r.web, 'window.__xtPip&&__xtPip(false);window.__xtResume&&__xtResume()');
      if (s === 'active') r.back = Date.now();
      if (s === 'background') {
        left = r.phase === 'off' ? 0 : Date.now();
        pos = players.current[r.front].currentTime;
        r.revived = 0;
        if (away() && r.phase !== 'off') {
          // Kênh đang mở dở thì hủy, quay lại app mở lại từ đầu; kênh đang phát thì dừng.
          if (r.phase === 'loading') ++token.current, (r.late = true);
          players.current.forEach((p) => p.pause());
        }
      }
      if (s === 'active' && left) {
        const gone = Date.now() - left;
        left = 0;
        // 4.4.9: đã dừng hẳn lúc app còn ở nền (mở app con bằng lối tắt ngoài màn hình chính) thì không tự phát lại,
        // nếu không kênh cũ (VTV1) chạy tiếng phía sau app con.
        if (r.phase === 'off') return;
        r.move = Date.now();
        if (r.late) return void tune(r.ch);
        if (r.web) return; // đã nhắc phát ở trên
        if (isReplay(r.ch) && r.phase === 'ok') return; // video xem lại: giữ đúng chỗ đang xem
        // Suốt lúc ở nền vẫn phát đều thì để yên, không nạp lại.
        const ran = r.revived > 0 || players.current[r.front].currentTime - pos > (gone / 1e3) * 0.6;
        if (r.phase !== 'ok' || (gone > 20e3 && !ran)) tune(r.ch, { fresh: gone > 30 * 60e3 });
        else players.current[r.front].play();
      }
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);

  // Xem 2 kênh: chỉ một khung có tiếng, khung kia im và không chạy ngầm khi ra ngoài app.
  const setQuiet = useCallback((q: boolean) => {
    if (!q) {
      r.muted = false;
      setMuted(false);
    }
    if (r.quiet === q) return;
    r.quiet = q;
    if (r.phase === 'off') return;
    if (r.web) js(r.web, `window.__xtSound&&__xtSound(${!mute()})`);
    else if (r.shown) fadeAudio(q ? r.front : null, q ? null : r.front);
    level();
  }, []);
  // Đóng khung: dừng hẳn để không tốn mạng.
  const stop = useCallback(() => {
    ++token.current;
    clearTimeout(lvlT.current);
    if (fading.current) clearInterval(fading.current);
    fading.current = null;
    phaseTo('off');
    setRetryIn(0);
    r.web = 0;
    r.shown = false;
    setWeb(0);
    setCinema(false);
    setAd(null);
    keep([]);
    players.current.forEach((p, i) => {
      op[i].stopAnimation();
      op[i].setValue(0);
      p.muted = true;
      p.pause();
      p.replaceAsync(null).catch(() => {});
    });
  }, []);

  useEffect(() => {
    if (!idle) tune(r.ch);
    return () => void ++token.current;
  }, []);

  const toggleMute = useCallback(() => {
    r.muted = !r.muted;
    setMuted(r.muted);
    if (r.web) js(r.web, `window.__xtSound&&__xtSound(${!mute()})`);
    else players.current[r.front].muted = mute();
  }, []);

  // Đổi tiếng giữa hai khung: iPhone có thể dừng khung kia, nhắc nó phát tiếp.
  const nudge = useCallback(() => {
    if (r.web) return js(r.web, 'window.__xtKeep&&__xtKeep()');
    for (const t of [500, 1200]) setTimeout(() => {
      const p = players.current[r.front];
      if (r.phase === 'ok' && !r.web && !isReplay(r.ch) && AppState.currentState === 'active' && !p.playing) p.play();
    }, t);
  }, []);

  // Nút trong app: phát tiếp video của trang / mở cửa sổ nhỏ cho trang.
  const resume = useCallback(() => void (r.web && js(r.web, 'window.__xtResume&&__xtResume()')), []);
  const pip = useCallback(() => void (r.web && js(r.web, 'window.__xtPip&&__xtPip(true)')), []);

  return { players: [a, b], op, ch, front, phase, web, pages, cinema, ad, halt, resume, pip, pipSay, res: web ? res : 0, adClock: adClock.current, refs, pageSays, js, sources, idx, trying, health, muted, retryIn, tune, webFailed, webGone, toggleMute, setQuiet, stop, nudge, wantSound, small };
}
