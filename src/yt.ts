// 4.6.6: thẻ YouTube. Trang tìm và chọn video là m.youtube.com; bấm một video thì phát ở khung trên bằng trình phát nhúng
// chính thức của YouTube (IFrame API). App không đụng vào quảng cáo hay nút của trình phát.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Channel } from './channels';

export const isYt = (c: Channel) => !!c.yt;
export type YtVideo = { id: string; title: string; list?: string };
export const ytChannel = (v: YtVideo): Channel => ({
  id: `yt-${v.id}`, group: 'XEM', yt: v.id, ytList: v.list, n: 'YouTube', name: v.title || 'Video YouTube', tag: 'YouTube', web: `https://m.youtube.com/watch?v=${v.id}`, c: ['#ff4e45', '#8c1410'],
});
export const ytId = (url: string) => /(?:[?&]v=|\/shorts\/|\/embed\/|\/live\/|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url)?.[1] ?? '';

// Mức hình đã chọn cho YouTube, nhớ cho các video sau. 0 là Tự động (iPhone tự chọn theo cỡ khung).
let muc = 1080;
void AsyncStorage.getItem('yt.muc').then((v) => v && (muc = Number(v) || 0)).catch(() => {});
export const getMuc = () => muc;
export const setMuc = (h: number) => ((muc = h), void AsyncStorage.setItem('yt.muc', String(h)).catch(() => {}));

// Chỗ đang xem của từng video, để về Tivi từ ngăn ứng dụng thì xem tiếp đúng chỗ.
const pos: Record<string, number> = {};
export const keepPos = (id: string, t: number) => void (pos[id] = t);

// Tên thật của video do trình phát báo (video kế trong danh sách phát, video gợi ý thì lúc bấm chưa biết tên).
const titles: Record<string, string> = {};
const subs = new Set<() => void>();
export const setTitle = (chId: string, t: string) => void (titles[chId] = t, subs.forEach((f) => f()));
export const useYtTitle = (c: Channel) => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => (c.yt && titles[c.id]) || c.name);

// Khung trên hỏi thẻ YouTube mở trang xem của một video (chủ video không cho phát ở khung nhúng).
let opener: ((id: string) => void) | null = null;
export const onOpen = (f: ((id: string) => void) | null) => void (opener = f);
export const openInTab = (id: string) => opener?.(id);

