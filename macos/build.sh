#!/bin/zsh
# 暮见 · macOS 原生版构建脚本（SwiftUI，无 Xcode 工程、无第三方依赖）
# 用法：cd macos && ./build.sh
# 说明：源码不含 appKey；构建时从 ../.secrets/appkey.txt（或环境变量 MUJIAN_APPKEY）读取并注入产物 Info.plist
# 同一套源码编译一次，组装三个同号变体：
#   暮见.app / 暮见-2.7.1-macOS-arm64.zip              （小窗版：播放时缩成小窗边播边逛）
#   暮见·侧栏版.app / 暮见-侧栏版-2.7.1-macOS-arm64.zip （侧栏版：左侧播放 + 右侧「边看边找」，同屏常驻）
#   暮见·侧栏TV版.app / 暮见-侧栏TV版-2.7.1-macOS-arm64.zip （侧栏版 + 电视直播：左侧导航「搜索」与「我的」之间多「电视」）
set -euo pipefail
ROOT="${0:A:h}"
DIST="$ROOT/../dist"
VERSION="2.7.1"
BUILD_NUM="14"

KEY="${MUJIAN_APPKEY:-}"
if [ -z "$KEY" ] && [ -f "$ROOT/../.secrets/appkey.txt" ]; then KEY="$(tr -d '[:space:]' < "$ROOT/../.secrets/appkey.txt")"; fi
if [ -z "$KEY" ]; then echo "缺少 appKey：请写入 .secrets/appkey.txt 或设置 MUJIAN_APPKEY" >&2; exit 1; fi

PB=/usr/libexec/PlistBuddy
mkdir -p "$DIST"
BUILDTMP="$(mktemp -d)"
TMPBIN="$BUILDTMP/MuJian"
trap 'rm -rf "$BUILDTMP"' EXIT

swiftc -O -disable-sandbox -parse-as-library -swift-version 5 -target arm64-apple-macos13.0 \
  -framework SwiftUI -framework AppKit -framework AVKit -framework AVFoundation -framework CryptoKit \
  "$ROOT"/Sources/*.swift -o "$TMPBIN"

assemble() {
  local app="$1" exe="$2" variant="$3" display="$4" bid="$5" withtv="${6:-0}"
  rm -rf "$app"
  mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
  cp "$TMPBIN" "$app/Contents/MacOS/$exe"
  cp "$ROOT/Resources/Info.plist" "$app/Contents/Info.plist"
  cp "$ROOT/Resources/AppIcon.icns" "$app/Contents/Resources/AppIcon.icns"
  cp "$ROOT/Resources/Logo.png" "$app/Contents/Resources/Logo.png"
  if [ "$withtv" = "1" ]; then
    mkdir -p "$app/Contents/Resources/tvlogo"
    cp "$ROOT"/../web/assets/tvlogo/*.png "$app/Contents/Resources/tvlogo/"
  fi
  $PB -c "Set :CFBundleExecutable $exe" \
      -c "Set :CFBundleDisplayName $display" \
      -c "Set :CFBundleName $display" \
      -c "Set :CFBundleIdentifier $bid" \
      -c "Set :CFBundleShortVersionString $VERSION" \
      -c "Set :CFBundleVersion $BUILD_NUM" \
      -c "Set :MujianVariant $variant" \
      -c "Add :MujianAppKey string $KEY" \
      "$app/Contents/Info.plist"
  printf 'APPL????' > "$app/Contents/PkgInfo"
  codesign --force --sign - --timestamp=none "$app"
}

# 1) 主版本：暮见（小窗版）
APP1="$DIST/暮见.app"
assemble "$APP1" "MuJian" "mini" "暮见" "app.mujian.mac"
# 2) 同号变体：暮见·侧栏版（独立 bundle id，可与主版本同时安装）
APP2="$DIST/暮见·侧栏版.app"
assemble "$APP2" "MuJianSidebar" "sidebar" "暮见·侧栏版" "app.mujian.mac.sidebar"
# 3) 同号变体：暮见·侧栏TV版（侧栏版 + 电视直播，独立 bundle id，可与主版本 / 侧栏版同时安装）
APP3="$DIST/暮见·侧栏TV版.app"
assemble "$APP3" "MuJianSidebarTV" "sidebar-tv" "暮见·侧栏TV版" "app.mujian.mac.sidebartv" 1

pack() {
  local app="$1" out="$2"
  rm -f "$out"
  ditto -c -k --keepParent "$app" "$out"
  echo "built: $app -> $out"
}
pack "$APP1" "$DIST/暮见-$VERSION-macOS-arm64.zip"
pack "$APP2" "$DIST/暮见-侧栏版-$VERSION-macOS-arm64.zip"
pack "$APP3" "$DIST/暮见-侧栏TV版-$VERSION-macOS-arm64.zip"
