import Foundation
import Network
import Security

/// Một lượt hỏi HTTP/1.1 đi đúng đường đã chọn (Wi-Fi hoặc 4G/5G).
/// Không dùng URLSession: khi Wi-Fi chưa ra được Internet, iOS có thể lặng lẽ chuyển sang 4G và kết quả kiểm sẽ sai.
final class KetNoi {
  struct Yeu {
    var host: String
    var port: UInt16 = 443
    var tls = true
    var path = "/"
    var duong = "wifi"  // "wifi" | "4g"
    var toiDa = 65_536  // đọc tối đa bao nhiêu byte thân
    var giay = 8.0
    var chiBatTay = false  // chỉ cần nối (và bắt tay TLS) xong
    var gui = 0  // > 0: POST chừng này byte để đo tải lên
    var giuThan = true  // false: chỉ đếm byte, không giữ trong RAM (đo tốc độ)
  }

  private let y: Yeu
  private let q = DispatchQueue(label: "kiem-wifi")
  private let c: NWConnection
  private var giu: KetNoi?  // giữ sống tới khi xong
  private var xong: (([String: Any]) -> Void)?
  private var kq: [String: Any] = [:]
  private var dem = Data()
  private var coDau = false
  private var soByte = 0
  private var dai: Int?
  private var t0 = Date()
  private var tDau: Date?  // lúc bắt đầu nhận thân / bắt đầu gửi
  private var tCuoi: Date?

