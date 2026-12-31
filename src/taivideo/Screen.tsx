import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from './T';

import type { Option } from './inject';
import { Button, Chooser, QueueList, type Row } from './QueueList';
import { SendBar, type SendBarProps } from './SendBar';
import { Backdrop, Stage, type StageProps } from './Stage';

/** Bản Tải Video riêng mà mã này lấy từ đó (tai-video f07c559). */
const VERSION = 'v1.9';

export type ScreenProps = {
  stage: StageProps;
  options?: Option[];
  onPick: (index: number) => void;
  buttons: { label: string; run: () => void }[];
  hint?: string;
  /** Nút nằm trong trang tải, đặt đúng chỗ nút của app. */
  slot?: ReactNode;
  rowsTitle: string;
  rows: Row[];
  bar: SendBarProps;
};

/** Toàn bộ phần nhìn thấy của app, không chứa logic tải. */
export function Screen({ stage, options, onPick, buttons, hint, slot, rowsTitle, rows, bar }: ScreenProps) {
  const { height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Backdrop platform={stage.platform} />
      <View style={[styles.column, { paddingTop: 56 }]}>
        <SendBar {...bar} look={stage.platform} />
        <View style={{ height: height >= 740 ? 6 : 0 }} />
        <Stage {...stage} />
        {options && <Chooser options={options} onPick={onPick} look={stage.platform} />}
        {slot}
        {buttons.length > 0 && (
          <View style={styles.buttons}>
            {buttons.map((b, i) => (
              <Button key={b.label} label={b.label} onPress={b.run} strong={i === 0} look={stage.platform} />
            ))}
          </View>
        )}
        {/* luôn giữ chỗ để màn hình không nhảy khi dòng này hiện ra */}
        <Text style={styles.hint}>{hint ?? ' '}</Text>
        <QueueList title={rowsTitle} rows={rows} />
      </View>
      <Text style={styles.version}>{VERSION}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  version: { position: 'absolute', top: 30, right: 26, color: '#FFFFFF80', fontSize: 11, fontWeight: '600' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 18 },
  hint: { color: '#FFFFFFC8', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginHorizontal: 24 },
});
