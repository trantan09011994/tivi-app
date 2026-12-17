import * as FS from 'expo-file-system/legacy';
import * as Photos from 'expo-media-library/legacy';
import { useSyncExternalStore } from 'react';
import { bstate, hostOf } from './store';

// Tải về (3.4): chỉ tải tệp trực tiếp có sẵn trên trang (ảnh, video mp4/mov/webm, nhạc mp3/m4a/aac, tài liệu…),
// đúng như trang cho trình duyệt tải. Không tải luồng có DRM, không lách các trang cấm tải trong điều khoản
// (YouTube, Facebook, Instagram, TikTok…): ở các trang đó nút Tải báo không hỗ trợ.
export type Kind = 'image' | 'video' | 'audio' | 'file';
export type Media = { url: string; kind: Kind; name: string; w?: number; h?: number };
export type Job = Media & { id: number; state: 'tai' | 'dung' | 'xong' | 'loi'; got: number; total: number; where?: 'photos' | 'files'; path?: string; err?: string; at: number };

const NO = /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|facebook\.com|fbcdn\.net|fb\.watch|instagram\.com|cdninstagram\.com|tiktok\.com|tiktokcdn\.com|tiktokv\.com|netflix\.com|spotify\.com|scdn\.co|apple\.com)$/;
export const noDownload = (pageUrl: string) => NO.test(hostOf(pageUrl));
const EXT: [RegExp, Kind][] = [
  [/\.(jpe?g|png|gif|webp|heic|avif|bmp)(\?|#|$)/i, 'image'],
  [/\.(mp4|m4v|mov|webm)(\?|#|$)/i, 'video'],
  [/\.(mp3|m4a|aac|wav|ogg|flac)(\?|#|$)/i, 'audio'],
  [/\.(pdf|zip|rar|7z|apk|ipa|docx?|xlsx?|pptx?|txt|epub|srt)(\?|#|$)/i, 'file'],
];
export const kindOf = (u: string): Kind | null => EXT.find(([r]) => r.test(u))?.[1] ?? null;

// Mã chạy trong trang khi người xem bấm "Tải về trên trang này": liệt kê ảnh đủ lớn, video/nhạc có địa chỉ tệp thật
// (bỏ blob:, luồng m3u8/mpd vì thường có khóa hoặc là luồng trực tiếp) và link tải tệp.
export const SCAN_JS = `(function(){try{
var out=[],seen={};function add(u,k,n,w,h){if(!u||seen[u]||!/^https?:/.test(u))return;seen[u]=1;out.push({url:u,kind:k,name:(n||'').slice(0,80),w:w||0,h:h||0});}
document.querySelectorAll('video,audio').forEach(function(v){var k=v.tagName=='VIDEO'?'video':'audio';var s=[v.currentSrc,v.src];v.querySelectorAll('source').forEach(function(x){s.push(x.src)});s.forEach(function(u){if(u&&!/\\.(m3u8|mpd)(\\?|$)/i.test(u))add(u,k,document.title,v.videoWidth,v.videoHeight)})});
document.querySelectorAll('img').forEach(function(i){var u=i.currentSrc||i.src;if(i.naturalWidth>=200&&i.naturalHeight>=150)add(u,'image',i.alt||'',i.naturalWidth,i.naturalHeight)});
document.querySelectorAll('a[href]').forEach(function(a){var u=a.href;if(/\\.(jpe?g|png|gif|webp|mp4|m4v|mov|webm|mp3|m4a|aac|wav|ogg|flac|pdf|zip|rar|7z|apk|docx?|xlsx?|pptx?|epub|srt)(\\?|#|$)/i.test(u))add(u,/\\.(mp4|m4v|mov|webm)/i.test(u)?'video':/\\.(mp3|m4a|aac|wav|ogg|flac)/i.test(u)?'audio':/\\.(jpe?g|png|gif|webp)/i.test(u)?'image':'file',(a.textContent||'').trim())});
window.ReactNativeWebView.postMessage(JSON.stringify({xt:'media',list:out.slice(0,120)}));
}catch(e){window.ReactNativeWebView.postMessage(JSON.stringify({xt:'media',list:[]}))}})();true;`;

let jobs: Job[] = [];
const subs = new Set<() => void>();
const set = (j: Job[]) => {
  jobs = j;
  subs.forEach((f) => f());
};
const patch = (id: number, p: Partial<Job>) => set(jobs.map((x) => (x.id === id ? { ...x, ...p } : x)));
export const useJobs = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => jobs);
const tasks = new Map<number, FS.DownloadResumable>();
const DIR = `${FS.documentDirectory}Tai-ve/`;
const safe = (s: string) => s.replace(/[^\p{L}\p{N}._ -]+/gu, '').trim().slice(0, 60) || 'tep';
function fileName(m: Media) {
  let base = '';
  try {
    base = decodeURIComponent(new URL(m.url).pathname.split('/').pop() ?? '');
  } catch {}
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(base)?.[1] ?? { image: 'jpg', video: 'mp4', audio: 'mp3', file: 'bin' }[m.kind]).toLowerCase();
  const stem = safe(base.replace(/\.[a-z0-9]{2,5}$/i, '') || m.name);
  return `${Date.now().toString(36)}-${stem}.${ext}`;
}

// Lưu ảnh/video vào Thư viện ảnh, album "Trình duyệt" (theo Cài đặt), còn lại để trong app (mục Tải về, mở bằng Chia sẻ).
async function finish(id: number, uri: string) {
  const j = jobs.find((x) => x.id === id)!;
  const toPhotos = (j.kind === 'image' || j.kind === 'video') && bstate().dlDest === 'photos';
  if (!toPhotos) return patch(id, { state: 'xong', where: 'files', path: uri });
  try {
    let ok = (await Photos.requestPermissionsAsync(false)).granted;
    if (ok) {
      const a = await Photos.createAssetAsync(uri);
      const album = await Photos.getAlbumAsync('Trình duyệt').catch(() => null);
      await (album ? Photos.addAssetsToAlbumAsync([a], album, false) : Photos.createAlbumAsync('Trình duyệt', a, false)).catch(() => {});
    } else {
      ok = (await Photos.requestPermissionsAsync(true)).granted;
      if (ok) await Photos.saveToLibraryAsync(uri);
    }
    if (!ok) return patch(id, { state: 'xong', where: 'files', path: uri, err: 'Chưa cho phép lưu vào Ảnh nên để trong Tải về' });
    await FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
    patch(id, { state: 'xong', where: 'photos' });
  } catch {
    patch(id, { state: 'xong', where: 'files', path: uri, err: 'Ảnh không nhận định dạng này nên để trong Tải về' });
  }
}

let nid = 1;
export async function download(m: Media, referer: string) {
  const id = nid++;
  set([{ ...m, id, state: 'tai', got: 0, total: 0, at: Date.now() }, ...jobs]);
  await FS.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const dest = DIR + fileName(m);
  const t = FS.createDownloadResumable(m.url, dest, { headers: { Referer: referer } }, (p) => {
    patch(id, { got: p.totalBytesWritten, total: p.totalBytesExpectedToWrite });
  });
  tasks.set(id, t);
  try {
    const r = await t.downloadAsync();
    if (!r) return; // tạm dừng
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    tasks.delete(id);
    await finish(id, r.uri);
  } catch (e) {
    if (jobs.find((x) => x.id === id)?.state === 'dung') return;
    tasks.delete(id);
    patch(id, { state: 'loi', err: e instanceof Error ? e.message : 'Lỗi tải' });
  }
}
export async function pause(id: number) {
  patch(id, { state: 'dung' });
  await tasks.get(id)?.pauseAsync().catch(() => {});
}
export async function resume(id: number) {
  const t = tasks.get(id);
  if (!t) return;
  patch(id, { state: 'tai' });
  try {
    const r = await t.resumeAsync();
    if (!r) return;
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    tasks.delete(id);
    await finish(id, r.uri);
  } catch (e) {
    if (jobs.find((x) => x.id === id)?.state === 'dung') return;
    patch(id, { state: 'loi', err: e instanceof Error ? e.message : 'Lỗi tải' });
  }
}
export async function remove(id: number) {
  const j = jobs.find((x) => x.id === id);
  await tasks.get(id)?.pauseAsync().catch(() => {});
  tasks.delete(id);
  if (j?.path) await FS.deleteAsync(j.path, { idempotent: true }).catch(() => {});
  set(jobs.filter((x) => x.id !== id));
}
export const clearDone = () => Promise.all(jobs.filter((j) => j.state === 'xong' || j.state === 'loi').map((j) => remove(j.id)));
export const size = (n: number) => (n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
