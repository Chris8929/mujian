#!/bin/zsh
# 幕间 · macOS 原生版构建脚本（SwiftUI，无 Xcode 工程、无第三方依赖）
# 用法：cd macos && ./build.sh
# 说明：源码不含 appKey；构建时从 ../.secrets/appkey.txt（或环境变量 MUJIAN_APPKEY）读取并注入产物 Info.plist
set -euo pipefail
ROOT="${0:A:h}"
DIST="$ROOT/../dist"
APP="$DIST/幕间.app"
VERSION="2.1.1"

KEY="${MUJIAN_APPKEY:-}"
if [ -z "$KEY" ] && [ -f "$ROOT/../.secrets/appkey.txt" ]; then KEY="$(tr -d '[:space:]' < "$ROOT/../.secrets/appkey.txt")"; fi
if [ -z "$KEY" ]; then echo "缺少 appKey：请写入 .secrets/appkey.txt 或设置 MUJIAN_APPKEY" >&2; exit 1; fi

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$DIST"

swiftc -O -disable-sandbox -parse-as-library -swift-version 5 -target arm64-apple-macos13.0 \
  -framework SwiftUI -framework AppKit -framework AVKit -framework AVFoundation -framework CryptoKit \
  "$ROOT"/Sources/*.swift -o "$APP/Contents/MacOS/MuJian"

cp "$ROOT/Resources/Info.plist" "$APP/Contents/Info.plist"
cp "$ROOT/Resources/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
cp "$ROOT/Resources/Logo.png" "$APP/Contents/Resources/Logo.png"
/usr/libexec/PlistBuddy -c "Add :MujianAppKey string $KEY" "$APP/Contents/Info.plist"
printf 'APPL????' > "$APP/Contents/PkgInfo"

codesign --force --sign - --timestamp=none "$APP"
OUT="$DIST/幕间-$VERSION-macOS-arm64.zip"
rm -f "$OUT"
ditto -c -k --keepParent "$APP" "$OUT"
echo "built: $APP"
