import AetherEngine
import CoreText
import UIKit

struct KieuChu {
  var font = "XT01"
  var co: CGFloat = 1
  var mau = UIColor.white
  var vien: CGFloat = 2
  var nen: CGFloat = 0
  var cao: CGFloat = 0.06
  var tre: Double = 0
  /// Giữ màu, kiểu chữ có sẵn trong phụ đề .ass
  var giuMau = true

  init() {}
  init(_ d: [String: Any]) {
    func so(_ k: String, _ m: Double) -> Double { (d[k] as? NSNumber)?.doubleValue ?? m }
    font = d["font"] as? String ?? "XT01"
    co = CGFloat(min(3, max(0.4, so("co", 1))))
    vien = CGFloat(min(6, max(0, so("vien", 2))))
    nen = CGFloat(min(1, max(0, so("nen", 0))))
    cao = CGFloat(min(0.6, max(0, so("cao", 0.06))))
    tre = so("tre", 0)
    giuMau = d["giuMau"] as? Bool ?? true
    if let s = d["mau"] as? String, let v = UInt32(s.replacingOccurrences(of: "#", with: ""), radix: 16) {
      mau = UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
  }

  func uiFont(_ size: CGFloat, dam: Bool, nghieng: Bool) -> UIFont {
    let f = UIFont.fontNames(forFamilyName: font).first.flatMap { UIFont(name: $0, size: size) } ?? UIFont(name: font, size: size) ?? .systemFont(ofSize: size, weight: .semibold)
    var t: UIFontDescriptor.SymbolicTraits = f.fontDescriptor.symbolicTraits
    if dam { t.insert(.traitBold) }
    if nghieng { t.insert(.traitItalic) }
    return f.fontDescriptor.withSymbolicTraits(t).map { UIFont(descriptor: $0, size: size) } ?? f
  }
}

/// Một câu phụ đề chữ: vẽ viền trước rồi mới tô, viền bo tròn nên không ăn vào nét chữ.
private final class NhanChu: UIView {
  var chu = NSAttributedString()
  var vien: CGFloat = 0
  var nen: CGFloat = 0
  static let le: CGFloat = 10

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .clear
    isOpaque = false
    contentMode = .redraw
  }
  required init?(coder: NSCoder) { fatalError() }

