import Foundation
import Network
import UIKit

/// Cổng nhận phim trong mạng nhà: PC mở http://<ip>, thả file, phim ghi thẳng vào thư viện.
///   GET  /                trang thả file
///   GET  /vao             đuôi file nhận được, chỗ trống
///   GET  /do?ten&size&sua những mảnh đã nhận (để gửi tiếp khi đứt mạng)
///   POST /gui?ten&size&sua&i&lo  thân là mảnh thứ i; PC gửi vài mảnh cùng lúc cho nhanh
///   GET  /xong?lo         hết một lượt thả
/// Không có mật khẩu (người dùng chọn vậy), nên chỉ chạy khi màn "Nhận phim" đang mở.
final class CongPhim: @unchecked Sendable {
  static let shared = CongPhim()
  /// Cổng 80 để địa chỉ chỉ còn số IP. Giữ 53319 vì app Tải Video trên PC mở thẳng cổng này, và để dùng khi cổng 80 không mở được.
  static let cong: [UInt16] = [80, 53319]
  static let manh: Int64 = 16 << 20

  private let q = DispatchQueue(label: "cong-phim", qos: .userInitiated)
  private var nghe: [UInt16: NWListener] = [:]
  private var san: Set<UInt16> = []
  private var chay = false
  private var ket: [ObjectIdentifier: Khach] = [:]
  private var nhan: [String: TepNhan] = [:]
  private var luot: [String: [String]] = [:]
  private var vuaXong: Set<String> = []
  private var baoLuc = Date.distantPast
  var bao: (([String: Any]) -> Void)?

  /// Một file đang nhận. Mảnh nào xong thì ghi vào file .json cạnh nó để lần sau gửi tiếp.
  private final class TepNhan {
    let ten: String, tong: Int64, dich: URL, fd: Int32
    var xong: Set<Int>
    var dangGhi: [Int: Khach] = [:]
    var lo = ""
    var den = Date()
    var mocLuc = Date(), mocDa: Int64 = 0, tocDo = 0.0
    // Cho nhật ký: lúc bắt đầu, lúc ghi dòng gần nhất, thời gian chờ ổ đĩa. Biết được chậm vì mạng hay vì máy.
    var tu = Date(), daTu: Int64 = 0, nkLuc = Date(), nkDa: Int64 = 0, oDia = 0.0, nkODia = 0.0
    var so: Int { Int((tong + CongPhim.manh - 1) / CongPhim.manh) }
    var ghiNho: URL { dich.appendingPathExtension("json") }
    func dai(_ i: Int) -> Int64 { min(CongPhim.manh, tong - Int64(i) * CongPhim.manh) }
    var da: Int64 { xong.reduce(Int64(0)) { $0 + dai($1) } + dangGhi.values.reduce(Int64(0)) { $0 + $1.nhan } }

    init?(ten: String, tong: Int64, dich: URL) {
      self.ten = ten
      self.tong = tong
      self.dich = dich
      let j = dich.appendingPathExtension("json")
      let cu = (try? Data(contentsOf: j)).flatMap { try? JSONDecoder().decode([Int].self, from: $0) }
      let co = FileManager.default.fileExists(atPath: dich.path)
      let f = open(dich.path, O_RDWR | O_CREAT, 0o644)
      guard f >= 0 else { return nil }
      guard ftruncate(f, off_t(tong)) == 0 else { close(f); return nil }
      fd = f
      let n = Int((tong + CongPhim.manh - 1) / CongPhim.manh)
      xong = co ? Set((cu ?? []).filter { $0 >= 0 && $0 < n }) : []
      mocDa = da
      daTu = mocDa
      nkDa = mocDa
    }
    func luu() { try? JSONEncoder().encode(xong.sorted()).write(to: ghiNho, options: .atomic) }
    deinit { close(fd) }
  }

  private final class Khach {
    let conn: NWConnection
    var dau = Data()
    var coDau = false
    var q: [String: String] = [:]
    var dai: Int64 = 0
    var nhan: Int64 = 0
    var tep: TepNhan?
    var i = 0
    init(_ c: NWConnection) { conn = c }
  }

  // MARK: Bật, tắt

