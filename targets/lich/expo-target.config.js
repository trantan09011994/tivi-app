// Widget lịch tháng (âm và dương) trên Màn hình chính. Cỡ lớn, giống lịch Việt.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'LichViet',
  displayName: 'Lịch Việt',
  bundleIdentifier: '.lich',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
  // 2026-12-24: widget Tiến độ phim đọc số app lưu ở nhóm chia sẻ (AltStore tự đổi tên nhóm khi ký, xem ALTAppGroups)
  entitlements: { 'com.apple.security.application-groups': ['group.com.trantan.xemtivi'] },
  colors: { $widgetBackground: '#000000', $accent: '#5fc8b8' },
};
