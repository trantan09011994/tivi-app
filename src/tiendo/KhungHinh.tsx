// 4.5.7: xem từng khung hình ngay lúc PC render. Hàng ô nhỏ trong thẻ "Đang chạy" (khung mới nhất mỗi cảnh),
// bấm vào thì mở to: "Trực tiếp" tự nhảy theo khung mới, kéo thanh hoặc bấm ▶ để xem lại đoạn đã render.
// PC thu nhỏ và nén từng khung khi app hỏi (tiendo/khung.py), khoảng 20-90 KB một ảnh.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, PanResponder, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Conn, type Hinh } from './api';
import { AM, Text } from './fs';

// n = 0: PC chưa biết tổng số khung của cảnh này
const live = (h: { k: number; n: number }) => !h.n || h.k < h.n;
const dem = (h: { k: number; n: number }) => (h.n ? `${h.k}/${h.n}` : `${h.k} khung`);
const src = (c: Conn, film: string, h: Hinh, i: number, w: number) =>
  // v + ink trong địa chỉ: render lại hoặc vừa lên viền mực thì là ảnh khác, không lấy nhầm ảnh cũ đã nhớ
  `${c.pc!.url}/khung?film=${film}&s=${h.s}&i=${i}&w=${w}&v=${h.v}${h.ink ? 'm' : ''}&k=${encodeURIComponent(c.pc!.key)}`;

/** Đổi ảnh không chớp đen: giữ ảnh cũ tới khi ảnh mới tải xong. Tải hỏng thì bỏ qua khung đó. */
function Muot({ uri, onShown }: { uri: string; onShown?: (ok: boolean) => void }) {
  const [old, setOld] = useState('');
  const list = old && old !== uri ? [old, uri] : [uri];
  return (
    <>
      {list.map((u) => (
        <Image
          key={u}
          source={{ uri: u }}
          fadeDuration={0}
          resizeMode="contain"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
          onLoad={() => u === uri && (setOld(uri), onShown?.(true))}
          onError={() => u === uri && onShown?.(false)}
        />
      ))}
    </>
  );
}

const tile = { width: 84, height: 149, borderRadius: 10, overflow: 'hidden', backgroundColor: '#111' } as const;

/** w: bề rộng khung chứa, có thì xếp lưới 3 cột (thẻ Video); không có thì một hàng kéo ngang (khung Đang chạy). */
export function KhungHinh({ film, hinh, conn, w, nho }: { film: string; hinh: Hinh[]; conn: Conn; w?: number; nho?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const cur = hinh.find((x) => x.s === open);
  if (!conn.pc) return <Text style={{ fontSize: 13, color: C.grey }}>Khung hình đang render chỉ xem được khi app nối thẳng PC.</Text>;
  // 4.8.1: nho = hàng ô nhỏ dưới ô Bước (lấp chỗ trống cuối trang), số khung ghi đè lên ảnh
  const size = nho ? { ...tile, width: 72, height: 128 } : w ? { ...tile, width: Math.floor((w - 16) / 3), height: Math.floor(((w - 16) / 3) * (16 / 9)) } : tile;
  const tiles = [...hinh].sort((a, b) => Number(!live(a)) - Number(!live(b)) || a.s - b.s).map((h) => (
    <Press key={h.s} label={`Xem khung hình cảnh ${h.s + 1}`} onPress={() => (tap(), setOpen(h.s))} style={{ gap: 3 }}>
      <View style={[size, { borderWidth: 1, borderColor: live(h) ? AM : C.line }]}><Muot uri={src(conn, film, h, h.k - 1, 360)} /></View>
      <Text style={[{ width: size.width, textAlign: 'center', fontSize: 12, fontWeight: '700', color: live(h) ? AM : C.accent, fontVariant: ['tabular-nums'] }, nho && { position: 'absolute', bottom: 0, fontSize: 11, paddingVertical: 2, backgroundColor: 'rgba(0,0,0,0.65)', borderBottomLeftRadius: 10, borderBottomRightRadius: 10 }]} numberOfLines={1}>{w ? `Cảnh ${h.s + 1}: ${dem(h)}` : `${h.s + 1}: ${dem(h)}`}</Text>
    </Press>
  ));
  return (
    <View style={{ gap: 6 }}>
      {!nho && <Text style={{ fontSize: 13, fontWeight: '700', color: C.grey }}>{w ? 'Xem trước bản đang render, bấm vào để xem và phát lại' : 'Khung hình vừa render, bấm để xem to'}</Text>}
      {w ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{tiles}</View> : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {tiles}
      </ScrollView>
      )}
      {cur && <XemKhung key={cur.s} film={film} h={cur} conn={conn} close={() => setOpen(null)} />}
    </View>
  );
}

