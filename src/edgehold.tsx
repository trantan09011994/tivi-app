import { ReactNode, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { tap } from './ui';
import { edgeIntent } from './edgeintent';

// 4.2: một cử chỉ chung cho hai chiều Tivi ↔ Trình duyệt (cùng hình, cùng 1 giây, cùng rung).
const BLUE = '#0a84ff';
// 4.1: kéo từ mép trái hiện nút tròn có hình tivi đi theo ngón tay, vòng sáng đầy dần trong 1 giây
// (rung nhẹ khi đầy). Đầy rồi thả tay thì về Tivi; thả sớm thì như Safari: còn trang để lùi thì lùi, hết trang thì thôi.
const ACircle = Animated.createAnimatedComponent(Circle);
const RING = 2 * Math.PI * 22;
// 4.5: giữ 0,8 giây (trước 1 giây) cho cả hai chiều.
const HOLD = 800;
// 4.3: `side` = mép nào: Trình duyệt về Tivi kéo từ mép trái, Tivi sang Trình duyệt kéo từ mép phải.
export function EdgeHold({ top, bottom, icon, canBack = false, onPageBack, onDone, side = 'left', z = 4, w = 26 }: { w?: number; z?: number; top: number; bottom: number; icon: ReactNode; canBack?: boolean; onPageBack?: () => void; onDone: () => void; side?: 'left' | 'right' }) {
  const sgn: 1 | -1 = side === 'left' ? 1 : -1;
  const x = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(0)).current;
  const [y, setY] = useState(0);
  const [on, setOn] = useState(false);
  const st0 = useRef({ full: false, no: false, t: null as ReturnType<typeof setTimeout> | null });
  const fns = useRef({ canBack, onPageBack, onDone });
  fns.current = { canBack, onPageBack, onDone };
  const end = () => {
    if (st0.current.t) clearTimeout(st0.current.t);
    st0.current.t = null;
    fill.stopAnimation();
    Animated.parallel([
      // 4.3: nút tròn bật về mép như lò xo (kiểu iOS) thay vì trượt đều.
      Animated.spring(x, { toValue: 0, damping: 18, stiffness: 260, mass: 1, useNativeDriver: false }),
      Animated.timing(fill, { toValue: 0, duration: 180, useNativeDriver: false }),
    ]).start(() => setOn(false));
  };
  const pan = useRef(
    PanResponder.create({
      // 4.4.2: chỉ nhận khi ĐÚNG ý vuốt mép: ngón bắt đầu trong dải mép, đi vào trong theo chiều ngang ≥ 12pt và ngang
      // gấp đôi dọc. Đi dọc quá 10pt trước đó (đang cuộn) thì bỏ hẳn cú chạm này, nút tròn không bao giờ hiện.
      onStartShouldSetPanResponder: () => {
        st0.current.no = false;
        return false;
      },
      onMoveShouldSetPanResponder: (_e, g) => edgeIntent(st0.current, g.dx, g.dy, sgn),
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        st0.current.full = false;
        setY(e.nativeEvent.pageY);
        setOn(true);
        x.setValue(0);
        fill.setValue(0);
        Animated.timing(fill, { toValue: 1, duration: HOLD, easing: Easing.linear, useNativeDriver: false }).start();
        st0.current.t = setTimeout(() => {
          st0.current.full = true;
          tap();
        }, HOLD);
      },
      onPanResponderMove: (e, g) => {
        { const d = g.dx * sgn - 12; x.setValue(d < 90 ? Math.max(0, d) : 90 + (d - 90) * 0.25); }
        setY(e.nativeEvent.pageY);
      },
      onPanResponderRelease: (_e, g) => {
        const full = st0.current.full;
        end();
        if (full) fns.current.onDone();
        else if (g.dx * sgn > 60 && fns.current.canBack) fns.current.onPageBack?.();
      },
      onPanResponderTerminate: end,
    }),
  ).current;
  return (
    <>
      <View style={{ position: 'absolute', [side]: 0, top, bottom, width: w, zIndex: z }} {...pan.panHandlers} />
      {on && (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', zIndex: Math.max(30, z + 1), [side]: -40, top: y - 28, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x.interpolate({ inputRange: [0, 90, 200], outputRange: [20 * sgn, 76 * sgn, 86 * sgn] }) }, { scale: fill.interpolate({ inputRange: [0, 0.97, 1], outputRange: [0.9, 1, 1.12] }) }] }}>
          <View style={{ position: 'absolute', width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }} />
          <Svg width={56} height={56} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <ACircle cx={28} cy={28} r={22} stroke={BLUE} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeDasharray={`${RING} ${RING}`} strokeDashoffset={fill.interpolate({ inputRange: [0, 1], outputRange: [RING, 0] })} />
          </Svg>
          {icon}
        </Animated.View>
      )}
    </>
  );
}

