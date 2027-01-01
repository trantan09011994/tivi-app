import { MenuView } from '@react-native-menu/menu';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useAppActive } from '../apps/active';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as FS from 'expo-file-system/legacy';
import * as Photos from 'expo-media-library/legacy';
import { logError } from '../errlog';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Alert, Animated, Image, Keyboard, Linking, PanResponder, Platform, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { C } from '../apps/kit';
import { keepCookies } from '../cookiekeep';
import { Press, tap } from '../ui';
import { getPrefs, setPrefs, usePrefs } from './api';
import { type AnhChat, duaVaoChat } from './SuaPhim';
import { basePx, Text } from './fs';
import { ua } from '../ua';
import { requireOptionalNativeModule } from 'expo';

const VQ = requireOptionalNativeModule<{ chonAnh?: (toiDa: number) => Promise<string[] | null>; noiTep?: (duong: string, b64: string, dau: boolean) => Promise<boolean> }>('TdNative');
// 1.4.7: chữ đang gõ của từng cuộc chat (đường dẫn trang → chữ), giữ tối đa 30 cuộc
const KHO_NHAP = 'claude.nhapDo.v1';
let nhapDo: Record<string, { c: string; at: number }> | null = null;
const docNhap = async () => {
  if (nhapDo) return nhapDo;
  try { nhapDo = JSON.parse((await AsyncStorage.getItem(KHO_NHAP)) || '{}') || {}; } catch { nhapDo = {}; }
  return nhapDo!;
};
let henNhap: ReturnType<typeof setTimeout> | undefined;
const nhapCat = (k: string, chu: string) => {
  if (!k) return;
  void docNhap().then((d) => {
    if (chu) d[k] = { c: chu, at: Date.now() };
    else if (d[k]) delete d[k];
    else return;
    const ks = Object.keys(d).sort((a, b) => d[b].at - d[a].at);
    for (const x of ks.slice(30)) delete d[x];
    clearTimeout(henNhap);
    henNhap = setTimeout(() => void AsyncStorage.setItem(KHO_NHAP, JSON.stringify(d)).catch(() => {}), 400);
  });
};

