import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { Page, useEngine } from './engine';
import { hasRules, refresh } from './browser/store';
import { Icon, Press, Text } from './ui';
import { DARK_JS, keepPos, onOpen, openInTab, PICK_JS, YT_BASE, ytHtml, YtVideo } from './yt';

const http = (r: { url: string }) => /^(https?:|about:)/i.test(r.url); // không cho trang tự nhảy sang app YouTube

// Khung phát: trình phát nhúng chính thức, giữ nguyên nút và quảng cáo của YouTube.
export function YtFrame({ e, p, wide, bind }: { e: ReturnType<typeof useEngine>; p: Page; wide: boolean; bind: (v: WebView<object> | null) => void }) {
  const id = p.ch.yt!;
  const html = useMemo(() => ytHtml(id, false), [p.key]);
  const [err, setErr] = useState(false);
  const ready = useRef(false);
  const turnTo = (w: boolean) => e.js(p.key, `window.__xtWide&&__xtWide(${w})`);
  useEffect(() => {
    if (ready.current) turnTo(wide);
  }, [wide]);
  const says = (m: string) => {
    if (m.startsWith('yt:')) return setErr(false), keepPos(id, Number(m.slice(3)) || 0);
    if (m.startsWith('yterr:')) return setErr(true);
    if (m === 'cinema') {
      ready.current = true;
      if (wide) turnTo(true);
    }
    e.pageSays(p.key, m);
  };
  return (
    <>
      <WebView
        ref={bind}
        source={{ html, baseUrl: YT_BASE }}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={http}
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
      {err && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16 }]}>
          <Text style={{ fontSize: 15, fontWeight: '700', textAlign: 'center' }}>Video này không phát được ở khung trên</Text>
          <Press label="Mở trong thẻ YouTube" onPress={() => openInTab(id)} style={st.pill}><Text style={st.pillT}>Mở trong thẻ YouTube</Text></Press>
        </View>
      )}
    </>
  );
}

const KEY = 'yt.cung';
// Thẻ YouTube: trang m.youtube.com để tìm và chọn; bấm video thì phát ở khung trên. Dùng chung bộ lọc, cookie và đăng nhập
// với Trình duyệt (dấu XTWeb, XTNoAds, xem scripts/patch-native.js).
export const YouTubeTab = memo(function YouTubeTab({ show, bottom, dual, onPlay }: { show: boolean; bottom: number; dual: boolean; onPlay: (v: YtVideo, both: boolean) => void }) {
  const [ever, setEver] = useState(false);
  const [back, setBack] = useState(false);
  const [both, setBoth] = useState(false);
  const [bad, setBad] = useState(false);
  const web = useRef<WebView<object>>(null);
  useEffect(() => void AsyncStorage.getItem(KEY).then((v) => setBoth(v === '1')).catch(() => {}), []);
  useEffect(() => {
    if (!show || ever) return;
    // Chưa mở Trình duyệt lần nào thì tải bộ lọc trước (chờ tối đa 6 giây), có rồi thì mở ngay.
    let on = true;
    void (hasRules() ? Promise.resolve() : Promise.race([refresh().catch(() => {}), new Promise((r) => setTimeout(r, 6000))])).then(() => on && setEver(true));
    return () => void (on = false);
  }, [show, ever]);
  useEffect(() => {
    onOpen((id) => web.current?.injectJavaScript(`location.href='https://m.youtube.com/watch?v=${id}';true;`));
    return () => onOpen(null);
  }, []);
  useEffect(() => {
    if (!show || !back) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => (web.current?.goBack(), true));
    return () => h.remove();
  }, [show, back]);
  return (
    <View style={{ flex: 1, paddingTop: 8 }}>
      <View style={st.row}>
        <Press label="Trang trước" onPress={() => web.current?.goBack()} style={[st.sq, !back && { opacity: 0.35 }]}><Icon name="prev" size={18} /></Press>
        <Press label="Trang chủ YouTube" onPress={() => web.current?.injectJavaScript(`location.href='https://m.youtube.com/';true;`)} style={st.pill}><Text style={st.pillT}>Trang chủ</Text></Press>
        <View style={{ flex: 1 }} />
        {!dual && (
          <Press
            label={both ? 'Đang bật xem cùng tivi' : 'Đang tắt xem cùng tivi'}
            onPress={() => (setBoth(!both), void AsyncStorage.setItem(KEY, both ? '0' : '1').catch(() => {}))}
            style={[st.pill, both && { backgroundColor: 'rgba(108,196,155,0.28)', borderColor: 'rgba(108,196,155,0.7)' }]}>
            <Icon name="two" size={16} />
            <Text style={st.pillT}>Xem cùng tivi</Text>
          </Press>
        )}
      </View>
      {ever && !bad && (
        <WebView
          ref={web}
          source={{ uri: 'https://m.youtube.com/' }}
          applicationNameForUserAgent="XTWeb XTNoAds Mobile/15E148 Safari/604.1"
          injectedJavaScriptBeforeContentLoaded={DARK_JS + PICK_JS}
          onMessage={(m: WebViewMessageEvent) => {
            try {
              const v = JSON.parse(m.nativeEvent.data) as { yt?: string; title?: string };
              if (v.yt) onPlay({ id: v.yt, title: v.title ?? '' }, both);
            } catch {}
          }}
          onShouldStartLoadWithRequest={http}
          onNavigationStateChange={(n) => setBack(n.canGoBack)}
          onError={() => setBad(true)}
          onContentProcessDidTerminate={() => web.current?.reload()}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction
          contentInset={{ bottom }}
          decelerationRate="normal"
          style={{ flex: 1, backgroundColor: '#000' }}
        />
      )}
      {bad && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Text style={{ fontSize: 15 }}>Không mở được YouTube. Kiểm tra mạng.</Text>
          <Press label="Thử lại" onPress={() => setBad(false)} style={st.pill}><Text style={st.pillT}>Thử lại</Text></Press>
        </View>
      )}
    </View>
  );
});

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  sq: { width: 34, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  pillT: { fontSize: 13.5, fontWeight: '700' },
});