  func co(_ rong: CGFloat) -> CGSize {
    let r = chu.boundingRect(with: CGSize(width: rong - Self.le * 2, height: 2000), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
    return CGSize(width: ceil(r.width) + Self.le * 2 + 2, height: ceil(r.height) + 8)
  }

  override func draw(_ rect: CGRect) {
    guard let c = UIGraphicsGetCurrentContext() else { return }
    if nen > 0 {
      c.setFillColor(UIColor.black.withAlphaComponent(nen).cgColor)
      UIBezierPath(roundedRect: bounds, cornerRadius: 6).fill()
    }
    let o = bounds.insetBy(dx: Self.le, dy: 4)
    if vien > 0 {
      let v = NSMutableAttributedString(attributedString: chu)
      let ca = NSRange(location: 0, length: v.length)
      v.removeAttribute(.foregroundColor, range: ca)
      v.addAttribute(.foregroundColor, value: UIColor.black, range: ca)
      c.saveGState()
      c.setLineJoin(.round)
      c.setLineCap(.round)
      c.setLineWidth(vien * 2)
      c.setStrokeColor(UIColor.black.cgColor)
      c.setTextDrawingMode(.stroke)
      v.enumerateAttribute(.font, in: ca) { f, r, _ in
        if let f = f as? UIFont { v.addAttribute(.strokeWidth, value: vien * 2 / f.pointSize * 100, range: r) }
      }
      v.addAttribute(.strokeColor, value: UIColor.black, range: ca)
      v.draw(with: o, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
      c.restoreGState()
    }
    chu.draw(with: o, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
  }
}

/// Lớp phụ đề nằm trên hình, không phóng theo hình nên phóng to vẫn đọc được.
final class LopPhuDe: UIView {
  var kieu = KieuChu() { didSet { ve(ep: true) } }
  var cau: [SubtitleCue] = [] { didSet { ve(ep: true) } }
  /// Khung hình thật trên màn (đã phóng), để đặt phụ đề dạng ảnh.
  var khungHinh: CGRect = .zero { didSet { if oldValue != khungHinh { ve(ep: true) } } }
  /// Chừa chỗ cho thanh điều khiển khi nó đang hiện.
  var day: CGFloat = 0 { didSet { if oldValue != day { ve(ep: true) } } }
  private var gio = 0.0
  private var dang: [Int] = []

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    clipsToBounds = true
  }
  required init?(coder: NSCoder) { fatalError() }

  override func layoutSubviews() {
    super.layoutSubviews()
    ve(ep: true)
  }

  func den(_ t: Double) {
    gio = t
    ve(ep: false)
  }

  private func ve(ep: Bool) {
    let t = gio - kieu.tre
    let hien = cau.filter { $0.startTime <= t && t < $0.endTime }
    let id = hien.map(\.id)
    if !ep, id == dang { return }
    dang = id
    subviews.forEach { $0.removeFromSuperview() }
    guard bounds.width > 40, bounds.height > 40 else { return }
    let ngan = min(bounds.width, bounds.height)
    let co = max(10, ngan * (bounds.width > bounds.height ? 0.058 : 0.046) * kieu.co)
    let le = safeAreaInsets
    let vung = bounds.inset(by: UIEdgeInsets(top: max(8, le.top), left: max(12, le.left), bottom: 0, right: max(12, le.right)))
    // Dọc màn: phụ đề bám theo khung hình; ngang màn: bám đáy màn.
    let doc = bounds.height > bounds.width && khungHinh.height > 0
    let dayVung = doc ? min(bounds.height, khungHinh.maxY) : bounds.height
    var duoi = dayVung - max(day, (doc ? khungHinh.height : bounds.height) * kieu.cao + 4)
    var tren = max(vung.minY, doc ? khungHinh.minY + 4 : vung.minY)
    for c in hien.reversed() {
      switch c.body {
      case .image(let a):
        veAnh(a)
      case .text(let s):
        dat(nhan(chuCua([SubtitleTextRun(text: s, color: nil)], co)), c.placement, vung, &tren, &duoi)
      case .richText(let r):
        dat(nhan(chuCua(r, co)), c.placement, vung, &tren, &duoi)
      }
    }
  }

  private func chuCua(_ run: [SubtitleTextRun], _ co: CGFloat) -> NSAttributedString {
    let p = NSMutableParagraphStyle()
    p.alignment = .center
    p.lineBreakMode = .byWordWrapping
    let ra = NSMutableAttributedString()
    for r in run {
      var m = kieu.mau
      if kieu.giuMau, let c = r.color { m = UIColor(red: CGFloat(c.r) / 255, green: CGFloat(c.g) / 255, blue: CGFloat(c.b) / 255, alpha: 1) }
      var a: [NSAttributedString.Key: Any] = [.font: kieu.uiFont(co, dam: r.isBold, nghieng: r.isItalic), .foregroundColor: m, .paragraphStyle: p]
      if r.isItalic { a[.obliqueness] = 0.18 }
      if r.isUnderlined { a[.underlineStyle] = NSUnderlineStyle.single.rawValue }
      if r.isStruckThrough { a[.strikethroughStyle] = NSUnderlineStyle.single.rawValue }
      ra.append(NSAttributedString(string: r.text, attributes: a))
    }
    while ra.string.hasSuffix("\n") { ra.deleteCharacters(in: NSRange(location: ra.length - 1, length: 1)) }
    return ra
  }

  private func nhan(_ s: NSAttributedString) -> NhanChu {
    let n = NhanChu()
    n.chu = s
    n.vien = kieu.vien
    n.nen = kieu.nen
    return n
  }

  private func dat(_ n: NhanChu, _ cho: SubtitleTextPlacement?, _ vung: CGRect, _ tren: inout CGFloat, _ duoi: inout CGFloat) {
    guard n.chu.length > 0 else { return }
    let s = n.co(vung.width)
    let can = cho?.alignment ?? 2
    var f = CGRect(x: vung.midX - s.width / 2, y: 0, width: s.width, height: s.height)
    if let p = cho?.position, khungHinh.width > 0 {
      let x = khungHinh.minX + p.x * khungHinh.width
      let y = khungHinh.minY + p.y * khungHinh.height
      f.origin.x = x - ([1, 4, 7].contains(can) ? 0 : [3, 6, 9].contains(can) ? s.width : s.width / 2)
      f.origin.y = y - (can >= 7 ? 0 : can >= 4 ? s.height / 2 : s.height)
      f.origin.x = min(max(f.minX, vung.minX), max(vung.minX, vung.maxX - s.width))
      f.origin.y = min(max(f.minY, vung.minY), max(vung.minY, bounds.height - s.height - 4))
    } else if can >= 7 {
      f.origin.y = tren
      tren += s.height + 2
    } else if can >= 4 {
      f.origin.y = bounds.midY - s.height / 2
    } else {
      f.origin.y = max(vung.minY, duoi - s.height)
      duoi = f.minY - 2
    }
    n.frame = f.integral
    addSubview(n)
  }

  private func veAnh(_ a: SubtitleImage) {
    guard khungHinh.width > 0 else { return }
    let v = UIImageView(image: UIImage(cgImage: a.cgImage))
    v.contentMode = .scaleToFill
    var f = CGRect(x: khungHinh.minX + a.position.minX * khungHinh.width, y: khungHinh.minY + a.position.minY * khungHinh.height, width: a.position.width * khungHinh.width, height: a.position.height * khungHinh.height)
    // Phóng full có thể đẩy phụ đề ảnh ra ngoài màn: kéo lại vào trong.
    if f.width > bounds.width { f = CGRect(x: 0, y: f.minY, width: bounds.width, height: f.height * bounds.width / f.width) }
    f.origin.x = min(max(f.minX, 0), bounds.width - f.width)
    let dayNhat = bounds.height - max(4, day)
    if f.maxY > dayNhat { f.origin.y = max(0, dayNhat - f.height) }
    v.frame = f
    addSubview(v)
  }
}

enum FontPhuDe {
  nonisolated(unsafe) private static var xong = false
  static func dangKy() {
    guard !xong else { return }
    xong = true
    guard let b = Bundle.main.url(forResource: "XemPhimFonts", withExtension: "bundle"),
      let ds = try? FileManager.default.contentsOfDirectory(at: b, includingPropertiesForKeys: nil)
    else { return }
    for u in ds where u.pathExtension == "ttf" { CTFontManagerRegisterFontsForURL(u as CFURL, .process, nil) }
  }

  /// Font người dùng tự thêm (Tài liệu/Phim/Font): trả tên họ font.
  static func rieng() -> [[String: String]] {
    let ds = (try? FileManager.default.contentsOfDirectory(at: KhoPhim.shared.thuFont, includingPropertiesForKeys: nil)) ?? []
    var ra: [[String: String]] = []
    for u in ds where KhoPhim.duoiFont.contains(u.pathExtension.lowercased()) {
      CTFontManagerRegisterFontsForURL(u as CFURL, .process, nil)
      if let d = (CTFontManagerCreateFontDescriptorsFromURL(u as CFURL) as? [CTFontDescriptor])?.first,
        let h = CTFontDescriptorCopyAttribute(d, kCTFontFamilyNameAttribute) as? String {
        ra.append(["ho": h, "ten": h, "file": "Font/" + u.lastPathComponent])
      }
    }
    return ra
  }
}
