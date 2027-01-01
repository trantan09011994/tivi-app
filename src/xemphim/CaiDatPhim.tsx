import { ActionSheetIOS, Alert, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, EdgeBack } from '../apps/kit';
import { Text } from '../ui';
import { CaiDat, caiDat, datCaiDat, tenFont, useCaiDat } from './luu';
import { May } from './may';
import { Hang, Nhan, Nhom, VeLai } from './parts';

type Chon<K extends keyof CaiDat> = [CaiDat[K], string][];
export const TOC: Chon<'tocDo'> = [[0.5, '0,5x'], [0.75, '0,75x'], [1, '1x'], [1.25, '1,25x'], [1.5, '1,5x'], [1.75, '1,75x'], [2, '2x']];
export const AN: Chon<'an'> = [[2, '2 giây'], [3, '3 giây'], [5, '5 giây'], [8, '8 giây'], [0, 'Không tự ẩn']];
const DUP: Chon<'dup'> = [[5, '5 giây'], [10, '10 giây'], [15, '15 giây'], [30, '30 giây']];
const SUB: Chon<'uuPhuDe'> = [['vie', 'Tiếng Việt'], ['eng', 'Tiếng Anh'], ['tat', 'Không tự bật']];
const TIENG: Chon<'uuTieng'> = [['goc', 'Gốc'], ['vie', 'Tiếng Việt'], ['eng', 'Tiếng Anh']];

export function chonMot<K extends keyof CaiDat>(ten: string, k: K, ds: Chon<K>) {
  ActionSheetIOS.showActionSheetWithOptions(
    { title: ten, options: [...ds.map((x) => (x[0] === caiDat()[k] ? `✓ ${x[1]}` : x[1])), 'Thôi'], cancelButtonIndex: ds.length, userInterfaceStyle: 'dark' },
    (i) => i < ds.length && datCaiDat({ [k]: ds[i][0] } as Partial<CaiDat>),
  );
}
const guiNhatKy = async () => {
  try {
    await Share.share({ url: await May!.nhatKy() });
  } catch (e) {
    Alert.alert('Chưa gửi được nhật ký', String((e as Error).message ?? e));
  }
};
const xoaNhatKy = () =>
  Alert.alert('Xóa nhật ký?', 'Chỉ xóa nhật ký chạy, phim vẫn còn.', [{ text: 'Thôi', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: () => void May?.xoaNhatKy() }]);
const chu = <K extends keyof CaiDat>(ds: Chon<K>, v: CaiDat[K]) => ds.find((x) => x[0] === v)?.[1] ?? String(v);

/** Bảng nhỏ khi đang xem: chỉ vài mục hay dùng, còn lại nằm ở Cài đặt của mục Xem phim. */
export function MucTrongPhim() {
  const c = useCaiDat();
  return (
    <View style={{ marginTop: 14 }}>
      <Nhom>
        <Hang ten="Tự ẩn nút khi không chạm" gt={chu(AN, c.an)} onPress={() => chonMot('Tự ẩn nút khi không chạm', 'an', AN)} />
        <Hang ten="Tự phát tập kế" bat={c.ke} onBat={(v) => datCaiDat({ ke: v })} />
        <Hang ten="Gửi file nhật ký" onPress={() => void guiNhatKy()} cuoi />
      </Nhom>
    </View>
  );
}

function CacMuc({ onKieu }: { onKieu: () => void }) {
  const c = useCaiDat();
  const bat = (k: 'tiep' | 'ke' | 'nen' | 'pip' | 'vuotDoc' | 'vuotNgang' | 'giu2x') => ({ bat: c[k], onBat: (v: boolean) => datCaiDat({ [k]: v } as Partial<CaiDat>) });
  const khoa = async (v: boolean) => {
    if (await May?.moKhoa()) datCaiDat({ khoa: v });
    else if (v) Alert.alert('Chưa bật được khóa', 'Face ID hoặc mật mã của máy chưa sẵn sàng.');
  };
  return (
    <>
      <Nhan>PHÁT</Nhan>
      <Nhom>
        <Hang ten="Tự ẩn nút khi không chạm" gt={chu(AN, c.an)} onPress={() => chonMot('Tự ẩn nút khi không chạm', 'an', AN)} />
        <Hang ten="Bấm đúp để tua" gt={chu(DUP, c.dup)} onPress={() => chonMot('Bấm đúp để tua', 'dup', DUP)} />
        <Hang ten="Nút tua trên màn" gt={chu(DUP as Chon<'nut'>, c.nut)} onPress={() => chonMot('Nút tua trên màn', 'nut', DUP as Chon<'nut'>)} />
        <Hang ten="Tốc độ mặc định" gt={chu(TOC, c.tocDo)} onPress={() => chonMot('Tốc độ mặc định', 'tocDo', TOC)} />
        <Hang ten="Xem tiếp chỗ đang dở" {...bat('tiep')} />
        <Hang ten="Tự phát tập kế" {...bat('ke')} />
        <Hang ten="Nghe tiếp khi khóa máy" {...bat('nen')} />
        <Hang ten="Cửa sổ nhỏ khi thoát app" {...bat('pip')} cuoi />
      </Nhom>
      <Nhan>PHỤ ĐỀ VÀ TIẾNG</Nhan>
      <Nhom>
        <Hang ten="Kiểu phụ đề" gt={tenFont(c.chu.font)} onPress={onKieu} />
        <Hang ten="Ưu tiên phụ đề" gt={chu(SUB, c.uuPhuDe)} onPress={() => chonMot('Ưu tiên phụ đề', 'uuPhuDe', SUB)} />
        <Hang ten="Ưu tiên tiếng" gt={chu(TIENG, c.uuTieng)} onPress={() => chonMot('Ưu tiên tiếng', 'uuTieng', TIENG)} cuoi />
      </Nhom>
      <Nhan>CỬ CHỈ</Nhan>
      <Nhom>
        <Hang ten="Vuốt trái: sáng, phải: tiếng" {...bat('vuotDoc')} />
        <Hang ten="Vuốt ngang để tua" {...bat('vuotNgang')} />
        <Hang ten="Giữ để xem 2x" {...bat('giu2x')} cuoi />
      </Nhom>
      <Nhan>KHO PHIM</Nhan>
      <Nhom><Hang ten="Khóa thư viện bằng Face ID" bat={c.khoa} onBat={(v) => void khoa(v)} cuoi /></Nhom>
      <Nhan>NHẬT KÝ CHẠY</Nhan>
      <Nhom>
        <Hang ten="Gửi file nhật ký" onPress={() => void guiNhatKy()} />
        <Hang ten="Xóa nhật ký" onPress={xoaNhatKy} cuoi />
      </Nhom>
    </>
  );
}

export function CaiDatPhim({ onBack, onKieu }: { onBack: () => void; onKieu: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top }]}>
      <View style={{ paddingHorizontal: 12 }}><VeLai ten="Xem phim" onPress={onBack} /></View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Text style={{ fontSize: 32, fontWeight: '800', paddingHorizontal: 16 }}>Cài đặt</Text>
        <CacMuc onKieu={onKieu} />
        <Text style={{ color: C.dim, fontSize: 14, lineHeight: 20, margin: 20 }}>Bộ phát: AetherEngine và FFmpeg (LGPL). Font theo giấy phép SIL OFL.</Text>
      </ScrollView>
      <EdgeBack onBack={onBack} />
    </View>
  );
}
