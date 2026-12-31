#!/bin/bash
# build.sh <may|gia-lap> <thư mục .app>
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd) APP=$2 O=$(mktemp -d)
if [ "$1" = gia-lap ]; then SDK=iphonesimulator T=$(uname -m)-apple-ios15.0-simulator; else SDK=iphoneos T=arm64-apple-ios15.0; fi
mkdir -p "$APP"; cp "$D/Info.plist" "$D/danh-muc.json" "$APP/"
[ $SDK = iphoneos ] || plutil -replace CFBundleSupportedPlatforms -json '["iPhoneSimulator"]' "$APP/Info.plist"
sips -z 120 120 "$D/icon.png" --out "$APP/Icon60x60@2x.png" > /dev/null
xcrun -sdk $SDK clang -target "$T" -Os -fobjc-arc -Wall -Wno-unused-function -framework Foundation "$D/goc.m" -o "$APP/goc"
xcrun -sdk $SDK clang -target "$T" -Os -c "$D/cau.c" -o "$O/cau.o"
xcrun -sdk $SDK swiftc -target "$T" -swift-version 5 -parse-as-library -O -wmo -module-name DonMay6s -import-objc-header "$D/cau.h" "$D"/*.swift "$O/cau.o" -o "$APP/DonMay6s"
[ $SDK = iphoneos ] || { codesign -f -s - "$APP/goc"; codesign -f -s - "$APP"; }
