import ExpoModulesCore
import WidgetKit

// Widget Tiến độ phim: lưu số PC tóm tắt + địa chỉ PC vào nhóm chia sẻ, báo widget vẽ lại (giống VideoQueue.widgetSave của Xem Tivi 4.8.4).
public final class TdNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TdNative")
    // Claude 1.1: bảng Ảnh riêng của app (như VideoQueue.chonAnh của Xem Tivi 4.9.7): luôn có Hủy và "Thêm (n)"
    AsyncFunction("chonAnh") { (toiDa: Int, promise: Promise) in
      DispatchQueue.main.async {
        guard #available(iOS 17.0, *) else { return promise.resolve(nil) }
        guard let vc = self.appContext?.utilities?.currentViewController() else { return promise.resolve(nil) }
        let bang = BangAnh(toiDa: toiDa) { ds in promise.resolve(ds) }
        vc.present(bang, animated: true)
      }
    }
    // Claude 1.1 Sửa phim: tạo ảnh lỗi (khung hình + vòng đỏ đánh số + ghi chú), xem AnhLoi.swift
    AsyncFunction("anhLoi") { (o: [String: Any], promise: Promise) in
      AnhLoi.lam(o) { duong, loi in
        if let duong = duong { promise.resolve(duong) } else { promise.reject("E_ANH_LOI", loi ?? "Không tạo được ảnh") }
      }
    }
    // Claude 1.4.7 anh: "file trên 60 MB hông tải được": trang gửi tệp lớn từng phần 3 MB, app nối dần vào file (không giữ cả tệp trong bộ nhớ)
    AsyncFunction("noiTep") { (duong: String, b64: String, dau: Bool, promise: Promise) in
      DispatchQueue.global().async {
        guard let u = URL(string: duong), let d = Data(base64Encoded: b64) else { return promise.reject("E_NOI", "hong du lieu") }
        do {
          if dau || !FileManager.default.fileExists(atPath: u.path) { try d.write(to: u); return promise.resolve(true) }
          let h = try FileHandle(forWritingTo: u)
          defer { try? h.close() }
          try h.seekToEnd()
          try h.write(contentsOf: d)
          promise.resolve(true)
        } catch { promise.reject("E_NOI", error.localizedDescription) }
      }
    }
    Function("widgetSave") { (json: String, url: String, key: String) in
      let g = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String])?.first ?? "group.com.trantan.tiendophim"
      guard let d = UserDefaults(suiteName: g) else { return }
      if !json.isEmpty { d.set(json, forKey: "td.widget") }
      if !url.isEmpty { d.set(url, forKey: "td.url"); d.set(key, forKey: "td.key") }
      WidgetCenter.shared.reloadTimelines(ofKind: "TiendoPhim")
    }
  }
}
