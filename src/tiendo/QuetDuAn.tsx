// Claude 1.2 anh: "có nút quét dự án mới để thêm và theo dõi".
// PC tìm các dự án Claude có phiên chạy trên PC trong 14 ngày (đọc tên dự án trong file phiên, chỉ đọc). Bấm Theo dõi là thêm vào
// hàng nút dự án đầu trang; bấm Đang theo dõi là thôi theo dõi (chỉ ẩn trong app, không xóa file nào).
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Status, tenDuAn } from './api';
import { Text } from './fs';
import { ago } from './TienDo';

export function QuetDuAn({ shown, close, st, cmd, lamMoi }: {
  shown: boolean; close: () => void; st: Status | null; cmd: (c: Record<string, unknown>, done: string) => Promise<void>; lamMoi: () => void;
}) {
  const [cho, setCho] = useState<Record<string, boolean>>({}); // id -> trạng thái vừa bấm, chờ PC báo lại
  const [loi, setLoi] = useState('');
  useEffect(() => {
    if (!shown) return;
    setCho({});
    setLoi('');
    cmd({ type: 'duan_quet' }, 'Đang quét dự án trên PC.').catch(() => setLoi('PC đang tắt: chưa quét được. Danh sách dưới là lần quét trước.'));
    const ts = [2500, 6000, 12000].map((ms) => setTimeout(lamMoi, ms));
    return () => ts.forEach(clearTimeout);
  }, [shown]);
  const theo = new Set((st?.duAn?.theo ?? []).map((x) => x.id));
  const ds = st?.duAn?.quet ?? [];
  const bam = (d: { id: string; ten: string }, on: boolean) => {
    tap();
    setCho((c) => ({ ...c, [d.id]: on }));
    cmd({ type: 'duan_theo', id: d.id, ten: d.ten, on }, on ? `Đã theo dõi ${tenDuAn(d)}.` : `Thôi theo dõi ${tenDuAn(d)}.`)
      .then(() => [1500, 5000].forEach((ms) => setTimeout(lamMoi, ms)))
      .catch(() => (setCho((c) => { const x = { ...c }; delete x[d.id]; return x; }), setLoi('PC đang tắt: chưa đổi được, bật PC rồi bấm lại.')));
  };
  return (
    <Modal visible={shown} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#0b0c0d' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 4 }}>
          <Text style={{ flex: 1, color: C.text, fontSize: 24, fontWeight: '800' }}>Quét dự án mới</Text>
          <Press label="Đóng" onPress={() => (tap(), close())} style={{ minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' }}>
            <Text style={{ color: C.accent, fontSize: 17, fontWeight: '700' }}>Xong</Text>
          </Press>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 10 }}>
          <Text style={{ color: C.grey, fontSize: 14, lineHeight: 20, paddingHorizontal: 2 }}>
            {`PC tìm các dự án Claude có phiên chạy trên PC trong 14 ngày.${st?.duAn?.quetAt ? ` Quét lúc ${ago(st.duAn.quetAt)}.` : ''}`}
          </Text>
          {!!loi && <Text style={{ color: '#f0b84a', fontSize: 14 }}>{loi}</Text>}
          {(st?.duAn?.dangQuet || (!ds.length && !loi)) && <ActivityIndicator color={C.grey} style={{ marginVertical: 12 }} />}
          {ds.map((d) => {
            const on = d.id in cho ? cho[d.id] : theo.has(d.id);
            return (
              <View key={d.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16 }, G.card]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }} numberOfLines={2}>{d.ten}</Text>
                  <Text style={{ color: C.grey, fontSize: 13 }}>{`${d.phien} phiên · cập nhật ${ago(d.last)}`}</Text>
                </View>
                <Press label={on ? `Thôi theo dõi ${d.ten}` : `Theo dõi ${d.ten}`} onPress={() => bam(d, !on)}
                  style={[{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }, on ? { borderWidth: 1.5, borderColor: C.accent } : { backgroundColor: C.accent }]}>
                  <Text style={{ color: on ? C.accent : '#000', fontSize: 14, fontWeight: '800' }}>{on ? 'Đang theo dõi' : 'Theo dõi'}</Text>
                </Press>
              </View>
            );
          })}
          <Text style={{ color: C.dim, fontSize: 13, lineHeight: 18, paddingHorizontal: 2, paddingTop: 4 }}>Bấm Đang theo dõi để thôi theo dõi. Không xóa file nào. Chỉ thấy dự án có phiên chạy trên chính PC này.</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}
