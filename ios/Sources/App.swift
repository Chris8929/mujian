import UIKit
import WebKit

// MARK: - 入口与生命周期

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    /// iPhone：默认锁竖屏；进入播放器后由页面通过桥切换（sensor 跟随旋转 / landscape 全屏横屏 / portrait 锁回竖屏）。
    /// iPad 不使用该掩码（始终四向）。
    static var orientationMask: UIInterfaceOrientationMask = .portrait

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        true
    }

    func application(_ application: UIApplication,
                     supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        // iPad 全程四向（兼容横竖屏、分屏 / 台前调度）；iPhone 跟随页面请求的掩码
        if UIDevice.current.userInterfaceIdiom == .pad { return .all }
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

    private let version: String = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "2.1.6"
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
        if let url = URL(string: "mujian://localhost/index.html") {
            webView.load(URLRequest(url: url))
        }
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
            request: function (id, method, url, body) {
              post({ id: String(id), method: String(method || 'GET'), url: String(url || ''), body: String(body || '') });
            },
            setOrientation: function (mode) { post({ ctl: 'orientation', mode: String(mode || 'portrait') }); },
            setFullscreen: function (on) { post({ ctl: 'fullscreen', on: !!on }); }
          };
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
        if UIDevice.current.userInterfaceIdiom == .pad { return }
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

    // MARK: 沉浸式全屏（隐藏 / 恢复状态栏与 Home 指示条）

    private func setFullScreen(_ on: Bool) {
        guard fullScreen != on else { return }
        fullScreen = on
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
    }

    // MARK: 自测钩子（仅当启动环境设置 MUJIAN_AUTOTEST / MUJIAN_TEST_OUT 时生效，日常使用零影响）

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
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
