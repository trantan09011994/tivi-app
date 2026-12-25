// 4.9: mục "Tải Video" trong bảng Chia sẻ (như app Tải Video riêng): lấy link rồi mở xemtivi://taivideo.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'share',
  name: 'TaiVideoShare',
  displayName: 'Tải Video',
  bundleIdentifier: '.share',
  deploymentTarget: '16.4',
};
