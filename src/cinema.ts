// Chạy trước mọi mã của trang, ở cả khung con: iPhone tự bung video ra toàn màn hình nếu thẻ video
// thiếu playsinline hoặc trang gọi lệnh toàn màn hình. App có nút toàn màn hình riêng.
export const INLINE = `(function () {
  if (window.__xtIn) return;
  window.__xtIn = true;
  function mark(v) {
    if (!v.hasAttribute('playsinline')) v.setAttribute('playsinline', '');
    if (!v.hasAttribute('webkit-playsinline')) v.setAttribute('webkit-playsinline', '');
    v.playsInline = true;
  }
  var none = function () { return Promise.resolve(); };
  var V = HTMLVideoElement.prototype, M = HTMLMediaElement.prototype, play = M.play, make = Document.prototype.createElement;
  ['webkitEnterFullscreen', 'webkitEnterFullScreen'].forEach(function (k) { try { V[k] = function () {}; } catch (e) {} });
  ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen'].forEach(function (k) { try { if (k in Element.prototype) Element.prototype[k] = none; } catch (e) {} });
  M.play = function () { if (this.tagName === 'VIDEO') mark(this); return play.apply(this, arguments); };
  Document.prototype.createElement = function () { var e = make.apply(this, arguments); if (e.tagName === 'VIDEO') mark(e); return e; };
  function scan(n) { if (n.tagName === 'VIDEO') mark(n); else if (n.querySelectorAll) [].forEach.call(n.querySelectorAll('video'), mark); }
  new MutationObserver(function (l) { l.forEach(function (m) { [].forEach.call(m.addedNodes, scan); }); }).observe(document, { childList: true, subtree: true });
  scan(document);
})();
true;`;

