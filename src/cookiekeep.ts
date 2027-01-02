import type { Cookie, Cookies } from '@react-native-cookies/cookies';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

// 4.3: VTVgo cứ ~2 ngày bắt đăng nhập lại và trang Google quên tài khoản. Nguyên nhân: WKWebView bỏ các cookie "phiên"
// (không ghi hạn) mỗi khi iOS tắt hẳn app, nên phiên gia hạn của vtvgo.vn và danh sách tài khoản Google mất theo.
// Cách sửa: lúc app vào nền, chép cookie của đúng 2 trang này vào Keychain của iPhone; lúc mở app, cookie nào bị mất
// thì đặt lại vào kho WebView (cookie phiên được giữ 30 ngày). Chỉ nằm trên máy, không gửi đi đâu, không chạm mật khẩu/OTP.
// 4.7.1: thêm claude.ai cho thẻ Chat của Tiến độ phim (anh dặn: đăng nhập rồi không tự thoát)
// 4.12.14: bỏ vtvgo.vn (app không còn dùng VTVgo).
const SITES = ['https://accounts.google.com', 'https://claude.ai'];
const KEY = (u: string) => `ck.${u.replace(/^https:\/\//, '').replace(/[^a-z0-9]/gi, '_')}`;
const PART = 1800;
// Nạp mô-đun cookie lúc cần, bọc try: nếu bản dựng thiếu mô-đun gốc thì chỉ bỏ qua tính năng, không làm app thoát.
type CM = { clearByName: (u: string, n: string, w?: boolean) => Promise<boolean>; get: (u: string, w?: boolean) => Promise<Cookies>; set: (u: string, c: Cookie, w?: boolean) => Promise<boolean> };
let cm: CM | null | undefined;
const CookieManager = new Proxy({} as CM, {
  get: (_t, k: keyof CM) => {
    if (cm === undefined) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        cm = require('@react-native-cookies/cookies').default as CM;
      } catch {
        cm = null;
      }
    }
    if (!cm) return () => Promise.reject(new Error('no cookie module'));
    return cm[k].bind(cm);
  },
});
const KEEP = 30 * 864e5;

export async function put(k: string, v: string) {
  const n = Math.ceil(v.length / PART);
  await SecureStore.setItemAsync(`${k}.n`, String(n));
  for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, v.slice(i * PART, (i + 1) * PART));
}
export async function take(k: string) {
  const n = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
  let v = '';
  for (let i = 0; i < n; i++) v += (await SecureStore.getItemAsync(`${k}.${i}`)) ?? '';
  return v;
}

let restored = false; // 4.6.5: chưa đặt lại xong thì chưa chép, kẻo bản chép tốt bị ghi đè bằng kho đang thiếu
export async function backupCookies() {
  if (Platform.OS !== 'ios' || !restored) return;
  for (const u of SITES) {
    try {
      const c = await CookieManager.get(u, true);
      const list = Object.values(c);
      if (list.length) await put(KEY(u), JSON.stringify(list));
    } catch {}
  }
}

export async function restoreCookies() {
  if (Platform.OS !== 'ios') return;
  for (const u of SITES) {
    try {
      const raw = await take(KEY(u));
      if (!raw) continue;
      const saved: Cookie[] = JSON.parse(raw);
      const have = await CookieManager.get(u, true);
      for (const c of saved) {
        if (have[c.name]) continue;
        const exp = c.expires ? Date.parse(c.expires) : NaN;
        if (!isNaN(exp) && exp < Date.now()) continue;
        await CookieManager.set(u, { ...c, expires: new Date(isNaN(exp) ? Date.now() + KEEP : exp).toISOString() }, true);
      }
    } catch {}
  }
}

export async function forgetCookies(u: string) {
  // xóa cả cookie phiên trong kho WebView, không chỉ bản chép: còn cookie thì trang vẫn đang đăng nhập
  if (Platform.OS === 'ios')
    for (const n of ['vtvgo.auth2.token', 'vtvgo.auth2.dataStore'])
      try {
        await CookieManager.clearByName(u, n, true);
      } catch {}
  try {
    await put(KEY(u), '[]');
  } catch {}
}

// 4.12.14 anh: "Bỏ đăng nhập vtvgo bỏ hoàn toàn nguồn này": xóa một lần phiên VTVgo còn cất trên máy
// (phiên trong Keychain, mã máy của trang, bản chép cookie và cookie trong kho WebView).
async function xoaVtvgo() {
  try {
    if (await SecureStore.getItemAsync('vtvgo.xoa')) return;
    await forgetCookies('https://vtvgo.vn');
    for (const k of ['vtvgo.token', 'vtvgo.pair.n', 'vtvgo.pair.0', 'vtvgo.pair.1']) await SecureStore.deleteItemAsync(k).catch(() => {});
    await SecureStore.setItemAsync('vtvgo.xoa', '1');
  } catch {}
}

let started: Promise<void> | null = null;
export function keepCookies() {
  if (started) return started;
  void xoaVtvgo();
  AppState.addEventListener('change', (s) => {
    if (s === 'background' || s === 'inactive') void backupCookies();
  });
  return (started = restoreCookies().finally(() => void (restored = true)));
}
