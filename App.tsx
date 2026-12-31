// Claude 1.1 (2026-12-31): tách hẳn khỏi Xem Tivi 4.10.2 theo lời anh ("Bỏ app claude ra thành 1 app riêng ... đem tag chat ra đầu.
// Kéo qua mới trang tiến độ"). Mở app là trang Chat; vuốt sang phải là trang Tiến độ; ở Tiến độ vuốt từ mép phải sang trái là về Chat.
// Link widget / thông báo phim (tiendophim://tiendo?film=...) mở thẳng Tiến độ đúng phim.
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
