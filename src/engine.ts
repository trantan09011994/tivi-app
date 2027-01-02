import { useVideoPlayer, VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing } from 'react-native';
import type { WebView } from 'react-native-webview';
import { chosen, getSources, height, isWeak, noteStall, Source } from './api';
import { htvTu, prefs, thvlTu } from './prefs';
import { byId, Channel, hasStream, is360, isReplay, tv360Url } from './channels';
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
// 4.9: bao lâu thì thử lên lại nguồn nét hơn (xem climb).
const UP = [90e3, 240e3, 720e3];
// Kênh TV360 vừa không mở được (đòi đăng nhập): 10 phút tới vào thẳng VTVgo, khỏi chờ lại. Đổi nguồn trong Cài đặt thì thử lại ngay.
const no360: Record<string, number> = {};
// 4.12.14: kênh mà trang TV360 đòi đăng nhập (không còn VTVgo để về): khung báo cần đăng nhập TV360.
export const canDn360 = new Set<string>();
export const retry360 = () => Object.keys(no360).forEach((k) => delete no360[k]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FADE = 380;
// Lúc xem 2 kênh mà khung có tiếng bị khựng: khung kia xuống mức nhẹ một lúc, nhường mạng.
let weakAt = 0;
const cap = (h: number) => (h ? { width: Math.round((h * 16) / 9), height: h } : null);
const setup = (p: VideoPlayer) => {
  p.muted = true;
  p.keepScreenOnWhilePlaying = true;
  p.staysActiveInBackground = true; // nghe tiếp khi khoá máy, xem tiếp bằng cửa sổ nhỏ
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
  const pageBars = useRef<((b: number) => void) | null>(null); // số đo dải đen từ trang, gửi cho khung phát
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
  const wantSound = useRef(() => {}); // 4.7.5: khung đang im mà người xem bật tiếng ngay trong nút gốc YouTube
  const r = useRef({ ch, front: 0, idx: 0, muted: false, web: 0, shown: false, pages: [] as Page[], key: 0, on: {} as Record<number, (ok: boolean) => void>, hand: false, hi: {} as Record<number, (ok: boolean) => void>, full: {} as Record<number, boolean>, phase: (idle ? 'off' : 'loading') as Phase, quiet: idle, cap: 0, move: Date.now(), last: -1, revived: 0, good: {} as Record<string, { i: number; at: number }>, bad: {} as Record<string, number>, host: '', halt: 0, kick: 0, gone: false, back: 0, auto: '', hints: 0, weak: false, src: null as Source | null, upAt: 0, upN: 0 }).current;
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
  const openPage = useCallback(async (next: Channel, url: string, tk: number, under = false) => {
    const page: Page = { key: ++r.key, ch: next, url, op: new Animated.Value(0) };
    keep([...r.pages.filter((p) => p.key === r.web), page]);
    const ok = await Promise.race([new Promise<boolean>((res) => {
      r.on[page.key] = res;
      if (under) r.hi[page.key] = res;
    }), sleep(under ? 20e3 : is360(url) && (next.group !== 'DP' || hasStream(next) || !is360(next.web)) ? 9000 : next.group === 'DP' ? 2 * PAGE_WAIT : PAGE_WAIT).then(() => !is360(url))]);
    delete r.on[page.key];
    delete r.hi[page.key];
    if (tk !== token.current) return false;
    // Nạp ngầm xong mà app đã ra nền hay mạng đang yếu: thôi, giữ luồng đang chạy.
    if (!ok || (under && (AppState.currentState !== 'active' || r.phase !== 'ok' || isWeak()))) {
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
    if (under) setRes(1080);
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
      if (m === 'cinema' && key === r.web) canDn360.delete(r.ch.id);
      // Trang nạp ngầm: dựng khung lớn để trang lên 1080p, đủ nét mới cho hiện (tin 'res:' bên dưới).
      if (m === 'cinema') r.hi[key] ? js(key, 'window.__xtBig&&__xtBig(true)') : r.on[key]?.(true);
      if (key === r.web) {
        setCinema(m === 'cinema');
        js(key, `window.__xtSound&&__xtSound(${!mute()})`);
      }
    } else if (m === 'khong') {
      // Đang xem mà TV360 khóa lại (hết phiên, chưa đăng nhập): về nguồn khác nếu có (4.12.14: không còn VTVgo).
      canDn360.add(r.ch.id);
      if (r.on[key]) r.on[key](false);
      else if (key === r.web) {
        no360[r.ch.id] = Date.now();
        void tune(r.ch, r.ch.group === 'THVL' ? {} : { stream: true, pick: 0 }); // THVL về trang THVLi 1080p
      }
    } else if (m === 'tieng:1' || m === 'tieng:0') {
      // 4.7.5: người xem bấm loa ngay trong trình phát YouTube: nút loa của app đổi theo; khung đang im thì nhận tiếng.
      if (key !== r.web) return;
      const on = m === 'tieng:1';
      if (r.quiet) return void (on && wantSound.current());
      r.muted = !on;
      setMuted(!on);
    } else if (m.startsWith('res:')) {
      if (Number(m.slice(4)) >= 1080 && r.full[key]) r.hi[key]?.(true);
      if (key === r.web) setRes(Number(m.slice(4)) || 0);
    } else if (m.startsWith('bars:')) {
      if (key === r.web) pageBars.current?.(Number(m.slice(5)));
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

  const tune = useCallback(async (next: Channel, opt: { pick?: number; skip?: number; fresh?: boolean; page?: boolean; healed?: boolean; stream?: boolean; hand?: boolean } = {}): Promise<void> => {
    const tk = ++token.current;
    r.weak = !prefs().view && isWeak();
    const asleep = r.phase === 'off';
    const changed = next.id !== r.ch.id;
    const rapid = Date.now() - lastTune.current < 500;
    lastTune.current = Date.now();
    // Đổi kênh lúc trang TV360 của kênh trước còn nạp ngầm: bỏ trang đó ngay.
    if (r.pages.some((p) => r.hi[p.key])) keep(r.pages.filter((p) => !r.hi[p.key]));
    r.ch = next;
    r.hand = !!opt.hand;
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
    setSources(list);
    const n = list.length - 1; // nguồn cuối luôn là trang đài
    const good = r.good[next.id];
    // 4.9: nhớ nguồn chạy tốt lần trước, nhưng nguồn đó kém nét hơn nguồn tốt nhất thì chỉ nhớ 2 phút (trước là 30 phút:
    // luồng 1080p khựng một lần là kênh ở lại 720p rất lâu, kể cả khi đổi kênh rồi quay lại).
    const top = Math.max(0, ...list.slice(0, n).map(height));
    const low = (i: number) => !!list[i] && list[i].kind === 'hls' && height(list[i]) < top;
    const from = opt.pick ?? (opt.skip != null ? opt.skip + 1 : good && Date.now() - good.at < (low(good.i) ? 2 : 30) * 60e3 ? good.i : 0);
    const order: number[] = [];
    // Kênh ưu tiên trang đài (THVL1 1080p, người xem chọn 16/12/2026): mở trang trước, trang lỗi thì về luồng thẳng.
    const pageFirst = (!!next.pageFirst || (is360(list[n].url) && Date.now() - (no360[next.id] ?? 0) > 600e3)) && n > 0 && opt.pick == null && opt.skip == null && !opt.page && !opt.stream;
    // 4.9.5: kênh TV360 có luồng thẳng: phát luồng đó trước (lên hình nhanh như VTVgo), trang TV360 nạp ngầm, đủ 1080p mới mờ sang.
    // 4.12.15 anh: "Htv chọn nguồn tv360 mà nó vẫn không phát theo": người xem tự chọn TV360 cho HTV/THVL thì mở thẳng trang TV360, không phát luồng đài trước.
    const chon360 = (next.group === 'HTV' && htvTu(next.id) === 'tv360') || (next.group === 'THVL' && thvlTu(next.id) === 'tv360');
    const quick = pageFirst && is360(list[n].url) && !chon360;
    if (opt.page || !n || (pageFirst && !quick)) order.push(n);
    else {
      for (let k = 0; k < n; k++) order.push((from + k) % n);
      // Nguồn vừa đứng hình trong 10 phút qua thì để sau cùng, khỏi nhảy qua nhảy lại giữa hai nguồn hỏng.
      const bad = (i: number) => +(opt.pick !== i && Date.now() - (r.bad[next.id + list[i].host] ?? 0) < (next.group !== 'DP' && height(list[i]) === top && list.slice(0, n).some((_, k) => low(k)) ? 120e3 : 600e3));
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
          // HTV: nguồn của đài hỏng thì sang TV360 (và ngược lại: TV360 hỏng thì vẫn ở luồng của đài, xem lift).
          const kia = next.group === 'HTV' && !is360(s.url) && Date.now() - (no360[next.id] ?? 0) > 600e3 ? tv360Url(next.id) : '';
          if (kia) {
            const ok = await openPage(next, kia, tk);
            if (tk !== token.current) return;
            if (ok) {
              r.idx = i;
              setIdx(i);
              return phaseTo('ok');
            }
            no360[next.id] = Date.now();
          }
          if (!opt.healed && (await heal(next))) {
            if (tk !== token.current) return;
            return tune(next, { fresh: true, pick: 0, healed: true });
          }
          if (tk !== token.current) return;
          return fail(Math.max(0, i - 1));
        }
        // Trang thứ hai khi trang đầu không mở được. THVL: THVLi và TV360 đỡ cho nhau. An Giang 2: TV360 rồi trang của đài.
        const spare = next.group === 'THVL' ? (is360(s.url) ? next.web : tv360Url(next.id)) : !n && is360(s.url) && !is360(next.web) ? next.web : '';
        const skip360 = !!spare && is360(s.url) && Date.now() - (no360[next.id] ?? 0) < 600e3;
        let ok = await openPage(next, skip360 ? spare : s.url, tk);
        if (tk !== token.current) return;
        if (!ok && spare && !skip360) {
          if (is360(s.url)) no360[next.id] = Date.now();
          ok = await openPage(next, spare, tk);
          if (tk !== token.current) return;
        }
        r.idx = i;
        setIdx(i);
        if (ok) return phaseTo('ok');
        if (pageFirst && is360(s.url)) no360[next.id] = Date.now();
        // Trang TV360 đang xem đứng hình, nạp lại vẫn không lên: về VTVgo, không để màn hình báo lỗi.
        if (!pageFirst && n && is360(s.url)) return tune(next, { stream: true, pick: 0 });
        if (pageFirst) return tune(next, { stream: true, pick: 0 });
        return fail(i);
      }
      const slot = await probe(chosen(s).url, tk, next.group === 'DP' ? 14e3 : 8000);
      if (tk !== token.current) return;
      setHealth((h) => ({ ...h, [i]: slot >= 0 }));
      if (slot < 0) continue;
      r.good[next.id] = { i, at: Date.now() };
      r.host = s.host;
      if (changed || asleep) r.upN = 0;
      r.src = s;
      r.upAt = opt.hand ? Infinity : Date.now() + UP[Math.min(r.upN, UP.length - 1)]; // người xem tự chọn nguồn thì để yên
      r.idx = i;
      setIdx(i);
      show(slot, tk);
      phaseTo('ok');
      if (quick) void lift(next, list[n].url, n, tk);
      return;
    }
  }, []);

  // Đang xem luồng thẳng 720p, nạp ngầm trang TV360 1080p rồi mờ sang. Chờ 1,2 giây để người đang lướt kênh không phải nạp trang thừa.
  // Người xem chọn 720p, mạng yếu hay khung im (xem 2 kênh) thì ở lại luồng nhẹ.
  const lift = async (next: Channel, url: string, n: number, tk: number) => {
    await sleep(1200);
    if (tk !== token.current || r.quiet || prefs().view === 720 || isWeak() || AppState.currentState !== 'active') return;
    r.upAt = Infinity;
    let ok = await openPage(next, url, tk, true);
    if (!ok && tk === token.current && AppState.currentState === 'active' && !isWeak()) {
      no360[next.id] = Date.now();
      if (next.group === 'THVL') ok = await openPage(next, next.web, tk, true);
    }
    if (tk !== token.current) return;
    if (!ok) return void (r.upAt = Date.now() + UP[0]);
    r.idx = n;
    setIdx(n);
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
    if (AppState.currentState === 'active') tune(r.ch, r.ch.group === 'HTV' && !r.hand ? {} : { page: true, pick: r.idx });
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
    r.src = list[i];
    r.upAt = Date.now() + UP[0];
    await p.replaceAsync({ uri: chosen(list[i]).url, contentType: 'hls' }).catch(() => {});
    if (tk === token.current) p.play();
  }, []);

  // 4.9: đang xem mượt ở mức thấp hơn 1080p mà kênh có nguồn nét hơn: nạp ngầm nguồn đó ở trình phát ẩn, có hình rồi mới
  // mờ chéo sang; không lên được thì giữ nguyên kênh đang xem, lần sau chờ lâu hơn (1,5 phút, 4 phút, rồi 12 phút).
  // Chỉ khi app đang mở, không phải khung im, và người xem để mức hình Tự động.
  const climb = useCallback(async () => {
    const tk = token.current;
    r.upN++;
    r.upAt = Date.now() + UP[Math.min(r.upN, UP.length - 1)];
    const ch = r.ch;
    const list = await getSources(ch, true).catch((): Source[] => []);
    const now = r.weak || !r.src ? 0 : height(r.src);
    let i = -1;
    list.forEach((s, k) => s.kind === 'hls' && height(s) > (i < 0 ? now : height(list[i])) && (i = k));
    const free = () => tk === token.current && r.phase === 'ok' && !r.web && !r.quiet && AppState.currentState === 'active' && !fading.current;
    if (i < 0 || !free()) return;
    const slot = await probe(chosen(list[i]).url, tk, 8000);
    if (slot < 0 || !free()) {
      // Nhả trình phát ẩn, khỏi tải hai luồng cùng lúc.
      if (tk === token.current && !r.web) {
        const p = players.current[1 - r.front];
        p.pause();
        p.replaceAsync(null).catch(() => {});
      }
      return;
    }
    setSources(list);
    setHealth({ [i]: true });
    r.good[ch.id] = { i, at: Date.now() };
    r.host = list[i].host;
    r.src = list[i];
    r.weak = false;
    r.idx = i;
    setIdx(i);
    show(slot, tk);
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
          tune(r.ch, r.ch.group === 'HTV' && !r.hand ? {} : { page: true, pick: r.idx });
        } else if (Date.now() - r.kick > 2500) {
          r.kick = Date.now();
          js(r.web, 'window.__xtResume&&__xtResume()');
        }
      }
      if (r.phase !== 'ok' || r.web || AppState.currentState !== 'active') {
        r.move = Date.now();
        // Người xem tự tạm dừng thì trạng thái vẫn là readyToPlay, không đụng tới.
        const bad = r.phase === 'ok' && !r.web && AppState.currentState === 'background' && !r.quiet && players.current[r.front].status !== 'readyToPlay';
        if (!bad) stuck = Date.now();
        else if (Date.now() - stuck > 10e3) {
          stuck = Date.now();
          revive();
        }
        return;
      }
      stuck = Date.now();
      const p = players.current[r.front];
      const want = r.quiet ? (Date.now() - weakAt < 120e3 ? 480 : 720) : 0;
      if (want !== r.cap) {
        r.cap = want;
        players.current.forEach((x) => (x.maxResolution = cap(want)));
      }
      const now = p.currentTime;
      if (now !== r.last) {
        r.last = now;
        r.move = Date.now();
        if (Date.now() > r.upAt && !r.quiet && (prefs().view || 1080) >= 1080 && !isWeak() && r.ch.group !== 'DP' && !isReplay(r.ch) && r.src && (r.weak || height(r.src) < 1080)) void climb();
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
        if (!r.quiet) weakAt = Date.now();
        p.play();
      }
    }, 500);
    let left = 0;
    let pos = 0;
    let state = AppState.currentState;
    const sub = AppState.addEventListener('change', (s) => {
      const was = state;
      state = s;
      // 3.0: rời app khi đang xem trang đài thì KHÔNG tự bật toàn màn hình hay cửa sổ nhỏ nữa
      // (kéo nhẹ thanh home làm khung bung toàn màn hình). Muốn cửa sổ nhỏ thì tự bấm nút Cửa sổ nhỏ.
      if (s === 'active') r.auto = '';
      if (s === 'active' && r.gone) {
        r.gone = false;
        if (r.web) tune(r.ch, r.ch.group === 'HTV' && !r.hand ? {} : { page: true, pick: r.idx });
      } else if (s === 'active' && r.web) js(r.web, 'window.__xtPip&&__xtPip(false);window.__xtResume&&__xtResume()');
      if (s === 'active') r.back = Date.now();
      if (s === 'background') {
        left = r.phase === 'off' ? 0 : Date.now();
        pos = players.current[r.front].currentTime;
        r.revived = 0;
      }
      if (s === 'active' && left) {
        const away = Date.now() - left;
        left = 0;
        // 4.4.9: đã dừng hẳn lúc app còn ở nền (mở app con bằng lối tắt ngoài màn hình chính) thì không tự phát lại,
        // nếu không kênh cũ (VTV1) chạy tiếng phía sau app con.
        if (r.phase === 'off') return;
        r.move = Date.now();
        if (r.web) return; // đã nhắc phát ở trên
        if (isReplay(r.ch) && r.phase === 'ok') return; // video xem lại: giữ đúng chỗ đang xem
        // Suốt lúc ở nền vẫn phát đều thì để yên, không nạp lại.
        const ran = r.revived > 0 || players.current[r.front].currentTime - pos > (away / 1e3) * 0.6;
        if (r.phase !== 'ok' || (away > 20e3 && !ran)) tune(r.ch, { fresh: away > 30 * 60e3 });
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
    players.current.forEach((p) => (p.staysActiveInBackground = !q));
    if (r.phase === 'off') return;
    if (r.web) js(r.web, `window.__xtSound&&__xtSound(${!mute()})`);
    else if (r.shown) fadeAudio(q ? r.front : null, q ? null : r.front);
  }, []);
  // Đóng khung: dừng hẳn để không tốn mạng.
  const stop = useCallback(() => {
    ++token.current;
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
    players.current.forEach((p) => (p.staysActiveInBackground = !r.quiet));
    if (!idle) tune(r.ch);
    return () => void ++token.current;
  }, []);

  const toggleMute = useCallback(() => {
    r.muted = !r.muted;
    setMuted(r.muted);
    if (r.web) js(r.web, `window.__xtSound&&__xtSound(${!mute()})`);
    else players.current[r.front].muted = mute();
  }, []);

  // 4.7.5: đổi tiếng giữa hai khung: iPhone có thể dừng khung kia, nhắc nó phát tiếp.
  const nudge = useCallback(() => {
    if (r.web) return js(r.web, 'window.__xtKeep&&__xtKeep()');
    for (const t of [500, 1200]) setTimeout(() => {
      const p = players.current[r.front];
      if (r.phase === 'ok' && !r.web && !isReplay(r.ch) && AppState.currentState === 'active' && p && !p.playing) p.play();
    }, t);
  }, []);
  // Nút trong app: phát tiếp video của trang / mở cửa sổ nhỏ cho trang.
  const resume = useCallback(() => void (r.web && js(r.web, 'window.__xtResume&&__xtResume()')), []);
  const pip = useCallback(() => void (r.web && js(r.web, 'window.__xtPip&&__xtPip(true)')), []);

  return { players: [a, b], op, ch, front, phase, web, pages, cinema, ad, halt, resume, pip, pipSay, res: web ? res : 0, pageBars, adClock: adClock.current, refs, pageSays, js, sources, idx, trying, health, muted, retryIn, tune, webFailed, webGone, toggleMute, setQuiet, stop, nudge, wantSound };
}
