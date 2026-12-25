// 4.5.2: cỡ chữ cho cả ngăn Claude (Cài đặt > Cỡ chữ). Text ở đây nhân cỡ chữ theo mức đã chọn;
// phần Tivi vẫn dùng Text gốc của ../ui nên không bị ảnh hưởng.
import { createContext, useContext } from 'react';
import { StyleSheet, type TextProps, type TextStyle } from 'react-native';
import { Text as UText } from '../ui';
import { type Conn } from './api';

export const AM = '#f5c451'; // màu vàng chung: đang chạy, chờ duyệt, cần sửa
export const SCALE = { nho: 0.9, vua: 1, lon: 1.15, rlon: 1.3 } as const;
export const Scale = createContext(1);
export const useScale = () => useContext(Scale);
// cỡ chữ chính (px) theo Cài đặt: số cụ thể nếu anh đã chọn, không thì theo Nhỏ/Vừa/Lớn
export const basePx = (p: { font: keyof typeof SCALE; fontPx?: number }) => p.fontPx ?? Math.round(16 * (SCALE[p.font] ?? 1));

export function scaled(style: TextProps['style'], k: number): TextStyle {
  const f = (StyleSheet.flatten(style) || {}) as TextStyle;
  return { fontSize: (f.fontSize ?? 14) * k, ...(f.lineHeight ? { lineHeight: f.lineHeight * k } : null) };
}

export function Text(p: TextProps) {
  const k = useScale();
  if (k === 1) return <UText {...p} />;
  return <UText {...p} style={[p.style, scaled(p.style, k)]} />;
}

export async function getPc<T>(c: Conn, path: string): Promise<T> {
  if (!c.pc) throw new Error('Cần nối thẳng PC (PC tắt, hoặc chưa có đường hầm)');
  const r = await fetch(`${c.pc.url}${path}`, { headers: { 'X-Key': c.pc.key, 'Cache-Control': 'no-cache' } });
  if (!r.ok) throw new Error(`PC báo lỗi ${r.status}`);
  return (await r.json()) as T;
}
