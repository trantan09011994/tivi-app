import Foundation
import WebRTC

/// Giữ một đường nối nhẹ tới máy chủ Cloudflare để máy ở ngoài tìm được 6s. Hình không đi qua đường này.
final class NgoaiNha: NSObject, URLSessionWebSocketDelegate {
    static let chung = NgoaiNha()
    enum TinhTrang: String { case tat = "Chưa phát", chuaCai = "Chưa cài", dangNoi = "Đang nối", daNoi = "Sẵn sàng" }
    private(set) var tinhTrang = TinhTrang.tat
    private var phien: URLSession?
    private var day: URLSessionWebSocketTask?
    private var hen: Timer?
    private var bat = false, cho = 2.0, lucNhan = Date()

    private static let d = UserDefaults.standard
    static var may: String? { d.string(forKey: "ngoaiMay") }
    private static var khoa: String? { d.string(forKey: "ngoaiKhoa") }
    #if targetEnvironment(simulator)
    private static let giaoThuc = ProcessInfo.processInfo.environment["NGOAI_MAY"] == nil ? "wss" : "ws"
    #else
    private static let giaoThuc = "wss"
    #endif
    static var daCai: Bool { may != nil && khoa != nil }
    static var link: String? { may.flatMap { m in khoa.map { "https://\(m)/#k=\($0)" } } }

    /// Đọc link cài đặt camera6s://noi?m=<máy chủ>&k=<khóa>. Sai dạng thì trả nil.
    static func docLink(_ u: URL) -> (may: String, khoa: String)? {
        guard u.scheme == "camera6s", u.host == "noi", let q = URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems,
              let m = q.first(where: { $0.name == "m" })?.value, let k = q.first(where: { $0.name == "k" })?.value,
              m.range(of: "^[a-z0-9-]+\\.[a-z0-9-]+\\.workers\\.dev$", options: .regularExpression) != nil,
              k.range(of: "^[0-9a-f]{32,64}$", options: .regularExpression) != nil else { return nil }
        return (m, k)
    }

    static func luu(_ m: String, _ k: String) {
        d.set(m, forKey: "ngoaiMay"); d.set(k, forKey: "ngoaiKhoa")
        if chung.bat { chung.batLen() }
    }

    func batLen() {
        tatDi(); bat = true; cho = 2
        noi()
        hen = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in self?.nhip() }
        hen?.tolerance = 5
    }

    func tatDi() {
        bat = false; hen?.invalidate(); hen = nil
        dong(); dat(.tat)
    }

    private func dat(_ t: TinhTrang) { if t != tinhTrang { tinhTrang = t; May.chung.khiDoi?() } }
    private func dong() { day?.cancel(with: .goingAway, reason: nil); day = nil; phien?.invalidateAndCancel(); phien = nil }

    private func noi() {
        dong()
        guard bat else { return }
        guard let m = Self.may, let k = Self.khoa, let u = URL(string: "\(Self.giaoThuc)://\(m)/ws?vai=may") else { dat(.chuaCai); return }
        dat(.dangNoi)
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 90
        let p = URLSession(configuration: c, delegate: self, delegateQueue: .main)
        let t = p.webSocketTask(with: u, protocols: ["k." + k])
        phien = p; day = t; lucNhan = Date()
        t.resume(); nghe(t)
    }

    private func nghe(_ t: URLSessionWebSocketTask) {
        t.receive { [weak self] r in
            DispatchQueue.main.async {
                guard let s = self, s.day === t else { return }
                switch r {
                case .failure: s.rot(t)
                case .success(let m):
                    s.lucNhan = Date()
                    if case .string(let c) = m { s.nhan(c) }
                    s.nghe(t)
                }
            }
        }
    }

    /// Rớt thì chờ lâu dần rồi nối lại, tối đa mỗi phút một lần.
    private func rot(_ t: URLSessionWebSocketTask) {
        guard day === t else { return }
        dong()
        guard bat else { return }
        dat(.dangNoi)
        DispatchQueue.main.asyncAfter(deadline: .now() + cho) { [weak self] in if let s = self, s.bat, s.day == nil { s.noi() } }
        cho = min(cho * 2, 60)
    }

    private func nhip() {
        guard let t = day else { return }
        if Date().timeIntervalSince(lucNhan) > 80 { rot(t); return }
        t.send(.string("ping")) { _ in }
    }

    func urlSession(_ s: URLSession, webSocketTask t: URLSessionWebSocketTask, didOpenWithProtocol p: String?) {
        guard day === t else { return }
        cho = 2; dat(.daNoi)
    }
    func urlSession(_ s: URLSession, webSocketTask t: URLSessionWebSocketTask, didCloseWith c: URLSessionWebSocketTask.CloseCode, reason: Data?) { rot(t) }

    private func nhan(_ c: String) {
        guard let o = (try? JSONSerialization.jsonObject(with: Data(c.utf8))) as? [String: Any], o["t"] as? String == "chao",
              let sdp = o["sdp"] as? String, let tu = o["tu"] as? String else { return }
        let ds: [RTCIceServer] = (o["ds"] as? [[String: Any]] ?? []).compactMap { m in
            guard let u = (m["urls"] as? [String]) ?? (m["urls"] as? String).map({ [$0] }) else { return nil }
            return RTCIceServer(urlStrings: u, username: m["username"] as? String, credential: m["credential"] as? String)
        }
        May.chung.chao(sdp, ice: ds) { [weak self] tl in
            var r: [String: Any] = ["t": "tra", "den": tu]
            if let tl = tl { r["sdp"] = tl }
            guard let d = try? JSONSerialization.data(withJSONObject: r) else { return }
            self?.day?.send(.string(String(decoding: d, as: UTF8.self))) { _ in }
        }
    }
}
