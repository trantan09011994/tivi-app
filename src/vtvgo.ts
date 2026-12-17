import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { forgetCookies } from './cookiekeep';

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

function emit(s: State) {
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

export function saveVtvgo(token: string) {
  token = token.trim();
  if (!token || token === now.token) return false;
  emit({ token, exp: expOf(token) });
  SecureStore.setItemAsync(KEY, token).catch(() => {});
  return true;
}

export function clearVtvgo() {
  emit({ token: '', exp: 0 });
  void forgetCookies();
  SecureStore.deleteItemAsync(KEY).catch(() => {});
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

// Chạy trong trang vtvgo.vn: đọc phiên đăng nhập trang lưu (không đọc mật khẩu hay mã OTP) và báo về app.
export const READ_SESSION = `(function () {
  function send() {
    var c = document.cookie.split('; ').filter(function (x) { return x.indexOf('vtvgo.auth2.token=') === 0; })[0];
    var t = c ? decodeURIComponent(c.slice('vtvgo.auth2.token='.length)) : '';
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ vtvgo: t })); } catch (e) {}
  }
  send();
  setInterval(send, 2000);
})();
true;`;
