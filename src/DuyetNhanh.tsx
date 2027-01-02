// 4.12.9 anh: "Tag Kênh bấm giữ 0.6s sẽ chạy 1 loạt các kênh ngang 3 khung hình dài xuống. Duyệt nhanh không tiếng tất cả kênh.
// Bấm kênh nào thì kênh đó phát tiếp. Bấm giữ lâu 0.6s thì vô kênh đó như bình thường xem ở ngoài."
// Lưới 3 ô một hàng theo nhóm đài như thẻ Kênh. Để máy khỏi nóng: chỉ các hàng đang thấy (và 1 hàng dư mỗi phía) mới có
// trình phát, mức hình nhẹ nhất của kênh, không tiếng. Chạm ô: ô đó có tiếng (chạm lại thì tắt). Giữ 0,6 giây: vào xem kênh đó.
// 4.12.10 anh: "Vài kênh chưa xem được. Các ô khít hơn để khung phát to hơn. Bỏ tiêu đề trên. Giảm time còn 0.5 hết."
// Kênh chỉ mở bằng trang (TV360, trang đài THVL, An Giang...) hay luồng thẳng không phát được: ô mở chính trang đó thu nhỏ
// (cùng mã làm video đầy khung như khung chính), tối đa 6 trang cùng lúc cho nhẹ máy; ô còn lại chờ tới lượt.
// Ô khít: khe 3 pt, tên kênh nằm đè góc dưới hình. Bỏ tiêu đề. Giữ 0,5 giây.
// 4.12.11 anh: "1 số trang hẹn cooki. Bỏ nút X kéo trái là về lại. Kiểm thêm lỗi":
// - Ô trang che bảng hỏi cookie (chỉ giấu đi, không bấm đồng ý), tới 9 trang cùng lúc. Trước đây giới hạn 6 không ăn:
//   các ô cùng vẽ một lượt đều thấy còn chỗ rồi mới giữ chỗ, nên mở cả chục trang một lúc (nặng máy, trang không kịp phát).
// - Luồng thẳng 12 giây chưa chạy được hình (HTV quay vòng mãi) thì chuyển sang trang của kênh.
// - Bỏ nút ✕: vuốt sang trái để về lại.
// 4.12.12 anh: "Duyệt nhanh vuốt trái trở về bạn làm vuốt phải. Vô duyệt nhanh vuốt lên xuống bị lag. Vài kênh còn chậm hiện.":
// - Về lại bằng vuốt sang phải (như vuốt lùi của iOS), lưới trượt theo ngón sang phải.
// - Cuộn lên xuống: trình phát chỉ được tạo khi tay ngừng cuộn (đợi 250 ms sau lần đổi hàng cuối), không tạo rồi hủy liên tục lúc lướt.
// - Kênh chậm: nhớ nguồn của kênh trong 5 phút; kênh đã phải chuyển sang trang thì lần sau mở thẳng trang; luồng 8 giây chưa ra hình thì sang trang.
// 4.12.13 anh: "tuỳ chọn duyệt 3 cột và duyệt 2 cột. 2 cột sẽ ít kênh hơn nhẹ và ít lag hơn": nút 3 cột | 2 cột góc dưới phải,
// nhớ trong Cài đặt (prefs.cot, 4.12.14 bỏ); 2 cột giữ tối đa 6 trang cùng lúc.
// 4.12.14 anh: "Mặc định là 2 cột. Bỏ nút chọn 2 3 cột. Tối ưu tốc độ cho 2 cột. Kênh bấm vô là vô luôn... Bấm là loading vô thẳng kênh đó":
// - Luôn 2 cột, bỏ nút chọn; chỉ hàng đang thấy mới có trình phát; tối đa 6 trang.
// - Chạm ô là vào thẳng kênh đó (App chuyển kênh trước rồi mới đóng lưới, không còn nghe/thấy kênh cũ); giữ 0,5 giây để nghe tiếng.
// - Dải tên kênh mờ nhẹ (kính 15, nền đen 10%) để vẫn thấy hình đang phát dưới.
// - Viền đen giữa các ô hẹp lại: 2 thay cho 3.
// anh sau mẫu 2: "Bỏ các mục kênh ô 3 kênh đều nhau dài xuống. Nền tên kênh làm mờ.": không còn tên nhóm đài, các kênh
// nối liền nhau theo thứ tự nhóm; dải tên kênh là lớp kính mờ (BlurView) đè lên hình.
import { BlurView } from 'expo-blur';
import { useVideoPlayer, VideoView } from 'expo-video';
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, FlatList, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import WebView from 'react-native-webview';
import { getSources } from './api';
import { CINEMA, INLINE } from './cinema';
import { ua } from './ua';
import { Channel, is360 } from './channels';
import { useChannels, usePrefs } from './prefs';
import { Logo, tap, Text, thud } from './ui';

