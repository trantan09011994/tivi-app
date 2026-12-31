import AVFoundation
import UIKit
import WebRTC

/// Chỉ nén H.264 bằng chip riêng của máy, không bao giờ rơi về nén bằng CPU (VP8, AV1).
final class ChiH264: NSObject, RTCVideoEncoderFactory {
    /// Trình duyệt xin H.264 mức 3.1 (chỉ đủ 720p30). Nâng lên mức 4.2 để nén được 1080p30; máy xem vẫn giải mã bình thường.
    func createEncoder(_ info: RTCVideoCodecInfo) -> RTCVideoEncoder? {
        var p = info.parameters
        if let m = p["profile-level-id"], m.count == 6 { p["profile-level-id"] = String(m.prefix(4)) + "2a" }
        return RTCVideoEncoderH264(codecInfo: RTCVideoCodecInfo(name: info.name, parameters: p))
    }
    func supportedCodecs() -> [RTCVideoCodecInfo] { RTCVideoEncoderH264.supportedCodecs() }
}

struct DoMang { var mbps = 0.0, ms = 0.0, rot = 0.0 }

/// Máy ảnh + nén + truyền. Chỉ gọi từ luồng chính.
final class May: NSObject {
    static let chung = May()

    private(set) var dangPhat = false
    private(set) var coNguoiXem = false
    private(set) var denBat = false
    private(set) var batDau: Date?
    private(set) var nongNhat = 0
    let nhatKy = NhatKy()
    private(set) var pinMoi = SoPin()
    private var lucGhi = 0.0, khungThat = 0.0, nenMs = 0.0, caoThat = 0, vuong = "", tongNen = 0.0, tongKhung = 0.0
    private(set) var guiMbps = 0.0, tre = 0.0, rot = 0.0
    var hienHinh = true { didSet { capNhatMayAnh() } } // màn đang sáng và cần hình xem trước
    var khiDoi: (() -> Void)?
    var khiMan: ((Bool) -> Void)? // máy xem bảo tối hoặc sáng màn
    var khiDoXong: ((DoMang) -> Void)?

    private let nha: RTCPeerConnectionFactory
    private let nguon: RTCVideoSource
    private let duongHinh: RTCVideoTrack
    let mayAnh: RTCCameraVideoCapturer
    private let mayChu = MayChu()
    /// Người xem vào bằng link ngoài. Kiểu Tự động khi đó giới hạn 3 Mbps để đỡ tốn 4G.
    private var quaNgoai = false
    private var uocMbps = 0.0
    private var pc: RTCPeerConnection?
    private var kenh: RTCDataChannel?
    private var guiHinh: RTCRtpSender?
    private var choTraLoi: ((String?) -> Void)?
    private var hen: Timer?
    private var dangQuay = "" // cấu hình máy ảnh đang chạy, rỗng là đang tắt
    private var truocMat = true
    private var byteTruoc = 0.0, lucTruoc = 0.0
    private var matNoi: Timer?
    #if targetEnvironment(simulator)
    private var hinhGia: Timer?
    #endif

    override init() {
        RTCInitializeSSL()
        nha = RTCPeerConnectionFactory(encoderFactory: ChiH264(), decoderFactory: RTCDefaultVideoDecoderFactory())
        nguon = nha.videoSource()
        duongHinh = nha.videoTrack(with: nguon, trackId: "hinh")
        mayAnh = RTCCameraVideoCapturer(delegate: nguon)
        super.init()
        UIDevice.current.isBatteryMonitoringEnabled = true
        mayChu.khiChao = { [weak self] s, k in self?.chao(s, ice: [], k) }
        mayChu.khiLoi = { [weak self] _ in self?.khiDoi?() }
        NotificationCenter.default.addObserver(forName: ProcessInfo.thermalStateDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            guard let s = self else { return }
            s.nongNhat = max(s.nongNhat, s.nong)
            s.xetNong(); s.apDung(); s.bao()
        }
    }

