import Foundation
import Network
import UIKit

/// Cổng nhận phim trong mạng nhà: PC mở http://<ip>:53319, thả file, phim ghi thẳng vào thư viện.
///   GET  /              trang thả file
///   GET  /vao?k=        kiểm mã 4 số
///   GET  /do?k&ten&size đã nhận được bao nhiêu byte (để gửi tiếp khi đứt mạng)
///   POST /gui?k&ten&size&tu&lo  thân là phần còn lại của file
///   GET  /xong?k&lo     hết một lượt thả
/// Chỉ chạy khi màn "Nhận phim" đang mở.
final class CongPhim: @unchecked Sendable {
  static let shared = CongPhim()
  static let cong: UInt16 = 53319

  private let q = DispatchQueue(label: "cong-phim", qos: .userInitiated)
  private var nghe: NWListener?
  private var chay = false
  private var ma = ""
  private var sai = 0
  private var khoaDen = Date.distantPast
  private var ket: [ObjectIdentifier: Khach] = [:]
  private var luot: [String: [String]] = [:]
  private var baoLuc = Date.distantPast
  private var dangGhi: Set<String> = []
  var bao: (([String: Any]) -> Void)?

  private final class Khach {
    let conn: NWConnection
    var dau = Data()
    var coDau = false
    var q: [String: String] = [:]
    var dai: Int64 = 0
    var nhan: Int64 = 0
    var tu: Int64 = 0
    var tong: Int64 = 0
    var tep: FileHandle?
    var dich: URL?
    var ten = ""
    var lo = ""
    var batDau = Date()
    init(_ c: NWConnection) { conn = c }
  }

  // MARK: Bật, tắt

  func bat() -> [String: Any] {
    q.sync {
      if !chay {
        chay = true
        ma = String(format: "%04d", Int.random(in: 0...9999))
        sai = 0
        khoaDen = .distantPast
        luot = [:]
      }
      // Gọi lại lúc app vừa quay lại màn hình: iOS đã bỏ cổng cũ, mở cổng mới và giữ nguyên mã.
      nghe?.cancel()
      nghe = nil
      moCong()
      return ["ip": Self.diaChi() ?? "", "cong": Int(Self.cong), "ma": ma]
    }
  }

  func tat() {
    q.async {
      self.chay = false
      self.nghe?.cancel()
      self.nghe = nil
      for k in self.ket.values {
        try? k.tep?.close()
        k.conn.cancel()
      }
      self.ket = [:]
      self.dangGhi = []
    }
  }

