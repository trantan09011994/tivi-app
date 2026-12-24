#!/bin/bash
# build.sh <1|2|3|cu|gia-lap> <thư mục .app>
# 1: quyền giống TrollSpeed (đã chạy thật trên iOS 15), mã app đúng tên. 2: như 1, bỏ platform-application.
# 3: để đối chứng, không ký, không kèm phần chờ. cu: đóng gói như bản 1.0 bị văng, chỉ để soi trên máy build.
set -e
V=$1 APP=$2 D=$(cd "$(dirname "$0")" && pwd)
[ "$V" = gia-lap ] && SDK=iphonesimulator T=x86_64-apple-ios15.0-simulator || { SDK=iphoneos T=arm64-apple-ios15.0; }
mkdir -p "$APP"
cp "$D/Info.plist" "$APP/"
[ "$SDK" = iphoneos ] || plutil -replace CFBundleSupportedPlatforms -json '["iPhoneSimulator"]' "$APP/Info.plist"
plutil -replace CFBundleShortVersionString -string "1.1" "$APP/Info.plist"
plutil -replace CFBundleVersion -string "11$([[ $V = [123] ]] && echo "$V" || echo 0)" "$APP/Info.plist"
sips -z 120 120 "$D/../../assets/icon.png" --out "$APP/Icon60x60@2x.png" > /dev/null
CC="xcrun -sdk $SDK clang -target $T -fobjc-arc -O2 -Wall"
$CC -DBUILD="\"${GITHUB_SHA:0:7}-$V\"" -DTHU="\"$V\"" -framework UIKit -framework Foundation -framework AVFoundation -framework QuartzCore -framework CoreMedia "$D/main.m" -o "$APP/BatPC"
[ "$V" = 3 ] || $CC -framework Foundation "$D/../batpcd.m" -o "$APP/batpcd"
case $V in
  1|2) codesign --remove-signature "$APP/BatPC" 2>/dev/null || true; codesign --remove-signature "$APP/batpcd" 2>/dev/null || true
       ldid -S"$D/../batpcd.entitlements" "$APP/batpcd"; ldid -S"$D/thu$V.entitlements" "$APP/BatPC";;
  3) codesign --remove-signature "$APP/BatPC" 2>/dev/null || true;;
  cu) codesign -f -s - --entitlements "$D/../batpcd.entitlements" "$APP/batpcd"
      codesign -f -s - --entitlements "$D/ban-1.0.entitlements" --generate-entitlement-der "$APP";;
  *) codesign -f -s - "$APP/batpcd"; codesign -f -s - "$APP";;
esac
