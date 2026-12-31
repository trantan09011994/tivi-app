// Claude 1.2 anh: "cái gg drive làm gọn đảm bảo pc tắt vẫn tải được video".
// Danh sách phim trên Google Drive, gọn: mỗi phim một dòng (bản mới nhất), các bản cũ gộp lại bấm mới mở, bỏ bản nhẹ trùng (_nho, _nhe).
// Đọc thẳng từ Google (chỉ mục công khai của thư mục "Tien do phim"), nên PC tắt vẫn xem và tải được. Dùng ở trang chính khi PC tắt
// và ở mục Google Drive trong Cài đặt.
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { C } from '../apps/kit';
import { G } from '../glass';
import { Press, tap } from '../ui';
import { driveFiles, type DriveFile, type Film, type Status, type Video } from './api';
import { Text } from './fs';
import { useTai } from './luuanh';
import { ago, nameFilm, s } from './TienDo';

const AMB = '#f0b84a';
const NHE = /_(nho|nhe)(?=[._])/i;
// "us_rabbitsnake_v4_nhe.mp4" -> gốc "rabbitsnake", bản "4"; "POV_cops_tap1.mp4" -> gốc "POV_cops_tap1", bản ""
export function tachTen(name: string) {
  const b = name.replace(/\.(mp4|mov|m4v)$/i, '').replace(/^us_/i, '');
  const m = b.match(/_(?:v|ban)(\d+[a-z]?)(?=_|$)/i);
  const goc = (m ? b.slice(0, m.index) : b).replace(/_(share|nho|nhe|dang|xong)(?=_|$)/gi, '').replace(/_+$/, '');
  return { goc, ban: m ? m[1] : '' };
}
type Nhom = { goc: string; moi: DriveFile; cu: DriveFile[] };
export function gomDrive(ds: DriveFile[]): Nhom[] {
  const by: Record<string, DriveFile[]> = {};
  for (const f of ds) (by[tachTen(f.name).goc.toLowerCase()] ??= []).push(f);
  const out: Nhom[] = [];
  for (const list of Object.values(by)) {
    const day = list.filter((f) => !NHE.test(f.name));
    const dung = (day.length ? day : list).sort((a, b) => b.at - a.at);
    out.push({ goc: tachTen(dung[0].name).goc, moi: dung[0], cu: dung.slice(1) });
  }
  return out.sort((a, b) => b.moi.at - a.moi.at);
}

export function DriveDs({ status, onPlay, onSave, gioiHan }: { status?: Status | null; onPlay?: (v: Video) => void; onSave?: (v: Video) => void; gioiHan?: number }) {
  const [ds, setDs] = useState<DriveFile[] | null>(null);
  const [mo, setMo] = useState<Record<string, boolean>>({});
  const [het, setHet] = useState(false);
  const tai = useTai();
  useEffect(() => {
    let song = true;
    driveFiles(status).then((x) => song && setDs(x)).catch(() => song && setDs([]));
    return () => { song = false; };
  }, [status?.drive?.files?.length]);
  const films: Film[] = status?.films ?? [];
  const ten = (goc: string) => {
    const f = films.find((x) => x.id.toLowerCase() === goc.toLowerCase());
    if (f) return nameFilm(f);
    const t = goc.replace(/^POV_/i, 'POV ').replace(/_/g, ' ');
    return t.slice(0, 1).toUpperCase() + t.slice(1);
  };
  if (ds === null) return <ActivityIndicator color={C.grey} style={{ marginVertical: 14 }} />;
  if (!ds.length) return <Text style={[s.meta, { paddingVertical: 10 }]}>Chưa có phim nào trên Drive. Phim xong PC tự đưa lên.</Text>;
  const nhoms = gomDrive(ds);
  const hien = gioiHan && !het ? nhoms.slice(0, gioiHan) : nhoms;
  const dong = (f: DriveFile, chinh: boolean, goc: string) => {
    const v: Video = { name: f.name, p: f.url, at: f.mtime, size: f.size, f: null, drive: f.url };
    const t = tai[f.name];
    const chu = !t ? 'Tải về' : t.st === 'tai' ? (t.pt ? `${t.pt}%` : 'Đang nối…') : t.st === 'xong' ? 'Đã lưu' : t.st === 'co' ? 'Đã có' : 'Thử lại';
    const mau = t?.st === 'tai' ? AMB : t?.st === 'xong' || t?.st === 'co' ? C.accent : t?.st === 'loi' ? C.red : C.text;
    const ban = tachTen(f.name).ban;
    return (
      <View key={f.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: chinh ? 10 : 7 }}>
        <Press label={`Xem ${f.name}`} onPress={() => (tap(), onPlay?.(v))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ color: C.accent, fontSize: chinh ? 18 : 14, width: 20 }}>▶</Text>
          <View style={{ flex: 1 }}>
            {chinh && <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{ten(goc)}</Text>}
            <Text style={s.meta} numberOfLines={1}>{`${ban ? `bản ${ban} · ` : ''}${Math.round(f.size / 2 ** 20)} MB · ${ago(f.at)}`}</Text>
          </View>
        </Press>
        <Press label={`Tải ${f.name} về Ảnh`} onPress={() => t?.st !== 'tai' && (tap(), onSave?.(v))} style={[{ minWidth: 86, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, G.pill, t?.st === 'tai' && { borderColor: AMB, borderWidth: 1 }]}>
          {t?.st === 'tai' && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${t.pt}%`, backgroundColor: 'rgba(240,184,74,0.25)' }} />}
          <Text style={{ color: mau, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{chu}</Text>
        </Press>
      </View>
    );
  };
  return (
    <View>
      {hien.map((n) => (
        <View key={n.goc} style={{ borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' }}>
          {dong(n.moi, true, n.goc)}
          {n.cu.length > 0 && (
            <>
              <Press label={mo[n.goc] ? 'Ẩn bản cũ' : `Xem ${n.cu.length} bản cũ`} onPress={() => (tap(), setMo((m) => ({ ...m, [n.goc]: !m[n.goc] })))} style={{ paddingLeft: 30, paddingBottom: 8, minHeight: 30, justifyContent: 'center' }}>
                <Text style={{ color: C.dim, fontSize: 13 }}>{mo[n.goc] ? '⌄  Ẩn bản cũ' : `›  ${n.cu.length} bản cũ`}</Text>
              </Press>
              {mo[n.goc] && <View style={{ paddingLeft: 30 }}>{n.cu.map((f) => dong(f, false, n.goc))}</View>}
            </>
          )}
        </View>
      ))}
      {gioiHan && !het && nhoms.length > gioiHan && (
        <Press label="Xem thêm phim trên Drive" onPress={() => (tap(), setHet(true))} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: C.grey, fontSize: 14, fontWeight: '600' }}>{`Xem thêm ${nhoms.length - gioiHan} phim`}</Text>
        </Press>
      )}
    </View>
  );
}
