// 2026-12-24 anh: widget Tiến độ phim (ô vuông + ô dài). App đang mở thì 30 giây lấy bản tóm tắt nhỏ /widget của PC một lần,
// lưu cho widget và báo widget vẽ lại ngay (lúc app mở, iPhone không tính vào số lần làm mới trong ngày).
// App đóng thì widget tự hỏi PC theo địa chỉ lưu ở đây.
import { requireOptionalNativeModule } from 'expo';

type Native = { widgetSave?: (json: string, url: string, key: string) => void };
const N = requireOptionalNativeModule<Native>('VideoQueue');
let last = 0;
let lastUrl = '';

export async function guiWidget(pc: { url: string; key: string } | null, force = false) {
  if (!pc || !N?.widgetSave) return;
  if (!force && Date.now() - last < 30_000 && lastUrl === pc.url) return;
  last = Date.now();
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`${pc.url}/widget`, { headers: { 'X-Key': pc.key, 'Cache-Control': 'no-cache' }, signal: ctl.signal });
    clearTimeout(t);
    const json = r.ok ? await r.text() : '';
    N.widgetSave(json, pc.url, pc.key);
    lastUrl = pc.url;
  } catch {
    last = 0;
  }
}
