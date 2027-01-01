import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Kho, May, nghe, Phim, TrangThai } from './may';
import { caiDat, datCaiDat, datChu } from './luu';
import { NhanPhim } from './NhanPhim';
import { Xem } from './Xem';
import { XemPhim as That } from './XemPhimThat';

const M = May as any;
const ghi = (...a: unknown[]) => void M.thu(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
const ngu = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// Máy ảo chậm: đợi tới khi đạt, tối đa 20 giây.
const doi = async (f: () => boolean | Promise<boolean>) => { for (let i = 0; i < 40; i++) { if (await f()) return true; await ngu(500); } return false; };
const chup = async (t: string) => (ghi('CHUP', t), ngu(9000));

export function XemPhim({ onBack }: { onBack: () => void }) {
  const [man, setMan] = useState<'nhan' | 'kho' | Phim>('nhan');
  const gio = useRef(0);
  const het = useRef(false);
  useEffect(() => {
    nghe<{ loai: string }>('cong', (e) => { if (e.loai === 'het') het.current = true; });
    const bo = nghe<{ t?: number }>('gio', (e) => (gio.current = (e as any).t ?? (e as any).gio ?? 0));
    const tt = async () => JSON.parse(await M.trangThai()) as TrangThai;
    const chay = async () => {
      for (;;) {
        const k = JSON.parse(await M.kho()) as Kho;
        if (het.current && k.phim.length >= 1 && k.phim.every((p) => p.dai > 0 || p.loi)) { ghi('KHO', k); break; }
        await ngu(1000);
      }
      await chup('nhan');
      setMan('kho');
      await ngu(1500);
      await chup('kho');
      const k = JSON.parse(await M.kho()) as Kho;
      for (const p of [...k.phim].sort((a, b) => (a.ten < b.ten ? -1 : 1))) {
        ghi('MO', p.ten);
        setMan(p);
        let s = await tt();
        for (let i = 0; i < 90 && !(s.tt === 'playing' && gio.current > 1 && s.phim === p.id); i++) (await ngu(500), (s = await tt()), s.tt === 'error' && (i = 99));
        ghi('PHAT', p.ten, s);
        if (s.tt !== 'playing') { await chup('loi-' + p.ten.replace(' ', '')); setMan('kho'); await ngu(1500); gio.current = 0; continue; }
        await doi(async () => !!(s = await tt()).coHinh); ghi('HINH', p.ten, s.coHinh ? 'DAT' : 'HONG', gio.current);
        await chup('xem-' + p.ten.replace(' ', ''));
        const mong = /hdr10/.test(p.ten) ? 'HDR10' : /hlg/.test(p.ten) ? 'HDR HLG' : '';
        ghi('MAU', p.ten, (s.mau ?? '') === mong ? 'DAT' : 'HONG', s.mau ?? '(trong)');
        if (p.duoi.toLowerCase() === 'mp4') {
          for (const b of ['kenh', 'kieu']) { (globalThis as any).thuBang(b); await ngu(2500); await chup(`bang-${b}`); await ngu(6000); }
          datChu({ font: 'XT15', mau: '#ffe14d' }); await ngu(2000); await chup('bang-vang'); await ngu(6000);
          (globalThis as any).thuBang(''); await ngu(800);
          const cu = caiDat().muc;
          datCaiDat({ muc: 1 });
          for (const m of [1, 2, 3]) { if (m > 1) (globalThis as any).thuMuc(); await ngu(1500); ghi('MUC', p.ten, m, caiDat().muc === m ? 'DAT' : 'HONG'); await chup(`phong-${p.ten.replace(' ', '')}-${m}`); }
          datCaiDat({ muc: cu });
        }
        for (const t of s.tieng ?? []) {
          await M.chonTieng(t.id); await ngu(1500);
          const g = gio.current; await doi(() => gio.current > g + 1); const x = await tt();
          ghi('TIENG', p.ten, t.id, t.ma, t.roi ? 'roi' : 'trong', x.chonTieng === t.id && gio.current > g + 0.8 && !x.loiTieng ? 'DAT' : 'HONG', x.chonTieng ?? null, g, gio.current, x.loiTieng ?? '', x.tt);
        }
        for (const t of s.phuDe ?? []) {
          await M.chonPhuDe(t.id); await ngu(700); const x = await tt();
          ghi('PHUDE', p.ten, t.id, t.ma, t.roi ? 'roi' : 'trong', x.chonPhuDe === t.id ? 'DAT' : 'HONG', x.chonPhuDe ?? null);
          await chup(`sub-${p.duoi}-${t.id}`);
        }
        const tx = await Promise.race([M.tua(30).then(() => 'xong'), ngu(40000).then(() => 'TREO')]); if (tx === 'TREO') ghi('TUATREO', p.ten); await ngu(1000); await doi(() => gio.current > 30.5 && gio.current < 42);
        ghi('TUA', p.ten, gio.current > 30 && gio.current < 45 ? 'DAT' : 'HONG', gio.current);
        setMan('kho'); await ngu(1500); gio.current = 0;
        const c = JSON.parse(await M.trangThai());
        ghi('DONG', p.ten, c.tt);
      }
      if (M.nhatKy) { const u = await M.nhatKy(); ghi('NHATKY', u); }
      ghi('HET');
    };
    void chay().catch((e) => ghi('LOIJS', String(e?.stack ?? e)));
    return bo;
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {man === 'nhan' ? <NhanPhim onBack={onBack} /> : man === 'kho' ? <That onBack={onBack} /> : <Xem key={man.id} phim={man} tuDau onKe={() => {}} onDong={() => {}} docLai={() => {}} />}
    </View>
  );
}
