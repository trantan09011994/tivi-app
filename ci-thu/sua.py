# Chỉ chạy trên nhánh thử: gắn thêm lệnh ghi nhật ký và kịch bản tự bấm, không có trong bản phát hành.
import re,shutil
p='modules/xem-phim/ios/XemPhimModule.swift'; s=open(p).read()
def thay(a,b):
    global s
    assert s.count(a)==1,a; s=s.replace(a,b)
thay('self?.sendEvent("cong", ["json": Self.json(e)])','print("THU cong " + Self.json(e)); fflush(stdout); self?.sendEvent("cong", ["json": Self.json(e)])')
thay('      return Self.json(CongPhim.shared.bat())\n    }','      let j = Self.json(CongPhim.shared.bat()); print("THU moCong " + j); fflush(stdout); return j\n    }\n    AsyncFunction("thu") { (s: String) in print("THU js " + s); fflush(stdout) }\n    AsyncFunction("thuHuong") { () -> Int in MainActor.assumeIsolated { (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.interfaceOrientation.rawValue ?? 0 } }.runOnQueue(.main)\n    AsyncFunction("thuNghieng") { (x: Double, y: Double) in MainActor.assumeIsolated { HuongTay.shared.nhan(x, y) } }.runOnQueue(.main)')
thay('    FontPhuDe.dangKy()','    EngineLog.handler = { print("AE " + $0); fflush(stdout) }\n    FontPhuDe.dangKy()')
thay('import AVFoundation','import AetherEngine\nimport AVFoundation')
open(p,'w').write(s)
p='src/xemphim/Xem.tsx'; s=open(p).read()
thay('  const datToc = (v: number)','  (globalThis as any).thuBang = setBang; (globalThis as any).thuKhoa = setKhoa; (globalThis as any).thuXoay = bamXoay; (globalThis as any).thuKe = () => ke && sangTap(ke);\n  (globalThis as any).thuMuc = () => datMuc((muc % 3) + 1);\n  const datToc = (v: number)')
open(p,'w').write(s)
p='App.tsx'; s=open(p).read()
thay('    else setApps(id);\n  }, []);\n','    else setApps(id);\n  }, []);\n  useEffect(() => { const t = setTimeout(() => openApp(\'phim\'), 4000); return () => clearTimeout(t); }, []);\n')
open(p,'w').write(s)
shutil.move('src/xemphim/XemPhim.tsx','src/xemphim/XemPhimThat.tsx'); shutil.copy('ci-thu/ThuXemPhim.tsx','src/xemphim/XemPhim.tsx')
