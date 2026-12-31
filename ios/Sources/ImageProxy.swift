import Foundation
import WebKit
import CryptoKit

/// 图片磁盘缓存协议处理器（mjimg://i/<base64url(原始URL)>）
///
/// - 页面注入脚本把 <img> 的 http(s) 地址改写成 mjimg:// 地址；
/// - 命中本地磁盘缓存：直接读盘返回（不再联网）；
/// - 未命中：联网下载，HTTP 200 且非空才落盘，失败返回 502（不落盘，下次再试）；
/// - 目录：Application Support/MujianImgCache；文件名 = md5(url) + 扩展名；mtime 即最近使用时间；
/// - 总量超过 300MB 时按 mtime 从旧到新删到 240MB 以下。
final class ImageProxyHandler: NSObject, WKURLSchemeHandler {
    private let queue = DispatchQueue(label: "app.mujian.imagecache", qos: .utility)
    private let cacheDir: URL
    private let maxBytes: Int64 = 300 * 1024 * 1024
    private let trimTo: Int64 = 240 * 1024 * 1024
    private let maxEntry: Int = 30 * 1024 * 1024
    private var totalBytes: Int64 = -1
    private let session: URLSession
    private var tasks: [ObjectIdentifier: URLSessionDataTask] = [:]
    private var stopped: Set<ObjectIdentifier> = []
    private let lock = NSLock()

