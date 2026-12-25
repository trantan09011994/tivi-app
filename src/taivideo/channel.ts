/** Kênh TikTok: đọc danh sách video công khai bằng chính trang kênh, chạy ẩn trong app. */
export type ChanInfo = { name: string; user: string; avatar?: string; count: number };
export type ChanVideo = { id: string; views: number; t: number; photo: boolean; title: string; cover?: string };
export type ChanMessage =
  | { t: 'info'; info: ChanInfo }
  | { t: 'page'; items: ChanVideo[]; done: boolean; error?: string }
  | { t: 'error'; text: string };

/** Link kênh có dạng tiktok.com/@ten, không có /video/ hay /photo/ phía sau. */
export function channelOf(link: string): string | null {
  const m = link.match(/^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.-]+)\/?(?:[?#].*)?$/i);
  return m ? m[1] : null;
}

export const channelUrl = (user: string) => `https://www.tiktok.com/@${user}`;
export const videoUrl = (user: string, v: ChanVideo) => `https://www.tiktok.com/@${user}/${v.photo ? 'photo' : 'video'}/${v.id}`;

/** Số trang (15 video mỗi trang) cần đọc cho mỗi lựa chọn. */
export const PAGES = { new: 3, top: 800, all: 800 } as const;
export const scanScript = (pages: number) => `window.__scan && window.__scan(${pages}); true;`;

/**
 * Chạy trong trang kênh: đọc tên, ảnh, số video từ dữ liệu có sẵn của trang, rồi chờ lệnh __scan.
 * Danh sách lấy từ cùng địa chỉ trang kênh dùng khi cuộn xuống, 15 video mỗi lần, từ mới tới cũ.
 */
export const channelScript = (user: string) =>
  `(${RUN})(${JSON.stringify(user)}); true;`;

const RUN = String.raw`function (user) {
  var w = window;
  if (w.top !== w || w.__kenh) return;
  w.__kenh = true;
  var post = function (m) { w.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  var sec = null;
  var tries = 0;
  function read() {
    var el = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__');
    var detail = null;
    try { detail = JSON.parse(el.textContent).__DEFAULT_SCOPE__['webapp.user-detail']; } catch (e) {}
    var info = detail && detail.userInfo;
    if (detail && detail.statusCode === 10222) return post({ t: 'error', text: 'Kênh này để riêng tư, app chỉ tải được video công khai.' });
    if (detail && detail.statusCode === 10202) return post({ t: 'error', text: 'Không tìm thấy kênh này.' });
    if (!info || !info.user || !info.user.secUid) {
      if (++tries < 20) return setTimeout(read, 500);
      return post({ t: 'error', text: 'TikTok chưa mở được kênh này. Thử lại sau ít phút.' });
    }
    sec = info.user.secUid;
    var stats = info.stats || info.statsV2 || {};
    var count = +stats.videoCount || 0;
    if (!count) return post({ t: 'error', text: 'Kênh này chưa có video công khai nào.' });
    post({ t: 'info', info: { name: info.user.nickname || '@' + user, user: user, avatar: info.user.avatarMedium || info.user.avatarThumb, count: count } });
  }
  read();

  w.__scan = function (pages) {
    w.__scan = null;
    var dev = String(7e18 + Math.floor(Math.random() * 1e17));
    var cursor = Date.now();
    var seen = {};
    var page = 0;
    var fails = 0;
    function next() {
      var q = new URLSearchParams({ aid: '1988', app_name: 'tiktok_web', channel: 'tiktok_web', device_platform: 'web_pc',
        count: '15', cursor: String(cursor), device_id: dev, secUid: sec, type: '1', from_page: 'user' });
      fetch('/api/creator/item_list/?' + q, { credentials: 'include' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.itemList) throw new Error('no list');
          fails = 0;
          var items = [];
          j.itemList.forEach(function (i) {
            if (!i.id || seen[i.id]) return;
            seen[i.id] = true;
            items.push({ id: i.id, views: (i.stats && +i.stats.playCount) || 0, t: +i.createTime || 0, photo: !!i.imagePost,
              title: i.desc || '', cover: i.video && (i.video.cover || i.video.originCover) });
          });
          page++;
          var last = j.itemList[j.itemList.length - 1];
          var old = cursor;
          cursor = last && last.createTime ? last.createTime * 1000 : 0;
          // Kênh không đăng trong khoảng này: lùi thêm một tuần như trang vẫn làm.
          if (!cursor || cursor === old) cursor = old - 7 * 864e5;
          var done = page >= pages || !j.hasMorePrevious || cursor < 1472706000000;
          post({ t: 'page', items: items, done: done });
          if (!done) setTimeout(next, 250);
        })
        .catch(function () {
          if (++fails < 4) return setTimeout(next, 1500 * fails);
          post({ t: 'page', items: [], done: true, error: 'TikTok ngừng trả danh sách giữa chừng.' });
        });
    }
    next();
  };
}`;
