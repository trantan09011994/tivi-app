import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { EdgeHold } from '../edgehold';
import { TvIcon } from '../taivideo/TaiVideo';
import { WebView } from 'react-native-webview';
import html from './game';
import { bidaTest } from './testmode';
import { useAppActive } from '../apps/active';

// Bida 3D tập đánh: game three.js chạy offline trong WebView, phủ kín màn hình dọc (trang tự lo vùng an toàn).
// WebView thường, không dùng bộ chặn QC/kho dữ liệu riêng của Trình duyệt. Về Tivi: nút "‹ Tivi" chèn vào đầu
// danh sách bài tập của game (trong lúc đánh thì nút "‹" của game đưa về danh sách trước).
// 4.4.1: game gửi {type:'haptic', kind} khi cơ chạm bi / bi va / chạm băng / rơi lỗ → rung máy thật.
const HAP: Record<string, Haptics.ImpactFeedbackStyle> = {
  light: Haptics.ImpactFeedbackStyle.Light,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  heavy: Haptics.ImpactFeedbackStyle.Heavy,
  rigid: Haptics.ImpactFeedbackStyle.Rigid,
};
let lastHap = 0;
function onGameMsg(data: string, back: () => void) {
  if (data === 'tivi') return back();
  if (!data || data[0] !== '{' || data.length > 200) return;
  try {
    const m = JSON.parse(data) as { type?: string; kind?: string };
    if (m.type !== 'haptic' || !m.kind || !HAP[m.kind]) return;
    const now = Date.now();
    if (now - lastHap < 60) return;
    lastHap = now;
    void Haptics.impactAsync(HAP[m.kind]).catch(() => {});
  } catch {}
}

const BACK_JS = `(function(){function add(){var l=document.getElementById('list');if(!l||document.getElementById('xt-tivi'))return;var b=document.createElement('div');b.id='xt-tivi';b.textContent='‹ Tivi';b.style.cssText='display:inline-block;padding:10px 12px 10px 0;margin-bottom:2px;color:rgba(255,255,255,.5);font-size:15px;font-weight:600;cursor:pointer';b.addEventListener('click',function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('tivi')});l.insertBefore(b,l.firstChild)}if(document.readyState!=='loading')add();else document.addEventListener('DOMContentLoaded',add)})();true;`;

export function Bida3D({ onBack }: { onBack: () => void }) {
  const [test, setTest] = useState(bidaTest.get());
  useEffect(() => bidaTest.sub(setTest), []);
  const back = () => (bidaTest.set(false), onBack());
  // 4.5: game được giữ sống khi về Tivi; lúc ẩn thì ngừng vòng vẽ (requestAnimationFrame) để không tốn pin, không nóng máy.
  const active = useAppActive();
  const ref = useRef<WebView<object>>(null);
  const { height } = useWindowDimensions();
  useEffect(() => {
    ref.current?.injectJavaScript?.(`window.__xtPause&&window.__xtPause(${active ? 'false' : 'true'});true;`);
  }, [active]);
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {active && <StatusBar hidden style="light" />}
      <WebView
        ref={ref}
        key={test ? 'test' : 'game'}
        style={{ flex: 1, backgroundColor: '#000' }}
        source={{ html, baseUrl: test ? 'https://localhost/?test=1' : 'https://localhost/' }}
        injectedJavaScriptBeforeContentLoaded={test ? `if(location.search.indexOf('test=1')<0)history.replaceState(null,'','/?test=1');true;` : undefined}
        originWhitelist={['*']}
        injectedJavaScript={BACK_JS}
        onMessage={(e) => active && onGameMsg(e.nativeEvent.data, back)}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        allowsBackForwardNavigationGestures={false}
        allowsLinkPreview={false}
        textInteractionEnabled={false}
        dataDetectorTypes="none"
        hideKeyboardAccessoryView
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
      />
      {/* 4.5: vuốt mép trái giữ 0,8 giây về Tivi như Trình duyệt; chỉ ở nửa trên để không chạm nhầm bi chấm tâm/nút ở dưới. */}
      {active && <EdgeHold top={120} bottom={Math.round(height * 0.45)} icon={<TvIcon />} onDone={back} z={10} />}
    </View>
  );
}
