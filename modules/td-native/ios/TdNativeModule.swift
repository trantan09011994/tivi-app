import ExpoModulesCore
import WidgetKit

// Widget Tiến độ phim: lưu số PC tóm tắt + địa chỉ PC vào nhóm chia sẻ, báo widget vẽ lại (giống VideoQueue.widgetSave của Xem Tivi 4.8.4).
public final class TdNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TdNative")
    Function("widgetSave") { (json: String, url: String, key: String) in
      let g = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String])?.first ?? "group.com.trantan.tiendophim"
      guard let d = UserDefaults(suiteName: g) else { return }
      if !json.isEmpty { d.set(json, forKey: "td.widget") }
      if !url.isEmpty { d.set(url, forKey: "td.url"); d.set(key, forKey: "td.key") }
      WidgetCenter.shared.reloadTimelines(ofKind: "TiendoPhim")
    }
  }
}
