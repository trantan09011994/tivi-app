import { BlurView } from 'expo-blur';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState, Image, Dimensions, PanResponder, Easing, Keyboard, LayoutAnimation, Linking, Pressable, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { EdgeHold } from '../edgehold';
import { useAppActive } from '../apps/active';
import { NMenu } from './nmenu';
import { SMOOTH, SNAPPY, spring } from '../spring';
// 4.12.5 anh: "hiệu ứng đóng mở tab còn giật hình trang": lò xo thu/phóng thẻ không vượt quá khung (trước nảy quá rồi co lại = giật), êm như Safari.
const ZOOM = { stiffness: 250, damping: 31.6, overshootClamping: true };
import { useGlass } from '../glass';
import { BET } from './rules';
import { Press, tap, Text } from '../ui';
import { download, kindOf, Media, noDownload, SCAN_JS, size, useJobs } from './dl';
import { ACC, Downloads, Glass, GREY, History, I, Ico, NativeSheet, MediaList, PageMenu, Rise, Settings, Shield, st as ps, tile } from './parts';
import { bstate, ENGINES, setAllow, hasRules, healPacks, HOME, hostOf, loaded, packs, refresh, setB, suggest, Tab, useB, visit } from './store';
import { UA_SAFARI } from '../ua';

// Trình duyệt (3.2): WKWebView thuần như Safari (không chèn mã chặn nào vào trang) + bộ chặn nội dung của chính iPhone.
// Giao diện kiểu Safari iOS: thanh địa chỉ nổi ở dưới, cuộn xuống thu gọn, cuộn lên hiện lại; lùi, tới, chia sẻ, aA,
// tab; lưới tab có tab Riêng tư; Lịch sử; gợi ý khi gõ địa chỉ. Kính tối đen như chủ đề iOS 26.
// Dấu "XTWeb" (kho cookie riêng) và "XTNoAds" (gắn bộ chặn) để phần iOS nhận ra, xem scripts/patch-native.js.
const UA_TAIL = UA_SAFARI; // 4.7.8: có Version/<bản iOS> như Safari thật
const DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15';
let warm = false;
const FAVS = [
  { url: 'https://www.google.com/', title: 'Google' },
  { url: 'https://m.youtube.com/', title: 'YouTube' },
  { url: 'https://vnexpress.net/', title: 'VnExpress' },
  { url: 'https://tuoitre.vn/', title: 'Tuổi Trẻ' },
  { url: 'https://dantri.com.vn/', title: 'Dân Trí' },
  { url: 'https://thanhnien.vn/', title: 'Thanh Niên' },
  { url: 'https://kenh14.vn/', title: 'Kenh14' },
  { url: 'https://znews.vn/', title: 'Znews' },
  { url: 'https://m.facebook.com/', title: 'Facebook' },
  { url: 'https://vi.wikipedia.org/', title: 'Wikipedia' },
  { url: 'https://shopee.vn/', title: 'Shopee' },
  { url: 'https://www.24h.com.vn/', title: '24h' },
];
// Số tab giữ sống cùng lúc (đổi qua lại không tải lại, giữ nguyên chỗ đang đọc và nút Lùi).
// Chặn cửa sổ trang tự mở: chỉ cho window.open ngay sau khi người xem chạm (1 giây), như Safari.
// Trang tự đổi địa chỉ không tải lại (pushState, trang kiểu ứng dụng): báo app để nút Lùi sáng và ô địa chỉ đúng.
const NAV_JS = `(function(){function s(){setTimeout(function(){try{window.ReactNativeWebView.postMessage(JSON.stringify({xt:'nav',url:location.href,title:document.title}))}catch(e){}},50)}var p=history.pushState;history.pushState=function(){var r=p.apply(this,arguments);s();return r};window.addEventListener('popstate',s);window.addEventListener('hashchange',s);})();true;`;
// 3.6: lớp ẩn QC dự phòng, chèn ngay khi trang bắt đầu tải (khi bật chặn QC). Dùng khi bộ luật của iPhone
// chưa kịp dựng lại hoặc trang tự chèn khung QC bằng script. Chỉ ẩn khung QC đã biết, không đụng nội dung trang.
// Trang tự thêm lớp ".show" kèm !important (độ ưu tiên cao hơn luật ẩn thường), nên vừa ẩn bằng CSS độ ưu tiên cao
// vừa đặt display:none !important thẳng lên từng khung QC mỗi khi trang chèn/đổi lại (gộp nhịp, nhẹ máy).
// Không gỡ khung khỏi trang, để script của trang không bị lỗi.
const AD_SEL = '#xxHeaderAd,#xxTopAd,#xxUnderAd,#xxPopAd,#qcol,#catfishm,.xx-ads,.ads-wrap,.hiadu,.top-banner-stack,.pop-inner,a[href*="bit.ly/sexmup"]';
const AD_CSS = AD_SEL.split(',').map((x) => `html body ${x}${x.startsWith('#') ? x.replace(/^#[\w-]+/, (m) => `[id="${m.slice(1)}"]`) : ''}`).join(',') + ',html body img[src*="vnsanstreamplay.xyz/qc/"]{display:none!important;visibility:hidden!important}';
const AD_JS = `(function(){var S=${JSON.stringify(AD_SEL)},C=${JSON.stringify(AD_CSS)},q=0;function a(){var h=document.head||document.documentElement;if(!h||document.getElementById('xt-ad'))return;var s=document.createElement('style');s.id='xt-ad';s.textContent=C;h.appendChild(s)}function r(){q=0;a();try{document.querySelectorAll(S).forEach(function(e){if(e.style.getPropertyValue('display')!=='none')e.style.setProperty('display','none','important')})}catch(e){}}try{a()}catch(e){}document.addEventListener('DOMContentLoaded',function(){r();new MutationObserver(function(){if(!q)q=setTimeout(r,120)}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']})});})();true;`;
const POPUP_JS = `(function(){var t=0;['touchstart','pointerdown','click','keydown'].forEach(function(e){document.addEventListener(e,function(){t=Date.now()},true)});var o=window.open;window.open=function(){return Date.now()-t<1500?o.apply(window,arguments):null};})();true;`;

// 4.2: tên miền quảng cáo/cá cược hay bật lên ở web phim (danh sách cá cược của bộ chặn + vài mạng quảng cáo bật trang).
const POP_ADS = /(^|\.)(popads|popcash|propellerads|adsterra|exoclick|juicyads|hilltopads|clickadu|adcash|onclickads|richads|monetag|a-ads|trafficjunky|admaven|galaksion|pushhouse|evadav|rollerads|vnsanstreamplay)\./i;
const adHost = (u: string) => {
  const h = hostOf(u);
  if (!h) return false;
  if (POP_ADS.test(h)) return true;
  const b = h.replace(/^www\./, '');
  return BET.some((k) => b.startsWith(k) || b.includes(`.${k}`) || b.includes(`${k}.`));
};
const baseOf = (h: string) => h.split('.').slice(-2).join('.');
// Đăng nhập, thanh toán… hay chuyển trang bằng mã: không chặn.
const SAFE_JUMP = /(^|\.)(google\.com|google\.com\.vn|youtube\.com|facebook\.com|apple\.com|microsoftonline\.com|live\.com|zalo\.me|momo\.vn|vnpay\.vn|paypal\.com|vtv\.vn|vtvgo\.vn)$/i;

