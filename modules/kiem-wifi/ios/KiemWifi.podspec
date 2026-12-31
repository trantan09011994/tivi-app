Pod::Spec.new do |s|
  s.name           = 'KiemWifi'
  s.version        = '1.0.0'
  s.summary        = 'Wi-Fi safety checks bound to a chosen interface'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'xem-tivi'
  s.homepage       = 'https://github.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
  s.frameworks = 'Network', 'Security', 'CFNetwork'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
