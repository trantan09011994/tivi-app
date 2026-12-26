import { isPictureInPictureSupported, VideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, AppState, Linking, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { EdgeInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { chosen } from './api';
import { CINEMA, INLINE } from './cinema';
import { is360, isReplay } from './channels';
import { AdClock, useEngine } from './engine';
import { SiteFrame, YtFrame } from './YouTube';
import { MediaCtl } from './MediaCtl';
import { usePrefs } from './prefs';
import { G, useGlass } from './glass';
import { isVod, RecButton, RecChip } from './rec/ui';
import { Icon, Marquee, Press, tap, Text } from './ui';
import { ua } from './ua';

// Tự phóng khi phim có viền đen (xem ngang). Chỉnh số ở đây.
// Độ đậm nền đen của 4 nút trong khung và nút Nguồn (0 = trong suốt hẳn, 1 = đen đặc).
export const BTN_DARK = 0.4;
export const ZOOM = { scanMs: 1500, inMs: 10000, outMs: 5000, gapMs: 60000 };

type Props = { e: ReturnType<typeof useEngine>; wide: boolean; tall?: boolean; insets: EdgeInsets; title?: string; onStep: (d: number) => void; onSources: () => void; onFull: () => void; onRec: () => void; focus: boolean; aim?: boolean; dual: boolean; wake?: number; onExit?: () => void };

export function Player({ e, wide, tall, insets, title, onStep, onSources, onFull, onRec, focus, aim, dual, wake = 0, onExit }: Props) {
  const glass = useGlass();
  // 3.4: 4 nút trong khung và nút Nguồn cùng một kiểu: nền đen trong suốt, viền mảnh, hình trắng.
  const sq = st.sq;
  const pill = st.pill;
  const { skip, view } = usePrefs();
  const [ui, setUi] = useState(false);
  const [poke, setPoke] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;
  // Trang đài đã đầy khung thì điều khiển y như kênh thường. Chỉ lúc trang cần bấm (hỏi tuổi, chưa vào khung phát)
  // hoặc quảng cáo phải tự bấm Bỏ qua thì mới nhường chạm cho trang.
  // 4.6.6: video YouTube dùng nguyên trình phát của YouTube (nút, quảng cáo, chỉnh mức hình), app không phủ gì lên trên.
  const yt = !!e.ch.yt;
  const touch = focus && !!e.web && (!e.cinema || (e.ad && !skip));
  const views = useRef<(VideoView | null)[]>([]);
  const [canPip] = useState(() => isPictureInPictureSupported());
  // Từ ngoài quay lại app hoặc đổi kênh thì đóng cửa sổ nhỏ, hình bay về khung trong app.
  const closePip = () => views.current.forEach((v) => void v?.stopPictureInPicture().catch(() => {}));
  useEffect(() => {
    let out = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') out = true;
      if (s !== 'active' || !out) return;
      out = false;
      closePip();
    });
    return () => sub.remove();
  }, []);
  useEffect(closePip, [e.front, !!e.web, focus]);
  useEffect(() => {
    if (!focus) setUi(false);
  }, [focus]);
  const busy = e.phase === 'loading';
  const side0 = wide ? Math.max(insets.left, insets.right, 16) : 14; // 4.7.5: chừa dải vuốt mép phải (12pt), trước 10 nên nút sát mép bị dải này nuốt mất
  const low = wide ? Math.max(insets.bottom, 10) : 8;
  // Trang đài đầy khung: nút Cửa sổ nhỏ nhìn y như kênh thường (vẽ bằng app, không nhận chạm), nhưng ngay dưới nó
  // là một nút trong suốt của trang. iPhone chỉ cho video trong trang ra cửa sổ nhỏ khi chính người xem chạm vào trang,
  // nên app để trống đúng ô đó: cú chạm rơi thẳng vào nút của trang, cùng một cử chỉ.
  const hole = !!e.web && e.cinema && focus && ui && !e.ad && canPip;
  const PR = side0 + 104; // ô Cửa sổ nhỏ: cách mép phải (Toàn màn hình 42 + Loa 42 + 2 khoảng 10)
  // THVL2-5 (xem dọc): nút Toàn màn hình mở trình phát iPhone ngay trong trang. Trong trình phát đó vuốt về màn hình
  // chính thì iPhone tự đưa ra cửa sổ nhỏ như các kênh khác; xem trong khung thì iPhone bắt phải chạm nút Cửa sổ nhỏ.
  const on360 = is360(e.pages.find((x) => x.key === e.web)?.url ?? '');
  const iphone = hole && !wide && e.ch.group === 'THVL' && !on360;
  useEffect(() => {
    if (e.web) e.js(e.web, `window.__xtUi&&__xtUi(${hole},${PR},${low},${iphone ? side0 : -1})`);
  }, [hole, e.web, PR, low, iphone, side0]);
  // Trang đài chọn mức hình theo cỡ khung: dựng khung 1920x1080 thu nhỏ lại để trang lên 1080p (trừ khi chọn 720p).
  // Trang khóa bản quyền (kênh nước ngoài, phim khóa): giữ nguyên trang như màn đăng nhập VTVgo, không dựng khung lớn.
  const plain = !!e.ch.plain;
  const big = !!e.web && e.cinema && view !== 720 && !plain;
  useEffect(() => {
    if (e.web) e.js(e.web, `window.__xtBig&&__xtBig(${big})`);
  }, [big, e.web]);
  // Phim màn ảnh rộng: đài chiếu phim có dải đen trên/dưới nằm sẵn trong hình, xem ngang bị viền đen 4 phía.
  // 3.0: không còn nút. Xem ngang thì app tự đo dải đen mỗi 2,5 giây (3 lần liền giống nhau mới tin, tránh nhầm cảnh tối),
  // thấy dải đen là tự phóng cho kín khung, hết dải đen (quảng cáo, chương trình 16:9) thì tự trả về. Cầm dọc để nguyên.
  // Kéo 2 ngón ra là phóng kín, chụm 2 ngón vào là về hình gốc; đã tự chọn thì giữ tới khi đổi kênh.
  const [bars, setBars] = useState(0);
  // Mức phóng: 0 hình gốc, 1 vừa màn hình (chỉ cắt viền đen, không lẹm chữ/logo), 2 kín màn hình.
  const [user, setUser] = useState<number | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const zs = useRef(new Animated.Value(1)).current;
  const front = e.players[e.front];
  const live = wide && focus && e.phase === 'ok';
  const scan = live && !e.web;
  const scanPage = live && !!e.web && e.cinema && !plain;
  useEffect(() => {
    setBars(0);
    setUser(null);
  }, [e.ch.id, e.front]);
  // Lọc số đo, chống khung nhảy ra vào khi đang xem (số chỉnh ở ZOOM, đầu file).
  // Cùng một kênh lúc có phim viền đen, lúc chương trình 16:9 hay quảng cáo:
  // - vào phóng: dải đen 4-30% chiều cao, mép thẳng, đứng yên (lệch < 1,5%) suốt ZOOM.inMs;
  // - về gốc: hàng trên cùng có hình liên tục ZOOM.outMs (về luôn, không để cắt mất hình 16:9);
  // - sau một lần tự đổi, phải qua ZOOM.gapMs mới tự phóng lại; đổi kênh/khung thì tính lại từ đầu;
  // - cảnh tối, chuyển cảnh đen, không đọc được hình: giữ nguyên. Kéo 2 ngón chỉnh tay luôn được ưu tiên.
  const feed = useRef<(b: number) => void>(() => {});
  useEffect(() => {
    let since = 0; // lúc bắt đầu thấy viền đứng yên
    let lo = 0, hi = 0;
    let gone = 0; // lúc bắt đầu thấy hết viền
    let last = -Infinity; // lần tự đổi gần nhất
    let cur = 0;
    const set = (v: number) => {
      if (v === cur) return;
      cur = v;
      last = Date.now();
      setBars(v);
    };
    feed.current = (b: number) => {
      const now = Date.now();
      // -1: không đọc được hình, -2: cả khung tối (chuyển cảnh): giữ nguyên.
      // -3-x: dải tối cao x nhưng không có mép thẳng. Đang phóng mà x vẫn bằng viền phim là cảnh tối trong phim: giữ;
      // x khác hẳn là phim đã hết, sang chương trình 16:9 có phần trên tối (trời đêm): tính như hết viền.
      if (b <= -3 && cur && Math.abs(-3 - b - cur) > 0.012) b = 0;
      if (b < 0) return;
      if (b < 0.03) {
        since = 0;
        if (!gone) gone = now;
        if (cur && now - gone >= ZOOM.outMs) set(0);
        return;
      }
      gone = 0;
      if (b < 0.04 || b > 0.3) return void (since = 0);
      if (!since || Math.max(hi, b) - Math.min(lo, b) >= 0.015) {
        since = now;
        lo = hi = b;
        return;
      }
      lo = Math.min(lo, b);
      hi = Math.max(hi, b);
      if (now - since < ZOOM.inMs) return;
      const v = (lo + hi) / 2;
      if (cur && Math.abs(v - cur) < 0.02) return; // đang phóng đúng cỡ rồi
      if (!cur && now - last < ZOOM.gapMs) return;
      set(v);
    };
  }, [e.ch.id, e.front]);
  useEffect(() => {
    if (!scan) return;
    const tick = () => {
      try {
        feed.current((front as unknown as { xtBars?: () => number }).xtBars?.() ?? -1);
      } catch {}
    };
    tick();
    const t = setInterval(tick, ZOOM.scanMs);
    return () => clearInterval(t);
  }, [scan, front]);
  // Trang đài: trang tự đo (nếu trang cho đọc hình) rồi báo về.
  useEffect(() => {
    if (!e.web) return;
    e.pageBars.current = scanPage ? (b: number) => feed.current(b) : null;
    e.js(e.web, `window.__xtScan&&__xtScan(${scanPage})`);
  }, [scanPage, e.web]);
  const level = wide && !tall ? (user ?? (bars > 0 ? 1 : 0)) : 0;
  const zoom = level > 0;
  // Video đài là khung 16:9.
  // Mức 2 (kín): phần phim lấp đầy màn hình, cắt dải đen và chút mép (có thể lẹm logo, tên chương trình).
  // Mức 1 (vừa): phóng tới sát mép đảo động (vùng an toàn ngang); máy không có đảo động thì tới khi hết viền đen.
  // Không đo được viền (phóng tay) thì mức 1 lấy giữa gốc và kín.
  const fill = (() => {
    if (!box.w || !box.h || !level) return 1;
    const dw = Math.min(box.w, (box.h * 16) / 9);
    const dh = (dw * 9) / 16;
    const full = Math.max(box.w / dw, box.h / (dh * (1 - 2 * bars)));
    if (level >= 2) return full;
    // 3.5: mức giữa phóng tới sát mép trong của đảo động (Dynamic Island), không chừa lề an toàn thừa.
    // Khi xoay ngang, vùng an toàn bên đảo là ~59 điểm nhưng đảo chỉ chiếm tới ~49 điểm tính từ mép máy (cách mép ~11, rộng ~37):
    // lấy vùng an toàn trừ 10 là đúng mép đảo. Hai bên bằng nhau để hình nằm giữa.
    const edge = Math.max(0, Math.max(insets.left, insets.right) - 10);
    const safe = (box.w - 2 * edge) / dw;
    if (safe > 1.01) return Math.min(full, safe);
    const fit = Math.min(box.w / dw, box.h / (dh * (1 - 2 * bars)));
    return bars > 0 && fit > 1.01 ? fit : 1 + (full - 1) / 2;
  })();
  useEffect(() => {
    // 3.7: thoát toàn màn hình khi hình đang phóng (kênh có viền đen như HTV, tự phóng sau 10 giây) thì bỏ phóng ngay,
    // để chỉ còn một chuyển động là khung co về dọc; trước đây hình vừa co khung vừa thu phóng nên trông giật.
    if (!wide) return void (zs.stopAnimation(), zs.setValue(1));
    Animated.timing(zs, { toValue: zoom && !e.web ? fill : 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [zoom, !!e.web, fill, wide]);
  useEffect(() => {
    if (e.web) e.js(e.web, `window.__xtZoom&&__xtZoom(${zoom ? fill : 1})`);
  }, [zoom, fill, e.web]);
  // Hai ngón tay: kéo ra phóng kín, chụm vào về hình gốc (chỉ khi xem ngang).
  type Touches = { nativeEvent: { touches: readonly { pageX: number; pageY: number }[] } };
  const pinch = useRef(0);
  const gap = (t: readonly { pageX: number; pageY: number }[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) || 1;
  // Đang có 2 ngón trên khung thì bỏ cú chạm (không hiện/ẩn nút) cho tới khi nhấc hết tay.
  const multi = useRef(false);
  const pinchProps = {
        onTouchStart: (ev: Touches) => {
          const t = ev.nativeEvent.touches;
          if (t.length >= 2) multi.current = true;
          if (t.length === 2 && wide) pinch.current = gap(t);
        },
        onTouchMove: (ev: Touches) => {
          const t = ev.nativeEvent.touches;
          if (t.length >= 2) multi.current = true;
          if (!wide || t.length !== 2 || !pinch.current) return;
          const r = gap(t) / pinch.current;
          if (r > 1.15 || r < 0.87) {
            pinch.current = 0;
            // Kéo ra: gốc → vừa → kín. Chụm vào: lùi từng mức.
            setUser(Math.max(0, Math.min(2, level + (r > 1 ? 1 : -1))));
            tap();
          }
        },
        onTouchEnd: (ev: Touches) => {
          pinch.current = 0;
          if (!ev.nativeEvent.touches.length) setTimeout(() => (multi.current = false), 80);
        },
      };
  // Người xem không muốn dòng chữ nhắc nào về cửa sổ nhỏ (2.5): kết quả chỉ ghi lại, không hiện.
  const pipNote = '';
  // Video VTVgo+: không có nút Ghi, chỗ trống bên trái hàng nút dưới hiện tên chương trình (dài thì chạy chữ).
  const vodName = isVod(e.ch) ? <Marquee text={e.ch.name} style={{ fontSize: wide ? 16 : 14, fontWeight: '700' }} /> : null;
  const [slow, setSlow] = useState(false);
  const [say, setSay] = useState('');
  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(''), 2600);
    return () => clearTimeout(t);
  }, [say]);

  // Tự ẩn lớp điều khiển khi không chạm: xem ngang 2 giây, cầm dọc 4 giây.
  useEffect(() => {
    if (!ui) return;
    const t = setTimeout(() => setUi(false), wide ? 2000 : 4000);
    return () => clearTimeout(t);
  }, [ui, poke, wide]);
  useEffect(() => {
    Animated.timing(fade, { toValue: ui ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [ui]);
  useEffect(() => {
    Animated.timing(dim, { toValue: slow ? 0.5 : 0, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [slow]);
  // Đổi kênh nhanh thì không làm tối hình cũ, chỉ tối khi phải chờ lâu.
  useEffect(() => {
    if (!busy) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 1500);
    return () => clearTimeout(t);
  }, [busy]);

  // Video xem lại (VTVgo+, Xem lại): dừng, tua, thanh thời gian thay cho nút đổi kênh; vuốt ngang không đổi kênh.
  const replayOn = isReplay(e.ch) && !e.web;
  // 3.1: chạm hay vuốt trên khung không còn đổi kênh (đổi kênh bằng lưới kênh bên dưới); khung chỉ hiện/ẩn nút
  // và nhận 2 ngón để phóng/thu.
  const act = (f: () => void) => () => {
    setPoke((n) => n + 1);
    f();
  };
  // Xem 2 kênh (cầm dọc): chạm vào khung không làm gì, tiếng chỉ đổi bằng nút loa dưới khung.
  const still = dual && !wide;
  const side = wide ? Math.max(insets.left, insets.right, 16) : 10;
  const q0 = e.sources[e.idx] && chosen(e.sources[e.idx]).q;
  const q = e.web && e.res ? `${on360 ? 'TV360' : q0 && q0 !== 'TV360' ? q0 : 'Trang đài'} · ${e.res}p` : q0;
  const sizeBtn = iphone ? (
    // Chỉ là hình vẽ: chạm xuyên xuống nút trong suốt của trang để mở trình phát iPhone.
    <View pointerEvents="none" accessibilityLabel="Toàn màn hình" style={sq}><Icon name="full" size={20} /></View>
  ) : (
    <Press label={wide ? 'Thu nhỏ' : 'Toàn màn hình'} onPress={act(onFull)} style={sq}>
      <Icon name={wide ? 'small' : 'full'} size={20} />
    </Press>
  );

  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} onLayout={(v) => setBox({ w: v.nativeEvent.layout.width, h: v.nativeEvent.layout.height })}>
      {e.players.map((p, i) => (
        // 4.4: `wake` đổi mỗi lần từ Trình duyệt/ứng dụng về Tivi: dựng lại khung video. Khung bị che lâu đôi khi đứng hình
        // (xoay máy thì hết, vì xoay buộc dựng lại khung); giờ tự làm việc đó lúc về.
        <Animated.View key={`${i}-${wake}`} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: e.op[i], zIndex: e.front === i ? 2 : 1 }, e.front === i && { transform: [{ scale: zs }] }]}>
          <VideoView
            ref={(v) => void (views.current[i] = v)}
            player={p}
            style={StyleSheet.absoluteFill}
            nativeControls={false}
            contentFit="contain"
            allowsPictureInPicture={canPip}
            startsPictureInPictureAutomatically={canPip && focus && e.front === i && !e.web}
          />
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3, backgroundColor: '#000', opacity: dim }]} />
      {e.pages.map((p) => (
        // Trang mới nạp trong suốt ở trên cùng, có hình mới hiện dần; người xem không thấy giao diện trang.
        <Animated.View key={p.key} pointerEvents={p.key === e.web && (touch || hole || !!p.ch.yt) ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 4, backgroundColor: '#000', opacity: p.op }]}>
          {p.ch.site ? <SiteFrame e={e} p={p} bind={(v) => void (e.refs[p.key] = v)} /> : p.ch.yt ? <YtFrame e={e} p={p} wide={wide} tall={tall} bind={(v) => void (e.refs[p.key] = v)} /> : <WebView
            ref={(v: WebView<object> | null) => void (e.refs[p.key] = v)}
            injectedJavaScript={skip ? CINEMA : `window.__xtNoSkip=true;${CINEMA}`}
            injectedJavaScriptForMainFrameOnly={false}
            injectedJavaScriptBeforeContentLoaded={plain ? undefined : INLINE}
            injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
            onMessage={(m: WebViewMessageEvent) => e.pageSays(p.key, m.nativeEvent.data)}
            scrollEnabled={!e.cinema}
            bounces={false}
            // TV360 dùng chung đăng nhập với thẻ TV360 (kho cookie XTWeb).
            sharedCookiesEnabled={!is360(p.url)}
            applicationNameForUserAgent={is360(p.url) ? ua('XTWeb') : undefined}
            source={{ uri: p.url }}
            style={{ flex: 1, backgroundColor: '#000' }}
            allowsInlineMediaPlayback
            allowsPictureInPictureMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            onError={() => e.webFailed(p.key)}
            onContentProcessDidTerminate={() => e.webGone(p.key)}
          />}
        </Animated.View>
      ))}

      {yt ? (
        // 4.7.4: YouTube và trang phim dùng lớp nút riêng của app, cùng kiểu kênh tivi (MediaCtl.tsx).
        <MediaCtl e={e} wide={wide} tall={!!tall} insets={insets} onFull={onFull} focus={focus} still={still} onExit={onExit} />
      ) : touch ? (
        // Trang đài đang cần chạm trực tiếp (hỏi tuổi, chưa vào khung phát, quảng cáo phải tự bấm Bỏ qua):
        // vẫn đúng các nút như kênh thường, cùng chỗ cùng kiểu, chỉ bỏ lớp tối và hai mũi tên giữa để không che nút của trang.
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 6 }]}>
          <View pointerEvents="box-none" style={[st.top, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
            <View style={{ flex: 1 }} pointerEvents="none">
              <Text style={{ fontSize: wide ? 20 : 16, fontWeight: '800' }} numberOfLines={1}>{e.ch.name}</Text>
            </View>
            <Press label="Chọn nguồn" onPress={onSources} style={pill}>
              <Icon name="source" size={16} />
              <Text style={st.pillT}>{q ? `Nguồn · ${q}` : 'Nguồn'}</Text>
            </Press>
          </View>
          <View pointerEvents="box-none" style={{ flex: 1 }} />
          <View pointerEvents="box-none" style={[st.bottom, { paddingHorizontal: side, paddingBottom: wide ? Math.max(insets.bottom, 10) : 8 }]}>
            <View style={{ flex: 1, justifyContent: 'center' }} pointerEvents="none">{vodName}</View>
            <RecButton ch={e.ch} ask={onRec} box={sq} onNo={() => setSay('Kênh trang đài không ghi được')} />
            <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={e.toggleMute} style={sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
            {sizeBtn}
          </View>
        </View>
      ) : (
        <View pointerEvents={hole ? 'box-none' : 'auto'} style={[StyleSheet.absoluteFill, { zIndex: 5 }]} {...pinchProps}>
          {(hole
            ? [
                { left: 0, top: 0, bottom: 0, right: PR + 42 },
                ...(iphone
                  ? // Hai ô trống: Cửa sổ nhỏ và Toàn màn hình (trình phát iPhone), cú chạm rơi thẳng vào nút của trang.
                    [{ right: side0 + 42, top: 0, bottom: 0, width: PR - side0 - 42 }, { right: 0, top: 0, bottom: 0, width: side0 }, { right: side0, width: 42, top: 0, bottom: low + 42 }, { right: side0, width: 42, bottom: 0, height: low }]
                  : [{ right: 0, top: 0, bottom: 0, width: PR }]),
                { right: PR, width: 42, top: 0, bottom: low + 42 },
                { right: PR, width: 42, bottom: 0, height: low },
              ]
            : [{ left: 0, top: 0, right: 0, bottom: 0 }]
          ).map((box, k) => (
            <Pressable key={k} accessible={!k && !still} accessibilityLabel={k ? undefined : 'Hiện hoặc ẩn điều khiển'} style={[{ position: 'absolute' }, box]} onPress={() => !multi.current && !still && focus && setUi(!ui)} />
          ))}
          <Animated.View pointerEvents={ui ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)' }]} />
            <View pointerEvents="box-none" style={[st.top, { paddingHorizontal: side, paddingTop: wide ? Math.max(insets.top, 12) : 8 }]}>
              <View style={{ flex: 1 }} pointerEvents="none">
                <Text style={{ fontSize: wide ? 20 : 16, fontWeight: '800' }} numberOfLines={1}>{e.ch.name}</Text>
                {!!title && wide && <Text style={{ fontSize: 14, color: '#c8ccd0' }} numberOfLines={1}>{title}</Text>}
                {wide && <View style={{ marginTop: 6 }}><RecChip /></View>}
              </View>
              <Press label="Chọn nguồn" onPress={act(onSources)} style={pill}>
                <Icon name="source" size={16} />
                <Text style={st.pillT}>{q ? `Nguồn · ${q}` : 'Nguồn'}</Text>
              </Press>
            </View>
            {/* 2.8: giữa khung để trống (đổi kênh vẫn vuốt ngang được). 4.0: video VTVgo+/xem lại cũng vậy, bỏ 2 nút lùi/tới 10 giây;
                tua bằng thanh có chấm tròn kéo được ngay trên hàng nút. */}
            <View pointerEvents="none" style={st.mid} />
            {replayOn && <Seek p={e.players[e.front]} act={act} on={ui} side={side} bottom={(wide ? Math.max(insets.bottom, 10) : 8) + 44} />}
            <View pointerEvents="box-none" style={[st.bottom, { paddingHorizontal: side, paddingBottom: wide ? Math.max(insets.bottom, 10) : 8 }]}>
              <View style={{ flex: 1, justifyContent: 'center' }} pointerEvents="none">{vodName}</View>
              <RecButton ch={e.ch} ask={act(onRec)} box={sq} onNo={act(() => setSay('Kênh trang đài không ghi được'))} />
              {canPip && !e.web && (
                <Press label="Cửa sổ nhỏ" onPress={act(() => void views.current[e.front]?.startPictureInPicture().catch(() => {}))} style={sq}><Icon name="pip" size={20} /></Press>
              )}
              {/* Kênh trang đài: chỉ là hình vẽ, chạm xuyên qua xuống nút trong suốt của trang nằm ngay dưới. */}
              {canPip && !!e.web && (
                <View pointerEvents="none" accessibilityLabel="Cửa sổ nhỏ" style={sq}><Icon name="pip" size={20} /></View>
              )}
              <Press label={e.muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={act(e.toggleMute)} style={sq}><Icon name={e.muted ? 'mute' : 'sound'} size={20} /></Press>
              {sizeBtn}
            </View>
          </Animated.View>
        </View>
      )}

      {e.ad && !busy && <AdChip clock={e.adClock} auto={skip} style={{ left: side, bottom: wide ? Math.max(insets.bottom, 14) : 8 }} />}
      {busy && (
        <View pointerEvents="none" style={[st.chipBox, { bottom: wide ? Math.max(insets.bottom, 14) : 10 }]}>
          <View style={st.chip}>
            <Text style={{ fontSize: 13, fontWeight: '600' }}>{e.trying > 0 ? `Đang chuyển nguồn ${e.trying + 1}` : `Đang mở ${e.ch.name}`}</Text>
          </View>
        </View>
      )}
      {!!(pipNote || say) && (
        // Nằm dưới hàng nút trên cùng (tên kênh, Nguồn) để không che.
        <View pointerEvents="none" style={[st.chipBox, { top: wide ? Math.max(insets.top, 12) + 50 : 54, bottom: undefined }]}>
          <View style={st.chip}><Text style={{ fontSize: 13, fontWeight: '600' }}>{say || pipNote}</Text></View>
        </View>
      )}
      {/* Video trong trang đài đang đứng: nút phát của app (nút của trang đã ẩn). App cũng tự phát lại. */}
      {!!e.web && e.halt && !e.ad && !busy && e.phase === 'ok' && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 8, alignItems: 'center', justifyContent: 'center' }]}>
          <Press label="Phát tiếp" onPress={e.resume} style={st.round}><Icon name="play" /></Press>
        </View>
      )}
      {/* Viền mảnh cho biết khung nào sẽ đổi khi chọn kênh trong danh sách. */}
      {dual && !wide && aim && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 9, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' }]} />}
      {e.phase === 'dead' && (
        <View style={st.dead}>
          <Text style={{ fontSize: 17, fontWeight: '800' }}>{e.ch.name} đang không xem được</Text>
          <Text style={{ fontSize: 14, color: '#c3cad6', textAlign: 'center' }}>Kiểm tra mạng. Tự thử lại sau {e.retryIn} giây.</Text>
          <Press onPress={() => e.tune(e.ch, { fresh: true, pick: 0 })} style={[st.pill, { marginTop: 8 }]}><Text style={st.pillT}>Thử lại ngay</Text></Press>
          {/* Trang khóa bản quyền không phát được trong khung: mở đúng kênh/phim đó trong app VTVgo (2.7). */}
          {plain && <Press onPress={() => void Linking.openURL(e.ch.web).catch(() => {})} style={pill}><Text style={st.pillT}>Mở trong app VTVgo</Text></Press>}
        </View>
      )}
    </View>
  );
}