    // MARK: Độ nóng

    var nong: Int { ProcessInfo.processInfo.thermalState.rawValue }
    static let tenNong = ["Mát", "Ấm", "Nóng", "Rất nóng"]

    /// Nóng thì giảm khung hình từng bậc 20, 15, 12; mát lại đủ lâu mới tăng từng bậc, để hình không nhảy qua nhảy lại.
    /// Độ nét giữ nguyên, chỉ giảm khung hình và mức gửi.
    private var bacNong = 0, lucDoiBac = 0.0
    private static let khungBac = [60, 20, 15, 12]

    private func xetNong() {
        let gio = CACurrentMediaTime(), qua = gio - lucDoiBac
        let moi = nong >= 2 ? (bacNong == 0 ? 1 : qua >= 120 ? min(bacNong + 1, 3) : bacNong) : (qua >= 180 ? max(bacNong - 1, 0) : bacNong)
        if moi != bacNong { bacNong = moi; lucDoiBac = gio; apDung() }
    }

    private var khungThuc: Int {
        let k = CaiDat.kieu == .nhanh ? min(CaiDat.khung, 20) : CaiDat.khung
        return min(k, nong >= 3 ? 8 : Self.khungBac[bacNong])
    }
    private var caoThuc: Int { CaiDat.kieu == .nhanh ? 540 : CaiDat.camTruoc ? min(CaiDat.cao, 720) : CaiDat.cao } // camera trước 6s chỉ quay tới 720p
    private var dangGiam: Bool { CaiDat.kieu != .nhanh && khungThuc < CaiDat.khung }
    private var bitToiDa: Int {
        // Tự chọn mức gửi thì giữ đúng mức đó, chỉ khi máy Nóng mới hạ. Kiểu Nhanh luôn dùng mức riêng.
        guard CaiDat.kieu != .nhanh, CaiDat.mucGui > 0 else { return bitTuDong }
        let dat = CaiDat.mucGui * 1_000_000
        return bacNong > 0 || nong >= 3 ? min(dat, bitTuDong) : dat
    }
    private var bitTuDong: Int {
        let goc: Double = CaiDat.kieu == .net ? 3_500_000 : CaiDat.kieu == .nhanh ? 1_000_000 : 2_500_000
        let tran = quaNgoai && CaiDat.kieu == .tuDong ? 3_000_000 : Int.max
        return min(tran, Int(goc * (nong >= 3 ? 0.3 : [1, 0.8, 0.7, 0.6][bacNong]) * (CaiDat.kieu == .nhanh ? 1 : caoThuc < 720 ? 0.65 : nong >= 1 ? 1.5 : 2.3)))
    }

    // MARK: Bật, tắt

