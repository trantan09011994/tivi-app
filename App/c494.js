window.__xtThu=1;window.__xtNhap="web";window.ReactNativeWebView={postMessage:function(){}};(function(){
  if (window.__xtChat) { window.__xtCoSet && window.__xtCoSet(window.__xtCo || 100); return; }
  window.__xtChat = true;
  // 4.9.3: trang claude.ai chỉ cuộn trong khung chat; iOS tự cuộn cả window lên khi bàn phím mở làm ô chat lệch khỏi mép phím.
  // Khung WebView đã thu lên trên bàn phím, nên window luôn giữ ở mép trên.
  if ((location.hostname === 'claude.ai' || window.__xtThu)) window.addEventListener('scroll', function(){ if (window.scrollY || window.scrollX) window.scrollTo(0,0); }, { passive: true });
  var mau = document.createElement('style');
  mau.textContent = ':root,[data-mode=dark],.dark{--bg-000:210 5% 7.5%!important;--bg-100:0 0% 0%!important;--bg-200:210 5% 4%!important;--bg-300:210 5% 9%!important;--bg-400:210 5% 11%!important;--bg-500:210 5% 13%!important}'
    + 'html,body{background:#000!important}'
    // 4.8.4 anh: "khung chat kéo trái phải lên xuống được, to hơn màn xíu". Trang khít đúng bề ngang, không kéo ngang,
    // không nảy cả khung; chỉ khung tin nhắn bên trong cuộn dọc.
    + 'html,body{max-width:100vw!important;overflow-x:hidden!important;overscroll-behavior:none!important}'
    // 4.8.4 anh: "Xài font apple đi": trang Claude dùng font hệ thống của iPhone (SF Pro) như phần app và widget;
    // đoạn mã giữ font chữ đều. Biểu tượng của trang là hình SVG nên không bị ảnh hưởng.
    + ':root,body{--font-ui:-apple-system,system-ui,sans-serif!important;--font-sans:-apple-system,system-ui,sans-serif!important;--font-serif:-apple-system,system-ui,sans-serif!important;--font-claude-response:-apple-system,system-ui,sans-serif!important;--font-user-message:-apple-system,system-ui,sans-serif!important;--font-ui-serif:-apple-system,system-ui,sans-serif!important}'
    + 'html,body,button,input,textarea,select,p,span,div,a,li,h1,h2,h3,h4,h5,h6,td,th,label,blockquote,strong,em{font-family:-apple-system,system-ui,sans-serif!important}'
    + 'pre,code,kbd,samp,pre *,code *{font-family:ui-monospace,Menlo,monospace!important}';
  // chạm ô nhập có chữ nhỏ hơn 16px là iPhone tự phóng trang to lên rồi không thu lại: khóa tỷ lệ 1
  var dangVe = false;
  function khoaZoom(){
    if (dangVe) return;
    var m = document.querySelector('meta[name=viewport]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; (document.head || document.documentElement).appendChild(m); }
    var c = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    if (m.getAttribute('content') !== c) m.setAttribute('content', c);
  }
  khoaZoom(); document.addEventListener('DOMContentLoaded', khoaZoom); setTimeout(khoaZoom, 1500); setInterval(khoaZoom, 3000);
  // 4.9.4 anh: "lâu lâu tự phóng to ra". Trang thay thẻ viewport giữa 2 lần kiểm (3 giây) mà đúng lúc chạm ô nhập là iPhone phóng.
  // Giờ: trang đổi thẻ là đặt lại ngay; ô nhập luôn chữ >= 16px (iPhone chỉ tự phóng khi chữ ô nhập dưới 16px);
  // chặn chụm hai ngón, chạm đúp; lỡ đã phóng (tỷ lệ > 1) thì đưa về 1 liền.
  // chỉ theo dõi phần <head> (thẻ viewport nằm đó); theo dõi cả trang thì lúc Claude đang trả lời hàm này chạy liên tục, gây giật
  var theoHead = null;
  function soiHead(){
    var h = document.head; if (!h || h === theoHead) return; theoHead = h;
    try { new MutationObserver(khoaZoom).observe(h, { childList: true, subtree: true, attributes: true, attributeFilter: ['content'] }); } catch (e) {}
  }
  soiHead(); document.addEventListener('DOMContentLoaded', function(){ soiHead(); khoaZoom(); });
  try { new MutationObserver(soiHead).observe(document.documentElement, { childList: true }); } catch (e) {}
  var khoa = document.createElement('style'); khoa.id = 'xt-khoa';
  khoa.textContent = 'html,body{touch-action:pan-x pan-y!important}textarea,input,select,[contenteditable=true],[contenteditable=""],.ProseMirror{font-size:max(16px,1em)!important}';
  var veMot = function(){
    var vv = window.visualViewport; if (!vv || vv.scale <= 1.01) return;
    var m = document.querySelector('meta[name=viewport]'); if (!m) return;
    // đặt tạm 1.01 rồi về 1: iPhone mới chịu vẽ lại về tỷ lệ 1 (đặt thẳng 1 khi thẻ đã là 1 thì nó bỏ qua)
    dangVe = true;
    m.setAttribute('content', 'width=device-width, initial-scale=1.01, maximum-scale=1.01, user-scalable=no, viewport-fit=cover');
    setTimeout(function(){ dangVe = false; khoaZoom(); }, 30);
  };
  window.__xtVeMot = veMot;
  if (window.visualViewport) window.visualViewport.addEventListener('resize', veMot);
  document.addEventListener('gesturestart', function(e){ e.preventDefault(); }, { passive: false });
  document.addEventListener('focusin', function(){ khoaZoom(); setTimeout(veMot, 350); }, true);
  var co = document.createElement('style'); co.id = 'xt-co';
  window.__xtCoSet = function(n){ window.__xtCo = n; co.textContent = 'html{font-size:' + n + '%!important;-webkit-text-size-adjust:100%!important}'; };
  window.__xtCoSet(window.__xtCo || 100);
  function gan(){ var h = document.head || document.documentElement; if (!co.isConnected) h.appendChild(co); if (!mau.isConnected) h.appendChild(mau); if (!khoa.isConnected) h.appendChild(khoa); }
  gan(); document.addEventListener('DOMContentLoaded', gan); setTimeout(gan, 1500);
  // 4.7.9 anh: ô nhập do app tự vẽ (mượt như app gốc), nội dung chat vẫn là trang claude.ai.
  // App chỉ đưa chữ/ảnh anh gõ vào ô chat của trang rồi bấm nút Gửi của trang, như anh tự bấm. Không đọc gì gửi đi đâu khác.
  var an = document.createElement('style'); an.id = 'xt-an';
  an.textContent = '[data-xtan]{position:absolute!important;left:-9999px!important;height:1px!important;overflow:hidden!important;opacity:0!important}';
  function oNhap(){ return document.querySelector('div.ProseMirror[contenteditable=true]') || document.querySelector('[contenteditable=true][role=textbox]'); }
  function hop(ed){ return ed && (ed.closest('fieldset') || ed.closest('form') || ed.parentElement && ed.parentElement.parentElement && ed.parentElement.parentElement.parentElement); }
  function nut(re){ var bs = document.querySelectorAll('button[aria-label]'); for (var i = 0; i < bs.length; i++) if (re.test(bs[i].getAttribute('aria-label'))) return bs[i]; return null; }
  function bao(o){ try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) {} }
  var cu = '';
  function soi(){
    var ed = oNhap(), h = hop(ed), app = window.__xtNhap !== 'web';
    if (!an.isConnected) (document.head || document.documentElement).appendChild(an);
    var cuH = document.querySelector('[data-xtan]');
    if (cuH && (cuH !== h || !app)) cuH.removeAttribute('data-xtan');
    if (h && app) h.setAttribute('data-xtan', '1');
    var st = (ed ? 'co' : 'khong') + (nut(/^(stop|dừng)/i) ? ':ban' : '');
    if (st !== cu) { cu = st; bao({ t: 'nhap', co: !!ed, ban: st.indexOf(':ban') > 0 }); }
  }
  // ô nhập của trang (mặc định): không soi gì, trang chạy y như mở bằng Safari
  var hen = 0;
  function bat(){ clearInterval(hen); if (window.__xtNhap !== 'web') { hen = setInterval(soi, 800); soi(); } else soi(); }
  bat();
  window.__xtNhapSet = function(m){ window.__xtNhap = m; cu = ''; bat(); };
  window.__xtDung = function(){ var b = nut(/^(stop|dừng)/i); if (b) b.click(); };
  // 4.7.9 anh: ảnh, video, tệp Claude gửi lưu được về máy. Nút Tải của trang tạo liên kết blob:/data: (WKWebView không tự tải)
  // nên app lấy nội dung tệp đó rồi lưu: ảnh, video vào Ảnh; tệp khác mở bảng Chia sẻ (Lưu vào Tệp).
  function layTep(u, ten){
    fetch(u, { credentials: 'include' }).then(function(r){ return r.blob(); }).then(function(b){
      if (b.size > 60 * 1024 * 1024) return bao({ t: 'tep', loi: 'lon' });
      var fr = new FileReader(); fr.onload = function(){ var s = String(fr.result); bao({ t: 'tep', ten: ten || 'tep', loai: b.type || '', b64: s.slice(s.indexOf(',') + 1) }); }; fr.readAsDataURL(b);
    }).catch(function(){ bao({ t: 'tep', loi: 'tai' }); });
  }
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return;
    var h = a.href || '';
    if (a.hasAttribute('download') || /^(blob|data):/.test(h)) { e.preventDefault(); e.stopImmediatePropagation(); layTep(h, a.getAttribute('download') || ''); }
  }, true);
  var cl = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){ if (this.hasAttribute('download') || /^(blob|data):/.test(this.href || '')) return layTep(this.href, this.getAttribute('download') || ''); return cl.apply(this, arguments); };
  // 4.8.4 anh: "đính kèm hình ảnh vào thẳng menu photo". Trang bấm mở ô chọn tệp thì app mở thẳng thư viện Ảnh,
  // ảnh chọn xong đưa vào đúng ô chọn tệp đó như khi chọn bằng menu iPhone. Muốn tệp khác (PDF...) hay chụp ảnh:
  // đóng thư viện Ảnh không chọn gì thì lần bấm đính kèm kế (30 giây) đi qua menu iPhone như cũ. Máy không có DataTransfer thì cũng để menu cũ.
  var tepCho = null;
  document.addEventListener('click', function(e){
    var inp = e.target; if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file') return;
    if (window.__xtTepCu && Date.now() < window.__xtTepCu) { window.__xtTepCu = 0; return; }
    if (typeof DataTransfer === 'undefined') return;
    var ac = (inp.getAttribute('accept') || '').toLowerCase();
    if (ac && ac.indexOf('image') < 0 && ac.indexOf('*/*') < 0) return; // ô chỉ nhận PDF... thì để menu iPhone
    e.preventDefault(); e.stopImmediatePropagation();
    tepCho = inp; bao({ t: 'chonanh', nhieu: !!inp.multiple });
  }, true);
  // 4.9.3 anh: "Bấm cái vô thẳng photo, 2 cái dưới tôi hông xài": chạm nút + của ô chat là mở thẳng thư viện Ảnh (qua ô chọn tệp
  // ở trên), không hiện bảng 3 mục. Nhấn giữ nút + (0,45 giây) thì ra bảng cũ của trang (tệp khác, lệnh...). Không thấy ô chọn tệp
  // (trang đổi giao diện) thì cũng để bảng cũ hiện, không làm mất đính kèm.
  var laCong = function(b){
    if (!b || b.tagName !== 'BUTTON') return false;
    var t = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('data-testid') || '')).toLowerCase();
    if (/send|gửi|stop|model|opus|sonnet|haiku|fable|voice|mic/.test(t)) return false;
    if (!/plus|attach|add|upload|đính kèm|thêm|tải lên|tệp|file/.test(t)) return false;
    for (var p = b.parentElement, i = 0; p && i < 7; p = p.parentElement, i++) if (p.querySelector('[contenteditable=true],textarea')) return true;
    return false;
  };
  var cong = null, congT = 0, congGiu = null, congQua = false;
  var moBang = function(b){
    congQua = true;
    try { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse', isPrimary: true })); } catch (e) {}
    setTimeout(function(){ if (!document.querySelector('[role=menu]')) b.click(); setTimeout(function(){ congQua = false; }, 50); }, 150);
  };
  document.addEventListener('pointerdown', function(e){
    if (congQua) return;
    var b = e.target && e.target.closest && e.target.closest('button'); if (!laCong(b)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    cong = b; congT = Date.now(); clearTimeout(congGiu);
    congGiu = setTimeout(function(){ var x = cong; cong = null; if (x) moBang(x); }, 450);
  }, true);
  document.addEventListener('pointerup', function(e){
    if (congQua || !cong) return;
    var b = cong; cong = null; clearTimeout(congGiu);
    e.preventDefault(); e.stopImmediatePropagation();
    var inp = document.querySelector('input[type=file]');
    var ac = inp ? (inp.getAttribute('accept') || '').toLowerCase() : '';
    if (!inp || typeof DataTransfer === 'undefined' || (ac && ac.indexOf('image') < 0 && ac.indexOf('*/*') < 0)) return moBang(b);
    inp.click(); // ô chọn tệp: bắt ở dưới, mở thư viện Ảnh
  }, true);
  document.addEventListener('pointercancel', function(){ cong = null; clearTimeout(congGiu); }, true);
  document.addEventListener('click', function(e){
    if (congQua) return;
    var b = e.target && e.target.closest && e.target.closest('button');
    if (laCong(b) && Date.now() - congT < 1500) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.__xtAnhVao = function(anh){
    var inp = tepCho && tepCho.isConnected ? tepCho : document.querySelector('input[type=file]'); tepCho = null;
    if (!inp || !anh || !anh.length) return;
    try {
      var dt = new DataTransfer();
      anh.forEach(function(a){ var bin = atob(a.b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); dt.items.add(new File([u], a.ten, { type: a.loai })); });
      inp.files = dt.files; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) { bao({ t: 'chonanh_loi' }); }
  };
  window.__xtGui = function(id, chu, anh){
    var ed = oNhap(); if (!ed) return bao({ t: 'gui', id: id, ok: false, loi: 'khong-o' });
    var buoc2 = function(){
      ed.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, chu || '');
      var n = 0, t = setInterval(function(){
        var b = nut(/^(send|gửi)/i);
        if (b && !b.disabled) { clearInterval(t); b.click(); bao({ t: 'gui', id: id, ok: true }); }
        else if (++n > 150) { clearInterval(t); bao({ t: 'gui', id: id, ok: false, loi: anh && anh.length ? 'anh' : 'nut' }); }
      }, 100);
    };
    if (!anh || !anh.length) return buoc2();
    var inp = document.querySelector('input[type=file]');
    if (!inp) return bao({ t: 'gui', id: id, ok: false, loi: 'khong-tep' });
    try {
      var dt = new DataTransfer();
      anh.forEach(function(a){ var bin = atob(a.b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); dt.items.add(new File([u], a.ten, { type: a.loai })); });
      inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) { return bao({ t: 'gui', id: id, ok: false, loi: 'anh' }); }
    setTimeout(buoc2, 600);
  };
})(); true;