// 4.6.7: các trang xem video chính thức khác, mở ngay trong thẻ YouTube (tivi ở khung trên vẫn chạy).
// Không gắn bộ chặn quảng cáo (XTNoAds): phần miễn phí của các trang này sống nhờ quảng cáo.
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Channel } from './channels';
import { Press, Text } from './ui';

// 4.7.9: pl = khung phát của trang (để ẩn ở thẻ thông tin), tim = trang tìm, login = trang đăng nhập (Cài đặt).
export type Site = { id: string; name: string; url: string; note: string; color: string; play?: string; pl?: string; tim?: string; login?: string };
export const SITES: { title: string; list: Site[] }[] = [
  { title: 'Phim và show Việt', list: [
    { id: 'vieon', name: 'VieON', url: 'https://vieon.vn/', note: 'Phát khung trên', color: '#3ac882', play: '^https://vieon\\.vn/[^?#]+\\.html', pl: '#PLAYER_CONTAINER', tim: 'https://vieon.vn/tim-kiem/', login: 'https://vieon.vn/auth/' },
    { id: 'tv360', name: 'TV360', url: 'https://tv360.vn/', note: 'Phát khung trên', color: '#ee0033', play: '^https://(m\\.)?tv360\\.vn/(video|movie|tv)/' },
  ] },
  { title: 'Phim Hàn, Trung, Thái và anime', list: [
    { id: 'wetv', name: 'WeTV', url: 'https://wetv.vip/vi', note: 'Phát khung trên', color: '#ff7a22', play: '^https://wetv\\.vip/(\\w\\w/)?play/', pl: '#internal-player-wrapper', login: 'https://wetv.vip/vi' },
    { id: 'iq', name: 'iQIYI', url: 'https://www.iq.com/?lang=vi_vn', note: 'Xem trong thẻ', color: '#00cc36' },
    { id: 'bili', name: 'Bilibili', url: 'https://www.bilibili.tv/vi', note: 'Xem trong thẻ', color: '#00a1d6' },
    { id: 'viki', name: 'Viki', url: 'https://www.viki.com/?locale=vi', note: 'Xem trong thẻ', color: '#1f7cf0' },
  ] },
  { title: 'Video ngắn và tài liệu', list: [
    { id: 'ted', name: 'TED', url: 'https://www.ted.com/talks', note: 'Phát khung trên', color: '#e62b1e', play: '^https://www\\.ted\\.com/talks/\\w+' },
    { id: 'vimeo', name: 'Vimeo', url: 'https://vimeo.com/watch', note: 'Phát khung trên', color: '#1ab7ea', play: '^https://vimeo\\.com/\\d{6,}', pl: '.js-player', tim: 'https://vimeo.com/search', login: 'https://vimeo.com/log_in' },
    { id: 'dm', name: 'Dailymotion', url: 'https://www.dailymotion.com/vn', note: 'Xem trong thẻ', color: '#4a6cff' },
    { id: 'nasa', name: 'NASA+', url: 'https://plus.nasa.gov/', note: 'Xem trong thẻ', color: '#2f6bd8' },
  ] },
];