export const GIU = 500;
type Row = { k: string; h?: string; cs?: Channel[] };

// Luồng có cả tiếng: ô im chạy mức thấp nhất; ô đang nghe lên mức cao nhất tới 720p (anh: "có thể chạy 720p").
// Không có mức riêng (hay mức nào cũng tách tiếng) thì dùng link gốc, máy tự chọn mức. Kèm trang của kênh để dự phòng.
const nguon = new Map<string, { t: number; ds: Awaited<ReturnType<typeof getSources>> }>();
const quaTrang = new Set<string>(); // kênh mà luồng thẳng không phát được, lần sau mở thẳng trang
async function nhe(c: Channel, cao: boolean): Promise<{ u: string; web: string }> {
  const nho = nguon.get(c.id);
  const ds = nho && Date.now() - nho.t < 300000 ? nho.ds : await getSources(c).catch(() => []);
  if (ds.length && !(nho && nho.ds === ds)) nguon.set(c.id, { t: Date.now(), ds });
  const web = ds.find((x) => x.kind === 'web')?.url ?? '';
  const s = ds.find((x) => x.kind === 'hls');
  if (!s || (web && quaTrang.has(c.id))) return { u: '', web };
  const vs = (s.v ?? []).filter((x) => !x.split && x.h).sort((a, b) => a.h - b.h);
  const v = cao ? vs.filter((x) => x.h <= 720).pop() ?? vs[0] : vs[0];
  return { u: v?.url ?? s.url, web };
}

// Chỗ cho ô trang: tối đa 6 trang cùng lúc; ô nào đóng thì ô đang chờ vào thay.
// 4.12.14: lưới 2 cột, tối đa 6 trang cùng lúc
const TOI_DA = 10; // 4.12.16: 6 trang không đủ cho một màn hình 2 cột (anh thấy THVL3-5, HTV1, 2, 9 chờ mãi)
const COT = 2;
const khe = { ds: new Set<string>(), subs: new Set<() => void>(), v: 0 };
const baoKhe = () => ((khe.v++), khe.subs.forEach((f) => f()));
function useKhe(id: string, muon: boolean) {
  useSyncExternalStore((f) => (khe.subs.add(f), () => void khe.subs.delete(f)), () => khe.v);
  // giữ chỗ ngay lúc vẽ (không đợi effect), để các ô vẽ cùng lượt thấy đúng số chỗ còn lại
  if (muon && !khe.ds.has(id) && khe.ds.size < TOI_DA) khe.ds.add(id);
  const co = muon && khe.ds.has(id);
  useEffect(() => {
    if (!co) return;
    return () => void (khe.ds.delete(id), setTimeout(baoKhe, 0));
  }, [co, id]);
  return co;
}

