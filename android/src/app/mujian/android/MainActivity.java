package app.mujian.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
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
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 幕间 · Android 壳
 * 页面本体是共享的 Web 客户端（assets/www），原生层只做两件事：
 * 1. 提供 HTTP 桥（AndroidBridge.request），避开 WebView 的 CORS 并统一请求头；
 * 2. 视频播放交给 WebView 原生 HLS / hls.js（页面内自动选择）。
 */
public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/www/index.html";
    private WebView web;
    private boolean fullscreen = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        // 应用界面默认锁定竖屏，不随陀螺仪转动；播放器打开期间才通过 Bridge.setOrientation 放开
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);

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

        web.setWebViewClient(new WebViewClient());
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
        if (web != null) {
            web.removeJavascriptInterface("AndroidBridge");
            web.destroy();
            web = null;
        }
        super.onDestroy();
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
    }
}
