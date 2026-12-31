// 4.9.4 anh "các nút đồng bộ hơn": biểu tượng vẽ bằng nét (SVG) thay ký tự ⏸ ▶ ⇧ ▣ ⏮ ⏭.
// iPhone vẽ ⏸ ⏮ ⏭ thành hình cảm xúc màu xanh, lệch kiểu với các nút khác.
import Svg, { Path, Rect } from 'react-native-svg';

export type TenIco = 'dung' | 'chay' | 'lui' | 'len' | 'widget' | 'truoc' | 'sau' | 'tat' | 'quay' | 'dong';
export function Ico({ k, col, s = 16 }: { k: TenIco; col: string; s?: number }) {
  const n = { stroke: col, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      {k === 'dung' && <><Rect x={6} y={5} width={4} height={14} rx={1.2} fill={col} /><Rect x={14} y={5} width={4} height={14} rx={1.2} fill={col} /></>}
      {k === 'chay' && <Path d="M7 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L8.5 4.64A1 1 0 0 0 7 5.5z" fill={col} />}
      {k === 'lui' && <Path d="M17 5.5v13a1 1 0 0 1-1.5.86L5 12.86a1 1 0 0 1 0-1.72l10.5-6.5A1 1 0 0 1 17 5.5z" fill={col} />}
      {k === 'len' && <Path d="M12 19V6M6 11.5L12 5.5l6 6" {...n} />}
      {k === 'widget' && <><Rect x={4} y={4} width={16} height={16} rx={4} {...n} /><Rect x={8.5} y={8.5} width={7} height={7} rx={1.5} fill={col} /></>}
      {k === 'truoc' && <><Rect x={5} y={5} width={2.6} height={14} rx={1} fill={col} /><Path d="M19 6.2v11.6a.9.9 0 0 1-1.4.75L9.4 12.75a.9.9 0 0 1 0-1.5l8.2-5.8A.9.9 0 0 1 19 6.2z" fill={col} /></>}
      {k === 'sau' && <><Rect x={16.4} y={5} width={2.6} height={14} rx={1} fill={col} /><Path d="M5 6.2v11.6a.9.9 0 0 0 1.4.75l8.2-5.8a.9.9 0 0 0 0-1.5L6.4 5.45A.9.9 0 0 0 5 6.2z" fill={col} /></>}
      {k === 'quay' && <Path d="M14.5 5.5L8 12l6.5 6.5" {...n} />}
      {k === 'dong' && <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" {...n} />}
      {k === 'tat' && <><Path d="M12 3.5v8" {...n} /><Path d="M7.2 6.6a7 7 0 1 0 9.6 0" {...n} /></>}
    </Svg>
  );
}

/** Một kiểu nút cho cả trang: cao 40, bo tròn hẳn, viền mảnh, chữ 14.5 đậm; đang bật = nền vàng chữ đen. */
export const NUT = { height: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 8, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 6 };
export const CHU_NUT = { fontSize: 14.5, fontWeight: '700' as const };
