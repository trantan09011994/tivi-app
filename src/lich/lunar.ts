// Âm lịch Việt Nam: thuật toán của Hồ Ngọc Đức, múi giờ +7. Cùng từng bước với targets/lich/Lunar.swift
// (widget lịch), bản đó đã so khớp 1900-2100. Không cần mạng.
const TZ = 7;
const PI = Math.PI;
const INT = Math.floor;

export function jd(dd: number, mm: number, yy: number) {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let j = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
  if (j < 2299161) j = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  return j;
}

function newMoon(k: number) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd1 + C1 - dt;
}

function sunLong(jdn: number) {
  const T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * INT(L / (PI * 2));
  return L;
}

const newMoonDay = (k: number) => INT(newMoon(k) + 0.5 + TZ / 24);
const sunSector = (d: number) => INT((sunLong(d - 0.5 - TZ / 24) / PI) * 6);

function month11(yy: number) {
  const k = INT((jd(31, 12, yy) - 2415021) / 29.530588853);
  let nm = newMoonDay(k);
  if (sunSector(nm) >= 9) nm = newMoonDay(k - 1);
  return nm;
}

function leapOffset(a11: number) {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0, i = 1, arc = sunSector(newMoonDay(k + i));
  do {
    last = arc;
    i++;
    arc = sunSector(newMoonDay(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

export type Lunar = { day: number; month: number; year: number; leap: boolean };
const memo = new Map<number, Lunar>();
export function lunar(dd: number, mm: number, yy: number): Lunar {
  const n = jd(dd, mm, yy);
  const hit = memo.get(n);
  if (hit) return hit;
  const k = INT((n - 2415021.076998695) / 29.530588853);
  let start = newMoonDay(k + 1);
  if (start > n) start = newMoonDay(k);
  let a11 = month11(yy), b11 = a11, year: number;
  if (a11 >= start) {
    year = yy;
    a11 = month11(yy - 1);
  } else {
    year = yy + 1;
    b11 = month11(yy + 1);
  }
  const day = n - start + 1;
  const diff = INT((start - a11) / 29);
  let leap = false, month = diff + 11;
  if (b11 - a11 > 365) {
    const lm = leapOffset(a11);
    if (diff >= lm) {
      month = diff + 10;
      if (diff === lm) leap = true;
    }
  }
  if (month > 12) month -= 12;
  if (month >= 11 && diff < 4) year -= 1;
  const r = { day, month, year, leap };
  memo.set(n, r);
  return r;
}

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
export const yearName = (y: number) => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`;
export const monthName = (m: number, y: number) => `${CAN[(y * 12 + m + 3) % 10]} ${CHI[(m + 1) % 12]}`;
export const dayName = (dd: number, mm: number, yy: number) => {
  const n = jd(dd, mm, yy);
  return `${CAN[(n + 9) % 10]} ${CHI[(n + 1) % 12]}`;
};

// Ngày lễ, ngày kỷ niệm thường gặp ở Việt Nam.
const SOLAR: Record<string, string> = {
  '1/1': 'Tết Dương lịch',
  '3/2': 'Thành lập Đảng Cộng sản Việt Nam',
  '14/2': 'Lễ Tình nhân',
  '8/3': 'Quốc tế Phụ nữ',
  '30/4': 'Giải phóng miền Nam',
  '1/5': 'Quốc tế Lao động',
  '1/6': 'Quốc tế Thiếu nhi',
  '27/7': 'Thương binh Liệt sĩ',
  '2/9': 'Quốc khánh',
  '20/10': 'Phụ nữ Việt Nam',
  '20/11': 'Nhà giáo Việt Nam',
  '22/12': 'Quân đội Nhân dân Việt Nam',
  '24/12': 'Đêm Giáng sinh',
  '25/12': 'Giáng sinh',
};
const LUNAR: Record<string, string> = {
  '1/1': 'Tết Nguyên đán',
  '2/1': 'Mùng 2 Tết',
  '3/1': 'Mùng 3 Tết',
  '15/1': 'Rằm tháng Giêng',
  '3/3': 'Tết Hàn thực',
  '10/3': 'Giỗ Tổ Hùng Vương',
  '15/4': 'Lễ Phật đản',
  '5/5': 'Tết Đoan ngọ',
  '15/7': 'Lễ Vu Lan',
  '15/8': 'Tết Trung thu',
  '23/12': 'Ông Công Ông Táo',
};
export function holidays(dd: number, mm: number, yy: number) {
  const l = lunar(dd, mm, yy);
  const out: string[] = [];
  if (SOLAR[`${dd}/${mm}`]) out.push(SOLAR[`${dd}/${mm}`]);
  if (!l.leap && LUNAR[`${l.day}/${l.month}`]) out.push(LUNAR[`${l.day}/${l.month}`]);
  // Giao thừa: ngày cuối tháng Chạp (tháng 29 hay 30 ngày đều đúng).
  const t = new Date(Date.UTC(yy, mm - 1, dd + 1));
  const n = lunar(t.getUTCDate(), t.getUTCMonth() + 1, t.getUTCFullYear());
  if (n.day === 1 && n.month === 1) out.push('Giao thừa');
  return out;
}
