# Chỉ trên nhánh thử: gắn móc để kịch bản gọi được các bước của màn Sửa phim, thay App bằng bản tự chạy.
import shutil
p='src/tiendo/SuaPhim.tsx'; s=open(p).read()
a='  const nutTron = {'
assert s.count(a)==1
s=s.replace(a,'''  (globalThis as any).thuSua = {
    cham: (fx: number, fy: number) => chamHinh({ nativeEvent: { locationX: hinh.x + fx * hinh.w, locationY: hinh.y + fy * hinh.h } }),
    luu, chon: (i: number) => { const x = loi[i]; player.pause(); toi(x.k); setXem(x); },
    moSua: () => xem && moSua(xem), troVe, taoAnh, dongAnh,
    tua: (t: number) => { player.pause(); player.currentTime = t; },
    tt: () => ({ status, loi: loi.map((x) => x.text), khoanh: !!khoanh, suaId, xem: xem?.id ?? null, anh: anh?.length ?? 0, tl, dai }),
  };
'''+a)
open(p,'w').write(s)
shutil.copy('ci-thu-sua/App.tsx','App.tsx')
