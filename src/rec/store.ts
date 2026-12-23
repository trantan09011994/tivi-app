// Ghi chương trình trên iPhone: file tạm nằm trong app, xong thì chuyển vào Thư viện ảnh, album "Xem Tivi".
import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { fetch } from 'expo/fetch';
import { Directory, File, FileHandle, Paths } from 'expo-file-system';
import * as Photos from 'expo-media-library';
import { useSyncExternalStore } from 'react';
import { Alert, Linking } from 'react-native';
import { getSources, Source } from '../api';
import { Channel, hasStream } from '../channels';
import { prefs } from '../prefs';
import { finish, Recorder, Stat } from './recorder';

const GB = 1e9;
const FLOOR = 0.5 * GB; // còn ít hơn mức này thì tự dừng để máy không bị đầy
const TAIL = 60e3; // đài hay chiếu trễ một chút so với lịch

export type Rec = { ch: Channel; title: string; until: number | null; stat: Stat; saving: boolean };
let now: Rec | null = null;
let job: { rec: Recorder; done: Promise<void> } | null = null;
const subs = new Set<() => void>();
const set = (r: Rec | null) => {
  now = r;
  subs.forEach((f) => f());
};
const listen = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const recNow = () => now;
export const useRec = () => useSyncExternalStore(listen, recNow);
export const useRecCh = () => useSyncExternalStore(listen, () => now?.ch.id); // chỉ đổi khi bắt đầu hoặc dừng ghi
export const canRecord = hasStream;
export const freeGB = () => Paths.availableDiskSpace / GB;

const dir = (name: string) => {
  const d = new Directory(Paths.document, name);
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
};
const tmp = () => dir('rec');
const ready = () => dir('rec-done');
const files = (d: Directory) => d.list().filter((x): x is File => x instanceof File);
const nameOf = (f: File) => decodeURIComponent(f.uri.split('/').pop() ?? '');

async function get(url: string, ms: number) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    // Đọc xong nội dung rồi mới bỏ hẹn giờ, để mạng đứng giữa chừng cũng bị ngắt.
    return { body: new Uint8Array(await r.arrayBuffer()), url: r.url || url };
  } finally {
    clearTimeout(t);
  }
}

