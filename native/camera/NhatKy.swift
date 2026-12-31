import Foundation
import UIKit

/// Số đo của pin đọc thẳng từ hệ thống. Cần quyền do TrollStore cấp; máy không cho đọc thì các ô để trống.
struct SoPin {
    var nhiet: Double?, dong: Int?, volt: Double?, lanSac: Int?

    private typealias Khop = @convention(c) (UnsafePointer<CChar>) -> UnsafeMutableRawPointer?
    private typealias Tim = @convention(c) (UInt32, UnsafeMutableRawPointer?) -> UInt32
    private typealias Doc = @convention(c) (UInt32, UnsafeMutablePointer<Unmanaged<CFMutableDictionary>?>, CFAllocator?, UInt32) -> Int32
    private typealias Tha = @convention(c) (UInt32) -> Int32
    private static let ham: (Khop, Tim, Doc, Tha)? = {
        guard let h = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_LAZY),
              let a = dlsym(h, "IOServiceMatching"), let b = dlsym(h, "IOServiceGetMatchingService"),
              let c = dlsym(h, "IORegistryEntryCreateCFProperties"), let d = dlsym(h, "IOObjectRelease") else { return nil }
        return (unsafeBitCast(a, to: Khop.self), unsafeBitCast(b, to: Tim.self), unsafeBitCast(c, to: Doc.self), unsafeBitCast(d, to: Tha.self))
    }()

    static func thuocTinh(_ ten: String) -> [String: Any]? {
        guard let (khop, tim, docHet, tha) = ham else { return nil }
        let m = tim(0, khop(ten))
        guard m != 0 else { return nil }
        defer { _ = tha(m) }
        var p: Unmanaged<CFMutableDictionary>?
        guard docHet(m, &p, nil, 0) == 0 else { return nil }
        return p?.takeRetainedValue() as? [String: Any]
    }

    static func doc() -> SoPin {
        var s = SoPin()
        guard let o = thuocTinh("IOPMPowerSource") else { return s }
        let so = { (k: String) in (o[k] as? NSNumber)?.int64Value }
        if let t = so("Temperature"), t > 0 { s.nhiet = Double(t) / 100 }
        s.dong = (so("InstantAmperage") ?? so("Amperage")).map { Int($0) }
        s.volt = so("Voltage").map { Double($0) / 1000 }
        s.lanSac = so("CycleCount").map { Int($0) }
        return s
    }
}

enum SoMay {
    /// Phần trăm một nhân CPU mà app đang dùng.
    static func cpu() -> Double {
        var ds: thread_act_array_t?, n: mach_msg_type_number_t = 0
        guard task_threads(mach_task_self_, &ds, &n) == KERN_SUCCESS, let d = ds else { return 0 }
        defer { vm_deallocate(mach_task_self_, vm_address_t(UInt(bitPattern: d)), vm_size_t(Int(n) * MemoryLayout<thread_t>.stride)) }
        var tong = 0.0
        for i in 0..<Int(n) {
            var t = thread_basic_info(), c = mach_msg_type_number_t(MemoryLayout<thread_basic_info>.size / MemoryLayout<integer_t>.size)
            let k = withUnsafeMutablePointer(to: &t) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(c)) { thread_info(d[i], thread_flavor_t(THREAD_BASIC_INFO), $0, &c) } }
            if k == KERN_SUCCESS, t.flags & TH_FLAGS_IDLE == 0 { tong += Double(t.cpu_usage) / Double(TH_USAGE_SCALE) * 100 }
            mach_port_deallocate(mach_task_self_, d[i])
        }
        return tong
    }

    static func ram() -> Double {
        var t = task_vm_info_data_t(), c = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
        let k = withUnsafeMutablePointer(to: &t) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(c)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &c) } }
        return k == KERN_SUCCESS ? Double(t.phys_footprint) / 1_048_576 : 0
    }
}

struct Mau {
    var giay = 0, pin = SoPin(), muc = 0, cpu = 0.0, ram = 0.0, phanTram = 0, sac = false
    var toi = CaiDat.toi, mucGui = CaiDat.mucGui, xem = false, manSang = true, den = false, tieng = false, kieu = "", cao = 0, khungDat = 0, khungCho = 0, caoThat = 0
    var khungThat = 0.0, mbps = 0.0, nenMs = 0.0, tre = 0.0, rot = 0.0, vuong = ""
}

/// Ghi số đo mỗi 10 giây trong lúc phát. Mỗi lần bấm phát là một file mới, giữ 5 file gần nhất.
final class NhatKy {
    private(set) var mau: [Mau] = []
    private(set) var tep: URL?
    private var ghi: FileHandle?
    private static let dau = "giay,nhiet_pin_C,muc_nong,cpu_%,ram_MB,pin_%,dang_sac,dong_mA,volt,co_nguoi_xem,man_sang,den,tieng,kieu,do_net,khung_dat,khung_cho_phep,khung_that,Mbps,nen_ms,tre_ms,rot_%,gioi_han,tu_toi,net_that,muc_gui_dat\n"

