Pod::Spec.new do |s|
  s.name           = 'XemPhim'
  s.version        = '1.0.0'
  s.summary        = 'Xem phim: bo phat, phu de, thu vien, cong nhan phim'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'xem-tivi'
  s.homepage       = 'https://github.com'
  s.platforms      = { :ios => '17.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'AetherEngine'

  s.source_files = '**/*.{h,m,swift}'
  s.resource_bundles = { 'XemPhimFonts' => ['fonts/*'] }
  s.frameworks = 'Network', 'AVFoundation', 'MediaPlayer', 'LocalAuthentication', 'CoreMotion', 'CoreText'
  # Module Dovi (thu vien tinh cua AetherEngine) phai thay duoc khi doc giao dien Swift cua AetherEngine.
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_INCLUDE_PATHS' => '$(inherited) "${PODS_ROOT}/../../modules/xem-phim/aether/dovi-headers"'
  }
  # App chinh nap giao dien Swift cua pod nay nen cung phai thay module Dovi.
  s.user_target_xcconfig = { 'SWIFT_INCLUDE_PATHS' => '$(inherited) "${PODS_ROOT}/../../modules/xem-phim/aether/dovi-headers"' }
end
