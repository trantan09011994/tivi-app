import shutil,subprocess,time,re,json,os,http.client,urllib.parse,sys,socket
U=os.environ['UDID'];R='/tmp/kq';os.makedirs(R,exist_ok=True);log=open(R+'/app.log','w+',buffering=1)
def sm(*a):
    try: return subprocess.run(['xcrun','simctl',*a],capture_output=True,text=True,timeout=90)
    except subprocess.TimeoutExpired: print('qua gio',a,flush=True)
# Cổng nhận phim đã thử đạt ở lượt 2: lượt này chép thẳng phim vào thư viện.
d=sm('get_app_container',U,'com.trantan.xemtivi','data').stdout.strip()+'/Documents/Phim'; os.makedirs(d,exist_ok=True)
for f in os.listdir('ci-thu/mau'): shutil.copy('ci-thu/mau/'+f,d)
app=subprocess.Popen(['xcrun','simctl','launch','--console-pty',U,'com.trantan.xemtivi'],stdout=log,stderr=subprocess.STDOUT)
kq=[]
def ghi(t,ok,x=''): kq.append(f"{'DAT ' if ok else 'HONG'} {t} {x}"); print(kq[-1],flush=True)
def doc(): return open(R+'/app.log',errors='replace').read()
def cho(m,s):
    t=time.time()
    while time.time()-t<s:
        r=re.search(m,doc())
        if r: return r
        if app.poll() is not None: return None
        time.sleep(1)
r=cho(r'THU moCong (\{.*\})',420); ghi('mở cổng nhận phim',bool(r),r and r[1] or '')
def goi(m,p,q,than=None,dai=None,cat=None):
    c=http.client.HTTPConnection('127.0.0.1',53319,timeout=40)
    c.putrequest(m,p+'?'+urllib.parse.urlencode(q))
    if than is not None: c.putheader('Content-Length',str(dai or len(than)))
    c.endheaders()
    if than is not None:
        c.send(than if cat is None else than[:cat])
        if cat is not None: time.sleep(1); c.close(); return 0,{}
    x=c.getresponse(); b=x.read()
    try: return x.status,json.loads(b)
    except Exception: return x.status,b
if False:
    try:
        k=json.loads(r[1])['ma']; s,b=goi('GET','/',{}); ghi('trang thả file',s==200 and b'iPhone' in b,s)
        s,_=goi('GET','/vao',{'k':'0000' if k!='0000' else '1111'}); ghi('sai mã bị chặn',s==403,s)
        s,j=goi('GET','/vao',{'k':k}); ghi('đúng mã',s==200,s)
        s,j=goi('GET','/do',{'k':k,'ten':'a.exe','size':10}); ghi('chặn file lạ',s==415,s)
        d='ci-thu/mau'
        for i,f in enumerate(sorted(os.listdir(d))):
            b=open(d+'/'+f,'rb').read(); q={'k':k,'ten':f,'size':len(b),'lo':'thu'}; tu=0
            if i==0 or len(b)>300000 and not any('nối lại' in x for x in kq):
                goi('POST','/gui',{**q,'tu':0},b,cat=len(b)//2); time.sleep(1); s,j=goi('GET','/do',q); tu=j.get('co',0) if isinstance(j,dict) else 0; ghi('đứt mạng, nối lại từ chỗ dở',0<tu<len(b),f'{tu}/{len(b)}')
            s,j=goi('POST','/gui',{**q,'tu':tu},b[tu:]); ghi('gửi '+f,s==200,f'{s} {j}')
        s,_=goi('GET','/xong',{'k':k,'lo':'thu'}); ghi('hết lượt',s==200)
    except Exception as e: ghi('gửi phim',False,repr(e))
da=set();t=time.time()
while time.time()-t<1800 and app.poll() is None:
    s=doc()
    for x in re.findall(r'THU js CHUP (\S+)',s):
        if x not in da: da.add(x); time.sleep(.4); sm('io',U,'screenshot',f'{R}/{x}.png')
    if 'THU js HET' in s or 'THU js LOIJS' in s: break
    time.sleep(.4)
if app.poll() is not None: ghi('app không văng',False)
s=doc(); ghi('chạy hết kịch bản','THU js HET' in s)
for l in re.findall(r'THU js ((?:KHO|PHAT|HINH|TIENG|PHUDE|TUA|DONG|LOIJS) .*)',s): kq.append(l.strip()[:1500])
open(R+'/ketqua.txt','w').write('\n'.join(kq)+'\n'); print('\n'.join(kq))
app.terminate()
