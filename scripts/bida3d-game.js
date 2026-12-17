// Nhúng game Bida 3D (một file HTML tự đủ, offline) vào Xem Tivi dưới dạng chuỗi JS.
// Game được dựng ở dự án E:\5 Github\bida-3d; có bản mới thì chạy lại: node scripts/bida3d-game.js [đường dẫn html]
const fs = require('fs');
const path = require('path');
const src = process.argv[2] || path.join(__dirname, '..', '..', 'bida-3d', 'game-src', 'bida-3d.html');
const html = fs.readFileSync(src, 'utf8');
const out = path.join(__dirname, '..', 'src', 'bida3d', 'game.js');
fs.writeFileSync(out, '// Tạo bởi scripts/bida3d-game.js, đừng sửa tay.\nexport default ' + JSON.stringify(html) + ';\n');
console.log('wrote', out, html.length, 'chars');
