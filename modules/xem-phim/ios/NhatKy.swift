import AetherEngine
import AVFoundation
import Darwin
import UIKit

/// Nhật ký chạy của mục Xem phim, để biết vì sao máy nóng, hao pin hay giật. Cứ 5 giây một dòng khi đang mở phim hoặc nhận phim,
/// ngoài ra không chạy gì. Nằm ở Tài liệu/Nhat-ky, chỉ ra khỏi máy khi người dùng tự bấm gửi.
final class NhatKy: @unchecked Sendable {
  static let shared = NhatKy()
  static let nhip = 5.0
  private static let toiDa: UInt64 = 4 << 20

  private let q = DispatchQueue(label: "nhat-ky", qos: .utility)
  private let dir: URL
  private var file: URL { dir.appendingPathComponent("nhat-ky.txt") }
  private var cu: URL { dir.appendingPathComponent("nhat-ky-cu.txt") }
  private var h: FileHandle?
  private let gio = DateFormatter()
  private var mayDem = 0
  private var mayBo = 0
  private var cpuTruoc: (UInt64, UInt64)?
  private let host = mach_host_self()
  private var tong = Tong()

  // Chỉ dùng ở luồng chính.
  @MainActor private var dongHo: Timer?
  @MainActor private var dangXem = false
  @MainActor private var dangNhan = false
  @MainActor private var daNghe = false
  @MainActor private var lanDo = 0

  private struct Tong {
    var tu = Date(), pin = -1.0, n = 0, cpu = 0.0, cpuMax = 0.0, nhiet = 0, rot = 0, ramMax = 0
  }

  private init() {
    let fm = FileManager.default
    dir = fm.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("Nhat-ky", isDirectory: true)
    gio.locale = Locale(identifier: "en_US_POSIX")
    gio.dateFormat = "dd/MM HH:mm:ss.SSS"
  }

  // MARK: Ghi

  func ghi(_ nhan: String, _ x: String) {
    let t = Date()
    q.async { self.viet(nhan, x, t) }
  }

  private func viet(_ nhan: String, _ x: String, _ t: Date) {
    guard let h = mo() else { return }
    try? h.write(contentsOf: Data("\(gio.string(from: t)) \(nhan) \(x.replacingOccurrences(of: "\n", with: " "))\n".utf8))
  }

  private func mo() -> FileHandle? {
    let fm = FileManager.default
    if let h {
      guard ((try? h.offset()) ?? 0) > Self.toiDa else { return h }
      try? h.close()
      self.h = nil
      try? fm.removeItem(at: cu)
      try? fm.moveItem(at: file, to: cu)
    }
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    if !fm.fileExists(atPath: file.path) { fm.createFile(atPath: file.path, contents: nil) }
    h = try? FileHandle(forWritingTo: file)
    _ = try? h?.seekToEnd()
    return h
  }

  /// Gộp phần cũ và phần mới thành một file để gửi đi.
  func xuat() throws -> URL {
    try q.sync {
      let f = DateFormatter()
      f.locale = Locale(identifier: "en_US_POSIX")
      f.dateFormat = "dd-MM_HH-mm"
      let ra = FileManager.default.temporaryDirectory.appendingPathComponent("nhat-ky-xem-phim_\(f.string(from: Date())).txt")
      var d = (try? Data(contentsOf: cu)) ?? Data()
      d.append((try? Data(contentsOf: file)) ?? Data())
      guard !d.isEmpty else { throw LoiGhep("Chưa có nhật ký. Hãy xem phim một lúc rồi gửi.") }
      try d.write(to: ra, options: .atomic)
      return ra
    }
  }

  func xoa() {
    q.async {
      try? self.h?.close()
      self.h = nil
      try? FileManager.default.removeItem(at: self.cu)
      try? FileManager.default.removeItem(at: self.file)
    }
  }

  /// Dòng của bộ phát: giữ tối đa 40 dòng mỗi nhịp để file không phình và không tốn máy.
  private func dongMay(_ s: String, _ loai: EngineLog.Category) {
    let t = Date()
    q.async {
      // Chỉ ghi khi đồng hồ đang chạy; hết phim thì thôi.
      guard self.mayDem < 40 else { self.mayBo += 1; return }
      self.mayDem += 1
      self.viet("MAY", "[\(loai.rawValue)] \(s.prefix(600))", t)
    }
  }

  // MARK: Bật, tắt theo việc đang làm

