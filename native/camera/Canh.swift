import Foundation
import UIKit

/// Phía app của tiến trình canh (native/canh). App ghi cài đặt và nhịp sống ra file, tiến trình canh đọc và ghi lại tình trạng.
enum Canh {
    #if targetEnvironment(simulator)
    static let thu = NSTemporaryDirectory() + "canh"
    #else
    static let thu = "/var/mobile/Library/Camera6s"
    #endif
    /// Bản IPA dự phòng không có quyền ra ngoài hộp cát, khi đó phần canh nghỉ và app nói rõ.
    private(set) static var coQuyen = false
    private static var lucBat = 0.0, xin = false, loiMo: Int32 = 0

    struct Tinh { var pin = "", soLan = 0, lucMoLai = 0.0, jb = false, chay = false, ban = 0 }
    private static var nho = Tinh(), lucDoc = 0.0

    static func batLen() {
        try? FileManager.default.createDirectory(atPath: thu, withIntermediateDirectories: true)
        ghiCai()
        coQuyen = FileManager.default.isReadableFile(atPath: thu + "/cai.json")
        guard coQuyen else { return }
        nhip(truoc: true)
        // Bản đang canh còn tốt thì để yên. Muốn chạy theo jailbreak mà chưa được thì gọi lại để cài.
        let t = tinh, coJb = FileManager.default.fileExists(atPath: "/var/jb/usr/bin/launchctl")
        if !t.chay || t.ban != 1 || t.jb != (CaiDat.chayJb && coJb) { goi() }
    }

    private static func goi() {
        lucBat = CACurrentMediaTime()
        guard let m = Bundle.main.path(forResource: "canh", ofType: nil) else { return }
        DispatchQueue.global(qos: .utility).async {
            var t: posix_spawnattr_t?
            posix_spawnattr_init(&t); defer { posix_spawnattr_destroy(&t) }
            #if !targetEnvironment(simulator)
            // Quyền root do TrollStore cấp.
            typealias Dat = @convention(c) (UnsafeMutablePointer<posix_spawnattr_t?>, UInt32, UInt32) -> Int32
            typealias Ma = @convention(c) (UnsafeMutablePointer<posix_spawnattr_t?>, UInt32) -> Int32
            let h = UnsafeMutableRawPointer(bitPattern: -2) // RTLD_DEFAULT
            guard let a = dlsym(h, "posix_spawnattr_set_persona_np"), let b = dlsym(h, "posix_spawnattr_set_persona_uid_np"), let c = dlsym(h, "posix_spawnattr_set_persona_gid_np") else { return }
            _ = unsafeBitCast(a, to: Dat.self)(&t, 99, 1)
            _ = unsafeBitCast(b, to: Ma.self)(&t, 0)
            _ = unsafeBitCast(c, to: Ma.self)(&t, 0)
            #endif
            var ds: [UnsafeMutablePointer<CChar>?] = [strdup(m), strdup("bat"), nil]
            var bien = ["PATH": "/usr/bin:/bin:/usr/sbin:/sbin"]
            #if targetEnvironment(simulator)
            bien = ProcessInfo.processInfo.environment; bien["CANH_THU"] = thu
            chmod(m, 0o755) // máy ảo gỡ quyền chạy của file phụ lúc cài; trên máy thật TrollStore tự đặt lại
            #endif
            var mt: [UnsafeMutablePointer<CChar>?] = bien.map { strdup("\($0)=\($1)") } + [nil]
            defer { for p in ds + mt { free(p) } }
            var pid: pid_t = 0
            let r = posix_spawn(&pid, m, nil, &t, &ds, &mt)
            DispatchQueue.main.async { loiMo = r }
            guard r == 0 else { NSLog("Không mở được tiến trình canh: \(r)"); return }
            var s: Int32 = 0
            waitpid(pid, &s, 0)
            NSLog("Tiến trình canh: \(s)")
        }
    }

    static func ghiCai() {
        let o: [String: Int] = ["thap": CaiDat.pinCao >= 100 ? 0 : CaiDat.pinCao - 10, "cao": CaiDat.pinCao, "canh": CaiDat.canh ? 1 : 0, "phat": CaiDat.dangPhat ? 1 : 0, "jb": CaiDat.chayJb ? 1 : 0]
        if let d = try? JSONSerialization.data(withJSONObject: o) { try? d.write(to: URL(fileURLWithPath: thu + "/cai.json"), options: .atomic) }
    }

    static func nhip(truoc: Bool) {
        guard coQuyen else { return }
        try? "\(getpid()) \(Date().timeIntervalSince1970) \(truoc ? 1 : 0) \(xin ? 1 : 0)".write(toFile: thu + "/nhip", atomically: true, encoding: .utf8)
        // Tiến trình canh im quá lâu thì gọi dậy, không gọi dồn dập.
        if truoc, !xin, !tinh.chay, CACurrentMediaTime() - lucBat > 60 { goi() }
    }

