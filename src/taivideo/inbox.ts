import { Directory, Paths } from 'expo-file-system';

// 4.4: thư mục "Gửi PC" của Xem Tivi trong app Tệp. Phím tắt "Tải Video" (bảng Chia sẻ của Ảnh) lưu ảnh/video gốc vào đây
// rồi mở xemtivi://guipc; màn Tải Video gửi hết sang máy tính bằng tính năng gửi nhận file sẵn có, gửi xong thì xóa.
export const sendDir = (): Directory | null => {
  try {
    const d = new Directory(Paths.document, 'Gửi PC');
    if (!d.exists) d.create();
    return d;
  } catch {
    return null;
  }
};
let wantSend = false;
const sendSubs = new Set<() => void>();
export function pushSend() {
  if (sendSubs.size) sendSubs.forEach((f) => f());
  else wantSend = true;
}
export function takeSend() {
  const w = wantSend;
  wantSend = false;
  return w;
}
export function onSend(f: () => void) {
  sendSubs.add(f);
  return { remove: () => void sendSubs.delete(f) };
}
export const isSendUrl = (u?: string | null) => !!u && /^xemtivi:\/\/guipc\/?(\?.*)?$/i.test(u);

// Link gửi vào Tải Video từ ngoài app (xemtivi://taivideo?url=...): App giữ lại tới khi màn Tải Video mở và lấy.
let pending: string | null = null;
const subs = new Set<(t: string) => void>();
export function pushShared(text: string) {
  if (subs.size) subs.forEach((f) => f(text));
  else pending = text;
}
export function takeShared() {
  const t = pending;
  pending = null;
  return t;
}
export function onShared(f: (t: string) => void) {
  subs.add(f);
  return { remove: () => void subs.delete(f) };
}
// xemtivi://taivideo?url=<link> (hoặc text=<nội dung có link>). Trả về nội dung, hoặc null nếu không phải link Tải Video.
export function sharedOf(url: string | null | undefined) {
  const m = url?.match(/^xemtivi:\/\/taivideo\/?(?:\?(.*))?$/i);
  if (!m) return null;
  const q = new URLSearchParams(m[1] ?? '');
  return q.get('url') ?? q.get('text') ?? '';
}
