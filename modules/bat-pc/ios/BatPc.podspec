Pod::Spec.new do |s|
  s.name           = 'BatPc'
  s.version        = '1.0.0'
  s.summary        = 'Ghep va chay phan cho lenh Bat PC'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'xem-tivi'
  s.homepage       = 'https://github.com'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
