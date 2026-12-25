// Widget Tiến độ phim (ô vuông + ô dài) của app Tiến độ phim 1.0, tách từ Xem Tivi 4.8.4 (2026-12-25).
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'TiendoWidget',
  displayName: 'Tiến độ phim',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
  // Widget đọc số app lưu ở nhóm chia sẻ (AltStore tự đổi tên nhóm khi ký, xem ALTAppGroups)
  entitlements: { 'com.apple.security.application-groups': ['group.com.trantan.tiendophim'] },
  colors: { $widgetBackground: '#000000', $accent: '#5fc8b8' },
};
