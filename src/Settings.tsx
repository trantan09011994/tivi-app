import { memo, ReactNode, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, PanResponder, ScrollView, ScrollViewInstance, StyleSheet, Switch, ViewInstance, TextInput, View } from 'react-native';
import app from '../app.json';
import { COMMIT } from './build';
import { byId, Channel, CHANNELS, GROUPS } from './channels';
import { DragList, Scroller } from './DragList';
import { junk, sweep } from './clean';
import { checkAll, Mark, stopCheck, useCheck } from './fix';
import { Prefs, resetOrder, setPrefs, useChannels, usePrefs } from './prefs';
import { clearTemp, freeGB, savePending, tempInfo, useRec } from './rec/store';
import { Icon, Logo, Press, Text } from './ui';
import { WebView } from 'react-native-webview';
import { checkPlan, forgetAll } from './api';
import { goiText } from './VtvgoKeep';
import { clearVtvgo, isTemp, loadPair, onSession, type Pair, QUICK, READ_SESSION, restoreScript, useGoi, useVtvgo, vtvgoLog, vtvgoPage, WIPE } from './vtvgo';
import { backupCookies, keepCookies } from './cookiekeep';
import { G, useGlass } from './glass';
import { AcctSheet, type AcctSite } from './AcctWeb';
import { NativeSheet } from './browser/parts';
import { Picker } from './sites';
import { openInTab } from './yt';
import { clearErrors, ErrRow, readErrors } from './errlog';

