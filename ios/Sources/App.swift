import UIKit
import WebKit

// MARK: - 入口与生命周期

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    /// 页面在 iPhone / 普通模式下通过桥切换（sensor 跟随旋转 / landscape 全屏横屏 / portrait 锁回竖屏）；
    /// iPad 与可折叠设备（iPhone Duo，检测到铰链后置 flexibleDevice）不使用该掩码，布局与朝向跟着窗口尺寸走。
    static var orientationMask: UIInterfaceOrientationMask = .portrait
    /// 是否检测到折叠屏铰链（iPhone Duo）：置位后不再限制 / 请求界面方向
    static var flexibleDevice = false

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        true
    }

    func application(_ application: UIApplication,
                     supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        // iPad 全程四向（兼容横竖屏、分屏 / 台前调度）；iPhone Duo 为可折叠设备，不锁方向（跟随形态 / 窗口尺寸）
        if UIDevice.current.userInterfaceIdiom == .pad { return .all }
        if AppDelegate.flexibleDevice { return .allButUpsideDown }
        return AppDelegate.orientationMask
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let cfg = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        cfg.delegateClass = SceneDelegate.self
        return cfg
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.backgroundColor = UIColor(red: 10 / 255, green: 20 / 255, blue: 36 / 255, alpha: 1)
        w.rootViewController = WebViewController()
        w.makeKeyAndVisible()
        window = w
    }
}

// MARK: - 本地资源协议（mujian://localhost/... → App 包内 Resources/www）

final class LocalFileHandler: NSObject, WKURLSchemeHandler {
    private let root: URL

