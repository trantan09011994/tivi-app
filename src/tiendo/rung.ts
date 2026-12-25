// 4.6.0: thay thông báo ntfy bằng rung: app đang mở mà có việc mới (chờ duyệt, lỗi chưa sửa, phim xong, gợi ý mới) thì rung.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Vibration } from 'react-native';

import { getPrefs, type Status } from './api';

const KEY = 'tiendo:rung';
let seen: Set<string> | null = null; // việc đã rung rồi, nhớ qua các lần mở app
let first = false; // lần đầu dùng: việc có sẵn thì không rung dồn

export const buzz = () => Vibration.vibrate([0, 600]);

function events(s: Status) {
  const out: string[] = [];
  for (const f of s.films) {
    for (const g of f.gates) if (g.state === 'cho') out.push(`${f.id}:${g.id}:${g.since}`);
    if (f.steps.length && f.steps.every((x) => x.state === 'done')) out.push(`${f.id}:xong`);
    // lỗi quá 5 phút chưa sửa, mỗi phim nhiều nhất 30 phút rung một lần
    const old = (f.run?.errs ?? []).filter((e) => e.fixed === 0 && Date.now() / 1000 - e.at > 300);
    if (old.length) out.push(`${f.id}:loi:${Math.floor(Math.max(...old.map((e) => e.at)) / 1800)}`);
  }
  for (const t of s.topics ?? []) if (t.items.length && !t.pick && !t.other && !t.closed && !t.items.some((i) => i.idea)) out.push(`goiy:${t.id}`);
  return out;
}

export async function rungKhiCoViec(s: Status) {
  if (!seen) {
    const t = await AsyncStorage.getItem(KEY).catch(() => null);
    first = !t;
    seen ??= new Set<string>(t ? JSON.parse(t) : []);
  }
  const moi = events(s).filter((k) => !seen!.has(k));
  if (!moi.length && !first) return;
  moi.forEach((k) => seen!.add(k));
  seen = new Set([...seen].slice(-300));
  AsyncStorage.setItem(KEY, JSON.stringify([...seen])).catch(() => {});
  if (!first && getPrefs().rung) buzz();
  first = false;
}
