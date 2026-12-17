import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';

// 4.4: chữ Tải Video không phóng theo cỡ chữ hệ thống (giữ bố cục không tràn), giống phần còn lại của Xem Tivi.
export const Text = (p: TextProps) => <RNText maxFontSizeMultiplier={1} {...p} />;
export const TextInput = (p: TextInputProps) => <RNTextInput maxFontSizeMultiplier={1} {...p} />;
