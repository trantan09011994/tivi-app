import { useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, EdgeBack, TiviBack } from '../apps/kit';
import { Icon, Press, tap, Text } from '../ui';
import { dayName, holidays, lunar, monthName, yearName } from './lunar';
import { G, useGlass } from '../glass';

// Lịch Việt: thẻ ngày lớn ở trên (dương lịch, âm lịch, Can Chi, ngày lễ), dưới là lịch tháng
// giống widget. Chạm một ngày để xem ngày đó; vuốt ngang lịch hoặc bấm mũi tên để đổi tháng.
const THU = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const HEAD = ['HAI', 'BA', 'TƯ', 'NĂM', 'SÁU', 'BẢY', 'C.N'];
type D = { d: number; m: number; y: number };

// Ngày theo giờ Việt Nam, không phụ thuộc múi giờ của máy.
const vnToday = (): D => {
  const t = new Date(Date.now() + 7 * 3600e3);
  return { d: t.getUTCDate(), m: t.getUTCMonth() + 1, y: t.getUTCFullYear() };
};
const OUT = '#6b6f74';
const same = (a: D, b: D) => a.d === b.d && a.m === b.m && a.y === b.y;
const wd = (x: D) => new Date(Date.UTC(x.y, x.m - 1, x.d)).getUTCDay();
const shift = (y: number, m: number, k: number) => {
  const t = new Date(Date.UTC(y, m - 1 + k, 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
};

function cells(y: number, m: number) {
  const first = (wd({ d: 1, m, y }) + 6) % 7; // thứ hai đứng đầu hàng
  const out: (D & { inMonth: boolean })[] = [];
  for (let i = 0; i < 42; i++) {
    const t = new Date(Date.UTC(y, m - 1, 1 - first + i));
    out.push({ d: t.getUTCDate(), m: t.getUTCMonth() + 1, y: t.getUTCFullYear(), inMonth: t.getUTCMonth() + 1 === m });
  }
  // Tháng chỉ cần 5 hàng thì bỏ hàng cuối cho gọn.
  return out[35].inMonth ? out : out.slice(0, 35);
}

export function LichViet({ onBack }: { onBack: () => void }) {
  const glass = useGlass();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const today = useMemo(vnToday, []);
  const [sel, setSel] = useState<D>(today);
  const [view, setView] = useState({ y: today.y, m: today.m });
  const slide = useRef(new Animated.Value(0)).current;

  const go = (k: number) => {
    tap();
    slide.setValue(k * 40);
    setView((v) => shift(v.y, v.m, k));
    Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  const goRef = useRef(go);
  goRef.current = go;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -50) goRef.current(1);
        else if (g.dx > 50) goRef.current(-1);
      },
    }),
  ).current;
  const backToday = () => {
    tap();
    setSel(today);
    setView({ y: today.y, m: today.m });
  };

  const l = lunar(sel.d, sel.m, sel.y);
  const fest = holidays(sel.d, sel.m, sel.y);
  const isToday = same(sel, today);
  const list = cells(view.y, view.m);
  const cell = Math.floor((width - 32) / 7);
  const monthFests = list.filter((c) => c.inMonth).flatMap((c) => holidays(c.d, c.m, c.y).map((h) => ({ c, h })));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={st.top}>
        <TiviBack onBack={onBack} />
        <Text style={st.title}>Lịch Việt</Text>
        {!isToday || view.y !== today.y || view.m !== today.m ? (
          <Press label="Về hôm nay" onPress={backToday} style={[st.pill, glass && G.pill]}><Text style={{ fontSize: 13, fontWeight: '700', color: C.accent }}>Hôm nay</Text></Press>
        ) : <View style={{ width: 44 }} />}
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
        {/* Thẻ ngày lớn */}
        <View style={[st.card, glass && G.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1.1, alignItems: 'center' }}>
              <Text style={st.small}>{`Tháng ${sel.m}, ${sel.y}`}</Text>
              <Text style={[st.big, wd(sel) === 0 || wd(sel) === 6 ? { color: C.red } : null]}>{sel.d}</Text>
              <Text style={st.wday}>{THU[wd(sel)]}</Text>
            </View>
            <View style={st.split} />
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={st.small}>Âm lịch</Text>
              <Text style={st.lbig}>{l.day}</Text>
              <Text style={st.wday}>{`Tháng ${l.month}${l.leap ? ' nhuận' : ''}`}</Text>
              <Text style={[st.small, { marginTop: 2 }]}>{`Năm ${yearName(l.year)}`}</Text>
            </View>
          </View>
          <View style={st.can}>
            <Text style={st.canT}>{`Ngày ${dayName(sel.d, sel.m, sel.y)}`}</Text>
            <Text style={st.dot}>·</Text>
            <Text style={st.canT}>{`Tháng ${monthName(l.month, l.year)}`}</Text>
          </View>
          {fest.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
              {fest.map((h) => <View key={h} style={st.chip}><Text style={st.chipT}>{h}</Text></View>)}
            </View>
          )}
          {isToday && <Text style={[st.small, { textAlign: 'center', color: C.accent }]}>Hôm nay</Text>}
        </View>

        {/* Lịch tháng */}
        <View style={[st.card, glass && G.card, { paddingHorizontal: 0, paddingTop: 10 }]} {...pan.panHandlers}>
          <View style={st.mhead}>
            <Press label="Tháng trước" onPress={() => go(-1)} style={st.arrow}><Icon name="prev" size={18} /></Press>
            <Text style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600' }}>{`Tháng ${view.m}, ${view.y}`}</Text>
            <Press label="Tháng sau" onPress={() => go(1)} style={st.arrow}><Icon name="next" size={18} /></Press>
          </View>
          <Animated.View style={{ transform: [{ translateX: slide }] }}>
            <View style={{ flexDirection: 'row', paddingHorizontal: (width - 32 - cell * 7) / 2 }}>
              {HEAD.map((h) => <Text key={h} style={[st.hd, { width: cell }]}>{h}</Text>)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: (width - 32 - cell * 7) / 2 }}>
              {list.map((c) => {
                const cl = lunar(c.d, c.m, c.y);
                const end = wd(c) === 0 || wd(c) === 6;
                const on = same(c, sel);
                const now = same(c, today);
                const fest1 = holidays(c.d, c.m, c.y).length > 0;
                return (
                  <Press key={`${c.y}-${c.m}-${c.d}`} label={`${c.d} tháng ${c.m}, âm lịch ${cl.day} tháng ${cl.month}`} onPress={() => (setSel(c), !c.inMonth && setView({ y: c.y, m: c.m }))} style={{ width: cell, height: cell + 6, padding: 1.5 }}>
                    <View style={[st.cell, on && !now && { backgroundColor: '#1c1f23' }, now && { backgroundColor: '#0d2a4a', borderColor: '#4a99ff' }]}>
                      <Text style={[st.num, { color: !c.inMonth ? OUT : end ? C.red : C.text }]}>{c.d}</Text>
                      {/* Âm lịch chỉ ghi ngày; mùng 1 âm lịch hoặc ngày 1 dương lịch thì ghi cả tháng (như lịch Việt quen xem). */}
                      <Text style={[st.lun, { color: !c.inMonth ? OUT : end ? 'rgba(229,83,75,0.85)' : 'rgba(255,255,255,0.62)' }]}>{cl.day === 1 || c.d === 1 ? `${cl.day}/${cl.month}` : cl.day}</Text>
                      {fest1 && c.inMonth && <View style={st.fdot} />}
                    </View>
                  </Press>
                );
              })}
            </View>
          </Animated.View>
        </View>

        {monthFests.length > 0 && (
          <View style={[st.card, glass && G.card]}>
            <Text style={[st.small, { fontWeight: '700' }]}>{`Ngày lễ tháng ${view.m}`}</Text>
            {monthFests.map(({ c, h }) => {
              const cl = lunar(c.d, c.m, c.y);
              return (
                <Press key={`${c.d}-${h}`} label={h} onPress={() => setSel(c)} style={st.frow}>
                  <Text style={st.fday}>{c.d}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700' }} numberOfLines={1}>{h}</Text>
                    <Text style={st.small}>{`${THU[wd(c)]} · âm lịch ${cl.day}/${cl.month}`}</Text>
                  </View>
                </Press>
              );
            })}
          </View>
        )}
      </ScrollView>
      <EdgeBack onBack={onBack} />
    </View>
  );
}

