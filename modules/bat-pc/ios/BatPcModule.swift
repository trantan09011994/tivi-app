import AVFoundation
import ExpoModulesCore

// Bật PC từ xa, phần máy chờ (iPhone 6s). Giao thức: bat-pc/GIAO-THUC.md bản 1.
// Khóa nằm trong một file 0600 ở Library/Application Support/batpc (thư mục này không hiện trong app Tệp).
// Tiến trình chờ `batpcd` nằm trong app, chạy quyền root, đọc khóa từ file đó.
private let dir: URL = {
  let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("batpc")
  try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
  return d
}()
private let conf = dir.appendingPathComponent("cau-hinh.json")
private let stateFile = dir.appendingPathComponent("trang-thai.json")

private func load(_ u: URL) -> [String: Any]? {
  guard let d = try? Data(contentsOf: u) else { return nil }
  return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
}

private func bootTime() -> Double {
  var t = timeval()
  var n = MemoryLayout<timeval>.size
  return sysctlbyname("kern.boottime", &t, &n, nil, 0) == 0 ? Double(t.tv_sec) : 0
}

private func store(_ o: [String: Any]) throws {
  let tmp = dir.appendingPathComponent("moi.json")
  try? FileManager.default.removeItem(at: tmp)
  let d = try JSONSerialization.data(withJSONObject: o)
  guard FileManager.default.createFile(atPath: tmp.path, contents: d, attributes: [.posixPermissions: 0o600]) else {
    throw Exception(name: "BatPc", description: "Không ghi được khóa vào máy")
  }
  guard rename(tmp.path, conf.path) == 0 else {
    throw Exception(name: "BatPc", description: "Không ghi được khóa vào máy")
  }
}

// Chạy quyền root: các hàm này không có trong bộ công cụ công khai nên lấy lúc chạy.
private typealias PersonaFn = @convention(c) (UnsafeMutableRawPointer, UInt32, UInt32) -> Int32
private typealias IdFn = @convention(c) (UnsafeMutableRawPointer, UInt32) -> Int32

private func spawn() -> Int32 {
  guard let bin = Bundle.main.path(forResource: "batpcd", ofType: nil) else { return -1 }
  var attr: posix_spawnattr_t?
  posix_spawnattr_init(&attr)
  defer { posix_spawnattr_destroy(&attr) }
  let any = UnsafeMutableRawPointer(bitPattern: -2) // RTLD_DEFAULT
  guard let a = dlsym(any, "posix_spawnattr_set_persona_np"),
    let b = dlsym(any, "posix_spawnattr_set_persona_uid_np"),
    let c = dlsym(any, "posix_spawnattr_set_persona_gid_np") else { return -2 }
  withUnsafeMutablePointer(to: &attr) { p in
    let r = UnsafeMutableRawPointer(p)
    _ = unsafeBitCast(a, to: PersonaFn.self)(r, 99, 1)
    _ = unsafeBitCast(b, to: IdFn.self)(r, 0)
    _ = unsafeBitCast(c, to: IdFn.self)(r, 0)
  }
  var argv: [UnsafeMutablePointer<CChar>?] = [strdup(bin), strdup(conf.path), nil]
  defer { argv.forEach { free($0) } }
  var pid: pid_t = 0
  return posix_spawn(&pid, bin, nil, &attr, &argv, nil)
}

public class BatPcModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BatPc")

    // Không trả khóa ra ngoài, chỉ cho biết đã ghép chưa.
    Function("info") { () -> [String: Any] in
      let c = load(conf)
      let s = load(stateFile)
      let pid = (s?["pid"] as? NSNumber)?.int32Value ?? 0
      // Tiến trình của root: gửi tín hiệu 0 bị từ chối (EPERM) nghĩa là vẫn đang chạy.
      // Số tiến trình ghi trước lần khởi động máy gần nhất thì bỏ.
      let at = (s?["at"] as? NSNumber)?.doubleValue ?? 0
      let alive = pid > 0 && at > bootTime() && (kill(pid, 0) == 0 || errno == EPERM)
      return [
        "paired": c?["k"] != nil,
        "on": (c?["on"] as? NSNumber)?.boolValue ?? false,
        "mac": c?["mac"] as? String ?? "",
        "alive": alive,
        "build": c?["build"] as? String ?? "",
        "up": alive && Date().timeIntervalSince1970 - at < 240 && ((s?["up"] as? NSNumber)?.boolValue ?? false),
        "wake": (s?["wake"] as? NSNumber)?.doubleValue ?? 0,
        "say": s?["say"] as? String ?? "",
      ]
    }

    // `build` đổi thì bản chờ cũ tự thoát, nhường bản đi kèm app mới.
    Function("pair") { (k: String, mac: String, build: String) -> Void in
      try store(["v": 1, "k": k, "mac": mac, "on": true, "build": build])
    }

    Function("setOn") { (on: Bool, build: String) -> Void in
      guard var c = load(conf) else { return }
      c["on"] = on
      c["build"] = build
      try store(c)
    }

    Function("forget") { () -> Void in
      _ = try? FileManager.default.removeItem(at: conf)
    }

    // 0 là đã gọi được; số khác là mã lỗi của iPhone.
    Function("start") { () -> Int32 in
      return spawn()
    }

    AsyncFunction("askCamera") { (promise: Promise) in
      AVCaptureDevice.requestAccess(for: .video) { ok in promise.resolve(ok) }
    }

    View(BatPcScanView.self) {
      Events("onCode")
    }
  }
}

final class BatPcScanView: ExpoView, AVCaptureMetadataOutputObjectsDelegate {
  let onCode = EventDispatcher()
  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "batpc.scan")
  private lazy var preview = AVCaptureVideoPreviewLayer(session: session)
  private var last = ""

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    preview.videoGravity = .resizeAspectFill
    layer.addSublayer(preview)
    queue.async { [weak self] in self?.setUp() }
  }

  private func setUp() {
    guard let cam = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: cam), session.canAddInput(input) else { return }
    session.beginConfiguration()
    session.addInput(input)
    let out = AVCaptureMetadataOutput()
    if session.canAddOutput(out) {
      session.addOutput(out)
      out.setMetadataObjectsDelegate(self, queue: .main)
      if out.availableMetadataObjectTypes.contains(.qr) { out.metadataObjectTypes = [.qr] }
    }
    session.commitConfiguration()
    session.startRunning()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    preview.frame = bounds
  }

  override func willMove(toWindow newWindow: UIWindow?) {
    super.willMove(toWindow: newWindow)
    let s = session
    let on = newWindow != nil
    queue.async {
      if on, !s.inputs.isEmpty, !s.isRunning { s.startRunning() }
      if !on, s.isRunning { s.stopRunning() }
    }
  }

  func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
    guard let t = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue, t != last else { return }
    last = t
    onCode(["text": t])
  }
}
