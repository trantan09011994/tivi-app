# Chạy kịch bản phát phim 3 lượt trên iOS 17.5. Thấy hình đứng thì lấy vết của mọi luồng (sample) để biết kẹt ở đâu.
import subprocess,os,time,re,shutil,signal
U=os.environ['UDID'];CHUP=os.environ['BAN']=='phim';R='/tmp/kq';ID='com.trantan.xemtivi';T0=time.time()
os.makedirs(R,exist_ok=True); nk=open(R+'/tiendo.txt','w',buffering=1); kq=[]
def noi(*a): x=f'{time.time()-T0:6.0f} '+' '.join(map(str,a)); print(x,flush=True); nk.write(x+'\n')
def chay(cmd,t,ra=None):
    # Giết cả nhóm khi quá giờ: tiến trình con còn giữ ống thì subprocess.run sẽ chờ mãi (lượt trước treo vì vậy).
    f=open(ra or '/tmp/ra.txt','wb'); p=subprocess.Popen(cmd,stdout=f,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
    try: p.wait(t)
    except subprocess.TimeoutExpired:
        noi('QUA GIO',cmd[:4])
        try: os.killpg(p.pid,signal.SIGKILL)
        except OSError: pass
        return None
    return open(ra or '/tmp/ra.txt',errors='replace').read()
def ghi(t,ok,x=''): kq.append(f"{'DAT ' if ok else 'HONG'} {t} {x}"); noi(kq[-1]); open(R+'/ketqua.txt','w').write('\n'.join(kq)+'\n')
d=None
for i in range(5):
    x=chay(['xcrun','simctl','get_app_container',U,ID,'data'],120)
    if x and x.strip().startswith('/'): d=x.strip()+'/Documents/Phim'; break
    time.sleep(20)
os.makedirs(d,exist_ok=True)
for f in os.listdir('ci-thu/mau'):
  if f.startswith('thu 1'): shutil.copy('ci-thu/mau/'+f,d)
def pid():
    x=chay(['pgrep','-f','XemTivi.app/XemTivi$'],10); return x.split()[0] if x and x.split() else None
def luot(n):
    F=f'{R}/app{n}.log'; out=open(F,'wb')
    app=subprocess.Popen(['xcrun','simctl','launch','--console-pty','--terminate-running-process',U,ID],stdout=out,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
    da=set();mau=0;t=time.time();xong=False;s=''
    while time.time()-t<300:
        time.sleep(1); s=open(F,errors='replace').read()
        for x in re.findall(r'THU js CHUP (\S+)',s):
            if x not in da:
                da.add(x)
                if CHUP: subprocess.Popen(['xcrun','simctl','io',U,'screenshot','/tmp/chup.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,stdin=subprocess.DEVNULL)
        # Đang phát mà 4 giây liền không có khung mới, cách cuối phim hơn 3 giây.
        dg=[l for l in s.split('\n') if '[SWDiag]' in l][-4:]
        dung=len(dg)==4 and all('enq=+0' in l and 'rate=1.00' in l and 'dclk=1.0' in l for l in dg) and float(re.search(r'clk=([\d.-]+)',dg[-1])[1])<55
        if (dung or 'TUATREO' in s) and mau<3:
            p=pid(); noi('LUOT',n,'HINH DUNG',dg[-1][:140] if dg else ''); 
            if p: mau+=1; chay(['sample',p,'2','-mayDie','-file',f'{R}/mau{n}-{mau}.txt'],90)
        if 'THU js HET' in s or 'THU js LOIJS' in s: xong=True; break
        if app.poll() is not None: break
    ghi(f'lượt {n}: app không văng',app.poll() is None); ghi(f'lượt {n}: hết kịch bản',xong,f'{time.time()-t:.0f} giây'); ghi(f'lượt {n}: hình không đứng',mau==0)
    for l in re.findall(r'THU js ((?:HINH|TIENG|PHUDE|TUA|TUATREO|DONG|LOIJS) .*)',s): kq.append(f'  {n} '+l.strip()[:200])
    open(R+'/ketqua.txt','w').write('\n'.join(kq)+'\n')
    open(F,'w').write('\n'.join(l for l in s.split('\n') if 'data race' not in l))
    chay(['xcrun','simctl','terminate',U,ID],60)
    try: os.killpg(app.pid,signal.SIGKILL)
    except OSError: pass
for n in range(1,41):
    if time.time()-T0>3000: break
    luot(n)
    if not any(f'lượt {n}:' in x and x.startswith('HONG') for x in kq): os.remove(f'{R}/app{n}.log')
    elif sum('hình không đứng' in x and x.startswith('HONG') for x in kq)>=3: break
