Pod::Spec.new do |s|
  s.name           = 'EarlybirdAlarm'
  s.version        = '1.0.0'
  s.summary        = 'AlarmKit bridge for Earlybird'
  s.description    = 'Schedules full-screen system alarms with AlarmKit on iOS 26 and later.'
  s.license        = 'MIT'
  s.author         = 'Earlybird'
  s.homepage       = 'https://github.com/LowKi-07/earlybird'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # AlarmKit only exists on iOS 26+: link it weakly so the app still starts on older iOS.
  s.weak_frameworks = 'AlarmKit'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
