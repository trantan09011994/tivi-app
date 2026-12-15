// Widget lịch tháng (âm và dương) trên Màn hình chính. Cỡ lớn, giống lịch Việt.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'LichViet',
  displayName: 'Lịch Việt',
  bundleIdentifier: '.lich',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
  colors: { $widgetBackground: '#000000', $accent: '#5fc8b8' },
};
