import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Linking, StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { Channel } from './channels';
import { type Page, retry360, type useEngine } from './engine';
import { hasRules, refresh } from './browser/store';
import { FRAME_JS, GON_360, HUSH_ALL, NOISE_JS, Picker, pickJs, Site, siteChannel, siteOf, stay } from './sites';
import { setPrefs, usePrefs } from './prefs';
import { Icon, Press, tap, Text } from './ui';
import { setCtl } from './ctl';
import { DARK_JS, doDoc, HUSH_JS, keepPos, onOpen, openInTab, PICK_JS, setTitle, YT_BASE, ytChannel, ytHtml, ytId } from './yt';
import { ua } from './ua';

const root = (u: string) => (u.split('/')[2] ?? '').split(':')[0].split('.').slice(-2).join('.');
const http = (r: { url: string }) => /^(https?:|about:)/i.test(r.url); // không cho trang tự nhảy sang app YouTube

// Tập đang xem trong khung: iPhone thu hồi trang (để app ở nền lâu) thì nạp lại đúng tập đó, không về tập đầu.
const again: Record<string, string> = {};
// 4.6.7: phim ở TV360, VieON, WeTV, TED, Vimeo: trang xem của họ, hình phóng kín khung, nút và quảng cáo giữ nguyên.
export function SiteFrame({ e, p, bind }: { e: ReturnType<typeof useEngine>; p: Page; bind: (v: WebView<object> | null) => void }) {
  const s = siteOf(p.ch.site);
  const [none, setNone] = useState(false);
  const [uri] = useState(() => again[p.ch.id] ?? p.ch.web);
  const last = useRef(uri);
  useEffect(() => void delete again[p.ch.id], []);
  return (
    <>
      <WebView
        ref={bind}
        source={{ uri }}
        applicationNameForUserAgent={ua('XTWeb')}
        injectedJavaScriptBeforeContentLoaded={FRAME_JS + (p.ch.site === 'tv360' ? GON_360 : '')} // 4.7.8: lúc hiện cả trang (chọn tập) cũng ẩn Mua gói, chuông, thanh Tải app
        onShouldStartLoadWithRequest={(r) => {
          // Bấm quảng cáo thì mở ngoài, khung phim không bị trang quảng cáo chiếm mất.
          if (!stay(r)) return false;
          if (r.isTopFrame === false || !/^https?:/i.test(r.url) || root(r.url) === root(p.ch.web)) return true;
          void Linking.openURL(r.url).catch(() => {});
          return false;
        }}
        onMessage={(m: WebViewMessageEvent) => {
          const t = m.nativeEvent.data;
          if (t.startsWith('ctl:')) return setCtl(p.key, t.slice(4));
          if (t.startsWith('ytten:')) return setTitle(p.ch.id, t.slice(6).replace(/\s*\|\s*(VieON|WeTV|TV360|TED Talk)\s*$/i, '').replace(/ on Vimeo$/, ''));
          if (t.startsWith('tai:')) return void (last.current = t.slice(4));
          if (t === 'tx:co') return setNone(false);
          if (t === 'tx:khong') return setNone(true), e.pageSays(p.key, 'cinema');
          e.pageSays(p.key, t);
        }}
        scrollEnabled={!e.cinema}
        bounces={false}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsInlineMediaPlayback
        allowsPictureInPictureMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        onError={() => e.webFailed(p.key)}
        onContentProcessDidTerminate={() => (void (again[p.ch.id] = last.current), e.webGone(p.key))}
      />
      {none && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16 }]}>
          <Text style={{ fontSize: 15, fontWeight: '700', textAlign: 'center' }}>{`Chưa phát được. Phim này cần đăng nhập, mua gói hoặc chỉ mở trong app ${s?.name ?? ''}.`}</Text>
          <Press label="Mở trong thẻ" onPress={() => openInTab(`${p.ch.site} ${last.current}`)} style={st.pill}><Text style={st.pillT}>Mở trong thẻ</Text></Press>
        </View>
      )}
    </>
  );
}