    /// Mọi file số đo còn giữ, mới nhất trước.
    static var tatCa: [URL] {
        let thu = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return ((try? FileManager.default.contentsOfDirectory(at: thu, includingPropertiesForKeys: nil)) ?? [])
            .filter { $0.lastPathComponent.hasPrefix("camera6s-") && $0.pathExtension == "csv" }.sorted { $0.lastPathComponent > $1.lastPathComponent }
    }

    static func le(_ d: Double?, _ n: Int) -> String { d.map { String(format: "%.\(n)f", $0) } ?? "" }

    func moMoi() {
        mau = []
        try? ghi?.close(); ghi = nil
        let fm = FileManager.default, thu = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
        for f in Self.tatCa.dropFirst(4) { try? fm.removeItem(at: f) }
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyyMMdd-HHmmss"
        let u = thu.appendingPathComponent("camera6s-\(f.string(from: Date())).csv")
        try? Data(Self.dau.utf8).write(to: u)
        tep = u; ghi = try? FileHandle(forWritingTo: u); _ = try? ghi?.seekToEnd()
    }

    func them(_ m: Mau) {
        mau.append(m)
        if mau.count > 4320 { mau.removeFirst(360) } // trong bộ nhớ giữ tối đa 12 giờ, file thì đủ hết
        let c: [String] = ["\(m.giay)", Self.le(m.pin.nhiet, 1), "\(m.muc)", Self.le(m.cpu, 0), Self.le(m.ram, 0), "\(m.phanTram)", m.sac ? "1" : "0", m.pin.dong.map(String.init) ?? "",
            Self.le(m.pin.volt, 2), m.xem ? "1" : "0", m.manSang ? "1" : "0", m.den ? "1" : "0", m.tieng ? "1" : "0", m.kieu, "\(m.cao)", "\(m.khungDat)", "\(m.khungCho)",
            Self.le(m.khungThat, 1), Self.le(m.mbps, 2), Self.le(m.nenMs, 1), Self.le(m.tre, 0), Self.le(m.rot, 1), m.vuong, "\(m.toi)", "\(m.caoThat)", "\(m.mucGui)"]
        try? ghi?.write(contentsOf: Data((c.joined(separator: ",") + "\n").utf8))
    }

    /// Bản gọn để chép vào khung chat: mỗi dòng là trung bình của vài phút, tối đa khoảng 30 dòng.
    func tomTat() -> String {
        guard let cuoi = mau.last, let dau = mau.first else { return "Chưa có số liệu. Bấm phát rồi chờ ít nhất 10 giây." }
        let ban = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let nhiet = mau.compactMap { $0.pin.nhiet }
        var r = "Camera 6s \(ban), iOS \(UIDevice.current.systemVersion), đo \(cuoi.giay / 60) phút\n"
        r += "Nhiệt pin: " + (nhiet.isEmpty ? "không đọc được" : "đầu \(Self.le(dau.pin.nhiet, 1)), cao nhất \(Self.le(nhiet.max(), 1)), cuối \(Self.le(cuoi.pin.nhiet, 1)) °C") + "\n"
        r += "Pin \(dau.phanTram)% → \(cuoi.phanTram)%, " + (cuoi.sac ? "đang sạc" : "không sạc") + (cuoi.pin.lanSac.map { ", đã sạc \($0) lần" } ?? "") + "\n"
        r += "phút | °C | nóng | CPU% | RAM | mA | nét cho phép/thật | khung đặt/cho phép/thật | Mbps/mức đặt | nén ms | trễ | rớt% | xem | sáng | tiếng\n"
        let buoc = max(60, Int((Double(cuoi.giay) / 30 / 60).rounded(.up)) * 60)
        for (k, n) in Dictionary(grouping: mau, by: { $0.giay / buoc }).sorted(by: { $0.key < $1.key }) {
            let tb = { (f: (Mau) -> Double) -> Double in n.map(f).reduce(0, +) / Double(n.count) }
            let c = n.last!, t = n.compactMap { $0.pin.nhiet }
            let nhietTB: Double? = t.isEmpty ? nil : t.reduce(0, +) / Double(t.count)
            let o: [String] = [
                "\(k * buoc / 60)", nhietTB == nil ? "?" : Self.le(nhietTB, 1), May.tenNong[n.map { $0.muc }.max() ?? 0],
                Self.le(tb { $0.cpu }, 0), Self.le(tb { $0.ram }, 0), c.pin.dong.map(String.init) ?? "?", "\(c.kieu) \(c.cao)/\(c.caoThat)",
                "\(c.khungDat)/\(c.khungCho)/" + Self.le(tb { $0.khungThat }, 0), Self.le(tb { $0.mbps }, 1) + "/" + (c.mucGui == 0 ? "tự động" : "\(c.mucGui)"), Self.le(tb { $0.nenMs }, 0),
                Self.le(tb { $0.tre }, 0), Self.le(tb { $0.rot }, 1), c.xem ? "có" : "không", c.manSang ? "có" : "không", c.tieng ? "có" : "không",
            ]
            r += o.joined(separator: " | ") + "\n"
        }
        return r
    }
}
