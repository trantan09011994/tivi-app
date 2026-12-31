// 4.10.3 anh: "app tivi bản mới tích hợp app xem camera của 6s ... bấm là tự vào xem theo dõi camera của 6s, tích hợp ngăn ứng dụng",
// "xem mượt mà nhé. vài tùy chỉnh".
// - Lần đầu: quét mã QR trên màn app Camera 6s (mã "trong nhà" http://IP:8080/?k=… hoặc mã "xem từ ngoài" https://…workers.dev/#k=…),
//   hoặc dán link đã chép. Lưu cả hai loại link trên máy; lần sau bấm là vào thẳng trang xem.
// - Chọn đường: có link trong nhà thì hỏi nhanh 6s (1,2 giây); 6s trả lời là xem trong Wi-Fi (nhanh nhất), không thấy (đi vắng,
//   hay 6s đổi IP) thì tự dùng link xem từ ngoài. Thiếu cả hai đường thì báo rõ và mở lại màn quét.
// - Trang xem là trang của chính app Camera 6s (tiếng, chụp, Tự động/Nét/Nhanh, đổi camera, đèn). App thêm: xoay ngang toàn màn,
//   giữ màn hình sáng lúc xem, nạp lại, đổi link. Chữ, nút của app đặt bên trái.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { useKeepAwake } from 'expo-keep-awake';
import * as SO from 'expo-screen-orientation';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { WebView } from 'react-native-webview';
import { useAppActive } from '../apps/active';
import { C, EdgeBack, TiviBack } from '../apps/kit';
import { Press, tap, Text } from '../ui';

type Links = { nha?: string; ngoai?: string };
const KHOA = 'camera6s:links:v1';
const loai = (u: string): keyof Links | null => {
  const s = u.trim();
  if (/^http:\/\/[\d.]+:\d+\/\?k=[\w-]+/i.test(s)) return 'nha';
  if (/^https:\/\/[^/\s]+\/#k=[\w-]+/i.test(s)) return 'ngoai';
  return null;
};
async function docLinks(): Promise<Links> {
  try { return JSON.parse((await AsyncStorage.getItem(KHOA)) ?? '{}'); } catch { return {}; }
}
async function coNha(u: string) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 1200);
  try { const r = await fetch(new URL(u).origin + '/', { signal: ac.signal, cache: 'no-store' }); return r.status > 0; } catch { return false; } finally { clearTimeout(t); }
}

// 4.10.3 anh xem mẫu: "giao diện đen và full tí. khung phát luôn play" (mẫu 2; mẫu 3 phủ kín cả màn bị bỏ: anh chọn lại mẫu 2).
// Chèn vào trang xem của app 6s: nền đen tuyền, bỏ tiêu đề (thanh của app đã có), khung hình cao gần 2/3 màn và lấp đầy
// (chạm hai lần đổi Lấp đầy / Vừa khung), luôn tự phát: trang báo "Đã dừng" (nút Xem ở đây) thì tự bấm nối lại, video dừng thì phát lại.
// Các nút điều khiển 6s (đèn, đổi camera, chất lượng, pin, sạc...) nằm trong chính trang xem do app 6s phục vụ: 6s thêm nút là hiện ở đây,
// không phải build lại Xem Tivi.
const CHEN = `(function(){try{
var st=document.createElement('style');st.textContent='body,#so{background:#000!important;padding-top:0!important}h1{display:none!important}'+
'.the,.seg{background:#141414!important}.nut i{background:#1f1f1f!important}'+
'#v{aspect-ratio:auto!important;height:64vh!important;max-height:none!important}#v video{object-fit:cover!important}#v.vua video{object-fit:contain!important}'+
'@media (orientation:landscape) and (max-height:520px){#v{height:100vh!important}}';
document.head.appendChild(st);
var v=document.getElementById('v'),h=document.getElementById('hinh'),lai=document.getElementById('lai'),t0=0;
if(v)v.addEventListener('click',function(){var n=Date.now();if(n-t0<320){v.classList.toggle('vua');try{localStorage.setItem('xt_vua',v.classList.contains('vua')?'1':'')}catch(e){}}t0=n;});
try{if(localStorage.getItem('xt_vua'))v.classList.add('vua')}catch(e){}
setInterval(function(){if(lai&&!lai.hidden)lai.click();if(h&&h.srcObject&&h.paused)h.play().catch(function(){});},1500);
}catch(e){}})();true;`;

