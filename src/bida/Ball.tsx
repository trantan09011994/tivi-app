import { memo, useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';

// Màu bi chuẩn: 1 vàng, 2 xanh dương, 3 đỏ, 4 tím, 5 cam, 6 xanh lá, 7 nâu đỏ, 8 đen; 9-15 là bi sọc cùng màu.
const COL = ['', '#f2c200', '#1f56c9', '#d42323', '#5b2a9a', '#f07316', '#138a4a', '#7a1d1d', '#151515'];
const IVORY = '#f3efe4';

function BallImpl({ n, size }: { n: number; size: number }) {
  const id = useId().replace(/:/g, '');
  const stripe = n > 8;
  const c = COL[stripe ? n - 8 : n];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <ClipPath id={`clip${id}`}>
          <Circle cx="50" cy="50" r="50" />
        </ClipPath>
        <RadialGradient id={`shade${id}`} cx="36" cy="30" r="72" gradientUnits="userSpaceOnUse">
          <Stop offset="0.34" stopColor="#000" stopOpacity="0" />
          <Stop offset="0.6" stopColor="#000" stopOpacity="0.22" />
          <Stop offset="0.84" stopColor="#000" stopOpacity="0.54" />
          <Stop offset="1" stopColor="#000" stopOpacity="0.76" />
        </RadialGradient>
        <RadialGradient id={`bounce${id}`} cx="50" cy="118" r="42" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#fff" stopOpacity="0.5" />
          <Stop offset="1" stopColor="#fff" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`spec${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#fff" stopOpacity="1" />
          <Stop offset="0.45" stopColor="#fff" stopOpacity="0.48" />
          <Stop offset="1" stopColor="#fff" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <G clipPath={`url(#clip${id})`}>
        <Circle cx="50" cy="50" r="50" fill={stripe ? IVORY : c} />
        {stripe && <Ellipse cx="50" cy="50" rx="72" ry="33" fill={c} />}
        <Circle cx="50" cy="50" r="28" fill="#fff" />
        <SvgText
          x="50"
          y={n > 9 ? 60.9 : 62.4}
          fontSize={n > 9 ? 31 : 35}
          fontWeight="800"
          fill="#111"
          textAnchor="middle"
        >
          {n}
        </SvgText>
        <Circle cx="50" cy="50" r="50" fill={`url(#shade${id})`} />
        <Circle cx="50" cy="50" r="50" fill={`url(#bounce${id})`} />
        <Ellipse cx="72" cy="80" rx="13" ry="6" fill={`url(#spec${id})`} opacity={0.4} transform="rotate(-42 72 80)" />
        <Ellipse cx="37" cy="21" rx="23" ry="15" fill={`url(#spec${id})`} transform="rotate(-28 38 22)" />
      </G>
    </Svg>
  );
}

export const Ball = memo(BallImpl);
