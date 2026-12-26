import UIKit
import WebKit

// Thử bàn phím trang Claude trong Xem Tivi (4.9.5). Giống app: phím sắp mở (keyboardWillShow) là đáy khung WebView
// lên ngay mép trên bàn phím; phím sắp đóng là về chỗ cũ. Mã chèn vào trang lấy nguyên từ app:
// -c494 : mã 4.9.4, -c495 : mã 4.9.5. Trang thử né bàn phím theo visualViewport như trang thật.
@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    window?.rootViewController = VC()
    window?.makeKeyAndVisible()
    return true
  }
}

class VC: UIViewController {
  var web: WKWebView!
  var day: NSLayoutConstraint!
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    let cfg = WKWebViewConfiguration()
    let ma = ProcessInfo.processInfo.arguments.contains("c494") ? "c494" : "c495"
    if let u = Bundle.main.url(forResource: ma, withExtension: "js"), let js = try? String(contentsOf: u, encoding: .utf8) {
      cfg.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
      cfg.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
    }
    web = WKWebView(frame: .zero, configuration: cfg)
    web.isOpaque = false
    web.backgroundColor = .black
    web.scrollView.bounces = false
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(web)
    day = web.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -34)
    NSLayoutConstraint.activate([
      web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
      web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      day,
    ])
    let url = Bundle.main.url(forResource: "trang", withExtension: "html")!
    web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    let nc = NotificationCenter.default
    nc.addObserver(self, selector: #selector(seMo(_:)), name: UIResponder.keyboardWillShowNotification, object: nil)
    nc.addObserver(self, selector: #selector(daMo(_:)), name: UIResponder.keyboardDidShowNotification, object: nil)
    nc.addObserver(self, selector: #selector(seDong(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
  }
  @objc func seMo(_ n: Notification) {
    let r = (n.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue ?? .zero
    day.constant = -r.height
  }
  @objc func daMo(_ n: Notification) {
    web.evaluateJavaScript("window.scrollTo(0,0);window.__xtVeMot&&window.__xtVeMot();true;")
  }
  @objc func seDong(_ n: Notification) { day.constant = -34 }
}