    init(root: URL) {
        self.root = root.standardizedFileURL
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else { fail(urlSchemeTask, 400); return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let rel = String(path.drop(while: { $0 == "/" }))
        let file = root.appendingPathComponent(rel).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            fail(urlSchemeTask, 404)
            return
        }
        let mime = LocalFileHandler.mime(for: file.pathExtension.lowercased())
        let headers = ["Content-Type": mime, "Content-Length": "\(data.count)", "Cache-Control": "no-cache"]
        guard let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) else {
            fail(urlSchemeTask, 500)
            return
        }
        urlSchemeTask.didReceive(resp)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func fail(_ task: WKURLSchemeTask, _ code: Int) {
        if let url = task.request.url,
           let resp = HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1", headerFields: ["Content-Length": "0"]) {
            task.didReceive(resp)
        }
        task.didFinish()
    }

    private static func mime(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "m3u8": return "application/vnd.apple.mpegurl"
        case "ts": return "video/mp2t"
        case "mp4": return "video/mp4"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - 主界面：WKWebView 壳（页面本体为共享 Web 客户端，与 Android 手机版同一套精简界面）

final class WebViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
    private var webView: WKWebView!
    private var fullScreen = false
    private var didRunTest = false
    // iPhone Duo（折叠屏）布局信息桥：铰链状态 + 保留区域（铰链平分线 / 遮挡区）+ 尺寸级别，随窗口变化推给页面
    private var hingeInteraction: AnyObject?
    private var hingeAvailable = false
    private var hingeStatus = "none"
    private var hingeAngle: Double = 0
    private var lastLayoutSig = ""

    private let version: String = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "2.2.3"
    private let session: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 15
        cfg.timeoutIntervalForResource = 35
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: cfg)
    }()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 10 / 255, green: 20 / 255, blue: 36 / 255, alpha: 1)
        guard let www = Bundle.main.resourceURL?.appendingPathComponent("www") else { return }

        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        // 追加到默认 UA：页面据此显示 iOS 版本号 / 识别 iOS 壳
        cfg.applicationNameForUserAgent = "MujianIOS/\(version)"
        cfg.setURLSchemeHandler(LocalFileHandler(root: www), forURLScheme: "mujian")
        cfg.setURLSchemeHandler(ImageProxyHandler(), forURLScheme: "mjimg")

        let ucc = WKUserContentController()
        ucc.add(self, name: "mujian")
        ucc.add(self, name: "mujianTest")
        ucc.addUserScript(WKUserScript(source: bridgeScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = ucc

        webView = WKWebView(frame: .zero, configuration: cfg)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        // 全屏铺满：不让系统自动加安全区 inset，由页面 CSS（html.ios + env(safe-area-inset-*)）处理
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.keyboardDismissMode = .onDrag
        webView.scrollView.bounces = true
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        if #available(iOS 27.1, *) {
            // 折叠屏铰链状态（闭合 / 半折 / 展开）与角度：仅用于告知页面当前姿态；布局仍以窗口尺寸 / 保留区域为准
            let hi = UIHingeInteraction { [weak self] _, update in
                guard let self = self else { return }
                if let h = update.hinge {
                    let firstTime = !self.hingeAvailable
                    self.hingeAvailable = true
                    if firstTime {
                        // 检测到铰链：可折叠设备（iPhone Duo）不锁方向，由窗口 / 折叠形态决定布局
                        AppDelegate.flexibleDevice = true
                        AppDelegate.orientationMask = .allButUpsideDown
                        self.setNeedsUpdateOfSupportedInterfaceOrientations()
                    }
                    self.hingeAngle = Double(h.angle)
                    switch h.status {
                    case .closed: self.hingeStatus = "closed"
                    case .partiallyOpen: self.hingeStatus = "partiallyOpen"
                    case .fullyOpen: self.hingeStatus = "fullyOpen"
                    default: self.hingeStatus = "unknown"
                    }
                } else {
                    self.hingeAvailable = false
                    self.hingeStatus = "none"
                }
                self.pushLayout(reason: "hinge")
            }
            view.addInteraction(hi)
            hingeInteraction = hi
        }
        if let url = URL(string: "mujian://localhost/index.html") {
            webView.load(URLRequest(url: url))
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        pushLayout(reason: "layout")
    }

    // MARK: 布局信息桥（iPhone Duo / 可调整窗口）

    private func layoutPayload() -> [String: Any] {
        let b = view.bounds
        let tc = traitCollection
        let safe = view.safeAreaInsets
        var d: [String: Any] = [:]
        d["w"] = Double(b.width)
        d["h"] = Double(b.height)
        d["idiom"] = UIDevice.current.userInterfaceIdiom == .pad ? "pad" : "phone"
        // flex：可折叠设备（iPhone Duo，检测到过铰链即长期为 true；闭合外屏时铰链暂时不可用也仍按折叠屏处理）
        d["flex"] = AppDelegate.flexibleDevice || hingeAvailable
        d["hc"] = tc.horizontalSizeClass == .regular ? "regular" : "compact"
        d["vc"] = tc.verticalSizeClass == .regular ? "regular" : "compact"
        d["scale"] = Double(tc.displayScale)
        d["safe"] = ["t": Double(safe.top), "l": Double(safe.left), "b": Double(safe.bottom), "r": Double(safe.right)]
        if #available(iOS 27.1, *) {
            let vb = tc.verticalBarEdge
            d["vbar"] = vb == .leading ? "leading" : (vb == .trailing ? "trailing" : "none")
            d["hinge"] = ["available": hingeAvailable, "status": hingeStatus, "angle": hingeAngle]
            func regions(_ kind: UIView.ReservedRegion.Kind) -> [[String: Any]] {
                return view.reservedRegions(kind: kind, options: [.includeInactive]).map { r in
                    return [
                        "x": Double(r.frame.minX), "y": Double(r.frame.minY),
                        "w": Double(r.frame.width), "h": Double(r.frame.height),
                        "active": r.isActive,
                        "m": ["t": Double(r.margins.top), "l": Double(r.margins.left), "b": Double(r.margins.bottom), "r": Double(r.margins.right)]
                    ]
                }
            }
            d["occl"] = regions(.occlusion)
            d["div"] = regions(.division)
        }
        return d
    }

    /// 把当前布局信息推给页面：window.mujianIOS.layout 更新并派发 mujianlayout 事件（detail 同 layout）
    private func pushLayout(reason: String, force: Bool = false) {
        guard let web = webView else { return }
        let payload = layoutPayload()
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: data, encoding: .utf8) else { return }
        let sig = json + "|" + reason
        if !force && sig == lastLayoutSig { return }
        lastLayoutSig = sig
        web.evaluateJavaScript("window.__mujianLayout&&window.__mujianLayout(\(json))", completionHandler: nil)
    }

    // MARK: 状态栏 / Home 指示条

    override var prefersStatusBarHidden: Bool { fullScreen }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersHomeIndicatorAutoHidden: Bool { fullScreen }

    // MARK: 注入页面的 JS 桥

    private func bridgeScript() -> String {
        """
        (function () {
          if (window.mujianIOS) return;
          function post(o) { try { window.webkit.messageHandlers.mujian.postMessage(o); } catch (e) {} }
          window.mujianIOS = {
            version: '\(version)',
            idiom: '\(UIDevice.current.userInterfaceIdiom == .pad ? "pad" : "phone")',
            layout: null,
            request: function (id, method, url, body) {
              post({ id: String(id), method: String(method || 'GET'), url: String(url || ''), body: String(body || '') });
            },
            setOrientation: function (mode) { post({ ctl: 'orientation', mode: String(mode || 'portrait') }); },
            setFullscreen: function (on) { post({ ctl: 'fullscreen', on: !!on }); },
            openUrl: function (url) { post({ ctl: 'openUrl', url: String(url || '') }); }
          };
          // 原生在首次布局 / 窗口变化 / 折叠姿态变化时回调：更新 layout 并派发 mujianlayout 事件
          window.__mujianLayout = function (o) {
            window.mujianIOS.layout = o;
            try { window.dispatchEvent(new CustomEvent('mujianlayout', { detail: o })); } catch (e) {}
          };
          // 图片磁盘缓存：http(s) 图片地址改写成 mjimg://i/<base64url>，由原生 ImageProxyHandler 先读本地缓存
          (function () {
            if (window.__mujianImgProxy) return;
            window.__mujianImgProxy = true;
            var P = 'mjimg://i/';
            function enc(u) {
              var bytes = new TextEncoder().encode(u), bin = '';
              for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
              return btoa(bin).split('+').join('-').split('/').join('_').split('=').join('');
            }
            function fix(img) {
              var s = img.getAttribute('src');
              if (!s) return;
              if (s.indexOf('http://') === 0 || s.indexOf('https://') === 0) {
                try { img.setAttribute('src', P + enc(s)); } catch (e) {}
              }
            }
            function scan(node) {
              if (!node || node.nodeType !== 1) return;
              if (node.tagName === 'IMG') fix(node);
              if (node.querySelectorAll) {
                var imgs = node.querySelectorAll('img[src]');
                for (var i = 0; i < imgs.length; i++) fix(imgs[i]);
              }
            }
            var mo = new MutationObserver(function (muts) {
              for (var i = 0; i < muts.length; i++) {
                var m = muts[i];
                if (m.type === 'attributes') { if (m.target.tagName === 'IMG') fix(m.target); }
                else { for (var k = 0; k < m.addedNodes.length; k++) scan(m.addedNodes[k]); }
              }
            });
            var root = document.documentElement || document;
            mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
            scan(document.documentElement);
          })();
        })();
        """
    }

    // MARK: WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if message.name == "mujianTest" {
            handleTestMessage(body)
            return
        }
        if let ctl = body["ctl"] as? String {
            if ctl == "orientation" { setOrientation(body["mode"] as? String ?? "portrait") }
            else if ctl == "fullscreen" { setFullScreen(body["on"] as? Bool ?? false) }
            else if ctl == "openUrl" { openExternal(body["url"] as? String ?? "") }
            return
        }
        guard let reqId = body["id"] as? String,
              let method = body["method"] as? String,
              let urlStr = body["url"] as? String,
              let url = URL(string: urlStr) else { return }
        nativeRequest(id: reqId, method: method, url: url, body: body["body"] as? String ?? "")
    }

    // MARK: 原生 HTTP 桥（对应 Android 的 AndroidBridge.request）

    private func nativeRequest(id: String, method: String, url: URL, body: String) {
        var req = URLRequest(url: url)
        let isPost = method.uppercased() == "POST"
        req.httpMethod = isPost ? "POST" : "GET"
        req.timeoutInterval = 20
        req.cachePolicy = .reloadIgnoringLocalCacheData
        req.setValue("Dart/3.1 (dart:io)", forHTTPHeaderField: "User-Agent")
        req.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
        req.setValue("*/*", forHTTPHeaderField: "Accept")
        if isPost {
            req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.httpBody = body.data(using: .utf8)
        }
        session.dataTask(with: req) { [weak self] data, resp, _ in
            let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
            let b64 = (status > 0 ? (data?.base64EncodedString() ?? "") : "")
            let js = "window.__mujianNativeResult&&window.__mujianNativeResult('\(id)',\(status),'\(b64)')"
            DispatchQueue.main.async {
                guard let self = self, let web = self.webView else { return }
                web.evaluateJavaScript(js, completionHandler: nil)
            }
        }.resume()
    }

    // MARK: 屏幕方向（对应 Android Bridge.setOrientation）

    private func setOrientation(_ mode: String) {
        // iPad：窗口可自由缩放 / 分屏，场景尺寸交给系统多任务（四向、可调整大小），页面不强制旋转窗口；
        // 全屏观看交给系统视频全屏播放器（页面调用 video.webkitEnterFullscreen）
        // iPhone Duo：可折叠设备，形态（闭合 / 展开 / 半折）决定窗口形状，不请求也不锁定界面方向
        if UIDevice.current.userInterfaceIdiom == .pad || hingeAvailable || AppDelegate.flexibleDevice { return }
        let mask: UIInterfaceOrientationMask
        switch mode {
        case "landscape": mask = .landscape
        case "sensor": mask = .allButUpsideDown
        default: mask = .portrait
        }
        AppDelegate.orientationMask = mask
        if #available(iOS 16.0, *) {
            if let scene = view.window?.windowScene {
                scene.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { _ in }
                self.setNeedsUpdateOfSupportedInterfaceOrientations()
            }
        } else {
            // iOS 15：走 UIDevice 的方向键值 + 重新评估支持方向
            let val: Int
            switch mode {
            case "landscape": val = UIInterfaceOrientation.landscapeRight.rawValue
            default: val = UIInterfaceOrientation.portrait.rawValue
            }
            UIDevice.current.setValue(val, forKey: "orientation")
            UIViewController.attemptRotationToDeviceOrientation()
        }
    }

    // MARK: 打开外部链接（检查更新「前往下载」→ 系统浏览器打开 GitHub 发布页；iOS 不允许应用自行安装 ipa）

    private func openExternal(_ s: String) {
        let trimmed = s.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let u = URL(string: trimmed), let scheme = u.scheme?.lowercased(), scheme == "https" || scheme == "http" else { return }
        UIApplication.shared.open(u, options: [:], completionHandler: nil)
    }

    // MARK: 沉浸式全屏（隐藏 / 恢复状态栏与 Home 指示条）

    private func setFullScreen(_ on: Bool) {
        guard fullScreen != on else { return }
        fullScreen = on
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
    }

    // MARK: 自测钩子（仅当启动环境设置 MUJIAN_AUTOTEST / MUJIAN_TEST_OUT 时生效，日常使用零影响）

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pushLayout(reason: "load", force: true)
        runAutoTestIfNeeded()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        runAutoTestIfNeeded()
    }

    private func runAutoTestIfNeeded() {
        guard !didRunTest else { return }
        let env = ProcessInfo.processInfo.environment
        guard let scriptPath = env["MUJIAN_AUTOTEST"], !scriptPath.isEmpty,
              let js = try? String(contentsOfFile: scriptPath, encoding: .utf8) else { return }
        didRunTest = true
        let delay = Double(env["MUJIAN_AUTOTEST_DELAY"] ?? "1.2") ?? 1.2
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            self?.webView.evaluateJavaScript("(function(){\n" + js + "\n})(); 'ok'", completionHandler: { _, err in
                if let err = err {
                    self?.webView.evaluateJavaScript("window.webkit.messageHandlers.mujianTest.postMessage({type:'evalerr', msg:String(\(String(reflecting: err.localizedDescription)))});", completionHandler: nil)
                }
            })
        }
    }

    private func handleTestMessage(_ body: [String: Any]) {
        let env = ProcessInfo.processInfo.environment
        guard let out = env["MUJIAN_TEST_OUT"], !out.isEmpty else { return }
        guard let data = try? JSONSerialization.data(withJSONObject: body, options: []),
              let line = String(data: data, encoding: .utf8) else { return }
        let url = URL(fileURLWithPath: out)
        if let fh = try? FileHandle(forWritingTo: url) {
            fh.seekToEndOfFile()
            fh.write((line + "\n").data(using: .utf8)!)
            try? fh.close()
        } else {
            try? (line + "\n").write(to: url, atomically: true, encoding: .utf8)
        }
    }
}