  @MainActor
  func xem(_ co: Bool) {
    guard co != dangXem else { return }
    dangXem = co
    if co {
      let p = Self.pin()
      q.async { self.tong = Tong(pin: p) }
      dauPhien("XEM")
      EngineLog.structuredHandler = { s, loai, _ in
        // Từng gói, từng đoạn HLS: quá nhiều mà không nói lên gì.
        if loai != .hlsServer, loai != .muxer { NhatKy.shared.dongMay(s, loai) }
      }
    } else {
      EngineLog.structuredHandler = nil
      let p = Self.pin()
      q.async {
        let t = self.tong
        guard t.n > 0 else { return }
        self.viet("TONG", String(format: "xem %.1f phút, pin %.0f%% xuống %.0f%%, CPU trung bình %.0f%%, cao nhất %.0f%%, nóng nhất %@, RAM cao nhất %d MB, rớt %d khung", Date().timeIntervalSince(t.tu) / 60, t.pin, p, t.cpu / Double(t.n), t.cpuMax, Self.tenNhiet(t.nhiet), t.ramMax, t.rot), Date())
      }
    }
    doiDongHo()
  }

  @MainActor
  func nhan(_ co: Bool) {
    guard co != dangNhan else { return }
    dangNhan = co
    if co { dauPhien("NHAN PHIM") }
    doiDongHo()
  }

  @MainActor
  private func dauPhien(_ viec: String) {
    ngheMay()
    var u = utsname()
    uname(&u)
    let ma = withUnsafeBytes(of: &u.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    let i = Bundle.main.infoDictionary
    ghi("====", "\(viec) | Xem Tivi \(i?["CFBundleShortVersionString"] ?? "?") (\(i?["CFBundleVersion"] ?? "?")) | \(ma) iOS \(UIDevice.current.systemVersion) | màn \(UIScreen.main.maximumFramesPerSecond) Hz | \(may())")
  }

  @MainActor
  private func ngheMay() {
    guard !daNghe else { return }
    daNghe = true
    UIDevice.current.isBatteryMonitoringEnabled = true
    let nc = NotificationCenter.default
    let ds: [(Notification.Name, String)] = [
      (ProcessInfo.thermalStateDidChangeNotification, "nhiệt đổi"), (.NSProcessInfoPowerStateDidChange, "tiết kiệm pin đổi"),
      (UIDevice.batteryStateDidChangeNotification, "sạc đổi"), (UIApplication.didReceiveMemoryWarningNotification, "MÁY THIẾU RAM"),
      (UIApplication.didEnterBackgroundNotification, "ra nền"), (UIApplication.willEnterForegroundNotification, "vào lại app"),
      (AVAudioSession.interruptionNotification, "tiếng bị ngắt"), (AVAudioSession.routeChangeNotification, "đổi loa, tai nghe"),
    ]
    for (n, ten) in ds {
      nc.addObserver(forName: n, object: nil, queue: .main) { _ in
        MainActor.assumeIsolated {
          let k = NhatKy.shared
          if k.dangXem || k.dangNhan { k.ghi("SUKIEN", "\(ten) | \(k.may())") }
        }
      }
    }
  }

  @MainActor
  private func doiDongHo() {
    let can = dangXem || dangNhan
    if can, dongHo == nil {
      lanDo = 0
      q.async { self.cpuTruoc = nil }
      let t = Timer(timeInterval: Self.nhip, repeats: true) { _ in MainActor.assumeIsolated { NhatKy.shared.do5() } }
      t.tolerance = 1
      RunLoop.main.add(t, forMode: .common)
      dongHo = t
    } else if !can {
      dongHo?.invalidate()
      dongHo = nil
    }
  }

  @MainActor
  private func do5() {
    lanDo += 1
    let luong = lanDo % 6 == 1
    let nhiet = ProcessInfo.processInfo.thermalState.rawValue
    let m = may()
    let (phim, rot) = dangXem ? BoPhat.shared.soLieu() : ("", nil)
    let xem = dangXem
    let t = Date()
    q.async {
      let (cpu, ten) = Self.cpuApp(luong)
      let ram = Self.ram()
      if xem {
        self.tong.n += 1
        self.tong.cpu += cpu
        self.tong.cpuMax = max(self.tong.cpuMax, cpu)
        self.tong.nhiet = max(self.tong.nhiet, nhiet)
        self.tong.ramMax = max(self.tong.ramMax, ram)
        self.tong.rot = rot ?? self.tong.rot
      }
      self.viet("DO", String(format: "cpuApp=%.0f%% cpuMay=%.0f%% ram=%dMB ", cpu, self.cpuMay(), ram) + m + phim, t)
      if luong { self.viet("LUONG", ten, t) }
      if self.mayBo > 0 { self.viet("MAY", "(bỏ bớt \(self.mayBo) dòng)", t) }
      self.mayDem = 0
      self.mayBo = 0
    }
  }

  // MARK: Số đo của máy

  static func tenNhiet(_ n: Int) -> String { ["mát", "hơi ấm", "nóng", "rất nóng"][min(3, max(0, n))] }

  @MainActor
  private static func pin() -> Double {
    UIDevice.current.isBatteryMonitoringEnabled = true
    return Double(UIDevice.current.batteryLevel) * 100
  }

  @MainActor
  private func may() -> String {
    let p = ProcessInfo.processInfo
    let sac = [UIDevice.BatteryState.charging, .full].contains(UIDevice.current.batteryState)
    return String(format: "nhiet=%@ pin=%.0f%%%@ sang=%.0f%%%@", Self.tenNhiet(p.thermalState.rawValue), Self.pin(), sac ? "(đang sạc)" : "", UIScreen.main.brightness * 100, p.isLowPowerModeEnabled ? " tietKiemPin" : "")
  }

  private static func ram() -> Int {
    var i = task_vm_info_data_t()
    var n = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
    let k = withUnsafeMutablePointer(to: &i) { p in
      p.withMemoryRebound(to: integer_t.self, capacity: Int(n)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &n) }
    }
    return k == KERN_SUCCESS ? Int(i.phys_footprint >> 20) : 0
  }

