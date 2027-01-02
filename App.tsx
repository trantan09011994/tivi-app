import * as SplashScreen from 'expo-splash-screen';
import { isVod } from './src/rec/ui';
import { doDoc, isYt } from './src/yt';
import { logError } from './src/errlog';
import { StatusBar } from 'expo-status-bar';
import { Component, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { chosen, forgetAll, getEpg, hhmm, Program, scan, vnDay, warm } from './src/api';
import { byId, Channel, isReplay, replay } from './src/channels';
import { useEngine, retry360 } from './src/engine';
import { loadFixes } from './src/fix';
import { Day, Grid, Info, Pages, Schedule, Sheet, Tabs } from './src/Panels';
import { Player } from './src/Player';
import { DuyetNhanh } from './src/DuyetNhanh';
import { beside, prefs } from './src/prefs';
import { canRecord, freeGB, recNow, recover, startRec, useRecCh } from './src/rec/store';
import { FrameRow, RecBar, ROW2 } from './src/rec/ui';
import { Plus } from './src/Plus';
import { Settings } from './src/Settings';
import { VtvgoKeep } from './src/VtvgoKeep';
import { onFresh, vtvgoNow } from './src/vtvgo';
import Svg, { Circle as SvgCircle, Path as SvgPath } from 'react-native-svg';
import { Apps } from './src/apps/Apps';
import { EdgeHold } from './src/edgehold';
import * as QuickActions from 'expo-quick-actions';
import { Linking } from 'react-native';
import { nhanSong } from './src/kiemwifi/do';
import { laLinkWifi } from './src/kiemwifi/ketluan';
import { junk, sweep } from './src/clean';
let lastSweep = 0;
function autoSweep() {
  if (Date.now() - lastSweep < 6 * 3600e3) return;
  lastSweep = Date.now();
  setTimeout(() => {
    try {
      if (junk().all > 400 * 1048576) sweep();
    } catch {}
  }, 1500);
}
import { isSendUrl, pushSend, pushShared, sendDir, sharedOf } from './src/taivideo/inbox';
import { followDevice, pin, turn, useManTivi } from './src/turn';
import { Icon, Press, Text } from './src/ui';
import { G, useGlass } from './src/glass';

SplashScreen.preventAutoHideAsync().catch(() => {});
const bg = { flex: 1, backgroundColor: '#000', overflow: 'hidden' } as const;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Guard>
        <Root />
      </Guard>
    </SafeAreaProvider>
  );
}