// 4.7.1: thẻ Chat = trang chat thật của claude.ai (dự án "3D MỚI Làm Phim"), anh nhắn và nhận đúng trong cuộc chat đó.
// - Đăng nhập một lần (Cài đặt > Đăng nhập Claude); cookie của claude.ai được chép vào Keychain như VTVgo (cookiekeep.ts)
//   nên iOS tắt hẳn app cũng không bị thoát.
// - 4.7.8: gửi được ảnh, tệp như trên claude.ai (trước chỉ chữ). App không đọc, không gửi gì thay anh.
// - Trang chat nào anh mở lần cuối thì lần sau mở thẳng trang đó.
const HOME = 'https://claude.ai/projects';
const NEN = '#191919'; // màu nền trang claude.ai bản tối (đo trên máy anh), cho dải trên cùng và dải vạch vuốt cùng màu trang
export const LOGIN = 'https://claude.ai/login';
// 4.7.2: XTPop = cho trang mở cửa sổ phụ thật (đăng nhập Google, Apple của claude.ai), xem scripts/patch-native.js
const UA = ua('XTWeb', 'XTPop');
// 4.7.8 anh: gửi được ảnh (trước chặn chọn tệp nên bấm gửi ảnh báo lỗi), cỡ chữ đổi được thật, bớt giật.
// - Bỏ hẳn phần chặn đính kèm và MutationObserver quét mọi nút mỗi lần trang đổi (trả lời đang chạy là trang đổi liên tục: gây giật).
// - Cỡ chữ: claude.ai đo chữ theo rem nên đổi cỡ chữ gốc của <html> (text-size-adjust không ăn trong WKWebView).
export const CHI_CHU = `(function(){
  if (window.__xtChat) { window.__xtCoSet && window.__xtCoSet(window.__xtCo || 100); return; }
  window.__xtChat = true;
  // 4.9.3: trang claude.ai chỉ cuộn trong khung chat; iOS tự cuộn cả window lên khi bàn phím mở làm ô chat lệch khỏi mép phím.
  // Khung WebView đã thu lên trên bàn phím, nên window luôn giữ ở mép trên.
  // 4.9.5 anh: "bấm vô cái nó chạy lên rồi từ từ mới xuống": app thu khung trang lên trên bàn phím, mà trang claude.ai cũng tự né
  // bàn phím theo visualViewport (đệm thêm đúng chiều cao phím) nên ô nhập bị đẩy hai lần, hở một khoảng đen, rồi trang mới tự sửa.
  // Giờ trang luôn thấy vùng nhìn bằng đúng khung (khung đã nằm trên phím), chỉ app né bàn phím.
  // 1.4.6 anh (ảnh): "cập nhật bàn phím và khung nhập": có lúc ô nhập web đứng cách bàn phím một khoảng đen lớn.
  // Giữ lại cách đo thật của iPhone để app đo được khoảng hở sau khi phím mở rồi tự chỉnh (xem __xtDo bên dưới).
  var vvGoc = null;
  try { var dsc = window.VisualViewport && Object.getOwnPropertyDescriptor(window.VisualViewport.prototype, 'height'); vvGoc = dsc && dsc.get; } catch (e) {}
  try {
    var VV = window.VisualViewport && window.VisualViewport.prototype;
    if (VV && (location.hostname === 'claude.ai' || window.__xtThu)) {
      Object.defineProperty(VV, 'height', { configurable: true, get: function(){ return window.innerHeight; } });
      Object.defineProperty(VV, 'offsetTop', { configurable: true, get: function(){ return 0; } });
      Object.defineProperty(VV, 'pageTop', { configurable: true, get: function(){ return 0; } });
    }
  } catch (e) {}
  if (location.hostname === 'claude.ai' || window.__xtThu) window.addEventListener('scroll', function(){ if (window.scrollY || window.scrollX) window.scrollTo(0,0); }, { passive: true });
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
    var c = window.__xtXem ? 'width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes, viewport-fit=cover'
      : 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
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
  var KHOA = 'html,body{touch-action:pan-x pan-y!important}textarea,input,select,[contenteditable=true],[contenteditable=""],.ProseMirror{font-size:max(16px,1em)!important}';
  // 4.9.5 anh: ảnh ngang trong khung xem tệp bị cắt mép phải: ảnh không rộng quá khung
  var VUA = 'img,video{max-width:100%!important}';
  khoa.textContent = KHOA + VUA;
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
  document.addEventListener('gesturestart', function(e){ if (!window.__xtXem) e.preventDefault(); }, { passive: false });
  // 4.9.5 anh: chạm ảnh trong chat mở khung xem tệp của trang ("← Luồng", "2/21", nút tải), không biết cách ra.
  // App nhận ra khung này: vuốt từ mép trái là đóng khung (bấm nút quay lại của trang, hay lùi trang), về đúng chỗ đang đọc;
  // trong khung được chụm hai ngón phóng ảnh; đóng khung là trang về cỡ thường và khóa lại.
  var nutVe = function(){
    var ds = document.querySelectorAll('a,button');
    for (var i = 0; i < ds.length; i++) {
      var e = ds[i], l = (e.getAttribute('aria-label') || '').trim();
      if (/^(back|go back|quay lại|trở về|trở lại)\\b/i.test(l) || /^\\s*←/.test(e.textContent || '')) return e;
    }
    return null;
  };
  var coTai = function(){ return !!document.querySelector('button[aria-label*="ownload" i],a[download],button[aria-label*="Tải" i]'); };
  var dongXem = function(){
    return document.querySelector('[role=dialog] button[aria-label*="lose" i],[role=dialog] button[aria-label*="Đóng" i],[aria-modal=true] button[aria-label*="lose" i]');
  };
  var laXem = function(){
    // 4.9.6: chỉ ảnh lớn trong hộp (ảnh xem to); ảnh nhỏ đính kèm trong khung luồng không tính
    var im = document.querySelectorAll('[role=dialog] img,[aria-modal=true] img');
    for (var i = 0; i < im.length; i++) { var r = im[i].getBoundingClientRect(); if (r.width >= innerWidth * 0.5 || r.height >= innerHeight * 0.35) return true; }
    return coTai() && !!nutVe(); // 1.4.5: kiểm nút tải (rẻ) trước, chỉ khi có mới quét mọi nút
  };
  window.__xtXem = false;
  setInterval(function(){
    if (document.hidden) return; // 1.4.5 anh: "thêm mượt, tối ưu": app ở nền hay khung chat bị che thì khỏi quét
    var co = laXem(); if (co === window.__xtXem) return;
    window.__xtXem = co; bao({ t: 'xem', co: co });
    khoa.textContent = co ? VUA : KHOA + VUA;
    khoaZoom(); if (!co) setTimeout(veMot, 80);
  }, 700);
  window.__xtVe = function(){
    var x = dongXem(); if (x) return x.click();
    var b = nutVe(); if (b) return b.click();
    history.back();
  };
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
  // đo sau khi bàn phím mở: chiều cao trang, vùng nhìn thật của iPhone, mép dưới ô nhập web
  window.__xtDo = function(n){
    var ed = oNhap(), h = hop(ed), r = h && h.getBoundingClientRect(), vv = 0;
    try { vv = vvGoc && window.visualViewport ? vvGoc.call(window.visualViewport) : 0; } catch (e) {}
    window.scrollTo(0, 0);
    bao({ t: 'kbDo', n: n, ih: window.innerHeight, vv: Math.round(vv), hb: r ? Math.round(r.bottom) : 0 });
  };
  var cu = '';
  function soi(){
    if (document.hidden) return;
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
  // 1.4.7 anh: "giữ chữ đang gõ": mỗi giây đọc chữ trong ô nhập của trang, đổi thì báo app cất (theo từng cuộc chat).
  // Mở lại (thoát app, trang tải lại) mà ô còn trống sau 1,5 giây thì app trả chữ đã cất vào. Ô trống hay bắt đầu gửi thì xóa bản cất.
  var nhK = '', nhChu = null, nhTrong = 0, nhXin = {};
  function nhChuO(ed){ return ed ? String(ed.innerText || '').replace(/\\u200b/g, '').replace(/\\n+$/, '') : ''; }
  setInterval(function(){
    if (document.hidden) return;
    var k = location.pathname, ed = oNhap(), c = nhChuO(ed);
    if (k !== nhK) { nhK = k; nhChu = null; nhTrong = 0; }
    if (!ed) return;
    if (nut(/^(stop|dừng)/i)) { if (nhChu) bao({ t: 'nhapCat', k: k, chu: '' }); nhChu = ''; return; }
    if (!c.trim()) {
      if (!nhXin[k] && ++nhTrong >= 2) { nhXin[k] = 1; bao({ t: 'nhapXin', k: k }); }
      if (nhChu) { nhChu = ''; bao({ t: 'nhapCat', k: k, chu: '' }); }
      return;
    }
    nhXin[k] = 1;
    if (c !== nhChu) { nhChu = c; bao({ t: 'nhapCat', k: k, chu: c.slice(0, 20000) }); }
  }, 1000);
  window.__xtNhapVe = function(k, chu){
    var ed = oNhap(); if (!ed || !chu || location.pathname !== k || nhChuO(ed).trim()) return;
    ed.focus(); document.execCommand('insertText', false, chu); nhChu = chu;
  };
  window.__xtDung = function(){ var b = nut(/^(stop|dừng)/i); if (b) b.click(); };
  // 4.7.9 anh: ảnh, video, tệp Claude gửi lưu được về máy. Nút Tải của trang tạo liên kết blob:/data: (WKWebView không tự tải)
  // nên app lấy nội dung tệp đó rồi lưu: ảnh, video vào Ảnh; tệp khác mở bảng Chia sẻ (Lưu vào Tệp).
  // 1.4.7 anh: "file trên 60 MB hông tải được": tệp trên 20 MB đưa sang app từng phần 3 MB, app ghi xong phần này mới gửi phần kế
  var tepPhan = {};
  window.__xtTepTiep = function(id, ok){
    var c = tepPhan[id]; if (!c) return;
    if (!ok) { delete tepPhan[id]; return; }
    var i = c.i++, P = 3 * 1024 * 1024;
    if (i * P >= c.b.size) { delete tepPhan[id]; return bao({ t: 'tepXong', id: id }); }
    var fr = new FileReader();
    fr.onload = function(){ var s = String(fr.result); bao({ t: 'tepPhan', id: id, i: i, tong: c.b.size, ten: c.ten, loai: c.b.type || '', b64: s.slice(s.indexOf(',') + 1) }); };
    fr.onerror = function(){ delete tepPhan[id]; bao({ t: 'tep', loi: 'tai' }); };
    fr.readAsDataURL(c.b.slice(i * P, (i + 1) * P));
  };
  function layTep(u, ten){
    fetch(u, { credentials: 'include' }).then(function(r){ return r.blob(); }).then(function(b){
      if (b.size > 2000 * 1024 * 1024) return bao({ t: 'tep', loi: 'lon' });
      if (b.size > 20 * 1024 * 1024) { var id = 't' + Date.now(); tepPhan[id] = { b: b, ten: ten || 'tep', i: 0 }; return window.__xtTepTiep(id, true); }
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
  // 4.9.5 anh: "Vô thẳng photos, bấm vô lúc thì vô lúc thì menu này" (bảng Photo Library / Take Photo / Choose Files của iPhone).
  // Nguyên nhân: (1) đóng thư viện Ảnh không chọn thì 30 giây sau bấm + là cố ý đi qua bảng iPhone; (2) ô chọn tệp của trang có
  // accept ghi theo đuôi tệp (.png,.jpg...) không có chữ "image" thì app để bảng iPhone hiện; (3) nhấn hơi lâu (0,45 giây) là ra
  // bảng của trang; (4) trang luồng có nhiều ô chọn tệp, app lấy nhầm ô đầu trang. Giờ: bỏ cả 3 lối ra bảng, luôn mở thẳng Ảnh,
  // ảnh vào đúng ô chọn tệp của khung chat có nút + vừa bấm. Chỉ ô nào không nhận ảnh (chỉ PDF...) mới để bảng iPhone.
  var nhanAnh = function(inp){
    var ac = (inp.getAttribute('accept') || '').toLowerCase();
    return !ac || /image|\\*\\/\\*|\\.(png|jpe?g|gif|webp|heic|heif)\\b/.test(ac);
  };
  var tepGan = function(b){
    for (var p = b, i = 0; p && i < 9; p = p.parentElement, i++) { var x = p.querySelector && p.querySelector('input[type=file]'); if (x) return x; }
    return document.querySelector('input[type=file]');
  };
  var tepCho = null;
  document.addEventListener('click', function(e){
    var inp = e.target; if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file') return;
    if (typeof DataTransfer === 'undefined' || !nhanAnh(inp)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    tepCho = inp; bao({ t: 'chonanh', nhieu: !!inp.multiple, ac: inp.getAttribute('accept') || '' });
  }, true);
  // nút + của ô chat: chạm là mở thẳng Ảnh (qua ô chọn tệp ở trên). Không thấy ô chọn tệp (trang đổi giao diện) thì để trang tự làm.
  var laCong = function(b){
    if (!b || b.tagName !== 'BUTTON') return false;
    var t = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('data-testid') || '')).toLowerCase();
    // 4.9.5 anh: "bấm vô hình xong nút X lại là nút thêm ảnh": nút đóng ảnh xem lớn có nhãn kiểu "Close file preview" (có chữ file)
    // nên bị nhận nhầm là nút +. Giờ loại nút đóng/xóa/xem, nút trong bảng nổi (dialog), và nút phải nằm sát ô nhập (cùng khung soạn tin).
    if (/send|gửi|stop|model|opus|sonnet|haiku|fable|voice|mic|close|đóng|remove|xóa|xoá|delete|preview|xem|download|tải về|copy|sao chép|dismiss|cancel|hủy|huỷ|back|quay|next|prev/.test(t)) return false;
    if (!/plus|attach|add|upload|đính kèm|thêm|tải lên|tệp|file/.test(t)) return false;
    if (b.closest('[role=dialog],[aria-modal=true],[role=menu]')) return false;
    for (var p = b.parentElement, i = 0; p && i < 5; p = p.parentElement, i++) {
      if (p.querySelector('[contenteditable=true],textarea')) return !p.querySelector('[role=dialog],[aria-modal=true]') && p.querySelectorAll('[contenteditable=true],textarea').length <= 2;
    }
    return false;
  };
  var congT = 0;
  var moAnh = function(e){
    var b = e.target && e.target.closest && e.target.closest('button'); if (!laCong(b)) return false;
    var inp = tepGan(b);
    if (!inp || typeof DataTransfer === 'undefined' || !nhanAnh(inp)) return false;
    e.preventDefault(); e.stopImmediatePropagation();
    return inp;
  };
  document.addEventListener('pointerdown', function(e){ if (moAnh(e)) congT = Date.now(); }, true);
  document.addEventListener('pointerup', function(e){
    var inp = moAnh(e); if (!inp) return;
    if (Date.now() - congT > 5000) return;
    congT = Date.now();
    tepCho = inp; bao({ t: 'chonanh', nhieu: !!inp.multiple, ac: inp.getAttribute('accept') || '' });
  }, true);
  // click của chính lần chạm đó (và mọi click lên nút +) không cho trang mở bảng 3 mục
  document.addEventListener('click', function(e){ moAnh(e); }, true);
  window.__xtAnhVao = function(anh){
    var inp = tepCho && tepCho.isConnected ? tepCho : document.querySelector('input[type=file]'); tepCho = null;
    if (!inp || !anh || !anh.length) return;
    try {
      var dt = new DataTransfer();
      anh.forEach(function(a){ var bin = atob(a.b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); dt.items.add(new File([u], a.ten, { type: a.loai })); });
      inp.files = dt.files; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) { bao({ t: 'chonanh_loi' }); }
  };
  // Claude 1.1 Sửa phim: câu dẫn vào ô nhập (không gửi, anh tự bấm gửi)
  window.__xtChuVao = function(chu){
    var ed = oNhap(); if (!ed || !chu) return;
    ed.focus(); document.execCommand('insertText', false, chu);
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
})(); true;`;