const mmss = (t: number) => {
  t = Math.max(0, Math.floor(t));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
// 4.0: thanh tua kiểu app xem phim: vạch mảnh, chấm tròn kéo được (to ra khi đang kéo), vùng chạm cao 44 điểm.
// Kéo thì hiện giờ đích ngay trên chấm; thả tay mới tua (một lần, nhanh). Chạm một chỗ trên vạch cũng tua tới đó.
function Seek({ p, act, on, side, bottom }: { p: VideoPlayer; act: (f: () => void) => () => void; on: boolean; side: number; bottom: number }) {
  const [, setT] = useState(0);
  const [w, setW] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const live = useRef({ w: 1, dur: 0, x0: 0, f0: 0, f: 0 });
  useEffect(() => {
    if (!on || drag !== null) return;
    const t = setInterval(() => setT((x) => x + 1), 250);
    return () => clearInterval(t);
  }, [on, drag !== null]);
  const dur = p.duration > 0 ? p.duration : 0;
  const now = p.currentTime;
  live.current.w = w;
  live.current.dur = dur;
  const keep = useRef(act(() => undefined)).current;
  const clamp = (f: number) => Math.max(0, Math.min(1, f));
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (ev) => {
        tap();
        keep();
        const f = clamp(ev.nativeEvent.locationX / live.current.w);
        live.current.x0 = ev.nativeEvent.locationX;
        live.current.f0 = f;
        live.current.f = f;
        setDrag(f);
      },
      onPanResponderMove: (_, g) => {
        keep();
        live.current.f = clamp((live.current.x0 + g.dx) / live.current.w);
        setDrag(live.current.f);
      },
      onPanResponderRelease: () => {
        // Tua tới đúng chỗ chấm tròn đang đứng lúc thả tay.
        const f = live.current.f;
        const d = live.current.dur;
        if (d > 0) p.currentTime = Math.min(d - 1, f * d);
        setDrag(null);
      },
      onPanResponderTerminate: () => setDrag(null),
    }),
  ).current;
  if (!dur) return null;
  const f = drag ?? clamp(now / dur);
  const r = drag !== null ? 11 : 7;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: side, right: side, bottom, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={st.tm}>{mmss(f * dur)}</Text>
      <View accessibilityLabel="Thanh tua" style={{ flex: 1, height: 44, justifyContent: 'center' }} onLayout={(ev) => setW(ev.nativeEvent.layout.width || 1)} {...pan.panHandlers}>
        <View pointerEvents="none" style={{ height: drag !== null ? 5 : 3, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' }}>
          <View style={{ width: f * w, height: '100%', borderRadius: 3, backgroundColor: '#fff' }} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: f * w - r, top: 22 - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }} />
        {drag !== null && (
          <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, Math.min(w - 64, f * w - 32)), top: -22, width: 64, alignItems: 'center' }}>
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.75)' }}><Text style={st.tm}>{mmss(f * dur)}</Text></View>
          </View>
        )}
      </View>
      <Text style={st.tm}>{mmss(dur)}</Text>
    </View>
  );
}

