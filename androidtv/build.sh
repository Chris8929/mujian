#!/bin/zsh
# 幕间 · Android TV 版构建脚本（独立包名 app.mujian.tv；不依赖 Gradle，只用 Android SDK 命令行工具）
# 依赖：JDK 17+、Android SDK（build-tools、platforms/android-34）
# 用法：./build.sh            产物输出到 ../../dist/幕间-<版本>-android-tv.apk
#   密钥：优先从 ../.secrets/appkey.txt 读取 appKey 生成 web/config.js；也可通过环境变量 MUJIAN_APPKEY 传入
#   签名：与手机版共用 ../.secrets/android.keystore（首次运行自动生成，不进仓库）
set -euo pipefail

ROOT="${0:A:h}"
REPO="${ROOT:h}"
VERSION="2.3.10"
VERSION_CODE=17
DIST="$REPO/../dist"
OUT_APK="$DIST/幕间-$VERSION-android-tv.apk"

SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
BT="$SDK/build-tools/35.0.0"
PLATFORM_JAR="$SDK/platforms/android-34/android.jar"
[ -d "$BT" ] || BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
[ -f "$PLATFORM_JAR" ] || PLATFORM_JAR="$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar"
echo "build-tools: $BT"
echo "android.jar: $PLATFORM_JAR"

# ---- 1. 准备 appKey（只落在本地，不入库）----
KEY="${MUJIAN_APPKEY:-}"
if [ -z "$KEY" ] && [ -f "$REPO/.secrets/appkey.txt" ]; then KEY="$(tr -d '[:space:]' < "$REPO/.secrets/appkey.txt")"; fi
if [ -z "$KEY" ]; then echo "缺少 appKey：请把 appKey 写入 $REPO/.secrets/appkey.txt 或设置 MUJIAN_APPKEY" >&2; exit 1; fi

# ---- 2. 组装构建目录（共用 ../web 作为界面本体，含 tv.js / tv.css）----
BUILD="$ROOT/build"
rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/gen" "$BUILD/assets/www" "$BUILD/res-compiled"
cp -R "$REPO/web/." "$BUILD/assets/www/"
rm -f "$BUILD/assets/www/config.example.js"
printf 'window.MUJIAN_CONFIG = { appKey: "%s" };\n' "$KEY" > "$BUILD/assets/www/config.js"

# ---- 3. 资源编译与链接（生成 R.java 与基础 APK）----
"$BT/aapt2" compile --dir "$ROOT/res" -o "$BUILD/res-compiled/res.zip"
"$BT/aapt2" link \
  -o "$BUILD/base.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -R "$BUILD/res-compiled/res.zip" \
  -A "$BUILD/assets" \
  --java "$BUILD/gen" \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION" \
  --auto-add-overlay

# ---- 4. 编译 Java 并转 dex ----
find "$ROOT/src" "$BUILD/gen" -name "*.java" > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$PLATFORM_JAR" -d "$BUILD/classes" @"$BUILD/sources.txt"
"$BT/d8" --release --lib "$PLATFORM_JAR" --min-api 24 --output "$BUILD/dex" $(find "$BUILD/classes" -name "*.class")

# ---- 5. 合并 dex、对齐、签名 ----
cp "$BUILD/base.apk" "$BUILD/unsigned.apk"
( cd "$BUILD/dex" && zip -q -X "$BUILD/unsigned.apk" classes.dex )
"$BT/zipalign" -f -p 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

KS="$REPO/.secrets/android.keystore"
KS_PASS_FILE="$REPO/.secrets/android.pass"
if [ ! -f "$KS" ]; then
  mkdir -p "$REPO/.secrets"
  echo "mujian-$(date +%s)" > "$KS_PASS_FILE"
  keytool -genkeypair -keystore "$KS" -alias mujian -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$(cat "$KS_PASS_FILE")" -keypass "$(cat "$KS_PASS_FILE")" \
    -dname "CN=MuJian, OU=Personal, O=MuJian, C=CN" >/dev/null 2>&1
  echo "已生成自用签名证书：$KS"
fi
mkdir -p "$DIST"
KS_PASS="$(tr -d '\r\n' < "$KS_PASS_FILE")"
"$BT/apksigner" sign --ks "$KS" --ks-key-alias mujian \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out "$OUT_APK" "$BUILD/aligned.apk"
"$BT/apksigner" verify --print-certs "$OUT_APK" | head -3
rm -f "$OUT_APK.idsig"
echo "built: $OUT_APK ($(du -h "$OUT_APK" | cut -f1))"
