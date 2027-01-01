# Chỉ chạy trên nhánh thử: tự mở Trình duyệt và chạy kịch bản bấm thử, báo kết quả về máy chạy thử qua http://127.0.0.1:8765.
import re
def thay(p,a,b):
    s=open(p,encoding='utf-8').read(); assert s.count(a)==1,(p,a); open(p,'w',encoding='utf-8').write(s.replace(a,b))
thay('App.tsx','    else setApps(id);\n  }, []);\n','    else setApps(id);\n  }, []);\n  useEffect(() => { const t = setTimeout(() => openApp(\'web\'), 5000); return () => clearTimeout(t); }, []);\n')
# tấm Lịch sử: cho kịch bản mở tấm Xóa lịch sử và bấm nút đỏ
thay('src/browser/parts.tsx','  const dangXoa = useRef(false);\n','  const dangXoa = useRef(false);\n  (globalThis as any).thuHoi = () => moHoi();\n')
thay('src/browser/parts.tsx','              onPress={() => {\n                // bấm hai lần liền','              onPress={(globalThis as any).thuXoa = () => {\n                // bấm hai lần liền')
D=open('ci-td/dieukhien.txt',encoding='utf-8').read()
thay('src/browser/Browser.tsx',"  return (\n    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={doManHinh}>",D+"\n  return (\n    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={doManHinh}>")
thay('src/browser/Browser.tsx',"import { doManHinh, manHinh, useManHinh } from '../manhinh';","import { doManHinh, manHinh, useManHinh } from '../manhinh';\nimport { Dimensions as DimThu } from 'react-native';\nimport { turn as xoayThu } from '../turn';")
