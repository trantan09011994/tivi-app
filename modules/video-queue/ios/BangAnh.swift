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

  init(toiDa: Int, xong: @escaping ([String]) -> Void) {
    self.toiDa = max(1, toiDa)
    self.xong = xong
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
    addChild(pk)
    pk.view.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(pk.view)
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
      pk.view.topAnchor.constraint(equalTo: bar.bottomAnchor),
      pk.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      pk.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      pk.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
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
    for (i, r) in ds.enumerated() {
      nhom.enter()
      BangAnh.luu(r.itemProvider, vao: thuMuc) { url in
        ra[i] = url
        nhom.leave()
      }
    }
    nhom.notify(queue: .main) { [weak self] in
      let ok = ra.compactMap { $0 }
      self?.dismiss(animated: true) { self?.tra(ok) }
    }
  }

  // Ảnh ra file JPEG trong thư mục tạm (HEIC và các kiểu khác đều đổi sang JPEG cho trang web nhận được)
  static func luu(_ p: NSItemProvider, vao thuMuc: URL, xong: @escaping (String?) -> Void) {
    let ghi: (UIImage?) -> Void = { img in
      guard let img0 = img else { return xong(nil) }
      // cạnh dài tối đa 2048 điểm ảnh như bản cũ (trang Claude nhận ảnh nhẹ hơn, gửi nhanh)
      let dai = max(img0.size.width * img0.scale, img0.size.height * img0.scale)
      var anh = img0
      if dai > 2048 {
        let k = 2048 / dai
        let sz = CGSize(width: floor(img0.size.width * img0.scale * k), height: floor(img0.size.height * img0.scale * k))
        let f = UIGraphicsImageRendererFormat.default()
        f.scale = 1
        anh = UIGraphicsImageRenderer(size: sz, format: f).image { _ in img0.draw(in: CGRect(origin: .zero, size: sz)) }
      }
      guard let data = anh.jpegData(compressionQuality: 0.85) else { return xong(nil) }
      let u = thuMuc.appendingPathComponent(UUID().uuidString + ".jpg")
      do { try data.write(to: u); xong(u.absoluteString) } catch { xong(nil) }
    }
    if p.canLoadObject(ofClass: UIImage.self) {
      p.loadObject(ofClass: UIImage.self) { obj, _ in ghi(obj as? UIImage) }
    } else if p.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
      p.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in ghi(data.flatMap { UIImage(data: $0) }) }
    } else {
      xong(nil)
    }
  }
}
