import Darwin
import Foundation

/// Ping ICMP (loại iOS cho app thường dùng), đi đúng cổng Wi-Fi. Chỉ dùng cho bộ phát Wi-Fi và một máy chủ ngoài Internet.
enum Ping {
  static func chay(_ ip: String, lan: Int, cong: String) -> [String: Any] {
    var dich = sockaddr_in()
    dich.sin_family = sa_family_t(AF_INET)
    dich.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    guard inet_pton(AF_INET, ip, &dich.sin_addr) == 1 else { return ["loi": "dia-chi"] }
    let s = socket(AF_INET, SOCK_DGRAM, IPPROTO_ICMP)
    guard s >= 0 else { return ["loi": "socket"] }
    defer { close(s) }
    var idx = if_nametoindex(cong)
    if idx > 0 { setsockopt(s, IPPROTO_IP, IP_BOUND_IF, &idx, socklen_t(MemoryLayout<UInt32>.size)) }
    var cho = timeval(tv_sec: 0, tv_usec: 50_000)
    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &cho, socklen_t(MemoryLayout<timeval>.size))

    let dau: [UInt8] = Array("KIEMWIFI".utf8) + (0..<8).map { _ in UInt8.random(in: 0...255) }
    var luc = [Double](repeating: 0, count: lan)
    var ms = [Double?](repeating: nil, count: lan)
    var buf = [UInt8](repeating: 0, count: 1500)
    let gio = { ProcessInfo.processInfo.systemUptime }

    func nhan(toi: Double) {
      while gio() < toi {
        let n = recv(s, &buf, buf.count, 0)
        if n < 8 { continue }
        // iOS trả kèm đầu IP: bỏ qua nếu có.
        var o = 0
        if buf[0] >> 4 == 4 { o = Int(buf[0] & 15) * 4 }
        guard n >= o + 8 + dau.count, buf[o] == 0, Array(buf[(o + 8)..<(o + 8 + dau.count)]) == dau else { continue }
        let i = Int(buf[o + 6]) << 8 | Int(buf[o + 7])
        if i < lan, ms[i] == nil { ms[i] = (gio() - luc[i]) * 1000 }
        if ms.allSatisfy({ $0 != nil }) { return }
      }
    }

    var guiDuoc = 0
    for i in 0..<lan {
      var g: [UInt8] = [8, 0, 0, 0, 0x4b, 0x57, UInt8(i >> 8), UInt8(i & 255)] + dau
      var t: UInt32 = 0
      for k in stride(from: 0, to: g.count, by: 2) { t += UInt32(g[k]) << 8 | UInt32(g[k + 1]) }
      while t >> 16 != 0 { t = (t & 0xffff) + (t >> 16) }
      let ck = ~UInt16(t)
      g[2] = UInt8(ck >> 8)
      g[3] = UInt8(ck & 255)
      luc[i] = gio()
      let n = withUnsafePointer(to: &dich) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { sendto(s, g, g.count, 0, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
      }
      if n > 0 { guiDuoc += 1 }
      nhan(toi: luc[i] + 0.1)
    }
    if ms.contains(where: { $0 == nil }) { nhan(toi: gio() + 0.9) }
    return ["gui": guiDuoc, "ms": ms.compactMap { $0 }]
  }
}
