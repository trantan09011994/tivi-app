// Bản sau 4.8.4 (2026-12-25) anh: thanh máy "chủ yếu biết pc có đang làm hông thôi". Mẫu duyệt: thanh_may_mau_v4.png (cách A).
// - Câu tóm tắt: máy đang dựng phim / rảnh N phút / VGA nóng, đang giảm tải / mất kết nối PC (PC tính trong tiendo.py may_tt).
// - 3 ô CPU, VGA (kèm nhiệt), Blender có vòng quay khi máy làm (native driver, ngừng khi rời trang hoặc app ẩn), đứng yên khi rảnh.
// - Chạm ô CPU hiện RAM, chạm ô VGA hiện VRAM: bong bóng nổi trên ô (không đổi chiều cao thẻ), 3 giây tự tắt hoặc chạm lại.
// - Mức dùng Claude 5 giờ / 7 ngày: số thật do phiên Claude ghi (tác vụ nhac-phim-dung → ghi_dung.py), kèm giờ lấy số;
//   quá giờ đặt lại mà chưa có số mới thì ghi "số cũ". Không dùng mã đăng nhập.
// 4.9.2: PC chỉ ghi "đang dựng" khi card/CPU bận thật (Blender mở sẵn không tính), giữ 30 giây giữa hai khung.
// 4.9.3 anh "Thanh cpu lên 1 sz chữ": chữ cả thẻ to thêm một cỡ (~1,5 px), ô cao 68.
// Nhịp cập nhật giữ như cũ (PC 3 giây khi app mở, app lấy 2 giây).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { C } from '../apps/kit';
import { tap, Text as FixText } from '../ui';
import type { Status } from './api';

const GR = '#41d67c', AM = '#f0b84a', RD = '#ff5b4f', GY = '#8e8e93';
type Pc = Status['pc'] & { may?: { tt: 'lam' | 'ranh' | 'nong'; tu?: number; phim?: string[] }; dung?: { at: number; w: { k: string; pt: number; reset: number }[] } };

// 4.9.2 anh: "xoay chóng mặt quá, làm kiểu chậm như đang hiệu ứng sạc". Vòng không xoay nữa: cung đầy dần từ 0 tới mức đang chạy
// trong 2,4 giây, sáng lên, rồi mờ đi và đầy lại (như pin đang sạc). Rảnh thì đứng yên, hiện mức thật và dấu dừng.
const AC = Animated.createAnimatedComponent(Circle);
const R = 11, CV = 2 * Math.PI * R;
function Vong({ mau, chay, hien, pt }: { mau: string; chay: boolean; hien: boolean; pt: number }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!chay || !hien) { v.stopAnimation(); v.setValue(1); return; }
    v.setValue(0);
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      Animated.delay(700),
      Animated.timing(v, { toValue: 1.25, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: false }),
    ]));
    a.start();
    return () => a.stop();
  }, [chay, hien, v]);
  const muc = Math.max(0.08, Math.min(1, pt / 100));
  const off = v.interpolate({ inputRange: [0, 1, 1.25], outputRange: [CV, CV * (1 - muc), CV * (1 - muc)] });
  const op = v.interpolate({ inputRange: [0, 0.15, 1, 1.25], outputRange: [0.35, 0.75, 1, 0.2] });
  return (
    <View style={{ width: 28, height: 28 }}>
      <Svg width={28} height={28} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={14} cy={14} r={R} stroke="#2c2c30" strokeWidth={3.5} fill="none" />
        <AC cx={14} cy={14} r={R} stroke={mau} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeDasharray={`${CV} ${CV}`}
          strokeDashoffset={chay ? off : CV * (1 - muc)} strokeOpacity={chay ? op : 0.55} />
      </Svg>
      {!chay && (
        <Svg width={28} height={28} style={{ position: 'absolute' }}>
          <Rect x={10.2} y={10} width={2.6} height={8} rx={1} fill={mau} /><Rect x={15.2} y={10} width={2.6} height={8} rx={1} fill={mau} />
        </Svg>
      )}
    </View>
  );
}

