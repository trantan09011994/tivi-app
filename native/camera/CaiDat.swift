import Foundation

enum Kieu: String, CaseIterable {
    case tuDong, net, nhanh
    var ten: String { ["Tự động", "Nét", "Nhanh"][Kieu.allCases.firstIndex(of: self)!] }
}

/// Mọi lựa chọn của người dùng, lưu trong máy.
enum CaiDat {
    private static let d = UserDefaults.standard

    static func macDinh() {
        d.register(defaults: ["kieu": "tuDong", "cao": 720, "khung": 20, "tieng": true, "camTruoc": false, "toi": 30])
        #if targetEnvironment(simulator)
        if let k = ProcessInfo.processInfo.environment["KHOA"] { d.set(k, forKey: "khoa") }
        if let m = ProcessInfo.processInfo.environment["NGOAI_MAY"], let k = ProcessInfo.processInfo.environment["NGOAI_KHOA"] { d.set(m, forKey: "ngoaiMay"); d.set(k, forKey: "ngoaiKhoa") }
        if ProcessInfo.processInfo.environment["THU_1080"] != nil { d.set(1080, forKey: "cao"); d.set(30, forKey: "khung") }
        if ProcessInfo.processInfo.environment["KHONG_TIENG"] != nil { d.set(false, forKey: "tieng") }
        #endif
        if d.string(forKey: "khoa") == nil {
            var b = [UInt8](repeating: 0, count: 8)
            _ = SecRandomCopyBytes(kSecRandomDefault, b.count, &b)
            d.set(b.map { String(format: "%02x", $0) }.joined(), forKey: "khoa")
        }
    }

    static var khoa: String { d.string(forKey: "khoa") ?? "" }
    static var kieu: Kieu { get { Kieu(rawValue: d.string(forKey: "kieu") ?? "") ?? .tuDong } set { d.set(newValue.rawValue, forKey: "kieu") } }
    static var cao: Int { get { d.integer(forKey: "cao") } set { d.set(newValue, forKey: "cao") } }
    static var khung: Int { get { d.integer(forKey: "khung") } set { d.set(newValue, forKey: "khung") } }
    static var tieng: Bool { get { d.bool(forKey: "tieng") } set { d.set(newValue, forKey: "tieng") } }
    static var camTruoc: Bool { get { d.bool(forKey: "camTruoc") } set { d.set(newValue, forKey: "camTruoc") } }
    /// Giây không chạm thì tối màn hình, 0 là không tự tối.
    static var toi: Int { get { d.integer(forKey: "toi") } set { d.set(newValue, forKey: "toi") } }
}
