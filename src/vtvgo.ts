import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { forgetCookies, put, take } from './cookiekeep';

// Tài khoản VTVgo của chính người xem (gói VTV GO PLUS, người xem mua 16/12/2026).
// Người xem tự đăng nhập trong trang vtvgo.vn mở trong app (số điện thoại, mã OTP do họ tự gõ).
// App chỉ đọc phiên đăng nhập trang để lại (cookie vtvgo.auth2.token, sống 24 giờ, trang tự gia hạn),
// cất trong Keychain của iPhone và chỉ gửi tới máy chủ VTVgo để xin link xem. Đo 16/12/2026: luồng 1080p
// của gói là HLS thường (drmType none), giống luồng miễn phí, nên phát bằng trình phát của app.

const KEY = 'vtvgo.token';
type State = { token: string; exp: number };
let now: State = { token: '', exp: 0 };
const subs = new Set<(s: State) => void>();
let loaded: Promise<void> | null = null;

// Giờ hết hạn ghi trong phiên (JWT), tính bằng mili giây; không đọc được thì coi như còn 12 giờ.
function expOf(token: string) {
  const part = token.match(/eyJ[\w-]+\.([\w-]+)\./)?.[1];
  try {
    if (part) {
      const json = JSON.parse(globalThis.atob(part.replace(/-/g, '+').replace(/_/g, '/')));
      if (json.exp) return json.exp * 1000;
    }
  } catch {}
  return Date.now() + 12 * 3600e3;
}

// 4.9.2: gói của tài khoản đang liên kết, hỏi thẳng máy chủ (api.ts, checkPlan). Đo 25/12/2026: gửi phiên đã bị VTVgo từ chối thì
// máy chủ vẫn trả 200 kèm luồng miễn phí 720p, không báo lỗi gì. Trước đây app chỉ xem giờ hết hạn ghi trong phiên nên vẫn ghi
// "Đã liên kết · VTV 1080p" trong khi kênh là 720p.
// 'co' có 1080p; 'khoa' được cấp mà app không mở được; 'khong' không có gói; 'tu-choi' phải đăng nhập lại; 'loi' lỗi mạng.
export type Goi = { k: '' | 'co' | 'khoa' | 'khong' | 'tu-choi' | 'loi'; ten?: string; han?: string; con?: boolean };
let goi: Goi = { k: '' };
const goiSubs = new Set<(g: Goi) => void>();
export const goiNow = () => goi;
export const setGoi = (g: Goi) => ((goi = g), goiSubs.forEach((f) => f(g)));
export const onGoi = (f: (g: Goi) => void) => (goiSubs.add(f), () => void goiSubs.delete(f));
export function useGoi() {
  const [g, set] = useState(goi);
  useEffect(() => (set(goi), onGoi(set)), []);
  return g;
}

function emit(s: State) {
  if (s.token !== now.token) setGoi({ k: '' });
  now = s;
  subs.forEach((f) => f(s));
}

export function loadVtvgo() {
  return (loaded ??= SecureStore.getItemAsync(KEY)
    .then((t) => {
      if (t) emit({ token: t, exp: expOf(t) });
    })
    .catch(() => {}));
}

// Phiên còn hạn thì trả về để xin link 1080p; hết hạn hay chưa đăng nhập thì xem miễn phí như cũ.
export async function vtvgoToken() {
  await loadVtvgo();
  return now.token && now.exp > Date.now() + 60e3 ? now.token : '';
}

// Đọc ngay (không chờ Keychain): đã liên kết và phiên còn hạn chưa.
export const vtvgoNow = () => !!now.token && now.exp > Date.now();

// 4.6.6: có phiên mới (vừa đăng nhập, hoặc phiên 24 giờ vừa được gia hạn ngầm): báo cho khung đang phát xin lại luồng.
const fresh = new Set<() => void>();
export const onFresh = (f: () => void) => (fresh.add(f), () => void fresh.delete(f));
export const callFresh = () => fresh.forEach((f) => f());
export function saveVtvgo(token: string) {
  token = token.trim();
  if (!token || token === now.token) return false;
  const can = !vtvgoNow() || pageOpen || goi.k === 'tu-choi'; // phiên cũ còn hạn mà chỉ gia hạn ngầm thì để yên, kênh đang xem đã đúng luồng
  emit({ token, exp: expOf(token) });
  SecureStore.setItemAsync(KEY, token).catch(() => {});
  if (can) setTimeout(() => fresh.forEach((f) => f()), 300); // sau khi nơi gọi đã xóa link cũ (forgetAll)
  return true;
}

