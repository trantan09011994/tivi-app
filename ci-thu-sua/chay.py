# Cài app lên máy ảo, chép phim mẫu vào, mở app, chụp màn hình theo lệnh CHUP trong thu-log.txt.
import subprocess,os,time
U=os.environ['UDID'];ID='com.trantan.tiendophim';R='/tmp/kq';os.makedirs(R,exist_ok=True)
def c(*a): return subprocess.run(a,capture_output=True,text=True,timeout=120).stdout.strip()
subprocess.run(['xcrun','simctl','launch',U,ID],timeout=120); time.sleep(8); subprocess.run(['xcrun','simctl','terminate',U,ID])
D=c('xcrun','simctl','get_app_container',U,ID,'data'); print('DATA',D)
os.makedirs(D+'/Documents/sua-nhap',exist_ok=True)
for f in ['thu.mp4','ngang.mp4']: subprocess.run(['cp','/tmp/'+f,D+'/Documents/sua-nhap/'+f])
L=D+'/Documents/thu-log.txt'
if os.path.exists(L): os.remove(L)
app=subprocess.Popen(['xcrun','simctl','launch','--console-pty',U,ID],stdout=open(R+'/app.log','w'),stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
da=0;t=time.time()
while time.time()-t<600:
    s=open(L).read() if os.path.exists(L) else ''
    ds=s.splitlines()
    for x in ds[da:]:
        print(x,flush=True)
        if x.startswith('CHUP '): subprocess.run(['xcrun','simctl','io',U,'screenshot',f'{R}/{x[5:].strip()}.png'],timeout=60,capture_output=True)
    da=len(ds)
    if 'HET' in ds: break
    time.sleep(1)
subprocess.run(['xcrun','simctl','io',U,'screenshot',R+'/cuoi.png'],timeout=60,capture_output=True)
open(R+'/ketqua.txt','w').write(s if os.path.exists(L) else 'KHONG CO thu-log.txt\n')
