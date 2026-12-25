// Tiến độ phim 1.0 (2026-12-25): tách từ ngăn ứng dụng "Claude" của Xem Tivi 4.8.4 theo lời anh
// ("Tách riêng claude tiến độ ra 1 app riêng đặt v1.0 cập nhật cái ô cpu mới").
// Mở app là vào Tiến độ phim (đổi được ở Cài đặt > Mở app vào); vuốt từ mép phải sang trái (hay chạm tay nắm "‹") là trang Claude.
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Alert, Linking, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { filmLink, ghepLink, laLinkGhep } from './src/tiendo/api';
import { TienDo } from './src/tiendo/TienDo';

export default function App() {
  useEffect(() => {
    // tiendophim://tiendo?film=<mã phim> (bấm widget) mở đúng phim đó
    // tiendophim://noi?u=..&m=.. : ghép PC lần đầu (mã dùng một lần)
    const mo = (u?: string | null) => {
      if (laLinkGhep(u)) return void ghepLink(u!).then((loi) => Alert.alert(loi ? 'Chưa ghép được' : 'Đã nối PC', loi || 'App đã nhớ PC. Từ giờ mở app là thấy phim.'));
      filmLink(u);
    };
    void Linking.getInitialURL().then(mo).catch(() => {});
    const ls = Linking.addEventListener('url', ({ url }) => mo(url));
    return () => ls.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <TienDo />
      </View>
    </SafeAreaProvider>
  );
}
