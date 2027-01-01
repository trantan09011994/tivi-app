import { ReactNode, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Switch, View } from 'react-native';
import Svg, { Path, Text as ChuSvg } from 'react-native-svg';
import { C } from '../apps/kit';
import { Press, Text } from '../ui';

export const CAM = '#ff8a1f';
export const DEN = '#140a00';

const HINH = {
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M6 9.500l6 6 6-6', pause: 'M8 5.500v13M16 5.500v13', play: 'M8 5v14l11-7z',
  sub: 'M3 5.500h18v13H3zM6.500 14.500h6M15.500 14.500h2M6.500 11h2M11.500 11h6', audio: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11',
  xoay: 'M8.500 7h7v10h-7zM3 14a9 9 0 006 6.500M3 14l-1 3M3 14l3 1M21 10a9 9 0 00-6-6.500M21 10l1-3M21 10l-3-1', giuNgang: 'M3 7h18v10H3zM17.500 11v2', giuDoc: 'M7 3h10v18H7zM11 17.500h2',
  more: 'M5 12h.01M12 12h.01M19 12h.01', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', unlock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 016.800-1.200',
  pip: 'M21 10V6a1 1 0 00-1-1H4a1 1 0 00-1 1v12a1 1 0 001 1h6M13 13.500h8V19h-8z', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', pc: 'M3 5h18v11H3zM9 20h6M12 16v4',
  search: 'M11 4.500a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM16 16l4 4', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400', folder: 'M3 6h6l2 2.500h10V19H3z',
  check: 'M5 12.500l4.500 4.500L19 7.500', copy: 'M8 8h11v12H8zM5 16V4h11', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1 1M17.400 17.400l1 1M18.400 5.600l-1 1M6.600 17.400l-1 1',
  speed: 'M4 17a9 9 0 1116 0M12 15l4-5', close: 'M6 6l12 12M18 6L6 18', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.500h4M4 14.500h4M16 9.500h4M16 14.500h4',
};
export type TenHinh = keyof typeof HINH;
export const Hinh = ({ n, s = 24, c = '#fff', w = 2, dac }: { n: TenHinh; s?: number; c?: string; w?: number; dac?: boolean }) => (
  <Svg width={s} height={s} viewBox="0 0 24 24"><Path d={HINH[n]} stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill={dac ? c : 'none'} /></Svg>
);
export const VongTua = ({ n, toi, s = 56 }: { n: number; toi?: boolean; s?: number }) => (
  <Svg width={s} height={s} viewBox="0 0 48 48">
    <Path d={toi ? 'M24 8a16 16 0 1015 10.500' : 'M24 8a16 16 0 11-15 10.500'} stroke="#fff" strokeWidth={2.8} fill="none" strokeLinecap="round" />
    <Path d={toi ? 'M24 3l6 5-6 5' : 'M24 3l-6 5 6 5'} stroke="#fff" strokeWidth={2.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <ChuSvg x={24} y={29} textAnchor="middle" fill="#fff" fontSize={14} fontWeight="700">{String(n)}</ChuSvg>
  </Svg>
);

export const VeLai = ({ ten, onPress }: { ten: string; onPress: () => void }) => (
  <Press label={`Về ${ten}`} onPress={onPress} style={st.ve}>
    <Hinh n="prev" s={17} c="rgba(255,255,255,0.5)" w={2.4} />
    <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 17, fontWeight: '600' }}>{ten}</Text>
  </Press>
);

export const Vien = ({ children, on, onPress, label, style }: { children: ReactNode; on?: boolean; onPress: () => void; label?: string; style?: object }) => (
  <Press label={label} onPress={onPress} style={[st.vien, on && { backgroundColor: CAM }, style]}>
    {typeof children === 'string' ? <Text style={{ fontSize: 16, fontWeight: '600', color: on ? DEN : '#eceef0' }}>{children}</Text> : children}
  </Press>
);