  /// CPU của app (100% = một nhân chạy hết sức) và 5 luồng tốn nhất.
  private static func cpuApp(_ coTen: Bool) -> (Double, String) {
    var ds: thread_act_array_t?
    var n: mach_msg_type_number_t = 0
    guard task_threads(mach_task_self_, &ds, &n) == KERN_SUCCESS, let ds else { return (0, "") }
    defer {
      for i in 0..<Int(n) { mach_port_deallocate(mach_task_self_, ds[i]) }
      vm_deallocate(mach_task_self_, vm_address_t(UInt(bitPattern: ds)), vm_size_t(Int(n) * MemoryLayout<thread_t>.stride))
    }
    var tong = 0.0
    var ten: [(Double, String)] = []
    for i in 0..<Int(n) {
      var b = thread_basic_info()
      var c = mach_msg_type_number_t(MemoryLayout<thread_basic_info>.size / MemoryLayout<integer_t>.size)
      let k = withUnsafeMutablePointer(to: &b) { p in
        p.withMemoryRebound(to: integer_t.self, capacity: Int(c)) { thread_info(ds[i], thread_flavor_t(THREAD_BASIC_INFO), $0, &c) }
      }
      guard k == KERN_SUCCESS, b.flags & TH_FLAGS_IDLE == 0 else { continue }
      let v = Double(b.cpu_usage) / Double(TH_USAGE_SCALE) * 100
      tong += v
      guard coTen, v >= 1 else { continue }
      var e = thread_extended_info()
      var d = mach_msg_type_number_t(MemoryLayout<thread_extended_info>.size / MemoryLayout<integer_t>.size)
      let r = withUnsafeMutablePointer(to: &e) { p in
        p.withMemoryRebound(to: integer_t.self, capacity: Int(d)) { thread_info(ds[i], thread_flavor_t(THREAD_EXTENDED_INFO), $0, &d) }
      }
      let t = r == KERN_SUCCESS ? withUnsafeBytes(of: &e.pth_name) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) } : ""
      ten.append((v, t.isEmpty ? "khong-ten" : t))
    }
    let dau = ten.sorted { $0.0 > $1.0 }.prefix(5).map { String(format: "%@=%.0f%%", $0.1, $0.0) }
    return (tong, "\(n) luồng, tốn nhất: " + dau.joined(separator: ", "))
  }

  /// CPU của cả máy trong nhịp vừa qua (100% = mọi nhân).
  private func cpuMay() -> Double {
    var i = host_cpu_load_info()
    var n = mach_msg_type_number_t(MemoryLayout<host_cpu_load_info>.size / MemoryLayout<integer_t>.size)
    let k = withUnsafeMutablePointer(to: &i) { p in
      p.withMemoryRebound(to: integer_t.self, capacity: Int(n)) { host_statistics(host, HOST_CPU_LOAD_INFO, $0, &n) }
    }
    guard k == KERN_SUCCESS else { return 0 }
    let t = i.cpu_ticks
    let ban = UInt64(t.0) + UInt64(t.1) + UInt64(t.3)
    let het = ban + UInt64(t.2)
    defer { cpuTruoc = (ban, het) }
    guard let c = cpuTruoc, het > c.1, ban >= c.0 else { return 0 }
    return Double(ban - c.0) / Double(het - c.1) * 100
  }
}