// Trang của kênh thu nhỏ vào ô: dựng ở cỡ màn hình rồi thu lại cho trang bố trí như trên điện thoại.
// Trang mới dựng cách nhau ít nhất 200 ms (4.12.16, trước 350), để nhiều trang cùng nạp không làm khựng lúc lướt.
let luotTrang = 0;
const Trang = memo(function Trang({ c, url, tieng, W }: { c: Channel; url: string; tieng: boolean; W: number }) {
  // 4.12.14b: trang đòi đăng nhập TV360 hoặc 20 giây chưa có hình thì nhả chỗ cho ô đang chờ, ô này báo chữ.
  const [bo, setBo] = useState<'' | 'dn' | 'cham'>('');
  const khe0 = useKhe(c.id, !bo);
  const [toi, setToi] = useState(false);
  useEffect(() => {
    if (!khe0) return;
    const n = Date.now(), cho = Math.max(0, luotTrang - n);
    luotTrang = n + cho + 200;
    const h = setTimeout(() => setToi(true), cho);
    return () => clearTimeout(h);
  }, [khe0]);
  const co = khe0 && toi;
  const ref = useRef<WebView<object>>(null);
  const [nap, setNap] = useState(0);
  // 4.12.14 anh: "Duyệt kênh nó hiện giao diện tv360 rồi mới vào kênh. Làm ẩn luôn": trang nạp ẩn, chỉ hiện khi hình trong trang đã chạy thật (tin 'cinema').
  const [len, setLen] = useState(false);
  useEffect(() => {
    if (!co || len) return;
    const h = setTimeout(() => setBo('cham'), 20e3);
    return () => clearTimeout(h);
  }, [co, len]);
  // trang nạp chậm: nhắc lại tiếng vài lần (mã của trang chưa chạy thì lệnh đầu không tới)
  useEffect(() => {
    const go = () => ref.current?.injectJavaScript(`window.__xtSound&&__xtSound(${tieng});true;`);
    go();
    const hs = [1500, 4000, 8000].map((ms) => setTimeout(go, ms));
    return () => hs.forEach(clearTimeout);
  }, [tieng, nap, co]);
  if (bo) return <View style={[StyleSheet.absoluteFill, st.giua]}><Text style={st.nho}>{bo === 'dn' ? 'Cần đăng nhập TV360' : 'Giữ để vào xem'}</Text></View>;
  if (!co) return <View style={[StyleSheet.absoluteFill, st.giua]}><Text style={st.nho}>Chờ tới lượt</Text></View>;
  const H = Math.round((W * 9) / 16);
  return (
    <View style={StyleSheet.absoluteFill}>
      {!len && <ActivityIndicator style={StyleSheet.absoluteFill} color="#fff" />}
      <View style={[StyleSheet.absoluteFill, { opacity: len ? 1 : 0 }]}>
      <Thu W={W} H={H}>
        <WebView
          ref={ref}
          source={{ uri: url }}
          injectedJavaScript={GIAU_COOKIE + CINEMA}
          injectedJavaScriptForMainFrameOnly={false}
          injectedJavaScriptBeforeContentLoaded={INLINE}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
          onMessage={(m) => { const d = m.nativeEvent.data; if (d === 'cinema') setLen(true); else if (d === 'page') setLen(false); else if (d === 'khong') setBo('dn'); }}
          onLoadEnd={() => setNap((n) => n + 1)}
          sharedCookiesEnabled={!is360(url)}
          applicationNameForUserAgent={is360(url) ? ua('XTWeb') : undefined}
          scrollEnabled={false}
          bounces={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          style={{ flex: 1, backgroundColor: '#000' }}
        />
      </Thu>
      </View>
    </View>
  );
});

// Giấu bảng hỏi cookie của trang (không bấm gì, chỉ ẩn khung) để thấy hình trong ô.
// TV360 (THVL, SCTV, đài nước ngoài) dùng tên lớp sinh tự động, không có chữ cookie: tìm khung nổi (fixed) chứa nút
// "Đồng ý tất cả"/"Quản lý cookies" rồi ẩn khung đó. Dò lại mỗi khi trang đổi, trong 60 giây đầu.
const GIAU_COOKIE = `(function(){try{var s=document.createElement('style');s.textContent='[id*=cookie i],[class*=cookie i],[id*=consent i],[class*=consent i],[class*=gdpr i]{display:none!important}';(document.head||document.documentElement).appendChild(s);
var re=/(Đồng ý tất cả|Quản lý cookies|Accept all cookies)/i;
function quet(){var bs=document.querySelectorAll('button,a,span,div');for(var i=0;i<bs.length;i++){var e=bs[i];if(e.childElementCount||!re.test(e.textContent||''))continue;var x=e;for(var k=0;k<8&&x&&x!==document.body;k++){var p=getComputedStyle(x).position;if(p==='fixed'||p==='sticky'){x.style.setProperty('display','none','important');break;}x=x.parentElement;}}}
quet();var mo=new MutationObserver(function(){clearTimeout(mo.t);mo.t=setTimeout(quet,150);});mo.observe(document.documentElement,{childList:true,subtree:true});setTimeout(function(){mo.disconnect();},60000);
}catch(e){}})();`;

// Thu một khung cỡ W×H vào đúng ô cha (đo ô cha rồi thu theo tỉ lệ, góc trên trái).
function Thu({ W, H, children }: { W: number; H: number; children: React.ReactNode }) {
  const [k, setK] = useState(0);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setK(e.nativeEvent.layout.width / W)}>
      {k > 0 && <View style={{ width: W, height: H, transformOrigin: 'top left', transform: [{ scale: k }] }}>{children}</View>}
    </View>
  );
}