// Quảng cáo của đài vẫn chạy bình thường, chỉ thêm đồng hồ nhỏ: chờ được bỏ qua hoặc chờ hết.
const R = 8;
const LEN = 2 * Math.PI * R;
function AdChip({ clock, auto, style }: { clock: AdClock; auto: boolean; style: object }) {
  const ad = useSyncExternalStore(clock.listen, clock.get);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, []);
  if (!ad) return null;
  const part = ad.skip > 0 ? ad.skip / Math.max(1, ad.wait) : ad.skip === 0 ? 0 : ad.left / Math.max(1, ad.total);
  const text = ad.skip > 0 ? `Quảng cáo · bỏ qua sau ${ad.skip}` : ad.skip === 0 ? (auto ? 'Đang bỏ qua' : 'Bấm Bỏ qua trên hình') : `Quảng cáo · còn ${Math.ceil(ad.left)} giây`;
  return (
    <Animated.View pointerEvents="none" style={[st.ad, style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      <Svg width={20} height={20} viewBox="0 0 20 20" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={10} cy={10} r={R} stroke="rgba(255,255,255,0.22)" strokeWidth={2.5} fill="none" />
        <Circle cx={10} cy={10} r={R} stroke="#ffd25a" strokeWidth={2.5} strokeLinecap="round" fill="none" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - part)} />
      </Svg>
      <Text style={{ fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{text}</Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  ad: { position: 'absolute', zIndex: 7, flexDirection: 'row', alignItems: 'center', gap: 7, height: 30, paddingLeft: 6, paddingRight: 12, borderRadius: 15, backgroundColor: 'rgba(15,18,25,0.72)' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 70 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  sq: { width: 42, height: 42, borderRadius: 13, backgroundColor: `rgba(0,0,0,${BTN_DARK})`, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: `rgba(0,0,0,${BTN_DARK})`, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  pillT: { fontSize: 13, fontWeight: '700' },
  tm: { fontSize: 12, fontWeight: '600', color: '#eceef0', fontVariant: ['tabular-nums'] },
  webBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(30,32,35,0.6)', alignItems: 'center', justifyContent: 'center' },
  webPill: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(30,32,35,0.6)', justifyContent: 'center' },
  webBar: { position: 'absolute', zIndex: 6, flexDirection: 'row', gap: 8 },
  chipBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 7 },
  chip: { paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: 'rgba(18,19,20,0.92)' },
  dead: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 8, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20 },
});