// Chạy trong mọi khung của trang (trình phát hay nằm trong iframe): báo có tiếng để app tắt tiếng tivi, nghe lệnh dừng.
export const NOISE_JS = `(function(){
  if(window.__xtNoise)return;window.__xtNoise=true;var keu=false,V=function(){return [].slice.call(document.querySelectorAll('video'))};
  window.addEventListener('message',function(e){if(e.data!=='xt-hush')return;V().forEach(function(v){v.pause()});for(var i=0;i<frames.length;i++)frames[i].postMessage('xt-hush','*')});
  setInterval(function(){var k=V().some(function(v){return !v.paused&&!v.muted&&v.volume>0&&v.currentTime>0});
    if(k!==keu){keu=k;window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({keu:k}))}},600);
})();true;`;
export const HUSH_ALL = `window.postMessage('xt-hush','*');true;`;
// Bấm một phim ở trang chọn: báo app phát ở khung trên thay vì mở trang xem.
export const pickJs = (s: Site) => !s.play ? '' : `(function(){
  if(window.top!==window||window.__xtPick)return;window.__xtPick=true;var re=new RegExp(${JSON.stringify(s.play)}),last=location.href,im=0;
  function V(){[].forEach.call(document.querySelectorAll('video'),function(v){v.pause()})}
  document.addEventListener('play',function(){if(Date.now()<im)V()},true);
  function go(u,t){im=Date.now()+12000;V();window.ReactNativeWebView.postMessage(JSON.stringify({phim:u,title:(t||'').replace(/\\s+/g,' ').replace(/^\\s*(Xem ngay|Chi tiết) /,'').replace(/^avatar$/,'').trim().slice(0,140)}))}
  document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a||!re.test(a.href))return;
    e.preventDefault();e.stopImmediatePropagation();var g=a.querySelector('img[alt]');go(a.href,a.getAttribute('title')||a.getAttribute('aria-label')||(g&&g.alt)||a.textContent)},true);
  // Trang đổi địa chỉ bằng mã (không có liên kết) sang trang xem: lùi lại và phát ở khung trên.
  setInterval(function(){var h=location.href;if(h===last)return;var was=re.test(last),tv=/\\/tv\\/[^?#]+/,a=tv.exec(last),b=tv.exec(h);last=h;if(a&&b){if(a[0]!==b[0])go(h,'');return}if(!was&&re.test(h)&&!/\\/tv\\//.test(h)){go(h,'');history.back()}},300);
})();true;`;
// 4.7.9 anh: VieON, WeTV, Vimeo giống thẻ TV360: bấm phim là phát ở khung trên, còn thẻ mở trang thông tin của phim
// (tên, mô tả, danh sách tập, phim tương tự). Trình phát của trang trong thẻ bị ẩn, luôn dừng, và không cho tải luồng phim
// (để không phát hai nơi, không bị trang tính là xem hai máy). Bấm tập khác: khung trên đổi tập.
export const infoJs = (s: Site) => !s.play ? '' : `(function(){
  if(window.top!==window||window.__xtInfo)return;window.__xtInfo=true;
  var re=new RegExp(${JSON.stringify(s.play)}),PL=${JSON.stringify(s.pl || '')},last=location.href,told='';
  function say(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o))}
  function xem(){return re.test(location.href)}
  var CHAN=/\\.m3u8|\\.mpd|\\.m4s|\\.ts(\\?|$)|\\/(drm|license|widevine|fairplay)|vimeocdn\\.com\\/.*(playlist|segment|\\.mp4)|vod-adaptive/i;
  function chan(u){try{return xem()&&CHAN.test(String(u&&u.url||u))}catch(e){return false}}
  var F=window.fetch;if(F)window.fetch=function(u){if(chan(u))return new Promise(function(){});return F.apply(this,arguments)};
  var O=XMLHttpRequest.prototype.open,S=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open=function(m,u){this.__xtNo=chan(u);return O.apply(this,arguments)};
  XMLHttpRequest.prototype.send=function(){if(this.__xtNo)return;return S.apply(this,arguments)};
  function V(){return [].slice.call(document.querySelectorAll('video'))}
  function lang(){if(!xem())return;V().forEach(function(v){v.muted=true;v.autoplay=false;if(!v.paused)v.pause()})}
  document.addEventListener('play',lang,true);document.addEventListener('playing',lang,true);
  function ten(a){var g=a&&a.querySelector&&a.querySelector('img[alt]');return ((a&&(a.getAttribute('title')||a.getAttribute('aria-label')))||(g&&g.alt)||(a&&a.innerText)||'').replace(/\\s+/g,' ').trim().replace(/^(Xem ngay|Chi tiết|Xem)\\s+/i,'').slice(0,140)}
  function phat(u,t){if(told===u.split('#')[0])return;told=u.split('#')[0];say({phim:u,title:t||''})}
  // vừa bấm phim thì trang có thể tự đổi địa chỉ thêm (WeTV thêm tên tập): không phát lại lần hai
  var bam=0;document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(a&&re.test(a.href)){bam=Date.now();phat(a.href,ten(a))}},true);
  var css=document.createElement('style');css.textContent='html.xti [data-xt=pl]{display:none!important}';
  function khung(){var b=PL&&document.querySelector(PL),v=null,s0=0;
    V().forEach(function(x){var r=x.getBoundingClientRect();if(r.width*r.height>s0){s0=r.width*r.height;v=x}});
    var e=b||(v&&v.parentElement);if(!e)return null;var r=e.getBoundingClientRect();
    while(e.parentElement&&e.parentElement!==document.body){var q=e.parentElement.getBoundingClientRect();if(q.height>r.height*1.15+4||q.width>innerWidth+2)break;e=e.parentElement}
    return e}
  setInterval(function(){
    if(!css.isConnected)(document.head||document.documentElement).appendChild(css);
    var h=location.href;if(h!==last){var cung=h.indexOf(last.split(/[?#]/)[0]+'/')===0;last=h;if(xem()&&!cung&&Date.now()-bam>5000)phat(h,document.title);say({tai:h})}
    if(xem()){var k=khung();if(k&&k.getAttribute('data-xt')!=='pl'){[].forEach.call(document.querySelectorAll('[data-xt=pl]'),function(x){x.removeAttribute('data-xt')});k.setAttribute('data-xt','pl')}document.documentElement.classList.add('xti')}
    else document.documentElement.classList.remove('xti');
    lang();
  },400);
})();true;`;
export const siteOf = (id?: string) => SITES.flatMap((g) => g.list).find((s) => s.id === id);
export const siteChannel = (s: Site, url: string, title: string): Channel => ({
  id: `trang-${s.id}-${url.split(/[?#]/)[0]}`, group: 'XEM', yt: `trang:${s.id}`, site: s.id, n: 'XEM', name: title || s.name, tag: s.name,
  web: s.id === 'vimeo' ? url.replace(/^https:\/\/vimeo\.com\/(\d+).*$/, 'https://player.vimeo.com/video/$1?autoplay=1&playsinline=1') : url, c: [s.color, '#1a1a1c'],
});
// Trong khung trên: phóng trọn khung phát của trang (còn nguyên nút và quảng cáo của họ) cho kín, ẩn phần còn lại.
export const FRAME_JS = `(function(){
  if(window.top!==window||window.__xtSite)return;window.__xtSite=true;var want=false,box=null,told=false,rez=0,nhac=0,ten='',run=false,since=Date.now(),tell=false,list=false,at=location.href;
  function say(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(m)}
  function V(){return [].slice.call(document.querySelectorAll('video'))}
  function mute(){V().forEach(function(v){if(!want)v.muted=true})}
  window.__xtSound=function(on){want=on;V().forEach(function(v){v.muted=!on;if(on&&!v.volume)v.volume=1})};
  window.__xtResume=function(){if(run){run=false;V().forEach(function(v){if(v===big())v.play().catch(function(){})})}};
  // Nút "Chọn tập": hiện lại trang để chọn tập khác hay đăng nhập; đổi sang tập mới hoặc bấm lần nữa thì phóng kín lại.
  window.__xtPage=function(){list=!list;if(!list)auto=null;if(list){clear();told=false;say('page');say('tx:co');setTimeout(function(){var a=document.querySelector('a[href*="tap-"]');if(a)a.scrollIntoView({block:'center'})},500)}else since=Date.now()};
  // Khổ trang cố định 390 điểm để xoay ngang không làm trang dựng lại từ đầu (WeTV nạp lại trang khi khung đổi khổ).
  function vp(){var m=document.querySelector('meta[name=viewport]'),c='width=390,user-scalable=no';if(!m&&document.head){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m)}if(m&&m.content!==c)m.content=c}
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'){var b=big();run=!!b&&!b.paused}});
  document.addEventListener('play',mute,true);
  var css=document.createElement('style');css.textContent='html.xts,html.xts body{background:#000!important;overflow:hidden!important}html.xts [data-xs=up]{transform:none!important;filter:none!important;perspective:none!important;contain:none!important;will-change:auto!important;overflow:visible!important;opacity:1!important;clip-path:none!important;backdrop-filter:none!important}html.xts [data-xs=up]{z-index:2147483646!important}html.xts [data-xs=no]{visibility:hidden!important;opacity:0!important;pointer-events:none!important}html.xts [data-xs=box]{position:fixed!important;left:0!important;top:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;min-height:0!important;margin:0!important;padding:0!important;transform:none!important;border-radius:0!important;background:#000!important;z-index:2147483647!important}html.xts [data-xs=in]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;padding:0!important;margin:0!important}html.xts [data-xs-v]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important}';
  function big(){var b=null,s=0;V().forEach(function(v){var r=v.getBoundingClientRect(),a=r.width*r.height;if(a>s&&r.width>120){b=v;s=a}});return b}
  function clear(){[].forEach.call(document.querySelectorAll('[data-xs]'),function(e){e.removeAttribute('data-xs')});[].forEach.call(document.querySelectorAll('[data-xs-v]'),function(e){e.removeAttribute('data-xs-v')});document.documentElement.classList.remove('xts');box=null}
  function open(v){var r=v.getBoundingClientRect(),top=v.parentElement||v,mid=[],e;
    for(e=top.parentElement;e&&e!==document.body;e=e.parentElement){var q=e.getBoundingClientRect();if(q.width>r.width*1.1||q.height>r.height*1.25)break;mid.push(top);top=e}
    mid.forEach(function(x){x.setAttribute('data-xs','in')});v.setAttribute('data-xs-v','');top.setAttribute('data-xs','box');hide(top);document.documentElement.classList.add('xts');box=top;window.dispatchEvent(new Event('resize'))}
  function hide(top){for(var e=top;e&&e!==document.body;e=e.parentElement){if(e!==top)e.setAttribute('data-xs','up');[].forEach.call(e.parentElement?e.parentElement.children:[],function(x){if(x!==e&&!x.hasAttribute('data-xs')&&!/^(SCRIPT|STYLE|LINK)$/.test(x.tagName))x.setAttribute('data-xs','no')})}}
  // Vừa bấm mà trang hiện bảng hỏi (mua gói, đăng nhập) nằm ngoài khung phát thì hiện lại trang cho thấy bảng đó.
  // 4.7.8: chỉ tính bảng MỚI hiện sau lúc bấm (thanh đầu trang có chữ Mua gói không phải bảng hỏi); bảng tắt đi hoặc xoay máy thì tự về khung phát.
  var cham=0,pre=[],auto=null;function DLG(){return [].slice.call(document.querySelectorAll('[role=dialog],[class*="modal" i],[class*="popup" i],[class*="dialog" i]'))}
  document.addEventListener('click',function(){cham=Date.now();pre=DLG()},true);
  window.addEventListener('resize',function(){if(list&&auto){list=false;auto=null;since=Date.now()}});
  function hoi(){if(!box||Date.now()-cham>6000)return false;return DLG().some(function(x){
    if(pre.indexOf(x)>=0||box.contains(x)||x.contains(box))return false;var r=x.getBoundingClientRect();if(r.width<innerWidth*.5||r.height<80)return false;var fx=false;for(var y=x;y&&y!==document.documentElement;y=y.parentElement)if(getComputedStyle(y).position==='fixed')fx=true;return fx&&/VIP|mua gói|đăng ký gói|đăng nhập/i.test(x.innerText||x.textContent||'')&&(auto=x)})}
  // 4.7.4: nút riêng của app (Player.tsx): dừng/phát, tua, âm thanh (audioTracks của Safari), phụ đề (textTracks), tốc độ.
  var goc=false,ctk=0,NUT=[],khoa='',kt=0;
  // 4.7.6: nút của trang hiện trên hình (Bỏ qua giới thiệu, Tập tiếp theo, Bỏ qua quảng cáo khi được bấm…): lớp nút của app
  // che mất nên không bấm được. Báo tên lên app; app vẽ lại thành nút riêng, bấm thì bấm hộ đúng nút của trang.
  var NRE=/^(Bỏ qua( giới thiệu| quảng cáo| intro| tóm tắt)?|Tập (tiếp|kế)( theo)?|Xem tập (tiếp|kế)( theo)?|Xem tiếp|Phát tiếp|Skip( Intro| Ad| Recap)?|Next( Episode)?)\\s*[›>»]?$/i;
  function nut(){var o=[],seen=[];[].forEach.call(document.querySelectorAll('button,a,[role=button],div,span'),function(x){if(o.length>=3)return;var c=x.textContent||'';if(!c||c.length>60)return;var t=c.replace(/\\s+/g,' ').trim();if(!t||t.length>28||!NRE.test(t))return;
    if(x.disabled||x.getAttribute('aria-disabled')==='true'||x.closest('[data-xr]'))return;var r=x.getBoundingClientRect();if(r.width<8||r.height<8)return;var s=getComputedStyle(x);if(s.display==='none'||(s.visibility==='hidden'&&x.getAttribute('data-xs')!=='no'&&!x.closest('[data-xs=no]')))return;
    for(var i=0;i<seen.length;i++)if(seen[i].contains(x)||x.contains(seen[i]))return;seen.push(x);o.push(x)});NUT=o;return o.map(function(x){return (x.innerText||x.textContent||'').replace(/\\s+/g,' ').trim()})}
  function bam(x){try{['pointerdown','mousedown','pointerup','mouseup'].forEach(function(n){x.dispatchEvent(new (n[0]==='p'&&window.PointerEvent?PointerEvent:MouseEvent)(n,{bubbles:true,cancelable:true,view:window}))});x.click()}catch(e){}}
  // 4.7.7: tập trước / tập sau như app TV360: tìm trong chính trang liên kết của tập số ±1 cùng phim (…-tap-N…).
  function tap(d){var p=location.pathname,m=/^(.*)-tap-(\\d+)/.exec(p),base=m?m[1]:p.replace(/-[a-z0-9]{2,5}$/,''),n=(m?+m[2]:1)+d;if(n<1||base===p)return null;var re=new RegExp('-tap-'+n+'(\\\\b|-|$)'),o=null;
    [].some.call(document.querySelectorAll('a[href]'),function(a){try{var u=new URL(a.href,location.href);if(u.pathname.indexOf(base+'-tap-')===0&&re.test(u.pathname)){o=u.href;return true}}catch(e){}return false});return o}
  function tl(v){var a=[],t=[],i;if(v.audioTracks)for(i=0;i<v.audioTracks.length;i++){var x=v.audioTracks[i];a.push({id:String(i),n:x.label||x.language||('Âm thanh '+(i+1)),on:x.enabled})}
    if(v.textTracks)for(i=0;i<v.textTracks.length;i++){var y=v.textTracks[i];if(y.kind==='subtitles'||y.kind==='captions')t.push({id:String(i),n:(!/shaka|texttrack/i.test(y.label||'')&&y.label)||y.language||('Phụ đề '+(i+1)),on:y.mode==='showing'})}return{a:a,t:t}}
  function ctl(){var v=big();if(!v||!box)return;var k=tl(v),d=isFinite(v.duration)?v.duration:0;
    say('ctl:'+JSON.stringify({t:v.currentTime||0,d:d,p:!v.paused,w:v.readyState<3&&!v.paused,r:v.playbackRate,rs:[0.75,1,1.25,1.5,2],au:k.a,sub:k.t.map(function(x){return{id:x.id,n:x.n}}),cc:(k.t.filter(function(x){return x.on})[0]||{}).id||'',goc:goc,nut:nut(),tp:!!tap(-1),tn:!!tap(1)}))}
  window.__xtCtl=function(k,a){var v=big();if(!v)return;
    if(k==='play'){v.paused?v.play().catch(function(){}):v.pause()}
    else if(k==='seek'){v.currentTime=Math.max(0,(v.currentTime||0)+a)}
    else if(k==='to'){v.currentTime=a}
    else if(k==='rate'){v.playbackRate=a}
    else if(k==='au'&&v.audioTracks){for(var i=0;i<v.audioTracks.length;i++)v.audioTracks[i].enabled=String(i)===a}
    else if(k==='cc'&&v.textTracks){for(var j=0;j<v.textTracks.length;j++){var y=v.textTracks[j];if(y.kind==='subtitles'||y.kind==='captions')y.mode=String(j)===a?'showing':'disabled'}}
    else if(k==='goc'){goc=!!a}
    else if(k==='nut'&&NUT[a]){bam(NUT[a])}
    else if(k==='tap'){var u=tap(a);if(u){location.href=u;return}}
    setTimeout(ctl,150)};
  setInterval(function(){
    if(++ctk%2===0)ctl();
    if(!list&&hoi()){cham=0;window.__xtPage()}
    else if(list&&auto&&(!auto.isConnected||!auto.getBoundingClientRect().height)){list=false;auto=null;since=Date.now()}
    if(!css.isConnected)(document.head||document.documentElement).appendChild(css);
    vp();if(location.href!==at){at=location.href;list=false;since=Date.now();tell=false;ten='';say('tai:'+at)}
    mute();V().forEach(function(v){if(!v.hasAttribute('playsinline')){v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');v.playsInline=true}});
    if(box&&!(box.isConnected&&(box.querySelector('video')||box.id==='player-base-wrapper')))clear();
    var v=big();
    // 4.7.8: trang dựng lại khung phát (xoay ngang rồi dọc) mà video đã sang chỗ khác: bỏ khung cũ, nhịp sau phóng lại đúng khung có video
    if(box&&!list&&v&&v.readyState>=2&&!box.contains(v))clear();
    // 4.7.7: TV360 (đã đăng nhập) có lúc video chưa đủ hình mà trang đã hiện cả trang (đầu trang, mô tả, thanh "Tải app"):
    // trang TV360 thì phóng ngay khung #player-base-wrapper, không chờ hình.
    var w360=/(^|\\.)tv360\\.vn$/.test(location.hostname)&&document.getElementById('player-base-wrapper');
    if(!box&&!list&&w360&&(!v||w360.contains(v))){w360.setAttribute('data-xs','box');[].forEach.call(w360.querySelectorAll('*'),function(x){if(x.querySelector&&x.querySelector('video'))x.setAttribute('data-xs','in')});hide(w360);document.documentElement.classList.add('xts');box=w360;window.dispatchEvent(new Event('resize'))}
    if(box&&box===w360&&v&&!v.hasAttribute('data-xs-v'))v.setAttribute('data-xs-v','');
    // 4.7.8: nút tròn nhỏ của TV360 nổi trên hình (nút › ở góc dưới): app đã có nút riêng nên ẩn đi
    if(box&&box===w360)[].forEach.call(box.querySelectorAll('button,a,div,span'),function(x){if(x.hasAttribute('data-xs')||x.querySelector('video'))return;var r=x.getBoundingClientRect();if(r.width<20||r.width>80||Math.abs(r.width-r.height)>6)return;
      var c=getComputedStyle(x);if((parseFloat(c.borderTopLeftRadius)||0)<r.width*0.4||!/absolute|fixed/.test(c.position))return;if((x.textContent||'').replace(/\\s+/g,'').length>2)return;x.setAttribute('data-xs','no');x.setAttribute('data-xr','1')});
    if(!box&&!list&&v&&v.readyState>=2)open(v);else if(box)hide(box);
    if(box&&!told){told=true;say('cinema');say('tx:co')}
    if(!told&&!tell&&!list&&(Date.now()-since>12000||(Date.now()-since>1500&&/(^|\\.)tv360\\.vn$/.test(location.hostname)&&/Vui lòng đăng nhập/.test((document.body||{}).innerText||'')))){tell=true;say('tx:khong')}
    // 4.8.0: phim có khóa bản quyền mà TV360 không cho xem trên web iPhone: trang hiện bảng "Nội dung chưa hỗ trợ xem trên nền tảng/phiên bản này"
    // (bảng nằm ngoài khung phát nên bị ẩn, bấm phát như không có tác dụng). Đọc chữ trong trang (bỏ qua script) rồi báo app hiện câu báo rõ.
    if(khoa!==location.href&&++kt%2===0&&/(^|\\.)tv360\\.vn$/.test(location.hostname)&&document.body){var tw=document.createTreeWalker(document.body,4,null),nd;while((nd=tw.nextNode())){var pe=nd.parentElement;if(pe&&/^(SCRIPT|STYLE|NOSCRIPT)$/.test(pe.tagName))continue;if(/chưa hỗ trợ xem trên nền tảng/i.test(nd.nodeValue||'')){khoa=location.href;say('tx:khoa');break}}}
    if(box&&v&&v.paused&&!v.currentTime&&!v.__xtGo){v.__xtGo=1;v.play().catch(function(){})}
    if(v&&v.videoHeight){var h=v.videoWidth>v.videoHeight?Math.max(v.videoHeight,Math.round(v.videoWidth*9/16)):v.videoWidth;if(h!==rez||++nhac%10===0){rez=h;say('res:'+h)}}
    var m=document.querySelector('meta[property="og:title"]'),t=((m&&m.content)||document.title||'').trim(),tp=/-tap-(\\d+)\\b/.exec(location.pathname);if(t&&tp&&!/Tập \\d/i.test(t))t=t.slice(0,120)+' - Tập '+tp[1];if(t&&t!==ten){ten=t;say('ytten:'+t.slice(0,140))}
  },500);
})();true;`;
// 4.7.4: thẻ TV360 gọn: ẩn nút Mua gói, chuông thông báo và thanh đỏ "Tải app TV360" (giữ nút ☰ và tìm kiếm).
export const GON_360 = `(function(){
  if(window.top!==window||window.__xtGon)return;window.__xtGon=true;
  var css=document.createElement('style');css.textContent='#headerSeparator a[href="/packages"],#headerSeparator button[aria-label="notification"]{display:none!important}';
  function an(){if(!css.isConnected)(document.head||document.documentElement).appendChild(css);
    [].forEach.call(document.querySelectorAll('a,button'),function(b){if(/Tải app TV360/.test(b.innerText||'')){var x=b;for(var e=b;e&&e!==document.body;e=e.parentElement){if(getComputedStyle(e).position==='fixed'){x=e;break}}x.style.setProperty('display','none','important')}})}
  setInterval(an,800);document.addEventListener('DOMContentLoaded',an);
})();true;`;
// Trang tự đẩy sang App Store hay app của họ thì bỏ qua.
export const stay = (r: { url: string }) => /^(https?:|about:|blob:)/i.test(r.url) && !/^https?:\/\/((apps|itunes)\.apple\.com|[\w.-]+\.onelink\.me|[\w.-]+\.app\.link)\//i.test(r.url);

