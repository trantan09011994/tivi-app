/// Trang mở trên PC: kéo thả phim, phụ đề, tiếng rời, font hoặc cả thư mục. Không tải gì từ mạng ngoài.
enum TrangPC {
  static let html = #"""
<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gửi phim vào iPhone</title>
<style>
*{box-sizing:border-box;margin:0}body{background:#000;color:#eceef0;font:16px/1.4 "Segoe UI",system-ui,-apple-system,sans-serif;min-height:100vh}
main{max-width:860px;margin:0 auto;padding:36px 24px}header{display:flex;justify-content:space-between;align-items:baseline;gap:16px;flex-wrap:wrap}h1{font-size:25px}
.g{color:#9aa0a6;font-size:14px}#tha{display:block;width:100%;border:2px dashed #ff8a1f99;border-radius:18px;background:#ff8a1f0d;color:inherit;font:inherit;text-align:center;padding:40px 20px;margin-top:18px;cursor:pointer}
#tha.keo,#tha:hover{background:#ff8a1f22;border-color:#ff8a1f}#tha:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #ffb673;outline-offset:3px}
#tha b{display:block;font-size:19px;font-weight:600;margin:10px 0 8px}.nut{margin-top:12px;display:flex;gap:10px;flex-wrap:wrap}
button.p{background:#1c1d20;color:#eceef0;border:0;border-radius:20px;padding:10px 18px;font:600 14px/1.3 inherit;font-family:inherit;cursor:pointer}button.p:hover{background:#2a2c30}button.c{background:#ff8a1f;color:#140a00}
.f{background:#141518;border-radius:12px;padding:13px 18px;margin-top:10px}.f div:first-child{display:flex;justify-content:space-between;gap:16px;font-weight:600}.f span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.f span:last-child{color:#9aa0a6;font-size:14px;font-weight:500;white-space:nowrap}.f i{display:block;height:4px;border-radius:2px;background:#2a2c30;margin-top:10px;overflow:hidden}.f u{display:block;height:4px;background:#ff8a1f;width:0}
.f.ok u{background:#6cc49b}.f.loi u{background:#e5534b}.f.loi span:last-child{color:#ff8d86}
#ma{max-width:520px;margin:16vh auto 0;text-align:center}#bao{min-height:22px;margin-top:12px;color:#ffb673;font-size:14px}[hidden]{display:none!important}
</style></head><body>
<main id="ma" hidden><h1>Chưa nối được iPhone</h1><p class="g" style="margin:10px 0 18px">Mở Xem phim, bấm Nhận phim từ PC trên iPhone. PC và iPhone phải chung Wi-Fi.</p><button class="p c" id="lai" type="button">Thử lại</button></main>
<main id="gui" hidden><header><h1>Gửi phim vào iPhone</h1><span class="g" id="trong"></span></header>
<button id="tha" type="button"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#ff8a1f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V6M6.500 11.500L12 6l5.500 5.500"/></svg><b>Kéo thả phim, phụ đề, tiếng rời hoặc cả thư mục vào đây</b><span class="g">MKV, MP4, AVI, MOV, TS, WebM · SRT, ASS, VTT · FLAC, MP3, AAC, AC3, DTS · font TTF, OTF</span></button>
<div class="nut"><button class="p" id="cf" type="button">Chọn file</button><button class="p" id="ct" type="button">Chọn thư mục</button></div>
<p id="bao" role="status"></p><div id="ds"></div>
<p class="g" style="margin-top:18px">Thả phim cùng phụ đề và tiếng rời một lượt, app tự ghép với nhau. Giữ màn "Nhận từ PC" mở trên iPhone tới khi xong. Đứt mạng thì thả lại đúng file đó, app nhận tiếp từ chỗ dở.</p></main>
<input type="file" id="i1" multiple hidden><input type="file" id="i2" webkitdirectory hidden>
<script>
'use strict';
const $=i=>document.getElementById(i);let duoi=new Set,hang=[],chay=false,lo=ma();
function ma(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
const gb=n=>n>=1e9?(n/1e9).toFixed(n>=1e10?0:1).replace('.',',')+' GB':n>=1e6?Math.round(n/1e6)+' MB':Math.max(1,Math.round(n/1e3))+' KB';
const du=(p,o)=>p+'?'+new URLSearchParams(o);
async function goi(p,o){const r=await fetch(du(p,o),{cache:'no-store'});let j={};try{j=await r.json()}catch{}return{ma:r.status,...j}}
async function vao(){let r;try{r=await goi('/vao')}catch{return hien(false)}if(r.ma!==200)return hien(false);duoi=new Set(r.duoi);$('trong').textContent='iPhone còn trống '+gb(r.trong);history.replaceState(null,'','/');hien(true)}
function hien(o){$('gui').hidden=!o;$('ma').hidden=o}
$('lai').onclick=vao;
const e2=f=>f.name.split('.').pop().toLowerCase();
function them(fs){fs=[...fs].filter(f=>f.size>0);const nhan=fs.filter(f=>duoi.has(e2(f))),bo=fs.length-nhan.length;
 $('bao').textContent=bo?'Bỏ qua '+bo+' file app không đọc được':(fs.length?'':'Không thấy file nào');
 nhan.sort((a,b)=>a.size-b.size);for(const f of nhan){const d=document.createElement('div');d.className='f';d.innerHTML='<div><span></span><span>Đang chờ</span></div><i><u></u></i>';d.querySelector('span').textContent=f.name;$('ds').append(d);hang.push({f,d})}
 lam()}
async function lam(){if(chay)return;chay=true;while(hang.length){const x=hang.shift();await gui(x)}chay=false;const l=lo;lo=ma();try{await goi('/xong',{lo:l});const r=await goi('/vao');if(r.ma===200)$('trong').textContent='iPhone còn trống '+gb(r.trong)}catch{}}
const ngu=t=>new Promise(r=>setTimeout(r,t));
// Mỗi file cắt thành mảnh, gửi SO mảnh cùng lúc: nhanh hơn một đường dài, đứt mạng chỉ mất mảnh đang dở.
const SO=4;
async function gui({f,d}){const s=d.querySelector('span:last-child'),u=d.querySelector('u'),hong=t=>{d.className='f loi';s.textContent=t},id={ten:f.name,size:f.size,sua:f.lastModified,lo};
 const xong=()=>{u.style.width='100%';d.className='f ok';s.textContent='Xong'};let moc=0,t0=0,b0=0,v=0;
 for(let lan=0;lan<30;lan++){let r;try{r=await goi('/do',id)}catch{s.textContent='Mất kết nối, đang nối lại…';await ngu(2000);continue}
  if(r.du)return xong();if(r.ma!==200)return hong(r.loi||'Lỗi');
  const M=r.manh,n=Math.ceil(f.size/M),co=new Set(r.co),cho=[],dang=new Map,dai=i=>Math.min(M,f.size-i*M);for(let i=0;i<n;i++)if(!co.has(i))cho.push(i);
  let da=[...co].reduce((a,i)=>a+dai(i),0),loi=null,du=false;t0=performance.now();b0=da;
  if(da>moc){moc=da;lan=0}
  const ve=()=>{let x=da;for(const b of dang.values())x+=b;const t=performance.now();if(t-t0>1000){const m=Math.max(0,x-b0)/(t-t0)*1000;v=v?v*.6+m*.4:m;t0=t;b0=x}
   u.style.width=x/f.size*100+'%';s.textContent=gb(x)+' / '+gb(f.size)+(v?' · '+gb(v)+'/giây':'')};
  const tho=async()=>{while(cho.length&&!loi){const i=cho.shift();dang.set(i,0);const k=await day(f,{...id,i},i*M,dai(i),b=>{dang.set(i,b);ve()});dang.delete(i);
   if(k.ma===200){da+=dai(i);du=du||k.du}else loi=loi||k;ve()}};
  await Promise.all(Array.from({length:SO},tho));
  if(du)return xong();
  if(loi&&loi.ma&&loi.ma!==200)return hong(loi.loi||'Lỗi');
  s.textContent='Mất kết nối, đang nối lại…';await ngu(1500)}
 hong('Không nối được iPhone, thả lại để gửi tiếp')}
function day(f,q,tu,dai,bao){return new Promise(x=>{const r=new XMLHttpRequest;let h;const canh=()=>{clearTimeout(h);h=setTimeout(()=>r.abort(),20000)},het=k=>{clearTimeout(h);x(k)};r.open('POST',du('/gui',q));
 r.upload.onprogress=e=>{canh();bao(e.loaded)};
 r.onload=()=>{let j={};try{j=JSON.parse(r.responseText)}catch{}het({...j,ma:r.status})};r.onerror=r.onabort=()=>het({ma:0});canh();r.send(f.slice(tu,tu+dai))})}
const doc=e=>e.isFile?new Promise(r=>e.file(f=>r([f]),()=>r([]))):new Promise(r=>{const rd=e.createReader(),a=[];(function n(){rd.readEntries(async es=>{if(!es.length)return r((await Promise.all(a.map(doc))).flat());a.push(...es);n()},()=>r([]))})()});
addEventListener('dragover',e=>{e.preventDefault();$('tha').classList.add('keo')});addEventListener('dragleave',e=>{if(!e.relatedTarget)$('tha').classList.remove('keo')});
addEventListener('drop',async e=>{e.preventDefault();$('tha').classList.remove('keo');if($('gui').hidden)return;const es=[...e.dataTransfer.items].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()).filter(Boolean);them(es.length?(await Promise.all(es.map(doc))).flat():e.dataTransfer.files)});
$('tha').onclick=$('cf').onclick=()=>$('i1').click();$('ct').onclick=()=>$('i2').click();for(const i of['i1','i2'])$(i).onchange=e=>{them(e.target.files);e.target.value=''};
addEventListener('beforeunload',e=>{if(chay)e.preventDefault()});vao();
</script></body></html>
"""#
}
