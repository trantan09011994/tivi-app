import Foundation

enum Kieu: String, CaseIterable {
    case tuDong, net, nhanh
    var ten: String { ["Tự động", "Nét", "Nhanh"][Kieu.allCases.firstIndex(of: self)!] }
}

/// Mọi lựa chọn của người dùng, lưu trong máy.
enum CaiDat {
    private static let d = UserDefaults.standard

    static func macDinh() {
        d.register(defaults: ["kieu": "tuDong", "cao": 1080, "khung": 30, "tieng": true, "camTruoc": false, "toi": 30,
                             "pinCao": 70, "tuPhat": true, "tatHan": true, "canh": true, "chayJb": true])
        mangCaiDatCu()
        if d.integer(forKey: "cao") == 720 { d.set(1080, forKey: "cao") } // từ 1.3 bỏ mức 720p
        #if targetEnvironment(simulator)
        d.set(false, forKey: "tuPhat")
        if let k = ProcessInfo.processInfo.environment["KHOA"] { d.set(k, forKey: "khoa") }
        if let m = ProcessInfo.processInfo.environment["NGOAI_MAY"], let k = ProcessInfo.processInfo.environment["NGOAI_KHOA"] { d.set(m, forKey: "ngoaiMay"); d.set(k, forKey: "ngoaiKhoa") }
        if ProcessInfo.processInfo.environment["THU_1080"] != nil { d.set(1080, forKey: "cao"); d.set(30, forKey: "khung") }
        if let g = ProcessInfo.processInfo.environment["THU_MBPS"] { d.set(Int(g) ?? 0, forKey: "mucGui") }
        if ProcessInfo.processInfo.environment["KHONG_TIENG"] != nil { d.set(false, forKey: "tieng") }
        #endif
        if d.string(forKey: "khoa") == nil {
            var b = [UInt8](repeating: 0, count: 8)
            _ = SecRandomCopyBytes(kSecRandomDefault, b.count, &b)
            d.set(b.map { String(format: "%02x", $0) }.joined(), forKey: "khoa")
        }
    }

    /// Bản chạy ngoài hộp cát có thể đọc cài đặt ở chỗ khác. Lần đầu thì tìm ngăn dữ liệu cũ của chính app này,
    /// mang khóa và lựa chọn sang, để link xem không đổi và khỏi quét mã lại.
    private static func mangCaiDatCu() {
        #if !targetEnvironment(simulator)
        let goc = "/var/mobile/Containers/Data/Application/", ten = "com.trantan.camera6s"
        guard !d.bool(forKey: "daMangCu"), let ds = try? FileManager.default.contentsOfDirectory(atPath: goc) else { return }
        for u in ds {
            let m = NSDictionary(contentsOfFile: goc + u + "/.com.apple.mobile_container_manager.metadata.plist")
            guard m?["MCMMetadataIdentifier"] as? String == ten, let cu = NSDictionary(contentsOfFile: goc + u + "/Library/Preferences/" + ten + ".plist") as? [String: Any], cu["khoa"] != nil else { continue }
            for (k, v) in cu { d.set(v, forKey: k) }
            break
        }
        d.set(true, forKey: "daMangCu")
        #endif
    }

    static var khoa: String { d.string(forKey: "khoa") ?? "" }
    static var kieu: Kieu { get { Kieu(rawValue: d.string(forKey: "kieu") ?? "") ?? .tuDong } set { d.set(newValue.rawValue, forKey: "kieu") } }
    static var cao: Int { get { d.integer(forKey: "cao") } set { d.set(newValue, forKey: "cao") } }
    static var khung: Int { get { d.integer(forKey: "khung") } set { d.set(newValue, forKey: "khung") } }
    /// Mức gửi tối đa tính bằng Mbps, 0 là để app tự chọn.
    static var mucGui: Int { get { d.integer(forKey: "mucGui") } set { d.set(newValue, forKey: "mucGui") } }
    static var tieng: Bool { get { d.bool(forKey: "tieng") } set { d.set(newValue, forKey: "tieng") } }
    static var camTruoc: Bool { get { d.bool(forKey: "camTruoc") } set { d.set(newValue, forKey: "camTruoc") } }
    /// Giây không chạm thì tối màn hình, 0 là không tự tối.
    static var toi: Int { get { d.integer(forKey: "toi") } set { d.set(newValue, forKey: "toi") } }

    // Camera cố định
    /// Tới mức này thì ngắt sạc, thấp hơn 10% thì sạc lại. 100 là không giới hạn.
    static var pinCao: Int { get { d.integer(forKey: "pinCao") } set { d.set(newValue, forKey: "pinCao") } }
    static let mucPin = [(60, "50 đến 60%"), (70, "60 đến 70%"), (80, "70 đến 80%"), (100, "Không giới hạn")]
    static var chuMucPin: String { mucPin.first { $0.0 == pinCao }?.1 ?? "Không giới hạn" }
    static var tuPhat: Bool { get { d.bool(forKey: "tuPhat") } set { d.set(newValue, forKey: "tuPhat") } }
    static var tatHan: Bool { get { d.bool(forKey: "tatHan") } set { d.set(newValue, forKey: "tatHan") } }
    static var canh: Bool { get { d.bool(forKey: "canh") } set { d.set(newValue, forKey: "canh") } }
    static var chayJb: Bool { get { d.bool(forKey: "chayJb") } set { d.set(newValue, forKey: "chayJb") } }
    /// Người dùng đang muốn phát. Còn đúng lúc mở app nghĩa là lần trước app bị văng.
    static var dangPhat: Bool { get { d.bool(forKey: "dangPhat") } set { d.set(newValue, forKey: "dangPhat") } }
    /// Độ sáng trước khi tự tối, để app văng lúc đang tối thì mở lại vẫn trả đúng.
    static var sangCu: Double { get { d.double(forKey: "sangCu") } set { d.set(newValue, forKey: "sangCu") } }
}
