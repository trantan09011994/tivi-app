import UIKit
import WebKit

// Mô phỏng trang Claude trong Xem Tivi: WebView trong khung, bàn phím mở/đóng.
// -mode moi : 4.9.3, đáy khung WebView = mép trên bàn phím (paddingBottom = chiều cao phím), window giữ ở 0.
// -mode cu  : 4.9.2, khung giữ nguyên (đáy chừa vạch vuốt), phím che; sau khi phím mở 60 ms báo resize + scrollIntoView,
//             phím đóng 400 ms thì scrollTo(0,0).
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
  let moi = !ProcessInfo.processInfo.arguments.contains("cu")
  var web: WKWebView!
  var day: NSLayoutConstraint!
  var kb: CGFloat = 0
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    let cfg = WKWebViewConfiguration()
    let khoa = "if (window.__khoa) {} else { window.__khoa = 1; window.addEventListener('scroll', function(){ if (window.scrollY || window.scrollX) window.scrollTo(0,0); }, { passive: true }); }"
    if moi { cfg.userContentController.addUserScript(WKUserScript(source: khoa, injectionTime: .atDocumentEnd, forMainFrameOnly: true)) }
    web = WKWebView(frame: .zero, configuration: cfg)
    web.isOpaque = false
    web.backgroundColor = .black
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
    nc.addObserver(self, selector: #selector(hien(_:)), name: UIResponder.keyboardDidShowNotification, object: nil)
    nc.addObserver(self, selector: #selector(an(_:)), name: UIResponder.keyboardDidHideNotification, object: nil)
  }
  @objc func hien(_ n: Notification) {
    let r = (n.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue ?? .zero
    kb = r.height
    if moi {
      day.constant = -kb
      web.evaluateJavaScript("window.scrollTo(0,0);true;")
    } else {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) {
        self.web.evaluateJavaScript("(function(){try{window.dispatchEvent(new Event('resize'));if(window.visualViewport)window.visualViewport.dispatchEvent(new Event('resize'));var a=document.activeElement;if(a&&a!==document.body&&a.scrollIntoView)a.scrollIntoView({block:\"nearest\"});}catch(e){}})();true;")
      }
    }
  }
  @objc func an(_ n: Notification) {
    kb = 0
    if moi { day.constant = -34 } else {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { if self.kb == 0 { self.web.evaluateJavaScript("window.scrollTo(0,0);true;") } }
    }
  }
}
