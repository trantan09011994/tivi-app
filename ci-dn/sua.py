# Chỉ chạy trên nhánh thử: tự mở Duyệt nhanh và chạy kịch bản dùng thử, báo về máy chạy thử qua http://127.0.0.1:8765.
def thay(p,a,b):
    s=open(p,encoding='utf-8').read(); assert s.count(a)==1,(p,a); open(p,'w',encoding='utf-8').write(s.replace(a,b))
thay('App.tsx','  const browseOff = useCallback(() => {','  useEffect(() => { const t = setTimeout(() => browseOn(), 8000); return () => clearTimeout(t); }, []);\n  const browseOff = useCallback(() => {')
P='src/DuyetNhanh.tsx'
thay(P,'    PanResponder.create({','    PanResponder.create(thuGiu({')
thay(P,'    }),\n  ).current;\n  const goiOp','    })),\n  ).current;\n  const goiOp')
thay(P,'export const GIU = 500;','export const GIU = 500;\nconst thuGiu = <T,>(x: T): T => ((globalThis as any).thuVuot = x);')
thay(P,"          onMessage={(m) => (m.nativeEvent.data === 'cinema'","          onMessage={(m) => (m.nativeEvent.data.startsWith('COOKIE ') && (((globalThis as any).thuCookie ??= {})[c.id] = m.nativeEvent.data.slice(7)), m.nativeEvent.data === 'cinema' && (((globalThis as any).thuLen ??= {})[c.id] = Date.now()), m.nativeEvent.data === 'cinema'")
thay(P,"  const [tt, setTt] = useState<'nap' | 'ok' | 'khong' | 'trang'>('nap');","  const [tt, setTt] = useState<'nap' | 'ok' | 'khong' | 'trang'>('nap');\n  ((globalThis as any).thuTT ??= {})[c.id] = tt;")
# trang báo về: còn thấy nút Đồng ý tất cả không, có video đang chạy không
thay(P,"const GIAU_COOKIE = `(function(){","const GIAU_COOKIE = `setTimeout(function(){var b=[].slice.call(document.querySelectorAll('button')).find(function(e){return /Đồng ý tất cả/.test(e.textContent)});var v=document.querySelector('video');window.ReactNativeWebView&&ReactNativeWebView.postMessage('COOKIE '+(b?(b.getClientRects().length?'con':'an'):'khong-co')+' video='+(v?(v.currentTime>0?'chay':'dung'):'khong'));},15000);(function(){")
thay(P,"      <FlatList\n","      <FlatList\n        ref={thuList}\n")
thay(P,"  if (!hien) return null;",open('ci-dn/dieukhien.txt',encoding='utf-8').read()+"\n  if (!hien) return null;")