const clean = (s: string) => s.replace(/[\\/:*?"<>|#%\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70);
function fileName(ch: string, title: string, at: number, part: number) {
  const d = new Date(at + 7 * 3600e3).toISOString();
  return `${clean([ch, title].filter(Boolean).join(' - '))} ${d.slice(0, 10)} ${d.slice(11, 13)}h${d.slice(14, 16)}${part > 1 ? ` phần ${part}` : ''}.mp4`;
}

// Chốt một bản ghi từ sổ chỉ mục rồi chuyển sang thư mục chờ lưu. Trả về số giây, 0 nếu chưa ghi được gì.
function close(book: File) {
  const id = nameOf(book).replace('.txt', '');
  const mp4 = new File(tmp(), `${id}.mp4`);
  const text = book.textSync();
  // Chỉ có dòng đầu nghĩa là chưa có đoạn hình nào.
  if (text.trim().split('\n').length < 2) {
    if (mp4.exists) mp4.delete();
    book.delete();
    return 0;
  }
  const h = mp4.open();
  let r: ReturnType<typeof finish>;
  try {
    r = finish(text, {
      size: () => h.size ?? 0,
      put: (at, b) => {
        h.offset = at;
        h.writeBytes(b);
      },
    });
  } finally {
    h.close();
  }
  const to = new File(ready(), fileName(r.meta.ch, r.meta.title, r.meta.at, +id.split('_')[1]));
  if (to.exists) to.delete();
  mp4.move(to);
  book.delete();
  return r.seconds;
}

// Đưa mọi bản đã chốt vào Thư viện ảnh. Chưa có quyền hoặc lỗi thì file vẫn nằm yên trong app.
async function toPhotos() {
  const name = prefs().album;
  const list = files(ready()).filter((f) => nameOf(f).endsWith('.mp4'));
  if (!list.length) return { saved: 0, left: 0, denied: false };
  let full = (await Photos.requestPermissionsAsync(false)).granted;
  if (!full && !(await Photos.requestPermissionsAsync(true)).granted) return { saved: 0, left: list.length, denied: true };
  let saved = 0;
  for (const f of list) {
    try {
      if (full) {
        const a = await Photos.createAssetAsync(f.uri);
        // Đã vào thư viện; xếp vào album là bước phụ, lỗi cũng không sao.
        const album = await Photos.getAlbumAsync(name).catch(() => null);
        await (album ? Photos.addAssetsToAlbumAsync([a], album, false) : Photos.createAlbumAsync(name, a, false)).catch(() => {});
      } else await Photos.saveToLibraryAsync(f.uri);
      f.delete();
      saved++;
    } catch {}
  }
  return { saved, left: list.length - saved, denied: false };
}

const long = (s: number) => (s < 60 ? `${Math.round(s)} giây` : s < 3600 ? `${Math.round(s / 60)} phút` : `${Math.floor(s / 3600)} giờ ${Math.floor((s % 3600) / 60)} phút`);
async function report(head: string, lines: string[]) {
  const r = await toPhotos().catch(() => ({ saved: 0, left: 1, denied: false }));
  if (r.saved) lines.push(`Đã lưu vào Thư viện ảnh, album ${prefs().album}.`);
  if (r.denied) {
    lines.push('App chưa được phép lưu vào Ảnh. Bản ghi vẫn giữ trong app, bật quyền rồi mở lại app là tự lưu.');
    return Alert.alert(head, lines.join('\n'), [{ text: 'Để sau', style: 'cancel' }, { text: 'Mở Cài đặt', onPress: () => void Linking.openSettings() }]);
  }
  if (r.left) lines.push('Chưa lưu được vào Ảnh. Bản ghi vẫn giữ trong app, lần mở sau sẽ tự lưu lại.');
  Alert.alert(head, lines.join('\n'));
}

// Bản 6s: thoát app thì tivi im, mà app không phát gì thì iPhone cho ngủ sau vài giây, bản ghi bị đứt.
// Trong lúc ghi, phát lặp một đoạn hoàn toàn im lặng để iPhone cho app ghi tiếp; ghi xong là tắt.
let awake: VideoPlayer | null = null;
function stayAwake(on: boolean) {
  try {
    if (on && !awake) {
      awake = createVideoPlayer(require('../../assets/im.wav'));
      awake.loop = true;
      awake.staysActiveInBackground = true;
      awake.audioMixingMode = 'mixWithOthers';
      awake.play();
    } else if (!on && awake) {
      awake.pause();
      awake.release();
      awake = null;
    }
  } catch {}
}

export function startRec(ch: Channel, title: string, programEnd: number | null, server: string) {
  if (!canRecord(ch)) return;
  // Bản trước đang lưu thì ghi bản mới ngay khi lưu xong.
  if (job) return void (now?.saving && job.done.then(() => startRec(ch, title, programEnd, server)));
  const at = Date.now();
  const until = programEnd ? programEnd + TAIL : null;
  const open: FileHandle[] = [];
  set({ ch, title, until, stat: { seconds: 0, bytes: 0, lost: 0, parts: 1, live: true }, saving: false });
  let full = false;
  // Mức thấp nhất nguồn này có mà vẫn không dưới mức ghi đã chọn: càng gần mức đã chọn càng tốt.
  const heavy = (s: Source) => {
    const want = prefs().rec;
    if (!want || ch.group !== 'DP') return 0;
    const hs = (s.v ?? []).map((x) => x.h).filter((h) => h > 0);
    return Math.max(want, hs.length ? Math.min(...hs) : parseInt(s.q, 10) || 0);
  };
  const io = {
    text: async (u: string) => {
      const r = await get(u, 8000);
      return { text: new TextDecoder().decode(r.body), url: r.url };
    },
    bytes: async (u: string) => (await get(u, 15000)).body,
    open: (part: number) => {
      const make = (ext: string) => {
        const f = new File(tmp(), `${at}_${part}.${ext}`);
        f.create({ overwrite: true });
        const h = f.open();
        open.push(h);
        return h;
      };
      const mp4 = make('mp4');
      const book = make('txt');
      return { append: (b: Uint8Array) => mp4.writeBytes(b), note: (l: string) => book.writeBytes(new TextEncoder().encode(`${l}\n`)) };
    },
    // Máy chủ đang xem đứng trước. Chọn ghi 720p mà luồng riêng của đài chỉ có 1080p thì lấy VTVgo 720p trước.
    links: async (fresh: boolean) =>
      (await getSources(ch, fresh))
        .filter((s) => s.kind === 'hls')
        .sort((x, y) => heavy(x) - heavy(y) || +(y.host === server) - +(x.host === server))
        .map((s) => s.url),
  };
  let rec: Recorder;
  try {
    rec = new Recorder(io, { ch: ch.name, title, at }, (s) => {
      if (now) set({ ...now, stat: s });
      if (full || Paths.availableDiskSpace > FLOOR) return;
      full = true;
      rec.stop();
    }, prefs().rec);
  } catch {
    set(null);
    return Alert.alert('Chưa ghi được', 'Không tạo được file ghi trong máy.');
  }
  stayAwake(true);
  const run = async () => {
    let err = false;
    const st = await rec.run(until ?? Infinity).catch(() => {
      err = true;
      return rec.stat;
    });
    for (const h of open) h.close();
    if (now) set({ ...now, saving: true });
    // Nhường một nhịp cho giao diện hiện chữ "Đang lưu" trước khi dựng mục lục.
    await new Promise((r) => setTimeout(r, 60));
    let seconds = 0;
    let kept = false;
    for (const b of files(tmp()).filter((f) => nameOf(f).startsWith(`${at}_`) && nameOf(f).endsWith('.txt'))) {
      try {
        seconds += close(b);
      } catch {
        kept = true;
      }
    }
    const lines: string[] = [];
    if (seconds) lines.push(`${[ch.name, title].filter(Boolean).join(' · ')}, dài ${long(seconds)}.`);
    if (st.lost >= 1) lines.push(`Mất mạng làm thiếu khoảng ${long(st.lost)}.`);
    if (full) lines.push('Tự dừng vì iPhone sắp hết chỗ trống.');
    else if (err) lines.push('Dừng sớm vì luồng của đài bị lỗi.');
    if (kept) lines.push('Một phần chưa chốt được, lần mở app sau sẽ tự làm lại.');
    if (seconds) await report('Đã ghi xong', lines);
    else Alert.alert('Chưa ghi được gì', kept ? lines.join('\n') : 'Chưa tải được đoạn nào của kênh này. Thử ghi lại sau.');
  };
  const done = run().catch(() => {}).then(() => {
    job = null;
    stayAwake(false);
    set(null);
  });
  job = { rec, done };
}

export function stopRec() {
  if (!job || !now || now.saving) return;
  set({ ...now, saving: true });
  job.rec.stop();
}

// File tạm của bộ ghi; `pending` là số bản đã ghi xong mà chưa vào được Ảnh.
export function tempInfo() {
  const a = files(tmp());
  const b = files(ready());
  return { bytes: [...a, ...b].reduce((n, f) => n + (f.size ?? 0), 0), pending: b.length + a.filter((f) => nameOf(f).endsWith('.txt')).length };
}
// File tạm thừa của bộ ghi: file hình không còn sổ chỉ mục đi kèm (sót lại sau khi đã lưu vào Ảnh hoặc bị hỏng).
// Không đụng bản đang ghi và bản đã ghi xong mà chưa vào được Ảnh.
export function leftovers() {
  const all = files(tmp());
  const books = new Set(all.filter((f) => nameOf(f).endsWith('.txt')).map((f) => nameOf(f).replace('.txt', '')));
  return all.filter((f) => !books.has(nameOf(f).replace(/\.\w+$/, '')));
}
export function clearTemp() {
  if (!job) for (const f of [...files(tmp()), ...files(ready())]) f.delete();
}
export async function savePending() {
  if (job) return;
  for (const b of files(tmp()).filter((f) => nameOf(f).endsWith('.txt'))) {
    try {
      close(b);
    } catch {}
  }
  await report('Lưu bản ghi', []);
}

// Mở app: cứu bản ghi dở của lần trước (app bị tắt ngang) và lưu nốt bản chưa vào được Ảnh.
export async function recover() {
  if (job) return;
  let seconds = 0;
  for (const b of files(tmp()).filter((f) => nameOf(f).endsWith('.txt'))) {
    try {
      seconds += close(b);
    } catch {}
  }
  if (seconds) await report('Đã cứu bản ghi dở', [`Lần trước app bị tắt khi đang ghi, giữ lại được ${long(seconds)}.`]);
  else await toPhotos().catch(() => {});
}