const toUrl = (t: string) => {
  const x = t.trim();
  if (/^https?:\/\//i.test(x)) return x;
  if (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(x)) return `https://${x}`;
  const e = ENGINES.find((g) => g[0] === bstate().engine) ?? ENGINES[0];
  return `${e[2]}${encodeURIComponent(x)}`;
};
// 4.10.4: Chế độ đọc: tìm khối có nhiều đoạn văn nhất, giữ chữ + ảnh + tiêu đề, bỏ quảng cáo/menu/bình luận, dựng lại trang
// nền tối chữ to. Thoát = tải lại trang. Trang không có bài thì báo nhỏ rồi thôi.
const READER_JS = `(function(){try{
var d=document,sc=new Map();
d.querySelectorAll('p').forEach(function(p){var t=(p.innerText||'').trim();if(t.length<40)return;var a=p.parentElement;if(!a)return;sc.set(a,(sc.get(a)||0)+t.length);var g=a.parentElement;if(g)sc.set(g,(sc.get(g)||0)+t.length/2);});
var best=null,bs=0;sc.forEach(function(v,e){if(e.tagName==='ARTICLE')v*=1.2;if(v>bs){bs=v;best=e;}});
if(!best||bs<400){var n=d.createElement('div');n.textContent='Trang này không có bài để đọc';n.style.cssText='position:fixed;left:50%;top:40%;transform:translateX(-50%);background:rgba(30,30,32,.95);color:#fff;padding:12px 18px;border-radius:14px;font:16px -apple-system;z-index:2147483647';d.body.appendChild(n);setTimeout(function(){n.remove()},1800);return;}
var c=best.cloneNode(true);
c.querySelectorAll('script,style,noscript,iframe,form,nav,aside,footer,button,input,select,textarea,svg,video,audio,ins,[class*="share"],[class*="related"],[class*="comment"],[class*="advert"],[class*="banner"],[id*="ads"],[class*="ads-"],[aria-hidden="true"]').forEach(function(e){e.remove()});
c.querySelectorAll('img').forEach(function(i){var s=i.getAttribute('data-src')||i.getAttribute('data-original')||i.getAttribute('data-lazy-src');if(s)i.src=s;i.removeAttribute('srcset');i.removeAttribute('width');i.removeAttribute('height');i.removeAttribute('style');});
c.querySelectorAll('*').forEach(function(e){e.removeAttribute('style');e.removeAttribute('class');});
var h=(d.querySelector('h1')||{}).innerText||d.title||'';
var host=location.hostname.replace(/^www\./,'');
d.querySelectorAll('style,link[rel="stylesheet"]').forEach(function(e){e.remove()});
d.body.removeAttribute('style');d.body.removeAttribute('class');
d.body.innerHTML='<div id="xt-rd"><small>'+host+'</small><h1></h1></div>';
d.querySelector('#xt-rd h1').textContent=h;d.getElementById('xt-rd').appendChild(c);
var st=d.createElement('style');st.textContent='html,body{background:#121214!important;margin:0!important}#xt-rd{max-width:680px;margin:0 auto;padding:24px 20px 140px;color:#e8e8ea;font:20px/1.6 -apple-system,Georgia,serif;-webkit-text-size-adjust:100%}#xt-rd small{color:#8e8e93;font-size:15px}#xt-rd h1{font-size:30px;line-height:1.25;margin:8px 0 18px;color:#fff}#xt-rd h2,#xt-rd h3{color:#fff;line-height:1.3}#xt-rd img,#xt-rd figure{max-width:100%!important;height:auto!important;border-radius:10px;margin:10px 0}#xt-rd p{margin:0 0 1em!important}#xt-rd a{color:#64a8ff}#xt-rd figcaption{color:#8e8e93;font-size:15px}#xt-rd blockquote{border-left:3px solid #444;margin:0;padding-left:14px;color:#c8c8cc}#xt-rd *{float:none!important;position:static!important;max-width:100%}';
d.head.appendChild(st);window.scrollTo(0,0);
}catch(e){}})();true;`;
// 4.10.4: Dịch trang qua bản dịch của Google (trang mở dưới tên miền *.translate.goog). Xem bản gốc = dựng lại địa chỉ cũ.
const toTranslate = (u: string) => `https://translate.google.com/translate?sl=auto&tl=vi&hl=vi&u=${encodeURIComponent(u)}`;
const fromTranslate = (u: string) => {
  const m = u.match(/^https?:\/\/([^/?#]+)\.translate\.goog(\/[^?#]*)?(\?[^#]*)?(#.*)?$/i);
  if (!m) return null;
  const host = m[1].replace(/--/g, '\u0000').replace(/-/g, '.').replace(/\u0000/g, '-');
  const q = (m[3] || '').replace(/^\?/, '').split('&').filter((x) => x && !/^_x_tr_/.test(x)).join('&');
  return `https://${host}${m[2] || '/'}${q ? `?${q}` : ''}${m[4] || ''}`;
};
// 4.1: cỡ chữ trang (nút aA). Cách cũ (text-size-adjust) bị nhiều trang ghi đè nên bấm không thấy đổi.
// Giờ chèn một thẻ style riêng: phóng cả nội dung trang (zoom) như "Thu phóng trang" của Safari.
const zoomJs = (z: number) =>
  `(function(){try{var d=document,s=d.getElementById('xt-zoom');if(!s){s=d.createElement('style');s.id='xt-zoom';(d.head||d.documentElement).appendChild(s)}s.textContent=${z === 100 ? "''" : `'html{-webkit-text-size-adjust:100%!important}body{zoom:${z / 100}!important}'`}}catch(e){}})();true;`;

// Xanh của nút Safari (chế độ tối).
const BLUE = '#0a84ff';
// 3.6: biểu tượng thanh dưới theo đúng tỉ lệ Safari: to (30 điểm), nét mảnh, chiếm gần hết ô.
const SAF = {
  back: 'M15.5 3L6.5 12l9 9',
  fwd: 'M8.5 3l9 9-9 9',
  share: 'M12 2.5v13M7.5 7L12 2.5 16.5 7M8 10H6.5A1.5 1.5 0 005 11.5v9A1.5 1.5 0 006.5 22h11a1.5 1.5 0 001.5-1.5v-9a1.5 1.5 0 00-1.5-1.5H16',
  book: 'M12 6.3C9.8 4.6 6.5 4 2.8 4.4v14.8c3.7-.4 7 .2 9.2 1.9 2.2-1.7 5.5-2.3 9.2-1.9V4.4C17.5 4 14.2 4.6 12 6.3zM12 6.3V21',
};
const SIco = ({ d, on = true }: { d: string; on?: boolean }) => (
  <Svg width={25} height={25} viewBox="0 0 24 24">
    <Path d={d} stroke={on ? BLUE : 'rgba(235,235,245,0.3)'} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);
// 3.9: dải dưới 5 nút (vùng thanh Home): false = nền thanh kéo liền xuống đáy như Safari, true = dải đen như dải trên cùng.
const FOOT_BLACK = true;
const TabsIco = () => (
  <Svg width={25} height={25} viewBox="0 0 24 24">
    <Rect x={3} y={7.5} width={13.5} height={13.5} rx={3} stroke={BLUE} strokeWidth={1.6} fill="none" />
    <Path d="M7.5 3.5h9.5a3.5 3.5 0 013.5 3.5v9.5" stroke={BLUE} strokeWidth={1.6} fill="none" strokeLinecap="round" />
  </Svg>
);

// Trang không mở được: báo bằng tiếng Việt, có nút Thử lại (thay cho lỗi thô của iPhone).
function Oops({ code, url, retry, unblock }: { code: number; url: string; retry: () => void; unblock?: () => void }) {
  const [t, sub] =
    code === 104 || code === 102
      ? ['Trang bị chặn', 'Bộ chặn quảng cáo đang chặn địa chỉ này (thường là link chuyển hướng hoặc link rút gọn). Bấm Mở không chặn nếu đây là trang bạn muốn vào.']
      : code === -1022
        ? ['Trang chưa an toàn', 'Trang dùng http không mã hóa.']
      : code === -1009
      ? ['Không có mạng', 'iPhone đang không kết nối Internet. Bật Wi-Fi hoặc dữ liệu di động rồi thử lại.']
      : code === -1003
        ? ['Không tìm thấy trang', 'Tên trang có thể gõ sai, hoặc DNS (1.1.1.1) đang không trả lời.']
        : code === -1004 || code === -1005 || code === -1001
          ? ['Không kết nối được máy chủ', 'Trang không trả lời. Nếu đang bật 1.1.1.1 (nhất là chế độ WARP) mà nhiều trang cùng lỗi, hãy tắt 1.1.1.1 hoặc chuyển sang chế độ "1.1.1.1" chỉ DNS rồi thử lại.']
          : code <= -1200 && code >= -1206
            ? ['Kết nối không an toàn', 'Chứng chỉ của trang không hợp lệ nên Trình duyệt không mở.']
            : ['Không mở được trang', `Có lỗi khi tải trang (mã ${code}).`];
  return (
    <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
      <Ico d={I.reload} size={34} color={GREY} />
      <Text style={{ fontSize: 21, fontWeight: '700', textAlign: 'center' }}>{t}</Text>
      <Text style={{ color: GREY, fontSize: 15, textAlign: 'center', lineHeight: 21 }}>{sub}</Text>
      <Text style={{ color: '#5c6066', fontSize: 12.5 }} numberOfLines={1}>{hostOf(url)}</Text>
      <Press label="Thử lại" onPress={retry} style={{ marginTop: 6, paddingHorizontal: 26, height: 44, borderRadius: 22, backgroundColor: ACC, justifyContent: 'center' }}>
        <Text style={{ fontSize: 16 }}>Thử lại</Text>
      </Press>
      {!!unblock && (
        <Press label="Mở không chặn" onPress={unblock} style={{ paddingHorizontal: 22, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', justifyContent: 'center' }}>
          <Text style={{ fontSize: 15, color: ACC }}>Mở không chặn trang này</Text>
        </Press>
      )}
    </View>
  );
}

const TvIco = () => (
  <Svg width={17} height={17} viewBox="0 0 24 24">
    <Rect x={3} y={5} width={18} height={12} rx={2.5} stroke={GREY} strokeWidth={2} fill="none" />
    <Path d="M8 21h8" stroke={GREY} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

type Nav = { back: boolean; fwd: boolean; loading: boolean; pct: number };
type PageProps = {
  tab: Tab;
  active: boolean;
  block: boolean;
  zoom: number;
  popups: boolean;
  bottomPad: number;
  set: (id: number, r: WebView<object> | null) => void;
  onNav: (id: number, n: Partial<Nav>, url?: string, title?: string) => void;
  onScrollY: (dy: number, y: number, end: boolean) => void;
  onNewTab: (url: string) => void;
  autoplay: boolean;
  deskAll: boolean;
  onMedia: (id: number, list: Media[]) => void;
  onFile: (url: string, page: string) => void;
};
// Một tab: một WKWebView. Tab không xem thì ẩn nhưng vẫn sống (tối đa LIVE tab).
// Tạo lại (ở địa chỉ đang xem) chỉ khi đổi bản máy tính/di động, bật/tắt chặn, đổi trang ngoại lệ. Danh sách chặn
// cập nhật ngầm thì áp cho tab mở sau, không tải lại trang đang đọc.
// 4.4.4: Tìm trên trang (như Safari): đếm số chỗ khớp trong chữ của trang, tô và cuộn tới từng chỗ bằng window.find của WebKit.
let findCb: ((n: number, i: number) => void) | null = null;
const findJs = (q: string, dir: number) =>
  `(function(q,dir){try{var s=window.__xf||(window.__xf={q:'',i:0});var t=(document.body&&document.body.innerText||'').toLowerCase(),lq=q.toLowerCase(),n=0,k=0;if(lq){while((k=t.indexOf(lq,k))>=0){n++;k+=lq.length}}var sel=getSelection();if(s.q!==q||!dir){s.q=q;s.i=0;sel&&sel.removeAllRanges()}if(!q||!n){sel&&sel.removeAllRanges();s.i=0}else{var back=dir<0;if(window.find(q,false,back,true,false,false,false)){s.i=back?(s.i<=1?n:s.i-1):(s.i>=n?1:s.i+1)}}window.ReactNativeWebView.postMessage(JSON.stringify({xt:'find',n:n,i:s.i}))}catch(e){}})(${JSON.stringify(q)},${dir});true;`;

const Page = memo(function Page({ tab, active, block, zoom, popups, bottomPad, set, onNav, onScrollY, onNewTab, autoplay, deskAll, onMedia, onFile }: PageProps) {
  const lastY = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;
  const touchAt = useRef(0);
  const cur = useRef(tab.url);
  cur.current = tab.url;
  const lastPct = useRef(0);
  const failed = useRef('');
  const ua = `${UA_TAIL} XTWeb${block ? ' XTNoAds' : ''}`;
  const ref = useRef<WebView<object>>(null);
  // Địa chỉ nạp chỉ lấy lúc tạo tab; sau đó trang tự đi, app chỉ đọc địa chỉ để hiện (đổi source là WebView tải lại).
  const [start] = useState(tab.url);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    ref.current?.injectJavaScript(zoomJs(zoom));
  }, [zoom]);
  return (
    <View style={[StyleSheet.absoluteFill, !active && { opacity: 0 }]} pointerEvents={active ? 'auto' : 'none'} onTouchStart={() => void (touchAt.current = Date.now())}>
      <WebView
        ref={(r) => {
          (ref as { current: WebView<object> | null }).current = r;
          set(tab.id, r);
        }}
        source={{ uri: start }}
        applicationNameForUserAgent={ua}
        userAgent={tab.desk || deskAll ? `${DESK} ${ua}` : undefined}
        incognito={!!tab.priv}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsBackForwardNavigationGestures={false}
        allowsInlineMediaPlayback
        allowsPictureInPictureMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={!autoplay}
        injectedJavaScriptBeforeContentLoaded={(popups ? NAV_JS + POPUP_JS : NAV_JS) + (block ? AD_JS : '')}
        onMessage={(e) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (m?.xt === 'media') onMedia(tab.id, m.list ?? []);
            else if (m?.xt === 'nav') onNav(tab.id, { back: true }, m.url, m.title);
            else if (m?.xt === 'find' && active) findCb?.(m.n, m.i);
          } catch {}
        }}
        allowsLinkPreview
        javaScriptCanOpenWindowsAutomatically={!popups}
        pullToRefreshEnabled
        decelerationRate="normal"
        injectedJavaScript={zoomJs(zoom)}
        onNavigationStateChange={(n: WebViewNavigation) => onNav(tab.id, { back: n.canGoBack, fwd: n.canGoForward, loading: n.loading }, n.loading ? undefined : n.url, n.loading ? undefined : n.title)}
        onLoadProgress={(e) => {
          // Thanh tiến độ chỉ cập nhật mỗi bước 15% (đỡ vẽ lại cả màn hình hàng chục lần mỗi trang).
          const p = e.nativeEvent.progress;
          if (p >= 1 || p - lastPct.current >= 0.15 || p < lastPct.current) (lastPct.current = p), onNav(tab.id, { pct: p });
        }}
        onLoadEnd={() => {
          // Trang xong: tìm sẵn ảnh, video, nhạc tải được (mã nhỏ, chạy 1 lần) để nút Tải mở ra tức thì.
          // Trang tải xong (kể cả trang tự đổi nội dung): đặt lại cỡ chữ đã chọn cho tên miền này.
          ref.current?.injectJavaScript(zoomJs(zoomRef.current));
        }}
        onScroll={(e: { nativeEvent: { contentOffset: { y: number }; contentSize?: { height: number }; layoutMeasurement?: { height: number } } }) => {
          // 4.4.2: tab nền (trang mở phía sau tự cuộn, tự nhảy) không được đụng thanh dưới của tab đang xem.
          const n = e.nativeEvent;
          const y = n.contentOffset.y;
          const d = y - lastY.current;
          lastY.current = y;
          if (!activeRef.current) return;
          const end = !!n.contentSize && !!n.layoutMeasurement && y + n.layoutMeasurement.height >= n.contentSize.height - 40;
          onScrollY(d, y, end);
        }}
        contentInset={{ bottom: bottomPad }}
        onOpenWindow={(e) => onNewTab(e.nativeEvent.targetUrl)}
        renderError={(_d, code) => <Oops code={Number(code)} url={failed.current || tab.url} retry={() => ref.current?.reload()} unblock={block ? () => setAllow(hostOf(failed.current || tab.url), true) : undefined} />}
        onError={(e) => void (failed.current = e.nativeEvent.url)}
        onFileDownload={() => Alert.alert('Trình duyệt không tải tệp', 'Liên kết này là tệp tải về. Trình duyệt của app chỉ để xem trang web.')}
        onShouldStartLoadWithRequest={(r) => {
          // Liên kết ra app khác (gọi điện, App Store, Zalo…): theo Cài đặt, hỏi trước hoặc mở luôn.
          // 4.2: trang quảng cáo đã biết thì không mở (kể cả khung con).
          if (/^https?:/i.test(r.url) && adHost(r.url)) return false;
          // 4.2: trang tự chuyển CẢ trang đang xem sang tên miền khác bằng mã (không phải bấm link thật, không phải gửi biểu mẫu)
          // ngay sau khi chạm: kiểu "chạm nút play là bị đá sang trang quảng cáo". Chặn, ở lại trang cũ.
          if (r.isTopFrame && r.navigationType === 'other' && Date.now() - touchAt.current < 1500 && /^https?:/i.test(r.url)) {
            const a = hostOf(cur.current), b2 = hostOf(r.url);
            if (block && a && b2 && baseOf(a) !== baseOf(b2) && cur.current !== 'about:blank' && !SAFE_JUMP.test(b2)) return false;
          }
          if (/^(https?|about|blob|data|file):/i.test(r.url)) return true;
          const go = () => void Linking.openURL(r.url).catch(() => {});
          if (bstate().ext === 'open') go();
          else Alert.alert('Mở bằng app khác?', r.url.slice(0, 120), [{ text: 'Thôi', style: 'cancel' }, { text: 'Mở', onPress: go }]);
          return false;
        }}
      />
    </View>
  );
});

export function Browser({ onBack }: { onBack: () => void }) {
  const b = useB();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const refs = useRef(new Map<number, WebView<object> | null>()).current;
  const [ready, setReady] = useState(false);
  const [warming, setWarming] = useState(false);
  const [warmKey, setWarmKey] = useState(0);
  const [navs, setNavs] = useState<Record<number, Nav>>({});
  const [edit, setEdit] = useState<string | null>(null);
  const [find, setFind] = useState<string | null>(null);
  const [hits, setHits] = useState({ n: 0, i: 0 });
  findCb = (n, i) => setHits({ n, i });
  const findT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const findGo = (q: string, dir: number) => web()?.injectJavaScript(findJs(q, dir));
  const findEnd = () => {
    Keyboard.dismiss();
    web()?.injectJavaScript(findJs('', 0));
    setFind(null);
    setHits({ n: 0, i: 0 });
  };
  const [grid, setGrid] = useState(false);
  const gridNow = useRef(false);
  gridNow.current = grid;
  // 4.0: ảnh chụp nội dung từng tab cho màn tab kiểu Safari (chụp lúc mở màn tab, chỉ giữ trong phiên).
  const [shots, setShots] = useState<Record<number, string>>({});
  const [reader, setReader] = useState<number | null>(null);
  const pageBox = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [privView, setPrivView] = useState(false);
  const [panel, setPanel] = useState<'' | 'menu' | 'hist' | 'set' | 'media' | 'dl' | 'bookq'>('');
  const [found, setFound] = useState<Record<number, Media[]>>({});
  const onMedia = useRef((id: number, l: Media[]) => setFound((f) => ({ ...f, [id]: l }))).current;
  const onFile = useRef((url: string, page: string) => {
    if (noDownload(page)) return Alert.alert('Không hỗ trợ tải', 'Trang này không cho tải tệp ra ngoài.');
    const name = decodeURIComponent(url.split('?')[0].split('/').pop() || 'tệp');
    const m: Media = { url, kind: kindOf(url) ?? 'file', name };
    if (!bstate().dlAsk) return void download(m, page);
    Alert.alert('Tải tệp này?', `${name}\nTừ ${hostOf(url)}`, [{ text: 'Thôi', style: 'cancel' }, { text: 'Tải', onPress: () => void download(m, page) }]);
  }).current;
  const jobs = useJobs();
  const going = jobs.filter((j) => j.state === 'tai');
  const [toast, setToast] = useState('');
  const doneN = useRef(0);
  useEffect(() => {
    const n = jobs.filter((j) => j.state === 'xong').length;
    if (n > doneN.current) {
      const j = jobs.find((x) => x.state === 'xong');
      setToast(j?.where === 'photos' ? 'Đã lưu vào Ảnh' : 'Đã tải xong');
      setTimeout(() => setToast(''), 2200);
    }
    doneN.current = n;
  }, [jobs]);
  const [recent, setRecent] = useState<number[]>([]);
  const bar = useRef(new Animated.Value(1)).current;
  const [kb, setKb] = useState(0);
  const kbA = useRef(new Animated.Value(0)).current;
  const back = useRef(onBack);
  back.current = onBack;
  const [typed, setTyped] = useState(false);
  useEffect(() => {
    // Ô gõ đi cùng bàn phím, đúng nhịp hoạt ảnh bàn phím của iOS.
    // 4.0: bỏ LayoutAnimation (kiến trúc mới của iOS làm sập app khi hoạt ảnh này chạy đúng lúc màn tab đóng lại
    // và tab mới vừa mở: bấm + trong màn tab là thoát app). Ô gõ trượt theo bàn phím bằng Animated.
    const to = (h: number, d?: number) => {
      setKb(h);
      Animated.timing(kbA, { toValue: h, duration: d || 250, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    };
    const up = Keyboard.addListener('keyboardWillChangeFrame', (e) => to(Math.max(0, Dimensions.get('window').height - e.endCoordinates.screenY), e.duration));
    const show = Keyboard.addListener('keyboardDidShow', (e) => to(e.endCoordinates.height, 1));
    const hide = Keyboard.addListener('keyboardWillHide', (e) => to(0, e?.duration));
    const hide2 = Keyboard.addListener('keyboardDidHide', () => to(0, 1));
    return () => [up, show, hide, hide2].forEach((x) => x.remove());
  }, []);
  const shown = useRef(true);
  const [up, setUp] = useState(true);
  const tab = b.tabs[b.cur] ?? b.tabs[0];
  const nav = navs[tab.id] ?? { back: false, fwd: false, loading: false, pct: 0 };
  const web = () => refs.get(tab.id) ?? null;
  // 4.10.4: sang trang khác / đổi tab thì thôi trạng thái Chế độ đọc.
  useEffect(() => setReader(null), [tab.url, tab.id]);

  // Tab giữ sống: tab đang xem + vài tab vừa xem.
  useEffect(() => {
    setRecent((r) => [tab.id, ...r.filter((x) => x !== tab.id)].slice(0, b.live || 3));
    setTabBy(tab.id, { seen: Date.now() });
  }, [tab.id, b.live]);
  const live = b.tabs.filter((t) => recent.includes(t.id) || t.id === tab.id);

  // Lần đầu mỗi phiên "làm nóng": một WebView ẩn nạp bộ luật vào bộ nhớ (lần đầu iPhone biên dịch mất 1-2 giây),
  // sau đó mọi tab mở ra đã có sẵn bộ chặn ngay từ yêu cầu đầu tiên.
  useEffect(() => {
    let on = true;
    void loaded.then(async () => {
      const had = hasRules();
      if (bstate().block && !had) await Promise.race([refresh(), new Promise((r) => setTimeout(r, 8000))]);
      else void refresh();
      if (!on) return;
      if (!bstate().block || warm) return setReady(true);
      // Gói lần trước iPhone không nạp được thì dựng lại bản an toàn trước.
      healPacks();
      setWarming(true);
      // Chờ iPhone nạp xong mọi gói (phần iOS báo từng gói) rồi mới mở trang, tối đa 10 giây.
      // Gói nào lỗi thì dựng bản an toàn và nạp lại ngay một lần.
      let t0 = Date.now();
      let healed = false;
      const wait = () => {
        if (!on) return;
        if (Date.now() - t0 < 300 || (packs().wait > 0 && Date.now() - t0 < 10000)) return void setTimeout(wait, 250);
        if (!healed && packs().bad.length && healPacks()) {
          healed = true;
          setWarmKey((k) => k + 1);
          t0 = Date.now();
          return void setTimeout(wait, 250);
        }
        warm = true;
        setWarming(false);
        setReady(true);
      };
      wait();
    });
    return () => void (on = false);
  }, []);

  // 4.5: hiện đủ thanh bất kể cờ cũ (cờ `shown` có thể lệch khi hoạt cảnh bị ngắt).
  const showBar = () => {
    shown.current = true;
    setUp(true);
    bar.stopAnimation();
    spring(bar, 1, { cfg: SNAPPY }).start();
  };
  const show = (v: boolean) => {
    if (shown.current === v) return;
    shown.current = v;
    setUp(v);
    spring(bar, v ? 1 : 0, { cfg: SNAPPY }).start();
  };
  const setTabBy = (id: number, p: Partial<Tab>) => setB({ tabs: bstate().tabs.map((t) => (t.id === id ? { ...t, ...p } : t)) });
  const go = (t: string) => {
    Keyboard.dismiss();
    setEdit(null);
    const url = toUrl(t);
    const w = tab.url === 'about:blank' ? null : web();
    if (w) w.injectJavaScript(`location.href=${JSON.stringify(url)};true;`);
    setTabBy(tab.id, { url });
  };
  const newTab = (url = HOME, priv = privView) => {
    const id = Math.max(0, ...bstate().tabs.map((t) => t.id)) + 1;
    const keep = bstate().tabs.filter((t) => !t.hold);
    setB({ tabs: [...keep, { id, url, title: hostOf(url), priv }], cur: keep.length });
    setGrid(false);
  };
  // Tab mới theo Cài đặt: Mục ưa thích (trang trống + bảng gõ địa chỉ có Mục ưa thích), Google, hoặc trang trống.
  // 4.10.4: chụp sẵn trang lúc ngón đã thôi cuộn / trang tải xong, để bấm nút tab là thẻ bay ngay (không chờ chụp).
  const shotMeta = useRef<Record<number, { url: string; at: number }>>({});
  const lastScroll = useRef(0);
  const snap = () => {
    const id = tab.id;
    const url = tab.url;
    if (url === 'about:blank' || !pageBox.current || gridNow.current || zoomBusy.current) return;
    const at = Date.now();
    captureRef(pageBox, { format: 'jpg', quality: 0.7, width: 420, result: 'tmpfile' })
      .then((uri) => {
        if (lastScroll.current > at) return;
        shotMeta.current[id] = { url, at };
        setShots((x) => ({ ...x, [id]: uri }));
      })
      .catch(() => {});
  };
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const snapT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapSoon = useRef((ms = 700) => {
    if (snapT.current) clearTimeout(snapT.current);
    snapT.current = setTimeout(() => snapRef.current(), ms);
  }).current;
  useEffect(() => () => void (snapT.current && clearTimeout(snapT.current)), []);
  // 4.3: hoạt cảnh như Safari: mở màn tab thì trang đang xem thu nhỏ bay về đúng thẻ của nó; chạm thẻ thì thẻ phóng to
  // ra cả màn hình. Lò xo kiểu iOS. Lớp phủ chỉ đổi vị trí/cỡ (không dùng transform) để khỏi xung đột driver.
  const [zoom, setZoom] = useState<{ id: number; shot?: string; dir: 'in' | 'out'; r?: { x: number; y: number; w: number; h: number } } | null>(null);
  const zA = useRef(new Animated.Value(1)).current;
  const zFade = useRef(new Animated.Value(1)).current;
  type Meas = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };
  const cardRefs = useRef<Record<number, Meas | null>>({});
  const zoomBusy = useRef(false);
  const [tabQ, setTabQ] = useState('');
  useEffect(() => { if (!grid) setTabQ(''); }, [grid]);
  // 4.4: chốt chặn: hoạt cảnh nào kẹt (đo thẻ không trả lời, app xuống nền giữa chừng, chụp trang treo) thì sau 1,6 giây
  // tự mở khóa và bỏ lớp phủ, để thẻ không bị ẩn mãi và màn tab không "đơ".
  const busyT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lock = () => {
    zoomBusy.current = true;
    if (busyT.current) clearTimeout(busyT.current);
    busyT.current = setTimeout(() => {
      if (!zoomBusy.current) return;
      zA.stopAnimation();
      zFade.stopAnimation();
      zA.setValue(gridNow.current ? 0 : 1);
      setZoom(null);
      zoomBusy.current = false;
    }, 1600);
  };
  const unlock = () => {
    if (busyT.current) clearTimeout(busyT.current);
    busyT.current = null;
    zoomBusy.current = false;
    // 4.10.2: thanh dưới luôn gắn zA: hoạt cảnh xong mà không còn ở màn tab (vd. bấm Xong lúc thẻ đang bay) thì zA về 1 để thanh hiện.
    if (!gridNow.current) zA.setValue(1);
  };
  useEffect(() => () => void (busyT.current && clearTimeout(busyT.current)), []);
  // 4.4: thẻ phóng ra đúng khung trang (dưới dải đen trên cùng), thanh dưới hiện dần phía trên nó cùng lúc, như Safari.
  const topY = insets.top >= 59 ? insets.top - 9 : insets.top;
  const full = { x: 0, y: topY, w: width, h: Dimensions.get('window').height - topY };
  const openGrid = () => {
    if (zoomBusy.current || grid) return;
    lock();
    const id = tab.id;
    setPrivView(!!tab.priv);
    const fly = (shot?: string) => {
      if (shot) setShots((x) => ({ ...x, [id]: shot }));
      zA.setValue(1);
      zFade.setValue(1);
      setZoom({ id, shot, dir: 'out' });
      setGrid(true);
      // Chờ màn tab dựng xong để đo vị trí thẻ.
      setTimeout(() => {
        const c = cardRefs.current[id];
        if (!c) return (zA.setValue(0), setZoom(null), unlock());
        c.measureInWindow((x, y, w, h) => {
          if (!w || !h) return (zA.setValue(0), setZoom(null), unlock());
          setZoom({ id, shot, dir: 'out', r: { x, y, w, h } });
          spring(zA, 0, { cfg: ZOOM }).start(() => {
            setZoom(null);
            unlock();
          });
        });
      }, 30);
    };
    if (tab.url === 'about:blank' || !pageBox.current) return fly(shots[id]);
    // 4.10.4: ảnh chụp sẵn còn đúng (cùng địa chỉ, chưa cuộn từ lúc chụp, dưới 20 giây) thì bay ngay.
    const m = shotMeta.current[id];
    if (shots[id] && m && m.url === tab.url && m.at >= lastScroll.current && Date.now() - m.at < 20000) return fly(shots[id]);
    // Chụp trang mà treo quá 0,35 giây thì bay bằng ảnh cũ.
    let flew = false;
    const once = (u?: string) => !flew && ((flew = true), fly(u));
    setTimeout(() => once(shots[id]), 350);
    captureRef(pageBox, { format: 'jpg', quality: 0.7, width: 420, result: 'tmpfile' })
      .then((uri) => once(uri))
      .catch(() => once(shots[id]));
  };
  const openCard = (id: number) => {
    // 4.11: đang thu trang về thẻ mà chạm lại chính thẻ đó: đổi hướng ngay giữa chừng (không chờ hoạt cảnh xong), như Safari.
    if (zoomBusy.current && zoom?.dir === 'out' && zoom.id === id && zoom.r) {
      lock();
      zA.stopAnimation();
      { const j = bstate().tabs.findIndex((t) => t.id === id); if (j >= 0) setB({ cur: j }); }
      setZoom({ ...zoom, dir: 'in' });
      zFade.setValue(1);
      return void spring(zA, 1, { cfg: ZOOM }).start(() => {
        setGrid(false);
        Animated.timing(zFade, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => (setZoom(null), unlock()));
      });
    }
    if (zoomBusy.current) return;
    // 4.4: tìm lại vị trí tab theo id lúc mở (chỉ số cũ có thể đã lệch nếu vừa đóng tab khác).
    const pick = () => {
      const j = bstate().tabs.findIndex((t) => t.id === id);
      if (j >= 0) setB({ cur: j });
      setGrid(false);
    };
    const c = cardRefs.current[id];
    const done = () => {
      setGrid(false);
      Animated.timing(zFade, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => {
        setZoom(null);
        unlock();
      });
    };
    if (!c) return (zA.setValue(1), pick());
    lock();
    // Như Safari: thanh dưới hiện ngay địa chỉ của tab sắp mở (chọn tab từ đầu, màn tab vẫn che trang cho tới khi thẻ phóng xong).
    { const j = bstate().tabs.findIndex((t) => t.id === id); if (j >= 0) setB({ cur: j }); }
    c.measureInWindow((x, y, w, h) => {
      if (!w || !h) return (zA.setValue(1), unlock(), pick());
      zA.setValue(0);
      zFade.setValue(1);
      setZoom({ id, shot: shots[id], dir: 'in', r: { x, y, w, h } });
      spring(zA, 1, { cfg: ZOOM }).start(done);
    });
  };
  const freshTab = () => {
    if (zoomBusy.current) return;
    const k = bstate().newTab;
    newTab(k === 'home' ? HOME : 'about:blank', privView);
    if (k === 'fav') setTimeout(() => (setTyped(false), setEdit('')), 50);
  };
  const closeTab = (id: number) => {
    const all = bstate().tabs;
    const i = all.findIndex((t) => t.id === id);
    // 4.4: bấm X hai lần / vừa vuốt vừa bấm: tab đã đóng thì thôi (trước đây làm lệch tab đang chọn).
    if (i < 0 || zoom?.id === id) return;
    const tabs = all.filter((t) => t.id !== id && !t.hold);
    // 4.3: đóng tab cuối: không tự mở Google (trang trắng) nữa; giữ lưới trống, tab chờ là trang Mục ưa thích nền tối.
    if (!tabs.length) tabs.push({ id: id + 1, url: 'about:blank', title: '', hold: true });
    // 4.11: như Safari: đóng một thẻ thì các thẻ còn lại trượt vào lấp chỗ (lò xo của iOS, chạy ở tầng vẽ gốc).
    if (gridNow.current) LayoutAnimation.configureNext({ duration: 420, update: { type: 'spring', springDamping: 0.82 }, delete: { type: 'easeOut', property: 'opacity', duration: 150 } });
    setB({ tabs, cur: Math.max(0, Math.min(bstate().cur - (i < bstate().cur ? 1 : 0), tabs.length - 1)) });
    // 4.4.1: bỏ ảnh chụp của tab đã đóng cho nhẹ RAM.
    setShots((x) => {
      if (!(id in x)) return x;
      const { [id]: _drop, ...rest } = x;
      return rest;
    });
  };
  const closeAllTabs = () => {
    const id = Math.max(0, ...bstate().tabs.map((t) => t.id)) + 1;
    setB({ tabs: [{ id, url: 'about:blank', title: '', hold: true }], cur: 0 });
    setShots({});
  };
  const marked = b.marks.some((m) => m.url === tab.url);
  const mark = () => {
    tap();
    const m = { url: tab.url, title: tab.title || hostOf(tab.url) };
    setB({
      marks: marked ? b.marks.filter((x) => x.url !== tab.url) : [m, ...b.marks].slice(0, 100),
      // 4.4: Mục ưa thích đã sửa thì dấu trang mới vẫn lên đầu Mục ưa thích như trước.
      ...(b.favs && !marked && !b.favs.some((x) => x.url === m.url) ? { favs: [m, ...b.favs] } : {}),
    });
  };
  const onNav = useRef((id: number, n: Partial<Nav>, url?: string, title?: string) => {
    setNavs((x) => ({ ...x, [id]: { ...(x[id] ?? { back: false, fwd: false, loading: false, pct: 0 }), ...n } }));
    if (n.loading === false && bstate().tabs[bstate().cur]?.id === id) snapSoon(900);
    // 4.4: about:blank / about:srcdoc / blob:… (khung trống lúc mở tab nền, trang con) không bao giờ thành địa chỉ của tab.
    if (!url || !/^https?:/i.test(url)) return;
    const t = bstate().tabs.find((x) => x.id === id);
    if (!t) return;
    if (url !== t.url || (title && title !== t.title)) setTabBy(id, { url, title: title || hostOf(url) });
    if (!t.priv) visit(url, title || '');
  }).current;
  // 4.4.2: chỉ thu thanh khi NGÓN cuộn xuống từ từ (mỗi nhịp 8–260 điểm). Trang tự nhảy một phát xa (anchor, SPA đổi nội dung,
  // ảnh tải xong làm dài trang) thì không thu. Đầu trang, cuối trang, cuộn lên: hiện đủ.
  const onScrollY = useRef((d: number, y: number, end: boolean) => {
    lastScroll.current = Date.now();
    snapSoon();
    if (y < 30 || d < -8 || end) show(true);
    else if (d > 8 && d < 260) show(false);
  }).current;
  const setRef = useRef((id: number, r: WebView<object> | null) => void refs.set(id, r)).current;
  // 4.2: trang tự mở tab mới (web phim hay bật trang quảng cáo khi chạm) thì mở PHÍA SAU, không nhảy lên che trang đang xem.
  // Tên miền quảng cáo/cá cược đã biết thì chặn hẳn; nhiều tab bật liên tiếp trong 4 giây thì gộp lại thành một.
  const lastBg = useRef({ id: 0, at: 0 });
  const [bgNote, setBgNote] = useState<{ id: number; n: number } | null>(null);
  const bgT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onNewTab = useRef((url: string) => {
    if (!url || adHost(url)) return;
    const st0 = bstate();
    const priv = !!st0.tabs[st0.cur]?.priv;
    const now = Date.now();
    const prev = st0.tabs.find((t) => t.id === lastBg.current.id);
    let id: number;
    if (prev && now - lastBg.current.at < 4000) {
      id = prev.id;
      setB({ tabs: st0.tabs.map((t) => (t.id === id ? { ...t, url, title: hostOf(url) } : t)) });
    } else {
      id = Math.max(0, ...st0.tabs.map((t) => t.id)) + 1;
      setB({ tabs: [...st0.tabs, { id, url, title: hostOf(url), priv }] });
    }
    lastBg.current = { id, at: now };
    setBgNote((x) => ({ id, n: x && x.id === id ? x.n : 1 }));
    if (bgT.current) clearTimeout(bgT.current);
    bgT.current = setTimeout(() => setBgNote(null), 2500);
  }).current;
  const clearData = () => refs.forEach((r) => (r as unknown as { clearCache?: (all: boolean) => void } | null)?.clearCache?.(true));

  const H = 50;
  // Thanh Safari: cao FULL khi hiện, thu lại còn MINI (dòng tên trang) khi cuộn.
  // 3.8: ô địa chỉ to hơn 20%, 5 nút nhỏ hơn 10%, cả cụm hạ thấp ~15% (ăn bớt phần đệm thanh Home) để trang có thêm chỗ.
  // 3.9: ô địa chỉ thấp hơn 20% (55 → 44), cỡ chữ giữ nguyên.
  const FULL = 98;
  const BOT = Math.max(0, insets.bottom - 16);
  // Trên cùng: trang bắt đầu ngay dưới đảo động (đảo cao tới ~48 điểm, vùng an toàn 59-62), chừa 1 chút.
  const TOP = insets.top >= 59 ? insets.top - 9 : insets.top;
  const MINI = 34;
  const lift = bar.interpolate({ inputRange: [0, 1], outputRange: [FULL - MINI, 0] });
  const sug = edit !== null && typed && b.sugg ? suggest(edit) : [];
  // Mục ưa thích: dấu trang trước, rồi vài trang hay dùng.
  const favs = b.favs ?? [...b.marks, ...FAVS.filter((f) => !b.marks.some((m) => hostOf(m.url) === hostOf(f.url)))].slice(0, 16);
  // 4.4: giữ lâu một ô Mục ưa thích hiện menu kiểu Safari: Sửa, Mở tab mới, Mở tab riêng tư, Sao chép link, Đưa lên đầu, Xóa.
  const [favMenu, setFavMenu] = useState<string | null>(null);
  const [favEdit, setFavEdit] = useState<{ url: string; name: string; to: string } | null>(null);
  const [favGone, setFavGone] = useState<string | null>(null);
  const setFavs = (f: { url: string; title: string }[]) => setB({ favs: f });
  const favPick = (url: string, id: string) => {
    const f = favs.find((x) => x.url === url);
    if (!f) return;
    if (id === 'edit') setFavEdit({ url: f.url, name: f.title, to: f.url });
    else if (id === 'tab') newTab(f.url, false);
    else if (id === 'priv') newTab(f.url, true);
    else if (id === 'copy') void Clipboard.setStringAsync(f.url);
    else if (id === 'top') setFavs([f, ...favs.filter((x) => x.url !== f.url)]);
    else if (id === 'del') favDel(f.url);
  };
  const favDel = (url: string) => {
    setFavGone(url); // ô thu nhỏ bằng lò xo rồi mới bỏ khỏi danh sách
    setTimeout(() => {
      setFavs(favs.filter((f) => f.url !== url));
      setFavGone(null);
    }, 260);
  };
  // 4.3: như Safari: vuốt ngang ô địa chỉ để sang tab bên cạnh (cùng loại thường/riêng tư). Ô đi theo ngón, thả là đổi tab,
  // ô mới trượt vào từ phía bên kia bằng lò xo; hết tab thì nảy về.
  const urlX = useRef(new Animated.Value(0)).current;
  const urlPan = useRef(
    PanResponder.create({
      // 4.4.4: như Safari: vuốt ngang thanh địa chỉ = đổi tab; vuốt LÊN thanh địa chỉ = mở màn tab.
      onMoveShouldSetPanResponder: (_e, g) => (Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2) || (g.dy < -14 && Math.abs(g.dy) > Math.abs(g.dx) * 2),
      onPanResponderGrant: () => void (urlMode.current = ''),
      onPanResponderMove: (_e, g) => {
        if (!urlMode.current) {
          urlMode.current = Math.abs(g.dx) > Math.abs(g.dy) ? 'h' : 'v';
          if (urlMode.current === 'v' && g.dy < 0) pullFns.current.begin();
        }
        if (urlMode.current === 'h') urlX.setValue(g.dx);
        else pullFns.current.move(g.dy);
      },
      onPanResponderRelease: (_e, g) => {
        if (urlMode.current === 'v') return void (pull.current.on ? pullFns.current.end(g.dy, g.vy) : g.dy < -40 || g.vy < -0.4 ? urlUp.current() : null);
        urlSwipe.current(g.dx, g.vx);
      },
      onPanResponderTerminate: (_e, g) => (urlMode.current === 'v' ? pullFns.current.end(g.dy, 0) : spring(urlX, 0, { cfg: SNAPPY }).start()),
    }),
  ).current;
  // 4.11: như Safari: kéo thanh địa chỉ LÊN thì trang thu nhỏ theo ngón về đúng thẻ của nó; thả quá nửa đường (hoặc vuốt
  // nhanh) là vào màn tab, kéo ngược xuống là trở lại trang. Thẻ chạy bằng luồng vẽ, ngón chỉ đặt vị trí.
  const pull = useRef({ on: false, ok: false });
  const pullFns = useRef({ begin: () => {}, move: (_dy: number) => {}, end: (_dy: number, _vy: number) => {} });
  pullFns.current = {
    begin: () => {
      if (zoomBusy.current || grid || pull.current.on) return;
      Keyboard.dismiss();
      lock();
      pull.current = { on: true, ok: false };
      const id = tab.id;
      setPrivView(!!tab.priv);
      zA.setValue(1);
      zFade.setValue(1);
      setZoom({ id, shot: shots[id], dir: 'out' });
      setGrid(true);
      if (tab.url !== 'about:blank' && pageBox.current) {
        const m = shotMeta.current[id];
        if (!(shots[id] && m && m.url === tab.url && m.at >= lastScroll.current))
          captureRef(pageBox, { format: 'jpg', quality: 0.7, width: 420, result: 'tmpfile' })
            .then((uri) => (setShots((x) => ({ ...x, [id]: uri })), setZoom((z) => (z && z.id === id ? { ...z, shot: uri } : z))))
            .catch(() => {});
      }
      setTimeout(() => {
        const c = cardRefs.current[id];
        if (!c || !pull.current.on) return;
        c.measureInWindow((x, y, w, h) => {
          if (!w || !h || !pull.current.on) return;
          pull.current.ok = true;
          setZoom((z) => (z && z.id === id ? { ...z, r: { x, y, w, h } } : z));
        });
      }, 30);
    },
    move: (dy) => {
      if (!pull.current.on) return;
      zA.setValue(Math.max(0, Math.min(1, 1 + dy / 420)));
    },
    end: (dy, vy) => {
      if (!pull.current.on) return;
      pull.current.on = false;
      const v = Math.max(-8, Math.min(8, (vy * 1000) / 420));
      const toGrid = dy < -110 || vy < -0.35;
      if (toGrid) spring(zA, 0, { velocity: v, cfg: ZOOM }).start(() => (setZoom(null), unlock()));
      else spring(zA, 1, { velocity: v, cfg: ZOOM }).start(() => (setGrid(false), setZoom(null), unlock()));
    },
  };
  const urlMode = useRef<'' | 'h' | 'v'>('');
  const urlSwipe = useRef((_dx: number, _vx: number) => {});
  const urlUp = useRef(() => {});
  urlUp.current = () => openGrid();
  urlSwipe.current = (dx, vx) => {
    const dir = dx < -70 || vx < -0.5 ? 1 : dx > 70 || vx > 0.5 ? -1 : 0;
    const group = bstate().tabs.map((t, i) => [t, i] as const).filter(([t]) => !!t.priv === !!tab.priv && !t.hold);
    const at = group.findIndex(([t]) => t.id === tab.id);
    const nx = group[at + dir];
    // 4.4.4: như Safari: vuốt trái ở tab cuối cùng thì mở tab mới.
    if (dir === 1 && !nx && tab.url !== 'about:blank') {
      tap();
      return void Animated.timing(urlX, { toValue: -width, duration: 120, useNativeDriver: true }).start(() => {
        freshTab();
        urlX.setValue(width * 0.6);
        spring(urlX, 0, { cfg: SNAPPY }).start();
      });
    }
    if (!dir || !nx) return void spring(urlX, 0, { velocity: vx, cfg: SNAPPY }).start();
    tap();
    Animated.timing(urlX, { toValue: -dir * width, duration: 120, useNativeDriver: true }).start(() => {
      setB({ cur: nx[1] });
      urlX.setValue(dir * width * 0.6);
      spring(urlX, 0, { cfg: SNAPPY }).start();
    });
  };
  // Ra khỏi màn tab bằng cách nào cũng vậy: tab chờ thành tab thường (trang Mục ưa thích).
  useEffect(() => {
    if (!grid && bstate().tabs.some((t) => t.hold)) setB({ tabs: bstate().tabs.map((t) => ({ ...t, hold: undefined })) });
    // 4.5: thanh dưới gắn với zA (1 = đang xem trang, 0 = màn tab). Ra/vào màn tab KHÔNG qua hoạt cảnh thẻ (Xong, mở từ
    // Lịch sử, tab mới…) thì đặt zA đúng chỗ, và luôn hiện đủ thanh khi rời màn tab.
    if (!zoomBusy.current) zA.setValue(grid ? 0 : 1);
    if (!grid) showBar();
  }, [grid]);
  // 4.5: Trình duyệt được giữ sống khi về Tivi / sang app khác: lúc ẩn tạm dừng video, tiếng trong mọi tab (trừ đang PiP),
  // về lại thì phát tiếp đúng những cái đã dừng. Trang, vị trí cuộn, tab giữ nguyên vì WebView không bị gỡ.
  const active = useAppActive();
  useEffect(() => {
    const js = active
      ? `(function(){document.querySelectorAll('video,audio').forEach(function(m){if(m.dataset.xtp){delete m.dataset.xtp;var p=m.play();p&&p.catch&&p.catch(function(){})}})})();true;`
      : `(function(){if(document.pictureInPictureElement)return;document.querySelectorAll('video,audio').forEach(function(m){if(!m.paused&&!m.ended){m.dataset.xtp='1';m.pause()}})})();true;`;
    refs.forEach((w) => w?.injectJavaScript?.(js));
    if (active && !gridNow.current) showBar();
    // 4.4.3: tấm gốc iOS phủ cả app, nên rời Trình duyệt thì đóng tấm đang mở.
    if (!active) setPanel('');
  }, [active]);
  // Đổi tab hay app quay lại: thanh dưới luôn hiện đủ.
  useEffect(() => {
    if (!grid) showBar();
    setFind(null);
  }, [b.cur]);
  // 4.4.2: tab đang xem sang trang khác (kể cả trang kiểu SPA tự đổi địa chỉ), đóng ô gõ địa chỉ, bàn phím đóng: hiện đủ thanh.
  useEffect(() => {
    if (!gridNow.current) showBar();
  }, [tab.url, edit === null]);
  useEffect(() => {
    const k = Keyboard.addListener('keyboardDidHide', () => !gridNow.current && showBar());
    return () => k.remove();
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      if (!zoomBusy.current) zA.setValue(gridNow.current ? 0 : 1);
      if (!gridNow.current) showBar();
    });
    return () => sub.remove();
  }, []);
  // 4.5: hàm cố định cho thẻ (gọi bản mới nhất qua ref) để TabCard memo không vẽ lại cả lưới.
  const cardFns = useRef({ open: openCard, close: closeTab });
  cardFns.current = { open: openCard, close: closeTab };
  const cardOpen = useCallback((id: number) => cardFns.current.open(id), []);
  const cardClose = useCallback((id: number) => cardFns.current.close(id), []);
  const cardMenu = useCallback((id: number, a: string) => {
    const t = bstate().tabs.find((x) => x.id === id);
    if (!t) return;
    if (a === 'copy') void Clipboard.setStringAsync(t.url);
    else if (a === 'share') void Share.share({ url: t.url, message: t.url }).catch(() => {});
    else if (a === 'others') {
      setB({ tabs: [t], cur: 0 });
      setShots((x) => (x[id] ? { [id]: x[id] } : {}));
    }
  }, []);
  const cardRef = useCallback((id: number, r: unknown) => void (cardRefs.current[id] = r as Meas | null), []);
  // 4.12.4 anh (video Safari): ô "Tìm kiếm tab" trên lưới, lọc theo tên trang / địa chỉ.
  const kq = tabQ.trim().toLowerCase();
  const shownTabs = b.tabs.map((t, i) => [t, i] as const).filter(([t]) => !!t.priv === privView && !t.hold && (!kq || (t.title || '').toLowerCase().includes(kq) || t.url.toLowerCase().includes(kq)));
  // 4.12.4: chỉ 1 tab thì thẻ to nằm giữa màn như Safari.
  const one = shownTabs.length === 1 && !kq;
  // 4.11.1: lưới dồn đáy: tính sẵn chỗ cuộn để hàng có tab đang xem nằm sát thanh dưới (đặt trước khi vẽ, nên đo thẻ đúng ngay).
  const cardW = one ? Math.round(width * 0.68) : (width - 36) / 2;
  const cardH = one ? Math.round(cardW * 1.62) : cardW * 1.32;
  const winH = Dimensions.get('window').height;
  const rowH = cardH + 27 + 18;
  const gridBot = insets.bottom + 90;
  const viewH = winH - (insets.top + 4 + 40);
  const rows = Math.ceil(shownTabs.length / 2);
  const contentH = 12 + rows * rowH - 18 + gridBot;
  const curK = Math.max(0, shownTabs.findIndex(([, j]) => j === b.cur));
  const gridOff = one ? 0 : Math.max(0, Math.min(contentH - viewH, 12 + (Math.floor(curK / 2) + 1) * rowH - 18 - (viewH - gridBot)));
  // Máy quay của lưới: tâm phóng là thẻ đang bay, hệ số = khung trang / thẻ (theo chiều ngang).
  const gridCam = (() => {
    const r = zoom?.r;
    if (!r) return null;
    const S = full.w / r.w;
    const cx = width / 2;
    const cy = winH / 2;
    const rx = r.x + r.w / 2;
    const ry = r.y + r.h / 2;
    const kx = full.x + full.w / 2 - rx - (rx - cx) * (S - 1);
    const ky = full.y + full.h / 2 - ry - (ry - cy) * (S - 1);
    return {
      transform: [
        { translateX: zA.interpolate({ inputRange: [0, 1], outputRange: [0, kx] }) },
        { translateY: zA.interpolate({ inputRange: [0, 1], outputRange: [0, ky] }) },
        { scale: zA.interpolate({ inputRange: [0, 1], outputRange: [1, S] }) },
      ],
    };
  })();

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ height: TOP, backgroundColor: tab.priv ? '#14161c' : '#000' }} />
      <View ref={pageBox} collapsable={false} style={{ flex: 1, backgroundColor: '#000' }}>
        {ready &&
          // 4.0: tab trống chưa tạo WebView (đỡ tốn bộ nhớ lúc mở tab mới); gõ địa chỉ xong mới tạo.
          live.filter((t) => t.url !== 'about:blank').map((t) => (
            <Page key={`${t.id}-${b.block ? 1 : 0}-${t.desk || b.deskAll ? 1 : 0}-${b.allow.join(',')}`} tab={t} active={t.id === tab.id} block={b.block} zoom={b.zooms?.[hostOf(t.url)] ?? b.zoom} popups={b.popups} bottomPad={FULL + BOT} set={setRef} onNav={onNav} onScrollY={onScrollY} onNewTab={onNewTab} autoplay={b.autoplay} deskAll={b.deskAll} onMedia={onMedia} onFile={onFile} />
          ))}
        {ready && tab.url === 'about:blank' && (
          <ScrollView alwaysBounceVertical contentContainerStyle={{ padding: 16, paddingTop: 24, paddingBottom: FULL + BOT + 20 }}>
            <Text style={st.h}>Mục ưa thích</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {favs.map((f) => (
                <FavTile key={f.url} f={f} go={go} first={favs[0]?.url === f.url} onPick={favPick} gone={favGone === f.url} />
              ))}
            </View>
          </ScrollView>
        )}
        {warming && <WebView key={warmKey} source={{ html: '<html></html>' }} applicationNameForUserAgent={`XTWeb XTNoAds ${UA_TAIL}`} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />}
        {!ready && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Shield on />
            <Text style={{ color: GREY }}>Đang chuẩn bị bộ chặn quảng cáo…</Text>
          </View>
        )}
      </View>
      {ready && !b.tvHint && edit === null && !grid && !panel && (
        <Press label="Đã hiểu" onPress={() => setB({ tvHint: true })} style={[st.pill, { top: TOP + 12, bottom: undefined, gap: 8 }]}>
          <TvIco />
          <Text style={{ fontSize: 14 }}>Vuốt từ mép trái và giữ một chút để về Tivi</Text>
          <Text style={{ fontSize: 14, color: BLUE }}>Đã hiểu</Text>
        </Press>
      )}

      {/* 4.2: bỏ tính năng Tải về (người xem chỉ duyệt web bình thường). */}
      {!!bgNote && edit === null && !grid && (
        <Rise>
          <Press label="Xem trang vừa mở phía sau" onPress={() => { const i = bstate().tabs.findIndex((t) => t.id === bgNote.id); if (i >= 0) setB({ cur: i }); setBgNote(null); }} style={[st.pill, { bottom: BOT + FULL + 10 }]}>
            <TabsIco />
            <Text style={{ fontSize: 14 }}>Đã mở 1 trang phía sau</Text>
            <Text style={{ fontSize: 14, color: BLUE }}>Xem</Text>
          </Press>
        </Rise>
      )}

      {/* 3.4: thanh dưới y như Safari: cố định sát đáy, tràn hết chiều ngang, ô địa chỉ trong thanh, 5 nút xanh bên dưới.
          Cuộn xuống thì thu lại còn dòng tên trang nhỏ; chạm dòng đó hoặc cuộn lên là hiện lại. */}
      {/* 4.10.2 anh: "bấm tag đa nhiệm xong trở về là mất thanh dưới", "lâu lâu vẫn bị mất, tắt app mở lại mới có": độ mờ của lớp
          bọc đổi qua lại giữa giá trị Animated (lúc thẻ bay) và số 1 cố định; iOS kiến trúc mới đôi khi giữ nguyên số cuối của
          Animated (0) nên thanh biến mất hẳn. Giờ luôn gắn zA (1 = đang xem trang, 0 = màn tab), không đổi kiểu nữa. */}
      {/* 4.4: lúc thẻ phóng/thu, thanh này nằm trên lớp phủ và hiện/mờ theo đúng lò xo của thẻ (lớp bọc riêng, driver JS,
          không đụng transform native của thanh bên trong). */}
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: zoom?.r ? 26 : 10, opacity: zA.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] }), transform: [{ translateY: zA.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
      <Animated.View style={[st.dock, { height: FULL + BOT, transform: [{ translateY: lift }], opacity: edit === null && find === null ? 1 : 0 }]} pointerEvents={edit === null && find === null ? 'box-none' : 'none'}>
        <BlurView intensity={50} tint="dark" style={[StyleSheet.absoluteFill, FOOT_BLACK && { bottom: BOT }]} />
        <View style={[StyleSheet.absoluteFill, FOOT_BLACK && { bottom: BOT }, { backgroundColor: tab.priv ? 'rgba(28,30,48,0.86)' : 'rgba(22,22,24,0.84)' }]} />
        {FOOT_BLACK && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BOT, backgroundColor: '#000' }} />}
        <View style={st.hair} />
        <Animated.View style={{ opacity: bar }} pointerEvents={up ? 'auto' : 'none'}>
          <Animated.View {...urlPan.panHandlers} style={[st.url, { transform: [{ translateX: urlX }] }]}>
            <Press label="Bảng trang" onPress={() => setPanel('menu')} style={{ paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 16.5, fontWeight: '600' }}>
                a<Text style={{ fontSize: 22, fontWeight: '600' }}>A</Text>
              </Text>
              <Shield size={16.5} on={b.block && !b.allow.includes(hostOf(tab.url))} />
            </Press>
            <Press label="Sửa địa chỉ" onPress={() => (setTyped(false), setEdit(/^https?:/i.test(tab.url) ? tab.url : ''))} style={{ flex: 1, height: 42, justifyContent: 'center' }}>
              <Text style={{ fontSize: 18.4, textAlign: 'center' }} numberOfLines={1}>{tab.priv ? 'Riêng tư · ' : ''}{hostOf(tab.url) || 'Tìm kiếm hoặc nhập tên trang web'}</Text>
            </Press>
            <Press label={nav.loading ? 'Dừng tải' : 'Tải lại'} onPress={() => (nav.loading ? web()?.stopLoading() : web()?.reload())} style={{ padding: 4 }}>
              <Ico d={nav.loading ? I.stop : I.reload} size={22} />
            </Press>
            {nav.loading && nav.pct < 1 && <View pointerEvents="none" style={{ position: 'absolute', left: 8, bottom: 0, height: 2.5, borderRadius: 2, width: `${Math.max(4, nav.pct * 96)}%`, backgroundColor: BLUE }} />}
          </Animated.View>
          <View style={st.tools}>
            <Press label="Lùi" onPress={() => web()?.goBack()} style={st.tool}><SIco d={SAF.back} on={nav.back} /></Press>
            <Press label="Tới" onPress={() => web()?.goForward()} style={st.tool}><SIco d={SAF.fwd} on={nav.fwd} /></Press>
            <Press label="Chia sẻ" onPress={() => void Share.share({ url: tab.url, message: tab.url }).catch(() => {})} style={st.tool}><SIco d={SAF.share} /></Press>
            {/* 4.2: bấm = Dấu trang và Lịch sử; giữ = menu nhanh thêm dấu trang (như Safari). */}
            <NMenu
              style={st.tool}
              onPick={(id) => (id === 'mark' ? mark() : setPanel('hist'))}
              items={[
                { id: 'mark', title: marked ? 'Bỏ dấu trang' : 'Thêm dấu trang', image: marked ? 'book.fill' : 'book' },
                { id: 'hist', title: 'Dấu trang và lịch sử', image: 'clock' },
              ]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Lịch sử và dấu trang" onPress={() => (tap(), setPanel('hist'))} style={({ pressed }) => [st.toolIn, pressed && { opacity: 0.6 }]}><SIco d={SAF.book} /></Pressable>
            </NMenu>
            {/* 4.4.4: giữ nút tab như Safari: Tab mới, Tab riêng tư mới, Đóng tab này, Đóng tất cả. */}
            <NMenu
              style={st.tool}
              onPick={(id) => {
                if (id === 'new') newTab(HOME, false);
                else if (id === 'priv') newTab(HOME, true);
                else if (id === 'close') closeTab(tab.id);
                else if (id === 'all') closeAllTabs();
              }}
              items={[
                ...(b.tabs.length > 1 ? [{ id: 'all', title: `Đóng tất cả ${b.tabs.length} tab`, image: 'xmark', red: true }] : []),
                { id: 'close', title: 'Đóng tab này', image: 'xmark' },
                { id: 'priv', title: 'Tab riêng tư mới', image: 'hand.raised' },
                { id: 'new', title: 'Tab mới', image: 'plus.square.on.square' },
              ]}>
              <Press label="Các tab" onPress={openGrid} style={st.toolIn}><TabsIco /></Press>
            </NMenu>
          </View>
        </Animated.View>
        <Animated.View style={[st.mini, { opacity: bar.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} pointerEvents={up ? 'none' : 'auto'}>
          {/* 4.4.2: thu gọn kiểu Safari: viên tên miền luôn thấy rõ, chạm là bung lại đủ thanh. */}
          <Press label="Hiện thanh địa chỉ" onPress={() => show(true)} style={{ alignItems: 'center', height: MINI, justifyContent: 'center' }}>
            <View style={{ paddingHorizontal: 14, height: 26, borderRadius: 13, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)', maxWidth: '70%' }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: '#fff' }} numberOfLines={1}>{tab.priv ? 'Riêng tư · ' : ''}{hostOf(tab.url) || 'Trang trống'}</Text>
            </View>
          </Press>
        </Animated.View>
      </Animated.View>
      </Animated.View>
      {/* Dải đen dưới cùng đứng yên trong lúc thẻ phóng/thu. */}
      {!!zoom?.r && FOOT_BLACK && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BOT, backgroundColor: '#000', zIndex: 27 }} />}

      {find !== null && (
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, zIndex: 16, bottom: kbA.interpolate({ inputRange: [0, insets.bottom, insets.bottom + 1, 2000], outputRange: [insets.bottom, insets.bottom, insets.bottom + 1, 2000] }), paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Glass r={20} style={{ flex: 1, height: 44 }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 }}>
              <Ico d={I.search} size={16} color={GREY} />
              <TextInput
                autoFocus
                value={find}
                placeholder="Tìm trên trang"
                placeholderTextColor={GREY}
                onChangeText={(q) => {
                  setFind(q);
                  if (findT.current) clearTimeout(findT.current);
                  findT.current = setTimeout(() => findGo(q, 0), 180);
                }}
                onSubmitEditing={() => find && findGo(find, 1)}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
                maxFontSizeMultiplier={1}
                style={{ flex: 1, fontSize: 17, color: '#fff' }}
              />
              {!!find && <Text numberOfLines={1} style={{ color: GREY, fontSize: 14 }}>{hits.n ? `${hits.i || 0}/${hits.n}` : 'Không thấy'}</Text>}
            </View>
          </Glass>
          <Press label="Chỗ trước" onPress={() => find && findGo(find, -1)} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center', opacity: hits.n ? 1 : 0.35 }}><Ico d={I.chUp} size={22} color={BLUE} /></Press>
          <Press label="Chỗ sau" onPress={() => find && findGo(find, 1)} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center', opacity: hits.n ? 1 : 0.35 }}><Ico d={I.chDown} size={22} color={BLUE} /></Press>
          <Press label="Xong tìm" onPress={findEnd} style={{ height: 44, paddingHorizontal: 6, justifyContent: 'center' }}><Text style={{ color: BLUE, fontSize: 17, fontWeight: '600' }}>Xong</Text></Press>
        </Animated.View>
      )}
      {/* Gõ địa chỉ kiểu Safari: ô nằm ngay trên bàn phím, phía trên là Mục ưa thích hoặc gợi ý. */}
      {edit !== null && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.94)', zIndex: 15, paddingTop: insets.top + 8 }]}>
          <ScrollView alwaysBounceVertical keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: kb + 90 }}>
            {typed && sug.length > 0 ? (
              <View style={{ gap: 2 }}>
                <Text style={st.h}>Gợi ý</Text>
                {sug.map((x) => (
                  <Press key={x.url} label={x.title} onPress={() => go(x.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 52 }}>
                    <Ico d={x.mark ? I.book : I.clock} size={17} color={x.mark ? ACC : GREY} />
                    <View style={{ flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)', paddingBottom: 6 }}>
                      <Text numberOfLines={1} style={{ fontSize: 15.5 }}>{x.title}</Text>
                      <Text numberOfLines={1} style={{ color: GREY, fontSize: 12.5 }}>{hostOf(x.url)}</Text>
                    </View>
                  </Press>
                ))}
              </View>
            ) : (
              <View>
                <Text style={st.h}>Mục ưa thích</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {favs.map((f) => (
                    <FavTile key={f.url} f={f} go={go} first={favs[0]?.url === f.url} onPick={(u, id) => (Keyboard.dismiss(), favPick(u, id))} gone={favGone === f.url} />
                  ))}
                </View>
              </View>
            )}
          </ScrollView>
          <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: kbA.interpolate({ inputRange: [0, insets.bottom, insets.bottom + 1, 2000], outputRange: [insets.bottom, insets.bottom, insets.bottom + 1, 2000] }), paddingHorizontal: 10, paddingVertical: 8 }}>
            <Glass r={22} style={{ height: 50 }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 6 }}>
              <Ico d={I.search} size={17} color={GREY} />
              <TextInput
                autoFocus
                value={edit}
                onChangeText={(t) => (setEdit(t), setTyped(true))}
                onSubmitEditing={() => edit.trim() && go(edit)}
                selectTextOnFocus
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="web-search"
                returnKeyType="go"
                keyboardAppearance="dark"
                placeholder="Tìm kiếm hoặc nhập tên trang web"
                placeholderTextColor={GREY}
                style={{ flex: 1, color: '#fff', fontSize: 17, height: 50 }}
              />
              {!!edit && <Press label="Xóa chữ" onPress={() => (setEdit(''), setTyped(true))} style={{ padding: 6 }}><View style={st.clear}><Ico d={I.stop} size={10} color="#000" /></View></Press>}
              <Press label="Hủy" onPress={() => (Keyboard.dismiss(), setEdit(null))} style={{ paddingHorizontal: 8, height: 44, justifyContent: 'center' }}><Text style={{ color: ACC, fontSize: 16, fontWeight: '600' }}>Hủy</Text></Press>
              </View>
            </Glass>
          </Animated.View>
        </View>
      )}

      {panel === 'menu' && (
        <PageMenu
          url={tab.url}
          desk={!!tab.desk}
          priv={!!tab.priv}
          marked={marked}
          bottom={insets.bottom}
          close={() => setPanel('')}
          onDesk={() => (setTabBy(tab.id, { desk: !tab.desk }), setPanel(''))}
          onMark={() => (mark(), setPanel(''))}
          onHistory={() => setPanel('hist')}
          onExit={onBack}
          onSettings={() => setPanel('set')}
          onFind={() => (setPanel(''), setFind(''))}
          reading={reader === tab.id}
          translated={!!fromTranslate(tab.url)}
          onReader={() => {
            setPanel('');
            const w = web();
            if (!w) return;
            if (reader === tab.id) return void (setReader(null), w.reload());
            setReader(tab.id);
            w.injectJavaScript(READER_JS);
          }}
          onTranslate={() => {
            setPanel('');
            setReader(null);
            const o = fromTranslate(tab.url);
            go(o ?? toTranslate(tab.url));
          }}
          onMedia={() => {
            setPanel('media');
            web()?.injectJavaScript(SCAN_JS);
          }}
        />
      )}

      {grid && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: privView ? '#14162a' : '#000', zIndex: 20 }]}>
          {/* 4.12.7 anh: "nền đen": màn tab nền đen (tab riêng tư vẫn xanh tím đậm để phân biệt). */}
          {privView && <LinearGradient pointerEvents="none" colors={['#262a48', '#181a30', '#101222']} style={StyleSheet.absoluteFill} />}
          {/* 4.11.1: như Safari: cả lưới thẻ thu/phóng cùng thẻ đang bay (như máy quay lùi ra / tiến vào), tâm là thẻ đó.
              zA = 1: lưới phóng to sao cho thẻ trùng khung trang; zA = 0: lưới đúng cỡ. Dời + phóng tuyến tính theo zA, chạy luồng vẽ. */}
          <Animated.View shouldRasterizeIOS={!!zoom?.r} style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 4, opacity: zoom && !zoom.r ? 0 : 1 }, gridCam]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 40 }}>
            <View style={{ flex: 1, height: 36, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 }}>
              <Ico d={I.search} size={16} color="rgba(255,255,255,0.6)" />
              <TextInput value={tabQ} onChangeText={setTabQ} placeholder="Tìm kiếm tab" placeholderTextColor="rgba(255,255,255,0.55)" autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" style={{ flex: 1, color: '#fff', fontSize: 17 }} />
            </View>
          </View>
          {/* 4.11.1 anh: dùng 1 tay: thẻ dồn xuống đáy (sát ngón cái), mở ra đã cuộn sẵn tới hàng có tab đang xem. */}
          <ScrollView alwaysBounceVertical contentOffset={{ x: 0, y: gridOff }} style={{ flex: 1 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, alignContent: one ? 'center' : 'flex-end', justifyContent: one ? 'center' : 'flex-start', padding: 12, paddingBottom: insets.bottom + 90, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 }}>
            {!shownTabs.length && <Text style={[ps.note, { width: '100%', textAlign: 'center', marginBottom: 40 }]}>{kq ? 'Không có tab nào khớp' : privView ? 'Tab riêng tư không ghi lịch sử, cookie mất khi đóng tab. Bấm + để mở.' : 'Không có tab nào'}</Text>}
            {shownTabs.map(([t, i], k) => (
              <TabCard key={t.id} enter={i === b.cur ? -1 : 30 + Math.min(Math.abs(k - Math.max(0, shownTabs.findIndex(([, j]) => j === b.cur))), 8) * 22} t={t} w={cardW} h={cardH} ar={full.h / full.w} cur={i === b.cur} shot={shots[t.id]} hidden={zoom?.id === t.id} onRef={cardRef} onOpen={cardOpen} onClose={cardClose} onMenu={cardMenu} />
            ))}
          </ScrollView>
          </Animated.View>
          <Animated.View style={[st.dock, { height: 56 + insets.bottom, paddingBottom: insets.bottom, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 4, opacity: zA.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0] }) }]}>
            <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: privView ? 'rgba(24,26,46,0.6)' : 'rgba(18,18,20,0.7)' }]} />
            {/* 4.1: thanh dưới màn tab như Safari: + bên trái, Riêng tư / N tab ở giữa, Xong bên phải. */}
            <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              <View style={[ps.chip, { flexDirection: 'row', padding: 3, height: 40, borderRadius: 20, gap: 2, paddingHorizontal: 3 }]}>
                <Press label="Tab riêng tư" onPress={() => setPrivView(true)} style={[st.segB, privView && st.segOn]}><Text style={{ fontSize: 15 }}>Riêng tư</Text></Press>
                <Press label="Tab thường" onPress={() => setPrivView(false)} style={[st.segB, !privView && st.segOn]}><Text style={{ fontSize: 15 }}>{b.tabs.filter((t) => !t.priv && !t.hold).length} tab</Text></Press>
              </View>
            </View>
            <Press label="Tab mới" onPress={freshTab} style={{ width: 48, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ico d={I.plus} size={26} /></Press>
            <View style={{ flex: 1 }} />
            <Press label="Xong" onPress={() => !zoomBusy.current && (bstate().tabs.some((t) => t.hold) && setB({ tabs: bstate().tabs.map((t) => ({ ...t, hold: undefined })), cur: 0 }), setGrid(false))} style={{ height: 44, paddingHorizontal: 8, justifyContent: 'center' }}><Text style={{ color: BLUE, fontWeight: '600', fontSize: 17 }}>Xong</Text></Press>
          </Animated.View>
        </View>
      )}

      {!!zoom?.r && (() => {
        // 4.10.4: thẻ bay chỉ dời + phóng (translate/scale) chạy trên luồng vẽ của iPhone (useNativeDriver), không đổi
        // left/top/width/height từng khung qua JS nữa, nên trang nặng vẫn mượt. Lớp ngoài co méo theo khung thẻ, lớp trong
        // bù lại chiều dọc để ảnh trang luôn đúng tỉ lệ (bám mép trên như thẻ).
        const r = zoom.r;
        const sx = zA.interpolate({ inputRange: [0, 1], outputRange: [r.w / full.w, 1] });
        const sy = zA.interpolate({ inputRange: [0, 1], outputRange: [r.h / full.h, 1] });
        const k = Animated.divide(sx, sy);
        return (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            zIndex: 25,
            overflow: 'hidden',
            backgroundColor: '#1c1c1e',
            opacity: zFade,
            left: full.x,
            top: full.y,
            width: full.w,
            height: full.h,
            // bo góc lúc ở cỡ thẻ đúng bằng góc thẻ (18), để lúc chạm thẻ không thấy góc đổi
            borderRadius: Math.min(44, Math.round((18 * full.w) / r.w)),
            transform: [
              { translateX: zA.interpolate({ inputRange: [0, 1], outputRange: [r.x + r.w / 2 - (full.x + full.w / 2), 0] }) },
              { translateY: zA.interpolate({ inputRange: [0, 1], outputRange: [r.y + r.h / 2 - (full.y + full.h / 2), 0] }) },
              { scaleX: sx },
              { scaleY: sy },
            ],
          }}>
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: full.w, height: full.h, transform: [{ translateY: Animated.multiply(Animated.add(k, -1), full.h / 2) }, { scaleY: k }] }}>
          {zoom.shot ? (
            <Image source={{ uri: zoom.shot }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} resizeMode="cover" />
          ) : (
            (() => {
              const zt = b.tabs.find((t) => t.id === zoom.id);
              const u = zt?.url ?? '';
              return (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1c1c1e' }}>
                  <View style={[st.fav, { backgroundColor: tile(u) }]}><Text style={{ fontSize: 24 }}>{((zt?.title || hostOf(u) || '?').trim()[0] ?? '?').toUpperCase()}</Text></View>
                </View>
              );
            })()
          )}
          {/* 4.4.2: nút X của thẻ hiện ngay trong lúc thẻ thu về lưới (như Safari), không đợi hoạt cảnh xong mới thấy. */}
          <Animated.View style={[st.cardX, { opacity: zA.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }) }]}><Ico d={I.stop} size={11} color="#fff" /></Animated.View>
          </Animated.View>
        </Animated.View>
        );
      })()}
      {panel === 'bookq' && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 45 }]}>
          <Rise fill>
            <Press label="Đóng menu" onPress={() => setPanel('')} style={StyleSheet.absoluteFill}><View /></Press>
            <Glass r={16} style={{ position: 'absolute', right: 70, bottom: BOT + FULL + 6, width: 250 }}>
              <Press label={marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'} onPress={() => (mark(), setPanel(''))} style={ps.mline}>
                <Text style={{ flex: 1, fontSize: 17, marginLeft: 16 }}>{marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'}</Text>
                <View style={{ marginRight: 16 }}><SIco d={SAF.book} /></View>
              </Press>
              <Press label="Mở lịch sử" onPress={() => setPanel('hist')} style={[ps.mline, ps.msep]}>
                <Text style={{ flex: 1, fontSize: 17, marginLeft: 16 }}>Dấu trang và lịch sử</Text>
                <View style={{ marginRight: 16 }}><Ico d={I.clock} size={22} color={BLUE} /></View>
              </Press>
            </Glass>
          </Rise>
        </View>
      )}
      {/* 4.4.3: Lịch sử/Dấu trang và Cài đặt trình duyệt dùng tấm kéo lên gốc của iOS (nảy, kéo xuống để đóng như Safari). */}
      {/* 4.12.4 anh (video Safari): Lịch sử là tấm nửa màn, trang vẫn thấy ở trên; kéo đầu tấm xuống để đóng. */}
      {panel === 'hist' && (
        <History
          top={Math.round(winH * 0.47)}
          tabCount={b.tabs.filter((t) => !t.priv && !t.hold).length}
          onCloseAll={() => {
            // 4.12.8 anh: "bấm xoá hết lịch sử thì bị kẹt ở đây": bảng Lịch sử gọi hàm này thay cho hàm đóng bảng, nên bảng
            // (đã trượt khỏi màn) vẫn nằm đè lên màn tab "0 tab", chạm gì cũng không ăn. Giờ đóng bảng luôn, và như Safari:
            // đóng hết tab thường thì mở một tab trống (trang Mục ưa thích), không để lại màn tab trống trơn.
            const keep = bstate().tabs.filter((t) => t.priv);
            setShots({});
            setB({ tabs: [...keep, { id: Date.now(), url: 'about:blank', title: '' }], cur: keep.length });
            setPrivView(false);
            setPanel('');
            setGrid(false);
          }}
          bottom={insets.bottom}
          close={() => setPanel('')}
          open={(url) => {
            setPanel('');
            setGrid(false);
            go(url);
          }}
        />
      )}
      <NativeSheet open={panel === 'set'} close={() => setPanel('')}>
        <Settings top={6} bottom={insets.bottom} close={() => setPanel('')} clearData={clearData} onDownloads={() => setPanel('dl')} />
      </NativeSheet>
      {favMenu !== null && (() => {
        const f = favs.find((x) => x.url === favMenu);
        if (!f) return null;
        const close = () => setFavMenu(null);
        const row = (label: string, run: () => void, red?: boolean, sep = true) => (
          <Press key={label} label={label} onPress={() => (close(), run())} style={[ps.mline, sep && ps.msep]}>
            <Text style={{ flex: 1, fontSize: 17, marginLeft: 16, color: red ? '#ff453a' : '#fff' }}>{label}</Text>
          </Press>
        );
        return (
          <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
            <Rise fill>
              <Press label="Đóng menu" onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]}><View /></Press>
              <View style={{ position: 'absolute', left: 24, right: 24, top: '22%', alignItems: 'center', gap: 12 }}>
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <View style={[st.fav, { width: 76, height: 76, borderRadius: 18, backgroundColor: tile(f.url) }]}><Text style={{ fontSize: 30 }}>{(f.title.trim()[0] ?? '?').toUpperCase()}</Text></View>
                  <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '600' }}>{f.title}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, color: GREY }}>{hostOf(f.url)}</Text>
                </View>
                <Glass r={16} style={{ width: 270 }}>
                  {row('Sửa tên và địa chỉ', () => setFavEdit({ url: f.url, name: f.title, to: f.url }), false, false)}
                  {row('Mở trong tab mới', () => newTab(f.url, false))}
                  {row('Mở trong tab riêng tư', () => newTab(f.url, true))}
                  {row('Sao chép liên kết', () => void Clipboard.setStringAsync(f.url))}
                  {favs[0]?.url !== f.url && row('Đưa lên đầu', () => setFavs([f, ...favs.filter((x) => x.url !== f.url)]))}
                  {row('Xóa khỏi Mục ưa thích', () => favDel(f.url), true)}
                </Glass>
              </View>
            </Rise>
          </View>
        );
      })()}
      {favEdit && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
          <Rise fill>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
            <View style={{ position: 'absolute', left: 28, right: 28, top: '20%', padding: 16, gap: 10, borderRadius: 18, backgroundColor: '#1c1c1e', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' }}>
              <Text style={{ fontSize: 17, fontWeight: '600', textAlign: 'center' }}>Sửa Mục ưa thích</Text>
              <TextInput value={favEdit.name} onChangeText={(name) => setFavEdit({ ...favEdit, name })} placeholder="Tên" placeholderTextColor={GREY} maxFontSizeMultiplier={1} style={st.favIn} autoFocus selectTextOnFocus />
              <TextInput value={favEdit.to} onChangeText={(to) => setFavEdit({ ...favEdit, to })} placeholder="Địa chỉ" placeholderTextColor={GREY} maxFontSizeMultiplier={1} style={st.favIn} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <Press label="Hủy sửa" onPress={() => (Keyboard.dismiss(), setFavEdit(null))} style={[st.favBtn, { backgroundColor: 'rgba(255,255,255,0.12)' }]}><Text style={{ fontSize: 16 }}>Hủy</Text></Press>
                <Press
                  label="Lưu"
                  onPress={() => {
                    const url = toUrl(favEdit.to.trim() || favEdit.url);
                    const title = favEdit.name.trim() || hostOf(url);
                    setFavs(favs.map((x) => (x.url === favEdit.url ? { url, title } : x)).filter((x, i, a) => a.findIndex((y) => y.url === x.url) === i));
                    Keyboard.dismiss();
                    setFavEdit(null);
                  }}
                  style={[st.favBtn, { backgroundColor: BLUE }]}>
                  <Text style={{ fontSize: 16, fontWeight: '600' }}>Lưu</Text>
                </Press>
              </View>
            </View>
          </Rise>
        </View>
      )}
      {/* 4.1: về Tivi: vuốt từ mép trái rồi GIỮ 1 giây (vòng tròn đầy thì thả tay). Thả sớm: còn trang thì lùi trang như Safari.
          4.4: dùng được MỌI LÚC: nằm trên cùng (trên đa nhiệm, Lịch sử, menu aA, Cài đặt), cả khi đang gõ địa chỉ, trang đang tải
          hay bộ chặn chưa sẵn sàng. Lùi trang chỉ khi đang xem trang, không có bảng nào mở. */}
      <EdgeHold
        z={60}
        top={insets.top}
        bottom={insets.bottom + 120}
        icon={<TvIco />}
        // 4.4: vuốt nhanh từ mép trái (thả trước 1 giây) = lùi một lớp như iOS: đóng ô sửa/menu Mục ưa thích, đóng Cài đặt,
        // Lịch sử, menu aA…, thôi gõ địa chỉ; không có lớp nào thì lùi trang. Giữ đủ 1 giây vẫn là về Tivi.
        canBack={!!favEdit || favMenu !== null || !!panel || edit !== null || (nav.back && ready && !grid)}
        onPageBack={() => {
          if (favEdit) return void (Keyboard.dismiss(), setFavEdit(null));
          if (favMenu !== null) return void setFavMenu(null);
          if (panel) return void setPanel('');
          if (edit !== null) return void (Keyboard.dismiss(), setEdit(null));
          web()?.goBack();
        }}
        onDone={() => {
          Keyboard.dismiss();
          back.current();
        }}
      />
    </View>
  );
}

