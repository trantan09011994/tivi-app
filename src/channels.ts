export type Channel = { id: string; group: 'VTV' | 'THVL'; n: number; name: string; vtvgo?: string; web: string; hd?: string; c: [string, string] };

const go = (slug: string) => `https://vtvgo.vn/channel/${slug}`;
const V = (n: number, vtvgo: string, c: [string, string], hd?: string): Channel => ({ id: `vtv${n}`, group: 'VTV', n, name: `VTV${n}`, vtvgo, web: go(`vtv${n}`), hd, c });
// THVL2-5: đài chỉ phát trên THVLi, mở trang chính thức để người xem tự trả lời câu hỏi độ tuổi.
const T = (n: number, c: [string, string]): Channel => ({ id: `thvl${n}`, group: 'THVL', n, name: `THVL${n}`, web: 'https://www.thvli.vn/live', c });

export const CHANNELS: Channel[] = [
  // Địa chỉ nhúng công khai của vtv.vn, tự chuyển tới luồng 1080p.
  V(1, '1', ['#ff5a4d', '#b3121d'], 'https://ovp.sohatv.vn/embed?v=JnTu3cwriGGFMFAv'),
  V(2, '2', ['#4fb3ff', '#1257b8']),
  V(3, '3', ['#ffb13d', '#d4540c']),
  V(4, '4', ['#5fd3c4', '#0c7c78']),
  V(5, '5', ['#7ed957', '#23803a']),
  V(6, '13', ['#c07bff', '#6427b8']),
  V(7, '27', ['#ffd84a', '#c98a06']),
  V(8, '36', ['#54c8ff', '#0f6f9e']),
  V(9, '39', ['#ff7aa8', '#b3225f']),
  V(10, '6', ['#8f9bff', '#3a3fc2']),
  { ...T(1, ['#ff8552', '#b8321a']), vtvgo: '10009', web: go('truyen-hinh-vinh-long-1') },
  T(2, ['#4ddba0', '#0f7f5a']),
  T(3, ['#5aa9ff', '#2446b5']),
  T(4, ['#f58cf0', '#8e2a9c']),
  T(5, ['#ffc65a', '#a8620c']),
];
export const byId = (id: string) => CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
