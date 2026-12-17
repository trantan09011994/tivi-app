import { registerRootComponent } from 'expo';

import App from './App';
import { logError } from './src/errlog';
import { keepCookies } from './src/cookiekeep';

// 4.3: đặt lại cookie VTVgo/Google bị iOS bỏ khi tắt app, trước khi trang nào được nạp.
void keepCookies();

// 4.0: lỗi xảy ra ngoài lúc vẽ màn hình (bấm nút, hẹn giờ) làm app tự thoát mà không để lại dấu vết.
// Ghi lỗi vào Nhật ký lỗi (Cài đặt) trước khi giao lại cho xử lý mặc định.
const EU = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
if (EU) {
  const prev = EU.getGlobalHandler();
  EU.setGlobalHandler((e, fatal) => {
    try {
      const x = e as { message?: string; stack?: string };
      logError(`${fatal ? '[thoát] ' : ''}${x?.message ?? String(e)}\n${x?.stack ?? ''}`);
    } catch {}
    // Lỗi làm thoát app: chờ một chút cho kịp ghi nhật ký.
    if (fatal) setTimeout(() => prev(e, fatal), 400);
    else prev(e, fatal);
  });
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