// Chạy trong trang xem của đài: phóng khung phát của chính trang cho đầy khung hình của app,
// giống nút toàn màn hình của trang. Không xoá gì trong trang; quảng cáo trong khung phát vẫn chạy.
// Trang chưa có hình (hỏi độ tuổi, đăng nhập...) thì để nguyên cho người xem thao tác.
export const CINEMA = `(function () {
  if (window.__xt) return;
  if (window.top !== window) {
    // Khung quảng cáo của Google: chỉ bấm "Bỏ qua" khi chính quảng cáo đã cho hiện nút (hết giờ chờ bắt buộc).
    // Quảng cáo không cho bỏ qua thì chạy hết. Không bấm chỗ nào khác. Số giây chờ được báo về app để hiện chip.
    if (location.hostname !== 'imasdk.googleapis.com') return;
    window.__xt = true;
    var done = null;
    setInterval(function () {
      var b = document.querySelector('.videoAdUiSkipContainer .videoAdUiSkipButton') || [].filter.call(document.querySelectorAll('button,[role="button"]'), function (x) {
        return /^\\s*(skip( ads?)?|b\u1ecf qua( qu\u1ea3ng c\u00e1o)?)\\s*$/i.test(x.innerText || x.getAttribute('aria-label') || '');
      })[0];
      var c = b && getComputedStyle(b.closest('.videoAdUiSkipContainer') || b);
      var ready = !!b && !b.disabled && b.offsetWidth > 0 && c.visibility !== 'hidden' && +c.opacity > 0.5;
      var n = document.querySelector('.videoAdUiPreSkipText');
      var s = n && b ? parseInt((n.innerText.match(/\\d+/) || [])[0], 10) : NaN;
      if (ready) s = 0;
      // Chỉ báo khi khung quảng cáo đang thật sự chạy quảng cáo, để app biết video chính dừng là do quảng cáo.
      var playing = [].some.call(document.querySelectorAll('video'), function (v) { return !v.paused && !v.ended; });
      if (b || playing) window.top.postMessage({ xtSkip: isNaN(s) ? -1 : s }, '*');
      if (!ready) done = null;
      else if (done !== b && !window.__xtNoSkip) { done = b; b.click(); }
    }, 150);
    return;
  }
  var on = true, box = null, told = false, page = location.href, quiet = true, skip = -1, skipAt = 0, ad = false, lost = 0, moving = null, haltAt = 0, halted = false;
  window.addEventListener('message', function (e) {
    if (e.data && typeof e.data.xtSkip === 'number' && e.origin.indexOf('//imasdk.googleapis.com') > 0) { skip = e.data.xtSkip; skipAt = Date.now(); }
  });
  var css = document.createElement('style');
  css.textContent =
    'html.xt,html.xt body{overflow:hidden!important;background:#000!important}' +
    'html.xt [data-xt="up"]{transform:none!important;filter:none!important;perspective:none!important;contain:none!important;will-change:auto!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation:none!important;overflow:visible!important;clip-path:none!important;z-index:2147483646!important}' +
    'html.xt [data-xt="box"]{position:fixed!important;left:0!important;top:0!important;right:0!important;bottom:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-height:0!important;margin:0!important;padding:0!important;transform:none!important;border-radius:0!important;background:#000!important;z-index:2147483647!important}' +
    'html.xt [data-xt="in"]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important}' +
    'html.xt [data-xt-v]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important}' +
    // App có nút riêng nên ẩn thanh nút của trang cho khỏi chồng nhau; hình và quảng cáo giữ nguyên.
    'html.xt .vjs-control-bar,html.xt .ima-controls-div,html.xt .vjs-big-play-button,html.xt .vjs-loading-spinner,html.xt .vjs-poster{opacity:0!important;pointer-events:none!important}';
  function vids() {
    var out = [].slice.call(document.querySelectorAll('video'));
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { out = out.concat([].slice.call(f.contentDocument.querySelectorAll('video'))); } catch (e) {}
    });
    return out;
  }
  // Trang nạp ngầm thì im tiếng; app cho hiện hình mới bật tiếng.
  window.__xtSound = function (v) { quiet = !v; vids().forEach(function (x) { x.muted = quiet; }); };
  // Mở lại app: phát tiếp mọi video đang dừng của trang (iPhone dừng video trong trang khi app ra nền),
  // đứng quá lâu thì nhảy tới hình trực tiếp.
  window.__xtResume = function () {
    vids().forEach(function (v) {
      if (!v.paused || !(v.currentSrc || v.src) || v.ended) return;
      try { if (v.duration === Infinity && v.seekable.length) v.currentTime = Math.max(v.currentTime, v.seekable.end(v.seekable.length - 1) - 6); } catch (e) {}
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    });
  };
  // Cửa sổ nhỏ cho video trong trang (chế độ hiển thị của chính iPhone cho thẻ video).
  window.__xtPip = function (on) {
    var v = main();
    if (!v || !v.webkitSetPresentationMode) return;
    try {
      if (on && v.webkitSupportsPresentationMode && v.webkitSupportsPresentationMode('picture-in-picture') && !v.paused && v.webkitPresentationMode !== 'picture-in-picture') v.webkitSetPresentationMode('picture-in-picture');
      if (!on && v.webkitPresentationMode === 'picture-in-picture') v.webkitSetPresentationMode('inline');
    } catch (e) {}
  };
  // Nút cửa sổ nhỏ nằm ngay trong trang: iPhone chỉ cho video trong trang vào cửa sổ nhỏ khi chính người xem chạm
  // vào trang (lệnh gửi từ app không được tính). App chừa trống góc dưới bên trái để chạm rơi đúng vào nút này.
  var pipBtn = null;
  window.__xtUi = function (on, left, bottom) {
    if (!pipBtn) {
      pipBtn = document.createElement('div');
      pipBtn.id = 'xt-pip';
      pipBtn.setAttribute('role', 'button');
      pipBtn.setAttribute('aria-label', 'Cửa sổ nhỏ');
      pipBtn.style.cssText = 'position:fixed;z-index:2147483647;width:42px;height:42px;border-radius:13px;background:rgba(70,78,94,.85);display:none;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent';
      pipBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10V6a1 1 0 00-1-1H4a1 1 0 00-1 1v12a1 1 0 001 1h6M13 13.5h8V19h-8z"/></svg>';
      pipBtn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var v = main();
        if (!v) return say('pip:no:video');
        try {
          if (v.disablePictureInPicture) v.disablePictureInPicture = false;
          if (v.webkitSetPresentationMode && (!v.webkitSupportsPresentationMode || v.webkitSupportsPresentationMode('picture-in-picture'))) v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
          else if (v.requestPictureInPicture) v.requestPictureInPicture().catch(function (e) { say('pip:no:' + e.name); });
          else return say('pip:no:support');
        } catch (e) { return say('pip:no:' + e.name); }
        setTimeout(function () { say(v.webkitPresentationMode === 'picture-in-picture' || v.ownerDocument.pictureInPictureElement === v ? 'pip:ok' : 'pip:wait'); }, 900);
      }, true);
    }
    if (!pipBtn.isConnected) (document.body || document.documentElement).appendChild(pipBtn);
    pipBtn.style.left = (left || 10) + 'px';
    pipBtn.style.bottom = (bottom || 8) + 'px';
    pipBtn.style.display = on && !ad ? 'flex' : 'none';
  };
  // Video chính: video trong khung phát đã phóng to; không có thì video lớn nhất đang có hình.
  function main() {
    var inBox = null;
    try {
      if (box && box.tagName === 'IFRAME') inBox = box.contentDocument.querySelector('video');
      else if (box) inBox = box.tagName === 'VIDEO' ? box : box.querySelector('video');
    } catch (e) {}
    if (inBox && (inBox.currentSrc || inBox.src)) return inBox;
    var best = null, size = 0;
    vids().forEach(function (x) {
      var r = x.getBoundingClientRect(), s = r.width * r.height + (x.paused ? 0 : 1e7);
      if ((x.currentSrc || x.src) && s > size) { best = x; size = s; }
    });
    return best;
  }
  // Quảng cáo đang chạy: báo số giây còn lại, tổng số giây và số giây chờ nút Bỏ qua (-1 là không có nút).
  function advert() {
    var v = vids().filter(function (x) { return !x.paused && x.duration > 0 && x.duration < 300 && x.offsetWidth > 120 && !/vjs-tech/.test(x.className); })[0];
    if (v) say('ad:' + Math.max(0, v.duration - v.currentTime).toFixed(1) + ':' + v.duration.toFixed(1) + ':' + (Date.now() - skipAt < 1500 ? skip : -1));
    else if (ad) say('ad:off');
    ad = !!v;
  }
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
    if (box && box.tagName === 'IFRAME') {
      try {
        var d = box.contentDocument;
        if (!d.getElementById('xt-css')) {
          var s = d.createElement('style');
          s.id = 'xt-css';
          s.textContent = css.textContent;
          d.head.appendChild(s);
        }
        d.documentElement.classList.toggle('xt', on);
      } catch (e) {}
    }
    if (location.href !== page) { page = location.href; clear(); }
    if (box && !(box.isConnected && (box.tagName === 'IFRAME' || box.querySelector('video')))) clear();
    age();
    channel();
    start();
    if (on && !box) { var v = pick(); if (v) open(v); }
    vids().forEach(function (x) {
      if (quiet) x.muted = true;
      if (!x.hasAttribute('playsinline')) { x.setAttribute('playsinline', ''); x.setAttribute('webkit-playsinline', ''); x.playsInline = true; }
      // Chỉ thoát toàn màn hình; cửa sổ nhỏ (cũng tính là toàn màn hình trong WebKit) thì để yên.
      if (x.webkitDisplayingFullscreen && x.webkitExitFullscreen && x.webkitPresentationMode !== 'picture-in-picture') x.webkitExitFullscreen();
    });
    advert();
    // Chỉ báo đã lên hình khi hình trong khung đang chạy thật.
    var run = null;
    if (box) vids().forEach(function (x) { if (!x.paused && x.readyState >= 3 && x.currentTime > 0 && x.offsetWidth) run = x; });
    var live = !!run && moving && moving[0] === run && run.currentTime !== moving[1];
    moving = run ? [run, run.currentTime] : null;
    if (box) lost = 0; else lost++;
    if (!told && live) { told = true; say('cinema'); window.dispatchEvent(new Event('resize')); }
    if (told && (!on || lost > 10)) { told = false; say('page'); }
    // Hình đã lên rồi mà video của trang đứng yên (không phải đang quảng cáo) quá 1,5 giây: báo app hiện nút phát và tự phát lại.
    var halt = told && !!box && !run && !ad && Date.now() - skipAt > 1500;
    if (!halt) haltAt = 0; else if (!haltAt) haltAt = Date.now();
    var h = !!haltAt && Date.now() - haltAt > 1500;
    if (h !== halted) { halted = h; say(h ? 'run:0' : 'run:1'); }
  }
  window.__xt = function (v) { on = v; clear(); tick(); };
  setInterval(tick, 400);
  tick();
})();
true;`;
