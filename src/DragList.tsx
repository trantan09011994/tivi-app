import { ReactNode, RefObject, useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, ScrollViewInstance, View } from 'react-native';
import { Icon, tap } from './ui';

// Chỗ cuộn bao quanh danh sách, để kéo tới mép thì tự cuộn tiếp.
export type Scroller = { ref: RefObject<ScrollViewInstance | null>; y: number; top: number; height: number; max: number; lock: (on: boolean) => void };
type Props = { ids: string[]; h: number; row: (id: string) => ReactNode; name: (id: string) => string; onChange: (ids: string[]) => void; scroller: RefObject<Scroller> };

// Danh sách kéo tay nắm bên phải để đổi chỗ; các dòng khác trượt nhường chỗ.
export function DragList({ ids, h, row, name, onChange, scroller }: Props) {
  const order = useRef(ids);
  const ys = useRef<Record<string, Animated.Value>>({}).current;
  const [held, setHeld] = useState('');
  const slide = (id: string, to: number) => Animated.timing(ys[id], { toValue: to, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  ids.forEach((id, i) => (ys[id] ??= new Animated.Value(i * h)));
  const key = ids.join();
  useEffect(() => {
    if (held) return;
    order.current = ids;
    ids.forEach((id, i) => slide(id, i * h));
  }, [key, held]);

  const drag = useRef({ id: '', from: 0, y0: 0, s0: 0, finger: 0, timer: undefined as ReturnType<typeof setInterval> | undefined }).current;
  const move = () => {
    const s = scroller.current;
    const last = order.current.length - 1;
    const y = Math.max(-6, Math.min(last * h + 6, drag.from + drag.finger - drag.y0 + s.y - drag.s0));
    ys[drag.id].setValue(y);
    const at = order.current.indexOf(drag.id);
    const to = Math.max(0, Math.min(last, Math.round(y / h)));
    if (to === at) return;
    const next = order.current.filter((x) => x !== drag.id);
    next.splice(to, 0, drag.id);
    order.current = next;
    next.forEach((id, i) => id !== drag.id && slide(id, i * h));
    tap();
  };
  const grab = (id: string, y0: number) => {
    const s = scroller.current;
    Object.assign(drag, { id, from: order.current.indexOf(id) * h, y0, finger: y0, s0: s.y });
    setHeld(id);
    s.lock(true);
    tap();
    clearInterval(drag.timer);
    drag.timer = setInterval(() => {
      const up = s.top + 44 - drag.finger;
      const down = drag.finger - (s.top + s.height - 44);
      const by = up > 0 ? -Math.min(14, 3 + up / 4) : down > 0 ? Math.min(14, 3 + down / 4) : 0;
      const y = Math.max(0, Math.min(s.max, s.y + by));
      if (!by || y === s.y) return;
      s.y = y;
      s.ref.current?.scrollTo({ y, animated: false });
      move();
    }, 16);
  };
  const drop = () => {
    if (!drag.id) return;
    clearInterval(drag.timer);
    slide(drag.id, order.current.indexOf(drag.id) * h);
    drag.id = '';
    scroller.current.lock(false);
    changed.current(order.current);
    setHeld('');
  };
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => () => clearInterval(drag.timer), []);

  const fn = useRef({ grab, move, drop });
  fn.current = { grab, move, drop };
  const pans = useRef<Record<string, ReturnType<typeof PanResponder.create>>>({}).current;
  const pan = (id: string) =>
    (pans[id] ??= PanResponder.create({
      onStartShouldSetPanResponder: () => !drag.id,
      onMoveShouldSetPanResponder: () => !drag.id,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, g) => fn.current.grab(id, g.y0),
      onPanResponderMove: (_, g) => {
        drag.finger = g.moveY;
        fn.current.move();
      },
      onPanResponderRelease: () => fn.current.drop(),
      onPanResponderTerminate: () => fn.current.drop(),
    })).panHandlers;

  return (
    <View style={{ height: ids.length * h }}>
      {ids.map((id) => (
        <Animated.View key={id} style={{ position: 'absolute', left: 0, right: 0, height: h, flexDirection: 'row', alignItems: 'center', borderRadius: 12, zIndex: held === id ? 2 : 1, backgroundColor: held === id ? '#2c3444' : 'transparent', transform: [{ translateY: ys[id] }] }}>
          <View style={{ flex: 1 }}>{row(id)}</View>
          <View accessibilityLabel={`Kéo ${name(id)}`} {...pan(id)} style={{ width: 52, height: h, alignItems: 'center', justifyContent: 'center', opacity: 0.7 }}>
            <Icon name="grip" size={20} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}
