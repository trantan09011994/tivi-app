import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { hhmm, Program, vnDay } from './api';
import { Channel, CHANNELS, GROUPS, hasEpg, hasStream } from './channels';
import { useEngine } from './engine';
import { Logo, Press, Text } from './ui';

export type Day = Record<string, Program[]> | 'lỗi';
const DAYS = ['Hôm qua', 'Hôm nay', 'Ngày mai'];
const GREY = '#aeb6c4';

const useSlide = (to: number, ms = 280) => {
  const v = useRef(new Animated.Value(to)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: to, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [to]);
  return v;
};

// Ánh nền theo màu kênh, mờ chéo khi đổi kênh.
export function Glow({ color }: { color: string }) {
  const [c, setC] = useState({ a: color, b: color });
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    setC((x) => ({ a: x.b, b: color }));
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 450, useNativeDriver: true }).start();
  }, [color]);
  const layer = (k: string) => <LinearGradient colors={[`${k}55`, `${k}22`, `${k}00`]} style={{ height: 520 }} />;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[st.glow, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>{layer(c.a)}</Animated.View>
      <Animated.View style={[st.glow, { opacity: v }]}>{layer(c.b)}</Animated.View>
    </View>
  );
}

export function Info({ ch, cur, next, now }: { ch: Channel; cur?: Program; next?: Program; now: number }) {
  const pct = cur ? Math.min(100, Math.max(0, ((now - cur.from) / (cur.to - cur.from)) * 100)) : 0;
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Logo ch={ch} size={50} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: GREY }}>{ch.name}</Text>
          <Text style={{ fontSize: 17, fontWeight: '800' }} numberOfLines={1}>{cur?.title ?? (hasStream(ch) ? 'Đang phát trực tiếp' : 'Xem trên trang của đài')}</Text>
        </View>
        {ch.group === 'VTV' && (
          // Link chính thức của TV360: có cài app thì iPhone mở app, không thì mở trang web.
          <Press onPress={() => void Linking.openURL('https://tv360.vn/tv').catch(() => {})} style={st.tv360}>
            <Text style={{ fontSize: 12, fontWeight: '700' }}>Xem trên TV360</Text>
          </Press>
        )}
      </View>
      {cur && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={st.time}>{hhmm(cur.from)}</Text>
          <View style={st.bar}><View style={{ width: `${pct}%`, height: 4, borderRadius: 2, backgroundColor: ch.c[0] }} /></View>
          <Text style={st.time}>{hhmm(cur.to)}</Text>
        </View>
      )}
      {next && <Text style={{ fontSize: 13, color: GREY }} numberOfLines={1}>Tiếp theo {hhmm(next.from)} · {next.title}</Text>}
    </View>
  );
}

export function Tabs({ tab, setTab, W }: { tab: number; setTab: (n: number) => void; W: number }) {
  const v = useSlide(tab);
  const w = (W - 32 - 6) / 2;
  return (
    <View style={st.tabs}>
      <Animated.View style={[st.thumb, { width: w, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }] }]} />
      {['Kênh', 'Lịch chiếu'].map((t, i) => (
        <Press key={t} onPress={() => setTab(i)} style={{ width: w, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: tab === i ? '#fff' : '#9aa3b2' }}>{t}</Text>
        </Press>
      ))}
    </View>
  );
}

export function Pages({ tab, W, children }: { tab: number; W: number; children: ReactNode[] }) {
  const v = useSlide(tab);
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={{ flex: 1, flexDirection: 'row', width: W * 2, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -W] }) }] }}>
        {children.map((c, i) => <View key={i} style={{ width: W }}>{c}</View>)}
      </Animated.View>
    </View>
  );
}