    static var tinh: Tinh {
        let gio = CACurrentMediaTime()
        guard gio - lucDoc > 2 else { return nho }
        lucDoc = gio
        guard coQuyen, let d = FileManager.default.contents(atPath: thu + "/canh.json"), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { nho = Tinh(); return nho }
        let so = { (k: String) in (o[k] as? NSNumber)?.doubleValue ?? 0 }
        nho = Tinh(pin: o["pin"] as? String ?? "", soLan: Int(so("soLan")), lucMoLai: so("lucMoLai"), jb: so("jb") > 0, chay: abs(Date().timeIntervalSince1970 - so("luc")) < 45, ban: Int(so("ban")))
        return nho
    }

    static func doiCai() { ghiCai(); lucDoc = 0 }
    /// Đổi "tự chạy sau khi jailbreak" thì phải thay cách chạy.
    static func doiJb() { ghiCai(); if coQuyen { goi() } }

    /// Câu nói thật về việc giữ pin, dùng chung cho màn 6s và trang xem.
    static var chuPin: String {
        if CaiDat.pinCao >= 100 { return "Không giới hạn" }
        if !coQuyen { return "Bản dự phòng không có" }
        if !tinh.chay { return loiMo == 0 ? "Đang khởi động" : "Chưa giữ được, lỗi \(loiMo)" }
        switch tinh.pin {
        case "giu": return "Đang giữ, không sạc"
        case "dangngat": return "Đang thử ngắt sạc"
        case "sac": return "Đang sạc tới \(CaiDat.pinCao)%"
        case "rut": return "Không cắm sạc"
        case "hong": return "Máy này không ngắt sạc được"
        case "khongdoc": return "Không đọc được pin"
        default: return "Đang khởi động"
        }
    }
    static var chuCanh: String { !coQuyen ? "Bản dự phòng không có" : !tinh.chay ? (loiMo == 0 ? "Chưa chạy" : "Không mở được, lỗi \(loiMo)") : tinh.jb ? "Đang canh, có jailbreak" : "Đang canh" }

    /// Tự thoát để tiến trình canh mở lại. Trả false khi không có ai mở lại, lúc đó không thoát.
    static func moLai() -> Bool {
        lucDoc = 0
        guard coQuyen, tinh.chay, CaiDat.canh, CaiDat.dangPhat else { return false }
        xin = true; nhip(truoc: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { exit(0) }
        return true
    }
}

/// Tắt hẳn đèn nền mà app vẫn ở trước màn, nên máy ảnh vẫn chạy.
enum DenNen {
    // Bản iOS khác nhau nhận thời gian mờ kiểu số nguyên hay số thực, truyền cả hai nên kiểu nào cũng nhận 0.
    private typealias Dat = @convention(c) (Float, Double, Int32) -> Void
    private static let ham: Dat? = {
        guard let h = dlopen("/System/Library/PrivateFrameworks/BackBoardServices.framework/BackBoardServices", RTLD_LAZY),
              let f = dlsym(h, "BKSHIDServicesSetBacklightFactorWithFadeDuration") else { return nil }
        return unsafeBitCast(f, to: Dat.self)
    }()
    private(set) static var dangTat = false

    static func tat() {
        #if !targetEnvironment(simulator)
        guard CaiDat.tatHan, let f = ham else { return }
        dangTat = true; f(0, 0, 0)
        #endif
    }
    static func bat() {
        #if !targetEnvironment(simulator)
        dangTat = false; ham?(1, 0, 0)
        #endif
    }

    /// Người dùng đã bấm nút nguồn thì màn do iOS lo, không được bật đèn lên lại.
    static var manKhoa: Bool {
        typealias Mo = @convention(c) (UnsafePointer<CChar>, UnsafeMutablePointer<Int32>) -> UInt32
        typealias Doc = @convention(c) (Int32, UnsafeMutablePointer<UInt64>) -> UInt32
        typealias Dong = @convention(c) (Int32) -> UInt32
        let h = UnsafeMutableRawPointer(bitPattern: -2)
        guard let a = dlsym(h, "notify_register_check"), let b = dlsym(h, "notify_get_state"), let c = dlsym(h, "notify_cancel") else { return false }
        var t: Int32 = 0, s: UInt64 = 0
        guard unsafeBitCast(a, to: Mo.self)("com.apple.springboard.hasBlankedScreen", &t) == 0 else { return false }
        _ = unsafeBitCast(b, to: Doc.self)(t, &s); _ = unsafeBitCast(c, to: Dong.self)(t)
        return s != 0
    }

    /// Mức đèn nền đọc từ phần cứng, để biết lệnh tắt có ăn thật không. Không đọc được thì nil.
    static var muc: Int? {
        guard let o = SoPin.thuocTinh("AppleARMBacklight"), let p = o["IODisplayParameters"] as? [String: Any] else { return nil }
        for k in ["rawBrightness", "brightness"] { if let v = (p[k] as? [String: Any])?["value"] as? NSNumber { return v.intValue } }
        return nil
    }
    static func chu(toi: Bool) -> String { !toi ? "Đang sáng" : !dangTat ? "Tối thấp nhất" : muc.map { $0 == 0 ? "Đã tắt hẳn" : "Tối, đèn nền còn \($0)" } ?? "Đã ra lệnh tắt" }
}
