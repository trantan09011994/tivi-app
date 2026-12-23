import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { Channel } from './channels';
import type { Page, useEngine } from './engine';
import { Icon, Press, Text } from './ui';
import { UA15 } from './AcctWeb';
import { setCtl } from './ctl';
import { DARK_JS, HUSH_JS, keepPos, onOpen, openInTab, PICK_JS, setTitle, YT_BASE, ytChannel, ytHtml, ytId } from './yt';

const HOME = 'https://m.youtube.com/';
// YouTube nhận ra iPhone (iOS 15) thì chỉ đưa một file 360p; nhận là Safari máy Mac thì đưa luồng nhiều mức tới 1080p.
const UA_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Safari/605.1.15';
const http = (r: { url: string }) => /^(https?:|about:)/i.test(r.url); // không cho trang tự nhảy sang app YouTube

// Khung phát: trình phát nhúng chính thức, giữ nguyên nút và quảng cáo của YouTube.
export function YtFrame({ e, p, wide, tall, bind }: { e: ReturnType<typeof useEngine>; p: Page; wide: boolean; tall?: boolean; bind: (v: WebView<object> | null) => void }) {
  const id = p.ch.yt!;
  const html = useMemo(() => ytHtml(id, false, p.ch.ytList), [p.key]);
  const [err, setErr] = useState<'' | 'mang' | 'chan'>('');
  const ready = useRef(false);
  // Bề ngang trang theo khung: nhỏ (mặc định), ngang 852, dọc 480.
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
        userAgent={UA_MAC}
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
const REST = 3 * 60e3;
// Thẻ YouTube: trang m.youtube.com để tìm và chọn; bấm video thì phát ở khung trên.
// Bản 6s (RAM 2 GB): chỉ có YouTube, không nạp bộ lọc quảng cáo; rời thẻ quá 3 phút thì đóng trang cho nhẹ máy, quay lại tự mở.
export const YouTubeTab = memo(function YouTubeTab({ show, bottom, dual, onPlay, onNoise, onShow }: { show: boolean; bottom: number; dual: boolean; onNoise: (on: boolean) => void; onShow: () => void; onPlay: (c: Channel, both: boolean) => void }) {
  const [ever, setEver] = useState(false);
  const [start, setStart] = useState(HOME);
  const [back, setBack] = useState(false);
  const [both, setBoth] = useState(false);
  const [bad, setBad] = useState(false);
  const web = useRef<WebView<object>>(null);
  const goBack = () => web.current?.goBack();
  useEffect(() => void AsyncStorage.getItem(KEY).then((v) => setBoth(v === '1')).catch(() => {}), []);
  useEffect(() => {
    if (show) return setEver(true);
    web.current?.injectJavaScript(HUSH_JS); // rời thẻ thì Shorts trong trang dừng
    const t = setTimeout(() => (setEver(false), setBack(false), setStart(HOME)), REST);
    return () => clearTimeout(t);
  }, [show]);
  useEffect(() => {
    onOpen((id) => {
      const u = `https://m.youtube.com/watch?v=${id}`;
      onShow();
      if (web.current) web.current.injectJavaScript(`location.href='${u}';true;`);
      else setStart(u);
    });
    return () => onOpen(null);
  }, []);
  return (
    <View style={{ flex: 1, paddingTop: 8, paddingBottom: bottom }}>
      <View style={st.row}>
        <Press label="Trang trước" onPress={goBack} style={[st.sq, !back && { opacity: 0.35 }]}><Icon name="prev" size={18} /></Press>
        <Press label="Trang chủ YouTube" onPress={() => web.current?.injectJavaScript(`location.href='${HOME}';true;`)} style={st.pill}><Text style={st.pillT}>Trang chủ</Text></Press>
        <View style={{ flex: 1 }} />
        {!dual && (
          <Press
            label={both ? 'Đang bật xem cùng tivi' : 'Đang tắt xem cùng tivi'}
            onPress={() => (setBoth(!both), void AsyncStorage.setItem(KEY, both ? '0' : '1').catch(() => {}))}
            style={[st.pill, both && { backgroundColor: 'rgba(108,196,155,0.28)', borderColor: 'rgba(108,196,155,0.7)' }]}>
            <Icon name="two" size={16} />
            <Text style={st.pillT}>Cùng tivi</Text>
          </Press>
        )}
      </View>
      <View style={{ flex: 1 }}>
        {ever && !bad && (
          <WebView
            ref={web}
            source={{ uri: start }}
            injectedJavaScriptBeforeContentLoaded={DARK_JS + PICK_JS}
            onMessage={(m: WebViewMessageEvent) => {
              try {
                const v = JSON.parse(m.nativeEvent.data) as { yt?: string; title?: string; list?: string; keu?: boolean };
                if (v.keu !== undefined) onNoise(v.keu);
                if (v.yt) onPlay(ytChannel({ id: v.yt, title: v.list ? '' : v.title ?? '', list: v.list || undefined }), both);
              } catch {}
            }}
            onShouldStartLoadWithRequest={http}
            onNavigationStateChange={(n) => setBack(n.canGoBack)}
            onError={() => setBad(true)}
            onContentProcessDidTerminate={() => web.current?.reload()}
            applicationNameForUserAgent={UA15}
            allowsInlineMediaPlayback
            hideKeyboardAccessoryView
            mediaPlaybackRequiresUserAction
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
    </View>
  );
});

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  sq: { width: 34, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  pillT: { fontSize: 13.5, fontWeight: '700' },
});
