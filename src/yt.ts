// 4.6.6: thẻ YouTube. Trang tìm và chọn video là m.youtube.com; bấm một video thì phát ở khung trên bằng trình phát nhúng
// chính thức của YouTube (IFrame API). App không đụng vào quảng cáo hay nút của trình phát.
import { useSyncExternalStore } from 'react';
import type { Channel } from './channels';

export const isYt = (c: Channel) => !!c.yt;
export type YtVideo = { id: string; title: string; list?: string };
export const ytChannel = (v: YtVideo): Channel => ({
  id: `yt-${v.id}`, group: 'XEM', yt: v.id, ytList: v.list, n: 'YouTube', name: v.title || 'Video YouTube', tag: 'YouTube', web: `https://m.youtube.com/watch?v=${v.id}`, c: ['#ff4e45', '#8c1410'],
});
export const ytId = (url: string) => /(?:[?&]v=|\/shorts\/|\/embed\/|\/live\/|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url)?.[1] ?? '';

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
  +'ytm-compact-channel-renderer{zoom:.62}ytm-search grid-shelf-view-model,ytm-browse yt-searchbox{display:none!important}'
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

const RES: Record<string, number> = { highres: 4320, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };
// YouTube tự chọn mức hình theo cỡ khung: trang dựng rộng ${W} điểm (máy 3x là 1920 điểm ảnh) nên mức hợp cỡ là 1080p.
const W = 640;
export const ytHtml = (id: string, sound: boolean, list = '') => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" id="vp" content="width=${W},user-scalable=no"><meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p,iframe{position:fixed;left:0;top:0;width:100%;height:100%;border:0}</style></head><body><div id="p"></div><script>
var RES=${JSON.stringify(RES)},want=${sound},P,ok=false,run=false,ten='';setTimeout(function(){if(!ok)say('yterr:mang')},15000);
function say(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(m)}
function res(q){say('res:'+(RES[q]||0))}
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
// 4.7.4: nút riêng của app (controls:0, lớp nút vẽ bằng app trong Player.tsx). "Nút YouTube" dựng lại trình phát có nút gốc
// đúng chỗ đang xem, để vẫn chọn được Chất lượng như trước.
var ctrl=0,cc='',rr=1;
function mk(at){if(P&&P.destroy){try{P.destroy()}catch(x){}var o=document.getElementById('p');if(o&&o.tagName!=='DIV')o.remove();if(!document.getElementById('p')){var d=document.createElement('div');d.id='p';document.body.appendChild(d)}}ok=false;P=new YT.Player('p',{width:'100%',height:'100%',videoId:'${id}',playerVars:{autoplay:1,playsinline:1,rel:0,hl:'vi',cc_lang_pref:'vi',iv_load_policy:3,controls:ctrl,fs:0,start:Math.floor(at)${list ? `,listType:'playlist',list:'${list}'` : ''}},events:{
onReady:function(){ok=true;setAt=Date.now();if(!want)P.mute();P.playVideo();say('cinema');try{P.loadModule('captions')}catch(x){}if(rr!==1)try{P.setPlaybackRate(rr)}catch(x){}setTimeout(function(){sub(cc)},cc?800:2500)},
onStateChange:function(e){var d=P.getVideoData&&P.getVideoData();if(d&&d.title&&d.title!==ten){ten=d.title;say('ytten:'+ten)}if(e.data===1&&P.getPlaybackQuality)res(P.getPlaybackQuality());if(e.data===0)say('yt:0');tell()},
onPlaybackQualityChange:function(e){res(e.data)},
onError:function(e){say('cinema');say('yterr:'+e.data)}}})}
// Phụ đề: nạp phần phụ đề để biết video có những tiếng nào (kể cả phụ đề tự động), rồi tắt; người xem chọn mới hiện.
var TR={},auto=null;
function sub(v){try{if(!v)return P.unloadModule('captions');P.loadModule('captions');[300,1200].forEach(function(t){setTimeout(function(){if(cc===v&&TR[v])try{P.setOption('captions','track',TR[v])}catch(x){}},t)})}catch(x){}}
var qc=false,qt=-1,qa=Date.now();
function tell(){if(!ok)return;var nt=P.getCurrentTime()||0,ps=P.getPlayerState();if(nt!==qt||ps===2||ps===0||ps===5){qt=nt;qa=Date.now()}qc=Date.now()-qa>1500;var t=[];try{var l=P.getOption('captions','tracklist')||[],k=P.getOption('captions','track');if(k&&k.kind==='asr'&&k.languageCode)auto=k;if(auto)l=l.concat([auto]);t=l.map(function(x){var i=x.vss_id||x.languageCode;TR[i]=x;return{id:i,n:x.displayName||x.languageName||x.languageCode}})}catch(x){}
say('ctl:'+JSON.stringify({t:P.getCurrentTime()||0,d:P.getDuration()||0,p:P.getPlayerState()===1,w:P.getPlayerState()===3,ad:qc,r:P.getPlaybackRate(),rs:P.getAvailablePlaybackRates(),sub:t,cc:cc,goc:!!ctrl}))}
window.__xtCtl=function(k,v){if(!ok)return;
if(k==='play'){P.getPlayerState()===1?P.pauseVideo():P.playVideo()}
else if(k==='seek'){P.seekTo(Math.max(0,P.getCurrentTime()+v),true)}
else if(k==='to'){P.seekTo(v,true)}
else if(k==='rate'){P.setPlaybackRate(v)}
else if(k==='cc'){cc=v;sub(v)}
else if(k==='goc'){ctrl=v?1:0;rr=P.getPlaybackRate()||1;mk(P.getCurrentTime()||0)}
setTimeout(tell,200)};
function onYouTubeIframeAPIReady(){mk(${Math.floor(pos[id] ?? 0)});
setInterval(function(){if(ok&&P.getPlayerState()===1)say((P.getVideoData().video_id||'${id}')!=='${id}'?'yt:0':'yt:'+Math.floor(P.getCurrentTime()))},5000);
setInterval(tell,1000)}
</script><script src="https://www.youtube.com/iframe_api" onerror="say('yterr:mang')"></script></body></html>`;
// Trang chứa trình phát cần một địa chỉ gốc để YouTube nhận ra nơi nhúng (thiếu thì báo lỗi 153); YouTube dặn dùng mã app.
export const YT_BASE = 'https://com.trantan.xemtivi.nhe/';
