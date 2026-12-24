#!/bin/bash
# build.sh <iphoneos|iphonesimulator> <thư mục .app>
set -e
SDK=$1 APP=$2 D=$(cd "$(dirname "$0")" && pwd)
[ "$SDK" = iphoneos ] && T=arm64-apple-ios15.0 || T=x86_64-apple-ios15.0-simulator
mkdir -p "$APP"
cp "$D/Info.plist" "$APP/"
[ "$SDK" = iphoneos ] || plutil -replace CFBundleSupportedPlatforms -json '["iPhoneSimulator"]' "$APP/Info.plist"
sips -z 120 120 "$D/../../assets/icon.png" --out "$APP/Icon60x60@2x.png" > /dev/null
CC="xcrun -sdk $SDK clang -target $T -fobjc-arc -O2 -Wall"
$CC -DBUILD="\"${GITHUB_SHA:0:7}\"" -framework UIKit -framework Foundation -framework AVFoundation -framework QuartzCore -framework CoreMedia "$D/main.m" -o "$APP/BatPC"
$CC -framework Foundation "$D/../batpcd.m" -o "$APP/batpcd"
if [ "$SDK" = iphoneos ]; then
  codesign -f -s - --entitlements "$D/../batpcd.entitlements" "$APP/batpcd"
  codesign -f -s - --entitlements "$D/../app.entitlements" --generate-entitlement-der "$APP"
  codesign -d --entitlements - "$APP"
else
  codesign -f -s - "$APP/batpcd"; codesign -f -s - "$APP"
fi
