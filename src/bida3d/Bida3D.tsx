import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import html from './game';

// Bida 3D tập đánh: game three.js chạy offline trong WebView, phủ kín màn hình dọc (trang tự lo vùng an toàn).
// WebView thường, không dùng bộ chặn QC/kho dữ liệu riêng của Trình duyệt. Về Tivi: nút "‹ Tivi" chèn vào đầu
// danh sách bài tập của game (trong lúc đánh thì nút "‹" của game đưa về danh sách trước).
const BACK_JS = `(function(){function add(){var l=document.getElementById('list');if(!l||document.getElementById('xt-tivi'))return;var b=document.createElement('div');b.id='xt-tivi';b.textContent='‹ Tivi';b.style.cssText='display:inline-block;padding:10px 12px 10px 0;margin-bottom:2px;color:rgba(255,255,255,.5);font-size:15px;font-weight:600;cursor:pointer';b.addEventListener('click',function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('tivi')});l.insertBefore(b,l.firstChild)}if(document.readyState!=='loading')add();else document.addEventListener('DOMContentLoaded',add)})();true;`;

export function Bida3D({ onBack }: { onBack: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar hidden style="light" />
      <WebView
        style={{ flex: 1, backgroundColor: '#000' }}
        source={{ html, baseUrl: 'https://localhost/' }}
        originWhitelist={['*']}
        injectedJavaScript={BACK_JS}
        onMessage={(e) => e.nativeEvent.data === 'tivi' && onBack()}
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
    </View>
  );
}
