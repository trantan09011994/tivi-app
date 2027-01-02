# Chạy Trình duyệt trên máy ảo: nghe kịch bản báo về, chụp màn hình khi được gọi, ghi ketqua.txt.
import subprocess,os,time,threading,urllib.parse
from http.server import BaseHTTPRequestHandler,HTTPServer
U=os.environ['UDID'];R='/tmp/kq';os.makedirs(R,exist_ok=True);T0=time.time();kq=[];het=threading.Event()
nk=open(R+'/tiendo.txt','w',buffering=1)
def noi(x): x=f'{time.time()-T0:5.0f} {x}'; print(x,flush=True); nk.write(x+'\n')
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        m=urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get('m',[''])[0]; noi(m)
        if m.startswith('CHUP '):
            try: subprocess.run(['xcrun','simctl','io',U,'screenshot',f'{R}/{m[5:]}.png'],timeout=40,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            except Exception as e: noi('chup loi '+repr(e))
        if m.startswith(('DAT','HONG')): kq.append(m); open(R+'/ketqua.txt','w').write('\n'.join(kq)+'\n')
        if m=='HET': het.set()
        self.send_response(200); self.end_headers(); self.wfile.write(b'ok')
srv=HTTPServer(('127.0.0.1',8765),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
log=open(R+'/app.log','w')
app=subprocess.Popen(['xcrun','simctl','launch','--console-pty',U,'com.trantan.xemtivi'],stdout=log,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
ok=het.wait(1800); noi('xong' if ok else 'QUA GIO')
if not ok: subprocess.run(['xcrun','simctl','io',U,'screenshot',f'{R}/zz-qua-gio.png'],timeout=40)