  func bat() -> [String: Any] {
    q.sync {
      if !chay { (luot, vuaXong) = ([:], []) }
      chay = true
      // Gọi lại lúc app vừa quay lại màn hình: iOS đã bỏ cổng cũ, mở cổng mới.
      dongNghe()
      for c in Self.cong { moCong(c) }
      DispatchQueue.main.async { NhatKy.shared.nhan(true) }
      return ["ip": Self.diaChi() ?? ""]
    }
  }

  func tat() {
    q.async {
      self.chay = false
      DispatchQueue.main.async { NhatKy.shared.nhan(false) }
      self.dongNghe()
      for k in self.ket.values { k.conn.cancel() }
      self.ket = [:]
      self.nhan = [:]
      KhoPhim.shared.doThongTin()
    }
  }

  private func dongNghe() {
    for l in nghe.values {
      l.stateUpdateHandler = nil
      l.cancel()
    }
    nghe = [:]
    san = []
  }

  private func moCong(_ c: UInt16) {
    guard chay, nghe[c] == nil else { return }
    do {
      let p = NWParameters.tcp
      p.allowLocalEndpointReuse = true
      p.prohibitedInterfaceTypes = [.cellular]
      let l = try NWListener(using: p, on: NWEndpoint.Port(rawValue: c)!)
      l.newConnectionHandler = { [weak self] c in self?.nhanKhach(c) }
      l.stateUpdateHandler = { [weak self] s in
        guard let self else { return }
        switch s {
        case .ready:
          NhatKy.shared.ghi("CONG", "cổng \(c) mở được")
          self.san.insert(c)
          self.baoCong()
        case .failed(let e):
          NhatKy.shared.ghi("CONG", "cổng \(c) lỗi: \(e)")
          self.nghe[c]?.cancel()
          self.nghe[c] = nil
          self.san.remove(c)
          self.baoCong()
          self.q.asyncAfter(deadline: .now() + 1.5) { self.moCong(c) }
        default: break
        }
      }
      l.start(queue: q)
      nghe[c] = l
    } catch {
      q.asyncAfter(deadline: .now() + 2) { self.moCong(c) }
    }
  }

  /// Cổng ngắn nhất đang mở được, để màn hình hiện địa chỉ gọn nhất.
  private func baoCong() {
    if let c = Self.cong.first(where: { san.contains($0) }) { bao?(["loai": "san", "cong": Int(c)]) }
  }