// Video dọc hay ngang: hỏi trang giới thiệu công khai của YouTube (oEmbed, vài trăm byte), nhớ lại cho lần sau.
const tall: Record<string, Promise<boolean>> = {};
export const isTall = (id: string) =>
  (tall[id] ??= fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/shorts/${id}`)
    .then((r) => r.json())
    .then((j: { width?: number; height?: number }) => (j.height ?? 0) > (j.width ?? 0))
    .catch(() => (delete tall[id], false)));

// Giao diện tối có sẵn của YouTube (lựa chọn lưu ở cookie PREF, f6=400), nền đổi sang đen như app.
export const DARK_JS = `(function(){try{
  if(!/(^|\\.)youtube\\.com$/.test(location.hostname))return;
  var m=/(?:^|; )PREF=([^;]*)/.exec(document.cookie),v=m?m[1]:'';
  if(!/(^|&)f6=400(&|$)/.test(v)){v=v.split('&').filter(function(x){return x&&x.indexOf('f6=')!==0}).concat('f6=400').join('&');document.cookie='PREF='+v+'; domain=.youtube.com; path=/; max-age=31536000; secure';if(!sessionStorage.getItem('xt.toi')){sessionStorage.setItem('xt.toi','1');location.reload();return}}
  var go=function(){var h=document.documentElement;if(!h)return setTimeout(go,0);var s=document.createElement('style');
  s.textContent=':root,html,body,ytm-app,[dark]{--yt-spec-base-background:#000!important;--yt-spec-general-background-a:#000!important;--yt-spec-brand-background-solid:#000!important;--yt-spec-brand-background-primary:#000!important;--ytm-app-background:#000!important}html,body,ytm-app,ytm-mobile-topbar-renderer,.mobile-topbar-header,ytm-pivot-bar-renderer,ytm-browse,ytm-search,ytm-feed-filter-chip-bar-renderer,.chip-bar{background-color:#000!important}';
  h.appendChild(s)};go();
}catch(e){}})();true;`;

// Màn 6s nhỏ: app có ô tìm và nút riêng nên ẩn thanh trên, thanh dưới của trang; mỗi video một hàng (hình nhỏ bên trái).
export const SLIM_JS = `(function(){try{
  if(!/(^|\\.)youtube\\.com$/.test(location.hostname))return;
  var css='ytm-mobile-topbar-renderer,.mobile-topbar-header,ytm-pivot-bar-renderer,ytm-search-sub-menu-renderer,ytm-reel-shelf-renderer{display:none!important}ytm-app{padding-top:0!important;padding-bottom:0!important}.page-container{padding-top:0!important}'
  +'ytm-video-with-context-renderer ytm-media-item{display:flex!important;flex-direction:row!important;align-items:flex-start!important;gap:10px;padding:5px 12px!important;margin:0!important}'
  +'ytm-video-with-context-renderer .media-item-thumbnail-container{flex:0 0 138px!important;width:138px!important;height:78px!important;margin:0!important;padding:0!important;position:relative!important}'
  +'ytm-video-with-context-renderer ytm-thumbnail-cover{width:138px!important;height:78px!important;padding:0!important;margin:0!important;border-radius:8px!important;overflow:hidden!important}'
  +'ytm-video-with-context-renderer .media-item-details{flex:1 1 0!important;min-width:0!important;padding:0!important;margin:0!important}'
  +'ytm-video-with-context-renderer .media-channel{display:none!important}ytm-video-with-context-renderer .media-item-info{padding:0!important;margin:0!important}'
  +'ytm-video-with-context-renderer .media-item-headline{font-size:14px!important;line-height:18px!important;max-height:54px!important;-webkit-line-clamp:3!important;margin:0 0 3px!important}'
  +'ytm-video-with-context-renderer .media-item-menu{margin-right:-10px!important}'
  +'ytm-compact-channel-renderer{zoom:.62}ytm-search grid-shelf-view-model,ytm-browse yt-searchbox,ytm-search-bar-entry-point-view-model{display:none!important}'
  +'ytm-rich-section-renderer:has(ytm-search-bar-entry-point-view-model){display:none!important}'
  +'.ytPageHeaderViewModelBannerContainer,yt-page-header-view-model yt-description-preview-view-model,yt-page-header-view-model yt-attribution-view-model{display:none!important}yt-page-header-view-model{zoom:.7}';
  var go=function(){var h=document.documentElement;if(!h)return setTimeout(go,0);var s=document.createElement('style');s.textContent=css;h.appendChild(s)};go();
}catch(e){}})();true;`;

// Gợi ý khi gõ tìm: dịch vụ gợi ý công khai của Google cho YouTube. Lỗi thì thôi, vẫn tìm được.
export const suggest = (q: string): Promise<string[]> =>
  fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&gl=VN&ie=utf8&oe=utf8&q=${encodeURIComponent(q)}`)
    .then((r) => r.json())
    .then((j: [string, string[]]) => j[1].filter((x) => typeof x === 'string').slice(0, 7))
    .catch(() => []);

// Trong trang YouTube: bấm vào video thì báo cho app thay vì mở trang xem.
export const PICK_JS = `(function(){
  if (window.__xtYt) return; window.__xtYt = true;
  // Video trong danh sách không tự chạy thử (nhẹ máy, đỡ tốn mạng); Shorts và trang xem để nguyên.
  setInterval(function () {
    if (/^\\/(shorts|watch|live)/.test(location.pathname)) return;
    [].forEach.call(document.querySelectorAll('video'), function (v) {
      if (v.closest('ytm-shorts-lockup-view-model, ytm-reel-shelf-renderer, ytm-reel-player-overlay-renderer')) return;
      if (!v.paused) v.pause();
      var box = v.closest('[class*="inline" i], [id*="inline" i]') || v;
      if (box && box.style.display !== 'none') box.style.setProperty('display', 'none', 'important');
    });
  }, 400);
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h0 = a.getAttribute('href') || '', m = /(?:[?&]v=|\\/shorts\\/|\\/live\\/)([\\w-]{11})(?![\\w-])/.exec(h0), li = /[?&]list=((?:PL|UU|OLAK)[\\w-]+)/.exec(h0);
    if (!m) return;
    e.preventDefault(); e.stopImmediatePropagation();
    [].forEach.call(document.querySelectorAll('video'), function (v) { v.pause(); }); // Shorts đang chạy trong trang thì dừng
    var box = a, t = '';
    for (var i = 0; i < 7 && box && !t; i++, box = box.parentElement) {
      var h = box.querySelector && box.querySelector('h3,h4,.media-item-headline,[class*="headline"],[class*="metadata-title"]');
      t = h ? (h.textContent || '').trim() : '';
    }
    window.ReactNativeWebView.postMessage(JSON.stringify({ yt: m[1], list: li ? li[1] : '', title: (t || a.getAttribute('aria-label') || '').slice(0, 140) }));
  }, true);
  // Trang tự phát có tiếng (Shorts) thì báo app tắt tiếng khung trên, dừng thì báo trả tiếng lại.
  var keu = false;
  setInterval(function () {
    var k = [].some.call(document.querySelectorAll('video'), function (v) { return !v.paused && !v.muted && v.volume > 0 && v.currentTime > 0; });
    if (k !== keu) { keu = k; window.ReactNativeWebView.postMessage(JSON.stringify({ keu: k })); }
  }, 600);
})();true;`;
export const HUSH_JS = `[].forEach.call(document.querySelectorAll('video'),function(v){v.pause()});true;`;

