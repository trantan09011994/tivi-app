import ImageIO
import PhotosUI
import UIKit
import UniformTypeIdentifiers

// 4.9.7 anh: bảng Ảnh nửa màn của 4.9.5/4.9.6 (PHPicker để ở mức medium) mất thanh Hủy / Thêm của iOS: chọn ảnh rồi không có nút
// nào để thêm. Giờ là bảng riêng của app: thanh trên luôn có Hủy và "Thêm (n)", thư viện ảnh của iOS nhúng bên dưới
// (iOS 17: chọn liên tục, tắt thanh chọn của PHPicker), mở thấp khoảng nửa màn, kéo lên là cao hết.
// Trả về đường dẫn file:// của ảnh đã chọn (đã đổi sang JPEG), theo thứ tự chọn; Hủy hay vuốt xuống là danh sách rỗng.
@available(iOS 17.0, *)
final class BangAnh: UIViewController, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private let toiDa: Int
  private var xong: (([String]) -> Void)?
  private var chon: [PHPickerResult] = []
  private let nutThem = UIButton(type: .system)
  private let nutHuy = UIButton(type: .system)
  private let quay = UIActivityIndicatorView(style: .medium)
  private weak var pk: PHPickerViewController?
  private let khung = UIView()

  init(toiDa: Int, xong: @escaping ([String]) -> Void) {
    self.toiDa = max(1, toiDa)
    self.xong = xong
    BangAnh.loiCuoi = ""
    super.init(nibName: nil, bundle: nil)
    modalPresentationStyle = .pageSheet
    if let sh = sheetPresentationController {
      let thap = UISheetPresentationController.Detent.Identifier("thap")
      sh.detents = [.custom(identifier: thap) { ctx in ctx.maximumDetentValue * 0.5 }, .large()]
      sh.selectedDetentIdentifier = thap
      sh.prefersGrabberVisible = true
      sh.prefersScrollingExpandsWhenScrolledToEdge = true
      sh.preferredCornerRadius = 16
    }
  }

  required init?(coder: NSCoder) { fatalError() }

  override func viewDidLoad() {
    super.viewDidLoad()
    overrideUserInterfaceStyle = .dark
    view.backgroundColor = UIColor(white: 0.11, alpha: 1)
    presentationController?.delegate = self

    var cfg = PHPickerConfiguration(photoLibrary: .shared())
    cfg.filter = .images
    cfg.selectionLimit = toiDa
    cfg.selection = .continuous
    cfg.mode = .default
    cfg.disabledCapabilities = [.selectionActions, .search, .collectionNavigation, .stagingArea]
    cfg.edgesWithoutContentMargins = .all
    let pk = PHPickerViewController(configuration: cfg)
    pk.delegate = self
    self.pk = pk
    addChild(pk)
    khung.translatesAutoresizingMaskIntoConstraints = false
    khung.clipsToBounds = true
    view.addSubview(khung)
    khung.addSubview(pk.view)
    pk.didMove(toParent: self)

    let bar = UIView()
    bar.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(bar)
    nutHuy.setTitle("Hủy", for: .normal)
    nutHuy.titleLabel?.font = .systemFont(ofSize: 17)
    nutHuy.accessibilityIdentifier = "bangAnhHuy"
    nutHuy.addTarget(self, action: #selector(huy), for: .touchUpInside)
    nutThem.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
    nutThem.accessibilityIdentifier = "bangAnhThem"
    nutThem.addTarget(self, action: #selector(them), for: .touchUpInside)
    let tieuDe = UILabel()
    tieuDe.text = toiDa > 1 ? "Chọn tối đa \(toiDa) ảnh" : "Chọn ảnh"
    tieuDe.font = .systemFont(ofSize: 15, weight: .semibold)
    tieuDe.textColor = .secondaryLabel
    for v in [nutHuy, nutThem, tieuDe, quay] as [UIView] {
      v.translatesAutoresizingMaskIntoConstraints = false
      bar.addSubview(v)
    }
    quay.hidesWhenStopped = true
    NSLayoutConstraint.activate([
      bar.topAnchor.constraint(equalTo: view.topAnchor, constant: 10),
      bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      bar.heightAnchor.constraint(equalToConstant: 48),
      nutHuy.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 18),
      nutHuy.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      nutThem.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -18),
      nutThem.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      quay.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -22),
      quay.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      tieuDe.centerXAnchor.constraint(equalTo: bar.centerXAnchor),
      tieuDe.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      khung.topAnchor.constraint(equalTo: bar.bottomAnchor),
      khung.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      khung.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      khung.bottomAnchor.constraint(equalTo: view.bottomAnchor),
    ])
    capNhat()
  }

  // 4.9.8 anh: "nhỏ hình 4 ô nhỏ hơn được hông": zoomOut() của PHPicker không ăn khi nhúng (thử máy ảo, vẫn 3 ô).
  // Cách làm: cho thư viện rộng hơn khung (nó tự xếp thêm cột) rồi thu cả khối về vừa khung. Máy ảo: rộng 402 ra 3 cột,
  // rộng 536 ra 5 cột, nên ngưỡng một ô nằm trong 100,5..107 điểm: rộng 464 là 4 cột (116 điểm một ô) trên mọi iPhone dọc.
  static let rong: CGFloat = 464
  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    guard let v = pk?.view else { return }
    let b = khung.bounds
    let w = max(b.width, BangAnh.rong), k = b.width / w
    v.transform = .identity
    v.bounds = CGRect(x: 0, y: 0, width: w, height: b.height / max(k, 0.01))
    v.center = CGPoint(x: b.midX, y: b.midY)
    v.transform = CGAffineTransform(scaleX: k, y: k)
  }

  private func capNhat() {
    nutThem.setTitle(chon.isEmpty ? "Thêm" : "Thêm (\(chon.count))", for: .normal)
    nutThem.isEnabled = !chon.isEmpty
  }

  // chọn liên tục: mỗi lần chạm ảnh, PHPicker báo cả danh sách đang chọn (không tự đóng)
  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    chon = results
    capNhat()
  }

  private func tra(_ ds: [String]) {
    let f = xong
    xong = nil
    f?(ds)
  }

  @objc private func huy() {
    dismiss(animated: true) { [weak self] in self?.tra([]) }
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { tra([]) }

  @objc private func them() {
    guard !chon.isEmpty else { return }
    nutThem.isHidden = true
    nutHuy.isEnabled = false
    quay.startAnimating()
    isModalInPresentation = true
    let ds = chon
    var ra = [String?](repeating: nil, count: ds.count)
    let nhom = DispatchGroup()
    let thuMuc = FileManager.default.temporaryDirectory.appendingPathComponent("bang-anh", isDirectory: true)
    try? FileManager.default.createDirectory(at: thuMuc, withIntermediateDirectories: true)
    let khoa = NSLock()
    for (i, r) in ds.enumerated() {
      nhom.enter()
      BangAnh.luu(r.itemProvider, vao: thuMuc) { url in
        khoa.lock(); ra[i] = url; khoa.unlock()
        nhom.leave()
      }
    }
    nhom.notify(queue: .main) { [weak self] in
      let ok = ra.compactMap { $0 }
      self?.dismiss(animated: true) { self?.tra(ok) }
    }
  }

  static var loiCuoi = ""

  // Ảnh ra file JPEG ≤ 2048 trong thư mục tạm. 4.9.7 thử máy ảo: loadObject(UIImage) có lúc không bao giờ trả về, bảng quay mãi.
  // Giờ: chép file gốc (loadFileRepresentation) rồi thu nhỏ bằng ImageIO (đã xoay đúng chiều); không được thì loadData; 25 giây
  // không xong thì bỏ ảnh đó, không bao giờ treo bảng.
  static func luu(_ p: NSItemProvider, vao thuMuc: URL, xong: @escaping (String?) -> Void) {
    let khoa = NSLock()
    var daXong = false
    let tra: (String?, String) -> Void = { u, loi in
      khoa.lock(); defer { khoa.unlock() }
      if daXong { return }
      daXong = true
      if u == nil { loiCuoi += " | " + loi }
      xong(u)
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + 25) { tra(nil, "qua 25 giay") }
    let ghi: (CGImageSource?) -> String? = { src in
      guard let src else { return nil }
      let o: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
                                kCGImageSourceThumbnailMaxPixelSize: 2048, kCGImageSourceShouldCacheImmediately: true]
      guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, o as CFDictionary),
            let data = UIImage(cgImage: cg).jpegData(compressionQuality: 0.85) else { return nil }
      let u = thuMuc.appendingPathComponent(UUID().uuidString + ".jpg")
      do { try data.write(to: u); return u.absoluteString } catch { return nil }
    }
    let quaData = {
      p.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, e in
        let u = data.flatMap { ghi(CGImageSourceCreateWithData($0 as CFData, nil)) }
        tra(u, "data: \(e?.localizedDescription ?? "khong doc duoc")")
      }
    }
    guard p.hasItemConformingToTypeIdentifier(UTType.image.identifier) else { return tra(nil, "khong phai anh") }
    p.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, e in
      // file chỉ còn trong lúc khối này chạy: đọc ngay tại đây
      if let url, let u = ghi(CGImageSourceCreateWithURL(url as CFURL, nil)) { return tra(u, "") }
      loiCuoi += " | file: \(url == nil ? "khong url" : "khong giai ma") \(e?.localizedDescription ?? "")"
      quaData()
    }
  }
}
