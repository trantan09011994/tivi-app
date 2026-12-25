// 4.6.0: bảng thời gian render từng cảnh của bản nháp / bản 4K gần nhất. Giờ do PC đọc trong log Blender.
import { useState } from 'react';
import { View } from 'react-native';

import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { type Bang } from './api';
import { AM, Text } from './fs';

const dai = (x: number) => {
  const s = Math.round(x);
  const p = Math.floor(s / 60);
  return p >= 60 ? `${Math.floor(p / 60)}g ${String(p % 60).padStart(2, '0')}p` : p ? `${p}p ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
};

export function BangCanh({ b }: { b: Bang }) {
  const [mo, setMo] = useState(false);
  const xong = b.rows.filter((x) => x.st === 'xong');
  const tb = xong.length ? xong.reduce((a, x) => a + x.giay, 0) / xong.length : 0;
  // chậm = số giây cho một khung hơn 1,5 lần mức giữa của các cảnh đã xong (cảnh dài thì lâu hơn là bình thường)
  const spf = (x: Bang['rows'][number]) => (x.k > 1 ? (x.giay - (x.dung ?? 0)) / (x.k - 1) : 0);
  const sap = xong.map(spf).filter(Boolean).sort((p, q) => p - q);
  const giua = sap.length >= 3 ? sap[Math.floor(sap.length / 2)] : 0;
  const cham = (x: Bang['rows'][number]) => giua > 0 && x.k >= 10 && spf(x) > giua * 1.5;
  const max = Math.max(1, ...b.rows.map((x) => x.giay + (x.con ?? 0)));
  const dung = xong.length ? xong.reduce((a, x) => a + (x.dung ?? 0), 0) / xong.length : 0;
  const lau = xong.reduce<Bang['rows'][number] | null>((a, x) => (!a || x.giay > a.giay ? x : a), null);
  const loi = b.rows.filter((x) => x.st === 'loi').length;
  return (
    <View style={[{ borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 }, G.card]}>
      <Press label="Thời gian từng cảnh" onPress={() => (tap(), setMo(!mo))} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{`Thời gian từng cảnh · ${b.text}`}</Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: C.grey }}>
            {[`xong ${xong.length}/${b.rows.length}`, tb ? `trung bình ${dai(tb)} một cảnh` : '', lau ? `lâu nhất cảnh ${lau.s + 1}: ${dai(lau.giay)}` : '', loi ? `${loi} cảnh lỗi` : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Text style={{ fontSize: 15, color: C.grey }}>{mo ? '▴' : '▾'}</Text>
      </Press>
      {mo && dung >= 60 && <Text style={{ fontSize: 12, lineHeight: 17, color: C.grey }}>{`Thời gian gồm cả dựng cảnh trước khung đầu, trung bình ${dai(dung)}.`}</Text>}
      {mo && b.rows.map((x) => {
        const col = x.st === 'loi' ? C.red : x.st === 'chay' ? AM : x.st === 'xong' ? C.accent : C.grey;
        return (
          <View key={x.s} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ width: 70, fontSize: 14, fontWeight: '700', color: x.st === 'doi' ? C.grey : C.text }}>{`Cảnh ${x.s + 1}`}</Text>
              <Text style={{ flex: 1, fontSize: 13, color: cham(x) ? AM : C.grey }} numberOfLines={1}>
                {x.st === 'doi' ? 'chưa tới lượt' : [x.n ? (x.st === 'xong' ? `${x.n} khung` : `${x.k}/${x.n} khung`) : '', x.k > 1 ? `${spf(x).toFixed(1)}s/khung` : '', cham(x) ? 'chậm' : ''].filter(Boolean).join(' · ')}
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: col, fontVariant: ['tabular-nums'] }}>
                {x.st === 'doi' ? '' : x.st === 'loi' ? 'lỗi' : x.st === 'chay' ? (x.con != null ? `còn ${dai(x.con)}` : 'đang chạy') : dai(x.giay)}
              </Text>
            </View>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round((x.giay / max) * 100)}%`, height: '100%', backgroundColor: col }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
