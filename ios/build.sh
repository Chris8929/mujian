#!/bin/zsh
# 暮见 · iOS 版构建脚本（iPhone / iPad 通用；UIKit + WKWebView 壳，无 Xcode 工程、无第三方依赖）
# 页面本体是共享 Web 客户端（../web，与 Android 手机版同一套「无详情页、直通播放」精简界面），
# 原生层只做三件事：本地资源协议、HTTP 桥（mujianIOS.request，绕开 CORS）、原生 HLS 播放（WKWebView / AVPlayer）。
#
# 用法：
#   ./build.sh           同时构建模拟器版与真机未签名版
#   ./build.sh sim       只构建模拟器版（Apple Silicon Mac 的 iOS 模拟器，arm64）
#   ./build.sh device    只构建真机未签名版（arm64，输出未签名 .ipa，可用 AltStore / Sideloadly 自签安装，或在 Xcode 里配好签名后安装）
# 说明：源码不含 appKey；构建时从 ../.secrets/appkey.txt（或环境变量 MUJIAN_APPKEY）读取并生成 web/config.js 打进包内
set -euo pipefail

ROOT="${0:A:h}"
REPO="${ROOT:h}"
VERSION="2.2.1"
BUILD_NUM="6"
BID="app.mujian.ios"
EXE="MuJianIOS"
DIST="$REPO/../dist"
MODE="${1:-all}"

KEY="${MUJIAN_APPKEY:-}"
if [ -z "$KEY" ] && [ -f "$REPO/.secrets/appkey.txt" ]; then KEY="$(tr -d '[:space:]' < "$REPO/.secrets/appkey.txt")"; fi
if [ -z "$KEY" ]; then echo "缺少 appKey：请把 appKey 写入 $REPO/.secrets/appkey.txt 或设置 MUJIAN_APPKEY" >&2; exit 1; fi

PB=/usr/libexec/PlistBuddy
mkdir -p "$DIST"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# ---- 公共：组装 App 包（$1=编译产物二进制 $2=目标 App 路径 $3=platform(iphonesimulator|iphoneos)）----
assemble() {
  local bin="$1" app="$2" platform="$3"
  rm -rf "$app"
  mkdir -p "$app/www"
  cp "$bin" "$app/$EXE"
  cp "$ROOT/Resources/Info.plist" "$app/Info.plist"
  $PB -c "Set :CFBundleShortVersionString $VERSION" \
      -c "Set :CFBundleVersion $BUILD_NUM" \
      -c "Set :CFBundleIdentifier $BID" \
      "$app/Info.plist" >/dev/null
  # 共享 Web 客户端 + 本地生成的 config.js（appKey 不进仓库）
  cp -R "$REPO/web/." "$app/www/"
  rm -f "$app/www/config.example.js"
  printf 'window.MUJIAN_CONFIG = { appKey: "%s" };\n' "$KEY" > "$app/www/config.js"
  # 图标与启动背景色（Assets.car）
  xcrun actool "$ROOT/Resources/Assets.xcassets" \
    --compile "$app" --platform "$platform" --minimum-deployment-target 15.0 \
    --app-icon AppIcon --output-partial-info-plist "$TMP/actool-$platform.plist" >/dev/null
  $PB -c "Merge $TMP/actool-$platform.plist" "$app/Info.plist" >/dev/null 2>&1 || true
  printf 'APPL????' > "$app/PkgInfo"
}

# ---- 1. 模拟器版 ----
build_sim() {
  local sdk; sdk="$(xcrun --sdk iphonesimulator --show-sdk-path)"
  echo "simulator sdk: $sdk"
  swiftc -O -disable-sandbox -parse-as-library -swift-version 5 -sdk "$sdk" -target arm64-apple-ios15.0-simulator \
    -framework UIKit -framework WebKit -framework CryptoKit \
    "$ROOT"/Sources/*.swift -o "$TMP/$EXE"
  local app="$TMP/暮见.app"
  assemble "$TMP/$EXE" "$app" iphonesimulator
  codesign --force --sign - --timestamp=none "$app" >/dev/null
  rm -rf "$DIST/暮见.app"
  cp -R "$app" "$DIST/暮见.app"
  local out="$DIST/暮见-$VERSION-ios-simulator.zip"
  rm -f "$out"
  ( cd "$TMP" && ditto -c -k --keepParent "暮见.app" "$out" )
  echo "built(sim): $DIST/暮见.app -> $out"
}

# ---- 2. 真机未签名版（arm64）----
build_device() {
  local sdk; sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
  echo "device sdk: $sdk"
  swiftc -O -disable-sandbox -parse-as-library -swift-version 5 -sdk "$sdk" -target arm64-apple-ios15.0 \
    -framework UIKit -framework WebKit -framework CryptoKit \
    "$ROOT"/Sources/*.swift -o "$TMP/$EXE"
  local pay="$TMP/Payload"
  mkdir -p "$pay"
  assemble "$TMP/$EXE" "$pay/暮见.app" iphoneos
  local out="$DIST/暮见-$VERSION-ios-unsigned.ipa"
  rm -f "$out"
  ( cd "$TMP" && zip -q -r -y "$out" Payload )
  echo "built(device): $out（未签名，需自签后安装）"
}

case "$MODE" in
  sim) build_sim ;;
  device) build_device ;;
  all) build_sim; build_device ;;
  *) echo "用法: ./build.sh [sim|device|all]" >&2; exit 2 ;;
esac
