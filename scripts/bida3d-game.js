// Nhúng game Bida 3D (một file HTML tự đủ, offline) vào Xem Tivi dưới dạng chuỗi JS.
// Game được dựng ở dự án E:\5 Github\bida-3d; có bản mới thì chạy lại: node scripts/bida3d-game.js [đường dẫn html]
const fs = require('fs');
const path = require('path');
const src = process.argv[2] || path.join(__dirname, '..', '..', 'bida-3d', 'game-src', 'bida-3d.html');
let html = fs.readFileSync(src, 'utf8');
// 4.5: sửa chạm cho Bida trong Xem Tivi (giả lập chạm 18/12, xem E:\5 Github\bida-3d\BAO-CAO-BAM-NHAM.md). Vá lúc nhúng để không
// đè lên bản game đang được nâng cấp; khi bản game đã tự sửa thì phần vá tương ứng tự bỏ qua (không tìm thấy chuỗi cũ).
const FIX_CSS = `<style id="xt-touch">
/* thanh lực cao lên 36px cho vừa tay; vùng chạm hẹp lại để không đè nút "Bi → lỗ" và "ngắm tinh" */
#power{bottom:calc(var(--sb) + 62px)!important}
#pwhit{width:58px!important;bottom:calc(var(--sb) + 42px)!important}
#pwv{bottom:calc(var(--sb) + 62px + min(28vh,250px) + 6px)!important}
/* vùng dưới chỉ nhận các nút: lớp chắn trong suốt dưới các nút, trên cảnh */
#xtblock{position:fixed;left:0;right:0;bottom:0;height:calc(var(--sb) + 62px + min(28vh,250px) + 28px);z-index:0;touch-action:none}
#hud.orb #xtblock,#hud.hide #xtblock{display:none}
#bguide{font-size:12.5px!important;letter-spacing:-.2px;white-space:nowrap}
</style>`;
const FIX_JS = `<script>(function(){var h=document.getElementById('hud');if(!h||document.getElementById('xtblock'))return;var b=document.createElement('div');b.id='xtblock';['pointerdown','pointermove','pointerup','touchstart','touchmove','wheel'].forEach(function(e){b.addEventListener(e,function(ev){ev.stopPropagation();},{passive:true});});h.insertBefore(b,h.firstChild);})();</script>`;
const OLD_PW = 's+(a.clientY-n)/(E.height*1.6)';
if (html.includes(OLD_PW)) html = html.replace(OLD_PW, 's+(a.clientY-n)/Math.max(90,Math.min(E.height*1.6,innerHeight-n-24))');

// 4.5: tạm dừng vòng vẽ khi game bị ẩn (Xem Tivi gọi window.__xtPause(true/false)).
const PAUSE_JS = `<script>(function(){var R=window.requestAnimationFrame.bind(window),q=[];window.__xtPause=function(p){window.__xtP=!!p;if(!p){var a=q;q=[];a.forEach(function(f){R(f)})}};window.requestAnimationFrame=function(f){if(window.__xtP){q.push(f);return 0}return R(f)}})();</script>`;
if (!html.includes('window.__xtPause')) html = html.replace('<head>', '<head>' + PAUSE_JS);
// Chỉ vá bản game cũ (trước 11:06 18/12); bản mới đã tự sửa các lỗi này.
const OLD = html.includes('#pwhit{position:absolute;right:0;width:92px;bottom:calc(var(--sb) + 6px)');
if (OLD && !html.includes('id="xt-touch"')) html = html.replace('</head>', FIX_CSS + '</head>').replace(/<\/body>(?![\s\S]*<\/body>)/, FIX_JS + '</body>');
const out = path.join(__dirname, '..', 'src', 'bida3d', 'game.js');
fs.writeFileSync(out, '// Tạo bởi scripts/bida3d-game.js, đừng sửa tay.\nexport default ' + JSON.stringify(html) + ';\n');
console.log('wrote', out, html.length, 'chars');