type GridProps = { W: number; bottom: number; active: Channel; quality: Record<string, string>; onAir: (c: Channel) => { cur?: Program }; pick: (c: Channel) => void };
export function Grid({ W, bottom, active, quality, onAir, pick }: GridProps) {
  const w = (W - 32 - 10) / 2;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}>
      {GROUPS.map(([g, name]) => (
        <View key={g}>
          <Text style={st.h}>{name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {CHANNELS.filter((c) => c.group === g).map((c) => {
              const on = c.id === active.id;
              const q = hasStream(c) ? quality[c.id] : 'Trang đài';
              return (
                <Press key={c.id} label={c.name} onPress={() => pick(c)} style={[st.cell, { width: w }, on && { borderColor: c.c[0], backgroundColor: '#1d222d' }]}>
                  <Logo ch={c} size={46} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text style={{ fontSize: 15, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{c.name}</Text>
                      {on && <View style={st.dot} />}
                    </View>
                    <Text style={{ fontSize: 12, color: GREY }} numberOfLines={1}>{onAir(c).cur?.title ?? 'Trực tiếp'}</Text>
                    {!!q && <Text style={st.q}>{q}</Text>}
                  </View>
                </Press>
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const ROW = 58;
export function Schedule({ epg, load, active, now, bottom }: { epg: Record<string, Day>; load: (d: string) => void; active: Channel; now: number; bottom: number }) {
  const [ch, setCh] = useState(active);
  const [off, setOff] = useState(0);
  const ref = useRef<ScrollViewInstance>(null);
  const day = vnDay(off);
  const data = epg[day];
  const list = data && data !== 'lỗi' ? data[ch.id] ?? [] : [];
  const cur = list.findIndex((p) => p.from <= now && now < p.to);
  useEffect(() => setCh(active), [active]);
  useEffect(() => {
    if (!data) load(day);
  }, [day, !data]);
  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ y: Math.max(0, (cur - 1) * ROW), animated: false }), 50);
    return () => clearTimeout(t);
  }, [ch, day, list.length]);
  const note = !hasEpg(ch) ? 'App chưa lấy được lịch của kênh này.' : !data ? 'Đang tải lịch…' : data === 'lỗi' ? 'Chưa tải được lịch.' : 'Đài chưa đăng lịch ngày này.';
  return (
    <View style={{ flex: 1 }}>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {CHANNELS.map((c) => (
            <Press key={c.id} onPress={() => setCh(c)} style={[st.chip, c.id === ch.id && { backgroundColor: c.c[1] }]}><Text style={st.chipT}>{c.name}</Text></Press>
          ))}
        </ScrollView>
        <View style={[st.chips, { flexDirection: 'row', paddingTop: 8 }]}>
          {DAYS.map((d, i) => (
            <Press key={d} onPress={() => setOff(i - 1)} style={[st.chip, { flex: 1 }, off === i - 1 && { backgroundColor: '#3a4252' }]}><Text style={st.chipT}>{d}</Text></Press>
          ))}
        </View>
      </View>
      <ScrollView ref={ref} style={{ marginTop: 10 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}>
        {!list.length && (
          <View style={{ alignItems: 'center', gap: 12, paddingTop: 30 }}>
            <Text style={{ color: GREY, fontSize: 14 }}>{note}</Text>
            {data === 'lỗi' && hasEpg(ch) && <Press onPress={() => load(day)} style={st.btn}><Text style={{ fontWeight: '700' }}>Tải lại</Text></Press>}
          </View>
        )}
        {list.map((p, i) => (
          <View key={i} style={[st.row, i === cur && { backgroundColor: `${ch.c[1]}66` }, p.to <= now && { opacity: 0.45 }]}>
            <Text style={{ width: 48, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{hhmm(p.from)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{p.title}</Text>
              {!!p.sub && <Text style={{ fontSize: 12, color: GREY }} numberOfLines={1}>{p.sub}</Text>}
            </View>
            {i === cur && <View style={st.live}><Text style={{ fontSize: 10, fontWeight: '800' }}>ĐANG CHIẾU</Text></View>}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function Sheet({ open, close, e, wide, bottom }: { open: boolean; close: () => void; e: ReturnType<typeof useEngine>; wide: boolean; bottom: number }) {
  const v = useSlide(open ? 1 : 0, 260);
  return (
    <View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 20, justifyContent: 'flex-end', alignItems: 'center' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: v }]}>
        <Pressable accessibilityLabel="Đóng" style={{ flex: 1 }} onPress={close} />
      </Animated.View>
      <Animated.View style={[st.sheet, { width: wide ? 440 : '100%', paddingBottom: bottom + 14, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [460, 0] }) }] }]}>
        <Text style={{ fontSize: 17, fontWeight: '800', marginBottom: 6 }}>Nguồn phát {e.ch.name}</Text>
        {!e.sources.length && <Text style={{ color: GREY, paddingVertical: 12 }}>Đang tìm nguồn…</Text>}
        {e.sources.map((s, i) => {
          const on = i === e.idx && e.phase === 'ok';
          const h = e.health[i];
          const pick = () => {
            close();
            if (!on) e.tune(e.ch, { pick: i });
          };
          return (
            <Press key={i} onPress={pick} style={[st.src, on && { backgroundColor: '#2c3444' }]}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: on || h ? '#41d67c' : h === false ? '#ff4d5a' : '#5b6474' }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700' }}>Nguồn {i + 1}{on ? ' · đang xem' : ''}</Text>
                <Text style={{ fontSize: 12, color: GREY }} numberOfLines={1}>{s.host}</Text>
              </View>
              <Text style={[st.q, { alignSelf: 'center' }]}>{s.q}</Text>
            </Press>
          );
        })}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  glow: { position: 'absolute', left: 0, right: 0, top: 0 },
  btn: { paddingHorizontal: 18, height: 42, borderRadius: 21, backgroundColor: '#2c3444', alignItems: 'center', justifyContent: 'center' },
  tv360: { paddingHorizontal: 10, height: 30, borderRadius: 15, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  time: { fontSize: 12, color: GREY, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  tabs: { flexDirection: 'row', height: 42, padding: 3, marginHorizontal: 16, marginTop: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)' },
  thumb: { position: 'absolute', left: 3, top: 3, bottom: 3, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.18)' },
  h: { fontSize: 14, fontWeight: '700', color: GREY, marginTop: 16, marginBottom: 8 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 16, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: '#151922' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ff3b4a' },
  q: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '700', color: '#cfd6e2', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
  chips: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#181d27' },
  chipT: { fontSize: 13, fontWeight: '700' },
  row: { height: ROW - 4, marginBottom: 4, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  live: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: '#e5263a' },
  sheet: { padding: 16, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#171c26' },
  src: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14 },
});
