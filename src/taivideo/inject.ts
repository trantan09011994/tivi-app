import type { Source } from './platforms';

export type Option = { label: string; size?: string };
/** loader.to: nút nào đang hiện và trang chuẩn bị được bao nhiêu phần trăm. */
export type Gate = { t: 'gate'; state: 'tap' | 'busy' | 'ready' | 'fail'; p: number; title?: string; text?: string };
export type PageMessage =
  | { t: 'step'; p: number; text: string }
  | { t: 'meta'; title?: string; thumb?: string }
  | { t: 'choose'; options: Option[] }
  | { t: 'url'; url: string; ua: string; quality?: string; silent?: boolean; more?: boolean; fallbacks?: string[] }
  | { t: 'human'; ua: string }
  | Gate
  | { t: 'error'; text: string };

/**
 * Đoạn mã chạy trong trang tải video: tự dán link, tự bấm nút, ưu tiên đúng bản 1080p, không có mới lấy 2K rồi 4K.
 * Nếu chỉ có bản thấp hơn thì gửi danh sách về để người dùng chọn (window.__pick).
 */
export function pageScript(source: Source, link: string): string {
  return `(${RUN})(${JSON.stringify(source.kind)}, ${JSON.stringify(source.prefix ?? '')}, ${JSON.stringify(link)}); true;`;
}

/** App ở nền: gọi đều để iOS không cho trang ngủ, và để trang báo tiến độ ngay. */
export const TICK = 'window.__tick && window.__tick(); true;';

export const pickScript = (index: number) => `window.__pick && window.__pick(${index}); true;`;