// Khung phát: trình phát nhúng chính thức, giữ nguyên nút và quảng cáo của YouTube.
export function YtFrame({ e, p, wide, tall, bind }: { e: ReturnType<typeof useEngine>; p: Page; wide: boolean; tall?: boolean; bind: (v: WebView<object> | null) => void }) {
  const id = p.ch.yt!;
  const html = useMemo(() => ytHtml(id, false, p.ch.ytList), [p.key]);
  const [err, setErr] = useState<'' | 'mang' | 'chan'>('');
  const ready = useRef(false);
  // 4.7.5: bề ngang trang theo khung: nhỏ (mặc định), ngang 852, dọc kín màn 480.
  const size = tall ? 480 : wide ? 852 : 0;
  const turnTo = (w: number) => e.js(p.key, `window.__xtWide&&__xtWide(${w})`);
  useEffect(() => {
    if (ready.current) turnTo(size);
  }, [size]);
  const says = (m: string) => {
    if (m.startsWith('ctl:')) return setCtl(p.key, m.slice(4));
    if (m.startsWith('yt:')) return setErr(''), keepPos(id, Number(m.slice(3)) || 0);
    if (m.startsWith('ytten:')) return setTitle(p.ch.id, m.slice(6));
    if (m.startsWith('yterr:')) return setErr(m === 'yterr:mang' ? 'mang' : 'chan'), e.pageSays(p.key, 'cinema');
    if (m === 'cinema') {
      ready.current = true;
      if (size) turnTo(size);
    }
    e.pageSays(p.key, m);
  };
  return (
    <>
      <WebView
        ref={bind}
        source={{ html, baseUrl: YT_BASE }}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(r) => {
          // Khung này chỉ chứa trình phát. Bấm video gợi ý trong trình phát thì phát luôn ở đây; bấm quảng cáo hay liên kết khác thì mở ngoài.
          if (r.isTopFrame === false || r.url.startsWith(YT_BASE) || r.url.startsWith('about:')) return true;
          const next = /(^|\.)(youtube\.com|youtu\.be)$/.test(r.url.split('/')[2] ?? '') ? ytId(r.url) : '';
          if (next && next !== id) void e.tune(ytChannel({ id: next, title: '' }));
          else if (next) openInTab(next);
          else if (/^https?:/i.test(r.url)) void Linking.openURL(r.url).catch(() => {});
          return false;
        }}
        onMessage={(m: WebViewMessageEvent) => says(m.nativeEvent.data)}
        scrollEnabled={false}
        bounces={false}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsInlineMediaPlayback
        allowsPictureInPictureMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        onError={() => e.webFailed(p.key)}
        onContentProcessDidTerminate={() => e.webGone(p.key)}
      />
      {!!err && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16 }]}>
          <Text style={{ fontSize: 15, fontWeight: '700', textAlign: 'center' }}>{err === 'mang' ? 'Không mở được video. Kiểm tra mạng.' : 'Video này không phát được ở khung trên'}</Text>
          {err === 'mang' ? (
            <Press label="Thử lại video" onPress={() => void e.tune(p.ch)} style={st.pill}><Text style={st.pillT}>Thử lại</Text></Press>
          ) : (
            <Press label="Mở trong thẻ YouTube" onPress={() => openInTab(id)} style={st.pill}><Text style={st.pillT}>Mở trong thẻ YouTube</Text></Press>
          )}
        </View>
      )}
    </>
  );
}

