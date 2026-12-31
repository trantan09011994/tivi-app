# Mở app nguyên bản trên máy ảo iOS 17: có văng không, văng thì lấy vết lỗi bằng lldb.
import subprocess,time,os,glob,shutil,re
U=os.environ['UDID'];R='/tmp/kq';os.makedirs(R,exist_ok=True);kq=[]
ID='com.trantan.xemtivi'
def sm(*a,t=120,ra=None):
    try: return subprocess.run(['xcrun','simctl',*a],stdout=ra or subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=t)
    except subprocess.TimeoutExpired: print('qua gio',a,flush=True)
def song(p):
    try: os.kill(p,0); return True
    except OSError: return False
def nhatky(lan):
    with open(f'{R}/nhatky{lan}.txt','w') as f:
        sm('spawn',U,'log','show','--last','4m','--style','compact','--predicate',f'(eventMessage CONTAINS "{ID}" AND (process == "SpringBoard" OR process == "runningboardd" OR process == "ReportCrash")) OR (process == "XemTivi" AND messageType >= 16)',ra=f,t=200)
    d=open(f'{R}/nhatky{lan}.txt',errors='replace').read()[-400000:]; open(f'{R}/nhatky{lan}.txt','w').write(d)
def chay(lan,lldb,giay):
    f=f'{R}/mo{lan}.log'; open(f,'w').close()
    r=sm('launch',*(['--wait-for-debugger'] if lldb else []),f'--stdout={f}',f'--stderr={f}',U,ID,t=400)
    m=re.search(r': (\d+)',r.stdout if r else ''); 
    if not m: kq.append(f'HONG lần {lan} không mở được {r and r.stdout}'); return
    p=int(m[1]); d=None
    if lldb:
        g=open(f'{R}/lldb{lan}.txt','w')
        d=subprocess.Popen(['xcrun','lldb','--batch','-p',str(p),'-o','process handle SIGUSR1 SIGUSR2 SIGPIPE -n false -p true -s false','-o','continue',
          '-k','thread info','-k','thread backtrace','-k','register read','-k','disassemble --pc --count 12','-k','thread backtrace all','-k','quit'],stdin=subprocess.DEVNULL,stdout=g,stderr=subprocess.STDOUT)
    t=time.time(); chup=0
    while time.time()-t<giay and song(p) and (d is None or d.poll() is None):
        if time.time()-t>chup: sm('io',U,'screenshot',f'{R}/mo{lan}-{chup}.png',t=40); chup+=12 if chup<48 else 48
        time.sleep(1)
    s=time.time()-t; ok=song(p) and (d is None or d.poll() is None)
    if d:
        try: d.wait(60 if not ok else 1)
        except subprocess.TimeoutExpired: pass
    kq.append(f"{'DAT ' if ok else 'HONG'} mở lần {lan}{' (lldb)' if lldb else ''}: {'còn chạy sau' if ok else 'văng sau'} {s:.0f} giây"); print(kq[-1],flush=True)
    if ok and not lldb:
        sm('openurl',U,'xemtivi://phim'); time.sleep(30); sm('io',U,'screenshot',f'{R}/phim{lan}.png')
        kq.append(f"{'DAT ' if song(p) else 'HONG'} vào mục Xem phim lần {lan}")
    if d and d.poll() is None: d.kill()
    if not ok: nhatky(lan)
    sm('terminate',U,ID); time.sleep(5)
    open(R+'/ketqua-mo.txt','w').write('\n'.join(kq)+'\n')
chay(1,False,180); chay(2,False,150); chay(3,False,150)
time.sleep(30)
for f in glob.glob(os.path.expanduser('~/Library/Logs/DiagnosticReports/**/*.ips'),recursive=True)+glob.glob('/Library/Logs/DiagnosticReports/**/*.ips',recursive=True):
    if 'XemTivi' in f: shutil.copy(f,R)
