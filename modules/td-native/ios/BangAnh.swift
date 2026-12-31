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
  private let nutTep = UIButton(type: .system)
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
    pk.view.translatesAutoresizingMaskIntoConstraints = false
    pk.didMove(toParent: self)

    let bar = UIView()
    bar.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(bar)
    nutHuy.setTitle("Hủy", for: .normal)
    nutHuy.titleLabel?.font = .systemFont(ofSize: 17)
    nutHuy.accessibilityIdentifier = "bangAnhHuy"
    nutHuy.addTarget(self, action: #selector(huy), for: .touchUpInside)
    // Claude 1.4 anh: "vẫn mở lên là hiện ảnh ngay, thêm 1 nút nhỏ chọn tệp thôi": nút "Tệp" nhỏ cạnh Hủy, chạm là đóng bảng
    // và trả về dấu "__tep__" để trang chat mở bảng Tệp của iOS.
    var ct = UIButton.Configuration.tinted()
    ct.image = UIImage(systemName: "doc", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .semibold))
    ct.imagePadding = 4
    ct.title = "Tệp"
    ct.cornerStyle = .capsule
    ct.contentInsets = NSDirectionalEdgeInsets(top: 5, leading: 10, bottom: 5, trailing: 10)
    ct.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { a in var b = a; b.font = .systemFont(ofSize: 14, weight: .semibold); return b }
    nutTep.configuration = ct
    nutTep.accessibilityIdentifier = "bangAnhTep"
    nutTep.addTarget(self, action: #selector(tep), for: .touchUpInside)
    nutThem.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
    nutThem.accessibilityIdentifier = "bangAnhThem"
    nutThem.addTarget(self, action: #selector(them), for: .touchUpInside)
    let tieuDe = UILabel()
    tieuDe.text = toiDa > 1 ? "Tối đa \(toiDa) ảnh" : "Chọn ảnh"
    tieuDe.font = .systemFont(ofSize: 15, weight: .semibold)
    tieuDe.textColor = .secondaryLabel
    for v in [nutHuy, nutTep, nutThem, tieuDe, quay] as [UIView] {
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
      nutTep.leadingAnchor.constraint(equalTo: nutHuy.trailingAnchor, constant: 12),
      nutTep.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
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
      pk.view.topAnchor.constraint(equalTo: khung.topAnchor),
      pk.view.leadingAnchor.constraint(equalTo: khung.leadingAnchor),
      pk.view.trailingAnchor.constraint(equalTo: khung.trailingAnchor),
      pk.view.bottomAnchor.constraint(equalTo: khung.bottomAnchor),
    ])
    capNhat()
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

  @objc private func tep() {
    dismiss(animated: true) { [weak self] in self?.tra(["__tep__"]) }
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

  // Ảnh ra file JPEG ≤ 2048 trong thư mục tạm. Máy ảo: thỉnh thoảng một lệnh đọc không bao giờ trả về.
  // 4.9.8: xin đúng kiểu file ảnh đã có (heic, jpeg...) chứ không xin "ảnh" chung (iOS phải đổi kiểu, có lúc kẹt);
  // 6 giây chưa xong thì chạy thêm cách đọc thứ hai song song, 12 giây thì cách thứ ba; cách nào xong trước thì dùng; 40 giây bỏ.
  static func luu(_ p: NSItemProvider, vao thuMuc: URL, xong: @escaping (String?) -> Void) {
    let khoa = NSLock()
    var daXong = false
    let t0 = Date()
    let tra: (String?, String) -> Void = { u, loi in
      khoa.lock(); defer { khoa.unlock() }
      if daXong { return }
      if u == nil && !loi.hasPrefix("het") { loiCuoi += " | " + loi; return }  // một cách hỏng thì chờ cách khác
      daXong = true
      loiCuoi += u == nil ? " | " + loi : String(format: " | %.1fs", Date().timeIntervalSince(t0))
      xong(u)
    }
    let ghi: (CGImageSource?) -> String? = { src in
      guard let src else { return nil }
      let o: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
                                kCGImageSourceThumbnailMaxPixelSize: 2048, kCGImageSourceShouldCacheImmediately: true]
      guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, o as CFDictionary),
            let data = UIImage(cgImage: cg).jpegData(compressionQuality: 0.85) else { return nil }
      let u = thuMuc.appendingPathComponent(UUID().uuidString + ".jpg")
      do { try data.write(to: u); return u.absoluteString } catch { return nil }
    }
    let kieu = p.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .image) == true } ?? UTType.image.identifier
    guard p.hasItemConformingToTypeIdentifier(UTType.image.identifier) else { return tra(nil, "het: khong phai anh") }
    p.loadFileRepresentation(forTypeIdentifier: kieu) { url, e in
      // file chỉ còn trong lúc khối này chạy: đọc ngay tại đây
      if let url, let u = ghi(CGImageSourceCreateWithURL(url as CFURL, nil)) { return tra(u, "") }
      tra(nil, "file \(kieu): \(e?.localizedDescription ?? "khong giai ma")")
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + 6) {
      khoa.lock(); let xongRoi = daXong; khoa.unlock()
      if xongRoi { return }
      p.loadDataRepresentation(forTypeIdentifier: kieu) { data, e in
        tra(data.flatMap { ghi(CGImageSourceCreateWithData($0 as CFData, nil)) }, "data: \(e?.localizedDescription ?? "khong giai ma")")
      }
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + 12) {
      khoa.lock(); let xongRoi = daXong; khoa.unlock()
      if xongRoi || !p.canLoadObject(ofClass: UIImage.self) { return }
      p.loadObject(ofClass: UIImage.self) { obj, e in
        let d = (obj as? UIImage)?.jpegData(compressionQuality: 0.9)
        tra(d.flatMap { ghi(CGImageSourceCreateWithData($0 as CFData, nil)) }, "object: \(e?.localizedDescription ?? "khong co anh")")
      }
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + 40) { tra(nil, "het 40 giay") }
  }
}
