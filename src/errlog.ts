// Nhật ký lỗi: lưu 20 lỗi gần nhất (giờ + nội dung) để người dùng xem/chép trong Cài đặt > Nhật ký lỗi.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'nhat-ky-loi';
export type ErrRow = { at: number; msg: string };

export async function readErrors(): Promise<ErrRow[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export function logError(msg: string) {
  readErrors()
    .then((l) => AsyncStorage.setItem(KEY, JSON.stringify([{ at: Date.now(), msg: msg.slice(0, 2000) }, ...l].slice(0, 20))))
    .catch(() => {});
}

export const clearErrors = () => AsyncStorage.removeItem(KEY).catch(() => {});