// Bỏ liên kết. Trước đây chỉ xóa bản app giữ, còn trang vtvgo.vn trong app vẫn đăng nhập và cứ 2 giây lại báo phiên về, nên vài giây
// sau app tự liên kết lại đúng tài khoản cũ, không đổi tài khoản được. Giờ xóa luôn phiên trong trang (xem WIPE), trong lúc xóa
// thì không nhận tin của trang cũ. Trang Tài khoản phải gỡ WebView trước khi gọi, xong mới mở lại.
let wiping = false;
export async function clearVtvgo() {
  wiping = true;
  emit({ token: '', exp: 0 });
  await Promise.all([savePair(null), forgetCookies(), SecureStore.deleteItemAsync(KEY).catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
  wiping = false;
}
// Chạy trước mã của trang, một lần cho mỗi lần Bỏ liên kết. Giữ mã máy để VTVgo không tính thêm một thiết bị.
export const WIPE = `(function () {
  if (!/(^|\\.)vtvgo\\.vn$/.test(location.hostname)) return;
  try {
    if (sessionStorage.getItem('xt.xoa')) return;
    sessionStorage.setItem('xt.xoa', '1');
    localStorage.removeItem('vtvgo.auth2.refresh');
    ['vtvgo.auth2.token', 'vtvgo.auth2.dataStore'].forEach(function (k) {
      document.cookie = k + '=; path=/; max-age=0';
      document.cookie = k + '=; path=/; max-age=0; domain=.vtvgo.vn';
    });
  } catch (e) {}
})();
true;`;
// Tài khoản tạm VTVgo tạo lúc mua gói (tempUserType 2): bỏ liên kết là có thể mất đường vào gói đã mua.
export function isTemp() {
  try {
    const u = JSON.parse(pair?.s || '{}').userInfo ?? {};
    return u.tempUserType === 2 || u.isTempUser === 2;
  } catch {
    return false;
  }
}

export function useVtvgo() {
  const [s, set] = useState(now);
  useEffect(() => {
    subs.add(set);
    void loadVtvgo().then(() => set(now));
    return () => void subs.delete(set);
  }, []);
  return s;
}

// 4.6.5: đọc mã trang vtvgo.vn ngày 20/12/2026: cookie vtvgo.auth2.token chỉ sống 24 giờ, còn mã để trang tự gia hạn nằm ở
// localStorage (vtvgo.auth2.refresh), không phải cookie, nên cách giữ cookie của 4.3 không giữ được nó. Mất mã này là phải
// đăng nhập lại. Giờ app chép trọn bộ phiên vào Keychain; trang mở ra mà thiếu thì đặt lại trước khi trang chạy.
export type Pair = { t: string; r: string; d: string; s: string }; // phiên, mã gia hạn, mã máy, hồ sơ trang lưu
const PAIR = 'vtvgo.pair';
let pair: Pair | null | undefined;
export async function loadPair() {
  if (pair !== undefined) return pair;
  let p: Pair | null = null;
  try {
    const x = JSON.parse((await take(PAIR)) || 'null');
    if (x?.t && x?.r) p = x;
  } catch {}
  return pair === undefined ? (pair = p) : pair;
}
let writing: Promise<void> = Promise.resolve();
export function savePair(p: Pair | null) {
  if (p && pair && p.t === pair.t && p.r === pair.r && p.d === pair.d && p.s === pair.s) return writing;
  pair = p;
  return (writing = writing.then(() => put(PAIR, JSON.stringify(p))).catch(() => {}));
}

// Nhật ký ngắn để biết vì sao lần này phải đăng nhập lại (không ghi mã phiên).
const LOG = 'vtvgo.nhatky';
export const vtvgoLog = () => AsyncStorage.getItem(LOG).then((v) => JSON.parse(v || '[]') as { at: number; t: string }[]).catch(() => []);
async function note(t: string) {
  const l = await vtvgoLog();
  AsyncStorage.setItem(LOG, JSON.stringify([{ at: Date.now(), t }, ...l].slice(0, 5))).catch(() => {});
}

// Chỉ một trang vtvgo.vn được mở một lúc: hai trang cùng gia hạn bằng một mã thì trang sau có thể bị từ chối.
let pageOpen = false;
const pageSubs = new Set<(v: boolean) => void>();
export const vtvgoPage = {
  get: () => pageOpen,
  set: (v: boolean) => ((pageOpen = v), pageSubs.forEach((f) => f(v))),
  sub: (f: (v: boolean) => void) => (pageSubs.add(f), () => void pageSubs.delete(f)),
};

// Chạy trước mã của trang, chỉ trên vtvgo.vn: còn đủ thì không đụng gì. Thiếu mã gia hạn: đặt lại trọn bộ.
// Còn mã mà mất cookie phiên: đặt lại cookie cũ, vì trang chỉ chịu gia hạn khi thấy có phiên (thử 20/12/2026).
export const restoreScript = (p: Pair | null) => `(function () {
  if (!/(^|\\.)vtvgo\\.vn$/.test(location.hostname)) return;
  var p = ${JSON.stringify(p).replace(/</g, '\\u003c')};
  try {
    if (!p || sessionStorage.getItem('xt.datlai')) return;
    var r = localStorage.getItem('vtvgo.auth2.refresh'), co = /(^|; )vtvgo\\.auth2\\.token=[^;]/.test(document.cookie);
    if (r && co) return;
    sessionStorage.setItem('xt.datlai', '1');
    var ck = function (k, v) { if (v) document.cookie = k + '=' + encodeURIComponent(v) + '; path=/; max-age=2592000; samesite=lax'; };
    ck('vtvgo.auth2.token', p.t);
    ck('vtvgo.auth2.dataStore', p.s);
    if (p.d && !r) localStorage.setItem('vtvgo.deviceId.v2', p.d);
    if (!r) localStorage.setItem('vtvgo.auth2.refresh', p.r);
    window.__xtDatLai = true;
  } catch (e) {}
})();
true;`;

/** Tin từ READ_SESSION. Trả về true khi có phiên mới. */
export function onSession(data: string) {
  if (wiping) return false;
  try {
    const m = JSON.parse(data) as { vtvgo?: string; r?: string; d?: string; s?: string; het?: boolean; lai?: boolean };
    if (m.lai) void note('Trang bị mất phiên lưu, app đã đặt lại');
    // trang đang có phiên rồi tự xóa: VTVgo từ chối hoặc bạn bấm đăng xuất, giữ bản cũ cũng không dùng được nữa
    if (m.het) {
      void savePair(null);
      void note('VTVgo đã kết thúc phiên đăng nhập');
      // đang mở trang Tài khoản (thường là bạn vừa bấm Đăng xuất): bỏ luôn phiên cũ để app ghi đúng là chưa liên kết
      if (pageOpen) (emit({ token: '', exp: 0 }), SecureStore.deleteItemAsync(KEY).catch(() => {}));
      else setGoi({ k: 'tu-choi' });
      return false;
    }
    if (typeof m.vtvgo !== 'string' || !m.vtvgo) return false;
    if (m.r) void savePair({ t: m.vtvgo, r: m.r, d: m.d || '', s: m.s || '' });
    const moi = saveVtvgo(m.vtvgo);
    if (moi) void note('Có phiên mới');
    return moi;
  } catch {
    return false;
  }
}

// Chạy trong trang vtvgo.vn: đọc phiên đăng nhập trang lưu (không đọc mật khẩu hay mã OTP) và báo về app.
export const READ_SESSION = `(function () {
  if (!/(^|\\.)vtvgo\\.vn$/.test(location.hostname)) return;
  var had = false;
  function ck(k) {
    var c = document.cookie.split('; ').filter(function (x) { return x.indexOf(k + '=') === 0; })[0];
    try { return c ? decodeURIComponent(c.slice(k.length + 1)) : ''; } catch (e) { return ''; }
  }
  function post(m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} }
  if (window.__xtDatLai) post({ lai: true });
  function send() {
    var r = '', d = '';
    try { r = localStorage.getItem('vtvgo.auth2.refresh') || ''; d = localStorage.getItem('vtvgo.deviceId.v2') || ''; } catch (e) {}
    var t = ck('vtvgo.auth2.token');
    if (had && !r && !t) { had = false; return post({ het: true }); }
    if (r) had = true;
    post({ vtvgo: t, r: r, d: d, s: ck('vtvgo.auth2.dataStore') });
  }
  if (window.__xtDatLai) had = true;
  send();
  setInterval(send, 2000);
})();
true;`;

// Trang đăng nhập VTVgo có sẵn mục "Đăng nhập nhanh" (mã 6 số, nhập ở app VTVgo chính hãng đang đăng nhập) nhưng giấu đi khi khung hẹp
// như điện thoại cầm dọc (đo 25/12/2026). Mở mục đó ra: vào đúng tài khoản đang có gói mà không cần nhớ mật khẩu hay kiểu đăng nhập.
export const QUICK = `(function () {
  if (!/(^|\\.)vtvgo\\.vn$/.test(location.hostname) || window.__xtNhanh) return;
  window.__xtNhanh = true;
  setInterval(function () {
    if (location.pathname.indexOf('/login') !== 0) return;
    var e = document.querySelector('img[src*="qr-device-icon"]');
    while (e && e !== document.body && getComputedStyle(e).display !== 'none') e = e.parentElement;
    if (!e || e === document.body) return;
    e.style.setProperty('display', 'flex', 'important');
    if (e.parentElement) e.parentElement.style.setProperty('flex-direction', 'column', 'important');
  }, 700);
})();
true;`;
