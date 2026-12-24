// 4.7.6: thẻ TV360 riêng (thay cho thẻ YouTube đã bỏ trên bản 15 Pro Max).
// Trên cùng 3 mục vào thẳng: TV & Sự kiện, Phim, Thể thao (và nút tìm). Bấm phim hay kênh: phát ở khung trên,
// còn thẻ này mở trang thông tin của phim đó (tên, số tập, mô tả, diễn viên, danh sách tập, phim tương tự) với
// phần trình phát của trang ẩn đi và luôn dừng, để không phát hai lần. Bấm tập khác trong danh sách: khung trên đổi tập.
// Trang xem phim khác (VieON, WeTV…) mở từ Cài đặt cũng hiện ở thẻ này, có nút "‹ TV360" để về.
import { memo, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { Channel } from './channels';
import { retry360 } from './engine';
import { GON_360, HUSH_ALL, infoJs, NOISE_JS, pickJs, Site, siteChannel, siteOf, stay } from './sites';
import { usePrefs } from './prefs';
import { Icon, Press, tap, Text } from './ui';
import { onOpen } from './yt';
import { ua } from './ua';

const BASE = 'https://m.tv360.vn';
export const MUC = [
  // 4.7.9 anh: bỏ mục TV & Sự kiện (kênh tivi đã có ở màn ngoài)
  { k: 'phim', n: 'Phim', url: `${BASE}/movies` },
  { k: 'tt', n: 'Thể thao', url: `${BASE}/page/sport` },
] as const;
// Trang đang mở thuộc mục nào (để tô mục trên cùng).
const mucOf = (u: string) => {
  const p = (u.split(BASE)[1] ?? '').split(/[?#]/)[0];
  if (/^\/(page\/sport|sport)/.test(p)) return 'tt';
  if (/^\/(movies|movie\/)/.test(p)) return 'phim';
  if (/^\/(tv|video\/)/.test(p)) return 'tv';
  return '';
};

// Chạy trong thẻ: bấm phim/kênh thì báo app phát ở khung trên nhưng VẪN mở trang của nó (để đọc thông tin);
// trang xem thì ẩn trình phát của trang và giữ nó luôn dừng, im tiếng.
export const INFO_360 = `(function(){
  if(window.top!==window||window.__xtInfo)return;window.__xtInfo=true;
  var re=/^https:\\/\\/(m\\.)?tv360\\.vn\\/(video|movie|tv)\\//,last=location.href,told='';
  function say(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o))}
  function xem(){return re.test(location.href)&&!/^\\/tv\\/?$/.test(location.pathname)}
  // 4.7.8: thẻ chỉ để đọc thông tin, khung trên mới là nơi phát. Trình phát ẩn của trang vẫn xin link phát và báo "đang xem"
  // (get-link, csl/ping) nên TV360 tính là xem hai cửa sổ cùng lúc: báo lỗi, có lúc rớt phiên, mất gói VIP. Ở trang xem thì chặn các lệnh đó.
  var CHAN=/\\/composite\\/get-link|\\/csl\\/ping|\\/log\\/watchlog|player-kpi|player-detail|get-live-playlist|get-playlist-stream/;
  function chan(u){try{return xem()&&CHAN.test(String(u&&u.url||u))}catch(e){return false}}
  var F=window.fetch;if(F)window.fetch=function(u){if(chan(u))return new Promise(function(){});return F.apply(this,arguments)};
  var O=XMLHttpRequest.prototype.open,S=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open=function(m,u){this.__xtNo=chan(u);return O.apply(this,arguments)};
  XMLHttpRequest.prototype.send=function(){if(this.__xtNo)return;return S.apply(this,arguments)};
  function V(){return [].slice.call(document.querySelectorAll('video'))}
  function lang(){if(!xem())return;V().forEach(function(v){v.muted=true;if(!v.paused)v.pause()})}
  document.addEventListener('play',lang,true);document.addEventListener('playing',lang,true);
  function ten(a){var g=a&&a.querySelector&&a.querySelector('img[alt]');return ((a&&(a.getAttribute('title')||a.getAttribute('aria-label')))||(g&&g.alt)||(a&&a.innerText)||'').replace(/\\s+/g,' ').trim().slice(0,140)}
  function phat(u,t){if(told===u)return;told=u;say({phim:u,title:t||''})}
  document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a||!re.test(a.href)||/\\/tv\\/?(\\?|$)/.test(a.href))return;phat(a.href,ten(a))},true);
  var css=document.createElement('style');
  css.textContent='html.xti [data-xt=pl]{display:none!important}html.xti #headerGap{height:0!important}';
  setInterval(function(){
    if(!css.isConnected)(document.head||document.documentElement).appendChild(css);
    var h=location.href;if(h!==last){last=h;if(xem())phat(h,'');say({tai:h})}
    var w=document.getElementById('player-base-wrapper');
    if(xem()&&w){var top=w;while(top.parentElement&&top.parentElement.id!=='__next'&&top.parentElement.parentElement&&top.parentElement.parentElement.id!=='__next')top=top.parentElement;
      if(top.getAttribute('data-xt')!=='pl'){top.setAttribute('data-xt','pl')}document.documentElement.classList.add('xti')}
    else document.documentElement.classList.remove('xti');
    lang();
  },400);
})();true;`;
// Thẻ gọn: ẩn thanh đầu trang của TV360 (đã có 3 mục và nút tìm của app), thanh cookie và thanh "Tải app".
const GON_THE = `(function(){
  if(window.top!==window||window.__xtGon2)return;window.__xtGon2=true;
  var css=document.createElement('style');css.textContent='#headerSeparator,#headerGap{display:none!important}';
  function an(){if(!css.isConnected)(document.head||document.documentElement).appendChild(css);
    [].forEach.call(document.querySelectorAll('div,section'),function(b){var s=getComputedStyle(b);if(s.position!=='fixed')return;var t=(b.innerText||'').trim();if(/^Cookies/.test(t)&&/Đồng ý tất cả/.test(t))b.style.setProperty('display','none','important')})}
  // 4.7.7: bỏ khung quảng cáo "QC" và nút Tải xuống (anh chỉ xem, không tải).
  function qc(){[].forEach.call(document.querySelectorAll('div,span,p,button'),function(x){var t=(x.innerText||'').trim();if(x.children.length>2)return;
    if(t==='Tải xuống'){var b=x.closest('button,a,[role=button]')||x.parentElement;if(b)b.style.setProperty('display','none','important')}
    else if(t==='QC'){for(var y=x;y&&y!==document.body;y=y.parentElement){var r=y.getBoundingClientRect();if(r.width>=innerWidth*0.85&&r.height>=60){if(r.height<360)y.style.setProperty('display','none','important');break}}}})}
  // 4.7.7: mở trang tìm (kính lúp) là con trỏ vào ngay ô tìm, bàn phím hiện liền (WebView cho phép mở phím không cần chạm).
  var tim='';function moTim(){if(location.pathname!=='/search'){tim='';return}if(tim===location.href)return;var i=document.querySelector('input[type=text],input[type=search],input');if(i){tim=location.href;i.focus();try{i.click()}catch(e){}}}
  setInterval(function(){an();qc();moTim()},500);
})();true;`;

export const Tv360Tab = memo(function Tv360Tab({ show, bottom, onPlay, onNoise, onShow }: { show: boolean; bottom: number; onNoise: (on: boolean) => void; onShow: () => void; onPlay: (c: Channel, both: boolean) => void }) {
  const both = !!usePrefs().ytCung;
  const tv = siteOf('tv360')!;
  const web = useRef<WebView<object>>(null);
  const other = useRef<WebView<object>>(null);
  const [ever, setEver] = useState(false);
  const [url, setUrl] = useState<string>(MUC[0].url); // mở lần đầu ở mục Phim
  const [now, setNow] = useState<string>(MUC[0].url);
  const [back, setBack] = useState(false);
  const [bad, setBad] = useState(false);
  const [n, setN] = useState(0);
  // Trang xem phim khác mở từ Cài đặt.
  const [site, setSite] = useState<Site | null>(null);
  const [at, setAt] = useState('');
  const [siteBack, setSiteBack] = useState(false);
  // 4.7.9 anh: thẻ Phim gồm 4 trang: TV360, VieON, WeTV, Vimeo. Trang nào đã mở thì giữ sống (đổi qua lại không nạp lại).
  const [src, setSrc] = useState<string>('tv360');
  const [mo, setMo] = useState<string[]>([]);
  const [lai, setLai] = useState<Record<string, number>>({});
  const [sBack, setSBack] = useState<Record<string, boolean>>({});
  const refs = useRef<Record<string, WebView<object> | null>>({});
  const doiSrc = (id: string) => {
    tap();
    if (id === src) {
      // bấm lại trang đang mở: về trang chủ của trang đó
      if (id === 'tv360') return go(MUC[0].url);
      const s0 = siteOf(id);
      if (s0) refs.current[id]?.injectJavaScript(`location.href=${JSON.stringify(s0.url)};true;`);
      return;
    }
    hush();
    Object.values(refs.current).forEach((w) => w?.injectJavaScript(HUSH_ALL));
    setSite(null);
    setSrc(id);
    if (id !== 'tv360' && !mo.includes(id)) setMo((m) => [...m, id]);
  };
  const muc = mucOf(now);
  const hush = () => (web.current?.injectJavaScript(HUSH_ALL), other.current?.injectJavaScript(HUSH_ALL));
  const go = (u: string) => {
    tap();
    setSite(null);
    if (u === url) web.current?.injectJavaScript(`location.href=${JSON.stringify(u)};true;`);
    setUrl(u);
    setNow(u);
  };
  useEffect(() => {
    if (show) setEver(true);
    if (!show) retry360(), hush(); // có thể vừa đăng nhập TV360: kênh VTV thử lại nguồn này; rời thẻ thì trang dừng
  }, [show]);
  useEffect(() => {
    const f = (id: string) => {
      const [sid, u] = id.split(' ');
      onShow();
      if (sid === 'tv360') return setSite(null), u && (setUrl(u), setNow(u), setN((x) => x + 1));
      const s = siteOf(sid);
      if (s && u) setSite(s), setAt(u), setN((x) => x + 1);
    };
    onOpen(f, 'tv360');
    onOpen(f, ''); // trang khác (VieON, WeTV…) từ Cài đặt
    return () => (onOpen(null, 'tv360'), onOpen(null, ''));
  }, []);
  const canBack = site ? true : src !== 'tv360' ? !!sBack[src] : back;
  useEffect(() => {
    if (!show || !canBack) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => (site ? (siteBack ? other.current?.goBack() : setSite(null)) : src !== 'tv360' ? refs.current[src]?.goBack() : web.current?.goBack(), true));
    return () => h.remove();
  }, [show, canBack, site, siteBack, src]);
  const SRC = ['tv360', 'vieon', 'wetv', 'vimeo'].map((id) => siteOf(id)!).filter(Boolean);
  const cur = siteOf(src);
  const says = (s: Site, m: WebViewMessageEvent) => {
    try {
      const v = JSON.parse(m.nativeEvent.data) as { keu?: boolean; phim?: string; title?: string; tai?: string };
      if (v.keu !== undefined) onNoise(v.keu);
      if (v.tai && s.id === 'tv360') setNow(v.tai);
      if (v.phim) onPlay(siteChannel(s, v.phim, v.title ?? ''), both);
    } catch {}
  };
  return (
    <View style={{ flex: 1, paddingTop: 6, paddingBottom: bottom }}>
      {site ? (
        <View style={st.bar}>
          <Press label="Về TV360" onPress={() => (tap(), other.current?.injectJavaScript(HUSH_ALL), setSite(null))} style={st.pill}><Text style={st.pillT}>‹ TV360</Text></Press>
          <Text style={{ fontSize: 15, fontWeight: '800', flex: 1 }} numberOfLines={1}>{site.name}</Text>
        </View>
      ) : (
        <>
        <View style={[st.bar, { paddingBottom: 6 }]}>
          {SRC.map((x) => (
            <Press key={x.id} label={`Mở ${x.name}`} onPress={() => doiSrc(x.id)} style={[st.src, src === x.id && { backgroundColor: x.color, borderColor: x.color }]}>
              <Text style={[st.srcT, src === x.id && { color: '#fff' }]} numberOfLines={1}>{x.name}</Text>
            </Press>
          ))}
        </View>
        {src !== 'tv360' ? (
          <View style={st.bar}>
            <Press label={`Trang chủ ${cur?.name}`} onPress={() => (tap(), cur && refs.current[src]?.injectJavaScript(`location.href=${JSON.stringify(cur.url)};true;`))} style={st.muc}>
              <Text style={st.mucT} numberOfLines={1}>Trang chủ</Text>
            </Press>
            {sBack[src] && (
              <Press label="Lùi trang" onPress={() => (tap(), refs.current[src]?.goBack())} style={st.muc}>
                <Text style={st.mucT} numberOfLines={1}>‹ Lùi</Text>
              </Press>
            )}
            {!!cur?.tim && (
              <Press label={`Tìm trên ${cur.name}`} onPress={() => (tap(), refs.current[src]?.injectJavaScript(`location.href=${JSON.stringify(cur.tim)};true;`))} style={st.tim}><Icon name="search" size={18} /></Press>
            )}
          </View>
        ) : (
        <View style={st.bar}>
          {MUC.map((m) => (
            <Press key={m.k} label={m.n} onPress={() => go(m.url)} style={[st.muc, muc === m.k && st.on]}>
              <Text style={[st.mucT, muc === m.k && { color: '#fff' }]} numberOfLines={1}>{m.n}</Text>
            </Press>
          ))}
          <Press label="Tìm trên TV360" onPress={() => go(`${BASE}/search`)} style={[st.tim, now.startsWith(`${BASE}/search`) && st.on]}><Icon name="search" size={18} /></Press>
        </View>
        )}
        </>
      )}
      <View style={{ flex: 1 }}>
        {ever && !bad && (
          <WebView
            key={`tv360-${n}`}
            ref={web}
            source={{ uri: url }}
            applicationNameForUserAgent={ua('XTWeb')}
            injectedJavaScriptBeforeContentLoaded={NOISE_JS + GON_360 + GON_THE + INFO_360}
            injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
            allowsBackForwardNavigationGestures
            keyboardDisplayRequiresUserAction={false}
            onMessage={(m) => says(tv, m)}
            onShouldStartLoadWithRequest={stay}
            onNavigationStateChange={(x) => (setBack(x.canGoBack), setNow(x.url))}
            onError={() => setBad(true)}
            onContentProcessDidTerminate={() => web.current?.reload()}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction
            decelerationRate="normal"
            style={{ flex: 1, backgroundColor: '#000' }}
          />
        )}
        {bad && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <Text style={{ fontSize: 15 }}>Không mở được TV360. Kiểm tra mạng.</Text>
            <Press label="Thử lại" onPress={() => setBad(false)} style={st.pill}><Text style={st.pillT}>Thử lại</Text></Press>
          </View>
        )}
        {mo.map((id) => {
          const x = siteOf(id)!;
          const on = src === id && !site;
          return (
            <View key={id} pointerEvents={on ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: on ? 1 : 0 }]}>
              <WebView
                key={`${id}-${lai[id] ?? 0}`}
                ref={(r) => void (refs.current[id] = r)}
                source={{ uri: x.url }}
                applicationNameForUserAgent={ua('XTWeb')}
                injectedJavaScriptBeforeContentLoaded={NOISE_JS + infoJs(x)}
                injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
                allowsBackForwardNavigationGestures
                keyboardDisplayRequiresUserAction={false}
                onMessage={(m) => says(x, m)}
                onShouldStartLoadWithRequest={stay}
                onNavigationStateChange={(n) => setSBack((b) => (b[id] === n.canGoBack ? b : { ...b, [id]: n.canGoBack }))}
                onContentProcessDidTerminate={() => setLai((l) => ({ ...l, [id]: (l[id] ?? 0) + 1 }))}
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction
                decelerationRate="normal"
                style={{ flex: 1, backgroundColor: '#000' }}
              />
            </View>
          );
        })}
        {site && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
            <WebView
              key={`${site.id}-${n}`}
              ref={other}
              source={{ uri: at || site.url }}
              applicationNameForUserAgent={ua('XTWeb')}
              injectedJavaScriptBeforeContentLoaded={NOISE_JS + pickJs(site)}
              injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
              allowsBackForwardNavigationGestures
              onMessage={(m) => says(site, m)}
              onShouldStartLoadWithRequest={stay}
              onNavigationStateChange={(x) => setSiteBack(x.canGoBack)}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction
              decelerationRate="normal"
              style={{ flex: 1, backgroundColor: '#000' }}
            />
          </View>
        )}
      </View>
    </View>
  );
});

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingBottom: 8 },
  muc: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  mucT: { fontSize: 13.5, fontWeight: '700', color: '#9aa3b2' },
  on: { backgroundColor: '#ee0033' },
  tim: { width: 38, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  src: { flex: 1, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(255,255,255,0.05)' },
  srcT: { fontSize: 13, fontWeight: '800', color: '#c7ccd6' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  pillT: { fontSize: 13.5, fontWeight: '700' },
});
