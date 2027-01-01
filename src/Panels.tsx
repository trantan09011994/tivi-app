import { LinearGradient } from 'expo-linear-gradient';
import { memo, ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { chosen, forget, hhmm, Program, vnDay } from './api';
import { Area, AREAS, byId, Channel, GROUPS, hasEpg, hasStream, is1080, isFast, isReplay, tv360Url } from './channels';
import { retry360, useEngine } from './engine';
import { htvTu, prefs, setPrefs, thvlTu, useChannels, usePrefs } from './prefs';
import { G, Sheen, useGlass } from './glass';
import { useVtvgo } from './vtvgo';
import { useYtTitle } from './yt';
import { canRecord } from './rec/store';
import { RecButton, RecSheet } from './rec/ui';
import { HOLD, Icon, Logo, Marquee, Press, tap, Text, thud } from './ui';

export type Day = Record<string, Program[]> | 'lỗi';
const DAYS = ['Hôm qua', 'Hôm nay', 'Ngày mai'];
const GREY = '#8a8f94';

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

export const Info = memo(function Info({ ch, cur, next, now, onRec, muted, onMute, onFull, onList, res, onExit }: { ch: Channel; cur?: Program; next?: Program; now: number; onRec: () => void; muted?: boolean; onMute?: () => void; onFull?: () => void; onList?: () => void; res?: number; onExit?: () => void }) {
  const glass = useGlass();
  const ytName = useYtTitle(ch);
  const pct = cur ? Math.min(100, Math.max(0, ((now - cur.from) / (cur.to - cur.from)) * 100)) : 0;
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {/* 4.8.0 anh: phim (TV360…): bỏ ô logo và dòng "TV360 · 1080p", chỉ còn tên, Tập, loa. Thoát là nút ✕ trong khung phát. */}
        {!ch.site && <Logo ch={ch} size={46} />}
        <View style={{ flex: 1 }}>
          {!ch.site && <Text style={{ fontSize: 13, fontWeight: '700', color: GREY }} numberOfLines={1}>{ch.yt && res ? `${ch.tag} · ${res}p` : isReplay(ch) ? ch.tag : ch.name}</Text>}
          {/* 4.7.7: tên phim (TV360…) dài thì xuống 2 dòng, không chạy chữ (đang chạy thì bị cắt mất đầu) */}
          {ch.site ? <Text style={{ fontSize: 15, fontWeight: '800', lineHeight: 19 }} numberOfLines={2}>{ytName}</Text>
            : <Marquee text={isReplay(ch) ? ytName : cur?.title ?? (hasStream(ch) ? 'Đang phát trực tiếp' : 'Xem trên trang của đài')} style={{ fontSize: 17, fontWeight: '800' }} />}
        </View>
        {ch.yt ? (
          <>
            {!!ch.site && <Press label="Chọn tập" onPress={onList!} style={glass ? [st.rec, G.btn] : st.rec}><Text style={{ fontSize: 14, fontWeight: '800' }}>Tập</Text></Press>}
            <Press label={muted ? 'Bật tiếng' : 'Tắt tiếng'} onPress={onMute!} style={glass ? [st.rec, G.btn] : st.rec}><Icon name={muted ? 'mute' : 'sound'} size={20} /></Press>
            {/* 4.7.4: Thoát về kênh tivi vừa xem, khỏi phải bấm kênh. Toàn màn hình đã có trong lớp nút trên hình. */}
            {ch.site ? null : onExit ? (
              <Press label="Thoát về kênh tivi" onPress={() => (tap(), onExit())} style={[glass ? [st.rec, G.btn] : st.rec, st.exit]}><Text style={{ fontSize: 14, fontWeight: '800', color: '#ff6961' }}>✕ Thoát</Text></Press>
            ) : (
              <Press label="Toàn màn hình" onPress={onFull!} style={glass ? [st.rec, G.btn] : st.rec}><Icon name="full" size={20} /></Press>
            )}
          </>
        ) : (
          <RecButton ch={ch} ask={onRec} box={glass ? [st.rec, G.btn] : st.rec} />
        )}
      </View>
      {cur && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={st.time}>{hhmm(cur.from)}</Text>
          <View style={st.bar}><View style={{ width: `${pct}%`, height: 4, borderRadius: 2, backgroundColor: ch.c[0] }} /></View>
          <Text style={st.time}>{hhmm(cur.to)}</Text>
        </View>
      )}
      {next && <Marquee text={`Tiếp theo ${hhmm(next.from)} · ${next.title}`} style={{ fontSize: 13, color: GREY }} />}
    </View>
  );
});

