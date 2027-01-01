import AetherEngine
import Combine
import ExpoModulesCore
import UIKit

/// Khung hình của phim: hình có 3 mức phóng như trình phát tivi, phụ đề nằm lớp trên và không phóng theo.
final class KhungPhim: ExpoView {
  private let hop = UIView()
  private let hinh = AetherPlayerView(frame: .zero)
  let phuDe = LopPhuDe(frame: .zero)
  private var tiLe: CGFloat = 16 / 9
  private var day: AnyCancellable?
  private var daGan = false
  private var ghiCu = ""
  /// Bảng chọn phụ đề che bên phải: phụ đề dồn sang phần còn thấy.
  var phai: CGFloat = 0 { didSet { if oldValue != phai { setNeedsLayout() } } }
  var muc = 1 { didSet { if oldValue != muc { phong(em: true) } } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black
    clipsToBounds = true
    addSubview(hop)
    hop.addSubview(hinh)
    addSubview(phuDe)
    BoPhat.shared.khung = self
    phuDe.kieu = BoPhat.shared.kieu
    gan()
  }

  func gan() {
    guard let m = BoPhat.shared.may, !daGan else { return }
    daGan = true
    m.bind(view: hinh)
    phuDe.cau = m.subtitleCues
    day = m.objectWillChange.throttle(for: .milliseconds(300), scheduler: DispatchQueue.main, latest: true).sink { [weak self] _ in self?.doTiLe() }
  }

  func go() {
    if let m = BoPhat.shared.may, daGan { m.unbind(view: hinh) }
    daGan = false
    day = nil
  }

  override func willMove(toSuperview newSuperview: UIView?) {
    super.willMove(toSuperview: newSuperview)
    if newSuperview == nil { go() } else { gan() }
  }

  private func doTiLe() {
    guard let m = BoPhat.shared.may, m.sourceVideoWidth > 0, m.sourceVideoHeight > 0 else { return }
    let t = CGFloat(m.sourceVideoWidth) * CGFloat(m.sourceVideoPixelAspectRatio) / CGFloat(m.sourceVideoHeight)
    if abs(t - tiLe) > 0.01 {
      tiLe = t
      phong(em: false)
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    phuDe.frame = CGRect(x: 0, y: 0, width: max(60, bounds.width - phai), height: bounds.height)
    phong(em: false)
  }

  /// 1 = thấy trọn hình, không chui dưới đảo động; 2 = vừa đụng đảo động; 3 = kín màn.
  /// Phim rạp (2.00 tới 2.39) rộng gần bằng màn iPhone nên vừa mở đã gần kín, phóng thêm gần như không thấy:
  /// loại này mức 1 thu vào giữa hai mép đảo động, mức 2 rộng hết màn.
  static func tiLePhong(muc: Int, w: CGFloat, h: CGFloat, tiLe: CGFloat, le: UIEdgeInsets) -> CGFloat {
    guard w > 0, h > 0 else { return 1 }
    let dw = min(w, h * tiLe)
    let dh = dw / tiLe
    let full = max(w / dw, h / dh)
    if muc >= 3 { return full }
    let mep = max(0, max(le.left, le.right) - 10)
    let safe = (w - 2 * mep) / dw
    if muc <= 1 { return min(1, safe) }
    if safe > 1.01 { return min(full, safe) }
    return full > 1.04 ? 1 : (min(1, safe) + full) / 2
  }

  private func phong(em: Bool) {
    guard bounds.width > 0, bounds.height > 0 else { return }
    let w = bounds.width
    let h = bounds.height
    let s = Self.tiLePhong(muc: muc, w: w, h: h, tiLe: tiLe, le: window?.safeAreaInsets ?? .zero)
    let x = String(format: "mức %d, màn %.0fx%.0f, hình %.3f, lề %.0f, phóng %.3f", muc, w, h, tiLe, window?.safeAreaInsets.left ?? 0, s)
    if x != ghiCu { NhatKy.shared.ghi("PHONG", x) }
    ghiCu = x
    if hop.bounds.size != bounds.size {
      hop.bounds = CGRect(origin: .zero, size: bounds.size)
      hinh.frame = hop.bounds
    }
    hop.center = CGPoint(x: w / 2, y: h / 2)
    let lam = { self.hop.transform = CGAffineTransform(scaleX: s, y: s) }
    if em {
      let a = UIViewPropertyAnimator(duration: 0.35, controlPoint1: CGPoint(x: 0.215, y: 0.61), controlPoint2: CGPoint(x: 0.355, y: 1), animations: lam)
      a.startAnimation()
    } else {
      lam()
    }
    let dw = min(w, h * tiLe) * s
    let dh = dw / tiLe
    phuDe.khungHinh = CGRect(x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh)
  }
}
