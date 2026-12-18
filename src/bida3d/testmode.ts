// 4.4.2: Cài đặt > Thông tin > "Kiểm tra Bida 3D" mở game ở chế độ ?test=1 (bảng so số đo với bida thật + dòng "Máy: độ sâu N bit").
let on = false;
const subs = new Set<(v: boolean) => void>();
export const bidaTest = {
  get: () => on,
  set(v: boolean) {
    if (on === v) return;
    on = v;
    subs.forEach((f) => f(v));
  },
  sub(f: (v: boolean) => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
};