// Bánh răng: chạm mở Cài đặt; giữ mở ngăn ứng dụng, giữ y như giữ ô kênh để xem 2 kênh
// (0,15 giây rung nhẹ và nền sáng dâng lên, đủ 0,45 giây rung rõ rồi mở).
function Gear({ onPress, onHold }: { onPress: () => void; onHold: () => void }) {
  const glass = useGlass();
  const v = useRef(new Animated.Value(0)).current;
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cài đặt"
      accessibilityHint="Giữ một chút để mở ngăn ứng dụng"
      accessibilityActions={[{ name: 'longpress', label: 'Mở ngăn ứng dụng' }]}
      onAccessibilityAction={() => onHold()}
      hitSlop={6}
      delayLongPress={HOLD}
      onPressIn={() => {
        clearTimeout(t.current);
        t.current = setTimeout(() => (tap(), Animated.timing(v, { toValue: 1, duration: HOLD - 150, easing: Easing.linear, useNativeDriver: false }).start()), 150);
      }}
      onPressOut={() => {
        clearTimeout(t.current);
        v.stopAnimation();
        v.setValue(0);
      }}
      onPress={() => (tap(), onPress())}
      onLongPress={() => (thud(), onHold())}
      style={({ pressed }) => [st.gear, glass && G.btn, { overflow: 'hidden' }, pressed && { opacity: 0.8 }]}>
      {glass && <Sheen r={13} />}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, right: 0, backgroundColor: '#6cc49b', opacity: 0.45, height: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      <View pointerEvents="none"><Icon name="gear" size={20} /></View>
    </Pressable>
  );
}

// 4.7.6: bỏ thẻ YouTube trên bản 15 Pro Max (bản 6s vẫn giữ).
// 4.8.0 anh: bỏ thẻ Phim/TV360 (cả VieON, WeTV, Vimeo): chỉ còn Kênh, VTVgo+, Lịch.
const TABS = ['Kênh', 'VTVgo+', 'Lịch'];
export const Tabs = memo(function Tabs({ tab, setTab, W, onGear, onApps, onBrowse }: { tab: number; setTab: (n: number) => void; W: number; onGear: () => void; onApps: () => void; onBrowse?: () => void }) {
  const v = useSlide(tab);
  // 4.12.9: giữ thẻ Kênh mở Duyệt nhanh (4.12.10: 0,5 giây); thẻ đầy dần màu xanh như nút bánh răng
  const fill = useRef(new Animated.Value(0)).current;
  const ft = useRef<ReturnType<typeof setTimeout>>(undefined);
  const w = (W - 32 - 6 - 50) / TABS.length;
  const glass = useGlass();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12 }}>
    <View style={[st.tabs, glass && G.btn]}>
      {glass && <Sheen r={13} />}
      <Animated.View style={[st.thumb, glass && G.thumb, { width: w, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }] }]} />
      {TABS.map((t, i) => (
        <Pressable
          key={t}
          accessibilityRole="button"
          accessibilityLabel={t}
          accessibilityHint={i === 0 && onBrowse ? 'Giữ để duyệt nhanh tất cả kênh' : undefined}
          hitSlop={6}
          delayLongPress={500}
          onPressIn={i === 0 && onBrowse ? () => {
            clearTimeout(ft.current);
            ft.current = setTimeout(() => Animated.timing(fill, { toValue: 1, duration: 350, easing: Easing.linear, useNativeDriver: false }).start(), 150);
          } : undefined}
          onPressOut={i === 0 && onBrowse ? () => {
            clearTimeout(ft.current);
            fill.stopAnimation();
            fill.setValue(0);
          } : undefined}
          onPress={() => (tap(), setTab(i))}
          onLongPress={i === 0 && onBrowse ? () => (thud(), setTab(0), onBrowse()) : undefined}
          style={({ pressed }) => [{ width: w, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 11 }, pressed && { opacity: 0.65, transform: [{ scale: 0.97 }] }]}>
          {i === 0 && onBrowse && <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#6cc49b', opacity: 0.45, width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />}
          {t === 'VTVgo+' ? (
            <Text style={{ fontSize: 14, fontWeight: '700', color: tab === i ? '#fff' : '#9aa3b2' }} numberOfLines={1}>VTVgo<Text style={{ fontSize: 14, fontWeight: '800', color: '#6cc49b' }}>+</Text></Text>
          ) : (
            <Text style={{ fontSize: 14, fontWeight: '700', color: tab === i ? '#fff' : '#9aa3b2' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{t}</Text>
          )}
        </Pressable>
      ))}
    </View>
    <Gear onPress={onGear} onHold={onApps} />
    </View>
  );
});