const Song = memo(function Song({ c, tieng, chay, W }: { c: Channel; tieng: boolean; chay: boolean; W: number }) {
  const p = useVideoPlayer(null, (x) => {
    x.muted = true;
    x.volume = 1;
  });
  const [tt, setTt] = useState<'nap' | 'ok' | 'khong' | 'trang'>('nap');
  const [web, setWeb] = useState('');
  const ttR = useRef(tt);
  ttR.current = tt;
  useEffect(() => {
    if (ttR.current === 'trang') return; // đã sang trang của kênh: tiếng đổi ngay trong trang, không nạp lại luồng
    let het = false;
    // luồng thẳng hỏng (máy chủ chỉ cho phát từ trang đài...) thì chuyển sang trang của kênh
    const hong = (w: string) => !het && (w && quaTrang.add(c.id), setTt(w ? 'trang' : 'khong'));
    let w0 = '';
    void nhe(c, tieng).then(async ({ u, web: w }) => {
      if (het) return;
      w0 = w;
      setWeb(w);
      if (!u) return hong(w);
      try {
        await p.replaceAsync({ uri: u, contentType: 'hls' });
        if (het) return;
        p.play();
      } catch {
        hong(w);
      }
    });
    // 8 giây mà hình chưa chạy (thời gian phát chưa nhích) thì coi như luồng không phát được
    const hen = setTimeout(() => !het && (p.currentTime || 0) < 0.5 && ttR.current !== 'trang' && hong(w0), 8000);
    const sub = p.addListener('statusChange', ({ status }) => !het && (status === 'error' ? hong(w0) : setTt((t) => (t === 'trang' ? t : status === 'readyToPlay' ? 'ok' : t === 'ok' ? 'ok' : 'nap'))));
    return () => {
      het = true;
      clearTimeout(hen);
      sub.remove();
    };
  }, [c.id, tieng]);
  useEffect(() => void (p.muted = !tieng || tt === 'trang'), [tieng, tt]);
  useEffect(() => void (tt === 'trang' && p.pause()), [tt]);
  useEffect(() => {
    if (chay && ttR.current !== 'trang') p.play();
    else p.pause();
  }, [chay]);
  if (tt === 'trang') return <Trang c={c} url={web} tieng={tieng} W={W} />;
  return (
    <>
      <VideoView player={p} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} />
      {tt === 'nap' && <ActivityIndicator style={StyleSheet.absoluteFill} color="#fff" />}
      {tt === 'khong' && <View style={[StyleSheet.absoluteFill, st.giua]}><Text style={st.nho}>Giữ để vào xem</Text></View>}
    </>
  );
});

