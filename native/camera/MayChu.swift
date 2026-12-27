import Foundation
import Network

/// Máy chủ web nhỏ trong app: đưa trang xem, bắt tay WebRTC, đo tốc độ. Mọi đường dẫn đều cần đúng khóa.
final class MayChu {
    static let cong: UInt16 = 8080
    private var nghe: NWListener?
    private let hang = DispatchQueue(label: "maychu")
    var khiChao: ((String, @escaping (String?) -> Void) -> Void)?
    var khiLoi: ((String) -> Void)?

    func bat() {
        tat()
        let p = NWParameters.tcp
        p.allowLocalEndpointReuse = true
        guard let n = try? NWListener(using: p, on: NWEndpoint.Port(rawValue: Self.cong)!) else { khiLoi?("Không mở được cổng \(Self.cong)"); return }
        n.newConnectionHandler = { [weak self] c in self?.nhan(c) }
        n.stateUpdateHandler = { [weak self] s in
            if case .failed(let e) = s { DispatchQueue.main.async { self?.khiLoi?("Lỗi mạng: \(e.localizedDescription)") } }
        }
        n.start(queue: hang)
        nghe = n
    }

    func tat() { nghe?.cancel(); nghe = nil }

    private func nhan(_ c: NWConnection) {
        c.stateUpdateHandler = { s in if case .failed = s { c.cancel() } }
        c.start(queue: hang)
        // Kết nối treo thì tự đóng, không giữ bộ nhớ.
        hang.asyncAfter(deadline: .now() + 30) { c.cancel() }
        doc(c, Data())
    }

    private func doc(_ c: NWConnection, _ co: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] d, _, xong, loi in
            guard let self = self else { c.cancel(); return }
            var tong = co
            if let d = d { tong.append(d) }
            if tong.count > 262_144 { c.cancel(); return }
            if let het = tong.range(of: Data("\r\n\r\n".utf8)) {
                let dau = String(decoding: tong[..<het.lowerBound], as: UTF8.self).components(separatedBy: "\r\n")
                var dai = 0
                for dong in dau.dropFirst() where dong.lowercased().hasPrefix("content-length:") {
                    dai = Int(dong.dropFirst(15).trimmingCharacters(in: .whitespaces)) ?? 0
                }
                if dai < 0 || dai > 200_000 { c.cancel(); return }
                if tong.count - het.upperBound >= dai {
                    self.tra(c, dau[0], tong.subdata(in: het.upperBound..<(het.upperBound + dai)))
                    return
                }
            }
            if xong || loi != nil { c.cancel(); return }
            self.doc(c, tong)
        }
    }

    private func gui(_ c: NWConnection, _ ma: String, _ kieu: String, _ than: Data) {
        var d = Data("HTTP/1.1 \(ma)\r\nContent-Type: \(kieu)\r\nContent-Length: \(than.count)\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nConnection: close\r\n\r\n".utf8)
        d.append(than)
        c.send(content: d, completion: .contentProcessed { _ in
            c.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in c.cancel() })
        })
    }

    private func tra(_ c: NWConnection, _ dong: String, _ than: Data) {
        let p = dong.split(separator: " ")
        guard p.count >= 2, let u = URLComponents(string: String(p[1])) else { c.cancel(); return }
        let q = u.queryItems ?? []
        guard q.first(where: { $0.name == "k" })?.value == CaiDat.khoa else {
            gui(c, "403 Forbidden", "text/plain; charset=utf-8", Data("Link sai khóa. Quét lại mã trên máy camera.".utf8)); return
        }
        switch (p[0], u.path) {
        case ("GET", "/"):
            let f = Bundle.main.url(forResource: "xem", withExtension: "html")
            gui(c, "200 OK", "text/html; charset=utf-8", f.flatMap { try? Data(contentsOf: $0) } ?? Data())
        case ("GET", "/ping"):
            gui(c, "200 OK", "text/plain", Data("ok".utf8))
        case ("GET", "/tai"):
            gui(c, "200 OK", "application/octet-stream", Data(count: 6_000_000))
        case ("GET", "/tom-tat"), ("GET", "/so-lieu.csv"):
            DispatchQueue.main.async {
                let nk = May.chung.nhatKy
                let csv = u.path == "/so-lieu.csv"
                let d = csv ? (nk.tep.flatMap { try? Data(contentsOf: $0) } ?? Data()) : Data(nk.tomTat().utf8)
                self.hang.async { self.gui(c, "200 OK", csv ? "text/csv; charset=utf-8" : "text/plain; charset=utf-8", d) }
            }
        case ("POST", "/chao"):
            let sdp = String(decoding: than, as: UTF8.self)
            DispatchQueue.main.async {
                guard let k = self.khiChao else { c.cancel(); return }
                k(sdp) { tl in
                    self.hang.async {
                        if let t = tl { self.gui(c, "200 OK", "application/sdp", Data(t.utf8)) }
                        else { self.gui(c, "503 Service Unavailable", "text/plain", Data("loi".utf8)) }
                    }
                }
            }
        default:
            gui(c, "404 Not Found", "text/plain", Data())
        }
    }

    /// Địa chỉ Wi-Fi của máy, ví dụ 192.168.1.5.
    static func diaChi() -> String? {
        var dau: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&dau) == 0 else { return nil }
        defer { freeifaddrs(dau) }
        var p = dau
        while let i = p {
            defer { p = i.pointee.ifa_next }
            guard let a = i.pointee.ifa_addr, a.pointee.sa_family == UInt8(AF_INET), String(cString: i.pointee.ifa_name) == "en0" else { continue }
            var ten = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            if getnameinfo(a, socklen_t(a.pointee.sa_len), &ten, socklen_t(ten.count), nil, 0, NI_NUMERICHOST) == 0 { return String(cString: ten) }
        }
        return nil
    }

    static var link: String? { diaChi().map { "http://\($0):\(cong)/?k=\(CaiDat.khoa)" } }
}
