package app.mujian.phonetv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 暮见 · Android 壳
 * 页面本体是共享的 Web 客户端（assets/www），原生层只做两件事：
 * 1. 提供 HTTP 桥（AndroidBridge.request），避开 WebView 的 CORS 并统一请求头；
 * 2. 视频播放交给 WebView 原生 HLS / hls.js（页面内自动选择）。
 */
public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/www/index.html";
    private WebView web;
    private boolean fullscreen = false;
    // 应用内检查更新：自建下载线程拉取新版本 apk（进度 / 重试可控）→ 经 UpdateProvider 调起系统安装界面
    private File updateApk;
    private volatile boolean updateCancelled = false;
    private Thread updateThread;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        // 手机影视为竖屏，看电视（含 TV 频道界面）可随手机横屏显示；由系统方向感应自动切换
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);

        WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0A1424"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        // 供共享 Web 客户端识别「手机版 + TV 功能」独立包
        String ua = s.getUserAgentString();
        s.setUserAgentString((ua == null ? "" : ua) + " MujianPhoneTV/1.0.10");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    String u = request != null && request.getUrl() != null ? request.getUrl().toString() : null;
                    if (ImageCache.isImage(request, u)) return ImageCache.get(MainActivity.this).serve(u);
                } catch (Throwable t) { /* 任何异常都回退，让 WebView 自己加载 */ }
                return null;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                Log.d("MujianWeb", cm.message() + " @" + cm.lineNumber());
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");

        setContentView(web);
        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(START_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && fullscreen) applyFullscreen(true);
    }

    /** 横屏全屏（沉浸式隐藏状态栏 / 导航栏）开关；页面在横屏进入、回竖屏或退出播放时调用 */
    private void applyFullscreen(boolean on) {
        fullscreen = on;
        Window w = getWindow();
        // 横屏全屏时允许内容铺进刘海 / 挖孔区，避免左右留黑边
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = on
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            w.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            if (on) {
                w.setDecorFitsSystemWindows(false);
                WindowInsetsController c = w.getInsetsController();
                if (c != null) {
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    c.hide(WindowInsets.Type.systemBars());
                }
            } else {
                w.setDecorFitsSystemWindows(true);
                WindowInsetsController c = w.getInsetsController();
                if (c != null) c.show(WindowInsets.Type.systemBars());
            }
        } else {
            View decor = w.getDecorView();
            if (on) {
                decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            } else {
                decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            }
        }
    }

    /** 返回键：先让页面关闭浮层/播放器，没有可关闭的再退出 */
    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(window.M && M.back) ? (M.back() ? '1' : '0') : '0'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (!"\"1\"".equals(value)) {
                    moveTaskToBack(true);
                }
            }
        });
    }

    @Override
    protected void onDestroy() {
        updateCancelled = true;
        if (updateThread != null) { try { updateThread.interrupt(); } catch (Throwable ignored) {} }
        if (web != null) {
            web.removeJavascriptInterface("AndroidBridge");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ---------- 应用内更新（自建下载 apk → 系统安装界面；不依赖 DownloadManager） ----------

    private static String jsQuote(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            switch (ch) {
                case '\\': b.append("\\\\"); break;
                case '\'': b.append("\\'"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case 0x2028: b.append("\\u2028"); break;
                case 0x2029: b.append("\\u2029"); break;
                default:
                    if (ch < 0x20) b.append(String.format("\\u%04x", (int) ch)); else b.append(ch);
            }
        }
        return b.toString();
    }

    private void sendUpdateProgress(int pct, long done, long total) {
        final String js = "window.__mujianUpdateProgress&&window.__mujianUpdateProgress(" + pct + "," + done + "," + total + ")";
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null) web.evaluateJavascript(js, null); }
        });
    }

    private void sendUpdateState(String state, String msg) {
        Log.d("MujianWeb", "upd state " + state + " " + msg);
        final String js = "window.__mujianUpdateState&&window.__mujianUpdateState('" + jsQuote(state) + "','" + jsQuote(msg) + "')";
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null) web.evaluateJavascript(js, null); }
        });
    }

    /** 后台线程下载 apk（临时 .part 文件 → 完成后改名）；失败自动重试最多 3 次；完成后自动调起安装 */
    private void startUpdateDownload(final String url, final File out, final long expectSize) {
        updateCancelled = true;
        if (updateThread != null) { try { updateThread.interrupt(); } catch (Throwable ignored) {} }
        updateCancelled = false;
        final File part = new File(out.getAbsolutePath() + ".part");
        updateThread = new Thread(new Runnable() {
            @Override public void run() {
                Throwable last = null;
                for (int attempt = 0; attempt < 3 && !updateCancelled; attempt++) {
                    HttpURLConnection conn = null;
                    try {
                        if (part.exists()) part.delete();
                        conn = (HttpURLConnection) new URL(url).openConnection();
                        conn.setConnectTimeout(20000);
                        conn.setReadTimeout(30000);
                        conn.setInstanceFollowRedirects(true);
                        conn.setUseCaches(false);
                        conn.setRequestProperty("User-Agent", "MujianPhoneTV/1.0.10");
                        conn.setRequestProperty("Accept", "*/*");
                        conn.setRequestProperty("Accept-Encoding", "identity");
                        int code = conn.getResponseCode();
                        if (code != HttpURLConnection.HTTP_OK && code != HttpURLConnection.HTTP_PARTIAL) {
                            throw new IOException("服务器返回 HTTP " + code);
                        }
                        long total = conn.getContentLengthLong();
                        if (total <= 0) total = expectSize;
                        InputStream is = conn.getInputStream();
                        FileOutputStream fos = new FileOutputStream(part);
                        byte[] buf = new byte[16384];
                        long done = 0;
                        int n, lastPct = -1;
                        long lastReport = 0;
                        while (!updateCancelled && (n = is.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                            done += n;
                            int pct = total > 0 ? (int) Math.min(100, done * 100 / total) : 0;
                            long now = SystemClock.uptimeMillis();
                            if (pct != lastPct && (now - lastReport >= 120 || pct >= 100)) {
                                lastPct = pct; lastReport = now;
                                sendUpdateProgress(pct, done, total);
                            }
                        }
                        try { fos.flush(); fos.close(); } catch (Throwable ignored) {}
                        try { is.close(); } catch (Throwable ignored) {}
                        conn.disconnect();
                        if (updateCancelled) { part.delete(); return; }
                        if (out.exists()) out.delete();
                        if (!part.renameTo(out)) throw new IOException("无法保存安装包");
                        sendUpdateProgress(100, done > 0 ? done : total, total);
                        sendUpdateState("ready", "");
                        installUpdateInternal();
                        return;
                    } catch (Throwable t) {
                        last = t;
                        try { part.delete(); } catch (Throwable ignored) {}
                        if (conn != null) { try { conn.disconnect(); } catch (Throwable ignored) {} }
                        if (attempt < 2 && !updateCancelled) {
                            try { Thread.sleep(1000); } catch (InterruptedException ie) { break; }
                        }
                    }
                }
                if (!updateCancelled) {
                    sendUpdateState("failed", "下载失败：" + (last != null && last.getMessage() != null ? last.getMessage() : "网络异常，请重试"));
                }
            }
        }, "mujian-update");
        updateThread.start();
    }

    /** 调起系统安装界面：未授予「安装未知应用」权限时先跳到授权页 */
    private void installUpdateInternal() {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    if (updateApk == null || !updateApk.exists()) {
                        sendUpdateState("failed", "安装包不存在，请重新下载");
                        return;
                    }
                    if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                        sendUpdateState("permission", "请在系统设置中允许「暮见」安装未知应用，授权后返回点击「继续安装」。");
                        try {
                            Intent st = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                            st.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(st);
                        } catch (Throwable ignored) {}
                        return;
                    }
                    Uri uri = new Uri.Builder().scheme("content").authority(UpdateProvider.AUTHORITY).appendPath(updateApk.getName()).build();
                    Intent it = new Intent(Intent.ACTION_VIEW);
                    it.setDataAndType(uri, "application/vnd.android.package-archive");
                    it.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(it);
                    sendUpdateState("installing", "");
                } catch (Throwable t) {
                    sendUpdateState("failed", "无法打开系统安装界面：" + String.valueOf(t.getMessage()));
                }
            }
        });
    }

    // ---------- JS 桥 ----------

    public class Bridge {
        /**
         * 页面控制屏幕方向：
         *   landscape —— 锁定横屏（全屏播放，允许随传感器翻转上下）
         *   sensor    —— 跟随传感器（仅在播放器打开期间使用，转横屏自动全屏，不受系统自动旋转开关影响）
         *   portrait / 其它 —— 锁定竖屏（应用列表等界面默认，退出播放后恢复）
         */
        @JavascriptInterface
        public void setOrientation(final String mode) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if ("landscape".equals(mode)) {
                        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                    } else if ("sensor".equals(mode)) {
                        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                    } else {
                        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                    }
                }
            });
        }

        /** 页面控制沉浸式全屏（隐藏 / 恢复系统状态栏与导航栏） */
        @JavascriptInterface
        public void setFullscreen(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyFullscreen(on);
                }
            });
        }

        /**
         * 由页面调用：AndroidBridge.request(id, method, url, body)
         * 每个请求独立线程执行，完成后通过 __mujianNativeResult(id, status, base64Text) 回调页面
         */
        @JavascriptInterface
        public void request(final String id, final String method, final String url, final String body) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                int status = 0;
                String b64 = "";
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(18000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setUseCaches(false);
                    boolean post = "POST".equalsIgnoreCase(method);
                    conn.setRequestMethod(post ? "POST" : "GET");
                    conn.setRequestProperty("User-Agent", "Dart/3.1 (dart:io)");
                    conn.setRequestProperty("Accept-Encoding", "identity");
                    conn.setRequestProperty("Accept", "*/*");
                    if (post) {
                        byte[] payload = (body == null ? "" : body).getBytes(StandardCharsets.UTF_8);
                        conn.setDoOutput(true);
                        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                        conn.setFixedLengthStreamingMode(payload.length);
                        OutputStream os = conn.getOutputStream();
                        os.write(payload);
                        os.flush();
                        os.close();
                    }
                    status = conn.getResponseCode();
                    InputStream is = (status >= 200 && status < 400) ? conn.getInputStream() : conn.getErrorStream();
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    if (is != null) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
                        is.close();
                    }
                    b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                } catch (Throwable t) {
                    status = 0;
                    b64 = "";
                } finally {
                    if (conn != null) conn.disconnect();
                }
                final int st = status;
                final String data = b64;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (web == null) return;
                        String js = "window.__mujianNativeResult&&window.__mujianNativeResult('" + id + "'," + st + ",'" + data + "')";
                        web.evaluateJavascript(js, null);
                    }
                });
                }
            }, "mujian-http").start();
        }

        /** 用系统浏览器 / 系统组件打开外部链接 */
        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        String u = url == null ? "" : url.trim();
                        if (!u.startsWith("https://") && !u.startsWith("http://")) return;
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    } catch (Throwable ignored) {}
                }
            });
        }

        /** 应用内下载新版本 apk：AndroidBridge.downloadUpdate(url, fileName, expectSize) */
        @JavascriptInterface
        public void downloadUpdate(final String url, final String fileName, final long expectSize) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        String u = url == null ? "" : url.trim();
                        if (!u.startsWith("https://") && !u.startsWith("http://")) { sendUpdateState("failed", "下载地址无效"); return; }
                        String name = fileName == null ? "" : fileName.replaceAll("[^A-Za-z0-9._-]", "_");
                        if (name.length() == 0) name = "Mujian-update.apk";
                        if (!name.toLowerCase().endsWith(".apk")) name = name + ".apk";
                        File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (dir == null) { sendUpdateState("failed", "无法访问存储目录"); return; }
                        if (!dir.exists()) dir.mkdirs();
                        updateApk = new File(dir, name);
                        sendUpdateState("downloading", "");
                        startUpdateDownload(u, updateApk, expectSize);
                    } catch (Throwable t) {
                        sendUpdateState("failed", "无法开始下载：" + String.valueOf(t.getMessage()));
                    }
                }
            });
        }

        /** 下载完成后（或授权「安装未知应用」返回后）调起系统安装界面：AndroidBridge.installUpdate() */
        @JavascriptInterface
        public void installUpdate() {
            installUpdateInternal();
        }
    }
}