const O = memo(function O({ c, w, W, song, tieng, chay, mo, chon, vao }: { c: Channel; w: number; W: number; song: boolean; tieng: boolean; chay: boolean; mo: boolean; chon: (c: Channel) => void; vao: (c: Channel) => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const h = Math.round((w * 9) / 16);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={c.name}
      accessibilityHint="Chạm để nghe tiếng, giữ để vào kênh"
      delayLongPress={GIU}
      onPressIn={() => {
        clearTimeout(t.current);
        t.current = setTimeout(() => Animated.timing(v, { toValue: 1, duration: GIU - 150, easing: Easing.linear, useNativeDriver: false }).start(), 150);
      }}
      onPressOut={() => {
        clearTimeout(t.current);
        v.stopAnimation();
        v.setValue(0);
      }}
      onPress={() => (tap(), chon(c))}
      onLongPress={() => (thud(), vao(c))}
      style={({ pressed }) => [st.o, { width: w }, tieng && st.oTieng, pressed && { transform: [{ scale: 0.97 }] }]}>
      <View style={{ width: '100%', height: h, backgroundColor: c.c[1], alignItems: 'center', justifyContent: 'center' }}>
        <Logo ch={c} size={22} />
        {song && mo && <View pointerEvents="none" style={StyleSheet.absoluteFill}><Song c={c} tieng={tieng} chay={chay} W={W} /></View>}
        {tieng && <View pointerEvents="none" style={st.nghe}><Text style={st.ngheT}>Đang nghe</Text></View>}
        <View pointerEvents="none" style={st.ten}>
          <BlurView intensity={10} tint="dark" style={StyleSheet.absoluteFill} />
          <Text style={{ flex: 1, fontSize: 9.5, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0.5 } }} numberOfLines={1}>{c.name}</Text>
          {tieng && <Text style={{ fontSize: 9 }}>🔊</Text>}
        </View>
      </View>
      <Animated.View pointerEvents="none" style={[st.giu, { width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
    </Pressable>
  );
});

export function DuyetNhanh({ open, W, top, bottom, onClose, onEnter }: { open: boolean; W: number; top: number; bottom: number; onClose: () => void; onEnter: (c: Channel) => void }) {
  const all = useChannels();
  const { groups } = usePrefs();
  const cot = COT;
  const [tieng, setTieng] = useState('');
  const [thay, setThay] = useState<Set<number>>(new Set());
  const [nen, setNen] = useState(AppState.currentState === 'active');
  const op = useRef(new Animated.Value(0)).current;
  const [hien, setHien] = useState(open);
  // viền đen giữa các ô: 2 (trước 3)
  const w = Math.floor((W - 6 - 3 * (cot - 1)) / cot);
  useEffect(() => {
    const s = AppState.addEventListener('change', (a) => setNen(a === 'active'));
    return () => s.remove();
  }, []);
  useEffect(() => {
    if (open) {
      setHien(true);
      setTieng('');
      setThay(new Set());
    }
    Animated.timing(op, { toValue: open ? 1 : 0, duration: open ? 220 : 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(({ finished }) => finished && !open && setHien(false));
  }, [open]);
  const rows = useMemo(() => {
    const r: Row[] = [];
    for (const g of groups) {
      const list = all.filter((c) => c.group === g);
      if (!list.length) continue;
      r.push(...list.map((c) => ({ k: c.id, cs: [c] })));
    }
    // các kênh nối liền, 3 (hay 2) ô một hàng
    const out: Row[] = [];
    for (let i = 0; i < r.length; i += cot) out.push({ k: r[i].k, cs: r.slice(i, i + cot).map((x) => x.cs![0]) });
    return out;
  }, [all, groups, cot]);
  // đang lướt thì hàng thấy đổi liên tục: đợi tay ngừng 250 ms mới tạo trình phát cho các hàng đang thấy
  const henThay = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(henThay.current), []);
  const xem = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const s = new Set<number>();
    for (const x of viewableItems) if (x.index != null) s.add(x.index);
    clearTimeout(henThay.current);
    henThay.current = setTimeout(() => setThay((cu) => (cu.size === s.size && [...s].every((i) => cu.has(i)) ? cu : s)), 250);
  }).current;
  const chon = useCallback((c: Channel) => setTieng((t) => (t === c.id ? '' : c.id)), []);
  // vuốt sang phải để về lại (lưới dời theo ngón, đủ xa hay vuốt nhanh thì đóng)
  const kx = useRef(new Animated.Value(0)).current;
  const onCloseR = useRef(onClose);
  onCloseR.current = onClose;
  useEffect(() => void (open && kx.setValue(0)), [open]);
  // 4.12.16: vừa mở là lấy sẵn nguồn của 16 kênh đầu (4 kênh một lượt), ô dựng ra khỏi chờ hỏi nguồn.
  useEffect(() => {
    if (!open) return;
    let het = false;
    const ds = all.filter((c) => !nguon.has(c.id)).slice(0, 16);
    void (async () => {
      for (let i = 0; i < ds.length && !het; i += 4) await Promise.all(ds.slice(i, i + 4).map((c) => getSources(c).then((x) => void (x.length && nguon.set(c.id, { t: Date.now(), ds: x }))).catch(() => {})));
    })();
    return () => void (het = true);
  }, [open]);
  const vuot = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => g.dx > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderMove: (_e, g) => kx.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        // đóng ngay, không đợi hết hiệu ứng trượt (máy ảo: hiệu ứng có lúc không báo xong, lưới kẹt lại)
        if (g.dx > 90 || g.vx > 0.6) (tap(), Animated.timing(kx, { toValue: W, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(), onCloseR.current());
        else Animated.spring(kx, { toValue: 0, useNativeDriver: true, stiffness: 300, damping: 30 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(kx, { toValue: 0, useNativeDriver: true, stiffness: 300, damping: 30 }).start(),
    }),
  ).current;
  const goiOp = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!open) return;
    goiOp.setValue(1);
    const h = setTimeout(() => Animated.timing(goiOp, { toValue: 0, duration: 400, useNativeDriver: true }).start(), 3000);
    return () => clearTimeout(h);
  }, [open, tieng]);
  const ve = useMemo(() => ({ thay, tieng, open, nen }), [thay, tieng, open, nen]);
  const tenTieng = all.find((c) => c.id === tieng)?.name;
  if (!hien) return null;
  return (
    <Animated.View {...vuot.panHandlers} accessibilityActions={[{ name: 'escape', label: 'Đóng duyệt nhanh' }]} onAccessibilityAction={() => onCloseR.current()} style={[StyleSheet.absoluteFill, { zIndex: 60, backgroundColor: '#000', opacity: op, transform: [{ translateX: kx }] }]} pointerEvents={open ? 'auto' : 'none'}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.k}
        extraData={ve}
        onViewableItemsChanged={xem}
        viewabilityConfig={{ itemVisiblePercentThreshold: 10, minimumViewTime: 150 }}
        windowSize={5}
        initialNumToRender={8}
        maxToRenderPerBatch={4}
        removeClippedSubviews
        contentContainerStyle={{ paddingHorizontal: 3, paddingTop: top + 3, paddingBottom: bottom + 60 }}
        renderItem={({ item, index }) =>
          item.h ? (
            <Text style={st.h}>{item.h}</Text>
          ) : (
            <View style={{ flexDirection: 'row', gap: 3, marginBottom: 3 }}>
              {item.cs!.map((c) => (
                <O key={c.id} c={c} w={w} W={W} song tieng={tieng === c.id} chay={nen} mo={open && thay.has(index)} chon={chon} vao={onEnter} />
              ))}
            </View>
          )
        }
      />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: bottom + 14, alignItems: 'center', opacity: goiOp }}>
        <Text style={st.goiY}>{tenTieng ? `Đang nghe ${tenTieng} · giữ 0,5 giây để vào xem` : 'Chạm để nghe tiếng · Giữ 0,5 giây vào kênh · Vuốt phải để về'}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  // viền trong suốt 1,5 cũng hiện thành viền tối quanh ô: chỉ có viền khi ô đang có tiếng
  o: { borderRadius: 5, overflow: 'hidden', backgroundColor: '#141516' },
  oTieng: { borderWidth: 1.5, borderColor: '#6cc49b' },
  ten: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 1, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.1)' },
  nghe: { position: 'absolute', top: 4, left: 4, backgroundColor: '#6cc49b', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  ngheT: { fontSize: 10.5, fontWeight: '800', color: '#04220f' },
  giu: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: '#6cc49b' },
  giua: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 20 },
  nho: { fontSize: 10.5, color: '#ddd', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, borderRadius: 5, overflow: 'hidden' },
  h: { fontSize: 13, color: '#9aa3b2', fontWeight: '700', marginTop: 8, marginBottom: 6, marginHorizontal: 4 },
  x: { position: 'absolute', right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(30,30,32,0.85)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  goiY: { color: '#fff', fontSize: 13, backgroundColor: 'rgba(40,40,44,0.95)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, overflow: 'hidden', textAlign: 'center' },
});
