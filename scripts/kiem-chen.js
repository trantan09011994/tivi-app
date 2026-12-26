// 4.9.6: kiểm cú pháp các đoạn mã chèn vào trang (chuỗi mẫu `...` nuốt dấu \ nên regex có thể hỏng mà tsc không biết).
// Chạy sau npm install (postinstall) và trên máy build: lỗi là dừng, không ra bản ipa hỏng.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'src', 'tiendo', 'ChatClaude.tsx');
const s = fs.readFileSync(file, 'utf8');
const a = s.indexOf('export const CHI_CHU = `');
if (a < 0) throw new Error('kiem-chen: không thấy CHI_CHU trong ChatClaude.tsx');
let i = s.indexOf('`', a) + 1;
while (!(s[i] === '`' && s[i - 1] !== '\\')) i++;
const lit = s.slice(s.indexOf('`', a), i + 1);
if (lit.includes('${')) throw new Error('kiem-chen: CHI_CHU không được có ${...}');
const code = eval(lit);
new Function(code); // ném lỗi cú pháp nếu hỏng
console.log('kiem-chen: CHI_CHU đúng cú pháp (' + code.length + ' ký tự)');