  static func diaChi() -> String? {
    var ds: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ds) == 0, let dau = ds else { return nil }
    defer { freeifaddrs(ds) }
    var tim: String?
    for p in sequence(first: dau, next: { $0.pointee.ifa_next }) {
      guard let a = p.pointee.ifa_addr, a.pointee.sa_family == UInt8(AF_INET) else { continue }
      let ten = String(cString: p.pointee.ifa_name)
      guard ten.hasPrefix("en") || ten.hasPrefix("bridge") else { continue }
      var h = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      guard getnameinfo(a, socklen_t(a.pointee.sa_len), &h, socklen_t(h.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
      let ip = String(cString: h)
      if ip.hasPrefix("169.254") { continue }
      if ten == "en0" { return ip }
      tim = tim ?? ip
    }
    return tim
  }

  // MARK: Kết nối

  private func nhanKhach(_ c: NWConnection) {
    let k = Khach(c)
    ket[ObjectIdentifier(k)] = k
    c.stateUpdateHandler = { [weak self, weak k] s in
      guard let self, let k else { return }
      switch s {
      case .failed, .cancelled: self.bo(k)
      default: break
      }
    }
    c.start(queue: q)
    doc(k)
  }

  /// Khách rời đi: bỏ mảnh đang dở, mảnh đã xong giữ lại để gửi tiếp.
  private func bo(_ k: Khach) {
    guard ket.removeValue(forKey: ObjectIdentifier(k)) != nil, let t = k.tep else { return }
    k.tep = nil
    if t.dangGhi[k.i] === k { t.dangGhi[k.i] = nil }
    // Giữa hai mảnh cũng có lúc không còn kết nối nào: đợi vài giây mới coi là đứt.
    q.asyncAfter(deadline: .now() + 4) {
      guard self.chay, self.nhan[t.dich.path] === t, t.dangGhi.isEmpty, Date().timeIntervalSince(t.den) >= 3.9 else { return }
      self.nhan[t.dich.path] = nil
      NhatKy.shared.ghi("NHAN", "ĐỨT \(t.ten) ở \(t.da >> 20)/\(t.tong >> 20) MB")
      self.bao?(["loai": "dut", "ten": t.ten, "xong": t.da, "tong": t.tong])
    }
  }

  private func doc(_ k: Khach) {
    // Đang nhận phim thì gom từng mẻ lớn, đỡ ghi và đánh thức máy quá nhiều lần.
    let it = k.tep == nil ? 1 : Int(max(1, min(1 << 18, k.dai - k.nhan)))
    k.conn.receive(minimumIncompleteLength: it, maximumLength: 1 << 20) { [weak self] d, _, het, loi in
      guard let self else { return }
      if let d, !d.isEmpty {
        if k.coDau {
          guard self.ghi(k, d) else { return }
        } else {
          k.dau.append(d)
          guard let r = k.dau.range(of: Data("\r\n\r\n".utf8)) else {
            if k.dau.count > 32768 { return k.conn.cancel() }
            return het || loi != nil ? k.conn.cancel() : self.doc(k)
          }
          let than = k.dau.subdata(in: r.upperBound..<k.dau.count)
          let dau = String(decoding: k.dau.subdata(in: 0..<r.lowerBound), as: UTF8.self)
          k.coDau = true
          k.dau = Data()
          guard self.xuLy(k, dau) else { return }
          if !than.isEmpty, !self.ghi(k, than) { return }
        }
      }
      if k.tep != nil, k.nhan >= k.dai { return self.xongManh(k) }
      if het || loi != nil { return k.conn.cancel() }
      self.doc(k)
    }
  }

  private func tra(_ k: Khach, _ ma: Int, _ than: Data, _ kieu: String = "application/json; charset=utf-8") {
    let chu = [200: "OK", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 409: "Conflict", 415: "Unsupported Media Type", 507: "Insufficient Storage"][ma] ?? "Error"
    let h = "HTTP/1.1 \(ma) \(chu)\r\nContent-Type: \(kieu)\r\nContent-Length: \(than.count)\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'\r\nConnection: close\r\n\r\n"
    k.conn.send(content: Data(h.utf8) + than, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
      // Đợi trình duyệt đọc hết rồi mới đóng.
      self.q.asyncAfter(deadline: .now() + 1) { k.conn.cancel() }
    })
  }

  private func tra(_ k: Khach, _ ma: Int, _ j: [String: Any]) {
    tra(k, ma, (try? JSONSerialization.data(withJSONObject: j)) ?? Data("{}".utf8))
  }