const st = StyleSheet.create({
  top: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  pill: { height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: '#14201b' },
  card: { borderRadius: 20, backgroundColor: C.card, padding: 16, gap: 12 },
  small: { fontSize: 13, color: C.grey },
  big: { fontSize: 76, lineHeight: 84, fontWeight: '800', color: C.text, fontVariant: ['tabular-nums'] },
  lbig: { fontSize: 46, lineHeight: 56, fontWeight: '800', color: C.accent, fontVariant: ['tabular-nums'] },
  wday: { fontSize: 16, fontWeight: '700' },
  split: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: 8, backgroundColor: '#2a2d31' },
  can: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2a2d31' },
  canT: { fontSize: 14, color: '#c4c8cc', fontWeight: '600' },
  dot: { color: C.dim },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: '#3a1d1b' },
  chipT: { fontSize: 13, fontWeight: '700', color: '#ff8a80' },
  mhead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, marginBottom: 6 },
  arrow: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  hd: { textAlign: 'center', fontSize: 12, fontWeight: '400', color: C.grey, marginBottom: 4 },
  cell: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  num: { fontSize: 21, lineHeight: 26, fontWeight: '600', fontVariant: ['tabular-nums'] },
  lun: { fontSize: 13, lineHeight: 16, marginTop: 1, fontWeight: '400', fontVariant: ['tabular-nums'] },
  fdot: { position: 'absolute', top: 5, right: 6, width: 5, height: 5, borderRadius: 3, backgroundColor: C.red },
  frow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  fday: { width: 40, textAlign: 'center', fontSize: 22, fontWeight: '800', color: C.red },
});