class Guard extends Component<{ children: ReactNode }, { bad: boolean; msg: string; more: boolean }> {
  state = { bad: false, msg: '', more: false };
  static getDerivedStateFromError(e: unknown) {
    return { bad: true, msg: e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 8).join('\n')}` : String(e) };
  }
  componentDidCatch(_e: unknown, info: { componentStack?: string | null }) {
    SplashScreen.hideAsync().catch(() => {});
    logError(this.state.msg + '\n' + (info.componentStack ?? '').split('\n').slice(0, 8).join('\n'));
  }
  render() {
    if (!this.state.bad) return this.props.children;
    return (
      <View style={[bg, { justifyContent: 'center', alignItems: 'center', gap: 16 }]}>
        <Text style={{ fontSize: 18, fontWeight: '700' }}>App gặp lỗi</Text>
        <Press onPress={() => this.setState({ bad: false })} style={{ padding: 14, borderRadius: 20, backgroundColor: '#1c1d1f' }}>
          <Text style={{ fontWeight: '700' }}>Mở lại</Text>
        </Press>
        <Press onPress={() => this.setState({ more: !this.state.more })} style={{ padding: 8 }}>
          <Text style={{ color: '#8e8e93', fontSize: 13 }}>{this.state.more ? 'Ẩn chi tiết' : 'Chi tiết'}</Text>
        </Press>
        {this.state.more && (
          <Text selectable style={{ color: '#8e8e93', fontSize: 11, marginHorizontal: 20 }}>{this.state.msg}</Text>
        )}
      </View>
    );
  }
}

function Root() {
  const { width: W, height: H, insets } = useManTivi();
  const wide = W > H;
  const P = Math.min(W, H);
  // Hai bộ phát. Bình thường chỉ một bộ chạy; xem 2 kênh thì mỗi khung một bộ, `main` là bộ đang có tiếng.
  const E = [useEngine('vtv1'), useEngine('vtv1', true)];
  const [main, setMain] = useState(0);
  const [top, setTop] = useState(0); // bộ nằm khung trên
  // Xem 2 kênh: khung có tiếng (`main`) và khung đổi kênh (`aim`) là hai việc riêng.
  // Chỉ nút loa dưới khung mới chuyển tiếng (chạm vào hình không làm gì); chọn kênh trong danh sách chỉ đổi kênh ở khung đích.
  const [aim, setAim] = useState(0);
  const [two, setTwo] = useState<'' | 'chon' | 'mo'>(''); // đang mời chọn kênh thứ hai / đã mở hai khung
  const e = E[main];
  // 4.7.4: nút Thoát khi đang xem YouTube, TV360 (phim): về kênh tivi vừa xem.
  const tvLast = useRef<Channel | null>(null);
  if (!isYt(e.ch) && !isReplay(e.ch)) tvLast.current = e.ch;
  const o = E[1 - main];
  const dual = two === 'mo';
  const aimI = dual ? aim : main;
  const recCh = useRecCh();
  const glassOn = useGlass();
  const [tab, setTab] = useState(0);
  const [epg, setEpg] = useState<Record<string, Day>>({});
  const [now, setNow] = useState(Date.now());
  const [gear, setGear] = useState(false);
  const [toAcct, setToAcct] = useState(false); // mở Cài đặt thẳng vào trang Tài khoản VTVgo
  const [sheet, setSheet] = useState<'nguon' | 'ghi' | null>(null);
  const [sheetI, setSheetI] = useState(0);
  // Dòng báo nhỏ 2 giây (vd. vừa bấm Ghi).
  const [note, setNote] = useState('');
  const noteT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = useCallback((t: string) => {
    clearTimeout(noteT.current);
    setNote(t);
    noteT.current = setTimeout(() => setNote(''), 2200);
  }, []); // bảng nguồn/ghi mở cho khung nào (xem 2 kênh: khung có nút vừa bấm)
  // Ngăn ứng dụng (giữ nút bánh răng): mở toàn màn hình, khóa dọc. Tivi dừng hẳn cho đỡ tốn mạng và pin
  // (bản ghi đang chạy không bị ảnh hưởng); quay lại thì mở lại đúng các kênh đang xem, bắt kịp trực tiếp.
  const [apps, setApps] = useState<false | '' | string>(false);
  const appsEver = useRef(false);
  if (apps !== false) appsEver.current = true;
  const paused = useRef<(Channel | null)[]>([]);
  const appsOn = useCallback((start?: unknown) => {
    void turn(false);
    pin(true);
    paused.current = at.current.E.map((x) => (x.phase === 'off' ? null : x.ch));
    at.current.E.forEach((x, i) => paused.current[i] && x.stop());
    setApps(typeof start === 'string' ? start : '');
    // 4.4.9: mở từ menu giữ biểu tượng lúc app còn tắt: kênh Tivi có thể tự phát SAU lúc này (nghe tiếng VTV1 dưới nền).
    // Vài giây đầu, kênh nào lỡ bật lên khi đang ở ngăn ứng dụng thì dừng lại, nhớ kênh để về Tivi mở lại.
    [400, 1200, 2500, 4500, 8000].forEach((ms) =>
      setTimeout(() => {
        if (appsNow.current === false) return;
        at.current.E.forEach((x, i) => {
          if (x.phase === 'off') return;
          paused.current[i] = paused.current[i] ?? x.ch;
          x.stop();
        });
      }, ms),
    );
  }, []);
  const [wake, setWake] = useState(0);
  const appsOff = useCallback(() => {
    pin(false);
    setApps(false);
    setWake((w) => w + 1);
    const back = at.current.E.map((x, i) => {
      const c = paused.current[i];
      if (c) void x.tune(c);
      return c;
    });
    paused.current = [];
    // 4.4: chốt chặn khi về Tivi: 4 giây sau kênh vẫn đứng (thời gian phát không chạy trong 1,5 giây) thì nạp lại.
    setTimeout(() => {
      const t0 = at.current.E.map((x) => x.players[x.front]?.currentTime ?? 0);
      setTimeout(() => {
        at.current.E.forEach((x, i) => {
          const c = back[i];
          if (!c || x.phase !== 'ok' || x.ch !== c || x.web) return;
          const p = x.players[x.front];
          if (p && p.playing !== false && (p.currentTime ?? 0) - t0[i] < 0.3) {
            void x.tune(c, { fresh: true });
            setWake((w) => w + 1);
          }
        });
      }, 1500);
    }, 4000);
  }, []);
  // 4.4: giữ biểu tượng Xem Tivi trên màn hình chính hiện menu các app gộp bên trong; chọn là mở thẳng app đó
  // (cả khi Xem Tivi đang tắt hẳn). 4.9: Tải Video 1.9 về lại trong Xem Tivi. Link
  // xemtivi://taivideo?url=... (mục Tải Video trong bảng Chia sẻ, hoặc Phím tắt) mở Tải Video với link điền sẵn và tải luôn.
  const appsNow = useRef(apps);
  appsNow.current = apps;
  // 4.4.9: mỗi lần chọn từ menu đều đếm thêm 1, để ngăn ứng dụng chuyển đúng app kể cả khi `apps` không đổi
  // (vd. đang ở Tải Video, về ngăn mở Trình duyệt, rồi chọn lại Tải Video từ menu).
  const [appsN, setAppsN] = useState(0);
  const openApp = useCallback((id: string) => {
    setAppsN((n) => n + 1);
    if (appsNow.current === false) (appsOn(id), (appsNow.current = id));
    else setApps(id);
  }, []);
  useEffect(() => {
    void QuickActions.setItems([
      // 4.4.8: chỉ còn các mục anh dùng nhiều nhất. 4.9: Tải Video, rồi Trình duyệt (người dùng 25/12/2026). 4.9.1: Claude về lại, đứng sau.
      // 4.9.3 anh: "Cauld nằm dưới trước": mục đầu nằm sát biểu tượng nhất (menu hiện phía trên icon thì là mục dưới cùng).
      { id: 'taivideo', title: 'Tải Video', subtitle: 'Dán link là tải', icon: 'symbol:arrow.down.circle' },
      { id: 'web', title: 'Trình duyệt', subtitle: 'Không quảng cáo', icon: 'symbol:safari' },
      // 1/1/2027 anh: "đưa xem phim ra nút bấm ở ngoài sau nút trình duyệt". iOS chỉ hiện tối đa 4 mục, nay đã đủ.
      { id: 'phim', title: 'Xem phim', subtitle: 'MKV, MP4, phụ đề', icon: 'symbol:play.rectangle' },
      // 4.11 anh: thứ tự Tải Video, Trình duyệt, Kiểm Wi-Fi. id phải trùng id mục Kiểm Wi-Fi trong APPS lúc gộp.
      { id: 'wifi', title: 'Kiểm Wi-Fi', subtitle: 'Thiết bị trong mạng nhà', icon: 'symbol:wifi' },
    ]).catch(() => {});
    // "Claude" mở thẳng cuộc chat gần nhất (như app Claude)
    const go = (a?: QuickActions.Action | null) => a?.id && openApp(a.id);
    go(QuickActions.initial);
    const qa = QuickActions.addListener(go);
    sendDir();
    const url = (u?: string | null) => {
      // 4.10.2: Claude thành app riêng: link phim / Phím tắt cũ (xemtivi://tiendo, xemtivi://claude) chuyển sang app Claude
      if (u && /^xemtivi:\/\/(tiendo|claude)\b/i.test(u)) return void Linking.openURL(u.replace(/^xemtivi:/i, 'tiendophim:')).catch(() => {});
      // 4.9.3 (Phím tắt "Mở URL"): xemtivi://web mở Trình duyệt
      if (u && /^xemtivi:\/\/web\/?$/i.test(u)) return void openApp('web');
      if (u && /^xemtivi:\/\/phim\/?$/i.test(u)) return void openApp('phim');
      // Phím tắt "Kiểm Wi-Fi": xemtivi://wifi?t=<tên, BSSID, RSSI, kênh>
      if (laLinkWifi(u)) return void (void nhanSong(u!), openApp('wifi'));
      if (isSendUrl(u)) return void (pushSend(), openApp('taivideo'));
      const t = sharedOf(u);
      if (t === null) return;
      if (t) pushShared(t); // 4.9.3: xemtivi://taivideo trống (Phím tắt) chỉ mở Tải Video
      openApp('taivideo');
    };
    void Linking.getInitialURL().then(url).catch(() => {});
    const ls = Linking.addEventListener('url', ({ url: u }) => url(u));
    return () => (qa.remove(), ls.remove());
  }, []);
  // Đổi kênh xong rồi mới lấy sẵn link hai kênh kề bên.
  useEffect(() => {
    const t = setTimeout(() => warm(E[aimI].ch), 1500);
    return () => clearTimeout(t);
  }, [E[aimI].ch]);

  const loadDay = useCallback((day: string) => {
    getEpg(day)
      .then((d) => setEpg((x) => ({ ...x, [day]: d })))
      .catch(() => setEpg((x) => (x[day] ? x : { ...x, [day]: 'lỗi' })));
  }, []);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    void loadFixes();
    const still = followDevice();
    loadDay(vnDay());
    // Để kênh đầu tiên lên hình trước rồi mới lấy sẵn link các kênh còn lại.
    const t = setTimeout(() => {
      void scan();
      void recover().catch(() => {});
    }, 2500);
    const clock = setInterval(() => setNow(Date.now()), 20e3);
    const day = setInterval(() => void (AppState.currentState === 'active' && loadDay(vnDay())), 30 * 60e3);
    const sub = AppState.addEventListener('change', (s) => {
      // 4.4.1: dọn ngầm tối thiểu: app vào nền, rác (bộ nhớ đệm + file ghi thừa) quá 400 MB thì dọn, mỗi lần cách nhau ít nhất 6 giờ.
      if (s === 'background') autoSweep();
      if (s !== 'active') return;
      // Đợi hình từ cửa sổ nhỏ bay về xong rồi mới cập nhật lịch, khỏi giật hoạt cảnh.
      setTimeout(() => {
        setNow(Date.now());
        loadDay(vnDay());
      }, 700);
    });
    return () => {
      clearTimeout(t);
      clearInterval(clock);
      clearInterval(day);
      sub.remove();
      still();
    };
  }, []);

  // 4.6.6: phiên VTVgo hết hạn qua đêm nên kênh mở lúc vào app là luồng miễn phí 720p; phiên vừa gia hạn (hoặc vừa đăng nhập)
  // thì kênh đang phát tự xin lại luồng 1080p, trước đây phải đổi kênh mới lên. Hình cũ giữ tới khi luồng mới chạy.
  useEffect(() => onFresh(() => at.current.E.forEach((x) => {
    if (x.phase === 'off' || x.web || !x.ch.vtvgo || x.ch.group === 'XEM') return;
    const s = x.sources[x.idx];
    if (!s || parseInt(chosen(s).q, 10) < 1080 || Number.isNaN(parseInt(chosen(s).q, 10))) void x.tune(x.ch, { fresh: true, pick: 0 });
  })), []);

  const today = epg[vnDay()];
  const onAir = useCallback((c: Channel): { cur?: Program; next?: Program } => {
    const list = today && today !== 'lỗi' ? today[c.id] ?? [] : [];
    const i = list.findIndex((p) => p.from <= now && now < p.to);
    return { cur: list[i], next: i >= 0 ? list[i + 1] : list.find((p) => p.from > now) };
  }, [today, now]);
  // Mọi thao tác đọc trạng thái mới nhất ở đây nên các hàm bên dưới không đổi, danh sách khỏi vẽ lại.
  const live = { e, o, E, main, aim: aimI, top, two, wide, cur: undefined as Program | undefined, air: onAir };
  const at = useRef(live);
  at.current = live;
  // 4.7.5: khung đang im mà người xem bật loa ngay trong nút gốc YouTube: chuyển tiếng sang khung đó.
  E.forEach((x, i) => (x.wantSound.current = () => focus(i)));
  const focus = useCallback((i: number) => {
    const { E, main } = at.current;
    if (i === main) return;
    E[main].setQuiet(true);
    E[i].setQuiet(false);
    setMain(i);
    E.forEach((x) => x.nudge()); // iPhone có thể dừng khung kia khi đổi tiếng
  }, []);
  // Mở khung dưới với một kênh, khung trên giữ nguyên.
  const second = useCallback((c: Channel) => {
    const { o, main } = at.current;
    setTop(main);
    setAim(main); // mặc định đổi kênh ở khung trên, khung dưới (thường là kênh đang ghi) giữ nguyên
    setTwo('mo');
    void o.tune(c);
  }, []);
  const acctOn = useCallback(() => {
    setToAcct(true);
    setGear(true);
  }, []);
  // Kênh của gói VTV GO PLUS (kênh nước ngoài): chưa liên kết tài khoản thì mời liên kết.
  const needAcct = (c: Channel) => {
    if (!c.acct || vtvgoNow()) return false;
    Alert.alert(`${c.name} cần tài khoản VTVgo`, 'Kênh này thuộc gói VTV GO PLUS. Liên kết tài khoản VTVgo của bạn để xem.', [
      { text: 'Để sau', style: 'cancel' },
      { text: 'Liên kết', onPress: acctOn },
    ]);
    return true;
  };
  // Video VTVgo+ hay buổi phát xem lại: mở ở khung đang chọn, như chọn một kênh.
  const play = useCallback((c: Channel) => {
    const { E, aim, two } = at.current;
    void E[two === 'mo' ? aim : at.current.main].tune(c);
  }, []);
  // 4.6.7: Shorts phát có tiếng ngay trong thẻ YouTube: tắt tiếng khung trên cho khỏi chồng hai tiếng, xong thì bật lại.
  const show360 = useCallback(() => setTab(1), []);
  const hushed = useRef(-1);
  const onNoise = useCallback((on: boolean) => {
    const { E, main } = at.current;
    if (on) {
      if (E[main].phase === 'off' || E[main].muted) return;
      hushed.current = main;
      E[main].toggleMute();
    } else if (hushed.current >= 0) {
      const i = hushed.current;
      hushed.current = -1;
      if (i === main && E[i].muted) E[i].toggleMute();
    }
  }, []);
  // 4.6.6: video YouTube. Bật "Xem cùng tivi" (hoặc đang mời chọn kênh thứ hai) thì mở ở khung dưới, kênh tivi giữ nguyên ở trên.
  // Đang xem 2 khung: thay ở khung đang có YouTube, chưa có thì thay ở khung đang chọn.
  const playYt = useCallback((c: Channel, both: boolean) => {
    const { E, e, aim, two } = at.current;
    if (two === 'mo') {
      const i = E.findIndex((x) => isYt(x.ch));
      return void E[i < 0 ? aim : i].tune(c);
    }
    if (two === 'chon' || (both && !isYt(e.ch))) return second(c);
    void e.tune(c);
  }, []);
  const replayRow = useCallback((c: Channel, p: Program) => {
    const t = new Date(p.from + 7 * 3600e3);
    const when = `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')} ${t.getUTCDate()}/${t.getUTCMonth() + 1}`;
    const iso = (x: number) => new Date(x).toISOString().replace('.000Z', 'Z');
    play(replay(`cu-${c.id}-${p.slot}`, `cu:${c.vtvgo}|${p.slot}|${iso(p.from)}|${iso(p.to)}`, p.sub ? `${p.title} · ${p.sub}` : p.title, `Xem lại ${c.name} · ${when}`, c.web, c));
  }, []);
  // 4.12.9 Duyệt nhanh: lúc mở thì tắt tiếng khung chính (lưới tự có tiếng khi chạm ô), đóng thì trả tiếng như cũ.
  // Giữ một ô: vào xem kênh đó như chạm trong thẻ Kênh (mức hình theo Cài đặt, mặc định ưu tiên 1080p).
  const [browse, setBrowse] = useState(false);
  const browseMuted = useRef(false);
  const browseOn = useCallback(() => {
    const { E, main } = at.current;
    browseMuted.current = !E[main].muted;
    if (browseMuted.current) E[main].toggleMute();
    setBrowse(true);
  }, []);
  const browseOff = useCallback(() => {
    const { E, main } = at.current;
    if (browseMuted.current && E[main].muted) E[main].toggleMute();
    browseMuted.current = false;
    setBrowse(false);
  }, []);
  // 4.12.14: chuyển sang kênh vừa chạm trước, rồi mới đóng lưới và trả tiếng: không còn nghe/thấy kênh cũ (VTV1) chạy lại một lúc.
  const browseIn = useCallback((c: Channel) => {
    pick(c);
    browseOff();
  }, []);
  const pick = useCallback((c: Channel) => {
    if (needAcct(c)) return;
    const { e, E, aim, two } = at.current;
    if (two === 'chon') {
      const rec = recNow();
      if (c.id === e.ch.id) return Alert.alert(`${c.name} đang ở khung trên`, 'Chọn một kênh khác cho khung dưới.');
      // Đang xem chính kênh đang ghi: kênh ghi xuống khung dưới, kênh vừa chọn lên khung trên.
      if (rec && rec.ch.id === e.ch.id) {
        second(e.ch);
        return void e.tune(c);
      }
      return second(c);
    }
    // Kênh đang ở khung kia thì để yên, tiếng không đổi.
    if (two === 'mo') return void (c.id !== E[aim].ch.id && c.id !== E[1 - aim].ch.id && E[aim].tune(c));
    if (c.id !== e.ch.id) void e.tune(c);
  }, []);
  const shut = useCallback((i: number) => {
    const { E, main, two } = at.current;
    if (two === 'mo') {
      if (i === main) {
        E[1 - i].setQuiet(false);
        setMain(1 - i);
        E[1 - i].nudge();
      }
      E[i].setQuiet(true);
      E[i].stop();
      setTop(1 - i);
    }
    setTwo('');
  }, []);
  // Nút "Xem 2 kênh": đang ghi kênh khác thì mở luôn kênh đó ở khung dưới, không thì mời chọn.
  const openTwo = useCallback(() => {
    const rec = recNow();
    const { e, two } = at.current;
    if (two) return;
    if (rec && rec.ch.id !== e.ch.id) return second(rec.ch);
    setTop(at.current.main);
    setTab(0);
    setGear(false);
    setTwo('chon');
  }, []);
  // Giữ một chút (0,45 giây) lên một kênh khác trong danh sách: mở xem 2 kênh với kênh đó.
  // Đang xem chính kênh đang ghi thì kênh ghi xuống khung dưới, kênh vừa giữ lên khung trên; không thì kênh vừa giữ ở khung dưới.
  const hold = useCallback((c: Channel) => {
    const { e, two, wide } = at.current;
    if (two || wide || c.id === e.ch.id) return;
    const rec = recNow();
    setTab(0);
    if (rec && rec.ch.id === e.ch.id) {
      second(e.ch);
      return void e.tune(c);
    }
    second(c);
  }, []);
  // Ghi từ lịch chiếu: ghi tới hết chương trình, kênh đang xem giữ nguyên.
  const ask = useRef(() => {});
  const recRow = useCallback((c: Channel, p: Program) => {
    const { E, main } = at.current;
    if (recNow() || freeGB() < 0.7) {
      setSheetI(main);
      return setSheet('ghi');
    }
    const x = E.find((x) => x.ch.id === c.id);
    startRec(c, p.title, p.to, x?.sources[x.idx]?.host ?? '');
    flash(`Đang ghi ${c.name} · hết chương trình ${hhmm(p.to)}`);
  }, []);
  // Vuốt trên khung nào thì đổi kênh khung đó, bỏ qua kênh đang ở khung kia.
  const step = useCallback((i: number, d: number) => {
    const { E, two } = at.current;
    const c = beside(E[i].ch, d);
    void E[i].tune(two === 'mo' && c.id === E[1 - i].ch.id ? beside(c, d) : c);
  }, []);
  // 3.4: video dọc của VTVgo+ (cao hơn rộng) bấm toàn màn hình thì phủ kín màn hình dọc, không xoay ngang.
  const [upFull, setUpFull] = useState(false);
  const upRef = useRef(false);
  upRef.current = upFull;
  const fullOf = useCallback((i: number) => {
    const { E, wide } = at.current;
    if (upRef.current) return setUpFull(false);
    const x = E[i];
    const sz = x.players[x.front]?.videoTrack?.size;
    // 3.8: nhận video dọc theo hướng VTVgo ghi sẵn (chắc chắn), hoặc theo cỡ hình khi đã đọc được.
    if (!wide && isVod(x.ch) && (x.ch.vert || (sz && sz.height > sz.width))) return setUpFull(true);
    // 4.7.5: YouTube dọc (Shorts, video quay dọc) cũng phủ màn dọc.
    if (!wide && isYt(x.ch) && !x.ch.site) return void doDoc(x.ch.yt!).then((v) => (v ? setUpFull(true) : void turn(true)));
    void turn(!wide);
  }, []);
  const full = useCallback(() => fullOf(at.current.main), []);
  // Xem 2 kênh: nút Toàn màn hình ở hàng nút của khung YouTube; khung đó nhận tiếng rồi mở lớn.
  const rowFull = useCallback((i: number) => (focus(i), fullOf(i)), []);
  useEffect(() => {
    if (wide || !(isVod(e.ch) || (isYt(e.ch) && !e.ch.site))) setUpFull(false);
  }, [wide, e.ch.id]);
  // Chọn video dọc (Shorts) thì tự mở kín màn hình dọc, có nút Thoát. Đang xem 2 kênh thì để yên trong khung.
  useEffect(() => {
    const c = e.ch;
    if (!isYt(c) || c.site || two || wide) return;
    void doDoc(c.yt!).then((v) => {
      const n = at.current;
      if (v && n.e.ch.id === c.id && !n.two && !n.wide) setUpFull(true);
    });
  }, [e.ch.id]);
  const big = wide || upFull;
  // 3.5: vào/ra toàn màn hình: khung hình co giãn mượt 0,35 giây (thay cho LayoutAnimation của 3.4, trên máy thật không chạy).
  // Ra khỏi toàn màn hình: khung bắt đầu cao bằng cả màn dọc rồi thu dần về khung trên cùng, hình (giữ tỉ lệ) trôi lên đúng chỗ.
  // Vào toàn màn hình: khung bắt đầu từ cỡ khung dọc rồi nở ra. Video không nạp lại, chỉ đổi cỡ khung chứa.
  const wasBig = useRef(big);
  const lastH = useRef(0);
  const lastTop = useRef(0);
  const flyV = useRef(new Animated.Value(1)).current;
  const [fly, setFly] = useState<{ h: number; top: number } | null>(null);
  if (wasBig.current !== big) {
    wasBig.current = big;
    flyV.setValue(0);
    setFly(big ? { h: lastH.current || H, top: lastTop.current } : { h: H, top: 0 });
  }
  useEffect(() => {
    if (!fly) return;
    const a = Animated.timing(flyV, { toValue: 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start(({ finished }) => finished && setFly(null));
    return () => a.stop();
  }, [fly]);

  const { cur, next } = onAir(e.ch);
  at.current.cur = cur;
  // 3.0: bấm Ghi là ghi luôn theo Cài đặt (hết chương trình hay đến khi dừng), báo nhẹ 2 giây.
  // Bảng chỉ hiện khi không ghi ngay được: đang ghi kênh khác, máy hết chỗ, kênh trang đài.
  // Xem 2 kênh: ghi đúng kênh của khung có nút vừa bấm, tiếng và khung kia giữ nguyên.
  const record = useCallback((i?: unknown) => {
    const k = typeof i === 'number' ? i : at.current.main;
    const x = at.current.E[k];
    if (recNow() || freeGB() < 0.7 || !canRecord(x.ch)) {
      setSheetI(k);
      return setSheet('ghi');
    }
    const cur = at.current.air(x.ch).cur;
    const end = prefs().end === 'het' && cur ? cur.to : null;
    startRec(x.ch, cur?.title ?? '', end, x.sources[x.idx]?.host ?? '');
    flash(`Đang ghi ${x.ch.name} · ${end ? `hết chương trình ${hhmm(end)}` : 'đến khi bấm dừng'}${freeGB() < prefs().low ? ' · máy sắp hết chỗ' : ''}`);
  }, []);
  const recAt = useRef([() => record(0), () => record(1)]).current;
  ask.current = record;
  const sources = useCallback(() => {
    setSheetI(at.current.main);
    setSheet('nguon');
  }, []);
  const gearOn = useCallback(() => setGear(true), []);
  const gearOff = useCallback(() => (setGear(false), setToAcct(false)), []);
  const onView = useCallback(() => {
    forgetAll(); // đài có luồng riêng 1080p đổi thứ tự nguồn theo mức hình đã chọn
    at.current.E.forEach((x) => x.phase !== 'off' && !x.web && void x.tune(x.ch, { pick: x.ch.group === 'DP' ? 0 : x.idx }));
  }, []);
  // Đổi nguồn phát VTV: quên link đã nhớ, kênh VTV đang mở thì mở lại ngay theo nguồn mới.
  const onVtv = useCallback((g: 'VTV' | 'THVL' | 'HTV') => {
    forgetAll();
    retry360();
    at.current.E.forEach((x) => x.phase !== 'off' && x.ch.group === g && void x.tune(x.ch));
  }, []);
  const split = !!two && !big;
  const V = Math.round((P * 9) / 16);
  // Trang THVLi có lúc hỏi tuổi, đăng nhập nên cần khung cao hơn 16:9 để bấm. Đài địa phương thì khung luôn giữ nguyên cỡ.
  const boxH = big ? H : !two && e.web && !e.cinema && (!e.ch.yt || !!e.ch.site) && e.ch.group !== 'DP' ? Math.round(H * 0.56) : V;
  const tall = V + ROW2;
  const topY = big ? 0 : insets.top;
  if (!fly) {
    lastH.current = boxH;
    lastTop.current = topY;
  }
  // 3.6: khung con (frame) có dịch dọc chạy bằng luồng gốc (useNativeDriver) nên KHÔNG được gắn chiều cao động vào nó
  // (iOS báo lỗi "height is not supported by native animated module" và app sập khi thoát toàn màn hình). Khung con giữ
  // chiều cao cố định lớn nhất trong lúc co; chỉ khung ngoài và lớp trong (không có giá trị chạy luồng gốc) mới co giãn.
  const hFrame = fly ? flyV.interpolate({ inputRange: [0, 1], outputRange: [fly.h, boxH] }) : boxH;
  const yFrame = fly ? flyV.interpolate({ inputRange: [0, 1], outputRange: [fly.top, topY] }) : topY;
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(open, { toValue: two ? 1 : 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [!!two]);
  // Đóng khung trên thì khung dưới trượt lên.
  const slide = useRef([new Animated.Value(0), new Animated.Value(1)]).current;
  useEffect(() => {
    slide.forEach((v, i) => Animated.timing(v, { toValue: i === top ? 0 : 1, duration: two ? 0 : 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start());
  }, [top]);
  const name = (c: Channel) => c.yt ? c.tag ?? c.name : onAir(c).cur?.title ?? 'Trực tiếp';

  return (
    <View style={bg}>
      <StatusBar style="light" hidden={big} />
      <Animated.View key="player" style={{ marginTop: yFrame, height: big || !two ? hFrame : open.interpolate({ inputRange: [0, 1], outputRange: [boxH, tall * 2] }), width: W, backgroundColor: '#000', overflow: 'hidden' }}>
        {E.map((x, i) => (
          // Xem ngang chỉ còn khung có tiếng; khung kia vẫn giữ sẵn bên ngoài, về dọc là có ngay.
          <Animated.View key={i} pointerEvents={i === main || dual ? 'auto' : 'none'} style={[frame, { height: split ? tall : fly ? Math.max(fly.h, boxH) : boxH, zIndex: i === main ? 2 : 1, opacity: i === main || (dual && !big) ? 1 : 0 }, !big && { transform: [{ translateY: slide[i].interpolate({ inputRange: [0, 1], outputRange: [0, tall] }) }] }]}>
            {/* 3.7: kênh trang đài (VL1-5…): đổi cỡ WebView từng khung hình thì trang dựng lại không kịp, nên WebView nhảy cỡ
                đúng một lần ngay từ đầu, rồi trượt êm từ giữa khung cũ về chỗ mới (khung ngoài vẫn co giãn như kênh thường). */}
            <Animated.View style={x.web && fly && !split ? { height: boxH, transform: [{ translateY: flyV.interpolate({ inputRange: [0, 1], outputRange: [(fly.h - boxH) / 2, 0] }) }] } : { height: split ? V : hFrame, overflow: 'hidden' }}>
              <Player wake={wake} e={x} wide={big} tall={upFull} insets={insets} title={i === main ? cur?.title : undefined} focus={i === main} aim={dual && i === aimI} dual={dual} onStep={(d) => step(i, d)} onSources={sources} onFull={full} onRec={recAt[i]} onExit={i === main ? () => void e.tune(tvLast.current ?? byId('vtv1')!) : undefined} />
            </Animated.View>
            {split && (i === main || dual) && <FrameRow ch={x.ch} title={name(x.ch)} sound={i === main && !x.muted} aim={dual && i === aimI} onAim={() => setAim(i)} onSound={() => (i === main ? (x.toggleMute(), E.forEach((y) => y.nudge())) : focus(i))} onRec={recAt[i]} onFull={() => rowFull(i)} onClose={() => shut(i)} />}
          </Animated.View>
        ))}
        {two === 'chon' && !wide && (
          <View style={[frame, { top: tall, height: V, zIndex: 3, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: glassOn ? '#050607' : '#11151d' }]}>
            <Icon name="two" size={30} />
            <Text style={{ fontSize: 16, fontWeight: '800' }}>Chọn kênh cho khung dưới</Text>
            <Text style={{ fontSize: 13, color: '#8a8f94' }}>Chạm một kênh trong danh sách bên dưới</Text>
            <Press label="Thôi xem 2 kênh" onPress={() => shut(1 - main)} style={[{ marginTop: 4, height: 32, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center', backgroundColor: '#1c1d1f' }, glassOn && G.pill]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Thôi</Text></Press>
          </View>
        )}
      </Animated.View>
      {/* Xem ngang thì chỉ ẩn phần dưới, xoay về dọc là có ngay, giữ nguyên chỗ đang cuộn. */}
      <View style={big ? { display: 'none' } : { flex: 1, overflow: 'hidden' }}>
        <RecBar open={pick} two={two || recCh === e.ch.id ? undefined : openTwo} hide={two ? [e.ch.id, ...(dual ? [o.ch.id] : [])] : NONE} />
        {/* Hai khung đã có hàng tên riêng, nhường chỗ cho danh sách kênh. */}
        {!two && <Info ch={e.ch} cur={cur} next={next} now={now} onRec={record} muted={e.muted} onMute={e.toggleMute} onFull={full} onList={() => e.js(e.web, 'window.__xtPage&&__xtPage()')} res={e.res} onExit={() => void e.tune(tvLast.current ?? byId('vtv1')!)} />}
        <Tabs tab={tab} setTab={setTab} W={P} onGear={gearOn} onApps={appsOn} onBrowse={browseOn} />
        <Pages tab={tab} W={P}>
          <Grid W={P} bottom={insets.bottom} active={E[aimI].ch} other={dual ? E[1 - aimI].ch : undefined} show={!big && !gear && tab === 0} onAir={onAir} pick={pick} hold={hold} />
          {/* 4.8.0 anh: bỏ hẳn thẻ TV360 (nhiều phim TV360 khóa trên web iPhone). Kênh tivi lấy nguồn TV360 và đăng nhập TV360 trong Cài đặt vẫn giữ. */}
          <Plus W={P} bottom={insets.bottom} show={!big && !gear && tab === 1} onPlay={play} onAcct={acctOn} />
          <Schedule epg={epg} load={loadDay} active={e.ch} now={now} bottom={insets.bottom} show={!big && !gear && tab === 2} onRec={recRow} onReplay={replayRow} />
        </Pages>
        <Settings open={gear} close={gearOff} W={P} bottom={insets.bottom} onView={onView} onVtv={onVtv} toAcct={toAcct} />
        <VtvgoKeep onAcct={acctOn} />
      </View>
      {!!note && (
        <View pointerEvents="none" style={{ position: 'absolute', zIndex: 30, top: (wide ? 0 : insets.top) + 12, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#e5534b' }} />
            <Text style={{ fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{note}</Text>
          </View>
        </View>
      )}
      <DuyetNhanh open={browse} W={W} top={insets.top} bottom={insets.bottom} onClose={browseOff} onEnter={browseIn} />
      <Sheet open={sheet} close={() => setSheet(null)} e={E[sheetI]} cur={onAir(E[sheetI].ch).cur} wide={wide} bottom={insets.bottom} />
      {/* 4.3: vuốt từ mép PHẢI, giữ 1 giây (vòng xanh đầy) rồi thả: sang Trình duyệt. Cùng cử chỉ để từ Trình duyệt về Tivi. */}
      {/* 4.7.5: dải vuốt mép phải hẹp 12pt (trước 26pt che nửa nút ✕, Loa, Toàn màn hình sát mép: bấm hụt) */}
      {apps === false && !big && !gear && <EdgeHold top={insets.top} bottom={insets.bottom} icon={<WebIco />} side="right" w={12} onDone={() => appsOn('web')} />}
      {/* 4.5: ngăn ứng dụng gắn từ lần mở đầu tiên rồi giữ luôn (Trình duyệt, Bida 3D sống tiếp khi về Tivi). */}
      {appsEver.current && (
        <View style={[StyleSheet.absoluteFill, { zIndex: apps !== false ? 100 : -1 }]} pointerEvents={apps !== false ? 'auto' : 'none'}>
          <Apps onBack={appsOff} start={apps || undefined} shown={apps !== false} startN={appsN} />
        </View>
      )}
    </View>
  );
}
const NONE: string[] = [];
const { frame } = StyleSheet.create({ frame: { position: 'absolute', left: 0, right: 0, top: 0 } });

// Biểu tượng Trình duyệt (quả địa cầu) trên nút tròn của cử chỉ mép trái.
function WebIco() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <SvgCircle cx={12} cy={12} r={9} stroke="#fff" strokeWidth={1.8} fill="none" />
      <SvgPath d="M3 12h18M12 3c-3 2.6-3 15.4 0 18M12 3c3 2.6 3 15.4 0 18" stroke="#fff" strokeWidth={1.6} fill="none" />
    </Svg>
  );
}
