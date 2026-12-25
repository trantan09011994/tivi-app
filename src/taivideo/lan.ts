import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { VideoQueue } from './queue';

/** Trùng với LanShare.swift. */
export type LanPeer = { ip: string; name: string; seen: number };
export type LanTransfer = {
  dir: 'in' | 'out';
  who: string;
  index: number;
  count: number;
  file: string;
  done: number;
  total: number;
  speed: number;
  finished: boolean;
  error?: string | null;
};
export type LanState = { name: string; peers: LanPeer[]; transfer?: LanTransfer | null };

export const PORT = 53318;

const read = (): LanState => {
  try {
    return JSON.parse(VideoQueue?.lanState() ?? '') as LanState;
  } catch {
    return { name: 'iPhone', peers: [] };
  }
};

/** `on`: màn Tải Video đang hiện. Ẩn đi thì tắt, trừ khi đang chuyển file dở. */
/** Bật phần gửi nhận file khi app đang mở, tắt khi app xuống nền (iOS không cho nhận ở nền). */
export function useLan(on: boolean): LanState {
  const [state, setState] = useState<LanState>(read);
  const want = on || (!!state.transfer && !state.transfer.finished);
  useEffect(() => {
    const sub = VideoQueue?.addListener('onLan', (e) => setState(JSON.parse(e.json)));
    return () => sub?.remove();
  }, []);
  useEffect(() => {
    if (!want) return;
    if (AppState.currentState === 'active') VideoQueue?.lanStart();
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') VideoQueue?.lanStart();
      if (s === 'background') VideoQueue?.lanStop();
    });
    return () => {
      app.remove();
      // Trong Xem Tivi: rời màn Tải Video thì tắt luôn phần gửi nhận file.
      VideoQueue?.lanStop();
    };
  }, [want]);
  return state;
}

export const mbText = (n: number) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : `${(n / 1048576).toFixed(1)} MB`);

// ---- YouTube qua app PC (yt-dlp) ----

export type YtInfo = { title: string; thumb: string; heights: number[]; audio: string };
export type YtStatus = { stage: string; p: number; ready: boolean; size: number; title: string; error: string | null };

const base = (ip: string) => `http://${ip}:${PORT}`;

async function getJson<T>(url: string, ms: number): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { signal: stop.signal });
    const body = (await r.json()) as T & { error?: string };
    if (!r.ok) throw new Error(body.error || `PC báo lỗi ${r.status}`);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export const ytInfo = (ip: string, link: string) =>
  getJson<YtInfo>(`${base(ip)}/yt/info?url=${encodeURIComponent(link)}`, 90_000);

export const ytStart = (ip: string, link: string, height: number, from: string) =>
  getJson<{ id: string }>(
    `${base(ip)}/yt/get?url=${encodeURIComponent(link)}&height=${height}&from=${encodeURIComponent(from)}`,
    15_000,
  );

export const ytStatus = (ip: string, id: string) => getJson<YtStatus>(`${base(ip)}/yt/status?id=${id}`, 8_000);

export const ytFile = (ip: string, id: string) => `${base(ip)}/yt/file?id=${id}`;

export const heightLabel = (h: number) =>
  h >= 2160 ? `${h}p 4K` : h >= 1440 ? `${h}p 2K` : `${h}p`;
