# Đo tốc độ gửi phim vào app: cu = 4.12.2 (một đường), moi = 4 mảnh cùng lúc. Đo thẳng và đo khi mạng trễ, rớt gói như Wi-Fi.
import subprocess,os,time,re,json,http.client,urllib.parse,hashlib,threading,signal
U=os.environ['UDID'];MOI=os.environ['BAN']=='moi';R='/tmp/kq';ID='com.trantan.xemtivi';T0=time.time();os.makedirs(R,exist_ok=True)
nk=open(R+'/tiendo.txt','w',buffering=1);kq=[]
def noi(*a): x=f'{time.time()-T0:5.0f} '+' '.join(map(str,a)); print(x,flush=True); nk.write(x+'\n')
def ghi(t,ok,x=''): kq.append(f"{'DAT ' if ok else 'HONG'} {t} {x}"); noi(kq[-1]); open(R+'/ketqua.txt','w').write('\n'.join(kq)+'\n')
def lenh(*c,t=60):
    p=subprocess.Popen(c,stdout=open('/tmp/ra','w'),stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
    try: p.wait(t)
    except subprocess.TimeoutExpired: noi('QUA GIO',c[:4]); os.killpg(p.pid,signal.SIGKILL)
    return open('/tmp/ra',errors='replace').read()
F=R+'/app.log'
app=subprocess.Popen(['xcrun','simctl','launch','--console-pty',U,ID],stdout=open(F,'w'),stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
def cho(m,s):
    t=time.time()
    while time.time()-t<s:
        r=re.search(m,open(F,errors='replace').read())
        if r: return r
        time.sleep(1)
r=cho(r'THU moCong (\{.*\})',420); ghi('mở cổng',bool(r),r and r[1]); K=json.loads(r[1]).get('ma','') if r else ''
if MOI: r=cho(r'THU cong (\{[^\n]*"san"[^\n]*\})',20); time.sleep(3); s=open(F,errors='replace').read(); ghi('cổng 80 mở được','"cong":80' in s)
CONG=80 if MOI and '"cong":80' in open(F,errors='replace').read() else 53319
def chupHinh():
    da=0
    while app.poll() is None:
        for x in re.findall(r'THU js CHUP (\S+)',open(F,errors='replace').read())[da:]:
            da+=1
            if x.startswith(('phong','xem','loi')):
                p=subprocess.Popen(['xcrun','simctl','io',U,'screenshot',f'{R}/{x}.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,stdin=subprocess.DEVNULL)
                try: p.wait(30)
                except subprocess.TimeoutExpired: p.kill()
        time.sleep(1)
threading.Thread(target=chupHinh,daemon=True).start()
def goi(m,p,q,b=None,dut=None,h={}):
    c=http.client.HTTPConnection('127.0.0.1',CONG,timeout=60)
    c.putrequest(m,p+'?'+urllib.parse.urlencode(q))
    for k,v in h.items(): c.putheader(k,v)
    if b is not None: c.putheader('Content-Length',str(len(b)))
    c.endheaders()
    if b is not None:
        if dut: c.send(b[:dut]); time.sleep(.5); c.close(); return 0,{}
        c.send(b)
    x=c.getresponse(); d=x.read(); c.close()
    try: return x.status,json.loads(d)
    except Exception: return x.status,d
def gui(ten,b,dut=0):
    q={'ten':ten,'size':len(b),'lo':'L'+ten,'k':K}; t=time.time()
    if not MOI:
        s,j=goi('GET','/do',q); s,j=goi('POST','/gui',{**q,'tu':j.get('co',0)},b); return s,time.time()-t
    for lan in range(6):
        s,j=goi('GET','/do',q)
        if j.get('du'): return 200,time.time()-t
        M=j['manh'];n=-(-len(b)//M);cl=[i for i in range(n) if i not in j['co']];loi=[];du=[];L=threading.Lock()
        if lan: noi('gửi tiếp, còn',len(cl),'/',n,'mảnh')
        def tho():
            nonlocal dut
            while True:
                with L:
                    if not cl or loi: return
                    i=cl.pop(0);cat=dut and i==dut
                    if cat: dut=0
                try: s,j=goi('POST','/gui',{**q,'i':i},b[i*M:(i+1)*M],M//2 if cat else None)
                except Exception as e: s,j=0,{}
                with L: (du if j.get('du') else [] if s==200 else loi).append((i,s))
        T=[threading.Thread(target=tho) for _ in range(4)];[x.start() for x in T];[x.join() for x in T]
        if du: return 200,time.time()-t
    return 0,time.time()-t
def dung(ten,b):
    d=lenh('xcrun','simctl','get_app_container',U,ID,'data').strip()+'/Documents/Phim/'+ten
    try: x=open(d,'rb').read(); os.remove(d); return hashlib.sha1(x).digest()==hashlib.sha1(b).digest()
    except Exception as e: return repr(e)
try:
    s,d=goi('GET','/',{}); ghi('trang thả file',s==200 and b'iPhone' in d,s)
    if MOI:
        ghi('trang lạ bị chặn',goi('GET','/vao',{},h={'Origin':'http://trang-la.com'})[0]==403); ghi('không cần mật khẩu',goi('GET','/vao',{})[0]==200)
        ghi('chặn file lạ',goi('GET','/do',{'ten':'a.exe','size':10})[0]==415)
    B=os.urandom(800_000_000)
    for i in (1,2):
        s,t=gui(f'do {i}.flac',B); ghi(f'thẳng lần {i}',s==200 and dung(f'do {i}.flac',B) is True,f'{len(B)/t/1e6:.0f} MB/giây')
    if MOI:
        b=B[:200_000_000]; s,t=gui('dut.flac',b,dut=5); ghi('đứt giữa chừng rồi gửi tiếp',s==200 and dung('dut.flac',b) is True,s)
    def pipe(ten,cfg,n):
        open('/tmp/pf','w').write(f'dummynet-anchor "x"\nanchor "x"\n'); 
        noi(lenh('sudo','-n','sh','-c',f'dnctl pipe 1 config {cfg}; pfctl -f /tmp/pf; printf "dummynet quick on lo0 proto tcp from any to any port {CONG} pipe 1\\ndummynet quick on lo0 proto tcp from any port {CONG} to any pipe 1\\n" | pfctl -a x -f -; pfctl -E; dnctl list')[-300:].replace('\n',' | '))
        for i in (1,2):
            b=B[:n]; s,t=gui(f'{ten} {i}.flac',b); ghi(f'{ten} ({cfg}) lần {i}',s==200 and dung(f'{ten} {i}.flac',b) is True,f'{len(b)/t/1e6:.1f} MB/giây')
    pipe('wifi tot','bw 600Mbit/s delay 3ms queue 300 plr 0.0005',300_000_000)
    pipe('wifi yeu','bw 300Mbit/s delay 8ms queue 100 plr 0.005',100_000_000)
    lenh('sudo','-n','sh','-c','pfctl -d; dnctl -q flush')
    if MOI:
        for f in ('thu 1.vi.srt','thu 1.flac','thu 1.mkv','thu 8.mp4','thu 9.mp4'):
            b=open('ci-thu/mau/'+f,'rb').read(); q={'ten':f,'size':len(b),'lo':'thu'}; goi('GET','/do',q); M=16<<20
            for i in range(-(-len(b)//M)): s,_=goi('POST','/gui',{**q,'i':i},b[i*M:(i+1)*M])
            ghi('gửi '+f,s==200)
            if f=='thu 1.flac': lenh('xcrun','simctl','io',U,'screenshot',R+'/nhan.png',t=30)
        goi('GET','/xong',{'lo':'thu'}); r=cho(r'THU js HET|THU js LOIJS',600); s=open(F,errors='replace').read(); ghi('phát phim vừa gửi, kèm sub và tiếng rời',bool(r) and 'HET' in r[0] and 'flac roi DAT' in s)
        for l in re.findall(r'THU js ((?:HINH|TIENG|PHUDE|TUA|LOIJS) .*)',s): kq.append('  '+l.strip()[:160])
except Exception as e: ghi('chạy hết bài',False,repr(e))
if MOI:
    import shutil
    try:
        d=lenh('xcrun','simctl','get_app_container',U,ID,'data').strip()+'/Documents/Nhat-ky/nhat-ky.txt'; x=open(d,errors='replace').read(); shutil.copy(d,R+'/nhat-ky.txt')
        for t in ('====','NHAN XONG','PHIM','DO cpuApp','LUONG','PHONG','TUA','TONG'): ghi('nhật ký có '+t,t in x,x.count(t))
    except Exception as e: ghi('nhật ký',False,repr(e))
ghi('app không văng',app.poll() is None)
s=open(F,errors='replace').read(); open(F,'w').write('\n'.join(l for l in s.split('\n') if 'data race' not in l)[-400000:])
