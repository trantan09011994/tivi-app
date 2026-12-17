import { BlurView } from 'expo-blur';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Linking, ScrollView, Share, StyleSheet, Switch, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { TiviBack } from '../apps/kit';
import { Press, tap, Text } from '../ui';
import { LISTS } from './rules';
import { bstate, hasRules, loaded, refresh, setB, Tab, useB } from './store';

// Trình duyệt (3.1): WKWebView thuần như Safari (không chèn mã nào vào trang) + bộ chặn quảng cáo của chính iPhone.
// Giao diện kiểu Safari iOS: thanh địa chỉ nổi ở dưới, cuộn xuống thì thu gọn, cuộn lên hiện lại; nút lùi, tới,
// chia sẻ, dấu trang, tab; trang tab dạng lưới. Kính tối đen như chủ đề iOS 26.
const GREY = '#8a8f94';
const ACC = '#4a99ff';
// Trang của trình duyệt đánh dấu "XTNoAds" để phần iOS gắn bộ chặn (xem scripts/patch-native.js); tắt chặn thì bỏ dấu.
const MARK = 'XTNoAds';
// Ứng dụng 1.1.1.1 của Cloudflare trên App Store (cài từ App Store, không tính vào số app tự cài).
let warm = false;
const WARP = 'https://apps.apple.com/app/id1423538627';
// Hồ sơ DNS-over-HTTPS của Cloudflare (kho mở paulmillr/encrypted-dns, MIT); iPhone mở bằng Safari rồi hỏi cài.
const PROFILE = 'https://github.com/paulmillr/encrypted-dns/raw/master/profiles/';
const DNS: [string, string][] = [
  ['1.1.1.1 · nhanh, riêng tư', 'cloudflare-default-https'],
  ['1.1.1.2 · chặn thêm mã độc', 'cloudflare-malware-https'],
  ['1.1.1.3 · chặn mã độc + nội dung người lớn', 'cloudflare-family-https'],
];

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};
// Gõ địa chỉ thì mở thẳng, gõ chữ thì tìm Google.
const toUrl = (t: string) => {
  const x = t.trim();
  if (/^https?:\/\//i.test(x)) return x;
  if (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(x)) return `https://${x}`;
  return `https://www.google.com/search?q=${encodeURIComponent(x)}`;
};

const I = {
  back: 'M15 5l-7 7 7 7',
  fwd: 'M9 5l7 7-7 7',
  share: 'M12 3v12M7.5 7.5L12 3l4.5 4.5M5 11v8a2 2 0 002 2h10a2 2 0 002-2v-8',
  book: 'M5 4h10a3 3 0 013 3v13l-4-2.5L10 20l-5-3z',
  reload: 'M20 11a8 8 0 10-2.3 5.7M20 5v6h-6',
  stop: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6z',
};
const Ico = ({ d, size = 22, color = '#fff', on = true }: { d: string; size?: number; color?: string; on?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={d} stroke={on ? color : 'rgba(255,255,255,0.28)'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);
const TabsIco = () => (
  <Svg width={22} height={22} viewBox="0 0 24 24">
    <Rect x={4} y={7} width={13} height={13} rx={3} stroke="#fff" strokeWidth={2} fill="none" />
    <Path d="M8 4h9a3 3 0 013 3v9" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" />
  </Svg>
);
const Shield = ({ on }: { on: boolean }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24">
    <Path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" fill={on ? '#41d67c' : 'none'} stroke={on ? '#41d67c' : GREY} strokeWidth={2} />
  </Svg>
);

function Glass({ style, children, r = 22 }: { style?: object; children: React.ReactNode; r?: number }) {
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.72)' }]} />
      {children}
    </View>
  );
}

export function Browser({ onBack }: { onBack: () => void }) {
  const b = useB();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const web = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const [nav, setNav] = useState({ back: false, fwd: false, loading: false, pct: 0 });
  const [edit, setEdit] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const [menu, setMenu] = useState(false);
  const bar = useRef(new Animated.Value(1)).current;
  const lastY = useRef(0);
  const shown = useRef(true);
  const tab = b.tabs[b.cur] ?? b.tabs[0];

  // Lần đầu: chờ bộ chặn sẵn sàng (tối đa 8 giây) rồi mới mở trang, để trang đầu tiên cũng sạch quảng cáo.
  // Các lần sau mở ngay; danh sách cũ hơn 3 ngày thì cập nhật ngầm, tab mới sẽ dùng bản mới.
  // Lần đầu mỗi phiên còn "làm nóng": một WebView ẩn nạp bộ luật vào bộ nhớ (lần đầu iPhone biên dịch mất 1-2 giây),
  // sau đó mọi tab mở ra đã có sẵn bộ chặn ngay từ yêu cầu đầu tiên.
  const [warming, setWarming] = useState(false);
  useEffect(() => {
    let on = true;
    void loaded.then(async () => {
      const had = hasRules();
      if (bstate().block && !had) await Promise.race([refresh(), new Promise((r) => setTimeout(r, 8000))]);
      else void refresh();
      if (!on) return;
      if (!bstate().block || warm) return setReady(true);
      setWarming(true);
      setTimeout(() => on && (warm = true, setWarming(false), setReady(true)), had ? 500 : 1800);
    });
    return () => void (on = false);
  }, []);

  const show = (v: boolean) => {
    if (shown.current === v) return;
    shown.current = v;
    Animated.timing(bar, { toValue: v ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  const setTab = (p: Partial<Tab>) => setB({ tabs: bstate().tabs.map((t, i) => (i === bstate().cur ? { ...t, ...p } : t)) });
  const go = (t: string) => {
    Keyboard.dismiss();
    setEdit(null);
    setTab({ url: toUrl(t) });
  };
  const newTab = () => {
    const id = Math.max(0, ...bstate().tabs.map((t) => t.id)) + 1;
    setB({ tabs: [...bstate().tabs, { id, url: 'https://www.google.com/', title: 'Google' }], cur: bstate().tabs.length });
    setGrid(false);
  };
  const closeTab = (i: number) => {
    const tabs = bstate().tabs.filter((_, k) => k !== i);
    if (!tabs.length) tabs.push({ id: Date.now(), url: 'https://www.google.com/', title: 'Google' });
    setB({ tabs, cur: Math.max(0, Math.min(bstate().cur - (i < bstate().cur ? 1 : 0), tabs.length - 1)) });
  };
  const marked = b.marks.some((m) => m.url === tab.url);
  const mark = () => {
    tap();
    setB({ marks: marked ? b.marks.filter((m) => m.url !== tab.url) : [{ url: tab.url, title: tab.title || host(tab.url) }, ...b.marks].slice(0, 50) });
  };
  const onNav = (n: WebViewNavigation) => {
    setNav((x) => ({ ...x, back: n.canGoBack, fwd: n.canGoForward, loading: n.loading }));
    if (!n.loading && n.url && (n.url !== tab.url || n.title !== tab.title)) setTab({ url: n.url, title: n.title || host(n.url) });
  };
  const H = 50;
  const lift = bar.interpolate({ inputRange: [0, 1], outputRange: [H + 8, 0] });

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ height: insets.top, backgroundColor: '#000' }} />
      {ready && (
        <WebView
          key={`${tab.id}-${b.block ? 1 : 0}-${b.at}`}
          ref={web}
          source={{ uri: tab.url }}
          applicationNameForUserAgent={b.block ? `${MARK} Mobile/15E148 Safari/604.1` : 'Mobile/15E148 Safari/604.1'}
          style={{ flex: 1, backgroundColor: '#000' }}
          allowsBackForwardNavigationGestures
          allowsInlineMediaPlayback
          pullToRefreshEnabled
          decelerationRate="normal"
          onNavigationStateChange={onNav}
          onLoadProgress={(e) => setNav((x) => ({ ...x, pct: e.nativeEvent.progress }))}
          onScroll={(e: { nativeEvent: { contentOffset: { y: number } } }) => {
            const y = e.nativeEvent.contentOffset.y;
            const d = y - lastY.current;
            lastY.current = y;
            if (y < 30 || d < -8) show(true);
            else if (d > 8) show(false);
          }}
          contentInset={{ bottom: H + insets.bottom + 8 }}
          onOpenWindow={(e) => setTab({ url: e.nativeEvent.targetUrl })}
          onShouldStartLoadWithRequest={(r) => {
            // Liên kết ngoài web (gọi điện, App Store, app khác): để iPhone mở; còn lại ở trong trình duyệt.
            if (!/^(https?|about|blob|data):/i.test(r.url)) {
              void Linking.openURL(r.url).catch(() => {});
              return false;
            }
            return true;
          }}
        />
      )}
      {warming && <WebView source={{ html: '<html></html>' }} applicationNameForUserAgent={`${MARK} Mobile/15E148 Safari/604.1`} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />}
      {!ready && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <Shield on />
          <Text style={{ color: GREY }}>Đang chuẩn bị bộ chặn quảng cáo…</Text>
        </View>
      )}
      {nav.loading && nav.pct < 1 && <View style={{ position: 'absolute', top: insets.top, left: 0, height: 2, width: `${Math.max(6, nav.pct * 100)}%`, backgroundColor: ACC }} />}
      <View style={{ position: 'absolute', top: insets.top + 2, left: 6 }}><TiviBack onBack={onBack} /></View>

      {/* Thanh dưới kiểu Safari: ô địa chỉ nổi + hàng nút. */}
      <Animated.View style={{ position: 'absolute', left: 10, right: 10, bottom: insets.bottom + 6, transform: [{ translateY: lift }] }}>
        <Glass r={24} style={{ paddingVertical: 6, paddingHorizontal: 8, gap: 6 }}>
          {edit === null ? (
            <Press label="Sửa địa chỉ" onPress={() => setEdit(tab.url)} style={st.url}>
              <Shield on={b.block} />
              <Text style={{ fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{host(tab.url)}</Text>
              <View style={{ flex: 1 }} />
              <Press label={nav.loading ? 'Dừng tải' : 'Tải lại'} onPress={() => (nav.loading ? web.current?.stopLoading() : web.current?.reload())} style={{ padding: 4 }}>
                <Ico d={nav.loading ? I.stop : I.reload} size={17} />
              </Press>
            </Press>
          ) : (
            <View style={[st.url, { paddingRight: 4 }]}>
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
                placeholder="Tìm hoặc nhập địa chỉ web"
                placeholderTextColor={GREY}
                style={{ flex: 1, color: '#fff', fontSize: 16 }}
              />
              <Press label="Hủy" onPress={() => (Keyboard.dismiss(), setEdit(null))} style={{ paddingHorizontal: 8 }}><Text style={{ color: ACC, fontSize: 15 }}>Hủy</Text></Press>
            </View>
          )}
          <View style={st.tools}>
            <Press label="Lùi" onPress={() => web.current?.goBack()} style={st.tool}><Ico d={I.back} on={nav.back} /></Press>
            <Press label="Tới" onPress={() => web.current?.goForward()} style={st.tool}><Ico d={I.fwd} on={nav.fwd} /></Press>
            <Press label="Chia sẻ" onPress={() => void Share.share({ url: tab.url, message: tab.url }).catch(() => {})} style={st.tool}><Ico d={I.share} /></Press>
            <Press label={marked ? 'Bỏ dấu trang' : 'Thêm dấu trang'} onPress={mark} style={st.tool}><Ico d={I.book} color={marked ? ACC : '#fff'} /></Press>
            <Press label="Các tab" onPress={() => setGrid(true)} style={st.tool}><TabsIco /></Press>
          </View>
        </Glass>
      </Animated.View>

      {grid && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', paddingTop: insets.top + 8 }]}>
          <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 90, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {b.tabs.map((t, i) => (
              <Press key={t.id} label={`Mở tab ${t.title}`} onPress={() => (setB({ cur: i }), setGrid(false))} style={[st.card, { width: (width - 36) / 2 }, i === b.cur && { borderColor: ACC }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{t.title || host(t.url)}</Text>
                  <Press label="Đóng tab" onPress={() => closeTab(i)} style={{ padding: 4 }}><Ico d={I.stop} size={14} /></Press>
                </View>
                <View style={{ flex: 1, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: GREY, fontSize: 12 }} numberOfLines={2}>{host(t.url)}</Text>
                </View>
              </Press>
            ))}
            {!!b.marks.length && (
              <View style={{ width: '100%', gap: 6, marginTop: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: GREY }}>Dấu trang</Text>
                {b.marks.map((m) => (
                  <Press key={m.url} label={m.title} onPress={() => (setTab({ url: m.url }), setGrid(false))} style={st.row}>
                    <Ico d={I.book} size={16} color={ACC} />
                    <Text style={{ flex: 1 }} numberOfLines={1}>{m.title}</Text>
                    <Text style={{ color: GREY, fontSize: 12 }}>{host(m.url)}</Text>
                  </Press>
                ))}
              </View>
            )}
          </ScrollView>
          <Glass r={24} style={{ position: 'absolute', left: 10, right: 10, bottom: insets.bottom + 6, height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
            <Press label="Cài đặt trình duyệt" onPress={() => setMenu(true)} style={st.tool}>
              <Svg width={22} height={22} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={3} stroke="#fff" strokeWidth={2} fill="none" /><Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="#fff" strokeWidth={2} strokeLinecap="round" /></Svg>
            </Press>
            <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ fontWeight: '700' }}>{b.tabs.length} tab</Text></View>
            <Press label="Tab mới" onPress={newTab} style={st.tool}><Ico d={I.plus} /></Press>
            <Press label="Xong" onPress={() => setGrid(false)} style={[st.tool, { width: 58 }]}><Text style={{ color: ACC, fontWeight: '700', fontSize: 15 }}>Xong</Text></Press>
          </Glass>
        </View>
      )}

      {menu && <Menu close={() => setMenu(false)} top={insets.top} bottom={insets.bottom} />}
    </View>
  );
}

// Cài đặt của Trình duyệt: bật/tắt chặn, các danh sách, cập nhật, 1.1.1.1, nguồn và giấy phép.
function Menu({ close, top, bottom }: { close: () => void; top: number; bottom: number }) {
  const b = useB();
  const [busy, setBusy] = useState(false);
  const upd = async () => {
    setBusy(true);
    await refresh(true);
    setBusy(false);
  };
  const when = b.at ? new Date(b.at + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : 'chưa';
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', paddingTop: top }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
        <Text style={{ flex: 1, fontSize: 20, fontWeight: '800' }}>Trình duyệt</Text>
        <Press label="Xong" onPress={close} style={{ padding: 8 }}><Text style={{ color: ACC, fontWeight: '700', fontSize: 16 }}>Xong</Text></Press>
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bottom + 30, gap: 14 }}>
        <View style={st.group}>
          <View style={st.line}>
            <Shield on={b.block} />
            <Text style={{ flex: 1, fontSize: 15 }}>Chặn quảng cáo</Text>
            <Switch value={b.block} onValueChange={(v) => setB({ block: v })} />
          </View>
          <Text style={st.note}>{b.rules ? `${b.rules.toLocaleString('vi-VN')} luật · cập nhật ${when}` : 'Chưa có danh sách'}{b.err ? ` · ${b.err}` : ''}</Text>
          <Press label="Cập nhật danh sách ngay" onPress={() => void upd()} style={st.btn}><Text style={{ fontWeight: '700' }}>{busy ? 'Đang cập nhật…' : 'Cập nhật danh sách'}</Text></Press>
        </View>
        <Text style={st.h}>Danh sách chặn</Text>
        <View style={st.group}>
          {LISTS.map((l) => (
            <View key={l.id} style={st.line}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15 }}>{l.name}</Text>
                <Text style={st.note}>{l.note ?? 'Mặc định'} · {l.license}</Text>
              </View>
              <Switch value={!!b.lists[l.id]} onValueChange={(v) => setB({ lists: { ...b.lists, [l.id]: v } })} />
            </View>
          ))}
          <Text style={st.note}>Đổi danh sách xong bấm Cập nhật danh sách. Bật thêm nhiều danh sách chặn được nhiều hơn nhưng dễ làm hỏng vài trang.</Text>
        </View>
        <Text style={st.h}>DNS 1.1.1.1</Text>
        <View style={st.group}>
          <Text style={[st.note, { fontSize: 13 }]}>Trình duyệt dùng mạng của iPhone. iPhone không cho app tự đổi DNS riêng cho trang web. Muốn dùng DNS 1.1.1.1 của Cloudflare (nhanh, riêng tư) thì bật cho cả máy bằng một trong hai cách dưới; app 1.1.1.1 cài từ App Store nên không tính vào số app tự cài.</Text>
          <Press label="Mở app 1.1.1.1 trên App Store" onPress={() => void Linking.openURL(WARP).catch(() => {})} style={st.btn}><Text style={{ fontWeight: '700' }}>Cách 1: app 1.1.1.1 (App Store)</Text></Press>
          <Text style={[st.note, { fontSize: 13 }]}>Cách 2, không cần app: cài hồ sơ DNS mã hóa của Cloudflare (Cài đặt › Đã tải hồ sơ › Cài đặt). Gỡ ở Cài đặt › Cài đặt chung › VPN & Quản lý thiết bị.</Text>
          {DNS.map(([n, f]) => (
            <Press key={f} label={`Cài hồ sơ ${n}`} onPress={() => void Linking.openURL(`${PROFILE}${f}.mobileconfig`).catch(() => {})} style={st.btn}><Text style={{ fontWeight: '700' }}>{n}</Text></Press>
          ))}
        </View>
        <Text style={st.h}>Giới thiệu</Text>
        <View style={st.group}>
          <Text style={[st.note, { fontSize: 13 }]}>Chặn bằng bộ chặn nội dung có sẵn của iPhone (cùng loại Safari dùng), không chèn mã vào trang nên mượt như Safari. Chỉ áp cho Trình duyệt, không áp cho phần xem Tivi. Danh sách tải thẳng từ kho gốc, tự cập nhật 3 ngày một lần. Không lưu mật khẩu, không tự điền.</Text>
          {LISTS.map((l) => (
            <Text key={l.id} style={st.note}>{l.name} · {l.home} · {l.license}</Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  url: { height: 42, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  tools: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  tool: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  card: { height: 190, borderRadius: 16, padding: 8, gap: 6, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  group: { borderRadius: 16, padding: 12, gap: 10, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  h: { fontSize: 13, fontWeight: '700', color: GREY, marginLeft: 6 },
  note: { fontSize: 12, color: GREY, lineHeight: 17 },
  btn: { height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
});
