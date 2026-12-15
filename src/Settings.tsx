import { memo, ReactNode, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, ScrollView, ScrollViewInstance, StyleSheet, ViewInstance, TextInput, View } from 'react-native';
import app from '../app.json';
import { COMMIT } from './build';
import { byId, Channel, CHANNELS, GROUPS } from './channels';
import { DragList, Scroller } from './DragList';
import { junk, sweep } from './clean';
import { checkAll, Mark, stopCheck, useCheck } from './fix';
import { Prefs, resetOrder, setPrefs, useChannels, usePrefs } from './prefs';
import { clearTemp, freeGB, savePending, tempInfo, useRec } from './rec/store';
import { Icon, Logo, Press, Text } from './ui';

const GREY = '#aeb6c4';
const ROW = 52;
const size = (b: number) => (b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1)} GB`);

// Trang trượt vào từ bên phải, vẫn thấy kênh đang phát ở trên.
export const Settings = memo(Panel);
function Panel({ open, close, W, bottom, onView }: { open: boolean; close: () => void; W: number; bottom: number; onView: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const [alive, setAlive] = useState(false);
  const [sort, setSort] = useState(false);
  const [links, setLinks] = useState(false);
  useEffect(() => {
    if (open) setAlive(true);
    else go(v, 0, () => setAlive(false));
  }, [open]);
  useEffect(() => {
    if (alive) go(v, 1);
  }, [alive]);
  if (!alive) return null;
  const x = v.interpolate({ inputRange: [0, 1], outputRange: [W, 0] });
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 10, backgroundColor: '#0a0c11', transform: [{ translateX: x }] }]}>
      <Main close={close} bottom={bottom} onSort={() => setSort(true)} onLinks={() => setLinks(true)} onView={onView} />
      <Slide open={sort} W={W}>
        <Sort close={() => setSort(false)} bottom={bottom} />
      </Slide>
      <Slide open={links} W={W}>
        <Links close={() => setLinks(false)} bottom={bottom} />
      </Slide>
    </Animated.View>
  );
}

const go = (v: Animated.Value, toValue: number, end?: () => void) => Animated.timing(v, { toValue, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => finished && end?.());

function Slide({ open, W, children }: { open: boolean; W: number; children: ReactNode }) {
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
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0a0c11', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [W, 0] }) }] }]}>{children}</Animated.View>;
}

const Head = ({ title, back, close }: { title: string; back: string; close: () => void }) => (
  <View style={st.head}>
    <Press label={back} onPress={close} style={st.back}><Icon name="prev" size={20} /></Press>
    <Text style={{ flex: 1, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>{title}</Text>
  </View>
);
const Box = ({ title, children }: { title: string; children: ReactNode }) => (
  <View>
    <Text style={st.h}>{title}</Text>
    <View style={st.box}>{children}</View>
  </View>
);
const Note = ({ children }: { children: ReactNode }) => <Text style={st.note}>{children}</Text>;

// Hàng nút chọn một trong vài mức.
function Pick<K extends keyof Prefs>({ label, k, items, note, after }: { label: string; k: K; items: [Prefs[K], string][]; note?: string; after?: () => void }) {
  const p = usePrefs();
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.label}>{label}</Text>
      <View style={st.seg}>
        {items.map(([v, t]) => (
          <Press
            key={t}
            label={`${label}: ${t}`}
            onPress={() => {
              if (p[k] === v) return;
              setPrefs({ [k]: v } as Partial<Prefs>);
              after?.();
            }}
            style={[st.opt, p[k] === v && { backgroundColor: '#4a5468' }]}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: p[k] === v ? '#fff' : GREY }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t}</Text>
          </Press>
        ))}
      </View>
      {!!note && <Note>{note}</Note>}
    </View>
  );
}

function Main({ close, bottom, onSort, onLinks, onView }: { close: () => void; bottom: number; onSort: () => void; onLinks: () => void; onView: () => void }) {
  const chk = useCheck();
  const bad = Object.values(chk.marks).filter((m) => m === 'loi').length;
  const p = usePrefs();
  const rec = useRec();
  const [temp, setTemp] = useState(tempInfo);
  const [album, setAlbum] = useState(p.album);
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
  return (
    <View style={{ flex: 1 }}>
      <Head title="Cài đặt" back="Đóng cài đặt" close={close} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}>
        <Box title="Kênh">
          <Press label="Sắp xếp và xóa đài" onPress={onSort} style={st.line}>
            <View style={{ flex: 1 }}>
              <Text style={st.label}>Sắp xếp và xóa đài</Text>
              <Text style={st.note} numberOfLines={1}>{gone ? `Đã xóa ${gone} đài địa phương` : 'Kéo để đổi chỗ, xóa đài địa phương không xem'}</Text>
            </View>
            <Icon name="next" size={18} />
          </Press>
          <Press label="Kiểm tra và sửa link" onPress={onLinks} style={st.line}>
            <View style={{ flex: 1 }}>
              <Text style={st.label}>Kiểm tra và sửa link</Text>
              <Text style={st.note} numberOfLines={1}>{chk.run ? `Đang dò ${chk.done}/${Object.keys(chk.marks).length} kênh` : chk.at ? (bad ? `Lần dò trước: ${bad} kênh chưa xem được` : 'Lần dò trước: mọi kênh đều tốt') : 'Một nút dò mọi kênh, kênh lỗi tự tìm link mới'}</Text>
            </View>
            <Icon name="next" size={18} />
          </Press>
        </Box>

        <Box title="Ghi chương trình">
          <Pick label="Chất lượng ghi" k="rec" items={[[0, 'Cao nhất'], [720, '720p'], [480, '480p']]} note="Mức thấp cho file nhẹ hơn. Đài chỉ có một mức hình thì ghi theo mức đó." />
          <Pick label="Khi bấm nút Ghi" k="end" items={[['hoi', 'Hỏi tôi'], ['het', 'Hết chương trình'], ['dung', 'Đến khi dừng']]} />
          <Note>Đang ghi vẫn đổi sang xem kênh khác được. Khóa máy hoặc ra ngoài app thì iPhone chỉ cho ghi tiếp khi còn một kênh thường đang phát; đang xem kênh trang đài (THVL2-5, An Giang 2, 3) mà ra ngoài thì bản ghi tạm ngưng.</Note>
          <Pick label="Cảnh báo khi còn trống dưới" k="low" items={[[1, '1 GB'], [2, '2 GB'], [5, '5 GB']]} note={`iPhone đang trống ${free.toFixed(1)} GB. Còn dưới 0,5 GB thì bản ghi tự dừng và lưu lại.`} />
          <View style={{ gap: 8 }}>
            <Text style={st.label}>Album trong Ảnh</Text>
            <TextInput accessibilityLabel="Tên album" value={album} onChangeText={setAlbum} onEndEditing={saveAlbum} onBlur={saveAlbum} maxLength={40} maxFontSizeMultiplier={1} returnKeyType="done" placeholder="Xem Tivi" placeholderTextColor="#6b7486" style={st.input} />
          </View>
          <View style={[st.line, { paddingVertical: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={st.label}>File tạm {size(temp.bytes)}</Text>
              <Text style={st.note} numberOfLines={2}>{rec ? 'Đang ghi nên chưa xóa được.' : temp.pending ? `${temp.pending} bản ghi chờ lưu vào Ảnh` : temp.bytes ? 'Phần ghi dở của lần trước' : 'Không có gì cần xóa'}</Text>
            </View>
            {!rec && temp.bytes > 0 && <Press label="Xóa file tạm" onPress={clean} style={st.btn}><Text style={{ fontSize: 13, fontWeight: '700' }}>Xóa</Text></Press>}
          </View>
        </Box>

        <Box title="Xem">
          <Pick label="Chất lượng khi xem" k="view" items={[[0, 'Tự động'], [1080, '1080p'], [720, '720p']]} note="Tự động đổi mức theo mạng. Chọn 1080p mà mạng yếu thì hình có thể dừng. Đài không có mức đã chọn thì lấy mức gần nhất; VTV1 1080p luôn tự động." after={onView} />
          <Pick label="Xoay theo máy" k="turn" items={[[true, 'Bật'], [false, 'Tắt']]} note="Tắt thì chỉ xoay khi bấm nút trên hình. iPhone đang khóa dọc thì app cũng không tự xoay." />
          <Pick label="Tự bấm Bỏ qua quảng cáo" k="skip" items={[[true, 'Bật'], [false, 'Tắt']]} note="Chỉ bấm khi quảng cáo của đài đã cho bỏ qua. Áp dụng từ lần mở kênh sau." />
        </Box>

        <Box title="Bộ nhớ">
          <View style={[st.line, { paddingVertical: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={st.label}>Dọn rác {size(trash)}</Text>
              <Text style={st.note} numberOfLines={3}>{swept ? `Vừa dọn xong, giải phóng ${size(swept)}.` : 'Bộ nhớ đệm của trang đài, hình và dữ liệu tải tạm, file ghi thừa. Không xóa cài đặt, bản ghi chờ lưu và lựa chọn đủ 18 tuổi.'}</Text>
            </View>
            <Press label="Dọn rác" onPress={tidy} style={st.btn}><Text style={{ fontSize: 13, fontWeight: '700' }}>Dọn</Text></Press>
          </View>
        </Box>

        <Box title="Thông tin">
          <View style={st.line}><Text style={[st.label, { flex: 1 }]}>Phiên bản</Text><Text style={{ fontSize: 14, color: GREY }}>{app.expo.version} ({COMMIT})</Text></View>
          <Note>{CHANNELS.length} kênh, lấy từ luồng miễn phí và trang chính thức của các đài. Nội dung và quảng cáo thuộc về đài phát. Bản ghi chỉ để xem riêng.</Note>
        </Box>
      </ScrollView>
    </View>
  );
}

const MARK: Record<Mark, [string, string]> = { cho: ['Chờ', '#6b7486'], do: ['Đang dò…', '#ffd34f'], ok: ['Tốt', '#5fd68a'], sua: ['Đã sửa', '#5eead4'], loi: ['Chưa xem được', '#ff6b5e'] };

// Một nút: dò mọi kênh đang hiện trong danh sách, kênh lỗi tự tìm link mới.
function Links({ close, bottom }: { close: () => void; bottom: number }) {
  const c = useCheck();
  const list = useChannels();
  const ids = Object.keys(c.marks);
  const n = ids.length;
  const count = (m: Mark) => ids.filter((id) => c.marks[id] === m).length;
  // Dò xong: kênh lỗi và kênh vừa sửa lên đầu.
  const rank = (ch: Channel) => (c.run ? 0 : ({ loi: 0, sua: 1 } as Record<string, number>)[c.marks[ch.id]] ?? 2);
  const rows = n ? [...list.filter((ch) => c.marks[ch.id])].sort((a, b) => rank(a) - rank(b)) : [];
  return (
    <View style={{ flex: 1 }}>
      <Head title="Kiểm tra và sửa link" back="Về cài đặt" close={close} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24, gap: 12 }}>
        <View style={st.box}>
          <Note>App mở thử từng kênh. Kênh không phát được thì tự xin link mới từ nguồn của đài, thử lại link gốc, rồi tìm link phát công khai trên trang chính thức của đài. Link sửa được lưu lại cho lần sau. App cũng tải bảng sửa link chung để không phải cài bản mới khi đài đổi link.</Note>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Press label={c.run ? 'Đang kiểm tra' : 'Kiểm tra và sửa tất cả'} onPress={() => void (!c.run && checkAll(list))} style={[st.big, { flex: 1 }, c.run && { opacity: 0.6 }]}>
              <Icon name={c.run ? 'source' : 'check'} size={18} />
              <Text style={{ fontSize: 15, fontWeight: '800' }}>{c.run ? `Đang dò ${c.done}/${n}` : c.at ? 'Kiểm tra lại' : 'Kiểm tra và sửa tất cả'}</Text>
            </Press>
            {c.run && <Press label="Dừng kiểm tra" onPress={stopCheck} style={[st.big, { width: 84, backgroundColor: '#3a4252' }]}><Text style={{ fontSize: 15, fontWeight: '800' }}>Dừng</Text></Press>}
          </View>
          {n > 0 && (
            <View style={{ gap: 8 }}>
              <View style={st.bar}><View style={[st.fill, { width: `${Math.round((c.done / n) * 100)}%` }]} /></View>
              <Text style={st.note}>{`${count('ok')} tốt · ${count('sua')} đã sửa · ${count('loi')} chưa xem được${c.run ? ` · còn ${n - c.done}` : ''}`}</Text>
              {!!c.note && <Text style={st.note}>{c.note}</Text>}
              {!c.run && count('loi') > 0 && <Text style={st.note}>Kênh chưa xem được thường do đài đang tạm ngưng phát hoặc đã đổi trang. App vẫn tự thử lại khi bạn mở kênh đó.</Text>}
            </View>
          )}
        </View>
        {rows.length > 0 && (
          <View style={st.list}>
            {rows.map((ch) => {
              const [t, color] = MARK[c.marks[ch.id]];
              return (
                <View key={ch.id} style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12 }}>
                  <Logo ch={ch} size={32} />
                  <Text style={[st.label, { flex: 1 }]} numberOfLines={1}>{ch.name}</Text>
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
          <View style={st.list}>
            <DragList ids={p.groups} h={ROW} scroller={scroller} onChange={(groups) => setPrefs({ groups })} name={(g) => GROUPS.find((x) => x[0] === g)![1]} row={(g) => <Text style={[st.label, { paddingLeft: 14 }]} numberOfLines={1}>{GROUPS.find((x) => x[0] === g)![1]}</Text>} />
          </View>
          <Text style={st.h}>Đài địa phương ({shown.length})</Text>
          <View style={st.list}>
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
                    <Press label={`Xóa ${c.name}`} onPress={() => setPrefs({ hidden: [...p.hidden, id] })} style={[st.round, { backgroundColor: '#e5263a' }]}><View style={st.minus} /></Press>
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
                <Press label="Khôi phục tất cả" onPress={() => setPrefs({ hidden: [] })} style={[st.btn, { marginBottom: 6 }]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Khôi phục tất cả</Text></Press>
              </View>
              <View style={st.list}>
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
          <Press label="Về thứ tự gốc" onPress={resetOrder} style={[st.btn, { alignSelf: 'center', marginTop: 18 }]}><Text style={{ fontSize: 13, fontWeight: '700' }}>Về thứ tự gốc</Text></Press>
        </ScrollView>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  head: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  h: { fontSize: 14, fontWeight: '700', color: GREY, marginTop: 14, marginBottom: 7 },
  box: { padding: 14, gap: 18, borderRadius: 18, backgroundColor: '#151922' },
  list: { borderRadius: 18, backgroundColor: '#151922', overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 17, color: GREY },
  seg: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.07)' },
  opt: { flex: 1, height: 34, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  input: { height: 42, paddingHorizontal: 12, borderRadius: 12, fontSize: 15, color: '#f3f5f9', backgroundColor: 'rgba(255,255,255,0.07)' },
  btn: { height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: '#2c3444' },
  round: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  big: { height: 46, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2f6fe0' },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#5eead4' },
  minus: { width: 11, height: 2.5, borderRadius: 1, backgroundColor: '#fff' },
});
