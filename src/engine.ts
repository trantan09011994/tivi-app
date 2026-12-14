import AsyncStorage from '@react-native-async-storage/async-storage';
import { useVideoPlayer, VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing } from 'react-native';
import { getSources, Source } from './api';
import { byId, Channel } from './channels';

export type Phase = 'loading' | 'ok' | 'dead';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const setup = (p: VideoPlayer) => {
  p.muted = true;
  p.keepScreenOnWhilePlaying = true;
};

// Hai trình phát: kênh/nguồn mới nạp ở trình phát đang ẩn, có hình rồi mới mờ chéo sang.
export function useEngine(first: string) {
  const a = useVideoPlayer(null, setup);
  const b = useVideoPlayer(null, setup);
  const players = useRef([a, b]);
  players.current = [a, b];
  const op = useRef([new Animated.Value(0), new Animated.Value(0)]).current;

  const [ch, setCh] = useState<Channel>(() => byId(first));
  const [front, setFront] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const [web, setWeb] = useState<string | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [idx, setIdx] = useState(0);
  const [trying, setTrying] = useState(0);
  const [health, setHealth] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(false);
  const [retryIn, setRetryIn] = useState(0);

  const token = useRef(0);
  const r = useRef({ ch, front: 0, idx: 0, muted: false, web: false, phase: 'loading' as Phase, move: Date.now(), last: -1, good: {} as Record<string, { i: number; at: number }> }).current;
  const phaseTo = (p: Phase) => setPhase((r.phase = p));

  const probe = useCallback(async (url: string, tk: number) => {
    const slot = r.front === 0 ? 1 : 0;
    const p = players.current[slot];
    op[slot].setValue(0);
    p.muted = true;
    const end = Date.now() + 8000;
    try {
      await Promise.race([p.replaceAsync({ uri: url, contentType: 'hls' }), sleep(8000)]);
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

  const show = useCallback((slot: number, tk: number) => {
    const old = r.front;
    r.front = slot;
    r.web = false;
    r.move = Date.now();
    r.last = -1;
    setFront(slot);
    players.current[old].muted = true;
    players.current[slot].muted = r.muted;
    Animated.timing(op[slot], { toValue: 1, duration: 350, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      if (tk !== token.current) return;
      setWeb(null);
      op[old].setValue(0);
      players.current[old].pause();
      players.current[old].replaceAsync(null).catch(() => {});
    });
  }, []);

  const tune = useCallback(async (next: Channel, opt: { pick?: number; skip?: number; fresh?: boolean } = {}): Promise<void> => {
    const tk = ++token.current;
    const changed = next.id !== r.ch.id;
    r.ch = next;
    setCh(next);
    setRetryIn(0);
    phaseTo('loading');
    if (changed) {
      setSources([]);
      setHealth({});
      setTrying(0);
      players.current[r.front].muted = true;
      AsyncStorage.setItem('last', next.id).catch(() => {});
    }
    const list = await getSources(next, opt.fresh).catch((): Source[] => [{ kind: 'web', url: next.web, q: 'Trang đài', host: '' }]);
    if (tk !== token.current) return;
    setSources(list);
    const n = list.length - 1; // nguồn cuối luôn là trang đài
    const good = r.good[next.id];
    const from = opt.pick ?? (opt.skip != null ? opt.skip + 1 : good && Date.now() - good.at < 30 * 60e3 ? good.i : 0);
    const order: number[] = [];
    if (opt.pick === n || !n) order.push(n);
    else {
      for (let k = 0; k < n; k++) order.push((from + k) % n);
      order.push(n);
    }
    for (const i of order) {
      setTrying(i);
      const s = list[i];
      if (s.kind === 'web') {
        // Mọi luồng đều trượt bằng link cũ: xin link mới thử thêm một vòng rồi mới mở trang đài.
        if (n && opt.pick !== n && !opt.fresh) return tune(next, { fresh: true, pick: 0 });
        const old = players.current[r.front];
        old.muted = true;
        old.pause();
        r.web = true;
        r.idx = i;
        setIdx(i);
        setWeb(s.url);
        phaseTo('ok');
        return;
      }
      const slot = await probe(s.url, tk);
      if (tk !== token.current) return;
      setHealth((h) => ({ ...h, [i]: slot >= 0 }));
      if (slot < 0) continue;
      r.good[next.id] = { i, at: Date.now() };
      r.idx = i;
      setIdx(i);
      show(slot, tk);
      phaseTo('ok');
      return;
    }
  }, []);

  // Trang đài cũng lỗi: báo rõ, 30 giây sau tự thử lại từ đầu.
  const webFailed = useCallback(() => {
    if (!r.web) return;
    ++token.current;
    r.web = false;
    setWeb(null);
    setHealth((h) => ({ ...h, [r.idx]: false }));
    phaseTo('dead');
    setRetryIn(30);
  }, []);
  useEffect(() => {
    if (phase !== 'dead' || retryIn <= 0) return;
    const t = setTimeout(() => (retryIn === 1 ? tune(r.ch, { fresh: true, pick: 0 }) : setRetryIn(retryIn - 1)), 1000);
    return () => clearTimeout(t);
  }, [phase, retryIn]);

  // Canh đứng hình.
  useEffect(() => {
    const t = setInterval(() => {
      if (r.phase !== 'ok' || r.web || AppState.currentState !== 'active') {
        r.move = Date.now();
        return;
      }
      const p = players.current[r.front];
      const now = p.currentTime;
      if (now !== r.last) {
        r.last = now;
        r.move = Date.now();
        return;
      }
      const still = Date.now() - r.move;
      if (p.status === 'error' || still > 4000) {
        setHealth((h) => ({ ...h, [r.idx]: false }));
        tune(r.ch, { skip: r.idx, fresh: true });
      } else if (still > 1500) p.play();
    }, 500);
    let left = 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') left = Date.now();
      if (s === 'active' && left) {
        const away = Date.now() - left;
        left = 0;
        r.move = Date.now();
        if (r.web) return;
        if (away > 20e3 || r.phase !== 'ok') tune(r.ch, { fresh: away > 30 * 60e3 });
        else players.current[r.front].play();
      }
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    tune(r.ch);
    return () => void ++token.current;
  }, []);

  const toggleMute = useCallback(() => {
    r.muted = !r.muted;
    setMuted(r.muted);
    players.current[r.front].muted = r.muted;
  }, []);

  return { players: [a, b], op, ch, front, phase, web, sources, idx, trying, health, muted, retryIn, tune, webFailed, toggleMute };
}
