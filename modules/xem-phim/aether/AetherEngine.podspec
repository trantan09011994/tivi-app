# Dong goi AetherEngine (LGPL-3.0, github.com/superuser404notfound/AetherEngine) thanh pod.
# Nguon va thu vien do scripts/tai-aether.js tai ve thu muc nay (khong luu trong kho), dung ban va ma kiem ghi trong do.
Pod::Spec.new do |s|
  s.name           = 'AetherEngine'
  s.version        = '7.87.0'
  s.summary        = 'Video player engine'
  s.description    = s.summary
  s.license        = 'LGPL-3.0'
  s.author         = 'superuser404notfound'
  s.homepage       = 'https://github.com/superuser404notfound/AetherEngine'
  s.platforms      = { :ios => '17.4' }
  s.swift_version  = '6.0'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.source_files = 'nguon/AetherEngine/**/*.swift'
  s.resource_bundles = { 'AetherEngineRes' => ['nguon/AetherEngine/Resources/*'] }
  s.vendored_frameworks = 'khung/*.xcframework'
  s.preserve_paths = 'dovi-headers/**/*'
  s.frameworks = 'AVFoundation', 'AVKit', 'CoreMedia', 'CoreVideo', 'VideoToolbox', 'AudioToolbox', 'CoreAudio',
                 'Metal', 'MediaPlayer', 'MediaToolbox', 'MediaAccessibility', 'Vision', 'Accelerate', 'CoreText', 'ImageIO', 'Network'
  s.libraries = 'z', 'bz2', 'iconv', 'c++'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_INCLUDE_PATHS' => '$(inherited) "${PODS_TARGET_SRCROOT}/dovi-headers"',
    'HEADER_SEARCH_PATHS' => '$(inherited) "${PODS_TARGET_SRCROOT}/dovi-headers"'
  }
end