export function Pages({ tab, W, children }: { tab: number; W: number; children: ReactNode[] }) {
  const v = useSlide(tab);
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={{ flex: 1, flexDirection: 'row', width: W * children.length, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -W] }) }] }}>
        {children.map((c, i) => <View key={i} style={{ width: W }}>{c}</View>)}
      </Animated.View>
    </View>
  );
}

// Chỉ phần đang nằm trên màn hình mới chạy chữ.
function useWindow() {
  const [at, setAt] = useState(0);
  const onScroll = useRef((e: NativeSyntheticEvent<NativeScrollEvent>) => setAt(Math.round(e.nativeEvent.contentOffset.y / 160) * 160)).current;
  return { seen: (y: number) => y > at - 140 && y < at + 760, props: { onScroll, scrollEventThrottle: 120 } };
}

// Mỗi ô tự nhớ: đổi kênh hay sang chương trình mới thì chỉ ô liên quan vẽ lại.
// Giữ một chút (0,45 giây) lên một kênh khác: mở xem 2 kênh. Thanh dưới ô chạy dần cho biết sắp mở.
type CellProps = { c: Channel; w: number; logo: number; on: boolean; other: boolean; title: string; live: boolean; dim?: boolean; pick: (c: Channel) => void; hold?: (c: Channel) => void };
const Cell = memo(function Cell({ c, w, logo, on, other, title, live, dim, pick, hold }: CellProps) {
  const v = useRef(new Animated.Value(0)).current;
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const can = !!hold && !on;
  const glass = useGlass();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={c.name}
      accessibilityHint={can ? 'Giữ một chút để xem 2 kênh' : undefined}
      hitSlop={4}
      delayLongPress={HOLD}
      onPressIn={() => {
        if (!can) return;
        // Chạm nhanh thì thanh không hiện: chỉ chạy khi đã giữ quá 0,3 giây.
        clearTimeout(t.current);
        // Bắt đầu giữ: rung rất nhẹ một cái; đủ 0,45 giây mở 2 kênh thì rung rõ hơn.
        t.current = setTimeout(() => (tap(), Animated.timing(v, { toValue: 1, duration: HOLD - 150, easing: Easing.linear, useNativeDriver: false }).start()), 150);
      }}
      onPressOut={() => {
        clearTimeout(t.current);
        v.stopAnimation();
        v.setValue(0);
      }}
      onPress={() => {
        tap();
        pick(c);
      }}
      onLongPress={can ? () => (thud(), hold!(c)) : undefined}
      style={({ pressed }) => [st.cell, { width: w }, glass && G.faux, (on || other) && (glass ? (on ? G.on : { borderColor: 'rgba(255,255,255,0.3)' }) : { borderColor: on ? c.c[0] : '#4a4d52', backgroundColor: '#1c1d1f' }), dim && { opacity: 0.4 }, pressed && (glass ? { transform: [{ scale: 0.95 }] } : { opacity: 0.8 })]}>
      {can && <Animated.View pointerEvents="none" style={[st.hold, { backgroundColor: c.c[0], width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />}
      <Logo ch={c} size={logo} />
      {is1080(c) && (
        <View pointerEvents="none" style={st.fhd}>
          <Text style={st.fhdT} allowFontScaling={false}>1080p</Text>
        </View>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        {/* Logo đã ghi HTV/HTVC nên kênh có tên riêng chỉ cần phần tên. */}
        <Text style={{ fontSize: c.name.length > 9 ? 12.5 : 13.5, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{c.tag && c.tag !== 'ATV' ? c.name : typeof c.n === 'string' ? c.n : c.name.split(' B ')[0]}</Text>
        <Marquee text={title} on={live} style={st.prog} />
      </View>
    </Pressable>
  );
});

const CELL = 45; // cao một hàng kể cả khe (4.6.5: ô thấp đi 15%, 47 còn 40)
type GridProps = { W: number; bottom: number; active: Channel; other?: Channel; show: boolean; onAir: (c: Channel) => { cur?: Program }; pick: (c: Channel) => void; hold?: (c: Channel) => void };
export const Grid = memo(function Grid({ W, bottom, active, other, show, onAir, pick, hold }: GridProps) {
  const w = Math.floor((W - 16 - 10) / 3);
  const [area, setArea] = useState<Area | null>(null);
  const all = useChannels();
  const { groups, glass } = usePrefs();
  const vg = useVtvgo();
  const linked = !!vg.token && vg.exp > Date.now();
  const win = useWindow();
  let y = 0;
  return (
    <ScrollView {...win.props} contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: bottom + 24 }}>
      {groups.filter((g) => all.some((c) => c.group === g)).map((g) => {
        const list = all.filter((c) => c.group === g && (g !== 'DP' || !area || c.area === area));
        const top = y + (g === 'DP' ? 73 : 35);
        y = top + Math.ceil(list.length / 3) * CELL;
        return (
          <View key={g}>
            <Text style={st.h}>{GROUPS.find((x) => x[0] === g)![1]}</Text>
            {g === 'QT' && <Text style={st.tip2}>Phát bằng trang TV360 (tài khoản ở thẻ TV360)</Text>}
            {g === 'DP' && (
              <View style={{ flexDirection: 'row', gap: 7, marginBottom: 8, marginHorizontal: 4 }}>
                {[null, ...AREAS].map((a) => (
                  <Press key={a ?? 'all'} label={a ? `Miền ${a}` : 'Tất cả các miền'} onPress={() => setArea(a)} style={[st.chip, { flex: 1, height: 30, paddingHorizontal: 0 }, glass && G.pill, area === a && (glass ? G.sel : { backgroundColor: '#26282b' })]}>
                    <Text style={st.chipT}>{a ? `Miền ${a}` : 'Tất cả'}</Text>
                  </Press>
                ))}
              </View>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
              {list.map((c, i) => (
                <Cell key={c.id} c={c} w={w} logo={W < 400 ? 25 : 28} on={c.id === active.id} other={c.id === other?.id} title={c.acct && !linked ? 'Cần tài khoản VTVgo' : onAir(c).cur?.title ?? 'Trực tiếp'} live={show && win.seen(top + Math.floor(i / 3) * CELL)} dim={c.acct && !linked} pick={pick} hold={hold} />
              ))}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
});

const Chip = memo(function Chip({ c, on, set }: { c: Channel; on: boolean; set: (c: Channel) => void }) {
  const glass = useGlass();
  return <Press onPress={() => set(c)} style={[st.chip, glass && G.faux, glass && { borderRadius: 17 }, { flexDirection: 'row', gap: 7, paddingLeft: 5 }, on && { backgroundColor: c.c[1] }]}><Logo ch={c} size={24} /><Text style={st.chipT}>{c.name}</Text></Press>;
});
type RowProps = { p: Program; ch: Channel; on: boolean; past: boolean; live: boolean; onRec: (c: Channel, p: Program) => void; onReplay?: (c: Channel, p: Program) => void };
const Row = memo(function Row({ p, ch, on, past, live, onRec, onReplay }: RowProps) {
  // Đã phát xong và VTVgo cho xem lại (gói VTV GO PLUS: 8 ngày): nút Xem lại, hàng không mờ hẳn để còn bấm.
  const back = past && !!onReplay;
  const glass = useGlass();
  return (
    <View style={[st.row, glass && G.faux, glass && { borderRadius: 12 }, on && { backgroundColor: `${ch.c[1]}66` }, past && { opacity: back ? 0.8 : 0.45 }]}>
      <Text style={{ width: 48, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{hhmm(p.from)}</Text>
      <View style={{ flex: 1 }}>
        <Marquee text={p.title} on={live} style={{ fontSize: 15, fontWeight: '600' }} />
        {!!p.sub && <Marquee text={p.sub} on={live} style={{ fontSize: 12, color: GREY }} />}
      </View>
      {on && <View style={st.live}><Text style={{ fontSize: 10, fontWeight: '800' }}>ĐANG CHIẾU</Text></View>}
      {on && canRecord(ch) && <RecButton ch={ch} ask={() => onRec(ch, p)} box={{ padding: 4 }} />}
      {back && (
        <Press label={`Xem lại ${p.title}`} onPress={() => (tap(), onReplay!(ch, p))} style={[st.replay, glass && G.pill]}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#c8ccd0' }}>↺ Xem lại</Text>
        </Press>
      )}
    </View>
  );
});

const ROW = 58;
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
// Đã liên kết VTVgo: thêm 6 ngày trước nữa để xem lại (VTVgo giữ 8 ngày).
const dayName = (off: number) => {
  if (off >= -1) return DAYS[off + 1];
  const d = new Date(Date.parse(vnDay(off)));
  return `${WD[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};
export const Schedule = memo(function Schedule({ epg, load, active, now, bottom, show, onRec, onReplay }: { show: boolean; onRec: (c: Channel, p: Program) => void; onReplay: (c: Channel, p: Program) => void; epg: Record<string, Day>; load: (d: string) => void; active: Channel; now: number; bottom: number }) {
  const all = useChannels();
  const glass = useGlass();
  const vg = useVtvgo();
  const linked = !!vg.token && vg.exp > Date.now();
  const offs = linked ? [-7, -6, -5, -4, -3, -2, -1, 0, 1] : [-1, 0, 1];
  const daysRef = useRef<ScrollViewInstance>(null);
  // VTVgo cho xem lại khi buổi phát đã xong hơn 30 phút, trong 8 ngày; kênh nước ngoài thì không.
  const canReplay = (p: Program) => linked && !!p.slot && !!p.cu && !!ch.vtvgo && !ch.plain && !isFast(ch) && p.to + 30 * 60e3 < now && now - p.from < 192 * 3600e3;
  const [ch, setCh] = useState(active);
  const [off, setOff] = useState(0);
  const ref = useRef<ScrollViewInstance>(null);
  const win = useWindow();
  const day = vnDay(off);
  const data = epg[day];
  const list = data && data !== 'lỗi' ? data[ch.id] ?? [] : [];
  const cur = list.findIndex((p) => p.from <= now && now < p.to);
  // Đang xem lại một buổi phát: lịch vẫn là của kênh gốc.
  useEffect(() => setCh((c) => (isReplay(active) ? (active.of ? byId(active.of) : c) : active)), [active]);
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
          {all.map((c) => <Chip key={c.id} c={c} on={c.id === ch.id} set={setCh} />)}
        </ScrollView>
        {linked ? (
          <ScrollView ref={daysRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.chips, { paddingTop: 8 }]} onContentSizeChange={(w) => daysRef.current?.scrollTo({ x: w, animated: false })}>
            {offs.map((o) => (
              <Press key={o} onPress={() => setOff(o)} style={[st.chip, glass && G.pill, off === o && (glass ? G.sel : { backgroundColor: '#26282b' })]}><Text style={st.chipT}>{dayName(o)}</Text></Press>
            ))}
          </ScrollView>
        ) : (
          <View style={[st.chips, { flexDirection: 'row', paddingTop: 8 }]}>
            {DAYS.map((d, i) => (
              <Press key={d} onPress={() => setOff(i - 1)} style={[st.chip, { flex: 1 }, glass && G.pill, off === i - 1 && (glass ? G.sel : { backgroundColor: '#26282b' })]}><Text style={st.chipT}>{d}</Text></Press>
            ))}
          </View>
        )}
      </View>
      <ScrollView ref={ref} {...win.props} style={{ marginTop: 10 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}>
        {!list.length && (
          <View style={{ alignItems: 'center', gap: 12, paddingTop: 30 }}>
            <Text style={{ color: GREY, fontSize: 14 }}>{note}</Text>
            {data === 'lỗi' && hasEpg(ch) && <Press onPress={() => load(day)} style={[st.btn, glass && G.pill]}><Text style={{ fontWeight: '700' }}>Tải lại</Text></Press>}
          </View>
        )}
        {list.map((p, i) => <Row key={i} p={p} ch={ch} on={i === cur} past={p.to <= now} live={show && win.seen(i * ROW)} onRec={onRec} onReplay={canReplay(p) ? onReplay : undefined} />)}
      </ScrollView>
    </View>
  );
});

type SheetProps = { open: 'nguon' | 'ghi' | null; close: () => void; e: ReturnType<typeof useEngine>; cur?: Program; wide: boolean; bottom: number };
export function Sheet({ open, close, e, cur, wide, bottom }: SheetProps) {
  const glass = useGlass();
  // Giữ nội dung cũ trong lúc bảng trượt xuống.
  const [kind, setKind] = useState(open);
  useEffect(() => {
    if (open) setKind(open);
  }, [open]);
  const v = useSlide(open ? 1 : 0, 250);
  return (
    <View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 20, justifyContent: 'flex-end', alignItems: 'center' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: v }]}>
        <Pressable accessibilityLabel="Đóng" style={{ flex: 1 }} onPress={close} />
      </Animated.View>
      <Animated.View style={[st.sheet, glass && G.sheet, { width: wide ? 440 : '100%', paddingBottom: bottom + 14, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [460, 0] }) }] }]}>
        {kind === 'ghi' && <RecSheet key={String(!!open)} ch={e.ch} cur={cur} server={e.sources[e.idx]?.host ?? ''} close={close} />}
        {kind !== 'ghi' && <Text style={{ fontSize: 17, fontWeight: '800', marginBottom: 6 }}>Nguồn phát {e.ch.name}</Text>}
        {kind !== 'ghi' && !e.sources.length && <Text style={{ color: GREY, paddingVertical: 12 }}>Đang tìm nguồn…</Text>}
        {kind !== 'ghi' && e.sources.map((s, i) => {
          const on = i === e.idx && e.phase === 'ok';
          const h = e.health[i];
          const pick = () => {
            close();
            if (!on) e.tune(e.ch, { pick: i, page: s.kind === 'web', hand: true });
          };
          return (
            <Press key={i} onPress={pick} style={[st.src, on && (glass ? G.sel : { backgroundColor: '#1c1d1f' })]}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: on || h ? '#41d67c' : h === false ? '#ff4d5a' : '#4a4d52' }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700' }}>Nguồn {i + 1}{on ? ' · đang xem' : ''}</Text>
                <Text style={{ fontSize: 12, color: GREY }} numberOfLines={1}>{s.host}</Text>
              </View>
              <Text style={[st.q, { alignSelf: 'center' }]}>{chosen(s).q}</Text>
            </Press>
          );
        })}
        {/* THVL, HTV có hai nơi phát: hàng này đổi sang nơi kia, app nhớ riêng cho kênh này. */}
        {kind !== 'ghi' && (e.ch.group === 'THVL' || e.ch.group === 'HTV') && !!tv360Url(e.ch.id) && !!e.sources.length && (() => {
          const htv = e.ch.group === 'HTV';
          const toi360 = (htv ? htvTu(e.ch.id) : thvlTu(e.ch.id)) !== 'tv360';
          const ten = toi360 ? 'TV360' : htv ? 'nguồn HTV' : 'THVLi';
          const doi = () => {
            close();
            setPrefs(htv ? { htvRieng: { ...prefs().htvRieng, [e.ch.id]: toi360 ? 'tv360' : 'dai' } } : { thvlRieng: { ...prefs().thvlRieng, [e.ch.id]: toi360 ? 'tv360' : 'thvli' } });
            forget(e.ch.id);
            retry360();
            void e.tune(e.ch);
          };
          return (
            <Press label={`Đổi sang ${ten}`} onPress={doi} style={st.src}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#4a4d52' }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700' }}>Đổi sang {ten}</Text>
                <Text style={{ fontSize: 12, color: GREY }} numberOfLines={1}>{toi360 ? 'm.tv360.vn' : htv ? 'htvc.com.vn' : 'www.thvli.vn'} · nhớ cho kênh này</Text>
              </View>
              <Text style={[st.q, { alignSelf: 'center' }]}>{!toi360 && /^htv[1-4]$/.test(e.ch.id) ? '720p' : '1080p'}</Text>
            </Press>
          );
        })()}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  tip2: { marginLeft: 6, marginTop: -4, marginBottom: 6, fontSize: 11.5, color: '#6b7178' },
  tip: { fontSize: 12, color: '#7d8698', textAlign: 'center', marginTop: 8, marginBottom: -2 },
  hold: { position: 'absolute', left: 0, bottom: 0, height: 3, opacity: 0.9 },
  glow: { position: 'absolute', left: 0, right: 0, top: 0 },
  btn: { paddingHorizontal: 18, height: 42, borderRadius: 21, backgroundColor: '#1c1d1f', alignItems: 'center', justifyContent: 'center' },
  rec: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  exit: { width: 'auto', minWidth: 40, paddingHorizontal: 12, borderWidth: 1, borderColor: 'rgba(255,105,97,0.55)' },
  time: { fontSize: 12, color: GREY, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  tabs: { flexDirection: 'row', flex: 1, height: 36, padding: 3, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.08)' },
  gear: { width: 42, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  thumb: { position: 'absolute', left: 3, top: 3, bottom: 3, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)' },
  prog: { fontSize: 11.5, color: GREY },
  fhd: { position: 'absolute', top: -4.5, right: 14, paddingHorizontal: 3.5, height: 9, justifyContent: 'center', borderRadius: 4.5, borderWidth: 0.6, borderColor: 'rgba(255,214,110,0.55)', backgroundColor: '#0a0a0b' },
  fhdT: { fontSize: 6, lineHeight: 7, fontWeight: '800', color: '#ffd66e', letterSpacing: 0.4 },
  h: { marginLeft: 6, fontSize: 14, fontWeight: '700', color: GREY, marginTop: 12, marginBottom: 6 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 6, height: CELL - 5, paddingHorizontal: 4, borderRadius: 13, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: '#121314' },
  q: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '700', color: '#c8ccd0', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
  chips: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#121314' },
  chipT: { fontSize: 13, fontWeight: '700' },
  row: { height: ROW - 4, marginBottom: 4, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  replay: { height: 30, paddingHorizontal: 11, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1c1d1f' },
  live: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: '#e5534b' },
  sheet: { padding: 16, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#000', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#26282b' },
  src: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14 },
});