const muc = (v: number, vang: number, doo: number) => (v >= doo ? RD : v >= vang ? AM : GR);
const gio = (t: number) => { const d = new Date(t * 1000); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ngayGio = (t: number) => {
  const d = new Date(t * 1000), h = new Date();
  const cung = d.toDateString() === h.toDateString();
  return cung ? gio(t) : `${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()]} ${gio(t)}`;
};
const truoc = (s: number) => (s < 60 ? `${Math.max(0, Math.round(s))} giây` : s < 3600 ? `${Math.round(s / 60)} phút` : `${Math.round(s / 3600)} giờ`);

export function ThanhMay({ pc, tuoi, mat, hien, duoi }: { pc: Pc; tuoi: number; mat: boolean; hien: boolean; duoi?: React.ReactNode }) {
  const [bong, setBong] = useState<'cpu' | 'vga' | null>(null);
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (hen.current) clearTimeout(hen.current); }, []);
  const cham = (k: 'cpu' | 'vga') => {
    tap();
    if (hen.current) clearTimeout(hen.current);
    if (bong === k) return setBong(null);
    setBong(k);
    hen.current = setTimeout(() => setBong(null), 3000);
  };
  const now = Date.now() / 1000;
  const may = pc.may;
  const tt = mat ? 'mat' : may?.tt ?? ((pc.blender ?? 0) > 0 || (pc.gpu?.use ?? 0) >= 15 || (pc.cpu ?? 0) >= 35 ? 'lam' : 'ranh');
  const chay = tt === 'lam' || tt === 'nong';
  const cham_ = tt === 'mat' ? RD : tt === 'nong' ? AM : tt === 'lam' ? GR : GY;
  const cau = tt === 'mat' ? 'Mất kết nối PC' : tt === 'nong' ? 'VGA nóng, đang giảm tải' : tt === 'lam' ? ((pc.blender ?? 0) > 0 ? 'Máy đang dựng phim' : 'Máy đang chạy việc') : may?.tu ? `Máy đang rảnh ${truoc(now - may.tu)}` : 'Máy đang rảnh';
  const phu = tt === 'mat' ? `Số của ${truoc(tuoi)} trước, kéo xuống để nối lại`
    : `${tt === 'nong' ? 'Chờ card nguội rồi chạy tiếp' : may?.phim?.length ? may.phim.join(', ') : tt === 'lam' ? `${pc.blender ?? 0} Blender đang chạy` : 'Không có phim nào đang render'} · cập nhật ${truoc(tuoi)} trước`;
  const g = pc.gpu;
  const mo = tt === 'mat';
  // 4.9.2 anh: "cpu chạy mạnh thì màu khác từ xanh vàng đỏ, mấy kia luôn": cả 3 ô đổi màu theo mức chạy (xanh nhẹ, vàng khá cao, đỏ cao).
  const lvCpu = pc.cpu ?? 0, lvVga = g?.use ?? 0;
  const o = [
    { k: 'cpu' as const, ten: 'CPU', so: pc.cpu != null && !mo ? `${pc.cpu}%` : '–', pt: lvCpu, mau: mo || pc.cpu == null ? GY : muc(lvCpu, 50, 80), phu: pc.ram && !mo ? `RAM ${pc.ram[0]}G` : ' ', bong: pc.ram ? `RAM ${pc.ram[0]} / ${pc.ram[1]}G` : 'RAM –' },
    { k: 'vga' as const, ten: 'VGA', so: g && !mo ? `${g.use}%` : '–', pt: lvVga, mau: mo || !g ? GY : tt === 'nong' ? RD : muc(lvVga, 50, 80), phu: g && !mo ? `${g.temp}°C` : ' ', bong: g ? `VRAM ${(g.mem / 1024).toFixed(1)} / ${Math.round(g.memTotal / 1024)}G` : 'VRAM –' },
    { k: null, ten: 'Blender', so: mo ? '–' : `${pc.blender ?? 0}`, pt: chay ? Math.max(lvVga, lvCpu) : 0, mau: mo || !chay ? GY : tt === 'nong' ? RD : muc(Math.max(lvVga, lvCpu), 50, 80), phu: mo ? ' ' : tt === 'nong' ? 'chờ nguội' : chay ? 'đang dựng' : 'nghỉ', bong: '' },
  ];
  const d = pc.dung;
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cham_, shadowColor: cham_, shadowOpacity: 0.6, shadowRadius: 4 }} />
        <View style={{ flex: 1 }}>
          <FixText numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: C.text }}>{cau}</FixText>
          <FixText numberOfLines={1} style={{ fontSize: 13.5, color: GY, marginTop: 1 }}>{phu}</FixText>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, zIndex: 2 }}>
        {o.map((x) => (
          <Pressable key={x.ten} disabled={!x.k} onPress={() => x.k && cham(x.k)} style={{ flex: 1, opacity: mo ? 0.45 : 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, paddingVertical: 6, paddingHorizontal: 8, height: 68 }}>
              <Vong mau={x.mau} chay={chay && !mo} hien={hien} pt={x.pt} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <FixText numberOfLines={1} style={{ fontSize: 13, color: GY }}>{x.ten}</FixText>
                <FixText numberOfLines={1} style={{ fontSize: 19, fontWeight: '800', color: x.mau === GY ? C.text : x.mau, fontVariant: ['tabular-nums'] }}>{x.so}</FixText>
                <FixText numberOfLines={1} style={{ fontSize: 12, color: GY }}>{x.phu}</FixText>
              </View>
            </View>
            {bong === x.k && !!x.k && (
              <View pointerEvents="none" style={{ position: 'absolute', left: 4, bottom: '100%', marginBottom: 4, backgroundColor: '#2a2a30', borderColor: '#48484e', borderWidth: 1, borderRadius: 11, paddingVertical: 6, paddingHorizontal: 10, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 8 }}>
                <FixText numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '700', color: C.text }}>{x.bong}</FixText>
              </View>
            )}
          </Pressable>
        ))}
      </View>
      {d && d.w.length > 0 && (
        <View style={{ borderBottomWidth: 1, borderColor: '#2a2a2e', paddingBottom: 5, gap: 1 }}>
          {d.w.map((w) => {
            // 4.9.3 anh: bỏ dòng "lấy số lúc"; số đã qua giờ đặt lại hay lấy quá 3 giờ thì mờ đi, ghi "số cũ"
            const cu = now > w.reset || now - d.at > 3 * 3600;
            return (
              <View key={w.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 24, opacity: cu ? 0.5 : 1 }}>
                <FixText numberOfLines={1} style={{ width: 104, fontSize: 14, color: C.text }}>Claude {w.k}</FixText>
                <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: '#2c2c30' }}>
                  <View style={{ width: `${Math.min(100, Math.max(0, w.pt))}%`, height: 6, borderRadius: 3, backgroundColor: cu ? GY : muc(w.pt, 60, 85) }} />
                </View>
                <FixText style={{ width: 42, textAlign: 'right', fontSize: 14, fontWeight: '700', color: cu ? GY : C.text, fontVariant: ['tabular-nums'] }}>{w.pt}%</FixText>
                <FixText numberOfLines={1} style={{ width: 108, textAlign: 'right', fontSize: 12.5, color: cu ? AM : GY }}>{cu ? `số cũ · ${ngayGio(d.at)}` : `đặt lại ${ngayGio(w.reset)}`}</FixText>
              </View>
            );
          })}
        </View>
      )}
      {duoi}
    </View>
  );
}
