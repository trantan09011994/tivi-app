import * as DocumentPicker from 'expo-document-picker';
import { useKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Easing, PanResponder, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../apps/kit';
import { turn } from '../turn';
import { Press, tap, Text, thud } from '../ui';
import { CacMuc, TOC } from './CaiDatPhim';
import { ChinhKieu } from './KieuPhuDe';
import { caiDat, datCaiDat, datXem, daXem, dongHo, doNet, laTieng, so1, soKenh, tenMa, tenTieng, useCaiDat } from './luu';
import { Kenh, KhungPhim, May, nghe, Phim, TrangThai } from './may';
import { CAM, Hinh, TenHinh, ThanhKeo, Vien, VongTua } from './parts';

const MUC = ['', 'Vừa khung', 'Vừa màn', 'Kín màn'];
type Bang = '' | 'kenh' | 'kieu' | 'toc' | 'caidat';
const khoaCua = (k: Kenh) => (k.roi ? `roi:${k.ten}` : `trong:${k.id}`);

/** Chưa chọn lần nào thì tự chọn: phụ đề rời trước, rồi tới phụ đề đúng tiếng ưu tiên trong phim. */
export function tuChonPhuDe(ds: Kenh[], uu: 'vie' | 'eng' | 'tat', nho?: string): number {
  if (nho === 'tat') return -1;
  const cu = nho && ds.find((k) => khoaCua(k) === nho);
  if (cu) return cu.id;
  if (uu === 'tat') return -1;
  const roi = ds.filter((k) => k.roi);
  return (roi.find((k) => laTieng(k.ngonNgu, uu)) ?? roi.find((k) => !tenTieng(k.ngonNgu)) ?? ds.find((k) => !k.roi && laTieng(k.ngonNgu, uu)) ?? roi[0])?.id ?? -1;
}

export function Xem({ phim, tuDau, ke, onKe, onDong, docLai }: { phim: Phim; tuDau?: boolean; ke?: Phim; onKe: (p: Phim) => void; onDong: () => void; docLai: () => void }) {
  useKeepAwake('xem-phim');
  const cd = useCaiDat();
  const { width: w, height: h } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ngang = w > h;
  const [tt, setTt] = useState<TrangThai>({ tt: 'loading' });
  const [ghep, setGhep] = useState(false);
  const [loi, setLoi] = useState('');
  const [hien, setHien] = useState(true);
  const [khoa, setKhoa] = useState(false);
  const [bang, setBang] = useState<Bang>('');
  const [toc, setToc] = useState(caiDat().tocDo);
  const [treSub, setTreSub] = useState(daXem(phim.id)?.treSub ?? 0);
  const [treTieng, setTreTieng] = useState(daXem(phim.id)?.treTieng ?? 0);
  const [dem, setDem] = useState(0); // đúp tua đang cộng dồn, âm là lùi
  const [thanh, setThanh] = useState<{ loai: 'sang' | 'tieng'; v: number } | null>(null);
  const [bao, setBao] = useState('');
  const gio = useRef(0);
  const ttR = useRef(tt);
  ttR.current = tt;
  const muc = ngang ? cd.muc : 1;
  const dai = tt.dai || phim.dai;

  // ---- Mở phim ----
  const daChonSub = useRef(false);
  const chuyen = useRef(false);
  const sangTap = (p: Phim) => {
    chuyen.current = true;
    onKe(p);
  };
  const lan = useRef(0);
  const mo = useCallback(async (tu: number) => {
    const n = ++lan.current;
    const x = daXem(phim.id);
    const c = caiDat();
    setLoi('');
    setTt({ tt: 'loading' });
    daChonSub.current = false;
    gio.current = tu;
    try {
      await May?.mo(phim.id, JSON.stringify({
        tu, tieuDe: phim.ten, tocDo: tocR.current, nghen: c.nen, pipTuDong: c.pip, treTieng: x?.treTieng ?? 0,
        tieng: x?.tieng?.startsWith('trong:') ? Number(x.tieng.slice(6)) : undefined,
        ngonNguTieng: c.uuTieng === 'vie' ? ['vie', 'vi'] : c.uuTieng === 'eng' ? ['eng', 'en'] : [],
      }));
    } catch (e) {
      if (n === lan.current) setLoi(String((e as Error).message ?? e));
    }
  }, [phim.id]);
  const tocR = useRef(toc);
  tocR.current = toc;
  useEffect(() => {
    void turn(!(phim.cao > phim.rong));
    const x = daXem(phim.id);
    void mo(!tuDau && caiDat().tiep && x && x.t > 5 && (!x.dai || x.t < x.dai * 0.96) ? x.t : 0);
    const bo = [
      nghe<TrangThai>('trangThai', (e) => (e.phim === undefined || e.phim === phim.id) && setTt(e)),
      nghe<{ t: number }>('gio', (e) => void (gio.current = e.t)),
      nghe<{ dang: boolean }>('ghep', (e) => setGhep(e.dang)),
    ];
    return () => {
      bo.forEach((f) => f());
      luuCho();
      lan.current++;
      void May?.dong(phim.id);
      if (!chuyen.current) void turn(false); // sang tập kế thì giữ nguyên màn ngang
    };
  }, []);

  const luuCho = () => {
    const d = ttR.current.dai || phim.dai;
    if (gio.current > 0 && ttR.current.tt !== 'loading') datXem(phim.id, { t: d && gio.current > d * 0.96 ? 0 : gio.current, dai: d });
  };
  useEffect(() => {
    if (tt.tt === 'paused') luuCho();
    if (tt.tt !== 'playing') return;
    const i = setInterval(luuCho, 5000);
    return () => clearInterval(i);
  }, [tt.tt]);
  useEffect(() => {
    const a = AppState.addEventListener('change', (s) => s !== 'active' && luuCho());
    return () => a.remove();
  }, []);

  // Chọn phụ đề lần đầu khi bộ phát báo danh sách.
  useEffect(() => {
    if (daChonSub.current || !tt.phuDe?.length || tt.tt === 'loading') return;
    daChonSub.current = true;
    void May?.chonPhuDe(tuChonPhuDe(tt.phuDe, cd.uuPhuDe, daXem(phim.id)?.phuDe));
  }, [tt.phuDe?.length, tt.tt]);
  // Tiếng rời đã chọn lần trước mà không phải file đầu tiên.
  const daTieng = useRef(false);
  useEffect(() => {
    if (daTieng.current || !tt.tieng?.length || tt.tt === 'loading') return;
    daTieng.current = true;
    const n = daXem(phim.id)?.tieng;
    const k = n?.startsWith('roi:') && tt.tieng.find((x) => khoaCua(x) === n);
    if (k && k.id !== tt.chonTieng) void May?.chonTieng(k.id);
  }, [tt.tieng?.length, tt.tt]);
  useEffect(() => void May?.kieuChu(JSON.stringify({ ...cd.chu, tre: treSub })), [cd.chu, treSub]);
  useEffect(() => {
    if (tt.loiTieng) nhac(`Tiếng rời: ${tt.loiTieng}`, 5000);
  }, [tt.loiTieng]);

  // Hết phim
  useEffect(() => {
    if (tt.tt !== 'ended') return;
    datXem(phim.id, { t: 0, dai });
    if (caiDat().ke && ke) return sangTap(ke);
    setHien(true);
  }, [tt.tt]);

  const henBao = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nhac = (s: string, ms = 1100) => {
    setBao(s);
    if (henBao.current) clearTimeout(henBao.current);
    henBao.current = setTimeout(() => setBao(''), ms);
  };

  // ---- Tự ẩn nút ----
  const mo1 = useRef(new Animated.Value(1)).current;
  const [cham, setCham] = useState(0); // tăng mỗi lần chạm, để đếm lại từ đầu
  const daCham = () => setCham((x) => x + 1);
  const keoTua = useRef(false);
  useEffect(() => {
    Animated.timing(mo1, { toValue: hien ? 1 : 0, duration: hien ? 160 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [hien]);
  const cho = tt.tt === 'loading' || tt.tt === 'ended' || !!loi;
  useEffect(() => {
    if (!hien || !cd.an || bang || cho) return;
    const t = setTimeout(() => !keoTua.current && setHien(false), cd.an * 1000);
    return () => clearTimeout(t);
  }, [hien, cham, cd.an, bang, cho]);

  // ---- Điều khiển ----
  const chay = tt.tt === 'playing' || tt.tt === 'seeking';
  const phatDung = () => {
    if (tt.tt === 'ended') return void mo(0);
    void May?.phat(!chay);
  };
  const tuaDen = (t: number) => {
    const d = ttR.current.dai || phim.dai;
    const x = Math.max(0, d ? Math.min(d - 1, t) : t);
    gio.current = x;
    void May?.tua(x);
    return x;
  };
  const datMuc = (m: number) => {
    datCaiDat({ muc: m });
    nhac(MUC[m]);
  };
  const datToc = (v: number) => {
    setToc(v);
    void May?.tocDo(v);
  };

  // ---- Cử chỉ trên hình ----
  const R = useRef({ w, h, ngang, khoa, cd, hien, toc, muc, bang, chay });
  R.current = { w, h, ngang, khoa, cd, hien, toc, muc, bang, chay };
  const den = useRef({ tuaDen, datMuc, phatDung });
  den.current = { tuaDen, datMuc, phatDung };
  const demTai = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pan = useMemo(() => {
    let kieu: '' | 'sang' | 'tieng' | 'tua' | 'hai' | 'giu' | 'bo' = '';
    let goc = 0;
    let hai = 0;
    let haiLuc = 0;
    let giu: ReturnType<typeof setTimeout> | null = null;
    let don: ReturnType<typeof setTimeout> | null = null;
    let chamLuc = 0;
    let phia = 0;
    let cong = 0;
    let congLuc = 0;
    let gui = 0;
    let ttSang: [number, number] = [0.5, 0.5];
    const xoaGiu = () => giu && (clearTimeout(giu), (giu = null));
    const cach = (t: { pageX: number; pageY: number }[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
    const tuaDon = (p: number) => {
      const b = R.current.cd.dup * p;
      const lien = Date.now() - congLuc < 900 && Math.sign(cong) === p;
      cong = lien ? cong + b : b;
      congLuc = Date.now();
      setDem(cong);
      tap();
      den.current.tuaDen(gio.current + b);
      if (demTai.current) clearTimeout(demTai.current);
      demTai.current = setTimeout(() => setDem(0), 850);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        kieu = '';
        hai = 0;
        void May?.sangTieng().then((v) => (ttSang = v)).catch(() => {});
        xoaGiu();
        if (!R.current.khoa && R.current.cd.giu2x && R.current.chay)
          giu = setTimeout(() => {
            if (kieu) return;
            kieu = 'giu';
            thud();
            void May?.tocDo(2);
            setBao('2x');
          }, 380);
      },
      onPanResponderMove: (e, g) => {
        const r = R.current;
        const t = e.nativeEvent.touches;
        if (r.khoa) return;
        if (t.length >= 2) {
          // Như trình phát tivi: kéo hai ngón ra là phóng một mức, chụm lại là lùi một mức, chỉ khi xem ngang.
          if (kieu === '' || kieu === 'hai') {
            xoaGiu();
            kieu = 'hai';
            haiLuc = Date.now();
            const d = cach(t as unknown as { pageX: number; pageY: number }[]);
            if (!hai) hai = d;
            const k = d / hai;
            if (r.ngang && k > 1.15) {
              if (r.muc < 3) den.current.datMuc(r.muc + 1);
              hai = d;
            } else if (r.ngang && k < 0.87) {
              if (r.muc > 1) den.current.datMuc(r.muc - 1);
              hai = d;
            }
          }
          return;
        }
        if (kieu === 'hai' || kieu === 'giu' || kieu === 'bo') return;
        if (kieu === '') {
          if (Math.hypot(g.dx, g.dy) < 12) return;
          xoaGiu();
          if (Math.abs(g.dx) > Math.abs(g.dy)) {
            kieu = r.cd.vuotNgang ? 'tua' : 'bo';
            goc = gio.current;
          } else if (!r.cd.vuotDoc || g.y0 < 24 || g.y0 > r.h - 24) kieu = 'bo'; // mép trên, dưới để cho Trung tâm điều khiển và thanh nhà
          else {
            kieu = g.x0 < r.w / 2 ? 'sang' : 'tieng';
            goc = kieu === 'sang' ? ttSang[0] : ttSang[1];
          }
        }
        if (kieu === 'tua') {
          const s = Math.round((g.dx / r.w) * 90);
          const d = ttR.current.dai || phim.dai;
          const x = Math.max(0, d ? Math.min(d - 1, goc + s) : goc + s);
          setBao(`${s >= 0 ? '+' : '-'}${dongHo(Math.abs(s))}  ·  ${dongHo(x)}`);
        } else if (kieu === 'sang' || kieu === 'tieng') {
          const v = Math.min(1, Math.max(0, goc - g.dy / (r.h * 0.75)));
          setThanh({ loai: kieu, v });
          if (Date.now() - gui > 30 || v === 0 || v === 1) {
            gui = Date.now();
            void (kieu === 'sang' ? May?.datSang(v) : May?.datTieng(v));
          }
        }
      },
      onPanResponderRelease: (e, g) => {
        xoaGiu();
        const r = R.current;
        const k = kieu;
        kieu = '';
        if (k === 'giu') {
          void May?.tocDo(r.toc);
          setBao('');
          return;
        }
        if (k === 'tua') {
          setBao('');
          den.current.tuaDen(goc + Math.round((g.dx / r.w) * 90));
          return;
        }
        if (k === 'sang' || k === 'tieng') return void setTimeout(() => setThanh(null), 500);
        if (k === 'hai' || k === 'bo' || Date.now() - haiLuc < 80) return;
        // Chạm: một cái hiện hay ẩn nút, đúp hai bên thì tua, đúp giữa thì phát hay dừng.
        if (r.khoa) return setHien((v) => !v);
        const x = e.nativeEvent.pageX / r.w;
        const p = x < 0.38 ? -1 : x > 0.62 ? 1 : 0;
        const now = Date.now();
        if (p && now - congLuc < 800 && Math.sign(cong) === p) return tuaDon(p); // đang tua dồn: mỗi chạm thêm là một lần nữa
        if (now - chamLuc < 280 && phia === p) {
          if (don) clearTimeout(don);
          don = null;
          chamLuc = 0;
          if (p) tuaDon(p);
          else den.current.phatDung();
          return;
        }
        chamLuc = now;
        phia = p;
        if (r.bang) return void setBang('');
        // Đang ẩn thì hiện ngay cho nhạy; đang hiện thì đợi xem có phải bấm đúp không rồi mới ẩn.
        if (!r.hien) return setHien(true), daCham();
        don = setTimeout(() => setHien(false), 280);
      },
      onPanResponderTerminate: () => {
        xoaGiu();
        if (kieu === 'giu') void May?.tocDo(R.current.toc);
        kieu = '';
        setBao('');
        setThanh(null);
      },
    });
  }, []);

  // ---- Phụ đề, tiếng ----
  const chonSub = (k: Kenh | null) => {
    datXem(phim.id, { phuDe: k ? khoaCua(k) : 'tat' });
    void May?.chonPhuDe(k ? k.id : -1);
  };
  const chonTieng = (k: Kenh) => {
    datXem(phim.id, { tieng: khoaCua(k) });
    void May?.chonTieng(k.id);
  };
  const moFile = async (loai: 'phude' | 'tieng') => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
      if (r.canceled) return;
      const f = r.assets[0];
      const dung = loai === 'phude' ? /\.(srt|ass|ssa|vtt|sup)$/i : /\.(flac|mp3|m4a|aac|ac3|eac3|ec3|dts|dtshd|wav|ogg|oga|opus|mka|thd)$/i;
      if (!dung.test(f.name)) return Alert.alert(loai === 'phude' ? 'Đây không phải file phụ đề' : 'Đây không phải file âm thanh', loai === 'phude' ? 'Nhận .srt, .ass, .ssa, .vtt, .sup' : 'Nhận .flac, .mp3, .m4a, .aac, .ac3, .eac3, .dts, .wav, .ogg, .opus, .mka');
      const file = await May!.nhap(f.uri, f.name, phim.id);
      docLai();
      if (loai === 'phude') {
        await May!.themPhuDe(file);
        datXem(phim.id, { phuDe: `roi:${file}` });
      } else {
        // Tiếng rời phải ghép lại từ đầu nên mở lại phim đúng chỗ đang xem.
        datXem(phim.id, { tieng: `roi:${file.split('/').pop()!.replace(/\.[^.]+$/, '')}` });
        daTieng.current = false;
        setBang('');
        await mo(gio.current);
      }
    } catch (e) {
      Alert.alert('Không mở được file', String((e as Error).message ?? e));
    }
  };

  const rongBang = ngang ? Math.min(w * 0.6, bang === 'kenh' ? 550 : 470) : w;
  const le = { left: Math.max(insets.left, 16), right: Math.max(insets.right, 16) };
  const dayNut = ngang ? 104 : 0;
  const thongTin = [phim.duoi, doNet(phim.rong, phim.cao), !tt.giaiMa ? '' : `giải mã bằng ${tt.giaiMa.endsWith('(HW)') ? 'chip' : 'CPU'}`].filter(Boolean).join(' · ');

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', zIndex: 80 }]}>
      <StatusBar style="light" hidden={ngang || !hien} />
      {KhungPhim && <KhungPhim style={StyleSheet.absoluteFill} muc={muc} day={hien && !khoa && !bang ? dayNut : 0} phai={bang && ngang ? rongBang : 0} />}
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers} accessibilityLabel="Hình phim" />

      {(tt.tt === 'loading' || ghep) && !loi && (
        <View pointerEvents="none" style={st.giua}><ActivityIndicator size="large" color="#fff" />{ghep && <Text style={{ marginTop: 12, fontSize: 15, fontWeight: '600' }}>Đang ghép tiếng rời</Text>}</View>
      )}
      {!!loi && (
        <View style={[st.giua, { gap: 14, padding: 40 }]} pointerEvents="box-none">
          <Text style={{ fontSize: 17, fontWeight: '700' }}>Không phát được phim này</Text>
          <Text style={{ fontSize: 14, color: '#c8ccd0', textAlign: 'center' }} numberOfLines={4}>{loi}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}><Vien on onPress={() => void mo(gio.current)}>Thử lại</Vien><Vien onPress={onDong}>Đóng</Vien></View>
        </View>
      )}

      {dem !== 0 && (
        <View pointerEvents="none" style={[st.dem, dem > 0 ? { right: 0, borderTopLeftRadius: h, borderBottomLeftRadius: h } : { left: 0, borderTopRightRadius: h, borderBottomRightRadius: h }, { width: w * 0.34 }]}>
          <View style={{ flexDirection: 'row', transform: [{ scaleX: dem > 0 ? 1 : -1 }] }}>{[0, 1, 2].map((i) => <Hinh key={i} n="play" s={24} dac w={1} />)}</View>
          <Text style={{ fontSize: 20, fontWeight: '700', marginTop: 4 }}>{dem > 0 ? '+' : '-'}{Math.abs(dem)} giây</Text>
        </View>
      )}
      {thanh && (
        <View pointerEvents="none" style={[st.cot, thanh.loai === 'sang' ? { left: le.left + 8 } : { right: le.right + 8 }, { top: h / 2 - 100 }]}>
          <View style={{ flex: 1, width: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.27)', justifyContent: 'flex-end' }}><View style={{ height: `${thanh.v * 100}%`, borderRadius: 3, backgroundColor: '#fff' }} /></View>
          <Hinh n={thanh.loai === 'sang' ? 'sun' : 'audio'} s={22} />
        </View>
      )}
      {!!bao && <View pointerEvents="none" style={[st.bao, { top: ngang ? 24 : insets.top + 64 }]}><Text style={{ fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{bao}</Text></View>}

      {!khoa && !loi && (
        <Animated.View pointerEvents={hien && !bang ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity: bang ? 0 : mo1 }]} onTouchStart={daCham}>
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.72)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: ngang ? 130 : insets.top + 110 }} />
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ngang ? 170 : 230 }} />
          <View pointerEvents="box-none" style={[st.hangTren, { top: ngang ? 10 : insets.top + 4, left: le.left - 8, right: le.right - 8 }]}>
            <NutIcon n="down" s={28} label="Đóng phim" onPress={onDong} />
            <View style={{ flex: 1 }} pointerEvents="none"><Text style={{ fontSize: 17, fontWeight: '700' }} numberOfLines={1}>{phim.ten}</Text><Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>{thongTin}</Text></View>
            {tt.coPip && <NutIcon n="pip" s={25} label="Cửa sổ nhỏ" onPress={() => void May?.pip()} />}
            <NutIcon n="lock" label="Khóa màn" onPress={() => (setKhoa(true), setHien(true), nhac('Đã khóa chạm'))} />
            <NutIcon n="gear" s={25} label="Cài đặt" onPress={() => setBang('caidat')} />
          </View>
          {tt.tt !== 'loading' && (
            <View pointerEvents="box-none" style={[st.giua, { flexDirection: 'row', gap: ngang ? 70 : 34 }]}>
              <Press label={`Lùi ${cd.nut} giây`} onPress={() => void tuaDen(gio.current - cd.nut)} style={st.tua}><VongTua n={cd.nut} /></Press>
              <Press label={chay ? 'Tạm dừng' : 'Phát'} onPress={phatDung} style={st.phat}>{chay ? <Hinh n="pause" s={42} w={3.2} /> : <View style={{ marginLeft: 4 }}><Hinh n="play" s={40} dac w={1.5} /></View>}</Press>
              <Press label={`Tới ${cd.nut} giây`} onPress={() => void tuaDen(gio.current + cd.nut)} style={st.tua}><VongTua n={cd.nut} toi /></Press>
            </View>
          )}
          <View pointerEvents="box-none" style={{ position: 'absolute', left: le.left, right: le.right, bottom: ngang ? Math.max(insets.bottom - 9, 8) : insets.bottom + 10 }}>
            <Tua dai={dai} gio={gio} hien={hien} onBat={() => void (keoTua.current = true)} onTha={(t) => { keoTua.current = false; daCham(); tuaDen(t); }} />
            <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', gap: ngang ? 22 : 12 }}>
                <NutChu n="sub" chu="Phụ đề" onPress={() => setBang('kenh')} />
                <NutChu n="audio" chu="Tiếng" onPress={() => setBang('kenh')} />
              </View>
              <View style={{ flexDirection: 'row', gap: ngang ? 22 : 12 }}>
                {ngang && ke && <NutChu n="next" chu="Tập kế" onPress={() => sangTap(ke)} />}
                <NutChu n="speed" chu={TOC.find((x) => x[0] === toc)?.[1] ?? `${toc}x`} onPress={() => setBang('toc')} />
                {ngang && <NutChu n="full" chu={MUC[muc]} onPress={() => datMuc((muc % 3) + 1)} />}
              </View>
            </View>
          </View>
        </Animated.View>
      )}
      {khoa && hien && (
        <Press label="Giữ để mở khóa" onPress={() => nhac('Giữ nút khóa để mở')} onLongPress={() => (setKhoa(false), setHien(true), daCham())} style={[st.moKhoa, { left: le.left, top: h / 2 - 28 }]}><Hinh n="lock" s={26} /></Press>
      )}

      {!!bang && (
        <View style={ngang ? { position: 'absolute', top: 0, bottom: 0, right: 0, width: rongBang } : { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: h * 0.62 }}>
          <View style={[{ backgroundColor: 'rgba(12,13,14,0.95)', flexShrink: 1 }, ngang ? { flex: 1 } : { borderTopLeftRadius: 22, borderTopRightRadius: 22 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingLeft: 20, paddingRight: ngang ? le.right : 8, paddingTop: 8 }}>
              <Text style={{ fontSize: 20, fontWeight: '700' }}>{bang === 'kenh' ? 'Phụ đề và tiếng' : bang === 'kieu' ? 'Kiểu phụ đề' : bang === 'toc' ? 'Tốc độ' : 'Cài đặt'}</Text>
              <NutIcon n="close" label="Đóng bảng" onPress={() => setBang('')} />
            </View>
            <ScrollView contentContainerStyle={{ paddingLeft: bang === 'caidat' ? 0 : 20, paddingRight: bang === 'caidat' ? (ngang ? le.right - 16 : 0) : ngang ? le.right : 20, paddingBottom: insets.bottom + 18 }}>
              {bang === 'kenh' && (
                <View style={{ flexDirection: 'row', gap: 24 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.tuaBang}>Phụ đề</Text>
                    <Chon ten="Tắt" on={(tt.chonPhuDe ?? -1) < 0} onPress={() => chonSub(null)} />
                    {tt.phuDe?.map((k) => <Chon key={k.id} ten={k.roi ? k.ten.split('/').pop()! : tenTieng(k.ngonNgu) || k.ten || `Phụ đề ${k.id}`} phu={k.roi ? 'File rời' : ['Trong phim', tenMa(k.ma), tenTieng(k.ngonNgu) && k.ten !== tenTieng(k.ngonNgu) ? k.ten : ''].filter(Boolean).join(' · ')} on={k.id === tt.chonPhuDe} onPress={() => chonSub(k)} />)}
                    <Lech ten="Lệch sub" v={treSub} dat={(v) => (setTreSub(v), datXem(phim.id, { treSub: v }))} />
                    <Lenh chu="Kiểu chữ, font" cam onPress={() => setBang('kieu')} />
                    <Lenh chu="Mở file phụ đề" onPress={() => void moFile('phude')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.tuaBang}>Kênh tiếng</Text>
                    {tt.tieng?.map((k) => <Chon key={k.id} ten={k.roi ? k.ten : tenTieng(k.ngonNgu) || k.ten || `Tiếng ${k.id}`} phu={[k.roi ? 'File rời' : tenTieng(k.ngonNgu) && k.ten !== tenTieng(k.ngonNgu) ? k.ten : '', `${tenMa(k.ma)} ${soKenh(k.kenh)}`.trim(), k.atmos ? 'Atmos' : ''].filter(Boolean).join(' · ')} on={k.id === tt.chonTieng} onPress={() => chonTieng(k)} />)}
                    {!tt.tieng?.length && <Text style={{ color: C.grey, fontSize: 16, paddingVertical: 12 }}>Phim này không có tiếng</Text>}
                    <Lech ten="Lệch tiếng" v={treTieng} dat={(v) => (setTreTieng(v), datXem(phim.id, { treTieng: v }), void May?.treTieng(v))} />
                    <Lenh chu="Mở file âm thanh" onPress={() => void moFile('tieng')} />
                  </View>
                </View>
              )}
              {bang === 'kieu' && <ChinhKieu hep={ngang} />}
              {bang === 'toc' && TOC.map(([v, t]) => <Chon key={v} ten={v === 1 ? 'Bình thường, 1x' : t} on={v === toc} onPress={() => datToc(v)} />)}
              {bang === 'caidat' && <MayNong />}
              {bang === 'caidat' && <CacMuc trongPhim onKieu={() => setBang('kieu')} />}
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}

/** Chip nào đang giải mã và máy nóng tới đâu; chỉ hỏi máy khi bảng Cài đặt đang mở. */
function MayNong() {
  const [x, setX] = useState<TrangThai | null>(null);
  useEffect(() => {
    const hoi = () => void May?.trangThai().then((s) => setX(JSON.parse(s) as TrangThai)).catch(() => {});
    hoi();
    const i = setInterval(hoi, 3000);
    return () => clearInterval(i);
  }, []);
  if (!x) return null;
  const n = Math.min(3, x.nhiet ?? 0);
  return (
    <Text style={{ fontSize: 16, lineHeight: 23, color: C.grey, marginHorizontal: 20, marginTop: 4 }}>
      Máy đang <Text style={{ fontWeight: '700', color: ['#6cc49b', '#e9b44c', CAM, '#ff8d86'][n] }}>{['mát', 'hơi ấm', 'nóng', 'rất nóng'][n]}</Text>
      {x.giaiMa ? ` · ${/\(SW\)|libavcodec|dav1d/i.test(x.giaiMa) ? 'giải mã bằng CPU, tốn pin hơn' : 'giải mã bằng chip, nhẹ máy'}` : ''}
    </Text>
  );
}

/** Thanh tua tự nghe giờ phát, để cả màn không vẽ lại 4 lần mỗi giây. */
function Tua({ dai, gio, hien, onBat, onTha }: { dai: number; hien: boolean; gio: { current: number }; onBat: () => void; onTha: (t: number) => void }) {
  const [t, setT] = useState(gio.current);
  const [keo, setKeo] = useState<number | null>(null);
  const vua = useRef(0); // vừa thả tay: bỏ qua giờ cũ còn gửi về, thanh không giật lùi
  // Nút đang ẩn thì không vẽ lại thanh tua, đỡ tốn pin.
  useEffect(() => {
    if (!hien) return;
    if (Date.now() - vua.current > 700) setT(gio.current);
    return nghe<{ t: number }>('gio', (e) => Date.now() - vua.current > 700 && setT(e.t));
  }, [hien]);
  const x = keo ?? t;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={st.gio}>{dongHo(x)}</Text>
      <ThanhKeo label="Tua phim" v={dai ? t / dai : 0} nen="rgba(255,255,255,0.33)" nut={18} mauNut={CAM} cao={40} onBat={onBat} onKeo={(v) => setKeo(v * dai)} onTha={(v) => { vua.current = Date.now(); setT(v * dai); setKeo(null); onTha(v * dai); }} />
      <Text style={[st.gio, { textAlign: 'right' }]}>-{dongHo(Math.max(0, dai - x))}</Text>
    </View>
  );
}

const NutIcon = ({ n, s = 24, label, onPress }: { n: TenHinh; s?: number; label: string; onPress: () => void }) => <Press label={label} onPress={onPress} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Hinh n={n} s={s} /></Press>;
const NutChu = ({ n, chu, onPress }: { n: TenHinh; chu: string; onPress: () => void }) => <Press label={chu} onPress={onPress} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Hinh n={n} s={22} /><Text style={{ fontSize: 15, fontWeight: '600' }}>{chu}</Text></Press>;
const Chon = ({ ten, phu, on, onPress }: { ten: string; phu?: string; on: boolean; onPress: () => void }) => (
  <Press label={ten} onPress={onPress} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)', paddingVertical: 5 }}>
    <View style={{ flex: 1 }}><Text style={{ fontSize: 17, fontWeight: on ? '700' : '500', color: on ? CAM : '#fff' }} numberOfLines={2}>{ten}</Text>{!!phu && <Text style={{ fontSize: 14, color: C.grey, marginTop: 1 }} numberOfLines={1}>{phu}</Text>}</View>
    {on && <Hinh n="check" s={20} c={CAM} w={2.6} />}
  </Press>
);
const Lenh = ({ chu, cam, onPress }: { chu: string; cam?: boolean; onPress: () => void }) => <Press label={chu} onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 17, fontWeight: '600', color: cam ? CAM : '#fff' }}>{chu}</Text></Press>;
const Lech = ({ ten, v, dat }: { ten: string; v: number; dat: (v: number) => void }) => {
  const doi = (d: number) => dat(Math.round((v + d) * 10) / 10);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginTop: 8 }}>
      <Text style={{ fontSize: 15, flexShrink: 1 }}>{ten}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Press label={`${ten}, sớm hơn`} onPress={() => doi(-0.1)} onLongPress={() => doi(-1)} style={st.lech}><Text style={{ fontSize: 18, fontWeight: '700' }}>-</Text></Press>
        <Press label={`${ten}, về 0`} onPress={() => dat(0)} style={{ minWidth: 46, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 15, fontVariant: ['tabular-nums'] }}>{so1(v)}s</Text></Press>
        <Press label={`${ten}, muộn hơn`} onPress={() => doi(0.1)} onLongPress={() => doi(1)} style={st.lech}><Text style={{ fontSize: 18, fontWeight: '700' }}>+</Text></Press>
      </View>
    </View>
  );
};

const st = StyleSheet.create({
  giua: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  hangTren: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6 },
  tua: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center' },
  phat: { width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  gio: { fontSize: 14, fontWeight: '600', minWidth: 46, fontVariant: ['tabular-nums'] },
  dem: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  cot: { position: 'absolute', width: 44, height: 200, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', paddingVertical: 13, gap: 10 },
  bao: { position: 'absolute', alignSelf: 'center', maxWidth: '80%', backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 },
  moKhoa: { position: 'absolute', width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  tuaBang: { fontSize: 16, fontWeight: '700', color: C.grey, marginTop: 4, marginBottom: 4 },
  lech: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1c1d20', alignItems: 'center', justifyContent: 'center' },
});