  init(_ y: Yeu) {
    self.y = y
    let tcp = NWProtocolTCP.Options()
    tcp.connectionTimeout = max(2, Int(y.giay))
    tcp.noDelay = true
    var hop: ((Bool, String, String, Int) -> Void)?
    let p: NWParameters
    if y.tls {
      let t = NWProtocolTLS.Options()
      sec_protocol_options_set_min_tls_protocol_version(t.securityProtocolOptions, .TLSv12)
      sec_protocol_options_add_tls_application_protocol(t.securityProtocolOptions, "http/1.1")
      sec_protocol_options_set_verify_block(t.securityProtocolOptions, { _, secTrust, tra in
        let trust = sec_trust_copy_ref(secTrust).takeRetainedValue()
        SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, y.host as CFString))
        var loi: CFError?
        let ok = SecTrustEvaluateWithError(trust, &loi)
        let chuoi = (SecTrustCopyCertificateChain(trust) as? [SecCertificate]) ?? []
        let ten = chuoi.map { (SecCertificateCopySubjectSummary($0) as String?) ?? "" }
        let ma = loi.map { CFErrorGetCode($0) } ?? 0
        hop?(ok, ten.first ?? "", ten.dropFirst().joined(separator: " | "), ma)
        tra(ok)  // chứng chỉ sai thì không nối tiếp, không gửi gì
      }, q)
      p = NWParameters(tls: t, tcp: tcp)
    } else {
      p = NWParameters(tls: nil, tcp: tcp)
    }
    p.requiredInterfaceType = y.duong == "4g" ? .cellular : .wifi
    p.preferNoProxies = true
    c = NWConnection(host: NWEndpoint.Host(y.host), port: NWEndpoint.Port(rawValue: y.port) ?? 443, using: p)
    hop = { [weak self] ok, la, cap, ma in
      self?.kq["chungChi"] = ok
      self?.kq["chuNhan"] = la
      self?.kq["capBoi"] = cap
      if ma != 0 { self?.kq["maChungChi"] = ma }
    }
  }

  func chay(_ cb: @escaping ([String: Any]) -> Void) {
    xong = cb
    giu = self
    t0 = Date()
    c.stateUpdateHandler = { [weak self] s in self?.doi(s) }
    c.start(queue: q)
    q.asyncAfter(deadline: .now() + y.giay) { [weak self] in
      guard let self else { return }
      // Đo tốc độ thì hết giờ là kết thúc bình thường: lấy số đã đo được.
      self.ket(self.soByte > 0 && !self.y.giuThan ? nil : "het-gio")
    }
  }

  private func doi(_ s: NWConnection.State) {
    switch s {
    case .ready:
      kq["noi"] = Int(Date().timeIntervalSince(t0) * 1000)
      ghiIp()
      if y.chiBatTay { return ket(nil) }
      gui()
      doc()
    case .waiting(let e), .failed(let e):
      ghiIp()
      if case .tls = e { return ket("tls") }
      if case .dns = e { return ket("dns") }
      if kq["chungChi"] as? Bool == false { return ket("tls") }
      if case .failed = s { ket("khong-noi") }
      // .waiting (vd. 4G đang thức dậy): chờ tới hết giờ
    default: break
    }
  }

  private func ghiIp() {
    guard case .hostPort(let h, _)? = c.currentPath?.remoteEndpoint else { return }
    switch h {
    case .ipv4(let a): kq["ip"] = "\(a)".components(separatedBy: "%")[0]
    case .ipv6(let a): kq["ip"] = "\(a)".components(separatedBy: "%")[0]
    default: break
    }
  }

  private func gui() {
    var dau = "\(y.gui > 0 ? "POST" : "GET") \(y.path) HTTP/1.1\r\nHost: \(y.host)\r\n"
    dau += "User-Agent: Mozilla/5.0 (iPhone; CPU iPhone OS 17_7 like Mac OS X) AppleWebKit/605.1.15\r\n"
    dau += "Accept: */*\r\nAccept-Encoding: identity\r\nConnection: close\r\n"
    if y.gui > 0 { dau += "Content-Type: application/octet-stream\r\nContent-Length: \(y.gui)\r\n" }
    dau += "\r\n"
    c.send(content: dau.data(using: .utf8), completion: .contentProcessed { [weak self] _ in
      guard let self, self.y.gui > 0 else { return }
      self.tDau = Date()
      self.guiTiep(self.y.gui)
    })
  }

  private static let khoi = Data(count: 65_536)
  private func guiTiep(_ con: Int) {
    guard con > 0, xong != nil else { return }
    let n = min(con, Self.khoi.count)
    c.send(content: Self.khoi.prefix(n), completion: .contentProcessed { [weak self] e in
      guard let self, e == nil else { return }
      self.soByte += n
      self.tCuoi = Date()
      self.guiTiep(con - n)
    })
  }

  private func doc() {
    c.receive(minimumIncompleteLength: 1, maximumLength: 262_144) { [weak self] d, _, het, e in
      guard let self, self.xong != nil else { return }
      if let d, !d.isEmpty { self.nhan(d) }
      if self.xong == nil { return }
      if het || e != nil { return self.ket(self.coDau ? nil : "khong-tra-loi") }
      self.doc()
    }
  }

  private func nhan(_ d: Data) {
    if coDau { return than(d) }
    dem.append(d)
    guard let r = dem.range(of: Data("\r\n\r\n".utf8)) else {
      if dem.count > 65_536 { ket("khong-tra-loi") }
      return
    }
    let dong = (String(data: dem[..<r.lowerBound], encoding: .isoLatin1) ?? "").components(separatedBy: "\r\n")
    let phan = dong[0].split(separator: " ")
    kq["ma"] = phan.count > 1 ? Int(phan[1]) ?? 0 : 0
    for l in dong.dropFirst() {
      guard let i = l.firstIndex(of: ":") else { continue }
      let k = l[..<i].lowercased()
      let v = l[l.index(after: i)...].trimmingCharacters(in: .whitespaces)
      if k == "location" { kq["toi"] = v }
      if k == "date" { kq["gio"] = v }
      if k == "content-length" { dai = Int(v) }
    }
    coDau = true
    let con = Data(dem[r.upperBound...])
    dem = Data()
    if y.gui > 0 {
      tCuoi = Date()
      return ket(nil)
    }
    tDau = Date()
    if dai == 0 { return ket(nil) }
    than(con)
  }

  private func than(_ d: Data) {
    if d.isEmpty { return }
    soByte += d.count
    tCuoi = Date()
    if y.giuThan { dem.append(d) }
    if soByte >= y.toiDa || (dai.map { soByte >= $0 } ?? false) { ket(nil) }
  }

  private func ket(_ loi: String?) {
    guard let cb = xong else { return }
    xong = nil
    if let loi { kq["loi"] = loi }
    kq["ms"] = Int(Date().timeIntervalSince(t0) * 1000)
    kq["byte"] = soByte
    if let a = tDau, let b = tCuoi { kq["giay"] = max(0.001, b.timeIntervalSince(a)) }
    if y.giuThan, coDau, y.gui == 0 { kq["than"] = String(decoding: dem.prefix(y.toiDa), as: UTF8.self) }
    c.stateUpdateHandler = nil
    c.cancel()
    cb(kq)
    giu = nil
  }
}