export function Camera6s({ onBack }: { onBack: () => void }) {
  const [links, setLinks] = useState<Links | null>(null);
  const [quet, setQuet] = useState(false);
  useEffect(() => void docLinks().then(setLinks), []);
  const luu = async (u: string) => {
    const k = loai(u);
    if (!k) return false;
    const moi = { ...(links ?? {}), [k]: u.trim() };
    await AsyncStorage.setItem(KHOA, JSON.stringify(moi)).catch(() => {});
    setLinks(moi);
    return true;
  };
  const xoa = async () => { await AsyncStorage.removeItem(KHOA).catch(() => {}); setLinks({}); };
  if (!links) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  if (quet || (!links.nha && !links.ngoai)) return <ManQuet onBack={links.nha || links.ngoai ? () => setQuet(false) : onBack} links={links} luu={async (u) => { const ok = await luu(u); if (ok) setQuet(false); return ok; }} />;
  return <ManXem onBack={onBack} links={links} doiLink={() => setQuet(true)} xoa={xoa} />;
}

function ManXem({ onBack, links, doiLink, xoa }: { onBack: () => void; links: Links; doiLink: () => void; xoa: () => void }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const active = useAppActive();
  const [url, setUrl] = useState<string | null>(null);
  const [duong, setDuong] = useState<'nha' | 'ngoai' | ''>('');
  const [loi, setLoi] = useState('');
  const [ngang, setNgang] = useState(false);
  const [menu, setMenu] = useState(false);
  const [lan, setLan] = useState(0);
  const web = useRef<WebView<object>>(null);
  useEffect(() => {
    let song = true;
    setUrl(null); setLoi('');
    void (async () => {
      if (links.nha && (await coNha(links.nha))) return song && (setDuong('nha'), setUrl(links.nha));
      if (links.ngoai) return song && (setDuong('ngoai'), setUrl(links.ngoai));
      if (song) setLoi('Không thấy 6s trong Wi-Fi nhà. Có thể 6s đổi IP hoặc app Camera 6s đang tắt. Mở app trên 6s rồi thử lại, hoặc quét mã "xem từ ngoài" để lần sau tự vào được ở mọi nơi.');
    })();
    return () => { song = false; };
  }, [links.nha, links.ngoai, lan]);
  // rời app hay về Tivi thì thôi phát (đỡ tốn pin, mạng của cả hai máy); quay lại thì nối lại
  const [ngu, setNgu] = useState(false);
  useEffect(() => { if (!active) setNgu(true); else if (ngu) { setNgu(false); setLan((x) => x + 1); } }, [active]);
  useEffect(() => () => void SO.lockAsync(SO.OrientationLock.PORTRAIT_UP).catch(() => {}), []);
  const xoay = async () => {
    tap();
    const n = !ngang;
    setNgang(n);
    await SO.lockAsync(n ? SO.OrientationLock.LANDSCAPE_RIGHT : SO.OrientationLock.PORTRAIT_UP).catch(() => {});
  };
  const nut = { height: 38, minWidth: 38, paddingHorizontal: 10, borderRadius: 19, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, backgroundColor: 'rgba(0,0,0,0.55)' };
  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: ngang ? 0 : insets.top + 46 }}>
      {url && !ngu ? (
        <WebView
          key={`${url}-${lan}`}
          ref={web}
          source={{ uri: url }}
          style={{ flex: 1, backgroundColor: '#000' }}
          containerStyle={{ backgroundColor: '#000' }}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="deny"
          allowsFullscreenVideo={false}
          bounces={false}
          scrollEnabled
          setSupportMultipleWindows={false}
          originWhitelist={['*']}
          injectedJavaScript={CHEN}
          onError={() => setLoi(duong === 'nha' ? 'Mất kết nối với 6s trong Wi-Fi nhà.' : 'Không mở được trang xem từ ngoài.')}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
          {!loi ? <ActivityIndicator color="#fff" /> : null}
          <Text style={{ color: loi ? C.text : C.grey, fontSize: 15.5, textAlign: 'center', lineHeight: 22 }}>{loi || 'Đang tìm camera 6s…'}</Text>
          {!!loi && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Press label="Thử lại" onPress={() => (tap(), setLan((x) => x + 1))} style={[nut, { backgroundColor: 'rgba(255,255,255,0.12)', height: 44, paddingHorizontal: 18 }]}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Thử lại</Text></Press>
              <Press label="Quét mã mới" onPress={() => (tap(), doiLink())} style={[nut, { backgroundColor: C.accent, height: 44, paddingHorizontal: 18 }]}><Text style={{ color: '#000', fontWeight: '800', fontSize: 15 }}>Quét mã mới</Text></Press>
            </View>
          )}
        </View>
      )}
      {/* màn dọc: thanh riêng trên trang xem (không đè chữ "Camera nhà" của trang); màn ngang: nút nhỏ nổi góc trái */}
      <View style={{ position: 'absolute', left: 8 + (ngang ? insets.left : 0), top: ngang ? 8 : insets.top + 2, height: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {!ngang && <View style={{ borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.55)', paddingLeft: 6 }}><TiviBack onBack={onBack} /></View>}
        <Press label={ngang ? 'Về màn dọc' : 'Xoay ngang toàn màn'} onPress={() => void xoay()} style={nut}>
          <Svg width={18} height={18} viewBox="0 0 24 24"><Path d={ngang ? 'M7 3h10v18H7zM10 18h4' : 'M3 7h18v10H3zM6 10v4'} stroke="#fff" strokeWidth={2} fill="none" strokeLinejoin="round" /></Svg>
        </Press>
        <Press label="Tùy chỉnh camera" onPress={() => (tap(), setMenu((x) => !x))} style={nut}>
          <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M4 7h10M18 7h2M4 17h3M11 17h9" stroke="#fff" strokeWidth={2} strokeLinecap="round" /><Path d="M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4" fill="#fff" /></Svg>
        </Press>
        {!!duong && <View style={[nut, { paddingHorizontal: 9 }]}><Text style={{ color: duong === 'nha' ? C.accent : '#f0b84a', fontSize: 12.5, fontWeight: '800' }}>{duong === 'nha' ? 'Wi-Fi nhà' : 'Từ ngoài'}</Text></View>}
      </View>
      {menu && (
        <View style={{ position: 'absolute', left: 8 + (ngang ? insets.left : 0), top: (ngang ? 8 : insets.top + 2) + 46, width: 250, borderRadius: 16, backgroundColor: 'rgba(22,23,25,0.97)', borderWidth: 1, borderColor: '#2a2c30', paddingVertical: 4 }}>
          {([
            ['Nạp lại trang xem', () => setLan((x) => x + 1)],
            [links.nha ? 'Quét lại mã trong nhà' : 'Thêm mã trong nhà', doiLink],
            [links.ngoai ? 'Quét lại mã xem từ ngoài' : 'Thêm mã xem từ ngoài', doiLink],
            ...(duong ? [[`Mở bằng Safari`, () => url && Linking.openURL(url)] as const] : []),
            ['Xóa link đã lưu', xoa],
          ] as const).map(([t, f]) => (
            <Press key={t} label={t} onPress={() => (tap(), setMenu(false), f())} style={{ height: 46, paddingHorizontal: 14, justifyContent: 'center' }}>
              <Text style={{ color: t.startsWith('Xóa') ? C.red : C.text, fontSize: 15.5 }}>{t}</Text>
            </Press>
          ))}
          <Text style={{ color: C.dim, fontSize: 12.5, paddingHorizontal: 14, paddingBottom: 10, paddingTop: 2 }}>{`Đã lưu: ${[links.nha && 'trong nhà', links.ngoai && 'xem từ ngoài'].filter(Boolean).join(', ')}`}</Text>
        </View>
      )}
      {!ngang && <EdgeBack onBack={onBack} />}
    </View>
  );
}

function ManQuet({ onBack, links, luu }: { onBack: () => void; links: Links; luu: (u: string) => Promise<boolean> }) {
  const insets = useSafeAreaInsets();
  const [quyen, xinQuyen] = useCameraPermissions();
  const [mo, setMo] = useState(false);
  const [bao, setBao] = useState('');
  const daQuet = useRef(false);
  const nhan = async (u: string) => {
    if (daQuet.current) return;
    if (!loai(u)) return setBao('Mã này không phải mã của app Camera 6s.');
    daQuet.current = true;
    tap();
    if (!(await luu(u))) { daQuet.current = false; setBao('Không lưu được, thử lại.'); }
  };
  const moQuet = async () => {
    tap();
    const q = quyen?.granted ? quyen : await xinQuyen();
    if (!q?.granted) return setBao('Cần quyền camera để quét mã. Vào Cài đặt iPhone > Xem Tivi > Camera.');
    daQuet.current = false;
    setBao('');
    setMo(true);
  };
  const dan = async () => {
    tap();
    const u = (await Clipboard.getStringAsync().catch(() => '')).trim();
    if (!u) return setBao('Chưa chép link nào.');
    await nhan(u);
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top }}>
      <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <TiviBack onBack={onBack} />
      </View>
      {mo ? (
        <View style={{ flex: 1, margin: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: '#111' }}>
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => void nhan(data)} />
          <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '22%', width: 230, height: 230, borderRadius: 26, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' }} />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, gap: 10, backgroundColor: 'rgba(0,0,0,0.55)' }}>
            <Text style={{ color: '#fff', fontSize: 15, textAlign: 'center' }}>Đưa mã QR trên màn 6s vào khung</Text>
            {!!bao && <Text style={{ color: '#f0b84a', fontSize: 14, textAlign: 'center' }}>{bao}</Text>}
            <Press label="Thôi quét" onPress={() => (tap(), setMo(false))} style={{ alignSelf: 'center', height: 42, paddingHorizontal: 22, borderRadius: 21, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.15)' }}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Thôi quét</Text>
            </Press>
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 30, gap: 16 }}>
          <Text style={{ color: C.text, fontSize: 28, fontWeight: '800' }}>Camera 6s</Text>
          <Text style={{ color: C.grey, fontSize: 16, lineHeight: 23 }}>
            Mở app Camera 6s trên điện thoại 6s, rồi quét mã QR hiện trên màn 6s. Chỉ cần làm một lần, lần sau bấm Camera là vào xem luôn.
          </Text>
          <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 8 }}>
            {([['nha', 'Mã trong nhà', 'Xem nhanh nhất khi chung Wi-Fi nhà'], ['ngoai', 'Mã xem từ ngoài', 'Xem ở mọi nơi, và khi 6s đổi IP']] as const).map(([k, t, s]) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: links[k] ? C.accent : '#2a2c30' }}>
                  {links[k] ? <Text style={{ color: '#000', fontWeight: '900', fontSize: 13 }}>✓</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 15.5, fontWeight: '700' }}>{t}</Text>
                  <Text style={{ color: C.grey, fontSize: 13.5 }}>{links[k] ? 'Đã lưu' : s}</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={{ color: C.dim, fontSize: 13.5, lineHeight: 19 }}>Nên quét cả hai mã: ở nhà app tự xem qua Wi-Fi, đi vắng hay 6s đổi IP thì tự chuyển sang xem từ ngoài.</Text>
          {!!bao && <Text style={{ color: '#f0b84a', fontSize: 14.5 }}>{bao}</Text>}
          <View style={{ flex: 1 }} />
          <Press label="Quét mã QR" onPress={() => void moQuet()} style={{ height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent }}>
            <Text style={{ color: '#000', fontWeight: '800', fontSize: 17 }}>Quét mã QR</Text>
          </Press>
          <Press label="Dán link đã chép" onPress={() => void dan()} style={{ height: 50, marginBottom: insets.bottom + 12, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' }}>
            <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>Dán link đã chép</Text>
          </Press>
        </View>
      )}
    </View>
  );
}
