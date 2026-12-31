#!/bin/zsh
# 暮见 · Windows 版打包脚本（在 macOS / Linux 上也能出包：Electron 官方 win32-x64 预编译包 + 纯 JS 改 PE 资源）
# 用法：cd windows && ./build.sh
#   - appKey：读 ../.secrets/appkey.txt 或环境变量 MUJIAN_APPKEY，只注入产物里的 web/config.js，不入库
#   - Electron 版本取自 package.json 的 devDependencies.electron
set -euo pipefail
ROOT="${0:A:h}"
REPO="${ROOT:h}"
VERSION="2.2.5"
EL_VERSION="37.10.3"
DIST="$REPO/../dist"
OUT_ZIP="$DIST/暮见-$VERSION-windows-x64.zip"
CACHE="${TMPDIR:-/tmp}/mujian-electron-cache"
mkdir -p "$CACHE" "$DIST"

KEY="${MUJIAN_APPKEY:-}"
if [ -z "$KEY" ] && [ -f "$REPO/.secrets/appkey.txt" ]; then KEY="$(tr -d '[:space:]' < "$REPO/.secrets/appkey.txt")"; fi
if [ -z "$KEY" ]; then echo "缺少 appKey：请写入 .secrets/appkey.txt 或设置 MUJIAN_APPKEY" >&2; exit 1; fi

ZIP="$CACHE/electron-v$EL_VERSION-win32-x64.zip"
if [ ! -f "$ZIP" ]; then
  echo "下载 Electron v$EL_VERSION win32-x64 …"
  curl -L --retry 2 -o "$ZIP" "https://github.com/electron/electron/releases/download/v$EL_VERSION/electron-v$EL_VERSION-win32-x64.zip"
fi

WORK="$ROOT/.build-win"
rm -rf "$WORK"; mkdir -p "$WORK/app"
ditto -x -k "$ZIP" "$WORK/app"
mv "$WORK/app/electron.exe" "$WORK/app/暮见.exe"
rm -f "$WORK/app/resources/default_app.asar"
# 只保留需要的语言包，减小体积
find "$WORK/app/locales" -type f ! -name "zh-CN.pak" ! -name "zh-TW.pak" ! -name "en-US.pak" -delete

mkdir -p "$WORK/app/resources/app/web"
cp "$ROOT/main.js" "$ROOT/preload.js" "$ROOT/package.json" "$WORK/app/resources/app/"
cp -R "$REPO/web/." "$WORK/app/resources/app/web/"
rm -f "$WORK/app/resources/app/web/config.example.js"
printf 'window.MUJIAN_CONFIG = { appKey: "%s" };\n' "$KEY" > "$WORK/app/resources/app/web/config.js"

# 改 exe 图标与版本信息（resedit，纯 JS，不需要 Wine）
if [ ! -d "$ROOT/.build-tools/node_modules/resedit" ]; then
  # 显式写 package.json：npm init -y 在 . 开头的目录里会因包名非法静默失败，装到上层 node_modules
  mkdir -p "$ROOT/.build-tools"
  printf '{"name":"mujian-build-tools","private":true}\n' > "$ROOT/.build-tools/package.json"
  ( cd "$ROOT/.build-tools" && npm install resedit@2 --no-audit --no-fund )
fi
cp "$ROOT/tools/patch-exe.mjs" "$ROOT/.build-tools/patch-exe.mjs"
( cd "$ROOT/.build-tools" && node patch-exe.mjs "$WORK/app/暮见.exe" "$ROOT/icon.ico" )

# 用 Python zipfile 打包：UTF-8 文件名标志 + 不夹带 macOS 的 ._ 资源文件
python3 - "$WORK" "$OUT_ZIP" <<'PY'
import os, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
if os.path.exists(out): os.remove(out)
zf = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6)
for dp, dn, fn in os.walk(root):
    rel = os.path.relpath(dp, root)
    if rel != '.': zf.writestr(rel.replace(os.sep, '/') + '/', b'')
    for f in fn:
        if f.startswith('._'): continue
        p = os.path.join(dp, f)
        zi = zipfile.ZipInfo.from_file(p, os.path.relpath(p, root))
        zi.compress_type = zipfile.ZIP_DEFLATED
        with open(p, 'rb') as fh: zf.writestr(zi, fh.read())
zf.close()
print('zip:', out, os.path.getsize(out))
PY
echo "built: $OUT_ZIP"