export function Picker({ now, bottom, onPick }: { now: string; bottom: number; onPick: (s: Site | null) => void }) {
  const cell = (id: string, name: string, note: string, color: string, go: () => void) => (
    <Press key={id} label={`Mở ${name}`} onPress={go} style={[st.cell, now === id && { borderColor: 'rgba(108,196,155,0.7)' }]}>
      <View style={{ width: 4, height: 28, borderRadius: 2, backgroundColor: color }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>{name}</Text>
        <Text style={{ fontSize: 11.5, color: '#9a9aa0' }} numberOfLines={1}>{note}</Text>
      </View>
    </Press>
  );
  return (
    <ScrollView style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 16 }}>
      <View style={[st.grid, { marginTop: 4 }]}>{cell('yt', 'YouTube', 'Phát khung trên', '#ff0033', () => onPick(null))}</View>
      {/* TV360 có thẻ riêng trên thanh thẻ. */}
      {SITES.map((g) => (
        <View key={g.title}>
          <Text style={st.head}>{g.title}</Text>
          <View style={st.grid}>{g.list.filter((s) => s.id !== 'tv360').map((s) => cell(s.id, s.name, s.note, s.color, () => onPick(s)))}</View>
        </View>
      ))}
    </ScrollView>
  );
}
const st = StyleSheet.create({
  head: { fontSize: 14, fontWeight: '700', color: '#8e8e93', marginTop: 14, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 9, height: 52, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: '#121314' },
});