// Chạy BÊN TRONG khung nhúng của YouTube (tiêm vào mọi khung). iPhone xem YouTube bằng luồng HLS: danh sách mức hình của YouTube
// lúc đó chỉ có "360p" và "Tự động", mà Tự động thì iPhone chọn theo cỡ khung nên kẹt 480p. Ở đây đọc bảng mức có sẵn trong luồng
// rồi cho trình phát mở đúng mức người xem chọn. Ngoài ra ẩn hàng nút gốc (app đã có nút riêng) khi không có quảng cáo,
// và báo app biết lúc nào có quảng cáo để nhường chạm. Không đụng vào quảng cáo.
export const embJs = (want: number) => `(function(){
if(window===top||!/(^|\\.)youtube(-nocookie)?\\.com$/.test(location.hostname)||!/^\\/embed/.test(location.pathname)||window.__xtEmb)return;window.__xtEmb=1;
var want=${want},cap=1e4,cur=null,L=[],D=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'src');
Object.defineProperty(HTMLMediaElement.prototype,'src',{configurable:true,enumerable:true,get:function(){return this.__m||D.get.call(this)},set:function(u){u=String(u);var hls=/\\/hls_variant\\//.test(u);if(hls&&this.__m===u)return;
this.__m=hls?u:null;this.__u=u;this.__h=null;if(hls){cur=this;L=[];cap=1e4;watch(this);if(want){var v=this,q=v.__h=[];v.__go=0;setTimeout(function(){if(v.__h===q)free(v)},3000)}else D.set.call(this,u);read(u,this)}else{D.set.call(this,u);if(cur===this){cur=null;L=[]}}}});
// Đã chọn mức: chờ đọc xong bảng mức (chừng 0,2 giây) rồi mở thẳng mức đó một lần, trình phát gọi phát trong lúc chờ thì giữ lại.
var MP=HTMLMediaElement.prototype,play=MP.play,pause=MP.pause,load=MP.load;
MP.play=function(){var v=this;v.__go=1;return v.__h?new Promise(function(a,b){v.__h.push([a,b])}):play.call(v)};
MP.pause=function(){this.__go=0;return pause.call(this)};
MP.load=function(){if(!this.__h)return load.call(this)};
function free(v){var q=v.__h;if(!q)return;v.__h=null;v.__u='';apply();if(!v.__u){v.__u=v.__m;D.set.call(v,v.__m)}
if(v.__go)play.call(v).then(function(){q.forEach(function(x){x[0]()})},function(e){q.forEach(function(x){x[1](e)})})}
function read(u,v){fetch(u).then(function(r){return r.text()}).then(function(t){if(v.__m!==u)return;var a=t.split('\\n'),o={};
for(var i=0;i<a.length;i++){var m=/^#EXT-X-STREAM-INF:.*RESOLUTION=(\\d+)x(\\d+)/.exec(a[i]);if(!m)continue;var j=i+1;while(a[j]&&a[j].charAt(0)==='#')j++;var h=Math.min(+m[1],+m[2]),b=+(/BANDWIDTH=(\\d+)/.exec(a[i])||[])[1]||0;if(/^https:/.test(a[j]||'')&&(!o[h]||o[h].b<b))o[h]={h:h,b:b,u:a[j].trim()}}
L=Object.keys(o).map(function(k){return o[k]}).sort(function(x,y){return y.h-x.h});if(v.__h)free(v);else apply()}).catch(function(){if(v.__m===u)free(v)})}
function apply(){var v=cur;if(!v||!v.__m||v.__h)return;var w=Math.min(want||1e4,cap),to=v.__m;
if(L.length&&(want||cap<1e4)){var g=L.filter(function(x){return x.h<=w})[0]||L[L.length-1];to=g.u}
if(to===v.__u)return;var t=v.currentTime,live=v.duration===Infinity,run=v.__go===undefined?!v.paused:!!v.__go,r=v.playbackRate;v.__u=to;D.set.call(v,to);
var ok=function(){v.removeEventListener('loadedmetadata',ok);if(v.__u!==to)return;if(!live&&t>1&&Math.abs(v.currentTime-t)>1)v.currentTime=t;if(r!==1)v.playbackRate=r;if(run)play.call(v).catch(function(){})};
v.addEventListener('loadedmetadata',ok);if(run)play.call(v).catch(function(){})}
// Mạng yếu: đứng hình quá 6 giây thì tự hạ một mức cho video này; mức lỗi thì trả về Tự động.
function watch(v){if(v.__w)return;v.__w=1;var s=0;setInterval(function(){if(v!==cur||v.__u===v.__m||v.paused||v.readyState>2){s=0;return}if(++s<12)return;s=0;var w=Math.min(want||1e4,cap),i=0;while(i<L.length-1&&L[i].h>w)i++;if(i<L.length-1){cap=L[i+1].h;apply()}},500);
v.addEventListener('error',function(e){if(v===cur&&v.__m&&v.__u!==v.__m){e.stopImmediatePropagation();L=[];want=0;cap=1e4;apply()}},true)}
window.addEventListener('message',function(e){if(e.source!==parent||!e.data||typeof e.data.xtq!=='number')return;want=e.data.xtq;cap=1e4;apply()});
function css(){var h=document.documentElement;if(!h)return setTimeout(css,0);var s=document.createElement('style');s.textContent='html:not(.xtad) .ytPlayerControlsContainerHost,html:not(.xtad) .ytp-chrome-top,html:not(.xtad) .ytp-chrome-bottom,html:not(.xtad) .ytp-gradient-top,html:not(.xtad) .ytp-gradient-bottom,html:not(.xtad) .ytp-unmute,html:not(.xtad) .ytp-pause-overlay,html:not(.xtad) .ytp-watermark,html:not(.xtad) .ytp-large-play-button,html:not(.xtad) .ytp-endscreen-content,html:not(.xtad) .ytp-ce-element{display:none!important}';h.appendChild(s)}css();
setInterval(function(){var p=document.getElementById('movie_player');if(!p)return;var ad=p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting');document.documentElement.classList.toggle('xtad',ad);
var v=cur||document.querySelector('video'),h=v&&!ad?Math.min(v.videoHeight,v.videoWidth):0;
parent.postMessage({xt:1,ad:ad,h:h,q:want,qs:L.map(function(x){return x.h})},'*')},500);
})();true;`;

