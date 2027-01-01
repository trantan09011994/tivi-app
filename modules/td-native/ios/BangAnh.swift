import AVFoundation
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
  // 1.4.7 anh: "hiện % khi nén video": chữ nhỏ cạnh vòng quay, đọc tiến độ mỗi 0,25 giây
  private let nhanTD = UILabel()
  private var henTD: Timer?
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
      // 1.4.5 anh: "phần thêm ảnh hiện cỡ 2 hàng ảnh để vừa tay thôi": cao = dải trên 44 + đúng 2 hàng ô vuông (3 cột) của thư viện
      let rong = UIScreen.main.bounds.width
      let cao2 = 44 + 2 * ((rong - 4) / 3) + 6
      sh.detents = [.custom(identifier: thap) { ctx in min(cao2, ctx.maximumDetentValue * 0.6) }, .large()]
      sh.selectedDetentIdentifier = thap
      sh.prefersGrabberVisible = false // 1.4.2 anh: "nút tệp bị kẹt với thanh kéo, bỏ luôn thanh kéo"; vuốt xuống vẫn đóng, vuốt lên vẫn mở rộng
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
    cfg.filter = .any(of: [.images, .videos]) // 1.4.3 anh: "gửi được video"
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
    // Claude 1.4 anh: "bỏ chữ tối đa 10 ảnh để nút tệp ngay giữa đó to dễ bấm": nút "Chọn tệp" to giữa thanh trên, chạm là đóng bảng
    // và trả về dấu "__tep__" để trang chat mở bảng Tệp của iOS.
    // anh: "biểu tượng nút tệp là được khỏi ghi chữ": chỉ hình thư mục xanh như app Tệp, to, vùng chạm rộng
    // anh 1.4: "nút tệp làm xấu to quá": biểu tượng nhỏ cỡ chữ Hủy, nằm trong viên xám mờ; vùng chạm vẫn rộng (44 pt)
    var ct = UIButton.Configuration.plain() // 1.4.2 anh: "bỏ nền tệp": chỉ còn biểu tượng
    ct.image = UIImage(systemName: "folder", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .medium))
    ct.baseForegroundColor = .systemBlue
    ct.cornerStyle = .capsule
    ct.contentInsets = NSDirectionalEdgeInsets(top: 3, leading: 16, bottom: 3, trailing: 16)
    nutTep.configuration = ct
    nutTep.accessibilityIdentifier = "bangAnhTep"
    nutTep.accessibilityLabel = "Chọn tệp"
    nutTep.addTarget(self, action: #selector(tep), for: .touchUpInside)
    nutThem.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
    nutThem.accessibilityIdentifier = "bangAnhThem"
    nutThem.addTarget(self, action: #selector(them), for: .touchUpInside)
    nhanTD.font = .monospacedDigitSystemFont(ofSize: 14, weight: .regular)
    nhanTD.textColor = .secondaryLabel
    nhanTD.isHidden = true
    for v in [nutHuy, nutTep, nutThem, quay, nhanTD] as [UIView] {
      v.translatesAutoresizingMaskIntoConstraints = false
      bar.addSubview(v)
    }
    quay.hidesWhenStopped = true
    NSLayoutConstraint.activate([
      bar.topAnchor.constraint(equalTo: view.topAnchor), // 1.4.3 anh: "viền đen cao lên tí, 3 nút cân đối trên dưới"
      bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      bar.heightAnchor.constraint(equalToConstant: 44),
      nutHuy.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 18),
      nutHuy.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      nutTep.centerXAnchor.constraint(equalTo: bar.centerXAnchor),
      nutTep.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      nutTep.heightAnchor.constraint(greaterThanOrEqualToConstant: 28),
      nutThem.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -18),
      nutThem.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      quay.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -22),
      quay.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
      nhanTD.trailingAnchor.constraint(equalTo: quay.leadingAnchor, constant: -8),
      nhanTD.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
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
    BangAnh.datTD("")
    nhanTD.isHidden = false
    nhanTD.text = ""
    henTD = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in self?.nhanTD.text = BangAnh.docTD() }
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
      self?.henTD?.invalidate()
      self?.henTD = nil
      BangAnh.datTD("")
      let ok = ra.compactMap { $0 }
      self?.dismiss(animated: true) { self?.tra(ok) }
    }
  }

  static var loiCuoi = ""

  // tiến độ video đang xử lý (chữ hiện trong thanh trên của bảng)
  private static let khoaTD = NSLock()
  private static var chuTD = ""
  static func datTD(_ c: String) { khoaTD.lock(); chuTD = c; khoaTD.unlock() }
  static func docTD() -> String { khoaTD.lock(); defer { khoaTD.unlock() }; return chuTD }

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
    if p.hasItemConformingToTypeIdentifier(UTType.movie.identifier) { return luuVideo(p, vao: thuMuc, xong: tra) }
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

  // 1.4.3: video ra file .mp4 720p (H.264) trong thư mục tạm cho nhẹ; đổi không được thì giữ file gốc. Bỏ sau 120 giây.
  static func luuVideo(_ p: NSItemProvider, vao thuMuc: URL, xong tra: @escaping (String?, String) -> Void) {
    let kieu = p.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .movie) == true } ?? UTType.movie.identifier
    // 1.4.7: video dài phải nén lại nên cho tới 5 phút
    DispatchQueue.global().asyncAfter(deadline: .now() + 300) { tra(nil, "het 300 giay video") }
    p.loadFileRepresentation(forTypeIdentifier: kieu) { url, e in
      guard let url else { return tra(nil, "het video: \(e?.localizedDescription ?? "khong doc duoc")") }
      // file chỉ còn trong lúc khối này chạy: chép ra trước
      let goc = thuMuc.appendingPathComponent(UUID().uuidString + "." + (url.pathExtension.isEmpty ? "mov" : url.pathExtension.lowercased()))
      do { try FileManager.default.copyItem(at: url, to: goc) } catch { return tra(nil, "het video: chep loi") }
      let ra = thuMuc.appendingPathComponent(UUID().uuidString + ".mp4")
      guard let ex = AVAssetExportSession(asset: AVURLAsset(url: goc), presetName: AVAssetExportPreset1280x720) else { return tra(goc.absoluteString, "") }
      ex.outputURL = ra
      ex.outputFileType = .mp4
      ex.shouldOptimizeForNetworkUse = true
      let hen = DispatchSource.makeTimerSource(queue: .global())
      hen.schedule(deadline: .now(), repeating: 0.25)
      hen.setEventHandler { if ex.status == .exporting || ex.status == .waiting { datTD("Đang đổi video \(Int(ex.progress * 100))%") } }
      hen.resume()
      ex.exportAsynchronously {
        hen.cancel()
        let xong720 = ex.status == .completed
        let coRa = xong720 ? ra : goc
        // 1.4.7 anh: "có fix được hông" (video lớn hơn 30 MB bị bỏ): bản 720p còn nặng quá thì nén lại từ file gốc
        // theo đúng dung lượng (tự hạ bitrate, rồi hạ cỡ hình 960 / 854 nếu cần) cho vừa dưới 28 MB.
        let co = (try? FileManager.default.attributesOfItem(atPath: coRa.path)[.size] as? NSNumber)?.int64Value ?? 0
        if co <= gioiHan { if xong720 { try? FileManager.default.removeItem(at: goc) }; return tra(coRa.absoluteString, "") }
        let ra2 = thuMuc.appendingPathComponent(UUID().uuidString + ".mp4")
        nenVideo(goc, ra: ra2, gioiHan: gioiHan) { ok, _ in
          if ok {
            try? FileManager.default.removeItem(at: goc)
            if xong720 { try? FileManager.default.removeItem(at: ra) }
            tra(ra2.absoluteString, "")
          } else {
            try? FileManager.default.removeItem(at: ra2)
            tra(coRa.absoluteString, "")
          }
        }
      }
    }
  }

  static let gioiHan: Int64 = 28 * 1024 * 1024

  /// Nén video về dưới `gioiHan` byte: H.264 với bitrate tính từ độ dài, AAC 64 kbps; không nén được (quá dài) thì báo false.
  static func nenVideo(_ src: URL, ra: URL, gioiHan: Int64, xong: @escaping (Bool, String) -> Void) {
    let asset = AVURLAsset(url: src)
    guard let vt = asset.tracks(withMediaType: .video).first else { return xong(false, "khong co hinh") }
    let dur = CMTimeGetSeconds(asset.duration)
    guard dur > 0 else { return xong(false, "dai 0") }
    let aBit = 64_000.0
    let vBit = Double(gioiHan) * 8 * 0.9 / dur - aBit
    if vBit < 200_000 { return xong(false, "dai qua") }
    let canh: CGFloat = vBit >= 2_000_000 ? 1280 : vBit >= 1_000_000 ? 960 : 854
    let ns = vt.naturalSize
    let k = min(1, canh / max(ns.width, ns.height, 1))
    func chan(_ x: CGFloat) -> Int { max(2, Int((x * k / 2).rounded()) * 2) }
    do {
      let reader = try AVAssetReader(asset: asset)
      let writer = try AVAssetWriter(outputURL: ra, fileType: .mp4)
      writer.shouldOptimizeForNetworkUse = true
      let vOut = AVAssetReaderTrackOutput(track: vt, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
      vOut.alwaysCopiesSampleData = false
      guard reader.canAdd(vOut) else { return xong(false, "doc hinh") }
      reader.add(vOut)
      let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: chan(ns.width),
        AVVideoHeightKey: chan(ns.height),
        AVVideoScalingModeKey: AVVideoScalingModeResizeAspectFill,
        AVVideoCompressionPropertiesKey: [
          AVVideoAverageBitRateKey: Int(vBit),
          AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
          AVVideoMaxKeyFrameIntervalKey: 60,
        ],
      ])
      vIn.transform = vt.preferredTransform
      vIn.expectsMediaDataInRealTime = false
      guard writer.canAdd(vIn) else { return xong(false, "ghi hinh") }
      writer.add(vIn)
      var aOut: AVAssetReaderTrackOutput?
      var aIn: AVAssetWriterInput?
      if let at = asset.tracks(withMediaType: .audio).first {
        var kenh = 2, tanSo = 44100.0
        if let f = at.formatDescriptions.first, let d = CMAudioFormatDescriptionGetStreamBasicDescription(f as! CMAudioFormatDescription)?.pointee {
          kenh = max(1, min(2, Int(d.mChannelsPerFrame)))
          if d.mSampleRate > 0 { tanSo = min(48000, d.mSampleRate) }
        }
        let o = AVAssetReaderTrackOutput(track: at, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
        let i = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVNumberOfChannelsKey: kenh, AVSampleRateKey: tanSo, AVEncoderBitRateKey: Int(aBit)])
        i.expectsMediaDataInRealTime = false
        if reader.canAdd(o), writer.canAdd(i) { reader.add(o); writer.add(i); aOut = o; aIn = i }
      }
      guard reader.startReading(), writer.startWriting() else { return xong(false, "khong bat dau") }
      writer.startSession(atSourceTime: .zero)
      let g = DispatchGroup()
      func bom(_ o: AVAssetReaderTrackOutput, _ i: AVAssetWriterInput, _ ten: String) {
        g.enter()
        var het = false
        i.requestMediaDataWhenReady(on: DispatchQueue(label: ten)) {
          if het { return }
          while i.isReadyForMoreMediaData {
            if let sb = o.copyNextSampleBuffer(), i.append(sb) {
              if ten == "nen.hinh" {
                let pts = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sb))
                if pts.isFinite { datTD("Đang nén video \(min(99, max(0, Int(pts / dur * 100))))%") }
              }
              continue
            }
            het = true
            i.markAsFinished()
            g.leave()
            return
          }
        }
      }
      datTD("Đang nén video 0%")
      bom(vOut, vIn, "nen.hinh")
      if let o = aOut, let i = aIn { bom(o, i, "nen.tieng") }
      g.notify(queue: .global()) {
        if reader.status == .failed || writer.status == .failed {
          reader.cancelReading()
          writer.cancelWriting()
          return xong(false, "nen loi")
        }
        writer.finishWriting {
          let co = (try? FileManager.default.attributesOfItem(atPath: ra.path)[.size] as? NSNumber)?.int64Value ?? 0
          xong(writer.status == .completed && co > 0 && co <= gioiHan + 2 * 1024 * 1024, writer.error?.localizedDescription ?? "")
        }
      }
    } catch { xong(false, error.localizedDescription) }
  }
}
