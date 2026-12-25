import { registerRootComponent } from 'expo';

import App from './App';
import { logError } from './src/errlog';
import { keepCookies } from './src/cookiekeep';

// Giữ đăng nhập claude.ai/Google: đặt lại cookie phiên bị iOS bỏ khi tắt app, trước khi trang nào được nạp.
void keepCookies();

// Lỗi ngoài lúc vẽ màn hình (bấm nút, hẹn giờ): ghi vào Nhật ký lỗi (Cài đặt) trước khi giao lại cho xử lý mặc định.
const EU = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
if (EU) {
  const prev = EU.getGlobalHandler();
  EU.setGlobalHandler((e, fatal) => {
    try {
      const x = e as { message?: string; stack?: string };
      logError(`${fatal ? '[thoát] ' : ''}${x?.message ?? String(e)}\n${x?.stack ?? ''}`);
    } catch {}
    if (fatal) setTimeout(() => prev(e, fatal), 400);
    else prev(e, fatal);
  });
}

registerRootComponent(App);