// YouTube tự chọn mức hình theo cỡ khung: trang dựng rộng ${W} điểm (máy 3x là 1920 điểm ảnh) nên mức hợp cỡ là 1080p.
const W = 640;
export const ytHtml = (id: string, sound: boolean, list = '') => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" id="vp" content="width=${W},user-scalable=no"><meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p,iframe{position:fixed;left:0;top:0;width:100%;height:100%;border:0}</style></head><body><div id="p"></div><script>
var want=${sound},P,ok=false,run=false,ten='';setTimeout(function(){if(!ok)say('yterr:mang')},15000);
function say(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(m)}
// Khung nhúng (embJs) báo: có quảng cáo không, mức hình thật, các mức có sẵn.
var I=null,ih=0;window.addEventListener('message',function(e){var d=e.data;if(!d||d.xt!==1||!/youtube(-nocookie)?\\.com$/.test(e.origin))return;d.at=Date.now();var ch=!I||I.ad!==d.ad||I.q!==d.q||(I.qs||[]).length!==d.qs.length;I=d;if(d.h&&d.h!==ih){ih=d.h;say('res:'+ih)}if(ch)tell()});
// Bản 6s: đổi tiếng giữa tivi và YouTube thì iPhone hay dừng luôn video: đang phát mà bị dừng thì phát tiếp.
// Người xem bấm loa ngay trong trình phát YouTube thì báo app, để nút loa của app và khung kia đổi theo.
var setAt=0,playAt=0,dif=0;
function keep(){if(!ok||Date.now()-playAt>1500)return;[400,1100,2000].forEach(function(t){setTimeout(function(){if(ok&&P.getPlayerState()===2&&document.visibilityState==='visible')P.playVideo()},t)})}
window.__xtKeep=keep;
window.__xtSound=function(on){want=on;setAt=Date.now();dif=0;if(ok){on?P.unMute():P.mute();keep()}};
setInterval(function(){if(!ok)return;if(P.getPlayerState()===1)playAt=Date.now();
if(Date.now()-setAt<1500||P.getPlayerState()!==1||P.isMuted()!==want){dif=0;return}
if(++dif>1){dif=0;want=!want;setAt=Date.now();say('tieng:'+(want?1:0))}},400);
window.__xtResume=function(){if(ok&&run&&document.visibilityState==='visible'){run=false;P.playVideo()}};
window.__xtWide=function(w){document.getElementById('vp').setAttribute('content','width='+(w||${W})+',user-scalable=no')};
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')run=ok&&(P.getPlayerState()===1||Date.now()-playAt<1500)});
// Nút riêng của app (controls:0, lớp nút vẽ trong MediaCtl.tsx).
var cc='',rr=1;
function mk(at){P=new YT.Player('p',{width:'100%',height:'100%',videoId:'${id}',playerVars:{autoplay:1,playsinline:1,rel:0,hl:'vi',cc_lang_pref:'vi',iv_load_policy:3,controls:0,fs:0,start:Math.floor(at)${list ? `,listType:'playlist',list:'${list}'` : ''}},events:{
onReady:function(){ok=true;setAt=Date.now();if(!want)P.mute();P.playVideo();say('cinema');try{P.loadModule('captions')}catch(x){}if(rr!==1)try{P.setPlaybackRate(rr)}catch(x){}setTimeout(function(){sub(cc)},cc?800:2500)},
onStateChange:function(e){var d=P.getVideoData&&P.getVideoData();if(d&&d.title&&d.title!==ten){ten=d.title;say('ytten:'+ten)}if(e.data===0)say('yt:0');tell()},
onError:function(e){say('cinema');say('yterr:'+e.data)}}})}
// Phụ đề: nạp phần phụ đề để biết video có những tiếng nào (kể cả phụ đề tự động), rồi tắt; người xem chọn mới hiện.
var TR={},auto=null;
function sub(v){try{if(!v)return P.unloadModule('captions');P.loadModule('captions');[300,1200].forEach(function(t){setTimeout(function(){if(cc===v&&TR[v])try{P.setOption('captions','track',TR[v])}catch(x){}},t)})}catch(x){}}
var qc=false,qt=-1,qa=Date.now();
function tell(){if(!ok)return;var nt=P.getCurrentTime()||0,ps=P.getPlayerState();if(nt!==qt||ps===2||ps===0||ps===5){qt=nt;qa=Date.now()}qc=Date.now()-qa>1500;var t=[];try{var l=P.getOption('captions','tracklist')||[],k=P.getOption('captions','track');if(k&&k.kind==='asr'&&k.languageCode)auto=k;if(auto)l=l.concat([auto]);t=l.map(function(x){var i=x.vss_id||x.languageCode;TR[i]=x;return{id:i,n:x.displayName||x.languageName||x.languageCode}})}catch(x){}
say('ctl:'+JSON.stringify({t:P.getCurrentTime()||0,d:P.getDuration()||0,p:P.getPlayerState()===1,w:P.getPlayerState()===3,ad:I&&Date.now()-I.at<3000?I.ad:qc,q:I?I.q:0,qs:I?I.qs:[],end:P.getPlayerState()===0,r:P.getPlaybackRate(),rs:P.getAvailablePlaybackRates(),sub:t,cc:cc}))}
window.__xtCtl=function(k,v){if(!ok)return;
if(k==='play'){P.getPlayerState()===1?P.pauseVideo():P.playVideo()}
else if(k==='seek'){P.seekTo(Math.max(0,P.getCurrentTime()+v),true)}
else if(k==='to'){P.seekTo(v,true)}
else if(k==='rate'){rr=v;P.setPlaybackRate(v)}
else if(k==='cc'){cc=v;sub(v)}
else if(k==='q'){var f=document.querySelector('iframe');f&&f.contentWindow.postMessage({xtq:+v||0},'*')}
setTimeout(tell,200)};
function onYouTubeIframeAPIReady(){mk(${Math.floor(pos[id] ?? 0)});
setInterval(function(){if(ok&&P.getPlayerState()===1)say((P.getVideoData().video_id||'${id}')!=='${id}'?'yt:0':'yt:'+Math.floor(P.getCurrentTime()))},5000);
setInterval(tell,1000)}
</script><script src="https://www.youtube.com/iframe_api" onerror="say('yterr:mang')"></script></body></html>`;
// Trang chứa trình phát cần một địa chỉ gốc để YouTube nhận ra nơi nhúng (thiếu thì báo lỗi 153); YouTube dặn dùng mã app.
export const YT_BASE = 'https://com.trantan.xemtivi.nhe/';