  /// true = tiếp tục nhận thân file.
  private func xuLy(_ k: Khach, _ dau: String) -> Bool {
    let dong = dau.components(separatedBy: "\r\n")
    let d1 = dong[0].split(separator: " ")
    guard d1.count >= 2 else { tra(k, 400, [:]); return false }
    var h: [String: String] = [:]
    for x in dong.dropFirst() {
      guard let i = x.firstIndex(of: ":") else { continue }
      h[x[..<i].lowercased()] = x[x.index(after: i)...].trimmingCharacters(in: .whitespaces)
    }
    // Chỉ nhận khi gọi thẳng bằng địa chỉ IP: chặn trang web lạ trỏ tên miền về máy này.
    let host = (h["host"] ?? "").split(separator: ":").first.map(String.init) ?? ""
    guard !host.isEmpty, host.allSatisfy({ $0.isNumber || $0 == "." }) else { tra(k, 403, [:]); return false }
    if let o = h["origin"], o != "http://\(h["host"] ?? "")" { tra(k, 403, [:]); return false }

    // Trình duyệt gửi dấu cách trong tên file thành "+", URLComponents không tự đổi lại.
    let u = URLComponents(string: d1[1].replacingOccurrences(of: "+", with: "%20"))
    for x in u?.queryItems ?? [] { k.q[x.name] = x.value ?? "" }
    let duong = u?.path ?? ""
    let post = d1[0] == "POST"

    if !post, duong == "/" {
      bao?(["loai": "mo"])
      tra(k, 200, Data(TrangPC.html.utf8), "text/html; charset=utf-8")
      return false
    }
    guard ["/vao", "/do", "/gui", "/xong"].contains(duong), post == (duong == "/gui") else { tra(k, 404, [:]); return false }

    if duong == "/vao" {
      bao?(["loai": "vao"])
      tra(k, 200, ["ok": true, "trong": KhoPhim.conTrong(), "duoi": Array(KhoPhim.duoiPhim.union(KhoPhim.duoiPhuDe).union(KhoPhim.duoiTieng).union(KhoPhim.duoiFont)).sorted()])
      return false
    }
    if duong == "/xong" {
      let f = luot.removeValue(forKey: k.q["lo"] ?? "") ?? []
      KhoPhim.shared.ghepLuot(f)
      KhoPhim.shared.doThongTin()
      bao?(["loai": "het", "so": f.count])
      tra(k, 200, ["ok": true])
      return false
    }

    let ten = KhoPhim.tenSach(k.q["ten"] ?? "")
    guard !ten.isEmpty, let tong = Int64(k.q["size"] ?? ""), tong > 0, tong < 1 << 42 else { tra(k, 400, ["loi": "Thiếu tên file"]); return false }
    guard KhoPhim.nhanDuoc(KhoPhim.duoi(ten)) else { tra(k, 415, ["loi": "App chưa đọc được đuôi này"]); return false }
    let dich = KhoPhim.shared.dangNhan.appendingPathComponent(Self.khoa("\(ten)|\(k.q["sua"] ?? "")", tong))

    if duong == "/do" {
      // File này vừa nhận đủ trong cùng lượt, chỉ là PC chưa nghe được câu trả lời.
      if vuaXong.contains(dich.path + (k.q["lo"] ?? "")) { tra(k, 200, ["du": true]); return false }
      guard let t = mo(ten, tong, dich) else { tra(k, 507, ["loi": "Không ghi được file"]); return false }
      if let lo = k.q["lo"] { t.lo = lo }
      if tong - t.da > KhoPhim.conTrong() - 300_000_000 {
        if t.dangGhi.isEmpty { nhan[dich.path] = nil }
        tra(k, 507, ["loi": "iPhone không đủ chỗ trống"])
        return false
      }
      // Đủ mảnh rồi mà lần trước chưa kịp cất vào thư viện.
      if t.xong.count == t.so { xongTep(k, t); return false }
      tra(k, 200, ["co": t.xong.sorted(), "manh": Self.manh])
      return false
    }
    guard let i = Int(k.q["i"] ?? ""), let t = mo(ten, tong, dich), i >= 0, i < t.so, Int64(h["content-length"] ?? "") == t.dai(i) else {
      tra(k, 400, ["loi": "Yêu cầu không đúng"])
      return false
    }
    if t.xong.contains(i) { t.xong.remove(i) }
    // Kết nối cũ của cùng mảnh (đứt mà chưa hết hạn) thì đóng, nhường cho kết nối mới.
    if let cu = t.dangGhi[i] { bo(cu); cu.conn.cancel() }
    k.tep = t
    k.i = i
    k.dai = t.dai(i)
    t.dangGhi[i] = k
    t.den = Date()
    if let lo = k.q["lo"] { t.lo = lo }
    guiTien(t, ep: false)
    if h["expect"]?.lowercased() == "100-continue" {
      k.conn.send(content: Data("HTTP/1.1 100 Continue\r\n\r\n".utf8), completion: .contentProcessed { _ in })
    }
    return true
  }

  private func mo(_ ten: String, _ tong: Int64, _ dich: URL) -> TepNhan? {
    if let t = nhan[dich.path] { return t }
    guard let t = TepNhan(ten: ten, tong: tong, dich: dich) else { return nil }
    nhan[dich.path] = t
    return t
  }

  static func khoa(_ ten: String, _ size: Int64) -> String {
    var h: UInt64 = 14_695_981_039_346_656_037
    for b in "\(ten)|\(size)".utf8 { h = (h ^ UInt64(b)) &* 1_099_511_628_211 }
    return String(h, radix: 16)
  }