// 4.7.6 anh dặn: bỏ thẻ Chat. Ở Tiến độ phim vuốt sang trái (từ mép phải) là trang Claude trượt vào; vuốt sang phải
// (từ mép trái) là về lại. Trang nằm sẵn bên cạnh (dựng sẵn, Claude được giữ sống) nên không nạp lại.
// Không còn thanh Trở về: trang tràn lên sát dưới giờ/pin. Lối thoát luôn có: tay nắm "›" ở mép trái (chạm cũng về).
// Nút "Aa" trên hàng giờ: cỡ chữ (nhớ lại) và tải lại trang.
const CO = [88, 100, 112, 125, 140];
/** Cài đặt > Tải lại trang Claude (4.8.4: bỏ nút Aa, khung trang không kéo được nên không có kéo xuống để tải lại). */
export const taiLaiChat = new Set<() => void>();
// 4.9.6: 4.9.5 hỏng cả đoạn mã chèn vì một dấu \\ trong chuỗi mẫu (regex /image|\\*/ lỗi cú pháp): mất cỡ chữ, font, nút +, khóa phóng...
// Giờ chạy đoạn mã qua new Function trong try: lỗi (kể cả lỗi cú pháp) không làm hỏng trang, báo về app; cỡ chữ và font có
// phần dự phòng riêng ở ngoài. scripts/kiem-chen.js kiểm cú pháp CHI_CHU mỗi lần npm install / build.
const DU_PHONG = `(function(){try{var s=document.getElementById('xt-co0')||document.createElement('style');s.id='xt-co0';s.textContent='html{font-size:'+(window.__xtCo||100)+'%!important;-webkit-text-size-adjust:100%!important}html,body,button,input,textarea,p,span,div,a,li{font-family:-apple-system,system-ui,sans-serif!important}';var g=function(){var h=document.head||document.documentElement;if(h&&!s.isConnected)h.appendChild(s)};g();document.addEventListener('DOMContentLoaded',g);}catch(e){}})();`;
// Lúc đầu trang: dự phòng cỡ chữ + font chạy trước (luôn chạy), rồi mã chính qua new Function trong try (claude.ai cho 'unsafe-eval',
// lỗi cú pháp cũng không làm hỏng phần dự phòng). Lúc trang nạp xong: mã chính chạy thẳng (không cần eval, phòng trang chặn eval);
// đã chạy lúc đầu thì __xtChat chặn chạy lại.
export const CHEN_DAU = `${DU_PHONG}try{(new Function(${JSON.stringify(CHI_CHU)}))();}catch(e){try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({t:'loiChen',m:String(e&&e.message||e)}));}catch(x){}}true;`;
const coJs = (n: number) => `window.__xtCo=${n};window.__xtCoSet&&window.__xtCoSet(${n});var _s=document.getElementById('xt-co0');if(_s)_s.textContent=_s.textContent.replace(/font-size:[0-9]+%/,'font-size:${n}%');true;`;
export const ChatClaude = memo(function ChatClaude({ close, login, open = true, pos }: { close: () => void; login?: boolean; open?: boolean; pos?: Animated.Value }) {
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState(0);
  useEffect(() => {
    const f = () => setKey((k) => k + 1);
    taiLaiChat.add(f);
    return () => void taiLaiChat.delete(f);
  }, []);
  // 4.8.0 anh: chữ mặc định to bằng chữ của app (Cài đặt > Cỡ chữ của Tiến độ phim): cỡ chính 16 = 112 % trang claude.ai.
  // 4.9.7 anh: "size font chat cauld vẫn chưa chỉnh đồng bộ với cài đặt size trong app": trước đọc getPrefs() một lần lúc vẽ, mà trang
  // chat giữ nguyên không vẽ lại nên đổi Cỡ chữ trong Cài đặt không tới trang. Giờ theo dõi cài đặt (usePrefs), đổi là áp ngay.
  const pr = usePrefs();
  const coApp = Math.round(Math.min(170, Math.max(90, basePx(pr) * 7)));
  // 4.8.4 anh: bỏ nút Aa ("size chữ bằng app trong cài đặt là được rồi"): cỡ chữ trang Claude luôn theo Cài đặt > Cỡ chữ
  const co = coApp;
  const web = useRef<WebView<object>>(null);
  // Claude 1.4 anh: "đôi khi nó loading lại lại": trước đây địa chỉ mở trang đọc lại cài đặt mỗi lần vẽ; mỗi lần chuyển cuộc chat
  // app lưu địa chỉ mới vào cài đặt, trang vẽ lại với địa chỉ mới là WebView nạp lại cả trang. Giờ địa chỉ chỉ lấy lúc mở trang
  // hoặc khi app cố ý nạp lại (key đổi: iOS gỡ trang, nút Tải lại), nên chuyển cuộc chat không còn nạp lại.
  const start = useMemo(() => (login ? LOGIN : getPrefs().chatUrl || HOME), [key, login]); // nạp lại thì mở đúng cuộc chat gần nhất
  const src = useMemo(() => ({ uri: start }), [start]);
  // đặt lại cookie đã giữ trước khi mở trang, để khỏi phải đăng nhập lại
  useEffect(() => void keepCookies().finally(() => setReady(true)), []);
  // Claude 1.1: Sửa phim > Đưa vào chat: gắn các ảnh lỗi và câu dẫn vào ô nhập của trang
  useEffect(() => {
    const f = (anh: AnhChat[], chu: string) => {
      web.current?.injectJavaScript(`window.__xtAnhVao&&window.__xtAnhVao(${JSON.stringify(anh)});setTimeout(function(){window.__xtChuVao&&window.__xtChuVao(${JSON.stringify(chu)});},700);true;`);
    };
    duaVaoChat.add(f);
    return () => void duaVaoChat.delete(f);
  }, []);
  // 0 = đang hiện, 1 = nằm bên phải ngoài màn. 4.7.9: Tiến độ phim đưa vào `pos` để trang chạy theo ngón tay ngay lúc vuốt mở.
  const own = useRef(new Animated.Value(open ? 0 : 1)).current;
  const x = pos ?? own;
  useEffect(() => {
    Animated.spring(x, { toValue: open ? 0 : 1, useNativeDriver: true, damping: 26, stiffness: 260, mass: 0.9, overshootClamping: true }).start();
  }, [open]);
  const fns = useRef({ close, blur: () => {}, xem: false, ve: () => {} });
  fns.current.close = close;
  // Vuốt sang phải từ mép trái của trang chat: kéo theo tay, quá 1/4 màn (hay vuốt nhanh) thì về Tiến độ phim.
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => false,
      // bắt đầu vuốt về là cất bàn phím (cả ô nhập trong web: Keyboard.dismiss chỉ cất ô nhập của app), khỏi kéo theo qua trang đầu
      onPanResponderGrant: () => (Keyboard.dismiss(), fns.current.blur()),
      onPanResponderMove: (_e, g) => x.setValue(Math.max(0, g.dx) / W / (fns.current.xem ? 4 : 1)),
      onPanResponderRelease: (_e, g) => {
        // 4.9.5: đang mở khung xem ảnh, tệp của trang thì vuốt là đóng khung đó (về chỗ đang đọc), không rời trang Claude
        if (fns.current.xem && (g.dx > W / 5 || g.vx > 0.4)) {
          tap(); fns.current.ve();
          Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260, overshootClamping: true }).start();
          return;
        }
        if (g.dx > W / 4 || g.vx > 0.5) tap(), fns.current.close();
        else Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260, overshootClamping: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260, overshootClamping: true }).start(),
    }),
  ).current;
  // 4.7.9 anh: ô nhập của app. Trang báo có ô chat hay không (đổi giao diện thì app tự trả về ô nhập của trang).
  // 4.8.4: bỏ nút Aa nên luôn dùng ô nhập gốc của trang claude.ai (máy nào đã lưu "ô nhập của app" cũng về ô gốc)
  const nhap = 'web' as 'app' | 'web';
  const [coO, setCoO] = useState(false);
  const [ban, setBan] = useState(false);
  const [chu, setChu] = useState('');
  const [anh, setAnh] = useState<{ uri: string; b64: string; ten: string; loai: string }[]>([]);
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState('');
  const [kb, setKb] = useState(0);
  const kbRef = useRef(0);
  const kbSua = useRef(0);
  // 1.4.6 anh: ô nhập web cách bàn phím một khoảng đen. WKWebView tính phần bị phím che theo khung lúc phím bắt đầu mở
  // (khung còn dài xuống dưới phím), nên trang tự thu thêm một lần nữa. Phím mở xong mà thấy hở (vùng nhìn thật nhỏ hơn trang,
  // hay ô nhập cách đáy trang quá xa) thì đổi khung 1 điểm rồi trả lại: WKWebView tính lại theo khung đúng, ô nhập về sát phím.
  const kbDo = (m: { n?: number; ih?: number; vv?: number; hb?: number }) => {
    const ih = m.ih || 0, vv = m.vv || ih, hb = m.hb || ih;
    const ho = ih - Math.min(vv, ih) > 20 || (hb > 0 && ih - hb > 110);
    if (!kbRef.current || !ho) return;
    if (kbSua.current >= 2) {
      if (kbSua.current++ === 2) logError(`Bàn phím: chỉnh 2 lần vẫn hở (trang ${ih}, vùng nhìn ${vv}, đáy ô nhập ${hb})`);
      return;
    }
    kbSua.current++;
    if (kbSua.current === 1) logError(`Bàn phím: ô nhập hở, tự chỉnh (trang ${ih}, vùng nhìn ${vv}, đáy ô nhập ${hb}, phím ${Math.round(kbRef.current)})`);
    const h = kbRef.current;
    setKb(h + 1);
    setTimeout(() => {
      if (kbRef.current) setKb(kbRef.current);
      setTimeout(() => web.current?.injectJavaScript(`window.__xtDo&&window.__xtDo(${kbSua.current});true;`), 250);
    }, 60);
  };
  useEffect(() => {
    const a = Keyboard.addListener('keyboardWillShow', (e) => ((kbRef.current = e.endCoordinates.height), setKb(e.endCoordinates.height)));
    // 4.9.3 anh: thêm/bỏ ảnh lúc bàn phím mở thì ô chat tụt sau bàn phím (4.9.2 vá theo thời điểm không đủ). Cách mới: lúc phím mở,
    // khung trang thu lên đúng mép trên bàn phím (paddingBottom = chiều cao phím), trang claude.ai tự xếp ô chat sát đáy khung
    // như màn hình thấp; không còn để iOS cuộn cả trang lên. Trang giữ window ở mép trên (CHI_CHU: cuộn window là đưa về 0).
    const d = Keyboard.addListener('keyboardDidShow', () => {
      web.current?.injectJavaScript('window.scrollTo(0,0);window.__xtVeMot&&window.__xtVeMot();window.__xtDo&&window.__xtDo(0);true;');
      kbSua.current = 0;
    });
    // 4.8.4 anh: thanh trên của trang bị cắt nửa, lẹm dưới vùng giờ. Lúc phím mở, iPhone cuộn cả trang web lên cho thấy ô nhập,
    // phím đóng thì không cuộn về. Phím đóng xong là đưa trang về đúng mép trên (trang claude.ai chỉ cuộn trong khung chat).
    const b = Keyboard.addListener('keyboardWillHide', () => ((kbRef.current = 0), setKb(0)));
    const c = Keyboard.addListener('keyboardDidHide', () => setTimeout(() => { if (!kbRef.current) web.current?.injectJavaScript('window.scrollTo(0,0);window.__xtVeMot&&window.__xtVeMot();true;'); }, 400));
    return () => (a.remove(), b.remove(), c.remove(), d.remove());
  }, []);
  // 4.8.4 anh: đang gõ ở trang Claude mà vuốt về Tiến độ phim thì bàn phím dính theo qua trang đầu. Rời trang Claude
  // (vuốt về, về Tivi, mở app khác) là đóng bàn phím ngay; chỉ bỏ con trỏ khỏi ô nhập nên chữ đang gõ dở vẫn còn.
  const hien = useAppActive();
  fns.current.ve = () => web.current?.injectJavaScript('window.__xtVe&&window.__xtVe();true;');
  fns.current.blur = () => web.current?.injectJavaScript('(function(){var a=document.activeElement;if(a&&a.blur)a.blur();})();true;');
  useEffect(() => {
    if (open && hien) return void web.current?.injectJavaScript('window.scrollTo(0,0);true;');
    Keyboard.dismiss();
    fns.current.blur();
  }, [open, hien]);
  useEffect(() => () => Keyboard.dismiss(), []);
  const dungApp = nhap === 'app' && coO && !login;
  const chonAnh = async (may: boolean) => {
    const o = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.8, base64: true, exif: false };
    const r = may ? await ImagePicker.launchCameraAsync(o) : await ImagePicker.launchImageLibraryAsync({ ...o, allowsMultipleSelection: true, selectionLimit: 5 });
    if (r.canceled) return;
    const moi = r.assets.filter((a) => a.base64).map((a, i) => ({ uri: a.uri, b64: a.base64!, ten: a.fileName || `anh-${Date.now()}-${i}.jpg`, loai: a.mimeType || 'image/jpeg' }));
    setAnh((x) => [...x, ...moi].slice(0, 5));
  };
  const gui = () => {
    const t = chu.trim();
    if ((!t && !anh.length) || dangGui) return;
    tap();
    setDangGui(true);
    setLoi('');
    const id = String(Date.now());
    web.current?.injectJavaScript(`window.__xtGui&&window.__xtGui(${JSON.stringify(id)},${JSON.stringify(t)},${JSON.stringify(anh.map(({ b64, ten, loai }) => ({ b64, ten, loai })))});true;`);
  };
  // 4.7.9 anh: lưu ảnh, video, tệp Claude gửi. Ảnh, video vào Ảnh; tệp khác qua bảng Chia sẻ.
  // 1.4.7: tệp lớn nhận từng phần, nối vào file tạm bằng TdNative.noiTep; xong thì lưu như tệp nhỏ
  const tepLon = useRef<Record<string, { uri: string; ten: string; loai: string }>>({});
  const nhanPhan = async (f: { id?: string; i?: number; tong?: number; ten?: string; loai?: string; b64?: string }) => {
    const id = String(f.id || '');
    const tiep = (ok: boolean) => web.current?.injectJavaScript(`window.__xtTepTiep&&window.__xtTepTiep(${JSON.stringify(id)},${ok});true;`);
    if (!VQ?.noiTep || !f.b64) return void (tiep(false), Alert.alert('Không lưu được', 'Bản app này chưa nhận được tệp lớn.'));
    const i = f.i ?? 0;
    if (i === 0) {
      const ten = (f.ten || 'claude').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'claude';
      tepLon.current[id] = { uri: `${FS.cacheDirectory}${Date.now()}-${ten}`, ten, loai: f.loai || '' };
    }
    const c = tepLon.current[id];
    if (!c) return void tiep(false);
    try {
      await VQ.noiTep(c.uri, f.b64, i === 0);
      const tong = f.tong || 1;
      setGoiY(`Đang tải tệp ${Math.min(99, Math.round(((i + 1) * 3 * 1024 * 1024 * 100) / tong))}%`);
      tiep(true);
    } catch (e) {
      delete tepLon.current[id];
      setGoiY('');
      tiep(false);
      logError('Tải tệp lớn: ' + String(e));
      Alert.alert('Không lưu được', 'Máy hết chỗ hoặc tệp hỏng. Thử lại sau.');
    }
  };
  const xongPhan = async (id: string) => {
    const c = tepLon.current[id];
    delete tepLon.current[id];
    setGoiY('');
    if (c) await luuFile(c.uri, c.ten, c.loai);
  };
  const luuTep = async (f: { loi?: string; ten?: string; loai?: string; b64?: string }) => {
    if (f.loi || !f.b64) return Alert.alert('Không lưu được', f.loi === 'lon' ? 'Tệp lớn hơn 2 GB.' : 'Trang không đưa được tệp này.');
    const ten = (f.ten || 'claude').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'claude';
    const duoi = /\.[a-z0-9]{2,5}$/i.test(ten) ? '' : ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3', 'application/pdf': '.pdf' } as Record<string, string>)[f.loai || ''] || '';
    const uri = `${FS.cacheDirectory}${Date.now()}-${ten}${duoi}`;
    try {
      await FS.writeAsStringAsync(uri, f.b64, { encoding: FS.EncodingType.Base64 });
    } catch {
      return Alert.alert('Không lưu được', 'Thử lại sau.');
    }
    await luuFile(uri, ten + duoi, f.loai || '');
  };
  const luuFile = async (uri0: string, ten0: string, loai: string) => {
    const duoi = /\.[a-z0-9]{2,5}$/i.test(ten0) ? '' : ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3', 'application/pdf': '.pdf' } as Record<string, string>)[loai] || '';
    const ten = ten0 + duoi;
    let uri = uri0;
    try {
      if (duoi) (await FS.moveAsync({ from: uri0, to: uri0 + duoi }), (uri = uri0 + duoi));
      if (/^(image|video)\//.test(loai) || /\.(png|jpe?g|webp|gif|heic|mp4|mov)$/i.test(ten)) {
        const p = await Photos.requestPermissionsAsync(true);
        if (p.granted) return void (await Photos.saveToLibraryAsync(uri), tap(), Alert.alert('Đã lưu vào Ảnh', ten));
      }
      await Share.share({ url: uri });
    } catch {
      Alert.alert('Không lưu được', 'Thử lại sau.');
    }
  };
  // ảnh đưa thẳng vào trang: thu về cạnh dài 2048 px (đủ nét cho Claude đọc, nhẹ máy), JPEG 0.8, tối đa 10 ảnh
  const [goiY, setGoiY] = useState('');
  const chonAnhWeb = async (nhieu: boolean, ac = '') => {
    // 4.9.7 anh: "to quá hông có nút gửi được": bảng Ảnh riêng của app (Hủy / Thêm (n) luôn thấy, nửa màn). Máy iOS 16 dùng bảng cũ.
    const bang = (await VQ?.chonAnh?.(nhieu ? 10 : 1).catch(() => null)) ?? null;
    if (bang?.[0] === '__tep__') return void chonTepWeb(nhieu, ac); // Claude 1.4: nút "Tệp" nhỏ trong bảng Ảnh
    if (bang) {
      const ds: { ten: string; loai: string; b64: string }[] = [];
      let lon = 0;
      const coVid = bang.some((u) => /\.(mp4|mov|m4v)$/i.test(u));
      if (coVid) setGoiY('Đang đưa video vào trang…');
      for (const [i, u] of bang.entries()) {
        // 1.4.3 anh: "gửi được video": BangAnh.swift trả .mp4 720p (hay .mov gốc nếu đổi không được); ảnh vẫn là JPEG ≤ 2048
        const duoi = (u.match(/\.([a-z0-9]+)$/i)?.[1] || 'jpg').toLowerCase();
        const vid = duoi === 'mp4' || duoi === 'mov' || duoi === 'm4v';
        const co = vid ? await FS.getInfoAsync(u).catch(() => null) : null;
        if (co && co.exists && (co.size ?? 0) > 30 * 1024 * 1024) { lon++; void FS.deleteAsync(u, { idempotent: true }).catch(() => {}); continue; }
        const b64 = await FS.readAsStringAsync(u, { encoding: FS.EncodingType.Base64 }).catch(() => '');
        if (b64) ds.push(vid ? { ten: `video-${i + 1}.${duoi}`, loai: duoi === 'mov' ? 'video/quicktime' : 'video/mp4', b64 } : { ten: `anh-${i + 1}.jpg`, loai: 'image/jpeg', b64 });
        void FS.deleteAsync(u, { idempotent: true }).catch(() => {});
      }
      // 1.4.7: video lớn giờ được nén tự động cho vừa dưới 30 MB; chỉ video quá dài (khoảng trên 13 phút) mới còn bị bỏ
      if (lon) Alert.alert('Có video dài quá', `${lon} video dài quá, nén xuống dưới 30 MB thì mờ không xem được nên không gửi. Cắt ngắn video rồi gửi lại.`);
      if (ds.length) web.current?.injectJavaScript(`window.__xtAnhVao&&window.__xtAnhVao(${JSON.stringify(ds)});true;`);
      if (coVid) setTimeout(() => setGoiY(''), 1500);
      return;
    }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: nhieu, selectionLimit: nhieu ? 10 : 1, quality: 1, exif: false, presentationStyle: ImagePicker.UIImagePickerPresentationStyle.PAGE_SHEET }); // 4.9.5: nửa màn dưới, vuốt lên là lớn (scripts/patch-native.js)
    if (r.canceled || !r.assets?.length) {
      // 4.9.5 anh: đóng thư viện Ảnh không chọn thì thôi, lần bấm + sau vẫn mở thẳng Ảnh (bỏ lối 30 giây ra bảng iPhone)
      return;
    }
    const ds: { ten: string; loai: string; b64: string }[] = [];
    for (const [i, a] of r.assets.entries()) {
      const lon = Math.max(a.width || 0, a.height || 0);
      const doi = lon > 2048 ? [a.width >= a.height ? { resize: { width: 2048 } } : { resize: { height: 2048 } }] : [];
      const o = await manipulateAsync(a.uri, doi, { compress: 0.8, format: SaveFormat.JPEG, base64: true });
      if (o.base64) ds.push({ ten: (a.fileName || `anh-${i + 1}`).replace(/\.[^.]+$/, '') + '.jpg', loai: 'image/jpeg', b64: o.base64 });
    }
    web.current?.injectJavaScript(`window.__xtAnhVao&&window.__xtAnhVao(${JSON.stringify(ds)});true;`);
  };
  // Claude 1.4 anh: "vẫn mở lên là hiện ảnh ngay, thêm 1 nút nhỏ chọn tệp thôi": nút + vẫn mở thẳng bảng Ảnh; nút "Tệp" trong bảng mở bảng Tệp.
  const dua = (ds: { ten: string; loai: string; b64: string }[]) => ds.length && web.current?.injectJavaScript(`window.__xtAnhVao&&window.__xtAnhVao(${JSON.stringify(ds)});true;`);
  const chonTepWeb = async (nhieu: boolean, ac: string) => {
    // ô của trang chỉ nhận vài loại (vd. ".pdf,.txt") thì bảng Tệp chỉ cho chọn đúng loại đó; ô nhận mọi thứ thì chọn tự do
    const loai = ac.split(',').map((x) => x.trim()).filter((x) => /^[a-z]+\/[\w.+*-]+$/i.test(x));
    const r = await DocumentPicker.getDocumentAsync({ multiple: nhieu, copyToCacheDirectory: true, type: loai.length ? loai : '*/*' }).catch(() => null);
    if (!r || r.canceled || !r.assets?.length) return;
    const ds: { ten: string; loai: string; b64: string }[] = [];
    let lon = 0;
    for (const a of r.assets.slice(0, 10)) {
      if ((a.size ?? 0) > 30 * 1024 * 1024) { lon++; continue; }
      const b64 = await FS.readAsStringAsync(a.uri, { encoding: FS.EncodingType.Base64 }).catch(() => '');
      if (b64) ds.push({ ten: a.name || 'tep', loai: a.mimeType || 'application/octet-stream', b64 });
      void FS.deleteAsync(a.uri, { idempotent: true }).catch(() => {});
    }
    if (lon) Alert.alert('Có tệp quá lớn', `${lon} tệp lớn hơn 30 MB nên không gửi được qua app.`);
    dua(ds);
  };
  // 1.4.7: trang mở lại với ô nhập trống: trả chữ đã cất của đúng cuộc chat đó
  const nhapXin = async (k: string) => {
    const d = await docNhap();
    const c = d[k]?.c;
    if (c) web.current?.injectJavaScript(`window.__xtNhapVe&&window.__xtNhapVe(${JSON.stringify(k)},${JSON.stringify(c)});true;`);
  };
  const nhan = (raw: string) => {
    let m: { t?: string; co?: boolean; ban?: boolean; ok?: boolean; loi?: string };
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.t === 'nhap') (setCoO(!!m.co), setBan(!!m.ban));
    if (m.t === 'kbDo') kbDo(m as { ih?: number; vv?: number; hb?: number });
    if (m.t === 'xem') fns.current.xem = !!m.co;
    if (m.t === 'loiChen') console.warn('ChatClaude: mã chèn lỗi', (m as { m?: string }).m);
    if (m.t === 'chonanh') void chonAnhWeb(!!(m as { nhieu?: boolean }).nhieu, String((m as { ac?: string }).ac || ''));
    if (m.t === 'chonanh_loi') Alert.alert('Chưa đưa được ảnh vào trang', 'Bấm đính kèm, đóng thư viện Ảnh, rồi bấm đính kèm lần nữa để chọn bằng menu iPhone.');
    if (m.t === 'tepPhan') void nhanPhan(m as { id?: string; i?: number; tong?: number; ten?: string; loai?: string; b64?: string });
    if (m.t === 'tepXong') void xongPhan(String((m as { id?: string }).id || ''));
    if (m.t === 'nhapCat') nhapCat(String((m as { k?: string }).k || ''), String((m as { chu?: string }).chu || ''));
    if (m.t === 'nhapXin') void nhapXin(String((m as { k?: string }).k || ''));
    if (m.t === 'tep') void luuTep(m as { loi?: string; ten?: string; loai?: string; b64?: string });
    if (m.t === 'gui') {
      setDangGui(false);
      if (m.ok) (setChu(''), setAnh([]));
      else setLoi(m.loi === 'anh' ? 'Trang chưa nhận ảnh. Thử lại, hoặc gõ thẳng vào ô nhập của trang.' : 'Không gửi được. Chữ vẫn còn, thử lại hoặc gõ thẳng vào ô nhập của trang.');
    }
  };
  // đổi cỡ chữ trong Cài đặt, hay mở lại trang chat: áp ngay cỡ chữ mới, khỏi nạp lại trang
  useEffect(() => void web.current?.injectJavaScript(coJs(coApp)), [coApp, open]);
  const page = ready ? (
    <WebView
      ref={web}
      key={key}
      source={src}
      style={{ flex: 1, backgroundColor: C.bg }}
      sharedCookiesEnabled
      incognito={false}
      applicationNameForUserAgent={UA}
      injectedJavaScriptBeforeContentLoaded={`window.__xtCo=${co};window.__xtNhap='${login ? 'web' : nhap}';` + CHEN_DAU}
      injectedJavaScript={`window.__xtCo=${co};window.__xtNhap='${login ? 'web' : nhap}';` + CHI_CHU}
      onMessage={(e) => nhan(e.nativeEvent.data)}
      allowsInlineMediaPlayback
      // 4.7.9 anh: giữ tay trên ảnh trong chat là hiện menu của iOS (Lưu vào Ảnh, Sao chép, Chia sẻ)
      allowsLinkPreview
      setSupportMultipleWindows={false}
      keyboardDisplayRequiresUserAction={false}
      // anh dặn: chạm ô chat là hiện bàn phím, ô chat nằm sát ngay trên bàn phím. Trang claude.ai tự đẩy ô chat theo
      // visualViewport; ở đây chỉ tắt phần iOS tự chèn thêm khoảng trống và thanh phụ trên bàn phím cho gọn.
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
      hideKeyboardAccessoryView
      bounces={false}
      onNavigationStateChange={(n) => {
        // nhớ trang chat / dự án đang mở; trang đăng nhập thì không nhớ
        // Claude 1.4: chỉ lưu khi địa chỉ đổi thật (mỗi lần lưu là cả app vẽ lại, trang giật)
        if (/^https:\/\/claude\.ai\/(project|chat|code)/.test(n.url) && getPrefs().chatUrl !== n.url) setPrefs({ chatUrl: n.url });
      }}
      onShouldStartLoadWithRequest={(r) => {
        if (!/^https?:/.test(r.url)) return false;
        // 4.9.4 rà lỗi: chạm liên kết ra trang khác trong câu trả lời (github, trang báo...) là cả khung chat bị thay bằng trang đó,
        // không có nút quay về. Giờ liên kết ngoài claude.ai mở bằng Safari, khung chat đứng yên. Lúc đăng nhập thì để trang tự đi.
        const ngoai = !login && r.isTopFrame !== false && r.navigationType === 'click' && !/^https:\/\/([a-z0-9-]+\.)*(claude\.ai|anthropic\.com)(\/|$)/i.test(r.url);
        if (ngoai) { Linking.openURL(r.url).catch(() => {}); return false; }
        return true;
      }}
      // 4.8.1 anh: trang Claude luôn sẵn chữ. iOS thiếu bộ nhớ mà gỡ trang thì nạp lại ngầm ngay (đúng cuộc chat gần nhất), không đợi anh vuốt qua mới nạp.
      onContentProcessDidTerminate={() => setKey((k) => k + 1)}
    />
  ) : (
    <ActivityIndicator color={C.grey} style={{ marginTop: 40 }} />
  );
  // Đăng nhập (Cài đặt): vẫn kiểu cũ, có nút Xong.
  if (login)
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 60 }]}>
        <View style={ct.bar}>
          <Press label="Xong" onPress={() => (tap(), close())} style={ct.btn}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>‹ Xong</Text>
          </Press>
        </View>
        {page}
      </View>
    );
  return (
    // 4.8.1 anh: trang lên sát đảo động (hết dải đen trên giờ, nền cùng màu trang), dưới chừa chỗ vạch vuốt của iPhone (dòng "Opus" bị đè).
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { backgroundColor: NEN, paddingTop: Math.max(0, insets.top - 8), zIndex: 60, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, W] }) }] }]}>
      {/* 4.8.4 anh: bàn phím che nửa dưới ô nhập web (mất hàng chọn mô hình). Trước đây khung trang cao thêm đúng lúc phím mở
          (bỏ phần chừa vạch vuốt), WKWebView tính phần bị phím che theo khung cũ nên ô nhập tụt xuống dưới phím đúng bằng phần đó.
          Giờ phần chừa dưới giữ nguyên khi phím mở/đóng: phần đó nằm dưới bàn phím, WebView tự đẩy ô nhập lên sát mép phím. */}
      <View style={{ flex: 1, paddingBottom: dungApp ? 0 : kb || insets.bottom }}>{page}</View>
      {dungApp && (
        <View style={[ct.day, { paddingBottom: kb ? kb + 6 : Math.max(insets.bottom, 8) }]}>
          {!!loi && <Text style={ct.loi}>{loi}</Text>}
          {anh.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4, paddingBottom: 8 }}>
              {anh.map((a, i) => (
                <View key={a.uri + i}>
                  <Image source={{ uri: a.uri }} style={ct.anh} />
                  <Press label="Bỏ ảnh này" onPress={() => setAnh((x) => x.filter((_, j) => j !== i))} style={ct.boAnh}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>✕</Text>
                  </Press>
                </View>
              ))}
            </ScrollView>
          )}
          <View style={ct.o}>
            <MenuView
              themeVariant="dark"
              onPressAction={({ nativeEvent: n }) => void chonAnh(n.event === 'may')}
              actions={[
                { id: 'thu', title: 'Ảnh trong máy', image: 'photo.on.rectangle' },
                { id: 'may', title: 'Chụp ảnh', image: 'camera' },
              ]}
              shouldOpenOnLongPress={false}>
              <View accessibilityLabel="Thêm ảnh" style={ct.cong}>
                <Text style={{ color: C.text, fontSize: 22, fontWeight: '400', marginTop: -2 }}>+</Text>
              </View>
            </MenuView>
            <TextInput
              value={chu}
              onChangeText={setChu}
              placeholder="Nhắn Claude"
              placeholderTextColor="rgba(255,255,255,0.4)"
              multiline
              style={[ct.go, { fontSize: Math.round((16 * co) / 100) }]}
              keyboardAppearance="dark"
            />
            {ban && !chu.trim() && !anh.length ? (
              <Press label="Dừng trả lời" onPress={() => web.current?.injectJavaScript('window.__xtDung&&window.__xtDung();true;')} style={[ct.gui, { backgroundColor: C.text }]}>
                <View style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: '#000' }} />
              </Press>
            ) : (
              <Press label="Gửi" onPress={gui} style={[ct.gui, { opacity: chu.trim() || anh.length ? 1 : 0.35 }]}>
                {dangGui ? <ActivityIndicator color="#000" size="small" /> : <Text style={{ color: '#000', fontSize: 18, fontWeight: '900', marginTop: -2 }}>↑</Text>}
              </Press>
            )}
          </View>
        </View>
      )}
      {/* 4.8.4 anh: bỏ nút Aa. Tải lại trang: Cài đặt > Tải lại trang Claude. Tệp khác (PDF, chụp ảnh): bấm đính kèm, đóng thư viện Ảnh,
          rồi bấm đính kèm lần nữa trong 30 giây là ra menu iPhone như cũ. */}
      {!!goiY && <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: (kb || insets.bottom) + 70, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 13.5, backgroundColor: 'rgba(40,40,44,0.95)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, overflow: 'hidden', textAlign: 'center' }}>{goiY}</Text>
      </View>}
      {/* 4.8.0 anh: bỏ tay nắm "›": chỉ vuốt sang phải từ mép trái là về Tiến độ phim (dải vuốt rộng hơn cho dễ ăn). */}
      <View style={{ position: 'absolute', left: 0, top: insets.top + 56, bottom: 110, width: 22 }} {...pan.panHandlers} />
    </Animated.View>
  );
});

const ct = StyleSheet.create({
  bar: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  btn: { height: 34, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 17, backgroundColor: C.card },
  day: { paddingHorizontal: 10, paddingTop: 8, backgroundColor: C.bg },
  o: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 6, borderRadius: 24, backgroundColor: '#1c1c1e', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  cong: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  go: { flex: 1, maxHeight: 130, minHeight: 34, color: '#fff', paddingTop: Platform.OS === 'ios' ? 7 : 4, paddingBottom: 7, paddingHorizontal: 4, alignSelf: 'center' },
  gui: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e8e3d8' },
  anh: { width: 64, height: 64, borderRadius: 12, backgroundColor: '#222' },
  boAnh: { position: 'absolute', top: -4, right: -4, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.8)' },
  loi: { color: '#ffb340', fontSize: 13, paddingHorizontal: 6, paddingBottom: 6 },
  aa: { width: 34, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
});