  private func moCong() {
    guard chay, nghe == nil else { return }
    do {
      let p = NWParameters.tcp
      p.allowLocalEndpointReuse = true
      p.prohibitedInterfaceTypes = [.cellular]
      let l = try NWListener(using: p, on: NWEndpoint.Port(rawValue: Self.cong)!)
      l.newConnectionHandler = { [weak self] c in self?.nhanKhach(c) }
      l.stateUpdateHandler = { [weak self] s in
        guard let self else { return }
        if case .failed = s {
          self.nghe?.cancel()
          self.nghe = nil
          self.q.asyncAfter(deadline: .now() + 1.5) { self.moCong() }
        }
      }
      l.start(queue: q)
      nghe = l
    } catch {
      q.asyncAfter(deadline: .now() + 2) { self.moCong() }
    }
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

  /// Khách rời đi: đóng file, phần đã nhận giữ lại để gửi tiếp.
  private func bo(_ k: Khach) {
    guard ket.removeValue(forKey: ObjectIdentifier(k)) != nil else { return }
    if let t = k.tep {
      try? t.close()
      k.tep = nil
      dangGhi.remove(k.dich?.path ?? "")
      bao?(["loai": "dut", "ten": k.ten, "xong": k.tu + k.nhan, "tong": k.tong])
    }
  }

  private func doc(_ k: Khach) {
    k.conn.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] d, _, het, loi in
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
      if k.tep != nil, k.nhan >= k.dai { return self.xong(k) }
      if het || loi != nil { return k.conn.cancel() }
      self.doc(k)
    }
  }

  private func tra(_ k: Khach, _ ma: Int, _ than: Data, _ kieu: String = "application/json; charset=utf-8") {
    let chu = [200: "OK", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 409: "Conflict", 415: "Unsupported Media Type", 429: "Too Many Requests", 507: "Insufficient Storage"][ma] ?? "Error"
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

    if Date() < khoaDen { tra(k, 429, ["loi": "Nhập sai nhiều lần, đợi 1 phút rồi thử lại"]); return false }
    guard k.q["k"] == ma else {
      sai += 1
      if sai >= 10 {
        sai = 0
        khoaDen = Date().addingTimeInterval(60)
      }
      tra(k, 403, ["loi": "Sai mã"])
      return false
    }
    sai = 0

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
    let dich = KhoPhim.shared.dangNhan.appendingPathComponent(Self.khoa(ten, tong))
    let da = (try? FileManager.default.attributesOfItem(atPath: dich.path)[.size] as? NSNumber)?.int64Value ?? 0

    if duong == "/do" {
      if tong - da > KhoPhim.conTrong() - 300_000_000 { tra(k, 507, ["loi": "iPhone không đủ chỗ trống"]); return false }
      tra(k, 200, ["co": min(da, tong)])
      return false
    }
    guard let tu = Int64(k.q["tu"] ?? ""), let dai = Int64(h["content-length"] ?? ""), tu >= 0, dai >= 0, tu + dai == tong else {
      tra(k, 400, ["loi": "Yêu cầu không đúng"])
      return false
    }
    // Kết nối cũ của cùng file (đứt mà chưa hết hạn) thì đóng, nhường cho kết nối mới.
    for x in ket.values where x !== k && x.dich == dich { bo(x); x.conn.cancel() }
    let co = (try? FileManager.default.attributesOfItem(atPath: dich.path)[.size] as? NSNumber)?.int64Value ?? 0
    guard tu <= co else { tra(k, 409, ["loi": "Lệch chỗ gửi tiếp", "co": co]); return false }
    if dai > KhoPhim.conTrong() - 300_000_000 { tra(k, 507, ["loi": "iPhone không đủ chỗ trống"]); return false }
    if !FileManager.default.fileExists(atPath: dich.path) { FileManager.default.createFile(atPath: dich.path, contents: nil) }
    guard let t = try? FileHandle(forWritingTo: dich), (try? t.truncate(atOffset: UInt64(tu))) != nil, (try? t.seek(toOffset: UInt64(tu))) != nil else {
      tra(k, 507, ["loi": "Không ghi được file"])
      return false
    }
    k.tep = t
    k.dich = dich
    k.ten = ten
    k.lo = k.q["lo"] ?? ""
    k.tu = tu
    k.dai = dai
    k.tong = tong
    k.batDau = Date()
    dangGhi.insert(dich.path)
    guiTien(k, ep: true)
    if h["expect"]?.lowercased() == "100-continue" {
      k.conn.send(content: Data("HTTP/1.1 100 Continue\r\n\r\n".utf8), completion: .contentProcessed { _ in })
    }
    if dai == 0 { xong(k); return false }
    return true
  }

  static func khoa(_ ten: String, _ size: Int64) -> String {
    var h: UInt64 = 14_695_981_039_346_656_037
    for b in "\(ten)|\(size)".utf8 { h = (h ^ UInt64(b)) &* 1_099_511_628_211 }
    return String(h, radix: 16)
  }

  private func ghi(_ k: Khach, _ d: Data) -> Bool {
    guard let t = k.tep else { return false }
    let lay = d.prefix(Int(min(Int64(d.count), k.dai - k.nhan)))
    do {
      try t.write(contentsOf: lay)
    } catch {
      try? t.close()
      k.tep = nil
      bao?(["loai": "loi", "ten": k.ten, "loi": "Hết chỗ trống trên iPhone"])
      tra(k, 507, ["loi": "Hết chỗ trống trên iPhone"])
      return false
    }
    k.nhan += Int64(lay.count)
    guiTien(k, ep: false)
    return true
  }

  private func guiTien(_ k: Khach, ep: Bool) {
    guard ep || Date().timeIntervalSince(baoLuc) > 0.25 else { return }
    baoLuc = Date()
    let s = Date().timeIntervalSince(k.batDau)
    bao?(["loai": "nhan", "ten": k.ten, "xong": k.tu + k.nhan, "tong": k.tong, "tocDo": s > 0.5 ? Double(k.nhan) / s : 0])
  }

  private func xong(_ k: Khach) {
    guard let t = k.tep, let dich = k.dich else { return }
    try? t.close()
    k.tep = nil
    dangGhi.remove(dich.path)
    let kho = KhoPhim.shared
    let dir = KhoPhim.duoiFont.contains(KhoPhim.duoi(k.ten)) ? kho.thuFont : kho.goc
    let den = kho.choTrong(k.ten, trong: dir)
    do {
      try FileManager.default.moveItem(at: dich, to: den)
    } catch {
      tra(k, 507, ["loi": "Không lưu được file"])
      return
    }
    let r = (dir == kho.thuFont ? "Font/" : "") + den.lastPathComponent
    luot[k.lo, default: []].append(r)
    bao?(["loai": "xong", "ten": den.lastPathComponent, "tong": k.tong])
    kho.doThongTin()
    tra(k, 200, ["ok": true, "ten": den.lastPathComponent])
  }
}
