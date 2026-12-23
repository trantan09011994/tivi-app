import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { Channel } from './channels';
import type { Page, useEngine } from './engine';
import { Icon, Press, Text } from './ui';
import { AcctSheet, UA15 } from './AcctWeb';
import { usePrefs } from './prefs';
import { setCtl } from './ctl';
import { DARK_JS, HUSH_JS, keepPos, onOpen, openInTab, PICK_JS, setTitle, SLIM_JS, suggest, YT_BASE, ytChannel, ytHtml, ytId } from './yt';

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
const OLD = 'yt.tim';
const REST = 3 * 60e3;
// Mục trên cùng: [tên, trang, cần đăng nhập]
const TOPS: [string, string, boolean][] = [
  ['Trang chủ', HOME, false],
  ['Kênh đăng ký', `${HOME}feed/subscriptions`, true],
  ['Đã xem', `${HOME}feed/history`, true],
  ['Xem sau', `${HOME}playlist?list=WL`, true],
  ['Shorts', `${HOME}shorts`, false],
];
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
  const { acctYt } = usePrefs();
  const [login, setLogin] = useState(false);
  const [at, setAt] = useState(HOME);
  const go = (u: string) => (setBad(false), web.current ? web.current.injectJavaScript(`location.href=${JSON.stringify(u)};true;`) : setStart(u));
  // Ô tìm của app: gõ là có gợi ý, chưa gõ thì hiện các lần tìm trước.
  const box = useRef<TextInput>(null);
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [olds, setOlds] = useState<string[]>([]);
  const turn = useRef(0);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => void AsyncStorage.getItem(OLD).then((v) => v && setOlds(JSON.parse(v))).catch(() => {}), []);
  const keep = (l: string[]) => (setOlds(l), void AsyncStorage.setItem(OLD, JSON.stringify(l)).catch(() => {}));
  const type = (t: string) => {
    setQ(t);
    const n = ++turn.current;
    clearTimeout(wait.current);
    if (!t.trim()) return setHints([]);
    wait.current = setTimeout(() => void suggest(t.trim()).then((l) => n === turn.current && setHints(l)), 250);
  };
  const shut = () => (setAsk(false), box.current?.blur());
  const search = (t: string) => {
    const x = t.trim();
    shut();
    if (!x) return;
    setQ(x);
    setAt('');
    keep([x, ...olds.filter((o) => o !== x)].slice(0, 12));
    go(`${HOME}results?search_query=${encodeURIComponent(x)}`);
  };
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
    <View style={{ flex: 1, paddingTop: 7, paddingBottom: ask ? 0 : bottom }}>
      <AcctSheet site={login ? 'yt' : null} close={() => (setLogin(false), web.current?.reload())} />
      <View style={st.row}>
        {(back || ask) && <Press label={ask ? 'Đóng tìm kiếm' : 'Trang trước'} onPress={ask ? shut : goBack} style={st.sq}><Icon name="prev" size={18} /></Press>}
        <View style={st.find}>
          <TextInput
            ref={box}
            accessibilityLabel="Tìm trên YouTube"
            value={q}
            onChangeText={type}
            onFocus={() => (setAsk(true), setHints([]), q && type(q))}
            onSubmitEditing={() => search(q)}
            placeholder="Tìm trên YouTube"
            placeholderTextColor="#8a8f94"
            returnKeyType="search"
            autoCorrect={false}
            maxFontSizeMultiplier={1}
            keyboardAppearance="dark"
            style={st.input}
          />
          {!!q && <Press label="Xóa chữ" onPress={() => (type(''), box.current?.focus())} style={{ paddingHorizontal: 11, height: 36, justifyContent: 'center' }}><Icon name="close" size={14} /></Press>}
        </View>
        {!dual && (
          <Press label={both ? 'Đang bật xem cùng tivi' : 'Đang tắt xem cùng tivi'} onPress={() => (setBoth(!both), void AsyncStorage.setItem(KEY, both ? '0' : '1').catch(() => {}))} style={[st.sq, both && st.on]}><Icon name="two" size={18} /></Press>
        )}
      </View>
      {!ask && (
        <View style={{ height: 38 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingHorizontal: 12 }}>
            {TOPS.filter((t) => acctYt || !t[2]).map(([t, u]) => (
              <Press key={t} label={t} onPress={() => (setAt(u), go(u))} style={[st.chip, at === u && st.on]}><Text style={st.pillT}>{t}</Text></Press>
            ))}
            {!acctYt && <Press label="Đăng nhập YouTube" onPress={() => setLogin(true)} style={st.chip}><Text style={st.pillT}>Đăng nhập</Text></Press>}
          </ScrollView>
        </View>
      )}
      {ask && (
        <ScrollView keyboardShouldPersistTaps="always" style={{ flex: 1 }}>
          {(q.trim() ? hints : olds).map((t) => (
            <View key={t} style={st.hint}>
              <Press label={`Tìm ${t}`} onPress={() => search(t)} style={{ flex: 1, height: 44, justifyContent: 'center' }}><Text style={{ fontSize: 15.5 }} numberOfLines={1}>{t}</Text></Press>
              {!q.trim() && <Press label={`Bỏ ${t}`} onPress={() => keep(olds.filter((x) => x !== t))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={13} color="#8a8f94" /></Press>}
            </View>
          ))}
        </ScrollView>
      )}
      <View style={ask ? { display: 'none' } : { flex: 1 }}>
        {ever && !bad && (
          <WebView
            ref={web}
            source={{ uri: start }}
            injectedJavaScriptBeforeContentLoaded={DARK_JS + SLIM_JS + PICK_JS}
            onMessage={(m: WebViewMessageEvent) => {
              try {
                const v = JSON.parse(m.nativeEvent.data) as { yt?: string; title?: string; list?: string; keu?: boolean };
                if (v.keu !== undefined) onNoise(v.keu);
                if (v.yt) onPlay(ytChannel({ id: v.yt, title: v.list ? '' : v.title ?? '', list: v.list || undefined }), both);
              } catch {}
            }}
            onShouldStartLoadWithRequest={http}
            onNavigationStateChange={(n) => (setBack(n.canGoBack), setAt(TOPS.find((t) => t[1] !== HOME && n.url.startsWith(t[1]))?.[1] ?? (n.url.split(/[?#]/)[0] === HOME ? HOME : '')))}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingBottom: 7 },
  find: { flex: 1, flexDirection: 'row', alignItems: 'center', height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)' },
  input: { flex: 1, height: 36, paddingHorizontal: 14, paddingVertical: 0, fontSize: 15, color: '#eceef0' },
  hint: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#26282b' },
  chip: { height: 31, paddingHorizontal: 13, borderRadius: 16, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'transparent' },
  on: { backgroundColor: 'rgba(108,196,155,0.28)', borderColor: 'rgba(108,196,155,0.7)' },
  sq: { width: 38, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  pillT: { fontSize: 13.5, fontWeight: '700' },
});