const KEY = 'yt.cung';
// Thẻ YouTube: trang m.youtube.com để tìm và chọn; bấm video thì phát ở khung trên. Dùng chung bộ lọc, cookie và đăng nhập
// với Trình duyệt (dấu XTWeb, XTNoAds, xem scripts/patch-native.js).
export const YouTubeTab = memo(function YouTubeTab({ show, bottom, dual, onPlay, onNoise, onShow, only }: { only?: string; show: boolean; bottom: number; dual: boolean; onNoise: (on: boolean) => void; onShow: () => void; onPlay: (c: Channel, both: boolean) => void }) {
  const [ever, setEver] = useState(false);
  const [back, setBack] = useState(false);
  const both = !!usePrefs().ytCung;
  const [bad, setBad] = useState(false);
  const web = useRef<WebView<object>>(null);
  // 4.6.7: trang khác (VieON, iQIYI, TED…) mở trong thẻ này; YouTube vẫn giữ nguyên bên dưới.
  const other = useRef<WebView<object>>(null);
  const [site, setSite] = useState<Site | null>(() => siteOf(only) ?? null);
  const [choose, setChoose] = useState(false);
  const [siteBack, setSiteBack] = useState(false);
  const [siteBad, setSiteBad] = useState(false);
  const [n, setN] = useState(0);
  const [at, setAt] = useState(''); // trang xem mở thẳng (phim cần đăng nhập hoặc mua gói)
  const hush = () => (web.current?.injectJavaScript(HUSH_JS), other.current?.injectJavaScript(HUSH_ALL));
  const pickSite = (s: Site | null) => {
    hush();
    onNoise(false);
    setChoose(false);
    setSiteBad(false);
    setAt('');
    if (s?.id !== site?.id) setSiteBack(false), setSite(s);
  };
  const goBack = () => (choose ? setChoose(false) : site ? (siteBack ? other.current?.goBack() : only ? undefined : pickSite(null)) : web.current?.goBack());
  const canBack = only ? siteBack : choose || !!site || back;
  // 4.7.4: "Cùng tivi" chuyển vào Cài đặt; lần đầu chép lựa chọn cũ sang.
  useEffect(() => void AsyncStorage.getItem(KEY).then((v) => { if (v === '1') setPrefs({ ytCung: true }), void AsyncStorage.removeItem(KEY); }).catch(() => {}), []);
  useEffect(() => {
    if (!show || ever) return;
    if (only) return setEver(true); // thẻ một trang không dùng bộ lọc
    // Chưa mở Trình duyệt lần nào thì tải bộ lọc trước (chờ tối đa 6 giây), có rồi thì mở ngay.
    let on = true;
    void (hasRules() ? Promise.resolve() : Promise.race([refresh().catch(() => {}), new Promise((r) => setTimeout(r, 6000))])).then(() => on && setEver(true));
    return () => void (on = false);
  }, [show, ever]);
  useEffect(() => {
    if (!show && only === 'tv360') retry360(); // có thể vừa đăng nhập TV360: kênh VTV thử lại nguồn này
    if (!show) hush(); // rời thẻ thì Shorts hay phim trong trang dừng
  }, [show]);
  useEffect(() => {
    onOpen((id) => {
      const [sid, url] = id.split(' ');
      if (url) return onShow(), setChoose(false), setSite(siteOf(sid) ?? null), setAt(url), setN((x) => x + 1);
      onShow(), setChoose(false), other.current?.injectJavaScript(HUSH_ALL), setSite(null), web.current?.injectJavaScript(`location.href='https://m.youtube.com/watch?v=${id}';true;`);
    }, only);
    return () => onOpen(null, only);
  }, []);
  useEffect(() => {
    if (!show || !canBack) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => (goBack(), true));
    return () => h.remove();
  }, [show, canBack, choose, site, siteBack]);
  return (
    // 4.7.4: bỏ hàng nút (Trang trước, YouTube ▾, Trang chủ, Cùng tivi): trang vào thẳng như VTVgo+. Lùi trang bằng
    // vuốt từ mép trái; trang khác và "Xem cùng tivi" chuyển vào Cài đặt.
    <View style={{ flex: 1, paddingTop: 6, paddingBottom: bottom }}>
      <View style={{ flex: 1 }}>
      {ever && !only && !bad && (
        <WebView
          ref={web}
          source={{ uri: 'https://m.youtube.com/' }}
          applicationNameForUserAgent="XTWeb XTNoAds Mobile/15E148 Safari/604.1"
          injectedJavaScriptBeforeContentLoaded={DARK_JS + PICK_JS}
          allowsBackForwardNavigationGestures
          onMessage={(m: WebViewMessageEvent) => {
            try {
              const v = JSON.parse(m.nativeEvent.data) as { yt?: string; doc?: boolean; title?: string; list?: string; keu?: boolean };
              if (v.keu !== undefined) onNoise(v.keu);
              if (v.yt) doDoc(v.yt, !!v.doc);
              if (v.yt) onPlay(ytChannel({ id: v.yt, title: v.list ? '' : v.title ?? '', list: v.list || undefined }), both);
            } catch {}
          }}
          onShouldStartLoadWithRequest={http}
          onNavigationStateChange={(n) => setBack(n.canGoBack)}
          onError={() => setBad(true)}
          onContentProcessDidTerminate={() => web.current?.reload()}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction
          decelerationRate="normal"
          style={{ flex: 1, backgroundColor: '#000' }}
        />
      )}
      {bad && !only && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Text style={{ fontSize: 15 }}>Không mở được YouTube. Kiểm tra mạng.</Text>
          <Press label="Thử lại" onPress={() => setBad(false)} style={st.pill}><Text style={st.pillT}>Thử lại</Text></Press>
        </View>
      )}
      {site && ever && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
          {siteBad ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <Text style={{ fontSize: 15 }}>{`Không mở được ${site.name}. Kiểm tra mạng.`}</Text>
              <Press label={`Thử lại ${site.name}`} onPress={() => setSiteBad(false)} style={st.pill}><Text style={st.pillT}>Thử lại</Text></Press>
            </View>
          ) : (
            <WebView
              key={`${site.id}-${n}`}
              ref={other}
              source={{ uri: at || site.url }}
              applicationNameForUserAgent={ua('XTWeb')}
              injectedJavaScriptBeforeContentLoaded={NOISE_JS + pickJs(site) + (site.id === 'tv360' ? GON_360 : '')}
              allowsBackForwardNavigationGestures
              injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
              onMessage={(m: WebViewMessageEvent) => {
                try {
                  const v = JSON.parse(m.nativeEvent.data) as { keu?: boolean; phim?: string; title?: string };
                  if (v.keu !== undefined) onNoise(v.keu);
                  if (v.phim) hush(), onPlay(siteChannel(site, v.phim, v.title ?? ''), both);
                } catch {}
              }}
              onShouldStartLoadWithRequest={stay}
              onNavigationStateChange={(x) => setSiteBack(x.canGoBack)}
              onError={() => setSiteBad(true)}
              onContentProcessDidTerminate={() => other.current?.reload()}
              allowsInlineMediaPlayback
              allowsFullscreenVideo
              mediaPlaybackRequiresUserAction
              decelerationRate="normal"
              style={{ flex: 1, backgroundColor: '#000' }}
            />
          )}
        </View>
      )}
      {choose && <Picker now={site?.id ?? 'yt'} bottom={0} onPick={pickSite} />}
      {site && !only && (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', gap: 8 }}>
          <Press label="Về YouTube" onPress={() => (tap(), pickSite(null))} style={[st.pill, st.float]}><Text style={st.pillT}>‹ YouTube</Text></Press>
        </View>
      )}
      </View>
    </View>
  );
});

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  sq: { width: 34, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  pillT: { fontSize: 13.5, fontWeight: '700' },
  float: { backgroundColor: 'rgba(18,19,20,0.92)', borderColor: 'rgba(255,255,255,0.18)', height: 36 },
});
