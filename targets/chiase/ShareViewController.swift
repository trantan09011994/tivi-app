import UIKit
import UniformTypeIdentifiers

/// Mục "Tải Video" trong menu Chia sẻ: lấy link rồi mở app chính để tải.
/// Không dùng App Group vì app được ký lại bằng Apple ID miễn phí.
@objc(ShareViewController)
final class ShareViewController: UIViewController {
  private var started = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .clear
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !started else { return }
    started = true
    readText { text in
      DispatchQueue.main.async { self.send(text) }
    }
  }

  /// Gom mọi link và đoạn chữ được chia sẻ; app chính tự tìm link video trong đó.
  private func readText(_ done: @escaping (String) -> Void) {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    let group = DispatchGroup()
    let lock = NSLock()
    var found: [String] = []
    let add = { (text: String) in
      lock.lock()
      found.append(text)
      lock.unlock()
    }
    for item in items {
      if let text = item.attributedContentText?.string { add(text) }
      for provider in item.attachments ?? [] {
        for type in [UTType.url.identifier, UTType.plainText.identifier]
        where provider.hasItemConformingToTypeIdentifier(type) {
          group.enter()
          provider.loadItem(forTypeIdentifier: type, options: nil) { value, _ in
            if let url = value as? URL {
              add(url.absoluteString)
            } else if let text = value as? String {
              add(text)
            } else if let data = value as? Data {
              add(String(decoding: data, as: UTF8.self))
            }
            group.leave()
          }
        }
      }
    }
    group.notify(queue: .main) { done(found.joined(separator: "\n")) }
  }

  private func send(_ text: String) {
    var parts = URLComponents()
    parts.scheme = "xemtivi"
    parts.host = "taivideo"
    parts.queryItems = [URLQueryItem(name: "text", value: String(text.prefix(4000)))]
    // Dấu + trong link phải mã hóa, nếu không phía app đọc thành dấu cách.
    parts.percentEncodedQuery = parts.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
    guard text.contains("http"), let url = parts.url else {
      return tell("Không thấy link", "Nội dung này không có link video.")
    }
    openApp(url) { opened in
      if opened { self.finish() } else { self.copyInstead(text) }
    }
  }

  /// Extension không được gọi thẳng UIApplication.open, nên tìm nó qua chuỗi responder.
  private func openApp(_ url: URL, _ done: @escaping (Bool) -> Void) {
    typealias Open = @convention(c) (NSObject, Selector, NSURL, NSDictionary, @escaping @convention(block) (Bool) -> Void) -> Void
    let selector = NSSelectorFromString("openURL:options:completionHandler:")
    var responder: UIResponder? = self
    while let current = responder {
      if let app = current as? UIApplication, app.responds(to: selector) {
        let open = unsafeBitCast(app.method(for: selector), to: Open.self)
        open(app, selector, url as NSURL, NSDictionary(), done)
        return
      }
      responder = current.next
    }
    done(false)
  }

  /// Không mở được app chính: để link vào bộ nhớ tạm, app sẽ đọc khi được mở.
  private func copyInstead(_ text: String) {
    UIPasteboard.general.string = text
    tell("Đã copy link", "Mở Xem Tivi > Tải Video để bắt đầu tải.")
  }

  private func tell(_ title: String, _ message: String) {
    let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
    alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in self.finish() })
    present(alert, animated: true)
  }

  private func finish() {
    extensionContext?.completeRequest(returningItems: nil)
  }
}