// Để dạng chuỗi vì Hermes không giữ mã nguồn của hàm.
const RUN = String.raw`function (kind, prefix, link) {
  var w = window;
  if (w.top !== w || w.__taiVideo) return;
  w.__taiVideo = true;
  var manual = kind === 'manual';
  var fb = prefix === 'fb';
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var textOf = function (el) { return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; };
  var done = false;
  var chosen = null;
  var post = function (m) { w.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  var finish = function (m) { if (!done) { done = true; post(m); } };
  var found = function (url, extra) {
    var m = { t: 'url', url: url, ua: navigator.userAgent, quality: chosen ? chosen.label : undefined };
    for (var k in extra || {}) m[k] = extra[k];
    // Trên trang tự bấm, người dùng có thể tải thêm file tiếng sau file hình.
    if (manual) post(m); else finish(m);
  };
  var loader = prefix === 'loader';
  var isFile = function (a) {
    return /^https:/.test(a.href) && (loader ? /_downloadLink$/.test(a.id) && /\/download\//.test(a.href) : a.hasAttribute('download'));
  };
  var SILENT = /video only|no audio|no sound|muted?\b|không (có )?(tiếng|âm thanh)|chỉ (có )?(hình|video)/i;

  function hookDownloads() {
    var click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (isFile(this)) found(this.href); else click.call(this);
    };
    if (!manual) { w.open = function () { return null; }; return; }
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || !isFile(a)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      var row = a.closest('li, tr, .download-row') || a;
      if (loader) post({ t: 'meta', title: title });
      found(a.href, { silent: !loader && SILENT.test(textOf(row)) });
    }, true);
  }
  // Trang tự bấm có thể đang ở bước xác minh: chỉ gắn sau khi trang thật đã mở.
  if (!manual) hookDownloads();
  // loader.to mở thẻ mới khi bấm; trong app thẻ mới sẽ đè mất trang đang chuẩn bị video.
  if (loader) w.open = function () { return null; };
  // Máy chủ lỗi thì trang bật hộp thoại tiếng Anh: giữ lại để báo bằng tiếng Việt ngay trên nút.
  var alerted = false;
  if (loader) w.alert = function () { alerted = true; };

  // snaptikk và snaptik hỏi dữ liệu từ tikwm: đọc câu trả lời để lấy bản HD gốc (hdplay),
  // vì nút "HD" trên trang snaptikk lại trả về bản có logo.
  if (kind === 'tikwm') {
    var fetch0 = w.fetch;
    w.fetch = function (input) {
      var call = fetch0.apply(w, arguments);
      if (/tikwm\.com\/api/.test(String((input && input.url) || input))) {
        call.then(function (r) { return r.clone().json(); }).then(function (d) {
          if (d.data && d.data.images && d.data.images.length) {
            finish({ t: 'error', text: 'Link này là bộ ảnh, không có video.' });
          } else if (d.data && (d.data.hdplay || d.data.play)) {
            post({ t: 'meta', title: d.data.title, thumb: d.data.cover });
            found(new URL(d.data.hdplay || d.data.play, 'https://tikwm.com').href);
          } else if (prefix === 'snaptikk') {
            finish({ t: 'error', text: 'Trang không lấy được video này.' });
          }
        }).catch(function () {
          if (prefix === 'snaptikk') finish({ t: 'error', text: 'Trang không phản hồi.' });
        });
      }
      return call;
    };
  }

  // Cạnh ngắn của video, quy về khung 16:9. Trả 0 khi trang không ghi độ phân giải.
  function sideOf(text) {
    var m = text.match(/(\d{3,4})\s*x\s*(\d{3,4})/);
    if (m) return Math.max(Math.min(m[1], m[2]), Math.round(Math.max(m[1], m[2]) * 9 / 16));
    if ((m = text.match(/\b(\d{3,4})p\b/i))) return +m[1];
    if (/\b4K\b/i.test(text)) return 2160;
    if (/\b2K\b/i.test(text)) return 1440;
    if (/\bFHD\b/i.test(text)) return 1080;
    return 0;
  }
  function option(text, act, extra) {
    var side = sideOf(text);
    var size = text.match(/([\d.]+)\s*[MG]B/i);
    var o = { side: side, act: act, size: size ? size[0] : undefined,
      label: side >= 2100 ? '4K' : side >= 1400 ? '2K' : side ? side + 'p' : undefined };
    for (var k in extra || {}) o[k] = extra[k];
    return o;
  }

  var working = null; // hàm kiểm tra tiến độ của lựa chọn đã bấm
  function pick(o) {
    chosen = o;
    post({ t: 'step', p: 0.4, text: 'Đang chuẩn bị video' });
    working = o.watch;
    o.act();
  }
  function decide(options) {
    var rank = function (s) { return s >= 1000 && s < 1400 ? 1e4 : s > 2000 ? 8000 : s >= 1400 ? 9000 : s; };
    options.sort(function (a, b) { return rank(b.side) - rank(a.side); });
    var best = options[0];
    if (!best.side || best.side >= 1000 || options.length === 1) return pick(best);
    w.__pick = function (i) { w.__pick = null; pick(options[i]); };
    post({ t: 'choose', options: options.map(function (o) { return { label: o.label || 'Video', size: o.size }; }) });
  }

  // Mỗi hàm trả về: null khi chưa có kết quả, mảng rỗng khi không có video.
  function readTikdown() {
    var wrap = $('#resultWrap');
    if (!wrap || wrap.hidden) return null;
    var video = $('[data-result-media="video"] video');
    post({ t: 'meta', title: textOf($('[data-field="description"]')) || textOf($('[data-field="name"]')),
      thumb: video ? video.poster : undefined });
    return all('[data-result-list="video"] .download-row').map(function (row) {
      return option(textOf(row), function () { $('[data-action="download"]', row).click(); }, {
        watch: function () {
          if (row.dataset.state === 'error') return { error: textOf($('.download-row-label', row)) };
          return { p: parseInt(row.style.getPropertyValue('--progress'), 10) || 0 };
        },
      });
    });
  }
  function readFdown() {
    var root = fb ? '#media-result' : '#' + prefix + '-result';
    if (!$(root + ' .tk-result__header, ' + root + ' .media-result__header, ' + root + ' .ig-result__header')) return null;
    var thumb = $(root + ' .tk-result__thumb, ' + root + ' .media-result__thumb, ' + root + ' .ig-result__thumb');
    post({ t: 'meta', thumb: thumb ? thumb.src : undefined,
      title: textOf($(root + ' .ig-result__caption, ' + root + ' .tk-result__title')) });

    if (fb) {
      var lower = [];
      return all(root + ' .media-item:not(.media-item--audio)').filter(function (item) {
        return /mp4/i.test(textOf($('.media-item__ext', item)));
      }).map(function (item) {
        var file = function () { return $('a.btn-download', item); };
        // iPhone có thể từ chối bản VP9: gửi kèm các bản thấp hơn để app tự đổi.
        var send = function () {
          found(file().href, { fallbacks: lower.filter(function (o) { return o !== chosen && o.side <= chosen.side && o.file(); })
            .map(function (o) { return o.file().href; }) });
        };
        var o = option(textOf($('.media-item__info', item)), function () {
          if (file()) send(); else $('.btn-render', item).click();
        }, {
          file: file,
          watch: function () {
            if (file()) { send(); return {}; }
            var error = $('.media-item__error', item);
            if (error && error.getClientRects().length && textOf(error)) return { error: textOf(error) };
            return { p: parseInt(textOf($('.progress-text', item)), 10) || 0 };
          },
        });
        lower.push(o);
        return o;
      });
    }

    var cards = all(root + ' .ig-media-card[data-media-type="video"]');
    if (cards.length) {
      var href = function (card) { return $('a[download]:not(.ig-media-card__btn--mp3)', card).href; };
      // data-bulk-skip đánh dấu bản chất lượng khác của cùng một video.
      var videos = cards.filter(function (c) { return !c.hasAttribute('data-bulk-skip'); });
      if (videos.length > 1) {
        videos.forEach(function (card, i) {
          if (i < videos.length - 1) post({ t: 'url', url: href(card), ua: navigator.userAgent, more: true });
          else found(href(card));
        });
        return null;
      }
      return cards.map(function (card) {
        return option(textOf(card), function () { found(href(card)); });
      });
    }

    var rows = all(root + ' .tk-format-row').filter(function (a) { return /mp4/i.test(a.innerText); });
    var hd = rows.filter(function (a) { return /hd/i.test(a.innerText); })[0] || rows[0];
    return hd ? [option('', function () { found(hd.href); })] : [];
  }

  // loader.to: chỉ còn hai nút thật của trang cho người dùng tự bấm, nằm đúng chỗ nút của app.
  // Ảnh, tên và tiến độ do app vẽ (src/Stage.tsx) theo tin 'gate'.
  var title = '';
  function dress() {
    var load = $('#load');
    if (!load || $('#tv')) return;
    var css = document.createElement('style');
    css.textContent = 'html,body{background:transparent!important;margin:0!important;padding:0!important;height:100%;overflow:hidden!important}body>*:not(#tv){display:none!important}#tv,#tv *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;font-family:-apple-system,system-ui,sans-serif}#tv{position:fixed;inset:0}#tv a{display:none;height:100%;text-decoration:none}#tv.ready a{display:block}#tv.ready #load{display:none}#tv button{position:relative;display:block;width:100%;height:100%;margin:0;padding:0 16px;overflow:hidden;border:1px solid #fff;border-radius:999px;background:#fff;color:#14171c;font-size:0;box-shadow:none;opacity:1;transition:transform .16s ease-out,background .3s,color .3s,border-color .3s}#tv button *{display:none!important}#tv button:after{font-size:18px;font-weight:700}#tv button:active{transform:scale(.97)}#tv #load:after{content:"Tải video"}#tv.busy #load{background:#ffffff2b;border-color:#ffffff55;color:#fff;pointer-events:none}#tv.busy #load:after{content:"Đang chuẩn bị…"}#tv.fail #load:after{content:"Thử lại"}#tv.ready a button:after{content:"Lưu vào iPhone"}#tv.ready a button:before{content:"";position:absolute;inset:0;background:linear-gradient(100deg,#fff0 30%,#ff3b4e40 50%,#fff0 70%);animation:tvshine 1.8s linear infinite}@keyframes tvshine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}@media(prefers-reduced-motion:reduce){#tv *,#tv *:before{animation:none!important;transition:none!important}}';
    document.head.appendChild(css);
    var view = $('meta[name="viewport"]') || document.head.appendChild(document.createElement('meta'));
    view.name = 'viewport';
    view.content = 'width=device-width, initial-scale=1, maximum-scale=1';
    var tv = document.createElement('div');
    tv.id = 'tv';
    document.body.appendChild(tv);
    tv.appendChild(load);
    load.addEventListener('click', function () { alerted = false; }, true);
    var last = '';
    var look = function () {
      var fresh = $('#ds a[id$="_downloadLink"]');
      if (fresh) {
        var old = $('a', tv);
        if (old) old.remove();
        tv.appendChild(fresh);
      }
      var a = $('a', tv);
      var key = a && a.id.replace(/_downloadLink$/, '');
      var el = function (name) { return key && document.getElementById(key + name); };
      // #card-11111 là thẻ mờ trang đặt tạm trong lúc chờ máy chủ trả lời.
      var waiting = load.disabled || !!$('#card-11111');
      var ready = !waiting && a && isFile(a);
      // Trang thay nội dung nút bằng câu báo lỗi, lúc đó biểu tượng bên trong biến mất.
      var failed = !waiting && a && !ready && !el('_downloadIcon');
      var broke = alerted && !waiting && !a;
      var state = ready ? 'ready' : failed || broke ? 'fail' : waiting || a ? 'busy' : 'tap';
      tv.className = state;
      if (el('_title') && !waiting && !failed) title = el('_title').textContent.trim();
      var m = { t: 'gate', state: state, title: title || undefined,
        p: ready ? 100 : state === 'busy' && !waiting ? Math.min(100, parseInt((el('_progress') || {}).textContent, 10) || 0) : 0,
        text: broke ? 'Máy chủ loader.to đang lỗi' : !failed ? undefined : /unavailable|removed|private/i.test(a.textContent)
          ? 'Video đã bị xóa hoặc riêng tư' : 'Trang chưa chuẩn bị được' };
      var now = JSON.stringify(m);
      if (now !== last) { last = now; post(m); }
    };
    look();
    setInterval(look, 150);
  }

  function start() {
    var input = loader ? $('#link') : manual ? $('#extractUrl, #main-input, input[type="url"], input[inputmode="url"]')
      : kind === 'tikdown' ? $('#extractUrl') : kind === 'tikwm' ? $('#url') : $('#' + prefix + '-url');
    var button = kind === 'tikdown' ? $('[data-action="extract"]')
      : prefix === 'snaptikk' ? $('.input-group .btn-primary')
      : prefix === 'snaptik' ? $('#submit')
      : fb ? $('#btn-download') : $('#btn-' + prefix + '-download');
    if (manual) {
      if (input) {
        hookDownloads();
        if (loader) {
          // Shorts, live và youtu.be đều đưa về một dạng link, chọn sẵn 1080p. Người dùng tự bấm Download.
          var id = link.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})/);
          if (id) link = 'https://www.youtube.com/watch?v=' + id[1];
          $('#format').value = '1080';
        }
        input.value = link;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (loader) dress();
      }
      post({ t: 'human', ua: navigator.userAgent });
      return;
    }
    if (!input || !button) {
      if (/just a moment/i.test(document.title)) post({ t: 'human', ua: navigator.userAgent });
      else finish({ t: 'error', text: 'Trang tải video đã thay đổi.' });
      return;
    }
    input.value = link;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    post({ t: 'step', p: 0.2, text: 'Đang tìm video' });
    button.click();

    var decided = false;
    var tick = w.__tick = function () {
      if (done) { clearInterval(timer); return; }
      if (kind === 'tikwm') {
        // snaptik.vn chỉ đòi xác minh khi nguồn chính của nó lỗi.
        if ($('#cf-turnstile-widget iframe, #cf-turnstile-widget input')) {
          clearInterval(timer);
          post({ t: 'human', ua: navigator.userAgent });
        }
        return;
      }
      if (decided) {
        var s = working && working();
        if (s && s.error) finish({ t: 'error', text: s.error });
        else if (s && s.p !== undefined && !done) {
          post({ t: 'step', p: 0.4 + (s.p / 100) * 0.55, text: 'Đang chuẩn bị video ' + s.p + '%' });
        }
        return;
      }
      var error = $(kind === 'tikdown' ? '.toast-error' : fb ? '#form-error' : '#' + prefix + '-form-error');
      var text = error && error.getClientRects().length ? textOf(error) : '';
      if (text) { finish({ t: 'error', text: text }); return; }
      var options = kind === 'tikdown' ? readTikdown() : readFdown();
      if (!options || done) return;
      if (!options.length) { finish({ t: 'error', text: 'Link này không có video.' }); return; }
      decided = true;
      decide(options);
    };
    var timer = setInterval(tick, 250);
  }

  document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 400); });
}`;
