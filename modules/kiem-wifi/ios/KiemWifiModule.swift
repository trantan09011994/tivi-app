import CFNetwork
import ExpoModulesCore
import Network

/// Tên máy nghe được; chỉ đụng tới trên hàng đợi `q`.
private final class HopTen {
  var ten = Set<String>()
}

/// Mục "Kiểm Wi-Fi": phần đo, chạy khi người dùng mở mục này. Phần kết luận nằm ở src/kiemwifi/ketluan.ts.
/// Không quét cổng, không gửi gì tới máy khác trong mạng (chỉ ping bộ phát và nghe máy tự giới thiệu qua Bonjour).
public final class KiemWifiModule: Module {
  private let q = DispatchQueue(label: "kiem-wifi-mang")

  public func definition() -> ModuleDefinition {
    Name("KiemWifi")

    // Đang nối gì: Wi-Fi, 4G, VPN, proxy, địa chỉ máy, bộ phát.
    AsyncFunction("mang") { (promise: Promise) in
      self.duong(.wifi) { wifi in
        self.duong(.cellular) { cell in
          var r = Self.proxy()
          let cong = wifi?.availableInterfaces.first { $0.type == .wifi }?.name ?? "en0"
          r["wifi"] = wifi?.status == .satisfied
          r["4g"] = cell?.status == .satisfied
          r["cong"] = cong
          if let ip = Self.ip(cong) { r["ip"] = ip }
          for g in wifi?.gateways ?? [] {
            if case .hostPort(let h, _) = g, case .ipv4(let a) = h {
              r["gw"] = "\(a)".components(separatedBy: "%")[0]
              break
            }
          }
          promise.resolve(r)
        }
      }
    }

    AsyncFunction("tai") { (o: [String: Any], promise: Promise) in
      guard let host = o["host"] as? String, !host.isEmpty else { return promise.resolve(["loi": "dia-chi"]) }
      func so(_ k: String) -> Double? { (o[k] as? NSNumber)?.doubleValue }
      var y = KetNoi.Yeu(host: host)
      y.tls = o["tls"] as? Bool ?? true
      y.port = UInt16(clamping: Int(so("port") ?? (y.tls ? 443 : 80)))
      y.path = o["path"] as? String ?? "/"
      y.duong = o["duong"] as? String ?? "wifi"
      y.toiDa = Int(so("toiDa") ?? 65_536)
      y.giay = so("giay") ?? 8
      y.chiBatTay = o["chiBatTay"] as? Bool ?? false
      y.gui = Int(so("gui") ?? 0)
      y.giuThan = o["giuThan"] as? Bool ?? true
      KetNoi(y).chay { promise.resolve($0) }
    }

    AsyncFunction("ping") { (ip: String, lan: Int, cong: String, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        promise.resolve(Ping.chay(ip, lan: min(max(lan, 1), 50), cong: cong))
      }
    }

    // Nghe các máy tự giới thiệu (tivi, loa, máy in...). Trả tên, không hỏi thêm gì máy đó.
    AsyncFunction("mayKhac") { (giay: Double, promise: Promise) in
      let loai = ["_airplay._tcp", "_raop._tcp", "_googlecast._tcp", "_ipp._tcp", "_printer._tcp", "_smb._tcp", "_companion-link._tcp"]
      let hop = HopTen()
      let p = NWParameters()
      p.requiredInterfaceType = .wifi
      let ds = loai.map { NWBrowser(for: .bonjour(type: $0, domain: nil), using: p) }
      for b in ds {
        b.browseResultsChangedHandler = { kq, _ in
          for r in kq {
            guard case .service(let n, let type, _, _) = r.endpoint else { continue }
            // Loa AirPlay tự khai dạng "A1B2C3@Tên": bỏ phần mã để không đếm hai lần.
            hop.ten.insert(type.hasPrefix("_raop") ? String(n.split(separator: "@", maxSplits: 1).last ?? "") : n)
          }
        }
        b.start(queue: self.q)
      }
      self.q.asyncAfter(deadline: .now() + giay) {
        ds.forEach { $0.cancel() }
        promise.resolve(Array(hop.ten).sorted())
      }
    }
  }

  private func duong(_ loai: NWInterface.InterfaceType, _ cb: @escaping (NWPath?) -> Void) {
    let m = NWPathMonitor(requiredInterfaceType: loai)
    var roi = false
    let tra: (NWPath?) -> Void = { p in
      if roi { return }
      roi = true
      m.cancel()
      cb(p)
    }
    m.pathUpdateHandler = { p in tra(p) }
    m.start(queue: q)
    q.asyncAfter(deadline: .now() + 2) { tra(nil) }
  }

  private static func proxy() -> [String: Any] {
    var r: [String: Any] = ["proxy": "", "vpn": false]
    guard let d = CFNetworkCopySystemProxySettings()?.takeRetainedValue() as? [String: Any] else { return r }
    if (d["HTTPEnable"] as? NSNumber)?.boolValue == true { r["proxy"] = d["HTTPProxy"] as? String ?? "có" }
    if (d["ProxyAutoConfigEnable"] as? NSNumber)?.boolValue == true { r["proxy"] = d["ProxyAutoConfigURLString"] as? String ?? "tự động" }
    if let s = d["__SCOPED__"] as? [String: Any] {
      r["vpn"] = s.keys.contains { k in ["utun", "ipsec", "ppp", "tap", "tun"].contains { k.hasPrefix($0) } }
    }
    return r
  }

  private static func ip(_ cong: String) -> String? {
    var ds: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ds) == 0 else { return nil }
    defer { freeifaddrs(ds) }
    var p = ds
    while let i = p {
      if let a = i.pointee.ifa_addr, a.pointee.sa_family == UInt8(AF_INET), String(cString: i.pointee.ifa_name) == cong {
        var b = [CChar](repeating: 0, count: Int(NI_MAXHOST))
        if getnameinfo(a, socklen_t(a.pointee.sa_len), &b, socklen_t(b.count), nil, 0, NI_NUMERICHOST) == 0 { return String(cString: b) }
      }
      p = i.pointee.ifa_next
    }
    return nil
  }
}
