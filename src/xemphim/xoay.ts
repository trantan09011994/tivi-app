import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { Huong, nhuongPhim, turn, xoayTheo } from '../turn';
import { caiDat, datCaiDat, useCaiDat } from './luu';
import { May, nghe } from './may';

let giu = false;
/** Gọi ngay trước khi sang tập kế: tập mới mở ra đúng hướng đang xem, không quay về màn ngang. */
export const giuHuong = () => void (giu = true);

/**
 * Hướng màn lúc xem phim. 'tu': mở ra màn ngang như trước (phim quay dọc thì dọc), từ đó tay xoay máy tới đâu màn theo tới đó.
 * Đọc cảm biến nghiêng thay vì nghe iOS, nên đang bật khóa dọc trong Trung tâm điều khiển vẫn xoay được.
 * Trả về hàm cho nút trên màn: đang tự xoay thì giữ hẳn hướng đang xem, đang giữ thì về lại tự xoay.
 */
export function useXoay(phimDoc: boolean, khoa: boolean, ngang: boolean) {
  const { xoay } = useCaiDat();
  const tay = useRef<Huong | null>(null); // hướng cầm gần nhất, null là chưa đo
  const cho = useRef<Huong | null>(null); // xoay lúc đang khóa chạm: để dành tới khi mở khóa
  const theoNgay = useRef(false); // vừa bấm về tự xoay: theo tay ngay, không đợi xoay thêm lần nữa
  const k = useRef(khoa);
  k.current = khoa;

  useEffect(() => {
    nhuongPhim(true);
    const x = caiDat().xoay;
    if (!giu) void turn(x === 'tu' ? !phimDoc : x === 'ngang');
    giu = false;
    return () => {
      nhuongPhim(false);
      if (!giu) void turn(false);
    };
  }, []);

  useEffect(() => {
    if (xoay !== 'tu') return;
    const bo = nghe<{ huong: Huong }>('tay', ({ huong }) => {
      const cu = tay.current;
      tay.current = huong;
      const lanDau = cu === null && !theoNgay.current;
      theoNgay.current = false;
      if (cu === huong) return;
      // Vừa mở phim mà tay còn cầm đứng thì cứ để màn ngang, đợi xoay thật. Đang cầm ngang sẵn thì chỉnh cho đúng chiều.
      if (lanDau && (huong === 'doc' || phimDoc)) return;
      if (k.current) cho.current = huong;
      else void xoayTheo(huong);
    });
    void May?.theoTay(true);
    const a = AppState.addEventListener('change', (s) => {
      if (s === 'active') void May?.theoTay(true);
      else if (s === 'background') void May?.theoTay(false);
    });
    return () => {
      bo();
      a.remove();
      void May?.theoTay(false);
      tay.current = null;
      cho.current = null;
    };
  }, [xoay]);

  useEffect(() => {
    if (khoa || !cho.current) return;
    void xoayTheo(cho.current);
    cho.current = null;
  }, [khoa]);

  return () => {
    const moi = caiDat().xoay !== 'tu' ? 'tu' : ngang ? 'ngang' : 'doc';
    theoNgay.current = moi === 'tu';
    datCaiDat({ xoay: moi });
    return moi;
  };
}
