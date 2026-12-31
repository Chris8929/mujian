package app.mujian.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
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
import android.view.inputmethod.InputMethodManager;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 暮见 · Android TV 壳（app.mujian.tv）
 *
 * 与手机版（app.mujian.android）共用同一套 Web 客户端（assets/www），区别：
 * 1. UA 追加 "MujianTV/<版本>"，页面里的 web/tv.js 据此启用遥控器焦点导航与十尺样式；
 * 2. 拦截遥控器方向键 / 确定键 / 菜单键 / 频道键 / 媒体键，转成 window.__mujianRemote('up'|'down'|'left'|'right'|'ok'|'menu'|'play'|'pause'|'playpause'|'cancel')；
 * 3. 输入框聚焦时由页面通知原生「按键直通」，方向键交还给输入法；返回键先退出输入态，再走 M.back()；
 * 4. 全屏沉浸（隐藏系统栏），横屏。
 */
public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/www/index.html";
    private static final String TV_VERSION = "2.7.8";
    private static final int REQ_PICK_FILE = 4242;
    private WebView web;
    private volatile boolean keyPassthrough = false; // true = 输入中，方向键交还 WebView / 输入法
    private volatile boolean longOkMode = false;     // 焦点在 TV 频道卡片上时，OK 长按=收藏、短按=播放
    private final Handler keyHandler = new Handler(Looper.getMainLooper());
    private Runnable longOkRunnable = null;
    private boolean longOkFired = false;
    private String pendingPickId = "";
    private final Handler imeHandler = new Handler(Looper.getMainLooper());
    private boolean imeSeen = false;                 // 本轮编辑是否真正见到过输入法弹出
    private long imeWaitStart = 0L;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);

        WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#05070B"));
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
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
        String ua = s.getUserAgentString();
        if (ua == null) ua = "";
        if (ua.indexOf("MujianTV") < 0) s.setUserAgentString(ua + " MujianTV/" + TV_VERSION);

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
        hideSystemBars();
        web.requestFocus();
        // 每次启动（含进程被回收后重建）都从首页开始
        web.loadUrl(START_URL);
    }

    /** 收起输入法并解除按键直通（页面侧 editing 状态由 JS 负责重置） */
    private void resetImeState() {
        if (keyPassthrough) {
            try {
                InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (imm != null && web != null) imm.hideSoftInputFromWindow(web.getWindowToken(), 0);
            } catch (Throwable t) { /* ignore */ }
            keyPassthrough = false;
        }
        imeHandler.removeCallbacks(imePoll);
        imeSeen = false;
    }

    @Override
    protected void onPause() {
        // 编辑态期间退到后台（HOME 等）：收起输入法、解除直通，回来时 JS 会重置焦点，
        // 避免个别机型（实测电视盒子强制停止后）残留的软键盘继续吞掉遥控器按键
        resetImeState();
        keyHandler.removeCallbacks(longOkRunnable);
        longOkMode = false;
        super.onPause();
    }

    /** 从桌面图标再次进入（singleTask 复用实例）时也回到首页 */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        resetImeState();
        if (web != null) {
            web.evaluateJavascript("window.M&&M.go&&M.go('home');window.__mujianResetFocus&&window.__mujianResetFocus();", null);
        }
    }

    private void hideSystemBars() {
        if (web == null) return;
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** 遥控器按键 → 页面导航 */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int kc = e.getKeyCode();
        String act = null;
        String arg = null;
        switch (kc) {
            case KeyEvent.KEYCODE_DPAD_UP: act = "up"; break;
            case KeyEvent.KEYCODE_DPAD_DOWN: act = "down"; break;
            case KeyEvent.KEYCODE_DPAD_LEFT: act = "left"; break;
            case KeyEvent.KEYCODE_DPAD_RIGHT: act = "right"; break;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER: act = "ok"; break;
            case KeyEvent.KEYCODE_MENU: act = "menu"; break;
            case KeyEvent.KEYCODE_CHANNEL_UP: act = "up"; break;
            case KeyEvent.KEYCODE_CHANNEL_DOWN: act = "down"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: act = "playpause"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY: act = "play"; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: act = "pause"; break;
            case KeyEvent.KEYCODE_HEADSETHOOK: act = "playpause"; break;
            default: break;
        }
        if (kc >= KeyEvent.KEYCODE_0 && kc <= KeyEvent.KEYCODE_9) {
            act = "digit"; arg = String.valueOf(kc - KeyEvent.KEYCODE_0);
        } else if (kc >= KeyEvent.KEYCODE_NUMPAD_0 && kc <= KeyEvent.KEYCODE_NUMPAD_9) {
            act = "digit"; arg = String.valueOf(kc - KeyEvent.KEYCODE_NUMPAD_0);
        }
        if (web == null) return super.dispatchKeyEvent(e);
        if ("ok".equals(act)) {
            if (keyPassthrough) return super.dispatchKeyEvent(e);
            if (e.getAction() == KeyEvent.ACTION_DOWN) {
                if (longOkMode) {
                    // 频道卡片：短按确定播放，长按 380ms 收藏 / 取消收藏（适配不同遥控器长按阈值）
                    longOkFired = false;
                    keyHandler.removeCallbacks(longOkRunnable);
                    longOkRunnable = new Runnable() {
                        @Override public void run() {
                            longOkFired = true;
                            if (web != null) web.evaluateJavascript("window.__mujianRemote&&window.__mujianRemote('longok')", null);
                        }
                    };
                    keyHandler.postDelayed(longOkRunnable, 380);
                } else {
                    web.evaluateJavascript("window.__mujianRemote&&window.__mujianRemote('ok')", null);
                }
            } else if (e.getAction() == KeyEvent.ACTION_UP) {
                keyHandler.removeCallbacks(longOkRunnable);
                if (longOkMode && !longOkFired) {
                    web.evaluateJavascript("window.__mujianRemote&&window.__mujianRemote('ok')", null);
                }
            }
            return true;
        }
        if (act != null) {
            if (keyPassthrough) return super.dispatchKeyEvent(e);
            if (e.getAction() == KeyEvent.ACTION_DOWN) {
                String js = arg == null
                    ? "window.__mujianRemote&&window.__mujianRemote('" + act + "')"
                    : "window.__mujianRemote&&window.__mujianRemote('" + act + "','" + arg + "')";
                web.evaluateJavascript(js, null);
            }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        hideSystemBars();
    }

    /** 选择本地文件（M3U 或备份 JSON），内容以 base64 回传页面 */
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_PICK_FILE || web == null) return;
        String b64 = "";
        if (resultCode == RESULT_OK && data != null && data.getData() != null) {
            try {
                InputStream is = getContentResolver().openInputStream(data.getData());
                if (is != null) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int n, total = 0;
                    while ((n = is.read(buf)) > 0) {
                        total += n;
                        if (total > 2 * 1024 * 1024) break;
                        bos.write(buf, 0, n);
                    }
                    is.close();
                    if (total <= 2 * 1024 * 1024) b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                }
            } catch (Throwable t) { b64 = ""; }
        }
        final String id = pendingPickId;
        pendingPickId = "";
        web.evaluateJavascript("window.__mujianFileResult&&window.__mujianFileResult('" + id + "','" + b64 + "')", null);
    }

    /** 返回键：输入中先退出输入；再让页面关闭播放器/详情/专题；都没有才退到后台 */
    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        if (keyPassthrough) {
            web.evaluateJavascript("window.__mujianRemote&&window.__mujianRemote('cancel')", null);
            return;
        }
        web.evaluateJavascript("(window.M && M.back) ? (M.back() ? '1' : '0') : '0'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (!"\"1\"".equals(value)) {
                    moveTaskToBack(true);
                }
            }
        });
    }

    // ---------- 输入法收起监测 ----------
    // Android 上输入法可见时返回键会被输入法自己吃掉，页面收不到「退出编辑」的时机；
    // 这里轮询输入法可见性，一旦从可见变为隐藏（或本机根本没有输入法弹出），就通知页面退出编辑态、恢复遥控导航。
    private boolean isImeVisible() {
        if (web == null) return false;
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                android.view.WindowInsets ins = web.getRootWindowInsets();
                if (ins != null) return ins.isVisible(android.view.WindowInsets.Type.ime());
            } catch (Throwable t) { /* fall through */ }
        }
        // API < 30：全屏窗口（电视盒子常见）输入法弹出时不会 adjustResize，WebView 高度不变，
        // 但「可见显示区」底部会被输入法顶掉（实测盒子 1080 → 700）；先看这个，再看内容视图是否被压矮。
        try {
            View root = getWindow().getDecorView();
            int rh = root.getHeight();
            if (rh > 0) {
                android.graphics.Rect r = new android.graphics.Rect();
                web.getWindowVisibleDisplayFrame(r);
                if (r.bottom > 0 && (rh - r.bottom) > rh / 5) return true;
            }
            int wh = web.getHeight();
            if (rh > 0 && wh > 0 && (rh - wh) > rh / 5) return true;
        } catch (Throwable t) { /* fall through */ }
        return false;
    }

    private final Runnable imePoll = new Runnable() {
        @Override
        public void run() {
            if (!keyPassthrough || web == null) { imeHandler.removeCallbacks(this); return; }
            boolean vis = isImeVisible();
            long now = SystemClock.uptimeMillis();
            if (vis) {
                imeSeen = true;
            } else if (imeSeen || now - imeWaitStart > 2200) {
                keyPassthrough = false;
                imeSeen = false;
                if (web != null) web.evaluateJavascript("window.__mujianRemote&&window.__mujianRemote('imeclosed')", null);
                imeHandler.removeCallbacks(this);
                return;
            }
            imeHandler.postDelayed(this, 120);
        }
    };

    private void startImeWatch() {
        imeSeen = false;
        imeWaitStart = SystemClock.uptimeMillis();
        imeHandler.removeCallbacks(imePoll);
        imeHandler.postDelayed(imePoll, 120);
    }

    @Override
    protected void onDestroy() {
        imeHandler.removeCallbacks(imePoll);
        keyHandler.removeCallbacks(longOkRunnable);
        if (web != null) {
            web.removeJavascriptInterface("AndroidBridge");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ---------- JS 桥 ----------

    public class Bridge {
        /** 由页面调用：AndroidBridge.request(id, method, url, body) */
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

        /** 页面通知：输入框聚焦（true）时方向键交还输入法，失焦（false）时恢复遥控导航 */
        @JavascriptInterface
        public void setKeyPassthrough(boolean on) {
            keyPassthrough = on;
        }

        /** 在输入框上按确定键时弹出输入法（WebView 已持有焦点时不要再 requestFocus，否则页面输入框焦点会被抢走） */
        @JavascriptInterface
        public void showIme() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (web == null) return;
                    if (!web.hasFocus()) web.requestFocus();
                    InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                    if (imm != null) imm.showSoftInput(web, InputMethodManager.SHOW_FORCED);
                    startImeWatch();
                }
            });
        }

        /** 频道卡片长按 OK = 收藏（短按仍为播放；其它控件保持原样） */
        @JavascriptInterface
        public void setLongOkMode(boolean on) {
            longOkMode = on;
        }

        /** 选择本地文件（M3U / 备份 JSON），内容以 base64 回传 window.__mujianFileResult(id,b64) */
        @JavascriptInterface
        public void pickFile(final String id) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingPickId = id == null ? "file" : id.replaceAll("[^A-Za-z0-9_]", "");
                    Intent it = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    it.addCategory(Intent.CATEGORY_OPENABLE);
                    it.setType("*/*");
                    try {
                        startActivityForResult(it, REQ_PICK_FILE);
                    } catch (Throwable t) {
                        Intent it2 = new Intent(Intent.ACTION_GET_CONTENT);
                        it2.setType("*/*");
                        try {
                            startActivityForResult(it2, REQ_PICK_FILE);
                        } catch (Throwable t2) {
                            if (web != null) web.evaluateJavascript(
                                "window.__mujianFileResult&&window.__mujianFileResult('" + pendingPickId + "','')", null);
                        }
                    }
                }
            });
        }

        /** 在电视浏览器打开外部链接（设置 → 版本与更新 → 前往下载） */
        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        String u = url == null ? "" : url.trim();
                        if (!u.startsWith("https://") && !u.startsWith("http://")) return;
                        Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(it);
                    } catch (Throwable t) {
                        if (web != null) web.evaluateJavascript(
                            "window.M&&M.toast&&M.toast('电视未安装浏览器，请在手机或电脑打开 GitHub 下载新包')", null);
                    }
                }
            });
        }

        /** 备份设置到应用私有外部目录（无需存储权限） */
        @JavascriptInterface
        public void saveBackup(final String b64) {
            File saved = null;
            try {
                File dir = getExternalFilesDir(null);
                if (dir != null) {
                    File f = new File(dir, "mujian-tv-backup.json");
                    FileOutputStream os = new FileOutputStream(f);
                    os.write(Base64.decode(b64 == null ? "" : b64, Base64.NO_WRAP));
                    os.flush();
                    os.close();
                    saved = f;
                }
            } catch (Throwable t) { saved = null; }
            final String path = saved == null ? "" : saved.getAbsolutePath();
            final boolean ok = saved != null;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (web != null) web.evaluateJavascript(
                        "window.__mujianBackupResult&&window.__mujianBackupResult('save'," + (ok ? "1" : "0") + ",'" + path + "')", null);
                }
            });
        }

        /** 读取应用私有外部目录里的备份（base64 回传） */
        @JavascriptInterface
        public void loadBackup() {
            String tmp = "";
            try {
                File dir = getExternalFilesDir(null);
                File f = dir == null ? null : new File(dir, "mujian-tv-backup.json");
                if (f != null && f.exists()) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    InputStream is = new java.io.FileInputStream(f);
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
                    is.close();
                    tmp = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                }
            } catch (Throwable t) { tmp = ""; }
            final String b64 = tmp;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (web != null) web.evaluateJavascript(
                        "window.__mujianBackupResult&&window.__mujianBackupResult('load','" + b64 + "','')", null);
                }
            });
        }

    }
}
