import type { Source } from './platforms';

export type Option = { label: string; size?: string };
export type PageMessage =
  | { t: 'step'; p: number; text: string }
  | { t: 'meta'; title?: string; thumb?: string }
  | { t: 'choose'; options: Option[] }
  | { t: 'url'; url: string; ua: string; quality?: string; silent?: boolean; more?: boolean; fallbacks?: string[] }
  | { t: 'human'; ua: string }
  | { t: 'error'; text: string };

/**
 * Đoạn mã chạy trong trang tải video: tự dán link, tự bấm nút, chọn bản cao nhất từ 1080p trở lên.
 * Nếu chỉ có bản thấp hơn thì gửi danh sách về để người dùng chọn (window.__pick).
 */
export function pageScript(source: Source, link: string): string {
  return `(${RUN})(${JSON.stringify(source.kind)}, ${JSON.stringify(source.prefix ?? '')}, ${JSON.stringify(link)}); true;`;
}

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
  var isFile = function (a) { return a.hasAttribute('download') && /^https:/.test(a.href); };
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
      found(a.href, { silent: SILENT.test(textOf(row)) });
    }, true);
  }
  // Trang tự bấm có thể đang ở bước xác minh: chỉ gắn sau khi trang thật đã mở.
  if (!manual) hookDownloads();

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
    options.sort(function (a, b) { return b.side - a.side; });
    var best = options[0];
    if (!best.side || best.side >= 1080 || options.length === 1) return pick(best);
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
          found(file().href, { fallbacks: lower.filter(function (o) { return o.side < chosen.side && o.file(); })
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

  function start() {
    var input = manual ? $('#extractUrl, #main-input, input[type="url"], input[inputmode="url"]')
      : kind === 'tikdown' ? $('#extractUrl') : kind === 'tikwm' ? $('#url') : $('#' + prefix + '-url');
    var button = kind === 'tikdown' ? $('[data-action="extract"]')
      : prefix === 'snaptikk' ? $('.input-group .btn-primary')
      : prefix === 'snaptik' ? $('#submit')
      : fb ? $('#btn-download') : $('#btn-' + prefix + '-download');
    if (manual) {
      if (input) {
        hookDownloads();
        input.value = link;
        input.dispatchEvent(new Event('input', { bubbles: true }));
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
    var timer = setInterval(function () {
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
    }, 400);
  }

  document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 400); });
}`;
