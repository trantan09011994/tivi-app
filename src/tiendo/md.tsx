import { View } from 'react-native';
import { C } from '../apps/kit';
import { Text } from '../ui';

// Markdown gọn cho câu trả lời của Claude: tiêu đề #, gạch đầu dòng, số thứ tự, khối ``` và **đậm**, `mã` trong dòng.
function inline(t: string, font: number) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
      <Text key={i} style={{ fontWeight: '700' }}>{p.slice(2, -2)}</Text>
    ) : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? (
      <Text key={i} style={{ fontFamily: 'Menlo', fontSize: font * 0.86, backgroundColor: 'rgba(255,255,255,0.09)' }}>{` ${p.slice(1, -1)} `}</Text>
    ) : (
      p
    ),
  );
}

export function Md({ text, font, tail }: { text: string; font: number; tail?: React.ReactNode }) {
  const out: React.ReactNode[] = [];
  const lines = text.split('\n');
  const base = { color: C.text, fontSize: font, lineHeight: font * 1.45 };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const last = i === lines.length - 1;
    if (l.trim().startsWith('```')) {
      const code: string[] = [];
      while (++i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i]);
      out.push(
        <View key={i} style={{ backgroundColor: '#0a0b0c', borderRadius: 10, padding: 10 }}>
          <Text selectable style={{ fontFamily: 'Menlo', fontSize: font * 0.78, color: '#c9d0d6', lineHeight: font * 1.1 }}>{code.join('\n')}</Text>
        </View>,
      );
      continue;
    }
    const h = /^(#{1,4})\s+(.*)/.exec(l);
    const b = /^(\s*)([-*•]|\d+[.)])\s+(.*)/.exec(l);
    if (!l.trim()) continue;
    if (h) out.push(<Text key={i} selectable style={[base, { fontWeight: '700', fontSize: font * (h[1].length === 1 ? 1.25 : 1.1), marginTop: 4 }]}>{inline(h[2], font)}{last && tail}</Text>);
    else if (b)
      out.push(
        <View key={i} style={{ flexDirection: 'row', paddingLeft: b[1].length > 1 ? 16 : 0 }}>
          <Text style={[base, { width: /\d/.test(b[2]) ? font * 1.6 : font * 1.1, color: C.grey }]}>{/\d/.test(b[2]) ? b[2] : '•'}</Text>
          <Text selectable style={[base, { flex: 1 }]}>{inline(b[3], font)}{last && tail}</Text>
        </View>,
      );
    else out.push(<Text key={i} selectable style={base}>{inline(l, font)}{last && tail}</Text>);
  }
  if (tail && (!lines.length || !lines[lines.length - 1].trim())) out.push(<Text key="t">{tail}</Text>);
  return <View style={{ gap: font * 0.5 }}>{out}</View>;
}
