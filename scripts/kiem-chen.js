// 4.9.6: kiểm cú pháp các đoạn mã chèn vào trang (chuỗi mẫu `...` nuốt dấu \ nên regex có thể hỏng mà tsc không biết).
// Chạy sau npm install (postinstall) và trên máy build: lỗi là dừng, không ra bản ipa hỏng.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'src', 'tiendo', 'ChatClaude.tsx');
const s = fs.readFileSync(file, 'utf8');
let n = 0;
for (const ten of ['CHI_CHU', 'DU_PHONG']) {
  const a = s.search(new RegExp('const ' + ten + ' = `'));
  if (a < 0) throw new Error('kiem-chen: không thấy ' + ten + ' trong ChatClaude.tsx');
  const b = s.indexOf('`', a);
  let i = b + 1;
  while (!(s[i] === '`' && s[i - 1] !== '\\')) i++;
  const lit = s.slice(b, i + 1);
  if (lit.includes('${')) throw new Error('kiem-chen: ' + ten + ' không được có ${...}');
  const code = eval(lit);
  new Function(code); // ném lỗi cú pháp nếu hỏng
  n += code.length;
  console.log('kiem-chen: ' + ten + ' đúng cú pháp (' + code.length + ' ký tự)');
}