export const Nhan = ({ children }: { children: string }) => <Text style={st.nhan}>{children}</Text>;
export const Nhom = ({ children }: { children: ReactNode }) => <View style={st.nhom}>{children}</View>;
export const Hang = ({ ten, phu, gt, onPress, cuoi, bat, onBat }: { ten: string; phu?: string; gt?: string; onPress?: () => void; cuoi?: boolean; bat?: boolean; onBat?: (v: boolean) => void }) => {
  const than = (
    <>
      <View style={{ flex: 1, paddingVertical: 8 }}>
        <Text style={{ fontSize: 18 }}>{ten}</Text>
        {!!phu && <Text style={{ fontSize: 15, color: C.grey, marginTop: 2 }}>{phu}</Text>}
      </View>
      {onBat ? (
        <Switch value={!!bat} onValueChange={onBat} trackColor={{ true: CAM, false: '#34363a' }} thumbColor="#fff" ios_backgroundColor="#34363a" accessibilityLabel={ten} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ fontSize: 17, color: C.grey }}>{gt}</Text>
          <Hinh n="next" s={14} c={C.dim} w={2.6} />
        </View>
      )}
    </>
  );
  const s = [st.hang, !cuoi && { borderBottomWidth: 1, borderBottomColor: C.line }];
  return onPress ? <Press label={ten} onPress={onPress} style={s}>{than}</Press> : <View style={s}>{than}</View>;
};

/** Thanh kéo 0..1. `onKeo` chạy liên tục khi kéo, `onTha` khi nhả tay. */
export function ThanhKeo({ v, onKeo, onTha, onBat, mau = CAM, nen = '#2f3135', nut = 22, mauNut = '#fff', cao = 44, label }: { v: number; onKeo?: (v: number) => void; onTha?: (v: number) => void; onBat?: () => void; mau?: string; nen?: string; nut?: number; mauNut?: string; cao?: number; label?: string }) {
  const [rong, setRong] = useState(0);
  const [keo, setKeo] = useState<number | null>(null);
  const r = useRef({ rong: 0, dau: 0, onKeo, onTha, onBat });
  r.current = { ...r.current, onKeo, onTha, onBat };
  const pan = useMemo(() => {
    const tinh = (x: number) => Math.min(1, Math.max(0, x / Math.max(1, r.current.rong)));
    let cuoi = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        r.current.dau = e.nativeEvent.locationX;
        cuoi = tinh(r.current.dau);
        r.current.onBat?.();
        setKeo(cuoi);
        r.current.onKeo?.(cuoi);
      },
      onPanResponderMove: (_, g) => {
        cuoi = tinh(r.current.dau + g.dx);
        setKeo(cuoi);
        r.current.onKeo?.(cuoi);
      },
      onPanResponderRelease: () => {
        setKeo(null);
        r.current.onTha?.(cuoi);
      },
      onPanResponderTerminate: () => {
        setKeo(null);
        r.current.onTha?.(cuoi);
      },
    });
  }, []);
  const x = (keo ?? Math.min(1, Math.max(0, v || 0))) * rong;
  return (
    <View
      accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round((rong ? x / rong : v) * 100) }}
      style={{ flex: 1, height: cao, justifyContent: 'center' }} onLayout={(e) => { r.current.rong = e.nativeEvent.layout.width; setRong(e.nativeEvent.layout.width); }} {...pan.panHandlers}>
      <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: nen }}><View style={{ height: 4, borderRadius: 2, width: x, backgroundColor: mau }} /></View>
      <View pointerEvents="none" style={{ position: 'absolute', left: x - nut / 2, width: nut, height: nut, borderRadius: nut / 2, backgroundColor: mauNut }} />
    </View>
  );
}

const st = StyleSheet.create({
  ve: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: 3, paddingRight: 8 },
  vien: { minHeight: 38, borderRadius: 20, paddingHorizontal: 15, backgroundColor: '#1c1d20', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  nhan: { marginTop: 18, marginBottom: 7, marginHorizontal: 20, fontSize: 15, fontWeight: '600', color: C.grey },
  nhom: { marginHorizontal: 16, borderRadius: 16, backgroundColor: '#111214', overflow: 'hidden' },
  hang: { minHeight: 56, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
