package app.mujian.android;

import android.content.Context;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * 暮见 · 原生图片磁盘缓存（300MB 上限，LRU 淘汰）
 *
 * 由 WebViewClient.shouldInterceptRequest 调用：
 * - 命中本地缓存：直接读盘返回，不再联网；
 * - 未命中：联网下载，只有 HTTP 200 且非空的成功响应才写盘，失败不写盘（下次再试）；
 * - 目录：filesDir/imgcache，文件名 = md5(url) + 原扩展名，文件 mtime 作为最近使用时间；
 * - 总量超过 MAX_BYTES 时按 mtime 从旧到新删到 TRIM_TO 以下。
 */
final class ImageCache {
    private static final long MAX_BYTES = 300L * 1024 * 1024;
    private static final long TRIM_TO = 240L * 1024 * 1024;
    private static final int CONNECT_TIMEOUT_MS = 5000;
    private static final int READ_TIMEOUT_MS = 15000;
    private static final long MAX_ENTRY_BYTES = 30L * 1024 * 1024;
    private static final String UA = "Mozilla/5.0 (Linux; Android 8.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";

    private static volatile ImageCache instance;

    private final File dir;
    private final AtomicLong total = new AtomicLong(-1);
    private final ConcurrentHashMap<String, Object> locks = new ConcurrentHashMap<String, Object>();
    private final Object trimLock = new Object();

    static ImageCache get(Context ctx) {
        if (instance == null) {
            synchronized (ImageCache.class) {
                if (instance == null) instance = new ImageCache(new File(ctx.getFilesDir(), "imgcache"));
            }
        }
        return instance;
    }

    private ImageCache(File dir) {
        this.dir = dir;
        if (!dir.exists()) dir.mkdirs();
        Thread t = new Thread(new Runnable() {
            @Override public void run() { rescan(); trim(); }
        }, "mj-imgcache-init");
        t.setDaemon(true);
        t.start();
    }