    func batDauPhat() {
        guard !dangPhat else { return } // bấm hai lần liền chỉ tính một
        dangPhat = true; batDau = Date(); nongNhat = nong
        nhatKy.moMoi(); lucGhi = 0
        mayChu.bat(); NgoaiNha.chung.batLen()
        xinMangNha()
        UIApplication.shared.isIdleTimerDisabled = true
        hen = Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in self?.nhip() }
        hen?.tolerance = 1
        CaiDat.dangPhat = true; Canh.doiCai(); Canh.nhip(truoc: truocMat)
        khiDoi?()
    }

    func dungPhat() {
        CaiDat.dangPhat = false; Canh.doiCai()
        gui(["t": "tat"])
        dangPhat = false; batDau = nil
        hen?.invalidate(); hen = nil
        mayChu.tat(); NgoaiNha.chung.tatDi(); dongXem()
        den(false)
        UIApplication.shared.isIdleTimerDisabled = false
        khiDoi?()
    }

    func raNen() {
        truocMat = false; Canh.nhip(truoc: false)
        gui(["t": "nen"])
        dongXem(); mayChu.tat(); NgoaiNha.chung.tatDi(); capNhatMayAnh()
    }

    func vaoLai() {
        truocMat = true; Canh.nhip(truoc: true)
        if dangPhat { mayChu.bat(); NgoaiNha.chung.batLen() }
        capNhatMayAnh()
    }

    /// Gửi một gói nhỏ trong mạng nhà để iOS hỏi quyền "Mạng cục bộ" ngay lúc bật, không đợi đến lúc có người xem.
    private func xinMangNha() {
        guard let ip = MayChu.diaChi() else { return }
        let s = socket(AF_INET, SOCK_DGRAM, 0)
        guard s >= 0 else { return }
        defer { close(s) }
        var a = sockaddr_in()
        a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); a.sin_family = sa_family_t(AF_INET); a.sin_port = UInt16(9).bigEndian
        inet_pton(AF_INET, ip.split(separator: ".").dropLast().joined(separator: ".") + ".1", &a.sin_addr)
        withUnsafePointer(to: &a) { p in
            p.withMemoryRebound(to: sockaddr.self, capacity: 1) { _ = sendto(s, "x", 1, 0, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
        }
    }

    // MARK: Máy ảnh

    private var thietBi: AVCaptureDevice? {
        AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: CaiDat.camTruoc ? .front : .back)
    }

    /// Không ai xem và màn đã tối thì tắt hẳn máy ảnh.
    func capNhatMayAnh() {
        let can = truocMat && (hienHinh || coNguoiXem)
        #if targetEnvironment(simulator)
        hinhGia?.invalidate(); hinhGia = nil
        if can { hinhGia = Timer.scheduledTimer(withTimeInterval: 1 / Double(khungThuc), repeats: true) { [weak self] _ in self?.veHinhGia() } }
        #else
        guard can, AVCaptureDevice.authorizationStatus(for: .video) == .authorized, let m = thietBi else {
            if !dangQuay.isEmpty { dangQuay = ""; denBat = false; mayAnh.stopCapture() }
            return
        }
        let cao = caoThuc
        let ten = "\(m.uniqueID)-\(cao)"
        if ten == dangQuay { datKhung(m); return }
        // Lấy đúng cỡ ngay từ cảm biến để khỏi thu nhỏ bằng CPU; trong các cỡ bằng nhau chọn loại ít khung hình nhất cho mát.
        let ds = RTCCameraVideoCapturer.supportedFormats(for: m).filter {
            let c = CMVideoFormatDescriptionGetDimensions($0.formatDescription)
            return c.height == Int32(cao) && c.width * 9 == c.height * 16 && toiDa($0) >= 30
        }
        guard let f = ds.min(by: { toiDa($0) < toiDa($1) }) else {
            if cao != 720 { NSLog("Không có cỡ \(cao)") }
            return
        }
        dangQuay = ten
        let den = denBat
        mayAnh.startCapture(with: m, format: f, fps: khungThuc) { [weak self] loi in
            DispatchQueue.main.async {
                guard let s = self else { return }
                if loi != nil { s.dangQuay = "" } else { s.denBat = false; if den { s.den(true) } }
                s.khiDoi?()
            }
        }
        #endif
    }

    private func toiDa(_ f: AVCaptureDevice.Format) -> Double { f.videoSupportedFrameRateRanges.map { $0.maxFrameRate }.max() ?? 0 }

    private func datKhung(_ m: AVCaptureDevice) {
        guard (try? m.lockForConfiguration()) != nil else { return }
        let t = CMTime(value: 1, timescale: CMTimeScale(khungThuc))
        if m.activeVideoMinFrameDuration != t { m.activeVideoMinFrameDuration = t; m.activeVideoMaxFrameDuration = t }
        m.unlockForConfiguration()
    }

    func den(_ bat: Bool) {
        guard let m = thietBi, m.hasTorch, (try? m.lockForConfiguration()) != nil else { denBat = false; return }
        m.torchMode = bat ? .on : .off
        m.unlockForConfiguration()
        denBat = bat
        bao()
    }

    func doiCamera() { CaiDat.camTruoc.toggle(); denBat = false; apDung(); bao() }
    func doiKieu(_ k: Kieu) { CaiDat.kieu = k; apDung(); bao() }
    /// Bật/tắt tiếng phải nối lại một nhịp; tắt thì micro ngưng hẳn.
    func doiTieng() { CaiDat.tieng.toggle(); gui(["t": "noilai"]); khiDoi?() }

    func apDung() {
        capNhatMayAnh()
        guard let g = guiHinh else { return }
        let p = g.parameters
        for e in p.encodings { e.maxBitrateBps = NSNumber(value: bitToiDa); e.maxFramerate = NSNumber(value: khungThuc) }
        let uuTien: RTCDegradationPreference = CaiDat.kieu == .net || (CaiDat.kieu == .tuDong && CaiDat.mucGui > 0) ? .maintainResolution : CaiDat.kieu == .nhanh ? .maintainFramerate : .balanced
        p.degradationPreference = NSNumber(value: uuTien.rawValue)
        g.parameters = p
    }

    // MARK: Bắt tay với trang xem

    /// Mỗi lúc chỉ một máy xem: nén một lần thôi cho mát. Máy mới vào thay máy cũ.
    func chao(_ sdp: String, ice: [RTCIceServer], _ tra: @escaping (String?) -> Void) {
        guard dangPhat, truocMat else { tra(nil); return }
        gui(["t": "nhuong"])
        dongXem()
        quaNgoai = !ice.isEmpty
        let ch = RTCConfiguration()
        ch.sdpSemantics = .unifiedPlan
        ch.iceServers = ice
        ch.continualGatheringPolicy = .gatherOnce
        let au = RTCAudioSessionConfiguration.webRTC()
        au.categoryOptions = [.mixWithOthers, .defaultToSpeaker]
        RTCAudioSessionConfiguration.setWebRTC(au)
        let trong = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
        guard let p = nha.peerConnection(with: ch, constraints: trong, delegate: self) else { tra(nil); return }
        pc = p
        guiHinh = p.add(duongHinh, streamIds: ["cam"])
        if CaiDat.tieng { p.add(nha.audioTrack(with: nha.audioSource(with: trong), trackId: "tieng"), streamIds: ["cam"]) }
        var daTra = false
        choTraLoi = { t in if !daTra { daTra = true; tra(t) } }
        let hong: (String) -> Void = { [weak self] l in
            NSLog("Bắt tay hỏng: \(l)")
            DispatchQueue.main.async { if self?.pc === p { self?.traLoi(nil); self?.dongXem() } }
        }
        p.setRemoteDescription(RTCSessionDescription(type: .offer, sdp: sdp)) { e in
            if let e = e { hong(e.localizedDescription); return }
            p.answer(for: trong) { a, e in
                guard let a = a else { hong(e?.localizedDescription ?? ""); return }
                p.setLocalDescription(a) { e in
                    if let e = e { hong(e.localizedDescription); return }
                    DispatchQueue.main.async { [weak self] in
                        guard let s = self, s.pc === p else { return }
                        s.apDung()
                        _ = p.setBweMinBitrateBps(nil, currentBitrateBps: NSNumber(value: s.caoThucKhoiDau), maxBitrateBps: nil)
                        if p.iceGatheringState == .complete { s.traLoi(p.localDescription?.sdp) }
                        // Chậm quá thì trả luôn địa chỉ đã có.
                        DispatchQueue.main.asyncAfter(deadline: .now() + (ice.isEmpty ? 1.5 : 3)) { if s.pc === p { s.traLoi(p.localDescription?.sdp) } }
                    }
                }
            }
        }
        // Bắt tay mà không nối được thì dọn, không để treo.
        DispatchQueue.main.asyncAfter(deadline: .now() + (ice.isEmpty ? 15 : 25)) { [weak self] in if self?.pc === p, self?.coNguoiXem == false { self?.dongXem() } }
    }

    private var caoThucKhoiDau: Int { caoThuc > 720 ? 3_000_000 : 1_200_000 }

    private func traLoi(_ s: String?) { let k = choTraLoi; choTraLoi = nil; k?(s) }

    private func dongXem() {
        traLoi(nil)
        matNoi?.invalidate(); matNoi = nil
        kenh?.delegate = nil; kenh = nil; guiHinh = nil
        let p = pc; pc = nil
        p?.delegate = nil
        // Để tin nhắn cuối kịp đi rồi mới đóng.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { p?.close() }
        coNguoiXem = false; khungThat = 0; caoThat = 0; nenMs = 0; vuong = ""; tongNen = 0; tongKhung = 0; guiMbps = 0; tre = 0; rot = 0; byteTruoc = 0
        capNhatMayAnh()
        khiDoi?()
    }

    // MARK: Nói chuyện với trang xem

    private func gui(_ o: [String: Any]) {
        guard let k = kenh, k.readyState == .open, let d = try? JSONSerialization.data(withJSONObject: o) else { return }
        k.sendData(RTCDataBuffer(data: d, isBinary: false))
    }

    var duongTruyen: String { !coNguoiXem ? "Chưa có ai xem" : tre > 200 || rot > 5 ? "Yếu" : tre > 80 || rot > 1.5 ? "Vừa" : "Tốt" }

    func bao() {
        let pin = UIDevice.current.batteryLevel, canh = Canh.tinh
        var o: [String: Any] = ["t": "may", "pin": pin < 0 ? -1 : Int((pin * 100).rounded()), "sac": UIDevice.current.batteryState == .charging || UIDevice.current.batteryState == .full,
             "nong": Self.tenNong[nong], "mang": duongTruyen, "kieu": CaiDat.kieu.rawValue, "truoc": CaiDat.camTruoc, "den": denBat,
             "tieng": CaiDat.tieng, "nhiet": pinMoi.nhiet ?? 0, "cpu": Int(nhatKy.mau.last?.cpu ?? 0), "ram": Int(nhatKy.mau.last?.ram ?? 0),
             "that": Int(khungThat.rounded()), "caoThat": caoThat, "mbps": guiMbps, "phut": Int(Date().timeIntervalSince(batDau ?? Date())) / 60, "hinh": "\(caoThuc)p, \(khungThuc) hình/giây" + (dangGiam ? " (giảm vì nóng)" : "")]
        let them: [String: Any] = [
             "cao": CaiDat.cao, "khung": CaiDat.khung, "mucGui": CaiDat.mucGui, "pinCao": CaiDat.pinCao, "pinChu": Canh.chuPin, "toi": !hienHinh, "manChu": DenNen.chu(toi: !hienHinh),
             "canh": CaiDat.canh, "canhChu": Canh.chuCanh, "soLan": canh.soLan, "lucMoLai": canh.lucMoLai]
        o.merge(them) { _, m in m }
        gui(o)
        khiDoi?()
    }

    private func nhan(_ d: Data) {
        guard let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any], let l = o["a"] as? String else { return }
        switch l {
        case "camera": doiCamera()
        case "den": den(!denBat)
        case "kieu": if let k = Kieu(rawValue: o["v"] as? String ?? "") { doiKieu(k) }
        case "roi": dongXem()
        case "tieng": doiTieng()
        case "cao": if let v = o["v"] as? Int, [540, 1080].contains(v) { CaiDat.cao = v; apDung(); bao() }
        case "khung": if let v = o["v"] as? Int, [15, 20, 30].contains(v) { CaiDat.khung = v; apDung(); bao() }
        case "mucGui": if let v = o["v"] as? Int, [0, 3, 5, 7, 10].contains(v) { CaiDat.mucGui = v; apDung(); bao() }
        case "pin": if let v = o["v"] as? Int, CaiDat.mucPin.contains(where: { $0.0 == v }) { CaiDat.pinCao = v; Canh.doiCai(); bao() }
        case "canh": CaiDat.canh.toggle(); Canh.doiCai(); bao()
        case "man":
            khiMan?(hienHinh); bao()
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.bao() } // đọc lại đèn nền sau khi lệnh ăn
        case "moLai":
            if Canh.moLai() { gui(["t": "moLai"]) } else { gui(["t": "loi", "chu": CaiDat.canh ? "Phần tự canh trên 6s chưa chạy nên chưa mở lại được." : "Bật Tự mở lại khi app văng trước đã."]) }
        case "do":
            let so = { (k: String) in (o[k] as? NSNumber)?.doubleValue ?? 0 }
            // Từ ngoài không tải thử cho đỡ tốn 4G, lấy số WebRTC tự ước lượng.
            khiDoXong?(quaNgoai ? DoMang(mbps: uocMbps, ms: tre, rot: rot) : DoMang(mbps: so("mbps"), ms: so("ms"), rot: rot))
        case "tomtat": gui(["t": "tomtat", "chu": nhatKy.tomTat()])
        default: break
        }
    }

    func doMang() { gui(["t": "do"]) }

    private var lanNhip = 0
    private func nhip() {
        xetNong()
        ghiMau()
        lanNhip += 1; if lanNhip % 3 == 0 { Canh.nhip(truoc: truocMat) }
        guard let p = pc, coNguoiXem else { return }
        p.statistics { [weak self] r in
            var byte = 0.0, tre = 0.0, rot = 0.0, khung = 0.0, nen = 0.0, soKhung = 0.0, cao = 0, uoc = 0.0, vuong = ""
            for (_, s) in r.statistics {
                let so = { (k: String) in (s.values[k] as? NSNumber)?.doubleValue ?? 0 }
                let hinh = (s.values["kind"] as? String) == "video"
                if s.type == "outbound-rtp", hinh {
                    byte += so("bytesSent"); khung = so("framesPerSecond"); nen = so("totalEncodeTime"); soKhung = so("framesEncoded")
                    cao = Int(min(so("frameWidth"), so("frameHeight")))
                    vuong = s.values["qualityLimitationReason"] as? String ?? ""
                }
                if s.type == "remote-inbound-rtp", hinh { rot = so("fractionLost") * 100 }
                if s.type == "candidate-pair", (s.values["nominated"] as? NSNumber)?.boolValue == true { tre = max(tre, so("currentRoundTripTime") * 1000); uoc = max(uoc, so("availableOutgoingBitrate") / 1e6) }
            }
            DispatchQueue.main.async {
                guard let m = self, m.pc === p else { return }
                let gio = CACurrentMediaTime()
                if m.byteTruoc > 0, byte >= m.byteTruoc { m.guiMbps = (byte - m.byteTruoc) * 8 / (gio - m.lucTruoc) / 1e6 }
                if soKhung > m.tongKhung { m.nenMs = (nen - m.tongNen) / (soKhung - m.tongKhung) * 1000 }
                m.tongNen = nen; m.tongKhung = soKhung; m.khungThat = khung; m.caoThat = cao; m.vuong = vuong
                m.byteTruoc = byte; m.lucTruoc = gio; m.tre = tre; m.rot = rot; m.uocMbps = uoc
                m.bao()
            }
        }
    }

    func docPin() -> SoPin { pinMoi = SoPin.doc(); return pinMoi }

    /// Cứ 10 giây ghi một dòng số đo, cả khi không ai xem.
    private func ghiMau() {
        let gio = CACurrentMediaTime()
        guard gio - lucGhi >= 9, let b = batDau else { return }
        lucGhi = gio
        let pin = UIDevice.current
        nhatKy.them(Mau(giay: Int(Date().timeIntervalSince(b)), pin: docPin(), muc: nong, cpu: SoMay.cpu(), ram: SoMay.ram(),
                        phanTram: Int((pin.batteryLevel * 100).rounded()), sac: pin.batteryState == .charging || pin.batteryState == .full,
                        xem: coNguoiXem, manSang: hienHinh, den: denBat, tieng: CaiDat.tieng, kieu: CaiDat.kieu.rawValue, cao: caoThuc,
                        khungDat: CaiDat.khung, khungCho: khungThuc, caoThat: caoThat, khungThat: khungThat, mbps: guiMbps, nenMs: nenMs, tre: tre, rot: rot, vuong: vuong))
    }

    #if targetEnvironment(simulator)
    private var dem = 0
    /// Máy ảo không có camera: vẽ sọc chạy để thử cả đường nén và truyền.
    private func veHinhGia() {
        guard coNguoiXem else { return }
        var b: CVPixelBuffer?
        let w = caoThuc * 16 / 9, h = caoThuc
        CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_420YpCbCr8BiPlanarFullRange, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &b)
        guard let o = b else { return }
        CVPixelBufferLockBaseAddress(o, [])
        let y = CVPixelBufferGetBaseAddressOfPlane(o, 0)!, uv = CVPixelBufferGetBaseAddressOfPlane(o, 1)!
        let by = CVPixelBufferGetBytesPerRowOfPlane(o, 0), buv = CVPixelBufferGetBytesPerRowOfPlane(o, 1)
        dem += 1
        for r in 0..<h { memset(y + r * by, Int32(40 + ((r + dem * 6) / 40 % 5) * 45), w) }
        for r in 0..<(h / 2) { memset(uv + r * buv, Int32(90 + (r * 2 / 90) % 5 * 20), w) }
        CVPixelBufferUnlockBaseAddress(o, [])
        nguon.capturer(mayAnh, didCapture: RTCVideoFrame(buffer: RTCCVPixelBuffer(pixelBuffer: o), rotation: ._0, timeStampNs: Int64(CACurrentMediaTime() * 1e9)))
    }
    #endif
}

