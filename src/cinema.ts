// Chạy trong trang xem của đài: phóng khung phát của chính trang cho đầy khung hình của app,
// giống nút toàn màn hình của trang. Không xoá gì trong trang; quảng cáo trong khung phát vẫn chạy.
// Trang chưa có hình (hỏi độ tuổi, đăng nhập...) thì để nguyên cho người xem thao tác.
export const CINEMA = `(function () {
  if (window.__xt) return;
  if (window.top !== window) {
    // Khung quảng cáo của Google: chỉ bấm "Bỏ qua" khi chính quảng cáo đã cho hiện nút (hết giờ chờ bắt buộc).
    // Quảng cáo không cho bỏ qua thì chạy hết. Không bấm chỗ nào khác.
    if (location.hostname !== 'imasdk.googleapis.com') return;
    window.__xt = true;
    var done = null;
    setInterval(function () {
      var b = document.querySelector('.videoAdUiSkipContainer .videoAdUiSkipButton');
      var c = b && getComputedStyle(b.closest('.videoAdUiSkipContainer'));
      var ready = !!b && !b.disabled && b.offsetWidth > 0 && c.visibility !== 'hidden' && +c.opacity > 0.5;
      if (!ready) done = null;
      else if (done !== b) { done = b; b.click(); }
    }, 300);
    return;
  }
  var on = true, box = null, told = false, page = location.href;
  var css = document.createElement('style');
  css.textContent =
    'html.xt,html.xt body{overflow:hidden!important;background:#000!important}' +
    'html.xt [data-xt="up"]{transform:none!important;filter:none!important;perspective:none!important;contain:none!important;will-change:auto!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation:none!important;overflow:visible!important;clip-path:none!important;z-index:2147483646!important}' +
    'html.xt [data-xt="box"]{position:fixed!important;left:0!important;top:0!important;right:0!important;bottom:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-height:0!important;margin:0!important;padding:0!important;transform:none!important;border-radius:0!important;background:#000!important;z-index:2147483647!important}' +
    'html.xt [data-xt="in"]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important}' +
    'html.xt [data-xt-v]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important}';
  function say(t) { try { window.ReactNativeWebView.postMessage(t); } catch (e) {} }
  // Chủ máy đã tự xác nhận đủ 18 tuổi và nhờ app chọn sẵn câu trả lời này trên THVLi.
  function age() {
    var r = /(^|\\.)thvli\\.vn$/.test(location.hostname) && document.getElementById('age-18-plus');
    if (!r) return;
    if (!r.checked) return r.click();
    var b = r.closest('form').querySelector('button.btn-primary');
    if (b && !b.disabled) b.click();
  }
  // angiangtv.vn phát 3 kênh trên cùng một trang: bấm ô chọn kênh của trang.
  var want = (location.hash.match(/xt=(\\w+)/) || [])[1];
  function channel() {
    var f = want && document.getElementById('tv-player');
    if (!f || !f.getAttribute('src')) return;
    var a = document.querySelector('.channel-chooser a[kenh="' + want + '"]');
    want = '';
    if (a) a.click();
    at = Date.now();
  }
  // Trang này đôi khi gọi phát quá sớm rồi đứng chờ: bấm giúp nút phát của trang cho tới khi hình chạy lần đầu.
  var tries = 0, at = Date.now();
  function start() {
    if (!/(^|\\.)angiangtv\\.vn$/.test(location.hostname) || want || tries > 5 || Date.now() - at < 1800) return;
    at = Date.now();
    try {
      var d = document.getElementById('tv-player').contentDocument, v = d.querySelector('video');
      if (v && !v.paused) return void (tries = 9);
      var b = d.querySelector('.vjs-big-play-button');
      if (v && b) { tries++; b.click(); }
    } catch (e) {}
  }
  // Trình phát nằm trong khung con cùng trang thì phóng cả khung con.
  function inner() {
    var out = null;
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      var v = null;
      try { v = f.contentDocument && f.contentDocument.querySelector('video'); } catch (e) {}
      if (v && v.readyState >= 2 && f.getBoundingClientRect().width > 120) out = f;
    });
    return out;
  }
  function pick() {
    var best = null, size = 0;
    [].forEach.call(document.querySelectorAll('video'), function (v) {
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      var r = v.getBoundingClientRect(), s = r.width * r.height;
      if (s > size && r.width > 120 && v.readyState >= 2) { best = v; size = s; }
    });
    return best || (want ? null : inner());
  }
  function clear() {
    [].forEach.call(document.querySelectorAll('[data-xt]'), function (e) { e.removeAttribute('data-xt'); });
    [].forEach.call(document.querySelectorAll('[data-xt-v]'), function (e) { e.removeAttribute('data-xt-v'); });
    document.documentElement.classList.remove('xt');
    box = null;
  }
  function open(v) {
    var r = v.getBoundingClientRect(), top = v.tagName === 'IFRAME' ? v : v.parentElement || v, mid = [], e;
    // Lấy trọn khung phát: các lớp bọc cùng cỡ với hình, gồm nút điều khiển và quảng cáo của đài.
    for (e = top.parentElement; e && e !== document.body; e = e.parentElement) {
      var q = e.getBoundingClientRect();
      if (q.width > r.width * 1.1 || q.height > r.height * 1.25) break;
      mid.push(top);
      top = e;
    }
    mid.forEach(function (x) { x.setAttribute('data-xt', 'in'); });
    if (v !== top) v.setAttribute('data-xt-v', '');
    top.setAttribute('data-xt', 'box');
    for (e = top.parentElement; e && e !== document.documentElement; e = e.parentElement) e.setAttribute('data-xt', 'up');
    document.documentElement.classList.add('xt');
    box = top;
  }
  function tick() {
    if (!css.isConnected) (document.head || document.documentElement).appendChild(css);
    if (location.href !== page) { page = location.href; clear(); }
    if (box && !(box.isConnected && (box.tagName === 'IFRAME' || box.querySelector('video')))) clear();
    age();
    channel();
    start();
    if (on && !box) { var v = pick(); if (v) open(v); }
    var now = !!box;
    if (now !== told) { told = now; say(now ? 'cinema' : 'page'); window.dispatchEvent(new Event('resize')); }
  }
  window.__xt = function (v) { on = v; clear(); tick(); };
  setInterval(tick, 400);
  tick();
})();
true;`;