// 4.4: một ô Mục ưa thích: chạm để mở, giữ lâu để hiện menu (rung nhẹ). Xóa thì ô thu nhỏ bằng lò xo.
function FavTile({ f, go, gone, first, onPick }: { f: { url: string; title: string }; go: (u: string) => void; gone: boolean; first: boolean; onPick: (url: string, id: string) => void }) {
  const sc = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (gone) spring(sc, 0, { cfg: SNAPPY, away: true }).start();
  }, [gone]);
  return (
    <Animated.View style={{ width: '25%', opacity: sc, transform: [{ scale: sc }] }}>
      <NMenu
        title={hostOf(f.url)}
        onPick={(id) => onPick(f.url, id)}
        items={[
          { id: 'edit', title: 'Sửa tên và địa chỉ', image: 'pencil' },
          { id: 'tab', title: 'Mở trong tab mới', image: 'plus.square.on.square' },
          { id: 'priv', title: 'Mở trong tab riêng tư', image: 'hand.raised' },
          { id: 'copy', title: 'Sao chép liên kết', image: 'doc.on.doc' },
          ...(first ? [] : [{ id: 'top', title: 'Đưa lên đầu', image: 'arrow.up.to.line' }]),
          { id: 'del', title: 'Xóa khỏi Mục ưa thích', image: 'trash', red: true },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={f.title}
          onPress={() => (tap(), go(f.url))}
          style={({ pressed }) => [{ alignItems: 'center', gap: 6, paddingVertical: 10 }, pressed && { opacity: 0.65, transform: [{ scale: 0.94 }] }]}>
          <View style={[st.fav, { backgroundColor: tile(f.url) }]}><Text style={{ fontSize: 22 }}>{(f.title.trim()[0] ?? '?').toUpperCase()}</Text></View>
          <Text numberOfLines={1} style={{ fontSize: 12, color: '#d8dade', maxWidth: 76 }}>{f.title}</Text>
        </Pressable>
      </NMenu>
    </Animated.View>
  );
}

// 4.0: thẻ tab kiểu Safari: ảnh chụp nội dung trang, nút X ở góc, tên trang + biểu tượng bên dưới;
// vuốt ngang để đóng, chạm để mở (thẻ phóng lên rồi vào trang).
// 4.5: thẻ chỉ vẽ lại khi chính nó đổi (tab, ảnh, đang chọn, đang phóng), không vẽ lại cả lưới khi một thẻ đổi;
// hàm mở/đóng/ref nhận id và cố định nên không phá memo.
const TabCard = memo(function TabCard({ t, w, h, cur, shot, onOpen, onClose, hidden, onRef, onMenu, enter = -1, ar = 2 }: { ar?: number; enter?: number; t: Tab; w: number; h: number; cur: boolean; shot?: string; onOpen: (id: number) => void; onClose: (id: number) => void; hidden?: boolean; onRef: (id: number, r: unknown) => void; onMenu: (id: number, act: string) => void }) {
  const open = () => onOpen(t.id);
  const close = () => onClose(t.id);
  const cardRef = useCallback((r: unknown) => onRef(t.id, r), [t.id]);
  const x = useRef(new Animated.Value(0)).current;
  const sc = useRef(new Animated.Value(1)).current;
  // 4.11: mở màn tab thì các thẻ khác hiện dần + nở nhẹ, thẻ gần thẻ đang xem hiện trước (như Safari).
  const ent = useRef(new Animated.Value(enter >= 0 ? 0 : 1)).current;
  useEffect(() => {
    if (enter >= 0) Animated.spring(ent, { toValue: 1, delay: enter, useNativeDriver: true, stiffness: 260, damping: 26, mass: 1 }).start();
  }, []);
  const fns = useRef({ open, close });
  fns.current = { open, close };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_e, g) => x.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > 90 || Math.abs(g.vx) > 0.8) {
          spring(x, g.dx > 0 ? 520 : -520, { velocity: g.vx, cfg: SNAPPY, away: true }).start(() => fns.current.close());
        } else spring(x, 0, { velocity: g.vx, cfg: SNAPPY }).start();
      },
      onPanResponderTerminate: () => spring(x, 0, { cfg: SNAPPY }).start(),
    }),
  ).current;
  const host = hostOf(t.url);
  const name = t.title || host || 'Tab mới';
  const deep = useGlass();
  const go = () => {
    tap();
    fns.current.open();
  };
  return (
    <Animated.View {...pan.panHandlers} style={{ width: w, opacity: Animated.multiply(x.interpolate({ inputRange: [-300, 0, 300], outputRange: [0.2, 1, 0.2] }), ent), transform: [{ translateX: x }, { scale: Animated.multiply(sc, ent.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] })) }] }}>
      {/* Ảnh thẻ + bo góc + viền được giữ thành một ảnh (rasterize) để cuộn lưới, kéo đóng thẻ mượt. */}
      <View ref={cardRef} collapsable={false} shouldRasterizeIOS={!hidden} style={{ opacity: hidden ? 0 : 1 }}>
      {/* 4.4.4: giữ thẻ: menu gốc iPhone (thẻ nổi lên, rung): Sao chép liên kết, Chia sẻ, Đóng các tab khác, Đóng tab. */}
      <NMenu
        title={host || undefined}
        onPick={(a) => (a === 'close' ? fns.current.close() : onMenu(t.id, a))}
        items={[
          ...(host ? [{ id: 'copy', title: 'Sao chép liên kết', image: 'doc.on.doc' }, { id: 'share', title: 'Chia sẻ', image: 'square.and.arrow.up' }] : []),
          { id: 'others', title: 'Đóng các tab khác', image: 'xmark.square' },
          { id: 'close', title: 'Đóng tab', image: 'xmark', red: true },
        ]}>
      {/* 4.11: chạm thẻ: thẻ lún xuống bằng lò xo ngay khi chạm (không mờ đi), thả ra thì nở lại, như Safari. */}
      <Pressable accessibilityRole="button" accessibilityLabel={`Mở tab ${name}`} onPressIn={() => spring(sc, 0.94, { cfg: SNAPPY }).start()} onPressOut={() => spring(sc, 1, { cfg: SNAPPY }).start()} onPress={go} style={[st.card, { height: h }, deep && { borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.72)' }]}>
        {/* 4.12.7 anh: "bấm tag vẫn bị dựt hình trong khung, đóng băng tag đang xem đúng": ảnh thẻ trước đây lấy phần giữa trang
            (cover), còn thẻ bay lúc mở lại bám mép trên, nên vừa chạm là hình trong khung nhảy. Giờ thẻ giữ đúng ảnh trang đang xem,
            bám mép trên, cùng tỉ lệ khung trang, và viền xanh vẽ đè lên trên (không lấn vào ảnh): thẻ bay khớp từng điểm ảnh. */}
        {shot ? (
          <Image source={{ uri: shot }} style={{ position: 'absolute', left: 0, top: 0, width: w, height: w * ar }} resizeMode="cover" fadeDuration={0} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 10 }]}>
            <View style={[st.fav, { backgroundColor: tile(t.url) }]}><Text style={{ fontSize: 24 }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text></View>
            <Text style={{ color: GREY, fontSize: 13, marginTop: 8, textAlign: 'center' }} numberOfLines={2}>{host || 'Trang trống'}</Text>
          </View>
        )}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: deep ? 24 : 18, borderWidth: cur ? 3 : 1, borderColor: cur ? BLUE : 'rgba(255,255,255,0.14)' }]} />
        <Press label="Đóng tab" onPress={() => (tap(), fns.current.close())} style={st.cardX}><Ico d={I.stop} size={11} color="#fff" /></Press>
      </Pressable>
      </NMenu>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 7, paddingHorizontal: 4 }}>
        <View style={[st.favS, { backgroundColor: tile(t.url) }]}><Text style={{ fontSize: 9, fontWeight: '700' }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text></View>
        <Text style={{ fontSize: 14, flexShrink: 1 }} numberOfLines={1}>{t.priv ? 'Riêng tư · ' : ''}{name}</Text>
      </View>
    </Animated.View>
  );
});

const st = StyleSheet.create({
  pill: { position: 'absolute', alignSelf: 'center', zIndex: 15, flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: 'rgba(28,28,30,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden', zIndex: 10 },
  hair: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
  mini: { position: 'absolute', top: 0, left: 0, right: 0 },
  url: { height: 44, marginTop: 8, marginHorizontal: 12, borderRadius: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(118,118,128,0.24)', overflow: 'hidden' },
  tools: { flexDirection: 'row', height: 46, alignItems: 'center', paddingHorizontal: 6 },
  tool: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  toolIn: { alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'center' },
  h: { fontSize: 20, fontWeight: '700', marginBottom: 8, marginTop: 4 },
  fav: { width: 60, height: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  favIn: { height: 44, borderRadius: 10, paddingHorizontal: 12, fontSize: 16, color: '#fff', backgroundColor: 'rgba(255,255,255,0.1)' },
  favBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  clear: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#8e8e93', alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#1c1c1e' },
  cardX: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  segB: { height: 34, paddingHorizontal: 16, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: 'rgba(255,255,255,0.18)' },
  favS: { width: 16, height: 16, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
});
