// Chạy trước mọi mã của trang, ở cả khung con: iPhone tự bung video ra toàn màn hình nếu thẻ video
// thiếu playsinline hoặc trang gọi lệnh toàn màn hình. App có nút toàn màn hình riêng.
export const INLINE = `(function () {
  if (window.__xtIn) return;
  window.__xtIn = true;
  function mark(v) {
    if (!v.hasAttribute('playsinline')) v.setAttribute('playsinline', '');
    if (!v.hasAttribute('webkit-playsinline')) v.setAttribute('webkit-playsinline', '');
    v.playsInline = true;
    if (v.hasAttribute('disablepictureinpicture')) v.removeAttribute('disablepictureinpicture');
    if (!v.hasAttribute('autopictureinpicture')) v.setAttribute('autopictureinpicture', '');
  }
  var none = function () { return Promise.resolve(); };
  var V = HTMLVideoElement.prototype, M = HTMLMediaElement.prototype, play = M.play, make = Document.prototype.createElement;
  // Trang không tự bật toàn màn hình được; bản gốc giữ lại cho nút "Trình phát iPhone" người xem tự chạm.
  window.__xtEnter = V.webkitEnterFullscreen;
  // Trình phát của THVLi cấm cửa sổ nhỏ (disablePictureInPicture): cờ này luôn là "không cấm", để vuốt về
  // màn hình chính thì video của trang vẫn ra cửa sổ nhỏ như các kênh khác. Chỉ đổi cách hiển thị, không đụng luồng.
  try { Object.defineProperty(V, 'disablePictureInPicture', { configurable: true, get: function () { return false; }, set: function () {} }); } catch (e) {}
  var setAttr = Element.prototype.setAttribute;
  // THVLi trên iPhone: trình phát của iPhone tự chọn mức hình và hay dừng ở 720p. Trang đài cấp sẵn cho chính người xem
  // này 3 mức (1080p, 720p, 480p) cùng một chữ ký; app chọn mức 1080p trong đó như chọn ở menu chất lượng.
  // Không đổi chữ ký, không lấy khoá: chỉ đổi tên mức trong địa chỉ trang đưa cho video. Hình hay đứng thì trả lại tự động.
  var HI = /^(https:\\/\\/live\\.thvli\\.vn\\/(thvl\\d+))\\/playlist\\.m3u8(\\?.*)?$/;
  function hi(el, u) {
    var m = typeof u === 'string' && window.__xtHi !== false && HI.exec(u);
    if (!m) return u;
    var v = el.tagName === 'SOURCE' ? el.parentElement : el;
    if (v) v.__xtMaster = u;
    return m[1] + '/thvli-drm/' + m[2] + '-1080p/chunks.m3u8' + (m[3] || '');
  }
  (function () {
    [HTMLMediaElement.prototype, HTMLSourceElement.prototype].forEach(function (P) {
      var d = Object.getOwnPropertyDescriptor(P, 'src');
      if (d && d.set) Object.defineProperty(P, 'src', { configurable: true, enumerable: d.enumerable, get: d.get, set: function (u) { d.set.call(this, hi(this, u)); } });
    });
  })();
  Element.prototype.setAttribute = function (n, val) {
    var k = String(n).toLowerCase();
    if (this.tagName === 'VIDEO' && k === 'disablepictureinpicture') return;
    if (k === 'src' && (this.tagName === 'VIDEO' || this.tagName === 'SOURCE')) return setAttr.call(this, n, hi(this, val));
    return setAttr.apply(this, arguments);
  };
  // Mạng yếu, hình đứng 3 lần trong 30 giây: trả về địa chỉ gốc để iPhone tự hạ mức.
  var stalls = [];
  document.addEventListener('waiting', function (e) {
    var v = e.target;
    if (!v || !v.__xtMaster) return;
    var t = Date.now();
    stalls = stalls.filter(function (x) { return t - x < 30000; });
    stalls.push(t);
    if (stalls.length >= 3) {
      var u = v.__xtMaster;
      v.__xtMaster = null;
      window.__xtHi = false;
      stalls = [];
      [].forEach.call(v.querySelectorAll('source'), function (x) { x.remove(); });
      v.src = u;
      v.play().catch(function () {});
    }
  }, true);
  ['webkitEnterFullscreen', 'webkitEnterFullScreen'].forEach(function (k) { try { V[k] = function () {}; } catch (e) {} });
  // Khung trên cùng: video im cho tới khi app bật tiếng cho khung này (tránh tiếng lọt sang khung đang nghe lúc trang mới nạp).
  var top = window.top === window;
  function hush(v) { if (top && !window.__xtLoud && !v.muted) v.muted = true; }
  if (top) ['play', 'volumechange', 'loadeddata'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.target && e.target.tagName === 'VIDEO') hush(e.target); }, true); });
  ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen'].forEach(function (k) { try { if (k in Element.prototype) Element.prototype[k] = none; } catch (e) {} });
  M.play = function () { if (this.tagName === 'VIDEO') { mark(this); hush(this); } return play.apply(this, arguments); };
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
    // Khung lớn (2.4): trang đài chọn mức hình theo cỡ khung phát. Dựng khung 1920x1080 rồi thu nhỏ cho vừa màn hình,
    // để trang chọn 1080p như khi xem toàn màn hình. Chỉ đổi cỡ hiển thị, không đụng vào luồng.
    'html.xt.xtbig [data-xt="box"]{right:auto!important;bottom:auto!important;width:var(--xtw)!important;height:var(--xth)!important;transform-origin:0 0!important;transform:scale(var(--xts))!important}' +
    'html.xt [data-xt="in"]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important}' +
    'html.xt [data-xt-v]{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important}' +
    // Phóng êm 0,3 giây bằng phóng to (scale), không nạp lại video.
    'html.xt [data-xt-v],html.xt video[data-xt="box"]{transition:transform .3s ease-out}' +
    'html.xt.xtzoom [data-xt-v],html.xt.xtzoom video[data-xt="box"]{transform:scale(var(--xtk,1))!important}' +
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
  window.__xtSound = function (v) { quiet = !v; window.__xtLoud = !!v; vids().forEach(function (x) { x.muted = quiet; }); };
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
  // Trang THVLi đặt cờ cấm cửa sổ nhỏ (disablePictureInPicture) lên thẻ video của trình phát, nên lúc rời app
  // lệnh mở cửa sổ nhỏ bị bỏ qua, chỉ còn tiếng (2.2). Nút trong trang thì gỡ cờ trước nên vẫn mở được.
  // Từ 2.3: luôn gỡ cờ này trên mọi video của trang và bật autopictureinpicture, lệnh lúc rời app cũng gỡ cờ trước.
  function allowPip(x) {
    try {
      if (x.disablePictureInPicture) x.disablePictureInPicture = false;
      if (x.hasAttribute('disablepictureinpicture')) x.removeAttribute('disablepictureinpicture');
      if (!x.hasAttribute('autopictureinpicture')) { x.setAttribute('autopictureinpicture', ''); try { x.autoPictureInPicture = true; } catch (e) {} }
    } catch (e) {}
  }
  // Lúc rời app: chọn đúng video đang chạy (trang THVLi còn thẻ video của quảng cáo IMA nằm trong khung, đã dừng),
  // gỡ cờ cấm rồi mở cửa sổ nhỏ. Sau 1,2 giây báo lại cho app kết quả để lần sau nhắc người xem nếu iPhone không cho.
  function playing() {
    var v = main();
    if (v && !v.paused) return v;
    var best = null, size = 0;
    vids().forEach(function (x) {
      var r = x.getBoundingClientRect(), s = r.width * r.height;
      if (!x.paused && (x.currentSrc || x.src) && s > size) { best = x; size = s; }
    });
    return best || v;
  }
  // Rời app (người xem nhờ, 2.4): thử tự mở trình phát iPhone (toàn màn hình) cho video đang phát, vì từ toàn màn hình
  // về nền thì iPhone tự ra cửa sổ nhỏ. iPhone thường đòi cú chạm thật cho việc này; không được thì thử cửa sổ nhỏ.
  // Kết quả báo về app (pipauto:...) để lúc quay lại nhắc kèm lý do. Quay lại app thì trả video về khung như cũ.
  var autoFull = null;
  window.__xtPip = function (on) {
    var v = playing();
    if (!on) {
      if (autoFull) {
        var f = autoFull; autoFull = null;
        try { if (f.webkitDisplayingFullscreen) f.webkitExitFullscreen(); } catch (e) {}
        setTimeout(function () { if (f.paused) f.play().catch(function () {}); }, 300);
      }
      try { if (v && v.webkitPresentationMode === 'picture-in-picture') v.webkitSetPresentationMode('inline'); } catch (e) {}
      return;
    }
    if (!v) return say('pipauto:no-video');
    allowPip(v);
    var why = '';
    // Đang ở trình phát iPhone rồi: để iPhone tự đưa ra cửa sổ nhỏ, không chen lệnh.
    if (v.webkitPresentationMode !== 'fullscreen' && !v.paused) {
      try {
        (window.__xtEnter || v.webkitEnterFullscreen).call(v);
        autoFull = v;
      } catch (e) { why = 'full-' + e.name; }
      setTimeout(function () {
        if (v.webkitPresentationMode === 'fullscreen' || v.webkitDisplayingFullscreen) return;
        autoFull = null;
        if (!why) why = 'full-' + (v.webkitPresentationMode || 'no');
        try {
          if (v.webkitSetPresentationMode) v.webkitSetPresentationMode('picture-in-picture');
          else if (v.requestPictureInPicture) v.requestPictureInPicture().catch(function () {});
        } catch (e) { why += '/pip-' + e.name; }
      }, 250);
    }
    setTimeout(function () {
      var m = v.webkitPresentationMode;
      say(m === 'picture-in-picture' ? 'pipauto:ok' : 'pipauto:' + (why || 'no') + '-' + m + (v.paused ? '-paused' : ''));
    }, 1500);
  };
  // Bật/tắt khung lớn; tính lại tỉ lệ khi xoay máy.
  var big = false;
  // Khung lớn phủ kín màn hình (cùng tỉ lệ với khung app), cạnh ngắn hơn ít nhất 1080: không lộ phần trang phía sau.
  function fit() {
    var W = window.innerWidth || 1, H = window.innerHeight || 1, k = Math.min(W / 1920, H / 1080), st = document.documentElement.style;
    st.setProperty('--xts', String(k));
    st.setProperty('--xtw', W / k + 'px');
    st.setProperty('--xth', H / k + 'px');
    document.documentElement.classList.toggle('xtbig', big);
  }
  window.__xtBig = function (on) { big = !!on; fit(); };
  // 3.0: xem ngang mà phim có dải đen trên/dưới thì app tự cho video phủ kín khung; 1 là hình gốc.
  window.__xtZoom = function (k) { var r = document.documentElement; r.style.setProperty('--xtk', String(k)); r.classList.toggle('xtzoom', k > 1.01); };
  // Đo dải đen trên/dưới của video đang phát (chỉ khi app xin, lúc xem ngang). Trang không cho đọc hình
  // (video từ máy chủ khác) thì báo -1 và app để nguyên.
  var scanT = 0, cv = null;
  window.__xtScan = function (on) {
    clearInterval(scanT);
    if (!on) return;
    scanT = setInterval(function () {
      var v = playing();
      if (!v || v.paused || !v.videoWidth) return;
      try {
        var W = 96, H = 108;
        cv = cv || document.createElement('canvas');
        cv.width = W; cv.height = H;
        var c = cv.getContext('2d');
        c.drawImage(v, 0, 0, W, H);
        var d = c.getImageData(0, 0, W, H).data;
        var dark = function (y) {
          var n = 0, all = 0;
          for (var x = W / 4; x < (W * 3) / 4; x++) { var o = (y * W + x) * 4; if (d[o] + 2 * d[o + 1] + d[o + 2] < 104) n++; all++; }
          return n * 100 >= all * 96;
        };
        var luma = function (y) {
          var s = 0, all = 0;
          for (var x = W / 4; x < (W * 3) / 4; x++) { var o = (y * W + x) * 4; s += (d[o] + 2 * d[o + 1] + d[o + 2]) / 4; all++; }
          return s / all;
        };
        var top = 0, bot = 0, lim = H / 3;
        while (top < lim && dark(top)) top++;
        while (bot < lim && dark(H - 1 - bot)) bot++;
        if (top >= lim || bot >= lim) return say('bars:-2');
        if (top * 100 < H * 3) return say('bars:0');
        // Cùng cách đo với phần iPhone: cần mép sáng ngay dưới dải đen, dải dưới chỉ cần có.
        var edge = Math.max(luma(Math.min(H - 1, top)), luma(Math.min(H - 1, top + 1)));
        if (edge < 34 || edge < luma(Math.floor(top / 2)) * 3 + 12 || bot * 3 < top) return say('bars:' + (-3 - top / H));
        say('bars:' + top / H);
      } catch (e) { say('bars:-1'); }
    }, 1500);
  };
  window.addEventListener('resize', function () { if (big) fit(); });
  // Độ phân giải đang phát của video trang, báo về app để hiện trên nút Nguồn.
  var resH = 0;
  setInterval(function () {
    var v = playing(), h = v && !v.paused ? v.videoHeight : 0;
    if (h && h !== resH) { resH = h; say('res:' + h); }
  }, 3000);
  // Hai nút nằm ngay trong trang để người xem tự chạm (iPhone chỉ cho video trong trang ra cửa sổ nhỏ
  // hay vào trình phát gốc khi chính người xem chạm vào trang; lệnh từ app gửi vào không tính).
  //  - Cửa sổ nhỏ: đưa video ra cửa sổ nhỏ ngay.
  //  - Trình phát iPhone: mở video bằng trình phát gốc của iPhone, có sẵn nút cửa sổ nhỏ của iPhone,
  //    và vuốt về màn hình chính thì iPhone tự đưa video ra cửa sổ nhỏ.
  var fullOn = false, btns = [];
  function mkBtn(id, label, svg, act) {
    var b = document.createElement('div');
    b.id = id;
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', label);
    b.style.cssText = 'position:fixed;z-index:2147483647;width:42px;height:42px;border-radius:13px;background:rgba(40,42,46,.85);display:none;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent';
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + svg + '</svg>';
    b.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var v = main();
      if (!v) return say('pip:no:video');
      try { act(v); } catch (e) { say('pip:no:' + e.name); }
    }, true);
    return b;
  }
  function pipNow(v) {
    allowPip(v);
    if (v.webkitSetPresentationMode && (!v.webkitSupportsPresentationMode || v.webkitSupportsPresentationMode('picture-in-picture'))) v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
    else if (v.requestPictureInPicture) v.requestPictureInPicture().catch(function (e) { say('pip:no:' + e.name); });
    else return say('pip:no:support');
    setTimeout(function () { say(v.webkitPresentationMode === 'picture-in-picture' || v.ownerDocument.pictureInPictureElement === v ? 'pip:ok' : 'pip:wait'); }, 900);
  }
  function fullNow(v) {
    if (!(window.__xtEnter || v.webkitEnterFullscreen)) return pipNow(v);
    fullOn = true;
    v.addEventListener('webkitendfullscreen', function end() { v.removeEventListener('webkitendfullscreen', end); fullOn = false; setTimeout(function () { if (v.paused) v.play().catch(function () {}); }, 300); });
    (window.__xtEnter || v.webkitEnterFullscreen).call(v);
    say('pip:full');
  }
  // Từ 2.0 nút Cửa sổ nhỏ trong suốt, nằm đúng ô Cửa sổ nhỏ của app (app vẽ hình nút ở trên, chạm xuyên xuống đây).
  // right, bottom: khoảng cách tới mép phải, mép dưới, tính bằng điểm như trong app.
  // fr: chỗ nút Toàn màn hình của app (cách mép phải); >= 0 thì đặt thêm nút trong suốt mở trình phát iPhone ở đó.
  // Trình phát iPhone là cách duy nhất để video trong trang TỰ ra cửa sổ nhỏ khi vuốt về màn hình chính:
  // video nằm trong trang (playsinline) thì iPhone chỉ ra cửa sổ nhỏ khi người xem chạm (Apple DTS, diễn đàn 819235).
  window.__xtUi = function (on, right, bottom, fr) {
    if (!btns.length) {
      btns = [mkBtn('xt-pip', 'Cửa sổ nhỏ', '', pipNow), mkBtn('xt-full', 'Trình phát iPhone', '', fullNow)];
      btns.forEach(function (b) { b.style.background = 'transparent'; });
    }
    var full = typeof fr === 'number' && fr >= 0;
    btns.forEach(function (b, i) {
      if (!b.isConnected) (document.body || document.documentElement).appendChild(b);
      b.style.left = 'auto';
      b.style.right = (i ? fr : right || 114) + 'px';
      b.style.bottom = (bottom || 8) + 'px';
      b.style.display = on && !ad && (!i || full) ? 'flex' : 'none';
    });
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
  // Nút "Skip Ad" của quảng cáo trên THVLi nằm ngay trong trang (đo 15/12/2026: thẻ button chữ "Skip Ad",
  // hiện sau khoảng 5 giây). Chỉ tính nút đang hiện và bấm được; nút tua "Skip Backward/Forward" của trình phát không tính.
  var SKIP = /^\\s*(skip( ads?)?|b\u1ecf qua( qu\u1ea3ng c\u00e1o)?)\\s*$/i, skipDone = null;
  function skipBtn() {
    var out = null;
    [document].concat(vids().map(function (x) { return x.ownerDocument; })).forEach(function (d) {
      if (out) return;
      [].forEach.call(d.querySelectorAll('button,[role="button"],.videoAdUiSkipButton'), function (b) {
        if (out || !SKIP.test(b.innerText || b.getAttribute('aria-label') || '') || b.disabled || !b.offsetWidth) return;
        var c = getComputedStyle(b);
        if (c.visibility !== 'hidden' && +c.opacity > 0.5 && c.pointerEvents !== 'none') out = b;
      });
    });
    return out;
  }
  function press(b) {
    var r = b.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: 'touch', isPrimary: true };
    try { b.dispatchEvent(new PointerEvent('pointerdown', o)); } catch (e) {}
    b.dispatchEvent(new MouseEvent('mousedown', o));
    try { b.dispatchEvent(new PointerEvent('pointerup', o)); } catch (e) {}
    b.dispatchEvent(new MouseEvent('mouseup', o));
    b.click();
  }
  var gate = 0; // TV360 đòi đăng nhập: báo app ngay (4.12.14: app về nguồn khác nếu có, không thì báo cần đăng nhập)
  function advert() {
    var v = vids().filter(function (x) { return !x.paused && x.duration > 0 && x.duration < 300 && x.offsetWidth > 120 && !/vjs-tech/.test(x.className) && !(/(^|\\.)tv360\\.vn$/.test(location.hostname) && /^blob:/.test(x.currentSrc)); })[0]; // TV360: luồng trực tiếp chỉ dài 30 giây, không phải quảng cáo
    var b = (v || ad) && skipBtn();
    if (b) { skip = 0; skipAt = Date.now(); }
    if (v) say('ad:' + Math.max(0, v.duration - v.currentTime).toFixed(1) + ':' + v.duration.toFixed(1) + ':' + (Date.now() - skipAt < 1500 ? skip : -1));
    else if (ad) say('ad:off');
    ad = !!v;
    // Quảng cáo đã cho bỏ qua thì bấm ngay; quảng cáo không có nút thì để chạy hết.
    if (b && b !== skipDone && !window.__xtNoSkip) { skipDone = b; press(b); }
    if (!b) skipDone = null;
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
      allowPip(x);
      // Chỉ thoát toàn màn hình; cửa sổ nhỏ (cũng tính là toàn màn hình trong WebKit) thì để yên.
      if (!fullOn && x.webkitDisplayingFullscreen && x.webkitExitFullscreen && x.webkitPresentationMode !== 'picture-in-picture') x.webkitExitFullscreen();
    });
    if (!gate && !vids().some(function (x) { return !x.paused && x.readyState >= 3; }) && /(^|\\.)tv360\\.vn$/.test(location.hostname) && /Vui lòng đăng nhập/.test((document.body || {}).innerText || '')) { gate = 1; say('khong'); }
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
  // Nhịp canh trang: 0,4 giây lúc mới mở hoặc có quảng cáo, ổn định rồi thì 1 giây cho máy nhẹ.
  var born = Date.now();
  (function loop() { tick(); setTimeout(loop, !told && Date.now() - born < 15000 ? 150 : ad || halted || Date.now() - born < 15000 || !box ? 400 : 1000); })();
  // Nút Bỏ qua: theo dõi thay đổi trong trang lúc có quảng cáo, nút vừa hiện là bấm (gộp mỗi khung hình một lần).
  var queued = false;
  function look() {
    queued = false;
    if (!ad || window.__xtNoSkip) return;
    var b = skipBtn();
    if (b && b !== skipDone) { skipDone = b; skip = 0; skipAt = Date.now(); press(b); }
  }
  try {
    new MutationObserver(function () { if (ad && !queued) { queued = true; requestAnimationFrame(look); } })
      .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'disabled', 'hidden'] });
  } catch (e) {}
  setInterval(function () { if (ad) look(); }, 250);
})();
true;`;