extension May: RTCPeerConnectionDelegate, RTCDataChannelDelegate {
    func peerConnection(_ p: RTCPeerConnection, didChange s: RTCSignalingState) {}
    func peerConnection(_ p: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
    func peerConnection(_ p: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    func peerConnectionShouldNegotiate(_ p: RTCPeerConnection) {}
    func peerConnection(_ p: RTCPeerConnection, didGenerate c: RTCIceCandidate) {}
    func peerConnection(_ p: RTCPeerConnection, didRemove c: [RTCIceCandidate]) {}

    func peerConnection(_ p: RTCPeerConnection, didChange s: RTCIceGatheringState) {
        DispatchQueue.main.async { if s == .complete, self.pc === p { self.traLoi(p.localDescription?.sdp) } }
    }

    func peerConnection(_ p: RTCPeerConnection, didChange s: RTCIceConnectionState) {
        DispatchQueue.main.async {
            guard self.pc === p else { return }
            switch s {
            case .connected, .completed:
                self.matNoi?.invalidate(); self.matNoi = nil
                if !self.coNguoiXem { self.coNguoiXem = true; self.capNhatMayAnh(); self.khiDoi?() }
            case .disconnected:
                self.matNoi?.invalidate()
                self.matNoi = Timer.scheduledTimer(withTimeInterval: 8, repeats: false) { [weak self] _ in self?.dongXem() }
            case .failed: self.dongXem()
            default: break
            }
        }
    }

    func peerConnection(_ p: RTCPeerConnection, didOpen k: RTCDataChannel) {
        DispatchQueue.main.async { guard self.pc === p else { return }; self.kenh = k; k.delegate = self; self.bao() }
    }

    func dataChannelDidChangeState(_ k: RTCDataChannel) { DispatchQueue.main.async { if k.readyState == .open { self.bao() } } }
    func dataChannel(_ k: RTCDataChannel, didReceiveMessageWith b: RTCDataBuffer) { DispatchQueue.main.async { if self.kenh === k { self.nhan(b.data) } } }
}
