// 4.7.8: phần đuôi User-Agent cho WebView giống Safari của đúng bản iOS đang chạy.
// Trước ghi cứng "Version/17.7": TV360 coi là Safari cũ nên báo "Phiên bản trình duyệt cũ…/không hỗ trợ trình duyệt" ở kênh, phim có DRM.
// Các dấu riêng của app (XTWeb, XTPop, XTNoAds) để phần iOS nhận ra, đặt SAU chữ Safari để trang đọc UA vẫn thấy đúng Safari.
import { Platform } from 'react-native';

const v = String(Platform.Version ?? '18.0').split('.');
export const SAFARI_VER = `${v[0] || '18'}.${v[1] || '0'}`;
export const UA_SAFARI = `Version/${SAFARI_VER} Mobile/15E148 Safari/604.1`;
export const ua = (...marks: string[]) => [UA_SAFARI, ...marks].join(' ');