    override init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support")
        cacheDir = base.appendingPathComponent("MujianImgCache", isDirectory: true)
        try? FileManager.default.createDirectory(at: cacheDir, withIntermediateDirectories: true)
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 12
        cfg.timeoutIntervalForResource = 20
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        session = URLSession(configuration: cfg)
        super.init()
        queue.async { [weak self] in
            guard let self = self else { return }
            self.rescanLocked()
            if self.totalBytes > self.maxBytes { self.trimLocked() }
        }
    }

    // MARK: WKURLSchemeHandler

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let taskURL = urlSchemeTask.request.url,
              let orig = ImageProxyHandler.decode(taskURL) else {
            fail(urlSchemeTask, code: 400)
            return
        }
        let key = ObjectIdentifier(urlSchemeTask as AnyObject)
        lock.lock()
        stopped.remove(key)
        lock.unlock()
        queue.async { [weak self] in
            guard let self = self else { return }
            if self.isStopped(key) { return }
            // 1) 命中磁盘缓存：读盘返回
            if let data = self.readDisk(orig) {
                DispatchQueue.main.async { self.respond(urlSchemeTask, data: data, mime: ImageProxyHandler.mimeName(orig)) }
                return
            }
            // 2) 未命中：联网下载
            var req = URLRequest(url: orig)
            req.timeoutInterval = 12
            req.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", forHTTPHeaderField: "User-Agent")
            req.setValue("image/webp,image/apng,image/*,*/*;q=0.8", forHTTPHeaderField: "Accept")
            let t = self.session.dataTask(with: req) { [weak self] data, resp, _ in
                guard let self = self else { return }
                let http = resp as? HTTPURLResponse
                let code = http?.statusCode ?? 0
                var ok = code >= 200 && code < 400
                if let ct = http?.value(forHTTPHeaderField: "Content-Type")?.lowercased(), ok {
                    if !ct.hasPrefix("image/") && ct != "application/octet-stream" { ok = false }
                }
                if ok, let d = data, !d.isEmpty, d.count <= self.maxEntry {
                    self.queue.async {
                        if self.isStopped(key) { return }
                        self.writeDiskLocked(orig, data: d)
                        DispatchQueue.main.async { self.respond(urlSchemeTask, data: d, mime: ImageProxyHandler.mimeName(orig)) }
                    }
                } else {
                    DispatchQueue.main.async { self.fail(urlSchemeTask, code: 502) }
                }
            }
            self.lock.lock()
            if self.stopped.contains(key) {
                self.lock.unlock()
                return
            }
            self.tasks[key] = t
            self.lock.unlock()
            t.resume()
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let key = ObjectIdentifier(urlSchemeTask as AnyObject)
        lock.lock()
        let t = tasks.removeValue(forKey: key)
        stopped.insert(key)
        lock.unlock()
        t?.cancel()
    }

    // MARK: 响应

    private func finished(_ task: WKURLSchemeTask) -> Bool {
        let key = ObjectIdentifier(task as AnyObject)
        lock.lock()
        let wasStopped = stopped.contains(key)
        stopped.remove(key)
        tasks.removeValue(forKey: key)
        lock.unlock()
        return wasStopped
    }

    private func respond(_ task: WKURLSchemeTask, data: Data, mime: String) {
        if finished(task) { return }
        guard let url = task.request.url else { return }
        let headers = ["Content-Type": mime, "Content-Length": "\(data.count)",
                       "Cache-Control": "max-age=2592000", "Access-Control-Allow-Origin": "*"]
        guard let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(resp)
        task.didReceive(data)
        task.didFinish()
    }

    private func fail(_ task: WKURLSchemeTask, code: Int) {
        if finished(task) { return }
        guard let url = task.request.url else { return }
        let headers = ["Content-Length": "0", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*"]
        guard let resp = HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(resp)
        task.didFinish()
    }

    // MARK: 协议编解码

    static func decode(_ url: URL) -> URL? {
        guard url.scheme?.lowercased() == "mjimg" else { return nil }
        var s = url.path
        while s.hasPrefix("/") { s.removeFirst() }
        var b64 = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while b64.count % 4 != 0 { b64 += "=" }
        guard let data = Data(base64Encoded: b64),
              let str = String(data: data, encoding: .utf8),
              let u = URL(string: str),
              let sc = u.scheme?.lowercased(), sc == "http" || sc == "https" else { return nil }
        return u
    }

    static func mimeName(_ url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "webp": return "image/webp"
        case "png": return "image/png"
        case "gif": return "image/gif"
        case "bmp": return "image/bmp"
        case "avif": return "image/avif"
        default: return "image/jpeg"
        }
    }

    // MARK: 磁盘缓存（以下 *Locked 方法只在 queue 上调用）

    private func diskFile(_ url: URL) -> URL {
        let digest = Insecure.MD5.hash(data: Data(url.absoluteString.utf8)).map { String(format: "%02x", $0) }.joined()
        let raw = url.pathExtension.lowercased()
        let ext = (raw.count >= 2 && raw.count <= 5 && raw.allSatisfy { $0.isLetter || $0.isNumber }) ? raw : "img"
        return cacheDir.appendingPathComponent(digest + "." + ext)
    }

    private func readDisk(_ url: URL) -> Data? {
        let f = diskFile(url)
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: f.path),
              let size = attrs[.size] as? NSNumber, size.intValue > 0,
              let data = try? Data(contentsOf: f) else { return nil }
        try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: f.path)
        return data
    }

    private func writeDiskLocked(_ url: URL, data: Data) {
        guard !data.isEmpty, data.count <= maxEntry else { return }
        let fm = FileManager.default
        if !fm.fileExists(atPath: cacheDir.path) {
            try? fm.createDirectory(at: cacheDir, withIntermediateDirectories: true)
        }
        let f = diskFile(url)
        let tmp = cacheDir.appendingPathComponent(f.lastPathComponent + "." + UUID().uuidString + ".tmp")
        do {
            try data.write(to: tmp)
            if fm.fileExists(atPath: f.path) { try? fm.removeItem(at: f) }
            try fm.moveItem(at: tmp, to: f)
        } catch {
            try? fm.removeItem(at: tmp)
            return
        }
        if totalBytes < 0 { rescanLocked() }
        totalBytes += Int64(data.count)
        if totalBytes > maxBytes { trimLocked() }
    }

    private func rescanLocked() {
        let fm = FileManager.default
        var sum: Int64 = 0
        if let names = try? fm.contentsOfDirectory(atPath: cacheDir.path) {
            for n in names {
                let p = cacheDir.appendingPathComponent(n)
                if n.hasSuffix(".tmp") { try? fm.removeItem(at: p); continue }
                if let attrs = try? fm.attributesOfItem(atPath: p.path), let size = attrs[.size] as? NSNumber {
                    sum += size.int64Value
                }
            }
        }
        totalBytes = sum
    }

    private func trimLocked() {
        if totalBytes < 0 { rescanLocked() }
        if totalBytes <= maxBytes { return }
        let fm = FileManager.default
        guard let names = try? fm.contentsOfDirectory(atPath: cacheDir.path) else { return }
        var items: [(URL, Int64, Date)] = []
        for n in names where !n.hasSuffix(".tmp") {
            let p = cacheDir.appendingPathComponent(n)
            if let attrs = try? fm.attributesOfItem(atPath: p.path),
               let size = attrs[.size] as? NSNumber,
               let mdate = attrs[.modificationDate] as? Date {
                items.append((p, size.int64Value, mdate))
            }
        }
        items.sort { $0.2 < $1.2 }
        var sum = totalBytes
        for it in items {
            if sum <= trimTo { break }
            if (try? fm.removeItem(at: it.0)) != nil { sum -= it.1 }
        }
        totalBytes = sum
    }

    private func isStopped(_ key: ObjectIdentifier) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return stopped.contains(key)
    }
}
