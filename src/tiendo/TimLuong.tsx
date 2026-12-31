// 4.10.0 anh (2026-12-27): "Thêm nút trên app dt bấm tìm luồng làm. sao đó cập nhật 2 luồng đang làm. tự tôi bấm cho nhanh
// có sữa phim cũng đúng luồng". Mẫu anh duyệt: mau_dt_tim_luong.png. Bấm là PC dò ngay (tim_luong.py) các luồng Claude đang làm,
// mỗi luồng cho biết đang nối với phim nào; Đổi / Nối với phim để chọn đúng phim. Lỗi khoanh trên phim nào chỉ gửi vào luồng nối với phim đó.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { Press, tap } from '../ui';
import { type Conn } from './api';
import { Text } from './fs';

type Luong = { cli: string; title: string; dang: string; xong: number; tong: number; last: number; films: { id: string; ten: string }[]; goiY: string };
type Kq = { luong: Luong[]; phim: { id: string; ten: string }[]; at: number; kq?: string };

const two = (n: number) => String(n).padStart(2, '0');
const hm = (t: number) => { const d = new Date(t * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const luc = (t: number) => {
  const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.round(m / 60)} giờ trước`;
};
const XANH = '#3ecf8e';
const VANG = '#f5c451';
const LAM = '#5aa9ff';

async function goi(conn: Conn, body: Record<string, unknown>): Promise<Kq> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 40000);
  try {
    const r = await fetch(`${conn.pc!.url}/lenh`, { method: 'POST', headers: { 'X-Key': conn.pc!.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal });
    const j = await r.json();
    if (!j.ok) throw new Error(j.err || `mã ${r.status}`);
    return j as Kq;
  } finally {
    clearTimeout(t);
  }
}

export function TimLuong({ shown, close, conn }: { shown: boolean; close: () => void; conn: Conn | null }) {
  const insets = useSafeAreaInsets();
  const [kq, setKq] = useState<Kq | null>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [chon, setChon] = useState(''); // cli đang mở danh sách phim để nối
  const [bao, setBao] = useState('');
  const [moKhac, setMoKhac] = useState(false);

  const tim = useCallback(async (body: Record<string, unknown> = { type: 'tim_luong' }) => {
    if (!conn?.pc) return setLoi('PC đang tắt hay chưa nối, chưa dò được luồng.');
    setDang(true);
    setLoi('');
    try {
      const r = await goi(conn, body);
      setKq(r);
      if (r.kq) setBao(body.film ? `Đã nối. Lỗi khoanh trên phim này giờ gửi vào luồng vừa chọn.` : '');
    } catch (e) {
      setLoi(`Chưa dò được: ${(e as Error).message || 'mất mạng'}. Bấm Dò lại.`);
    } finally {
      setDang(false);
    }
  }, [conn]);

  useEffect(() => {
    if (shown) (setChon(''), setBao(''), void tim());
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const noi = (cli: string, film: string) => (tap(), setChon(''), void tim({ type: 'noi_luong', cli, film }));

  // 4.10.0 anh: "cần dọn dể nhìn đúng luồn làm": luồng đã nối phim hiện trước, luồng khác (kho đồ, trang ảnh) gập lại
  const phim = (kq?.luong ?? []).filter((l) => l.films.length > 0);
  const khac = (kq?.luong ?? []).filter((l) => l.films.length === 0);
  const The = (l: Luong) => {
    const noiRoi = l.films.length > 0;
    const moi = Date.now() / 1000 - l.last < 15 * 60;
    return (
      <View key={l.cli} style={{ backgroundColor: '#161618', borderRadius: 16, padding: 14, marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: moi ? XANH : VANG }} />
          <Text style={{ flex: 1, color: C.text, fontSize: 16, fontWeight: '800' }} numberOfLines={2}>{l.title}</Text>
          <Text style={{ color: '#8a8a8f', fontSize: 13 }}>{luc(l.last)}</Text>
        </View>
        {(!!l.dang || l.tong > 0) && (
          <Text style={{ color: '#bdbdc2', fontSize: 13, marginTop: 6, lineHeight: 19 }} numberOfLines={3}>
            {[l.dang && `✱ ${l.dang}`, l.tong > 0 && `${l.xong}/${l.tong} việc xong`].filter(Boolean).join(' · ')}
          </Text>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={noiRoi ? 'Đổi phim nối với luồng này' : 'Nối luồng này với phim'} onPress={() => (tap(), setChon(chon === l.cli ? '' : l.cli))}
          style={({ pressed }) => [{ marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: noiRoi ? '#0d2a1d' : '#2a2410' }, pressed && { opacity: 0.6 }]}>
          <Text style={{ flex: 1, color: noiRoi ? XANH : VANG, fontSize: 14 }} numberOfLines={2}>{noiRoi ? `✓ Nối với: ${l.films.map((x) => x.ten).join(', ')}` : 'Chưa nối phim nào'}</Text>
          <Text style={{ color: LAM, fontSize: 14, fontWeight: '700' }}>{noiRoi ? 'Đổi' : 'Nối với phim ▾'}</Text>
        </Pressable>
        {chon === l.cli && (
          <View style={{ marginTop: 6, borderRadius: 10, backgroundColor: '#202023' }}>
            {(kq?.phim ?? []).map((p, i) => {
              const co = l.films.some((x) => x.id === p.id);
              return (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Nối với ${p.ten}`} onPress={() => (co ? setChon('') : noi(l.cli, p.id))}
                  style={({ pressed }) => [{ paddingVertical: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(255,255,255,0.07)' }, pressed && { opacity: 0.6 }]}>
                  <Text style={{ flex: 1, color: co ? XANH : C.text, fontSize: 14.5, fontWeight: p.id === l.goiY ? '800' : '500' }} numberOfLines={1}>{p.ten}</Text>
                  <Text style={{ color: co ? XANH : '#8a8a8f', fontSize: 12.5 }}>{co ? '✓ đang nối' : p.id === l.goiY ? 'gợi ý' : ''}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible={shown} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }}>
        <View style={{ marginTop: insets.top + 40, marginHorizontal: 10, flex: 1, marginBottom: insets.bottom + 14, borderRadius: 18, backgroundColor: '#0b0b0c', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
            <Text style={{ flex: 1, color: '#9a9a9f', fontSize: 13, fontWeight: '800', letterSpacing: 0.3 }}>{`LUỒNG ĐANG LÀM PHIM${kq ? ` · ${phim.length}` : ''}`}</Text>
            <Press label="Dò lại" onPress={() => (tap(), void tim())} style={{ paddingHorizontal: 8, height: 32, justifyContent: 'center' }}>
              <Text style={{ color: LAM, fontSize: 15, fontWeight: '800' }}>{dang ? 'Đang dò…' : `↻ Dò lại${kq ? ` · ${hm(kq.at)}` : ''}`}</Text>
            </Press>
            <Press label="Đóng" onPress={() => (tap(), close())} style={{ width: 36, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.grey, fontSize: 20 }}>✕</Text>
            </Press>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24 }}>
            {!!bao && <Text style={{ color: XANH, fontSize: 13.5, marginHorizontal: 4, marginBottom: 8 }}>{bao}</Text>}
            {!!loi && <Text style={{ color: VANG, fontSize: 14, marginHorizontal: 4, marginBottom: 8 }}>{loi}</Text>}
            {!kq && dang && <ActivityIndicator color={C.grey} style={{ marginTop: 30 }} />}
            {kq && phim.length === 0 && <Text style={{ color: C.grey, fontSize: 14, margin: 6 }}>Không có luồng nào đang làm phim trong 3 giờ qua.</Text>}
            {phim.map(The)}
            {khac.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Luồng khác" onPress={() => (tap(), setMoKhac(!moKhac))} style={({ pressed }) => [{ paddingVertical: 10, paddingHorizontal: 6 }, pressed && { opacity: 0.6 }]}>
                <Text style={{ color: '#9a9a9f', fontSize: 13, fontWeight: '800' }}>{`${moKhac ? '▾' : '▸'} LUỒNG KHÁC, CHƯA NỐI PHIM (${khac.length})`}</Text>
              </Pressable>
            )}
            {moKhac && khac.map(The)}
            <Text style={{ color: '#77777c', fontSize: 12.5, lineHeight: 18, marginHorizontal: 6, marginTop: 4 }}>
              Lỗi khoanh trên phim nào chỉ gửi vào luồng đang nối với phim đó. Bấm "Đổi" hay "Nối với phim" để chọn đúng phim; PC nhớ luôn, lần sau tự đi đúng luồng.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
