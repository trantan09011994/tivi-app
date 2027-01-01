import CoreMotion
import Foundation

/// Máy đang được cầm đứng hay ngang, đo bằng cảm biến nghiêng (5 lần mỗi giây, gần như không tốn pin, không cần xin quyền).
/// Không dùng UIDevice.orientation vì iOS ngưng báo khi người dùng bật khóa dọc.
@MainActor
final class HuongTay {
  static let shared = HuongTay()
  private let cam = CMMotionManager()
  private var bao: ((String) -> Void)?
  private var dang = ""
  private var moi = ""
  private var lan = 0

  /// Bật lại thì luôn báo hướng đang cầm một lần.
  func bat(_ f: @escaping (String) -> Void) {
    bao = f
    dang = ""
    moi = ""
    lan = 0
    guard cam.isAccelerometerAvailable, !cam.isAccelerometerActive else { return }
    cam.accelerometerUpdateInterval = 0.2
    cam.startAccelerometerUpdates(to: .main) { [weak self] d, _ in
      guard let a = d?.acceleration else { return }
      MainActor.assumeIsolated { self?.nhan(a.x, a.y) }
    }
  }

  func tat() {
    bao = nil
    cam.stopAccelerometerUpdates()
  }

  /// Hướng rõ hẳn mới tính, nghiêng dở chừng hay đặt nằm trên bàn thì giữ nguyên. 'trai': cạnh trái máy quay xuống đất.
  static func huong(_ x: Double, _ y: Double) -> String? {
    let a = abs(x)
    let b = abs(y)
    if max(a, b) < 0.45 { return nil }
    if a > b * 1.6 { return x < 0 ? "trai" : "phai" }
    if y < 0, b > a * 1.6 { return "doc" }
    return nil
  }

  /// Ba lần đo liền nhau cùng một hướng (khoảng nửa giây) mới báo, để rung tay không làm màn nhảy.
  func nhan(_ x: Double, _ y: Double) {
    guard let h = Self.huong(x, y) else {
      lan = 0
      return
    }
    lan = h == moi ? lan + 1 : 1
    moi = h
    guard lan >= 3, h != dang else { return }
    dang = h
    NhatKy.shared.ghi("XOAY", h)
    bao?(h)
  }
}
