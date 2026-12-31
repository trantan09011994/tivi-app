#!/bin/bash
# build.sh <may|gia-lap> <thư mục .app>
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd) APP=$2 W=${RUNNER_TEMP:-/tmp}/webrtc
if [ "$1" = gia-lap ]; then SDK=iphonesimulator T=$(uname -m)-apple-ios15.0-simulator F=ios-x86_64_arm64-simulator; else SDK=iphoneos T=arm64-apple-ios15.0 F=ios-arm64; fi
if [ ! -d "$W" ]; then
  mkdir -p "$W"
  curl -fsSL --retry 3 -o "$W/w.zip" https://github.com/stasel/WebRTC/releases/download/159.0.0/WebRTC-M159.xcframework.zip
  echo "34c3be7fbb40818e1f56215d58998811771692c8324d4583a1237ecc6fbaffa7  $W/w.zip" | shasum -a 256 -c -
  unzip -q "$W/w.zip" -d "$W"
fi
F="$W/WebRTC.xcframework/$F"
mkdir -p "$APP/Frameworks"
cp "$D/Info.plist" "$D/web/xem.html" "$APP/"
[ $SDK = iphoneos ] || plutil -replace CFBundleSupportedPlatforms -json '["iPhoneSimulator"]' "$APP/Info.plist"
[ $SDK = iphoneos ] || plutil -insert NSAppTransportSecurity -json '{"NSAllowsLocalNetworking":true}' "$APP/Info.plist"
sips -z 120 120 "$D/icon.png" --out "$APP/Icon60x60@2x.png" > /dev/null
xcrun -sdk $SDK swiftc -target "$T" -swift-version 5 -parse-as-library -O -wmo -module-name Camera6s -F "$F" -framework WebRTC \
  -Xlinker -rpath -Xlinker @executable_path/Frameworks "$D"/*.swift -o "$APP/Camera6s"
xcrun -sdk $SDK clang -target "$T" -fobjc-arc -Os -Wall -Wno-unused-parameter -framework Foundation "$D/../canh/canh.m" -o "$APP/canh"
cp -R "$F/WebRTC.framework" "$APP/Frameworks/"
rm -rf "$APP/Frameworks/WebRTC.framework/Headers" "$APP/Frameworks/WebRTC.framework/Modules"
[ $SDK = iphoneos ] || { codesign -f -s - "$APP/Frameworks/WebRTC.framework"; codesign -f -s - "$APP/canh"; codesign -f -s - "$APP"; }
