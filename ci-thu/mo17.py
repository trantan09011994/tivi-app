# Mở app nguyên bản trên máy ảo iOS 17: có văng không, văng thì lấy nhật ký.
import subprocess,time,os,glob,shutil,sys
U=os.environ['UDID'];R='/tmp/kq';os.makedirs(R,exist_ok=True);kq=[]
def sm(*a,t=90):
    try: return subprocess.run(['xcrun','simctl',*a],capture_output=True,text=True,timeout=t)
    except subprocess.TimeoutExpired: print('qua gio',a,flush=True)
ID='com.trantan.xemtivi'
for lan in (1,2):
    f=open(f'{R}/mo{lan}.log','w')
    a=subprocess.Popen(['xcrun','simctl','launch','--console-pty',U,ID],stdout=f,stderr=subprocess.STDOUT)
    t=time.time()
    while time.time()-t<100 and a.poll() is None:
        time.sleep(1)
    s=time.time()-t; ok=a.poll() is None
    kq.append(f"{'DAT ' if ok else 'HONG'} mở lần {lan}: {'còn chạy sau' if ok else 'văng sau'} {s:.0f} giây")
    sm('io',U,'screenshot',f'{R}/mo{lan}.png')
    if ok and lan==2:
        sm('openurl',U,'xemtivi://phim'); time.sleep(25); sm('io',U,'screenshot',f'{R}/phim.png')
        kq.append(f"{'DAT ' if a.poll() is None else 'HONG'} vào mục Xem phim")
    sm('terminate',U,ID); a.kill(); print(kq[-1],flush=True); time.sleep(3)
open(R+'/ketqua-mo.txt','w').write('\n'.join(kq)+'\n')
time.sleep(20)
for f in glob.glob(os.path.expanduser('~/Library/Logs/DiagnosticReports/**/XemTivi*.ips'),recursive=True): shutil.copy(f,R)
