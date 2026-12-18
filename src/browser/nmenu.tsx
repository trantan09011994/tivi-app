// 4.4.4: menu giữ lâu GỐC của iPhone (UIContextMenu): giữ là phần tử nổi lên kèm rung nhẹ, nền mờ, menu kiểu Safari,
// biểu tượng SF Symbols. Chạm thường vẫn chạy như cũ (menu chỉ mở khi giữ).
import { MenuView } from '@react-native-menu/menu';
import { ReactNode } from 'react';
import { StyleProp, ViewStyle } from 'react-native';

export type MItem = { id: string; title: string; image?: string; red?: boolean; on?: boolean };
export function NMenu({ items, onPick, children, style, title }: { items: MItem[]; onPick: (id: string) => void; children: ReactNode; style?: StyleProp<ViewStyle>; title?: string }) {
  return (
    <MenuView
      title={title}
      shouldOpenOnLongPress
      themeVariant="dark"
      style={style}
      onPressAction={({ nativeEvent }) => onPick(nativeEvent.event)}
      actions={items.map((m) => ({ id: m.id, title: m.title, image: m.image, imageColor: m.red ? '#ff453a' : undefined, attributes: m.red ? { destructive: true } : undefined, state: m.on ? 'on' : undefined }))}>
      {children}
    </MenuView>
  );
}