    /** 判断是否图片请求：http(s) 且 URL 后缀是图片格式，或 Accept 头含 image/ */
    static boolean isImage(WebResourceRequest req, String url) {
        if (url == null) return false;
        String lower = url.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) return false;
        String path = lower;
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        int h = path.indexOf('#');
        if (h >= 0) path = path.substring(0, h);
        if (path.endsWith(".webp") || path.endsWith(".jpg") || path.endsWith(".jpeg")
                || path.endsWith(".png") || path.endsWith(".gif") || path.endsWith(".bmp")
                || path.endsWith(".avif")) return true;
        try {
            Map<String, String> headers = req.getRequestHeaders();
            if (headers != null) {
                for (Map.Entry<String, String> e : headers.entrySet()) {
                    if ("accept".equalsIgnoreCase(e.getKey()) && e.getValue() != null
                            && e.getValue().toLowerCase(Locale.ROOT).contains("image/")) return true;
                }
            }
        } catch (Throwable t) { /* ignore */ }
        return false;
    }

    /** 同步处理一次图片请求：命中读盘，未命中下载并落盘，失败返回 502 空响应 */
    WebResourceResponse serve(String url) {
        File f = fileFor(url);
        if (isUsable(f)) {
            f.setLastModified(System.currentTimeMillis());
            Log.d("MjImgCache", "hit " + f.getName() + " " + f.length());
            WebResourceResponse r = ok(f);
            if (r != null) return r;
        }
        Object lk = locks.get(url);
        if (lk == null) {
            Object fresh = new Object();
            Object prev = locks.putIfAbsent(url, fresh);
            lk = prev != null ? prev : fresh;
        }
        synchronized (lk) {
            try {
                if (isUsable(f)) {
                    f.setLastModified(System.currentTimeMillis());
                    WebResourceResponse r = ok(f);
                    if (r != null) return r;
                }
                File tmp = download(url, f);
                if (tmp != null) {
                    if (f.exists()) f.delete();
                    boolean moved = tmp.renameTo(f);
                    if (!moved) tmp.delete();
                    if (moved) {
                        Log.d("MjImgCache", "save " + f.getName() + " " + f.length());
                        long len = f.length();
                        long cur = total.get();
                        if (cur >= 0) {
                            long now = cur + len;
                            total.set(now);
                            if (now > MAX_BYTES) scheduleTrim();
                        }
                    }
                }
            } finally {
                locks.remove(url, lk);
            }
        }
        if (isUsable(f)) {
            Log.d("MjImgCache", "hit " + f.getName() + " " + f.length());
            WebResourceResponse r = ok(f);
            if (r != null) return r;
        }
        Log.d("MjImgCache", "fail " + sumHost(url));
        return fail();
    }

    private static String sumHost(String url) {
        try { return new URL(url).getHost(); } catch (Throwable t) { return "?"; }
    }

    private File fileFor(String url) {
        return new File(dir, md5(url) + extOf(url));
    }

    private static boolean isUsable(File f) {
        return f != null && f.isFile() && f.length() > 0;
    }

    private WebResourceResponse ok(File f) {
        try {
            Map<String, String> h = new HashMap<String, String>();
            h.put("Content-Length", String.valueOf(f.length()));
            h.put("Cache-Control", "max-age=2592000");
            h.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse(mimeOf(f.getName()), null, 200, "OK", h, new FileInputStream(f));
        } catch (Throwable t) {
            return null;
        }
    }

    private WebResourceResponse fail() {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        h.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("text/plain", "utf-8", 502, "Bad Gateway", h, new ByteArrayInputStream(new byte[0]));
    }

    /** 下载到同目录临时文件，成功返回临时文件，失败返回 null（不落盘） */
    private File download(String url, File dest) {
        HttpURLConnection conn = null;
        File tmp = null;
        try {
            URL u = new URL(url);
            conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", UA);
            conn.setRequestProperty("Accept", "image/webp,image/apng,image/*,*/*;q=0.8");
            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) return null;
            String ct = conn.getContentType();
            if (ct != null) {
                String ctl = ct.toLowerCase(Locale.ROOT);
                if (!ctl.startsWith("image/") && !ctl.equals("application/octet-stream")) return null;
            }
            long clen = conn.getContentLengthLong();
            if (clen > MAX_ENTRY_BYTES) return null;
            tmp = new File(dir, dest.getName() + "." + System.nanoTime() + ".tmp");
            InputStream in = conn.getInputStream();
            OutputStream out = new FileOutputStream(tmp);
            long got = 0;
            try {
                byte[] buf = new byte[16 * 1024];
                int n;
                while ((n = in.read(buf)) != -1) {
                    got += n;
                    if (got > MAX_ENTRY_BYTES) break;
                    out.write(buf, 0, n);
                }
            } finally {
                try { in.close(); } catch (Throwable t) { /* ignore */ }
                try { out.close(); } catch (Throwable t) { /* ignore */ }
            }
            if (got <= 0 || got > MAX_ENTRY_BYTES) {
                tmp.delete();
                return null;
            }
            return tmp;
        } catch (Throwable t) {
            if (tmp != null) tmp.delete();
            return null;
        } finally {
            if (conn != null) try { conn.disconnect(); } catch (Throwable t) { /* ignore */ }
        }
    }

    private void rescan() {
        long sum = 0;
        File[] fs = dir.listFiles();
        if (fs != null) {
            for (File f : fs) {
                if (!f.isFile()) continue;
                if (f.getName().endsWith(".tmp")) { f.delete(); continue; }
                sum += f.length();
            }
        }
        total.set(sum);
    }

    private void scheduleTrim() {
        Thread t = new Thread(new Runnable() {
            @Override public void run() { trim(); }
        }, "mj-imgcache-trim");
        t.setDaemon(true);
        t.start();
    }

    /** 超限按 mtime 从旧到新删到 TRIM_TO 以下 */
    private void trim() {
        synchronized (trimLock) {
            long sum = total.get();
            if (sum < 0) { rescan(); sum = total.get(); }
            if (sum <= MAX_BYTES) return;
            File[] fs = dir.listFiles();
            if (fs == null) return;
            ArrayList<File> list = new ArrayList<File>();
            for (File f : fs) {
                if (f.isFile() && !f.getName().endsWith(".tmp")) list.add(f);
            }
            Collections.sort(list, new Comparator<File>() {
                @Override public int compare(File a, File b) {
                    return Long.compare(a.lastModified(), b.lastModified());
                }
            });
            for (File f : list) {
                if (sum <= TRIM_TO) break;
                long len = f.length();
                if (f.delete()) sum -= len;
            }
            total.set(sum);
        }
    }

    private static String extOf(String url) {
        try {
            String p = new URL(url).getPath();
            int i = p.lastIndexOf('.');
            if (i >= 0) {
                String e = p.substring(i + 1).toLowerCase(Locale.ROOT);
                if (e.length() >= 2 && e.length() <= 5) {
                    boolean ok = true;
                    for (int k = 0; k < e.length(); k++) {
                        char c = e.charAt(k);
                        if (!(c >= 'a' && c <= 'z')) { ok = false; break; }
                    }
                    if (ok) return "." + e;
                }
            }
        } catch (Throwable t) { /* ignore */ }
        return ".img";
    }

    private static String mimeOf(String fileName) {
        String n = fileName.toLowerCase(Locale.ROOT);
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".gif")) return "image/gif";
        if (n.endsWith(".bmp")) return "image/bmp";
        if (n.endsWith(".avif")) return "image/avif";
        return "image/jpeg";
    }

    private static String md5(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] b = md.digest(s.getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (byte x : b) sb.append(String.format("%02x", x & 0xff));
            return sb.toString();
        } catch (Throwable t) {
            return Integer.toHexString(s.hashCode()) + "_" + Math.abs(s.hashCode());
        }
    }
}
