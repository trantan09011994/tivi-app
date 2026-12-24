// Bật PC từ xa nằm ở app nhỏ riêng "Bật PC" (native/batpc-app): phần đó có lỗi thì tivi vẫn mở được. Ở đây chỉ có nút mở nó.
import { Alert, Linking } from 'react-native';

export const openBatPc = () =>
  Linking.openURL('batpc6s://mo').catch(() => Alert.alert('Chưa có app Bật PC', 'Cài thêm file BatPC-6s.ipa bằng TrollStore rồi bấm lại.'));
