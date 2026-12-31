import Foundation
import UIKit

struct Nhom: Decodable, Hashable { let ten, mat: String; let nhan: [String] }
struct Muc: Decodable, Hashable { let ten: String; let nhom: [Nhom] }
struct TrangThai: Decodable { var jb = false, root = false, co: [String] = [], tat: [String] = [], choGiu: [String] = [], daGiu: [String] = [], con = 0, ma = "", tuJB = false, choXoa = false }
struct TT: Codable { let pid: Int, duong: String, moc: String, doc: Bool, cpu, ram, thuc: Double }
struct Anh: Codable { let luc, ban, ram: Double, tt: [TT] }
struct Rac: Decodable { struct App: Decodable, Hashable { let id, ten: String, co: Double, so: Int, tep: [String] }; let muc: [String: [App]], goi: [String], cho: Double }
struct KetDon: Decodable { let xong: Int?, hong: Int?, moi: Int?, cho: Double?, loi: String? }
struct TepLon: Decodable { struct T: Decodable, Hashable { let duong: String, co: Double }; let tep: [T] }
struct ViecDo: Codable { let anh: Anh, mAh: Int?, sac: Bool, soTat: Int }
struct BanDo: Codable, Identifiable {
    var id: Double { luc }
    let luc, phut: Double, soTat, soTT: Int, mA: Double?, cpu, ram, thuc: Double, dinh: [String]
}

func doDung(_ b: Double) -> String {
    b >= 1_073_741_824 ? String(format: "%.2f GB", b / 1_073_741_824).replacingOccurrences(of: ".", with: ",") : String(format: "%.0f MB", b / 1_048_576)
}
func so(_ d: Double, _ n: Int = 0) -> String { String(format: "%.\(n)f", d).replacingOccurrences(of: ".", with: ",") }

enum Goc {
    static var loi: Int32 = 0
    /// Chỉ ghi khi thử trên máy ảo.
    static func thu(_ s: String) {
        guard let p = ProcessInfo.processInfo.environment["DON_THU"], let f = fopen(p, "a") else { return }
        fputs(s + "\n", f); fclose(f)
    }
    static func chay(_ a: [String]) async -> Data {
        await withCheckedContinuation { c in
            DispatchQueue.global(qos: .userInitiated).async {
                let p = Bundle.main.bundlePath + "/goc"
                var v: [UnsafeMutablePointer<CChar>?] = ([p] + a).map { strdup($0) } + [nil]
                var ra: Int32 = -1
                let pid = moGoc(p, &v, &ra)
                v.forEach { free($0) }
                guard pid > 0 else { loi = -pid; thu("LỖI mở goc \(a) \(pid)"); c.resume(returning: Data()); return }
                let d = FileHandle(fileDescriptor: ra, closeOnDealloc: true).readDataToEndOfFile()
                thu("\(a.first ?? "") mã \(choGoc(pid)), \(d.count) byte")
                c.resume(returning: d)
            }
        }
    }
    static func hoi<T: Decodable>(_ a: String...) async -> T? { await chay(a).giai() }
}

