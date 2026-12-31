import Security
import ExpoModulesCore
import UIKit
import UserNotifications
import WidgetKit

public final class VideoQueueModule: Module {
  private var grace: UIBackgroundTaskIdentifier = .invalid

  public func definition() -> ModuleDefinition {
    Name("VideoQueue")
    Events("onChange", "onLan")

    OnCreate {
      // Bản 1.8.3 tới 1.8.5 có lưu mã Apify trong Keychain, nay không dùng nữa: xóa khỏi máy.
      SecItemDelete([
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.trantan.taivideo.apify",
      ] as CFDictionary)
      DownloadQueue.shared.setListener { [weak self] json in
        self?.sendEvent("onChange", ["json": json])
      }
      LanShare.shared.setListener { [weak self] json in
        self?.sendEvent("onLan", ["json": json])
      }
    }

    OnDestroy {
      DownloadQueue.shared.setListener(nil)
      LanShare.shared.setListener(nil)
    }

    // ---- 4.9.7: bảng Ảnh của chat Claude (BangAnh.swift): thanh Hủy / Thêm (n) luôn thấy, mở nửa màn. iOS 16 trả nil để JS dùng bảng cũ.
    AsyncFunction("chonAnh") { (toiDa: Int, promise: Promise) in
      DispatchQueue.main.async {
        guard #available(iOS 17.0, *) else { return promise.resolve(nil) }
        guard let vc = self.appContext?.utilities?.currentViewController() else { return promise.resolve(nil) }
        let bang = BangAnh(toiDa: toiDa) { ds in promise.resolve(ds) }
        vc.present(bang, animated: true)
      }
    }

    // ---- Widget Tiến độ phim (2026-12-24): lưu số PC tóm tắt + địa chỉ PC vào nhóm chia sẻ, báo widget vẽ lại ----
    Function("widgetSave") { (json: String, url: String, key: String) in
      let g = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String])?.first ?? "group.com.trantan.xemtivi"
      guard let d = UserDefaults(suiteName: g) else { return }
      if !json.isEmpty { d.set(json, forKey: "td.widget") }
      if !url.isEmpty { d.set(url, forKey: "td.url"); d.set(key, forKey: "td.key") }
      WidgetCenter.shared.reloadTimelines(ofKind: "TiendoPhim")
    }

    // ---- Gửi nhận file với app PC ----
    Function("lanStart") { LanShare.shared.start() }
    Function("lanStop") { LanShare.shared.stop() }
    Function("lanState") { () -> String in LanShare.shared.snapshot() }
    Function("lanSetName") { (name: String) in LanShare.shared.name = name }
    Function("lanSend") { (paths: [String], names: [String]) in LanShare.shared.send(paths: paths, names: names) }
    Function("lanCancel") { LanShare.shared.cancel() }

    Function("items") { () -> String in
      DownloadQueue.shared.snapshot()
    }

    Function("add") { (json: String) in
      DownloadQueue.shared.add(json: json)
    }

    Function("addAudio") { (id: String, url: String, userAgent: String) in
      DownloadQueue.shared.addAudio(id: id, url: url, userAgent: userAgent)
    }

    Function("remove") { (id: String) in
      DownloadQueue.shared.remove(id: id)
    }

    Function("retrySaves") {
      DownloadQueue.shared.retrySaves()
    }

    AsyncFunction("askNotifications") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
        promise.resolve(granted)
      }
    }

    // Xin iOS thêm khoảng 30 giây để lấy xong link nếu người dùng thoát app sớm.
    Function("beginGrace") {
      DispatchQueue.main.async { self.beginGrace() }
    }

    Function("endGrace") {
      DispatchQueue.main.async { self.endGrace() }
    }

    // Chờ bản 1080p lâu hơn 30 giây: giữ app chạy khi người dùng sang app khác.
    Function("holdAwake") {
      DispatchQueue.main.async { Awake.shared.hold() }
    }

    Function("releaseAwake") {
      DispatchQueue.main.async { Awake.shared.release() }
    }

    // iOS không có API chính thức để app tự đóng. Cách này thu app về màn hình chính
    // rồi mới kết thúc. Chỉ dùng cho app cài riêng: App Store không chấp nhận.
    Function("close") {
      DispatchQueue.main.async {
        self.hide()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { exit(0) }
      }
    }

    // Trả người dùng về app nguồn, app này ở lại nền để tải tiếp.
    Function("goBack") { (schemes: [String]) in
      DownloadQueue.shared.leaving()
      DispatchQueue.main.async { self.goBack(schemes) }
    }
  }

  /// Mở lại app nguồn bằng URL scheme đầu tiên dùng được, không có thì về màn hình chính.
  private func goBack(_ schemes: [String]) {
    guard let first = schemes.first, let url = URL(string: first) else { return hide() }
    UIApplication.shared.open(url, options: [:]) { opened in
      if !opened { self.goBack(Array(schemes.dropFirst())) }
    }
  }

  private func hide() {
    UIApplication.shared.perform(NSSelectorFromString("suspend"))
  }

  private func beginGrace() {
    guard grace == .invalid else { return }
    grace = UIApplication.shared.beginBackgroundTask(withName: "resolve-link") { [weak self] in
      self?.endGrace()
    }
  }

  private func endGrace() {
    guard grace != .invalid else { return }
    UIApplication.shared.endBackgroundTask(grace)
    grace = .invalid
  }
}

public final class VideoQueueAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    DownloadQueue.shared.start()
    return true
  }

  public func application(
    _ application: UIApplication,
    handleEventsForBackgroundURLSession identifier: String,
    completionHandler: @escaping () -> Void
  ) {
    if identifier == DownloadQueue.sessionId {
      DownloadQueue.shared.setBackgroundCompletion(completionHandler)
    } else {
      completionHandler()
    }
  }
}