const FPS = 30;
const STEP = 3; // phát lại 10 khung một giây, đúng tốc độ phim mà nhẹ máy và đỡ tốn mạng

function XemKhung({ film, h, conn, close }: { film: string; h: Hinh; conn: Conn; close: () => void }) {
  const ins = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState<number | null>(null); // null = trực tiếp, luôn ở khung mới nhất
  const [play, setPlay] = useState(false);
  const [ok, setOk] = useState(''); // địa chỉ ảnh vừa tải xong (hoặc hỏng)
  const last = h.k - 1;
  const at = Math.min(i ?? last, last);
  const shownAt = useRef(0);
  const uri = src(conn, film, h, at, play ? 540 : i === null ? 900 : 540);
  const go = (n: number) => (setPlay(false), setI(Math.max(0, Math.min(last, n))));
  // phát lại: khung này tải xong mới sang khung sau, mạng chậm thì chạy chậm chứ không nhảy cóc
  useEffect(() => {
    if (!play || ok !== uri) return;
    for (let q = 1; q <= 5; q++) if (at + q * STEP <= last) void Image.prefetch(src(conn, film, h, at + q * STEP, 540)).catch(() => {});
    const wait = Math.max(0, (1000 * STEP) / FPS - (Date.now() - shownAt.current));
    const t = setTimeout(() => {
      shownAt.current = Date.now();
      if (at + STEP > last) setPlay(false);
      else setI(at + STEP);
    }, wait);
    return () => clearTimeout(t);
  }, [play, ok, uri]);
  const start = () => {
    tap();
    if (play) return setPlay(false);
    shownAt.current = Date.now();
    setI(i === null || at + STEP > last ? 0 : at);
    setPlay(true);
  };
  // thanh kéo
  const bw = width - 40;
  const r = useRef({ go, last, bw });
  r.current = { go, last, bw };
  const pan = useMemo(() => {
    const to = (x: number) => r.current.go(Math.round((Math.max(0, Math.min(r.current.bw, x - 20)) / r.current.bw) * r.current.last));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => to(e.nativeEvent.pageX),
      onPanResponderMove: (_, g) => to(g.moveX),
    });
  }, []);
  const pos = last > 0 ? at / last : 1;
  const btn = { minWidth: 52, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 } as const;
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: ins.top, paddingBottom: ins.bottom + 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 50, gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{`Cảnh ${h.s + 1}`}</Text>
            <Text style={{ fontSize: 13, color: C.grey, fontVariant: ['tabular-nums'] }}>{`khung ${at + 1} · đã render ${dem(h)}${h.ink ? '' : ' · chưa lên viền'}`}</Text>
          </View>
          {ok !== uri && !play && <ActivityIndicator color={C.grey} />}
          <Press label="Đóng" onPress={close} style={[btn, G.pill]}><Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>Đóng</Text></Press>
        </View>
        <View style={{ flex: 1, maxHeight: height }}><Muot uri={uri} onShown={() => setOk(uri)} /></View>
        <View {...pan.panHandlers} accessibilityLabel="Kéo để xem lại" style={{ height: 40, marginHorizontal: 20, justifyContent: 'center' }}>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)' }}>
            <View style={{ width: `${pos * 100}%`, height: 5, borderRadius: 3, backgroundColor: i === null ? C.red : C.accent }} />
          </View>
          <View style={{ position: 'absolute', left: pos * bw - 9, width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: 4 }}>
          <Press label="Lùi một khung" onPress={() => (tap(), go(at - 1))} style={[btn, G.pill]}><Text style={{ fontSize: 20, color: C.text }}>‹</Text></Press>
          <Press label={play ? 'Dừng xem' : 'Xem đoạn đã render'} onPress={start} style={[btn, G.pill, { minWidth: 96 }]}><Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{play ? 'Dừng' : '▶ Xem lại'}</Text></Press>
          <Press label="Tới một khung" onPress={() => (tap(), go(at + 1))} style={[btn, G.pill]}><Text style={{ fontSize: 20, color: C.text }}>›</Text></Press>
          <Press label="Trực tiếp" onPress={() => (tap(), setPlay(false), setI(null))} style={[btn, { backgroundColor: i === null ? C.red : 'rgba(255,255,255,0.12)' }]}><Text style={{ fontSize: 15, fontWeight: '700', color: '#fff' }}>{live(h) ? 'Trực tiếp' : 'Mới nhất'}</Text></Press>
        </View>
      </View>
    </Modal>
  );
}