struct SoPin {
    var dong: Int?, mAh: Int?, muc: Int?, day: Int?, goc: Int?, lan: Int?, sac = false, tho = ""
    /// Phần trăm so với lúc mới, không cắt ở 100.
    var khoe: Int? { if let d = day, let g = goc { return d * 100 / g }; return nil }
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
    static func doc() -> SoPin {
        var s = SoPin()
        guard let (khop, tim, docHet, tha) = ham else { return s }
        let m = tim(0, khop("IOPMPowerSource")); guard m != 0 else { return s }
        defer { _ = tha(m) }
        var p: Unmanaged<CFMutableDictionary>?
        guard docHet(m, &p, nil, 0) == 0, let o = p?.takeRetainedValue() as? [String: Any] else { return s }
        let phu = o["BatteryData"] as? [String: Any] ?? [:]
        let so = { (k: String) -> Int? in ((o[k] ?? phu[k]) as? NSNumber).map { Int($0.int64Value) } }
        // Dương là vào pin, âm là pin đang xả. Có máy trả số âm dạng 32 bit không dấu.
        s.dong = (so("InstantAmperage") ?? so("Amperage")).map { $0 > 0x7fff_ffff ? $0 - 0x1_0000_0000 : $0 }
        s.mAh = so("AppleRawCurrentCapacity") ?? so("CurrentCapacity").flatMap { $0 > 100 ? $0 : nil }
        if let c = so("CurrentCapacity"), let t = so("MaxCapacity"), t > 0 { s.muc = min(100, c * 100 / t) }
        // Sức chứa chip pin đo được. MaxCapacity luôn là 100 nên không dùng.
        s.day = [so("AppleRawMaxCapacity"), so("NominalChargeCapacity")].compactMap { $0 }.first { $0 > 100 }
        s.goc = so("DesignCapacity").flatMap { $0 > 100 ? $0 : nil }
        s.lan = so("CycleCount")
        s.tho = ["CurrentCapacity", "MaxCapacity", "AppleRawCurrentCapacity", "AppleRawMaxCapacity", "NominalChargeCapacity", "DesignCapacity", "MaximumCapacityPercent", "CycleCount", "InstantAmperage", "Amperage", "Voltage", "Temperature"].compactMap { k in so(k).map { "\(k)=\($0)" } }.joined(separator: " ")
        s.sac = (o["ExternalConnected"] as? NSNumber)?.boolValue ?? false
        return s
    }
}