  private func ghi(_ k: Khach, _ d: Data) -> Bool {
    guard let t = k.tep else { return false }
    let n = Int(min(Int64(d.count), k.dai - k.nhan))
    let cho = Int64(k.i) * Self.manh + k.nhan
    let luc = DispatchTime.now().uptimeNanoseconds
    let duoc = d.withUnsafeBytes { b -> Bool in
      var x = 0
      while x < n {
        let w = pwrite(t.fd, b.baseAddress! + x, n - x, off_t(cho + Int64(x)))
        if w < 0, errno == EINTR { continue }
        if w <= 0 { return false }
        x += w
      }
      return true
    }
    t.oDia += Double(DispatchTime.now().uptimeNanoseconds - luc) / 1e9
    guard duoc else {
      t.dangGhi[k.i] = nil
      k.tep = nil
      bao?(["loai": "loi", "ten": t.ten, "loi": "Hết chỗ trống trên iPhone"])
      tra(k, 507, ["loi": "Hết chỗ trống trên iPhone"])
      return false
    }
    k.nhan += Int64(n)
    t.den = Date()
    guiTien(t, ep: false)
    return true
  }

  private func guiTien(_ t: TepNhan, ep: Bool) {
    guard ep || Date().timeIntervalSince(baoLuc) > 0.25 else { return }
    baoLuc = Date()
    let da = t.da
    let s = baoLuc.timeIntervalSince(t.mocLuc)
    if s > 1 {
      let v = Double(max(0, da - t.mocDa)) / s
      t.tocDo = t.tocDo > 0 ? t.tocDo * 0.6 + v * 0.4 : v
      t.mocLuc = baoLuc
      t.mocDa = da
    }
    let n = baoLuc.timeIntervalSince(t.nkLuc)
    if n >= 5 {
      NhatKy.shared.ghi("NHAN", String(format: "%d/%d MB, %.1f MB/giây, %d đường, chờ ổ đĩa %.0f%% thời gian", da >> 20, t.tong >> 20, Double(max(0, da - t.nkDa)) / n / 1e6, t.dangGhi.count, (t.oDia - t.nkODia) / n * 100))
      (t.nkLuc, t.nkDa, t.nkODia) = (baoLuc, da, t.oDia)
    }
    bao?(["loai": "nhan", "ten": t.ten, "xong": da, "tong": t.tong, "tocDo": t.tocDo])
  }

  private func xongManh(_ k: Khach) {
    guard let t = k.tep else { return }
    k.tep = nil
    t.dangGhi[k.i] = nil
    t.xong.insert(k.i)
    t.den = Date()
    if t.xong.count < t.so {
      t.luu()
      tra(k, 200, ["ok": true])
    } else {
      xongTep(k, t)
    }
  }

  private func xongTep(_ k: Khach, _ t: TepNhan) {
    nhan[t.dich.path] = nil
    let kho = KhoPhim.shared
    let dir = KhoPhim.duoiFont.contains(KhoPhim.duoi(t.ten)) ? kho.thuFont : kho.goc
    let den = kho.choTrong(t.ten, trong: dir)
    do {
      try FileManager.default.moveItem(at: t.dich, to: den)
    } catch {
      t.luu()
      tra(k, 507, ["loi": "Không lưu được file"])
      return
    }
    try? FileManager.default.removeItem(at: t.ghiNho)
    let s = max(0.01, Date().timeIntervalSince(t.tu))
    NhatKy.shared.ghi("NHAN", String(format: "XONG %@: %d MB trong %.1f giây, trung bình %.1f MB/giây, chờ ổ đĩa %.1f giây", t.ten, (t.tong - t.daTu) >> 20, s, Double(t.tong - t.daTu) / s / 1e6, t.oDia))
    vuaXong.insert(t.dich.path + t.lo)
    luot[t.lo, default: []].append((dir == kho.thuFont ? "Font/" : "") + den.lastPathComponent)
    bao?(["loai": "xong", "ten": t.ten, "tong": t.tong])
    // Đo thời lượng, chụp ảnh nhỏ để tới hết lượt: làm ngay lúc này thì chậm file đang gửi kế.
    tra(k, 200, ["ok": true, "du": true])
  }
}
