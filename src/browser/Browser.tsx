import { memo, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Keyboard, Linking, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { TiviBack } from '../apps/kit';
import { Press, tap, Text } from '../ui';
import { ACC, Glass, GREY, History, I, Ico, PageMenu, Settings, Shield, st as ps } from './parts';
import { bstate, ENGINES, hasRules, HOME, hostOf, loaded, refresh, setB, suggest, Tab, useB, visit } from './store';

// Trình duyệt (3.2): WKWebView thuần như Safari (không chèn mã chặn nào vào trang) + bộ chặn nội dung của chính iPhone.
// Giao diện kiểu Safari iOS: thanh địa chỉ nổi ở dưới, cuộn xuống thu gọn, cuộn lên hiện lại; lùi, tới, chia sẻ, aA,
// tab; lưới tab có tab Riêng tư; Lịch sử; gợi ý khi gõ địa chỉ. Kính tối đen như chủ đề iOS 26.
// Dấu "XTWeb" (kho cookie riêng) và "XTNoAds" (gắn bộ chặn) để phần iOS nhận ra, xem scripts/patch-native.js.
const UA_TAIL = 'Mobile/15E148 Safari/604.1';
const DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15';
let warm = false;
// Số tab giữ sống cùng lúc (đổi qua lại không tải lại, giữ nguyên chỗ đang đọc và nút Lùi).
const LIVE = 3;

const toUrl = (t: string) => {
  const x = t.trim();
  if (/^https?:\/\//i.test(x)) return x;
  if (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(x)) return `https://${x}`;
  const e = ENGINES.find((g) => g[0] === bstate().engine) ?? ENGINES[0];
  return `${e[2]}${encodeURIComponent(x)}`;
};
const zoomJs = (z: number) => `try{document.documentElement.style.webkitTextSizeAdjust='${z}%'}catch(e){};true;`;

const TabsIco = () => (
  <Svg width={22} height={22} viewBox="0 0 24 24">
    <Rect x={4} y={7} width={13} height={13} rx={3} stroke="#fff" strokeWidth={2} fill="none" />
    <Path d="M8 4h9a3 3 0 013 3v9" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" />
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
  onScrollY: (dy: number, y: number) => void;
  onNewTab: (url: string) => void;
};
// Một tab: một WKWebView. Tab không xem thì ẩn nhưng vẫn sống (tối đa LIVE tab).
// Tạo lại (ở địa chỉ đang xem) chỉ khi đổi bản máy tính/di động, bật/tắt chặn, đổi trang ngoại lệ. Danh sách chặn
// cập nhật ngầm thì áp cho tab mở sau, không tải lại trang đang đọc.
const Page = memo(function Page({ tab, active, block, zoom, popups, bottomPad, set, onNav, onScrollY, onNewTab }: PageProps) {
  const lastY = useRef(0);
  const ua = `XTWeb${block ? ' XTNoAds' : ''} ${UA_TAIL}`;
  const ref = useRef<WebView<object>>(null);
  // Địa chỉ nạp chỉ lấy lúc tạo tab; sau đó trang tự đi, app chỉ đọc địa chỉ để hiện (đổi source là WebView tải lại).
  const [start] = useState(tab.url);
  useEffect(() => {
    ref.current?.injectJavaScript(zoomJs(zoom));
  }, [zoom]);
  return (
    <View style={[StyleSheet.absoluteFill, !active && { opacity: 0 }]} pointerEvents={active ? 'auto' : 'none'}>
      <WebView
        ref={(r) => {
          (ref as { current: WebView<object> | null }).current = r;
          set(tab.id, r);
        }}
        source={{ uri: start }}
        applicationNameForUserAgent={ua}
        userAgent={tab.desk ? `${DESK} ${ua}` : undefined}
        incognito={!!tab.priv}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsBackForwardNavigationGestures
        allowsInlineMediaPlayback
        allowsPictureInPictureMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction
        allowsLinkPreview
        javaScriptCanOpenWindowsAutomatically={!popups}
        pullToRefreshEnabled
        decelerationRate="normal"
        injectedJavaScript={zoom !== 100 ? zoomJs(zoom) : undefined}
        onNavigationStateChange={(n: WebViewNavigation) => onNav(tab.id, { back: n.canGoBack, fwd: n.canGoForward, loading: n.loading }, n.loading ? undefined : n.url, n.loading ? undefined : n.title)}
        onLoadProgress={(e) => onNav(tab.id, { pct: e.nativeEvent.progress })}
        onScroll={(e: { nativeEvent: { contentOffset: { y: number } } }) => {
          const y = e.nativeEvent.contentOffset.y;
          onScrollY(y - lastY.current, y);
          lastY.current = y;
        }}
        contentInset={{ bottom: bottomPad }}
        onOpenWindow={(e) => onNewTab(e.nativeEvent.targetUrl)}
        onShouldStartLoadWithRequest={(r) => {
          // Liên kết ra app khác (gọi điện, App Store, Zalo…): theo Cài đặt, hỏi trước hoặc mở luôn.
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
  const [navs, setNavs] = useState<Record<number, Nav>>({});
  const [edit, setEdit] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const [privView, setPrivView] = useState(false);
  const [panel, setPanel] = useState<'' | 'menu' | 'hist' | 'set'>('');
  const [recent, setRecent] = useState<number[]>([]);
  const bar = useRef(new Animated.Value(1)).current;
  const shown = useRef(true);
  const tab = b.tabs[b.cur] ?? b.tabs[0];
  const nav = navs[tab.id] ?? { back: false, fwd: false, loading: false, pct: 0 };
  const web = () => refs.get(tab.id) ?? null;

  // Tab giữ sống: tab đang xem + vài tab vừa xem.
  useEffect(() => setRecent((r) => [tab.id, ...r.filter((x) => x !== tab.id)].slice(0, LIVE)), [tab.id]);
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
      setWarming(true);
      setTimeout(() => on && ((warm = true), setWarming(false), setReady(true)), had ? 500 : 1800);
    });
    return () => void (on = false);
  }, []);

  const show = (v: boolean) => {
    if (shown.current === v) return;
    shown.current = v;
    Animated.timing(bar, { toValue: v ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  const setTabBy = (id: number, p: Partial<Tab>) => setB({ tabs: bstate().tabs.map((t) => (t.id === id ? { ...t, ...p } : t)) });
  const go = (t: string) => {
    Keyboard.dismiss();
    setEdit(null);
    const url = toUrl(t);
    const w = web();
    if (w) w.injectJavaScript(`location.href=${JSON.stringify(url)};true;`);
    setTabBy(tab.id, { url });
  };
  const newTab = (url = HOME, priv = privView) => {
    const id = Math.max(0, ...bstate().tabs.map((t) => t.id)) + 1;
    setB({ tabs: [...bstate().tabs, { id, url, title: hostOf(url), priv }], cur: bstate().tabs.length });
    setGrid(false);
  };
  const closeTab = (id: number) => {
    const all = bstate().tabs;
    const i = all.findIndex((t) => t.id === id);
    const tabs = all.filter((t) => t.id !== id);
    if (!tabs.length) tabs.push({ id: id + 1, url: HOME, title: 'Google' });
    setB({ tabs, cur: Math.max(0, Math.min(bstate().cur - (i < bstate().cur ? 1 : 0), tabs.length - 1)) });
  };
  const marked = b.marks.some((m) => m.url === tab.url);
  const mark = () => {
    tap();
    setB({ marks: marked ? b.marks.filter((m) => m.url !== tab.url) : [{ url: tab.url, title: tab.title || hostOf(tab.url) }, ...b.marks].slice(0, 100) });
  };
  const onNav = useRef((id: number, n: Partial<Nav>, url?: string, title?: string) => {
    setNavs((x) => ({ ...x, [id]: { ...(x[id] ?? { back: false, fwd: false, loading: false, pct: 0 }), ...n } }));
    if (!url) return;
    const t = bstate().tabs.find((x) => x.id === id);
    if (!t) return;
    if (url !== t.url || (title && title !== t.title)) setTabBy(id, { url, title: title || hostOf(url) });
    if (!t.priv) visit(url, title || '');
  }).current;
  const onScrollY = useRef((d: number, y: number) => {
    if (y < 30 || d < -8) show(true);
    else if (d > 8) show(false);
  }).current;
  const setRef = useRef((id: number, r: WebView<object> | null) => void refs.set(id, r)).current;
  const onNewTab = useRef((url: string) => newTab(url, !!bstate().tabs[bstate().cur]?.priv)).current;
  const clearData = () => refs.forEach((r) => (r as unknown as { clearCache?: (all: boolean) => void } | null)?.clearCache?.(true));

  const H = 50;
  const lift = bar.interpolate({ inputRange: [0, 1], outputRange: [H + 8, 0] });
  const sug = edit !== null ? suggest(edit) : [];
  const shownTabs = b.tabs.map((t, i) => [t, i] as const).filter(([t]) => !!t.priv === privView);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ height: insets.top, backgroundColor: tab.priv ? '#14161c' : '#000' }} />
      <View style={{ flex: 1 }}>
        {ready &&
          live.map((t) => (
            <Page key={`${t.id}-${b.block ? 1 : 0}-${t.desk ? 1 : 0}-${b.allow.join(',')}`} tab={t} active={t.id === tab.id} block={b.block} zoom={b.zoom} popups={b.popups} bottomPad={H + insets.bottom + 8} set={setRef} onNav={onNav} onScrollY={onScrollY} onNewTab={onNewTab} />
          ))}
        {warming && <WebView source={{ html: '<html></html>' }} applicationNameForUserAgent={`XTWeb XTNoAds ${UA_TAIL}`} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />}
        {!ready && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Shield on />
            <Text style={{ color: GREY }}>Đang chuẩn bị bộ chặn quảng cáo…</Text>
          </View>
        )}
      </View>
      {nav.loading && nav.pct < 1 && <View style={{ position: 'absolute', top: insets.top, left: 0, height: 2, width: `${Math.max(6, nav.pct * 100)}%`, backgroundColor: ACC }} />}
      <View style={{ position: 'absolute', top: insets.top + 2, left: 6 }}><TiviBack onBack={onBack} /></View>

      {/* Gợi ý khi gõ: dấu trang và lịch sử. */}
      {edit !== null && !!sug.length && (
        <Glass r={18} style={{ position: 'absolute', left: 10, right: 10, bottom: insets.bottom + 120, paddingVertical: 4 }}>
          {sug.map((x) => (
            <Press key={x.url} label={x.title} onPress={() => go(x.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 46 }}>
              <Ico d={x.mark ? I.book : I.clock} size={16} color={x.mark ? ACC : GREY} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 14.5 }}>{x.title}</Text>
                <Text numberOfLines={1} style={{ color: GREY, fontSize: 12 }}>{hostOf(x.url)}</Text>
              </View>
            </Press>
          ))}
        </Glass>
      )}

      {/* Thanh dưới kiểu Safari: ô địa chỉ nổi + hàng nút. */}
      <Animated.View style={{ position: 'absolute', left: 10, right: 10, bottom: insets.bottom + 6, transform: [{ translateY: lift }] }}>
        <Glass r={24} style={[{ paddingVertical: 6, paddingHorizontal: 8, gap: 6 }, tab.priv && { borderColor: 'rgba(150,160,255,0.35)' }]}>
          {edit === null ? (
            <View style={st.url}>
              <Press label="Bảng trang" onPress={() => setPanel('menu')} style={{ paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 13, fontWeight: '800' }}>
                  a<Text style={{ fontSize: 17, fontWeight: '800' }}>A</Text>
                </Text>
                <Shield on={b.block && !b.allow.includes(hostOf(tab.url))} />
              </Press>
              <Press label="Sửa địa chỉ" onPress={() => setEdit(tab.url)} style={{ flex: 1, height: 42, justifyContent: 'center' }}>
                <Text style={{ fontSize: 15, fontWeight: '600', textAlign: 'center' }} numberOfLines={1}>{tab.priv ? 'Riêng tư · ' : ''}{hostOf(tab.url) || tab.url}</Text>
              </Press>
              <Press label={nav.loading ? 'Dừng tải' : 'Tải lại'} onPress={() => (nav.loading ? web()?.stopLoading() : web()?.reload())} style={{ padding: 4 }}>
                <Ico d={nav.loading ? I.stop : I.reload} size={17} />
              </Press>
            </View>
          ) : (
            <View style={[st.url, { paddingRight: 4 }]}>
              <Ico d={I.search} size={16} color={GREY} />
              <TextInput
                autoFocus
                value={edit}
                onChangeText={setEdit}
                onSubmitEditing={() => go(edit)}
                selectTextOnFocus
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="web-search"
                returnKeyType="go"
                placeholder={`Tìm bằng ${(ENGINES.find((g) => g[0] === b.engine) ?? ENGINES[0])[1]} hoặc nhập địa chỉ`}
                placeholderTextColor={GREY}
                style={{ flex: 1, color: '#fff', fontSize: 16 }}
              />
              <Press label="Hủy" onPress={() => (Keyboard.dismiss(), setEdit(null))} style={{ paddingHorizontal: 8 }}><Text style={{ color: ACC, fontSize: 15 }}>Hủy</Text></Press>
            </View>
          )}
          <View style={st.tools}>
            <Press label="Lùi" onPress={() => web()?.goBack()} style={st.tool}><Ico d={I.back} on={nav.back} /></Press>
            <Press label="Tới" onPress={() => web()?.goForward()} style={st.tool}><Ico d={I.fwd} on={nav.fwd} /></Press>
            <Press label="Chia sẻ" onPress={() => void Share.share({ url: tab.url, message: tab.url }).catch(() => {})} style={st.tool}><Ico d={I.share} /></Press>
            <Press label="Lịch sử và dấu trang" onPress={() => setPanel('hist')} style={st.tool}><Ico d={I.book} color={marked ? ACC : '#fff'} /></Press>
            <Press label="Các tab" onPress={() => (setPrivView(!!tab.priv), setGrid(true))} style={st.tool}><TabsIco /></Press>
          </View>
        </Glass>
      </Animated.View>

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
        />
      )}

      {grid && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: privView ? '#0c0d12' : '#000', paddingTop: insets.top + 8, zIndex: 20 }]}>
          <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 90, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {!shownTabs.length && <Text style={[ps.note, { width: '100%', textAlign: 'center', marginTop: 40 }]}>{privView ? 'Tab riêng tư không ghi lịch sử, cookie mất khi đóng tab. Bấm + để mở.' : 'Chưa có tab. Bấm + để mở.'}</Text>}
            {shownTabs.map(([t, i]) => (
              <Press key={t.id} label={`Mở tab ${t.title}`} onPress={() => (setB({ cur: i }), setGrid(false))} style={[st.card, { width: (width - 36) / 2 }, i === b.cur && { borderColor: ACC }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{t.title || hostOf(t.url)}</Text>
                  <Press label="Đóng tab" onPress={() => closeTab(t.id)} style={{ padding: 4 }}><Ico d={I.stop} size={14} /></Press>
                </View>
                <View style={{ flex: 1, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center', padding: 6 }}>
                  <Text style={{ color: GREY, fontSize: 12, textAlign: 'center' }} numberOfLines={3}>{hostOf(t.url)}</Text>
                </View>
              </Press>
            ))}
          </ScrollView>
          <Glass r={24} style={{ position: 'absolute', left: 10, right: 10, bottom: insets.bottom + 6, height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 4 }}>
            <Press label="Cài đặt trình duyệt" onPress={() => setPanel('set')} style={st.tool}><Ico d={I.gear} /></Press>
            <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
              <Press label="Tab riêng tư" onPress={() => setPrivView(true)} style={[ps.chip, privView && ps.chipOn]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Riêng tư</Text></Press>
              <Press label="Tab thường" onPress={() => setPrivView(false)} style={[ps.chip, !privView && ps.chipOn]}><Text style={{ fontSize: 13, fontWeight: '700' }}>{b.tabs.filter((t) => !t.priv).length} tab</Text></Press>
            </View>
            <Press label="Tab mới" onPress={() => newTab(HOME, privView)} style={st.tool}><Ico d={I.plus} /></Press>
            <Press label="Xong" onPress={() => setGrid(false)} style={[st.tool, { width: 52 }]}><Text style={{ color: ACC, fontWeight: '700', fontSize: 15 }}>Xong</Text></Press>
          </Glass>
        </View>
      )}

      {panel === 'hist' && (
        <History
          top={insets.top}
          bottom={insets.bottom}
          close={() => setPanel('')}
          open={(url) => {
            setPanel('');
            setGrid(false);
            go(url);
          }}
        />
      )}
      {panel === 'set' && <Settings top={insets.top} bottom={insets.bottom} close={() => setPanel('')} clearData={clearData} />}
    </View>
  );
}

const st = StyleSheet.create({
  url: { height: 42, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  tools: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  tool: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  card: { height: 190, borderRadius: 16, padding: 8, gap: 6, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)' },
});