@MainActor final class May: ObservableObject {
    static let ds: [Muc] = {
        guard let u = Bundle.main.url(forResource: "danh-muc", withExtension: "json"), let d = try? Data(contentsOf: u) else { return [] }
        return (try? JSONDecoder().decode([Muc].self, from: d)) ?? []
    }()
    /// Các mục dọn: mã, tên, ghi chú, chọn sẵn.
    static let mucRac: [(String, String, String, Bool)] = [
        ("dem", "Bộ nhớ đệm của app", "Bấm vào để chọn từng app", true), ("tam", "File tạm của app", "", true),
        ("anhchup", "Ảnh chụp màn chuyển app", "", true), ("hethong", "Đệm hệ thống", "", true),
        ("nhatky", "Nhật ký cũ hơn 7 ngày", "", true), ("ota", "Bản cập nhật iOS tải sẵn", "", true),
        ("sileo", "Gói cài của Sileo", "", true), ("safari", "Đệm Safari", "Giữ lịch sử và đăng nhập", false),
        ("sot", "Cài đặt sót của app đã xóa", "Có thể là của tweak còn dùng, xem kỹ", false),
    ]
    @Published var tt = TrangThai()
    @Published var anh: Anh?
    @Published var rac: Rac?
    @Published var chon = Set(May.mucRac.filter { $0.3 }.map { $0.0 })
    @Published var boApp = Set<String>()
    @Published var pin = SoPin()
    @Published var ban = false
    @Published var han: Date?
    @Published var tin: String?
    @Published var viecDo: ViecDo?
    @Published var banDo: [BanDo] = []
    /// Mức đang chọn trên màn hình: -1 là không tắt gì. boNhom là các nhóm người dùng muốn giữ chạy.
    @Published var muc = 1
    @Published var boNhom = Set<String>()
    private var maCu: String?
    private var tenNhan: [String: String] = [:]
    private let kho = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]

    init() {
        for m in Self.ds { for n in m.nhom { for l in n.nhan { tenNhan[l] = n.ten } } }
        viecDo = doc("dang-do.json"); banDo = doc("ban-do-2.json") ?? []
    }
    private func doc<T: Decodable>(_ f: String) -> T? { (try? Data(contentsOf: kho.appendingPathComponent(f))).flatMap { try? JSONDecoder().decode(T.self, from: $0) } }
    private func ghi<T: Encodable>(_ v: T, _ f: String) { try? JSONEncoder().encode(v).write(to: kho.appendingPathComponent(f), options: .atomic) }

    private func nhan(_ t: TrangThai?) {
        guard let t = t else { tin = "Không chạy được phần quyền root. Cài app bằng TrollStore rồi thử lại. (mã \(Goc.loi))"; return }
        if maCu != t.ma { maCu = t.ma; docMa(t) }
        tt = t; han = t.con > 0 && !t.choGiu.isEmpty ? Date().addingTimeInterval(Double(t.con)) : nil
    }
    func moi() async { pin = SoPin.doc(); nhan(await Goc.hoi("trangthai")); anh = await Goc.hoi("soi") }
    func lam(_ v: @escaping () async -> Void) { guard !ban else { return }; ban = true; Task { await v(); ban = false } }

    func tat(_ l: [String]) { lam { [self] in
        let truoc = Set(tt.tat)
        nhan(await Goc.chay(["tat"] + l).giai()); anh = await Goc.hoi("soi")
        let hong = Set(l).intersection(tt.co).subtracting(tt.tat)
        if !tt.jb { tin = "Chưa thấy launchctl của jailbreak. Mở Dopamine bấm Jailbreak rồi thử lại." }
        else if !hong.isEmpty { tin = "Tắt được \(Set(tt.tat).subtracting(truoc).count) tiến trình. Không tắt được: " + hong.map(gon).sorted().joined(separator: ", ") }
    } }
    func bat(_ l: [String]) { lam { [self] in
        nhan(await Goc.chay(["bat"] + l).giai()); anh = await Goc.hoi("soi")
        let hong = l.isEmpty ? tt.tat : l.filter(tt.tat.contains)
        if !hong.isEmpty { tin = "Chưa bật lại được \(hong.count) tiến trình: \(hong.map(gon).sorted().joined(separator: ", ")). Khởi động lại máy là chúng chạy lại." }
    } }
    private func docMa(_ t: TrangThai) {
        let p = t.ma.components(separatedBy: "|")
        if let k = Int(p[0]), (-1..<Self.ds.count).contains(k) { muc = k; boNhom = Set(p.dropFirst()); return }
        // Bản cũ chưa lưu mức: lấy mức cao nhất có thứ đang giữ tắt.
        let co = Set(t.daGiu + t.choGiu)
        muc = co.isEmpty ? 1 : Self.ds.lastIndex { $0.nhom.contains { !co.isDisjoint(with: $0.nhan) } } ?? 1; boNhom = []
    }
    var nhomMuc: [Nhom] { Self.ds.prefix(muc + 1).flatMap { $0.nhom } }
    private var nhanMuc: [String] { nhomMuc.filter { !boNhom.contains($0.ten) }.flatMap { $0.nhan } }
    /// Còn phải tắt thêm và bật lại bao nhiêu để đúng mức đang chọn.
    var lech: (tat: Int, bat: Int) {
        let d = Set(nhanMuc).intersection(tt.co), t = Set(tt.tat)
        return (d.subtracting(t).count, t.subtracting(d).count)
    }
    var loiLech: String {
        let l = lech
        if l.tat == 0 && l.bat == 0 { return tt.tat.isEmpty ? "Hiện không tắt gì." : "Đang tắt \(tt.tat.count) tiến trình." }
        var s: [String] = []
        if l.tat > 0 { s.append("tắt thêm \(l.tat)") }
        if l.bat > 0 { s.append("bật lại \(l.bat)") }
        return "Hiện đang tắt \(tt.tat.count). Bấm nút trên thì \(s.joined(separator: ", ")) tiến trình."
    }
    static let tenMuc = ["Nhẹ", "Sâu", "Tối đa", "Tối đa, tắt cả nhật ký"]
    var tenDangLuu: Int? { tt.ma.components(separatedBy: "|").first.flatMap { Int($0) } }
    func luu() { lam { [self] in
        let dich = nhanMuc, ma = ([String(muc)] + boNhom.intersection(nhomMuc.map(\.ten)).sorted()).joined(separator: "|")
        nhan(await Goc.chay(["dat", ma] + dich).giai()); anh = await Goc.hoi("soi")
        let d = Set(dich).intersection(tt.co), hong = d.subtracting(tt.tat), sot = Set(tt.tat).subtracting(d)
        if !tt.jb { tin = "Chưa thấy launchctl của jailbreak. Mở Dopamine bấm Jailbreak rồi thử lại." }
        else if !hong.isEmpty || !sot.isEmpty {
            var s: [String] = []
            if !hong.isEmpty { s.append("Không tắt được: " + hong.map(gon).sorted().joined(separator: ", ")) }
            if !sot.isEmpty { s.append("Chưa bật lại được: " + sot.map(gon).sorted().joined(separator: ", ")) }
            tin = s.joined(separator: "\n")
        }
    } }
    func tra() { lam { [self] in nhan(await Goc.hoi("tra")); anh = await Goc.hoi("soi") } }
    func giu() { lam { [self] in nhan(await Goc.hoi("giu")) } }
    func tuJB(_ b: Bool) { lam { [self] in nhan(await Goc.hoi("tu-jb", b ? "1" : "0")); if b && !tt.tuJB { tin = "Không ghi được vào thư mục jailbreak." } } }

    /// Đã bấm Giữ mà nay lại đang chạy, thường là do máy vừa khởi động lại.
    var songLai: [String] { tt.jb ? tt.daGiu.filter { !tt.tat.contains($0) } : [] }
    func gon(_ l: String) -> String { l.replacingOccurrences(of: "com.apple.", with: "") }
    func nhanCua(_ duong: String) -> String? {
        let t = (duong as NSString).lastPathComponent.lowercased()
        return tenNhan.keys.first { let g = gon($0).lowercased(); return g == t || g.hasSuffix("." + t) }
    }
    func nhom(_ l: String) -> String { tenNhan[l] ?? "" }

    // Soi: lấy hiệu với lúc bấm bắt đầu đo nếu có, không thì tính từ lúc tiến trình chạy.
    struct Dong: Identifiable { let id: Int, ten, duong: String, cpu, ram: Double }
    static func hieu(_ a: Anh?, _ b: Anh) -> [Dong] {
        var cu: [String: TT] = [:]; a?.tt.forEach { cu["\($0.pid)-\($0.moc)"] = $0 }
        return b.tt.filter { $0.doc && !$0.duong.hasSuffix("/goc") }.map { t in
            Dong(id: t.pid, ten: (t.duong as NSString).lastPathComponent, duong: t.duong, cpu: max(0, t.cpu - (cu["\(t.pid)-\(t.moc)"]?.cpu ?? 0)), ram: t.ram)
        }.sorted { ($0.cpu, $0.ram) > ($1.cpu, $1.ram) }
    }

    func batDauDo() { lam { [self] in
        guard let a: Anh = await Goc.hoi("soi") else { return }
        pin = SoPin.doc(); anh = a
        let v = ViecDo(anh: a, mAh: pin.mAh, sac: pin.sac, soTat: tt.tat.count); viecDo = v; ghi(v, "dang-do.json")
    } }
    func boDo() { viecDo = nil; try? FileManager.default.removeItem(at: kho.appendingPathComponent("dang-do.json")) }
    func xongDo() { lam { [self] in
        guard let v = viecDo, let b: Anh = await Goc.hoi("soi") else { return }
        nhan(await Goc.hoi("trangthai")); pin = SoPin.doc(); anh = b
        let giay = b.luc - v.anh.luc
        guard b.ban >= v.anh.ban, giay > 0 else { boDo(); tin = "Máy đã khởi động lại giữa chừng, đo lại từ đầu nhé."; return }
        guard abs(tt.tat.count - v.soTat) <= 5, (tt.tat.count == 0) == (v.soTat == 0) else { boDo(); tin = "Có tiến trình được tắt hoặc bật giữa lúc đo, đo lại từ đầu nhé."; return }
        var mA: Double?
        if let x = v.mAh, let y = pin.mAh, !v.sac, !pin.sac, x >= y { mA = Double(x - y) / giay * 3600 }
        let cu = Dictionary(v.anh.tt.map { ("\($0.pid)-\($0.moc)", $0.thuc) }, uniquingKeysWith: { a, _ in a })
        let thuc = b.tt.reduce(0.0) { $0 + max(0, $1.thuc - (cu["\($1.pid)-\($1.moc)"] ?? 0)) }
        let dinh = Self.hieu(v.anh, b).prefix(15).map { "\($0.ten) \(so($0.cpu, 1)) giây, \(so($0.ram)) MB" }
        let r = BanDo(luc: b.luc, phut: giay / 60, soTat: tt.tat.count, soTT: b.tt.count, mA: mA, cpu: (b.ban - v.anh.ban) / giay / Double(ProcessInfo.processInfo.processorCount) * 100, ram: b.ram, thuc: thuc / giay, dinh: Array(dinh))
        banDo = Array(([r] + banDo).prefix(20)); ghi(banDo, "ban-do-2.json"); boDo()
    } }
    var truoc: BanDo? { banDo.first { $0.soTat == 0 } }
    var sau: BanDo? { banDo.first { $0.soTat > 0 } }

    func baoCao() async -> String {
        var s = "Dọn Máy 6s \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""), iOS \(UIDevice.current.systemVersion)\n"
        s += "Jailbreak \(tt.jb ? "có" : "không"), root \(tt.root ? "có" : "không"), pin khỏe \(pin.khoe.map { "\($0)%" } ?? "?")\nSố thô của pin: \(pin.tho)\nĐang tắt \(tt.tat.count)/\(tt.co.count): \(tt.tat.map(gon).sorted().joined(separator: ", "))\nĐã giữ \(tt.daGiu.count), chờ giữ \(tt.choGiu.count), chạy lại: \(songLai.map(gon).sorted().joined(separator: ", "))\n"
        for (t, b) in [("TRƯỚC", truoc), ("SAU", sau)] { if let b = b {
            s += "\n\(t): \(so(b.phut)) phút, \(b.soTT) tiến trình, tắt \(b.soTat), pin \(b.mA.map { so($0) + " mA" } ?? "không đo được"), CPU \(so(b.cpu, 1))%, RAM trống \(so(b.ram)) MB, đánh thức \(so(b.thuc, 1))/giây\n" + b.dinh.joined(separator: "\n") + "\n"
        } }
        let nk = String(decoding: await Goc.chay(["nhatky"]), as: UTF8.self).split(separator: "\n").suffix(25).joined(separator: "\n")
        return s + (nk.isEmpty ? "" : "\nNHẬT KÝ\n" + nk)
    }

    func quet() { lam { [self] in rac = await Goc.hoi("quet"); if rac == nil { tin = "Không quét được. Cài app bằng TrollStore rồi thử lại." } } }
    func coMuc(_ m: String) -> Double { (rac?.muc[m] ?? []).filter { !boApp.contains($0.id) || $0.id.isEmpty }.reduce(0) { $0 + $1.co } }
    var tongChon: Double { chon.reduce(0) { $0 + coMuc($1) } }
    func don() { lam { [self] in
        let k: KetDon? = await Goc.chay(["don", chon.sorted().joined(separator: ","), boApp.sorted().joined(separator: ",")]).giai()
        rac = await Goc.hoi("quet")
        tin = k?.loi ?? "Đã chuyển \(k?.xong ?? 0) mục vào chỗ chờ" + ((k?.hong ?? 0) > 0 ? ", \(k!.hong!) mục không chuyển được" : "") + ". Dùng thử máy, thấy ổn thì bấm Xóa hẳn để lấy lại dung lượng."
    } }
    func khoiPhuc() { lam { [self] in
        let k: KetDon? = await Goc.hoi("khoiphuc"); rac = await Goc.hoi("quet")
        tin = "Đã trả lại \(k?.xong ?? 0) mục" + ((k?.moi ?? 0) > 0 ? ". \(k!.moi!) mục app đã tạo bản mới nên giữ bản mới." : ".")
    } }
    func xoaHan() { lam { [self] in _ = await Goc.chay(["xoahan"]); rac = await Goc.hoi("quet") } }
}
extension Data { func giai<T: Decodable>() -> T? {
    do { return try JSONDecoder().decode(T.self, from: self) } catch { Goc.thu("LỖI đọc \(T.self): \(error)"); return nil }
} }