const GREY = '#8a8f94';
const ROW = 52;
const size = (b: number) => (b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1)} GB`);

// Trang trượt vào từ bên phải, vẫn thấy kênh đang phát ở trên.
export const Settings = memo(Panel);
function Panel({ open, close, W, bottom, onView, onVtv, toAcct, }: { open: boolean; close: () => void; W: number; bottom: number; onView: () => void; onVtv: (g: 'VTV' | 'THVL' | 'HTV') => void; toAcct?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  const [alive, setAlive] = useState(false);
  const [sort, setSort] = useState(false);
  const [links, setLinks] = useState(false);
  const [acct, setAcct] = useState(false);
  useEffect(() => {
    if (open) setAlive(true);
    else go(v, 0, () => (setAlive(false), setAcct(false)));
    // Mở từ tab VTVgo+ hay ô kênh nước ngoài: vào thẳng trang Tài khoản VTVgo.
    if (open && toAcct) setAcct(true);
  }, [open]);
  useEffect(() => {
    if (alive) go(v, 1);
  }, [alive]);
  if (!alive) return null;
  const x = v.interpolate({ inputRange: [0, 1], outputRange: [W, 0] });
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 10, backgroundColor: '#000', transform: [{ translateX: x }] }]}>
      <Main close={close} bottom={bottom} onSort={() => setSort(true)} onLinks={() => setLinks(true)} onAcct={() => setAcct(true)} onView={onView} onVtv={onVtv} />
      <Swipe v={v} W={W} close={close} />
      <Slide open={sort} W={W} close={() => setSort(false)}>
        <Sort close={() => setSort(false)} bottom={bottom} />
      </Slide>
      <Slide open={links} W={W} close={() => setLinks(false)}>
        <Links close={() => setLinks(false)} bottom={bottom} />
      </Slide>
      <Slide open={acct} W={W} close={() => setAcct(false)}>
        <Account close={() => setAcct(false)} bottom={bottom} />
      </Slide>
    </Animated.View>
  );
}

const go = (v: Animated.Value, toValue: number, end?: () => void) => Animated.timing(v, { toValue, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => finished && end?.());

// Vuốt từ mép trái sang phải để về trang trước, như iPhone: trang chạy theo ngón tay,
// thả quá một phần ba bề ngang (hoặc vuốt nhanh) thì về, chưa tới thì trượt lại chỗ cũ.
function Swipe({ v, W, close }: { v: Animated.Value; W: number; close: () => void }) {
  const at = useRef({ W, close });
  at.current = { W, close };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => g.dx > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => v.setValue(1 - Math.max(0, g.dx) / at.current.W),
      onPanResponderRelease: (_, g) => {
        if (g.dx > at.current.W / 3 || (g.vx > 0.5 && g.dx > 20)) at.current.close();
        else go(v, 1);
      },
      onPanResponderTerminate: () => go(v, 1),
    }),
  ).current;
  return <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 22, zIndex: 20 }} {...pan.panHandlers} />;
}

function Slide({ open, W, close, children }: { open: boolean; W: number; close: () => void; children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  const [alive, setAlive] = useState(false);
  useEffect(() => {
    if (open) setAlive(true);
    else go(v, 0, () => setAlive(false));
  }, [open]);
  useEffect(() => {
    if (alive) go(v, 1);
  }, [alive]);
  if (!alive) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [W, 0] }) }] }]}>
      {children}
      <Swipe v={v} W={W} close={close} />
    </Animated.View>
  );
}

const Head = ({ title, back, close }: { title: string; back: string; close: () => void }) => (
  <View style={st.head}>
    <Press label={back} onPress={close} style={st.back}><Icon name="prev" size={20} /></Press>
    <Text style={{ flex: 1, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>{title}</Text>
  </View>
);
const Note = ({ children }: { children: ReactNode }) => <Text style={st.note}>{children}</Text>;

// Kiểu Cài đặt của iPhone: nhóm có tiêu đề nhỏ, mỗi dòng một ô biểu tượng màu dịu, chữ ngắn một dòng.
const Group = ({ title, children }: { title: string; children: ReactNode[] | ReactNode }) => {
  const glass = useGlass();
  const rows = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={st.gh}>{title}</Text>
      <View style={[st.list, glass && G.card]}>
        {rows.map((r, i) => (
          <View key={i}>
            {i > 0 && <View style={[st.sep, glass && G.line]} />}
            {r}
          </View>
        ))}
      </View>
    </View>
  );
};
type IconName = Parameters<typeof Icon>[0]['name'];
function Row({ icon, tint, title, sub, right, onPress, label }: { icon: IconName; tint: string; title: string; sub?: string; right?: ReactNode; onPress?: () => void; label?: string }) {
  const body = (
    <View style={st.row}>
      <View style={[st.ic, { backgroundColor: tint }]}><Icon name={icon} size={17} /></View>
      <View style={{ flex: 1 }}>
        <Text style={st.t} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={st.sub} numberOfLines={1}>{sub}</Text>}
      </View>
      {right}
      {!!onPress && <Icon name="next" size={15} color={GREY} />}
    </View>
  );
  return onPress ? <Press label={label ?? title} onPress={onPress}>{body}</Press> : body;
}
// Nút chia đoạn nằm cuối dòng.
function Seg<K extends keyof Prefs>({ label, k, items, after }: { label: string; k: K; items: [Prefs[K], string][]; after?: () => void }) {
  const p = usePrefs();
  return (
    <View style={[st.seg, p.glass && G.pill]}>
      {items.map(([v, t]) => (
        <Press
          key={t}
          label={`${label}: ${t}`}
          onPress={() => {
            if (p[k] === v) return;
            setPrefs({ [k]: v } as Partial<Prefs>);
            after?.();
          }}
          style={[st.opt, p[k] === v && (p.glass ? G.sel : { backgroundColor: '#2a2c2f' })]}>
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: p[k] === v ? '#eceef0' : GREY }} numberOfLines={1}>{t}</Text>
        </Press>
      ))}
    </View>
  );
}
function Toggle({ label, k }: { label: string; k: 'skip' | 'turn' | 'glass' }) {
  const p = usePrefs();
  return <Switch accessibilityLabel={label} value={p[k]} onValueChange={(v) => setPrefs({ [k]: v } as Partial<Prefs>)} trackColor={{ true: '#6cc49b', false: '#3a3c40' }} thumbColor="#fff" ios_backgroundColor="#3a3c40" />;
}
const hm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// Màu ô biểu tượng: dịu, không chói trên nền đen.
const TINT = { blue: '#3d6ea8', amber: '#a87a2f', violet: '#6a5aa8', red: '#a8463f', teal: '#2f8291', green: '#3f8a63', grey: '#4a4d52' };

function Main({ close, bottom, onSort, onLinks, onAcct, onView, onVtv }: { close: () => void; bottom: number; onSort: () => void; onLinks: () => void; onAcct: () => void; onView: () => void; onVtv: (g: 'VTV' | 'THVL' | 'HTV') => void }) {
  const glass = useGlass();
  const chk = useCheck();
  const vg = useVtvgo();
  const goi = useGoi();
  const marks = Object.values(chk.marks);
  const good = marks.filter((m) => m === 'ok' || m === 'sua').length;
  const p = usePrefs();
  const rec = useRec();
  const [temp, setTemp] = useState(tempInfo);
  const [album, setAlbum] = useState(p.album);
  const [web, setWeb] = useState<AcctSite | null>(null); // 4.7.2: Tài khoản TV360 / YouTube
  const [trang, setTrang] = useState(false); // 4.7.4: danh sách trang xem phim khác (trước ở nút "YouTube ▾" trong thẻ)
  const free = freeGB();
  useEffect(() => setTemp(tempInfo()), [!rec]);
  const saveAlbum = () => {
    const a = album.trim() || 'Xem Tivi';
    setAlbum(a);
    setPrefs({ album: a });
  };
  const clean = () => {
    const wipe = () => {
      clearTemp();
      setTemp(tempInfo());
    };
    if (!temp.pending) return Alert.alert('Xóa file tạm?', `Giải phóng ${size(temp.bytes)}. Bản ghi đã vào Ảnh không bị ảnh hưởng.`, [{ text: 'Thôi', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: wipe }]);
    Alert.alert('Còn bản ghi chưa lưu', `Có ${temp.pending} bản ghi chưa vào được Ảnh. Xóa là mất luôn, không lấy lại được.`, [
      { text: 'Thôi', style: 'cancel' },
      { text: 'Lưu vào Ảnh', onPress: () => void savePending().then(() => setTemp(tempInfo())) },
      { text: 'Xóa hết', style: 'destructive', onPress: wipe },
    ]);
  };
  const gone = p.hidden.length;
  const [trash, setTrash] = useState(() => junk().all);
  const [swept, setSwept] = useState(0);
  const [errs, setErrs] = useState<ErrRow[]>([]);
  const [errOpen, setErrOpen] = useState(false);
  useEffect(() => void readErrors().then(setErrs), []);
  const tidy = () => {
    const j = junk();
    if (j.all < 1e6) return Alert.alert('Không có gì cần dọn', `Rác hiện chỉ ${size(j.all)}.`);
    Alert.alert('Dọn rác?', `Bộ nhớ đệm ${size(j.cache)}${j.rec ? `, file ghi thừa ${size(j.rec)}` : ''}. Cài đặt, bản ghi chờ lưu và lựa chọn đủ 18 tuổi vẫn giữ nguyên. Kênh đang xem không bị dừng.`, [
      { text: 'Thôi', style: 'cancel' },
      {
        text: 'Dọn',
        style: 'destructive',
        onPress: () => {
          setSwept(Math.max(1, sweep()));
          setTrash(junk().all);
          setTemp(tempInfo());
        },
      },
    ]);
  };
  const linkSub = chk.run ? `Đang dò ${chk.done}/${marks.length}` : chk.at ? `${hm(chk.at)} · ${good}/${marks.length} tốt` : 'Dò mọi kênh, tự sửa link lỗi';
  return (
    <View style={{ flex: 1 }}>
      <AcctSheet site={web} close={() => setWeb(null)} />
      <NativeSheet open={trang} close={() => setTrang(false)}>
        <View style={{ flex: 1, backgroundColor: '#000', paddingTop: 16 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', textAlign: 'center', marginBottom: 4 }}>Trang xem phim khác</Text>
          <View style={{ flex: 1 }}><Picker now="" bottom={20} onPick={(x) => (setTrang(false), close(), x && setTimeout(() => openInTab(`${x.id} ${x.url}`), 350))} /></View>
        </View>
      </NativeSheet>
      <Head title="Cài đặt" back="Đóng cài đặt" close={close} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: bottom + 24 }}>
        <Group title="Phát">
          <Row icon="hd" tint={TINT.blue} title="Xem" sub="Tự động: luôn 1080p trước, mạng yếu mới hạ" right={<Seg label="Chất lượng khi xem" k="view" items={[[0, 'Tự động'], [1080, '1080p'], [720, '720p']]} after={onView} />} />
          <Row icon="skip" tint={TINT.amber} title="Tự bỏ qua quảng cáo" right={<Toggle label="Tự bấm Bỏ qua quảng cáo" k="skip" />} />
          <Row icon="turn" tint={TINT.violet} title="Xoay theo máy" right={<Toggle label="Xoay theo máy" k="turn" />} />
        </Group>

        <Group title="Ghi">
          <Row icon="rec" tint={TINT.red} title="Bấm Ghi là ghi" sub="Ghi luôn, không hỏi" right={<Seg label="Bấm Ghi là ghi" k="end" items={[['het', 'Hết chương trình'], ['dung', 'Đến khi dừng']]} />} />
          <Row icon="rec" tint={TINT.red} title="Chất lượng" right={<Seg label="Chất lượng ghi" k="rec" items={[[0, 'Gốc'], [720, '720p'], [480, '480p']]} />} />
          <Row icon="photo" tint={TINT.teal} title="Album lưu" right={<TextInput accessibilityLabel="Tên album" value={album} onChangeText={setAlbum} onEndEditing={saveAlbum} onBlur={saveAlbum} maxLength={40} maxFontSizeMultiplier={1} returnKeyType="done" placeholder="Xem Tivi" placeholderTextColor="#6a6f74" style={st.input} />} />
          <Row icon="disk" tint={TINT.grey} title="Báo khi còn trống" sub={`Máy trống ${free.toFixed(1)} GB`} right={<Seg label="Cảnh báo khi còn trống dưới" k="low" items={[[1, '1 GB'], [2, '2 GB'], [5, '5 GB']]} />} />
        </Group>

        <Group title="Kênh">
          <Row icon="grip" tint={TINT.green} title="Đài địa phương" sub={`Sắp xếp, ẩn${gone ? ` · ${gone} đang ẩn` : ''}`} label="Sắp xếp và xóa đài" onPress={onSort} />
          <Row icon="link" tint={TINT.green} title="Sửa link" sub={linkSub} label="Kiểm tra và sửa link" onPress={onLinks} />
          <Row icon="user" tint={TINT.blue} title="Tài khoản VTVgo" sub={vg.token ? (vg.exp > Date.now() ? (goi.k === 'co' ? 'Đã liên kết · VTV 1080p' : goi.k === 'tu-choi' ? 'Đang 720p: cần đăng nhập lại' : goi.k === 'khong' ? 'Đang 720p: chưa có gói còn hạn' : goi.k === 'khoa' ? 'Đang 720p: chưa mở được luồng của gói' : 'Đã liên kết · chưa kiểm tra được gói') : 'Phiên hết hạn, mở để đăng nhập lại') : 'Gói VTV GO PLUS: VTV lên 1080p'} label="Tài khoản VTVgo" onPress={onAcct} />
          <Row icon="user" tint={TINT.red} title="Tài khoản TV360" sub={p.acct360 ? 'Đã đăng nhập · kênh nguồn TV360 xem luôn' : 'Cho các kênh lấy nguồn TV360, đăng nhập một lần'} label="Tài khoản TV360" onPress={() => setWeb('tv360')} />
          <Row icon="source" tint={TINT.red} title="Nguồn phát VTV" sub={p.vtv === 'tv360' ? 'Kênh bị khóa tự về VTVgo' : 'VTVgo, theo tài khoản của bạn'} right={<Seg label="Nguồn phát VTV" k="vtv" items={[['vtvgo', 'VTVgo'], ['tv360', 'TV360']]} after={() => onVtv('VTV')} />} />
          <Row icon="source" tint={TINT.red} title="Nguồn phát HTV" sub={p.htvNg === 'tudong' ? 'Lấy nguồn nét hơn' : p.htvNg === 'dai' ? 'HTV1-4 chỉ 720p' : 'Lỗi thì tự về đài'} right={<Seg label="Nguồn phát HTV" k="htvNg" items={[['tudong', 'Tự động'], ['dai', 'HTV'], ['tv360', 'TV360']]} after={() => (setPrefs({ htvRieng: {} }), onVtv('HTV'))} />} />
          <Row icon="source" tint={TINT.red} title="Nguồn phát THVL" sub={p.thvl === 'tv360' ? 'Lỗi thì tự về THVLi' : 'Lỗi thì tự sang TV360'} right={<Seg label="Nguồn phát THVL" k="thvl" items={[['thvli', 'THVLi'], ['tv360', 'TV360']]} after={() => (setPrefs({ thvlRieng: {} }), onVtv('THVL'))} />} />
        </Group>

        <Group title="Bộ nhớ">
          <Row icon="trash" tint={TINT.grey} title="Dọn rác" sub={swept ? `Vừa giải phóng ${size(swept)}` : undefined} right={<Press label="Dọn rác" onPress={tidy} style={[st.btn, glass && G.pill]}><Text style={st.btnT}>{size(trash)}</Text></Press>} />
          {temp.bytes > 0 && (
            <Row icon="file" tint={TINT.grey} title="File ghi tạm" sub={rec ? 'Đang ghi nên chưa xóa được' : temp.pending ? `${temp.pending} bản ghi chờ lưu vào Ảnh` : 'Phần ghi dở lần trước'} right={!rec && <Press label="Xóa file tạm" onPress={clean} style={[st.btn, glass && G.pill]}><Text style={st.btnT}>{size(temp.bytes)}</Text></Press>} />
          )}
        </Group>

        <Group title="Thông tin">
          <Row icon="info" tint={TINT.grey} title="Phiên bản" right={<Text style={{ fontSize: 14, color: GREY }}>{app.expo.version} ({COMMIT})</Text>} />
          <Row icon="file" tint={TINT.grey} title="Nhật ký lỗi" sub={errs.length ? `${errs.length} lỗi, lần cuối ${new Date(errs[0].at).toLocaleString('vi-VN')}` : 'Chưa có lỗi nào'} label="Nhật ký lỗi" onPress={errs.length ? () => setErrOpen(!errOpen) : undefined} />
          {errOpen && errs.map((e) => (
            <Text key={e.at} selectable style={{ color: GREY, fontSize: 11, paddingHorizontal: 16, paddingVertical: 6 }}>{new Date(e.at).toLocaleString('vi-VN')}{'\n'}{e.msg}</Text>
          ))}
          {errOpen && (
            <Press label="Xóa nhật ký lỗi" onPress={() => (clearErrors(), setErrs([]), setErrOpen(false))} style={{ padding: 12, alignItems: 'center' }}><Text style={{ color: '#ff453a' }}>Xóa nhật ký</Text></Press>
          )}
        </Group>
        <Text style={[st.note, { textAlign: 'center' }]}>{CHANNELS.length} kênh từ luồng miễn phí và trang chính thức của các đài. Bản ghi chỉ để xem riêng.</Text>
      </ScrollView>
    </View>
  );
}

const MARK: Record<Mark, [string, string]> = { cho: ['Chờ', '#6a6f74'], do: ['Đang dò…', '#d9b25f'], ok: ['Tốt', '#6cc49b'], sua: ['Đã sửa', '#6cc49b'], trang: ['Xem bằng trang đài', '#d9b25f'], loi: ['Chưa xem được', '#e5534b'] };

// Một nút: dò mọi kênh đang hiện trong danh sách, kênh lỗi tự tìm link mới.
function Links({ close, bottom }: { close: () => void; bottom: number }) {
  const glass = useGlass();
  const c = useCheck();
  const list = useChannels();
  const ids = Object.keys(c.marks);
  const n = ids.length;
  const count = (m: Mark) => ids.filter((id) => c.marks[id] === m).length;
  // Dò xong: kênh lỗi và kênh vừa sửa lên đầu.
  const rank = (ch: Channel) => (c.run ? 0 : ({ loi: 0, trang: 1, sua: 2 } as Record<string, number>)[c.marks[ch.id]] ?? 3);
  const rows = n ? [...list.filter((ch) => c.marks[ch.id])].sort((a, b) => rank(a) - rank(b)) : [];
  return (
    <View style={{ flex: 1 }}>
      <Head title="Kiểm tra và sửa link" back="Về cài đặt" close={close} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24, gap: 12 }}>
        <View style={[st.box, glass && G.card]}>
          <Note>App mở thử từng kênh. Kênh không phát được thì app cố sửa: xin link mới từ nguồn chính thức của đài, thử mọi máy chủ và mọi mức hình (thử lại 3 lần, cách nhau vài giây), tải bảng sửa link chung mới nhất, bỏ link sửa cũ đã hỏng, rồi tìm link phát công khai trên trang của đài. Link sửa được lưu lại cho lần sau. Đang xem mà kênh đứt hẳn thì app cũng tự làm việc này, không cần bấm.</Note>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Press label={c.run ? 'Đang kiểm tra' : 'Kiểm tra và sửa tất cả'} onPress={() => void (!c.run && checkAll(list))} style={[st.big, { flex: 1 }, c.run && { opacity: 0.6 }]}>
              <Icon name={c.run ? 'source' : 'check'} size={18} />
              <Text style={{ fontSize: 15, fontWeight: '800' }}>{c.run ? `Đang dò ${c.done}/${n}` : c.at ? 'Kiểm tra lại' : 'Kiểm tra và sửa tất cả'}</Text>
            </Press>
            {c.run && <Press label="Dừng kiểm tra" onPress={stopCheck} style={[st.big, { width: 84, backgroundColor: '#26282b' }]}><Text style={{ fontSize: 15, fontWeight: '800' }}>Dừng</Text></Press>}
          </View>
          {n > 0 && (
            <View style={{ gap: 8 }}>
              <View style={st.bar}><View style={[st.fill, { width: `${Math.round((c.done / n) * 100)}%` }]} /></View>
              <Text style={st.note}>{`${count('ok')} tốt · ${count('sua')} đã sửa${count('trang') ? ` · ${count('trang')} xem bằng trang đài` : ''} · ${count('loi')} chưa xem được${c.run ? ` · còn ${n - c.done}` : ''}`}</Text>
              {!!c.note && <Text style={st.note}>{c.note}</Text>}
              {!c.run && count('loi') > 0 && <Text style={st.note}>Kênh chưa xem được thường do đài đang tạm ngưng phát hoặc đã đổi trang. App vẫn tự thử lại khi bạn mở kênh đó.</Text>}
            </View>
          )}
        </View>
        {rows.length > 0 && (
          <View style={[st.list, glass && G.card]}>
            {rows.map((ch) => {
              const [t, color] = MARK[c.marks[ch.id]];
              return (
                <View key={ch.id} style={{ minHeight: 48, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12 }}>
                  <Logo ch={ch} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.label} numberOfLines={1}>{ch.name}</Text>
                    {!!c.how[ch.id] && c.marks[ch.id] !== 'ok' && <Text style={{ fontSize: 12, color: GREY }} numberOfLines={2}>{c.how[ch.id]}</Text>}
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '700', color }}>{t}</Text>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Sort({ close, bottom }: { close: () => void; bottom: number }) {
  const glass = useGlass();
  const p = usePrefs();
  const [lock, setLock] = useState(false);
  const ref = useRef<ScrollViewInstance>(null);
  const frame = useRef<ViewInstance>(null);
  const scroller = useRef<Scroller>({ ref, y: 0, top: 0, height: 600, max: 0, lock: setLock });
  const s = scroller.current;
  const full = useRef(0);
  const measure = () => {
    s.max = Math.max(0, full.current - s.height);
  };
  const shown = p.order.filter((id) => !p.hidden.includes(id));
  return (
    <View style={{ flex: 1 }}>
      <Head title="Sắp xếp và xóa đài" back="Về cài đặt" close={close} />
      <View
        ref={frame}
        style={{ flex: 1 }}
        onLayout={(e) => {
          s.height = e.nativeEvent.layout.height;
          measure();
          frame.current?.measureInWindow((_x, y) => void (s.top = y));
        }}>
        <ScrollView
          ref={ref}
          scrollEnabled={!lock}
          scrollEventThrottle={16}
          onScroll={(e) => void (!lock && (s.y = e.nativeEvent.contentOffset.y))}
          onContentSizeChange={(_w, h) => {
            full.current = h;
            measure();
          }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}>
          <Text style={st.h}>Thứ tự nhóm</Text>
          <View style={[st.list, glass && G.card]}>
            <DragList ids={p.groups} h={ROW} scroller={scroller} onChange={(groups) => setPrefs({ groups })} name={(g) => GROUPS.find((x) => x[0] === g)![1]} row={(g) => <Text style={[st.label, { paddingLeft: 14 }]} numberOfLines={1}>{GROUPS.find((x) => x[0] === g)![1]}</Text>} />
          </View>
          <Text style={st.h}>Đài địa phương ({shown.length})</Text>
          <View style={[st.list, glass && G.card]}>
            <DragList
              ids={shown}
              h={ROW}
              scroller={scroller}
              name={(id) => byId(id).name}
              onChange={(next) => setPrefs({ order: [...next, ...p.order.filter((id) => p.hidden.includes(id))] })}
              row={(id) => {
                const c = byId(id);
                return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingLeft: 10 }}>
                    <Press label={`Xóa ${c.name}`} onPress={() => setPrefs({ hidden: [...p.hidden, id] })} style={[st.round, { backgroundColor: '#e5534b' }]}><View style={st.minus} /></Press>
                    <Logo ch={c} size={34} />
                    <Text style={[st.label, { flex: 1 }]} numberOfLines={1}>{c.name}</Text>
                  </View>
                );
              }}
            />
          </View>
          {!!p.hidden.length && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                <Text style={[st.h, { flex: 1 }]}>Đã xóa ({p.hidden.length})</Text>
                <Press label="Khôi phục tất cả" onPress={() => setPrefs({ hidden: [] })} style={[st.btn, glass && G.pill, { marginBottom: 6 }]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Khôi phục tất cả</Text></Press>
              </View>
              <View style={[st.list, glass && G.card]}>
                {p.hidden.map((id) => (
                  <View key={id} style={{ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 11, paddingLeft: 10 }}>
                    <Press label={`Thêm lại ${byId(id).name}`} onPress={() => setPrefs({ hidden: p.hidden.filter((x) => x !== id) })} style={[st.round, { backgroundColor: '#23a45a' }]}>
                      <View style={st.minus} /><View style={[st.minus, { position: 'absolute', transform: [{ rotate: '90deg' }] }]} />
                    </Press>
                    <View style={{ opacity: 0.5 }}><Logo ch={byId(id)} size={34} /></View>
                    <Text style={[st.label, { flex: 1, color: GREY }]} numberOfLines={1}>{byId(id).name}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
          <Press label="Về thứ tự gốc" onPress={resetOrder} style={[st.btn, glass && G.pill, { alignSelf: 'center', marginTop: 18 }]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Về thứ tự gốc</Text></Press>
        </ScrollView>
      </View>
    </View>
  );
}

// Tài khoản VTVgo: trang vtvgo.vn thật, người xem tự đăng nhập (số điện thoại, mã OTP tự gõ).
// App chỉ lấy phiên đăng nhập trang để lại, cất trong Keychain, dùng để xin link 1080p của gói đã mua.
function Account({ close, bottom }: { close: () => void; bottom: number }) {
  const glass = useGlass();
  const vg = useVtvgo();
  const ok = !!vg.token && vg.exp > Date.now();
  const d = new Date(vg.exp);
  const until = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${d.getDate()}/${d.getMonth() + 1}`;
  const [pair, setPair] = useState<Pair | null | undefined>(undefined); // undefined: đang đọc Keychain, chưa mở trang
  const [nk, setNk] = useState<{ at: number; t: string }[]>([]);
  const g = useGoi();
  const goi = g.k;
  useEffect(() => {
    if (ok) void checkPlan();
  }, [vg.token, ok]);
  useEffect(() => {
    vtvgoPage.set(true);
    void keepCookies().then(loadPair).then(setPair);
    void vtvgoLog().then(setNk);
    return () => vtvgoPage.set(false);
  }, []);
  const onMessage = (e: { nativeEvent: { data: string } }) => {
    if (onSession(e.nativeEvent.data)) (forgetAll(), void backupCookies());
  };
  const [wiped, setWiped] = useState(0);
  const drop = async () => {
    setPair(undefined); // gỡ trang đang đăng nhập trước, kẻo nó báo lại phiên cũ
    await clearVtvgo();
    forgetAll();
    setWiped((n) => n + 1);
    setPair(null);
  };
  const unlink = () =>
    Alert.alert('Bỏ liên kết VTVgo?', isTemp() ? 'Đây là tài khoản tạm VTVgo tạo lúc mua gói. Bỏ liên kết có thể mất đường vào gói. Nên đăng nhập tài khoản của bạn ngay ở trang dưới để VTVgo chuyển gói sang.' : 'Các kênh VTV về lại 720p miễn phí, trang dưới cũng đăng xuất để bạn chọn tài khoản khác. Tài khoản VTVgo của bạn không bị đổi gì.', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Bỏ liên kết', style: 'destructive', onPress: () => void drop() },
    ]);
  return (
    <View style={{ flex: 1 }}>
      <Head title="Tài khoản VTVgo" back="Về Cài đặt" close={close} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: ok && (goi === 'co' || !goi) ? '#41d67c' : ok ? '#ffb340' : GREY }}>{!ok ? 'Chưa liên kết' : goi === 'co' ? `Đã liên kết · VTV 1080p tới ${until}` : goi === 'khong' || goi === 'khoa' ? 'Đã liên kết · chưa có 1080p' : goi === 'tu-choi' ? 'VTVgo không nhận phiên này' : goi === 'loi' ? 'Đã liên kết · chưa kiểm tra được gói' : 'Đã liên kết · đang kiểm tra gói…'}</Text>
          <Note>{ok && (goi === 'khong' || goi === 'khoa') ? goiText(g) : ok && goi === 'tu-choi' ? 'Bỏ liên kết rồi đăng nhập lại ở trang dưới.' : ok ? 'Phiên tự gia hạn khi bạn mở app. Hết hạn thì mở lại trang này.' : 'Đăng nhập tài khoản có gói VTV GO PLUS ở trang dưới. App tự liên kết khi bạn đăng nhập xong. Không nhớ tài khoản: kéo xuống mục Đăng nhập nhanh, nhập mã đó vào app VTVgo, mục Đăng nhập cho thiết bị khác.'}</Note>
          {!!nk[0] && <Note>{`Gần nhất ${new Date(nk[0].at).getHours()}:${String(new Date(nk[0].at).getMinutes()).padStart(2, '0')} ${new Date(nk[0].at).getDate()}/${new Date(nk[0].at).getMonth() + 1}: ${nk[0].t}`}</Note>}
        </View>
        {!!vg.token && <Press label="Bỏ liên kết VTVgo" onPress={unlink} style={[st.btn, glass && G.pill]}><Text style={st.btnT}>Bỏ liên kết</Text></Press>}
      </View>
      <View style={{ flex: 1, paddingBottom: bottom }}>
        {pair !== undefined && <WebView key={wiped} source={{ uri: 'https://vtvgo.vn/' }} injectedJavaScriptBeforeContentLoaded={wiped ? WIPE : restoreScript(pair)} injectedJavaScript={QUICK + READ_SESSION} onMessage={onMessage} style={{ flex: 1, backgroundColor: '#000' }} />}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  head: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  h: { fontSize: 14, fontWeight: '700', color: GREY, marginTop: 14, marginBottom: 7 },
  box: { padding: 14, gap: 18, borderRadius: 18, backgroundColor: '#121314' },
  list: { borderRadius: 14, backgroundColor: '#121314', overflow: 'hidden' },
  gh: { fontSize: 12.5, fontWeight: '600', color: '#a0a0a5', marginLeft: 12, marginBottom: 6, marginTop: 4 },
  row: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 12 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 56, backgroundColor: '#26282b' },
  ic: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  t: { fontSize: 15 },
  sub: { fontSize: 12, color: '#b0b0b5', marginTop: 1 },
  btnT: { fontSize: 13, fontWeight: '600' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 17, color: GREY },
  seg: { flexDirection: 'row', padding: 2, borderRadius: 9, backgroundColor: '#000' },
  opt: { height: 30, paddingHorizontal: 8, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  input: { minWidth: 110, maxWidth: 170, height: 34, textAlign: 'right', fontSize: 14, color: GREY },
  btn: { height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: '#1c1d1f' },
  round: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  big: { height: 46, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2d5c48' },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#6cc49b' },
  minus: { width: 11, height: 2.5, borderRadius: 1, backgroundColor: '#fff' },
});
