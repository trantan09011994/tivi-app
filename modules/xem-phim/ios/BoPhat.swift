import AetherEngine
import AVFoundation
import Combine
import MediaPlayer
import UIKit

extension DocGhep: IOReader {
  func makeIndependentReader() -> (any IOReader)? { banSao() }
  var discImageProbeEnabled: Bool { false }
}

/// Bộ phát dùng chung của mục Xem phim. Mỗi lúc chỉ có một phim.
@MainActor
final class BoPhat {
  static let shared = BoPhat()

  private(set) var may: AetherEngine?
  private(set) var pip: PictureInPictureSession?
  private var day = Set<AnyCancellable>()
  private var gioGui = Date.distantPast
  private var luot = 0
  private var bando: BanDoGhep?
  private var tenTieng: [Int: String] = [:]
  private var loiTieng: String?
  private(set) var phim = ""
  private(set) var tocDo: Float = 1
  weak var khung: KhungPhim?
  var bao: ((String, [String: Any]) -> Void)?
  var kieu = KieuChu() {
    didSet {
      khung?.phuDe.kieu = kieu
      may?.setSoftwareSubtitleDelay(kieu.tre)
    }
  }

  private init() {
    let nc = NotificationCenter.default
    nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { _ in
      MainActor.assumeIsolated { BoPhat.shared.veLai() }
    }
  }

  private func dung() throws -> AetherEngine {
    if let may { return may }
    let m = try AetherEngine()
    m.nativeAudioSessionActivationEnabled = true
    m.deactivatesAudioSessionOnStop = true
    m.ownsVideoNowPlayingSession = true
    m.ownsVideoNowPlayingCommands = true
    m.ownsSoftwareNowPlaying = true
    m.videoGravity = .resizeAspect
    m.setSoftwareSubtitleDelay(kieu.tre)
    may = m
    let p = PictureInPictureSession(engine: m)
    p.onRestoreUserInterface = { xong in xong(true) }
    pip = p

    m.$state.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$audioTracks.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$subtitleTracks.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$activeAudioTrackIndex.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$activeSubtitleTrackIndex.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$activeVideoDecoder.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$dynamicRangeState.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$duration.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$hasFirstFrameReadyForDisplay.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    m.$subtitleCues.receive(on: DispatchQueue.main).sink { [weak self] c in self?.khung?.phuDe.cau = c }.store(in: &day)
    m.clock.$sourceTime.receive(on: DispatchQueue.main).sink { [weak self] t in self?.khung?.phuDe.den(t) }.store(in: &day)
    m.clock.$currentTime.receive(on: DispatchQueue.main).sink { [weak self] t in self?.guiGio(t) }.store(in: &day)
    p.$isActive.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    p.$isPossible.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.guiTrangThai() }.store(in: &day)
    return m
  }

  // MARK: Mở phim

  struct TuyChon {
    var tu: Double = 0
    var tieng: Int?
    var tieuDe = ""
    var phat = true
    var ngonNguTieng: [String] = []
    var ngonNguPhuDe: [String] = []
    var tocDo: Float = 1
    var nghen = true  // nghe tiếp khi khóa máy
    var pipTuDong = true
    var treTieng: Double = 0
  }

  func mo(_ rel: String, _ o: TuyChon) async throws {
    luot += 1
    let toi = luot
    let m = try dung()
    let url = try KhoPhim.shared.url(rel)
    guard FileManager.default.fileExists(atPath: url.path) else { throw LoiGhep("Không còn file phim này") }
    phim = rel
    tocDo = o.tocDo
    NhatKy.shared.xem(true)
    NhatKy.shared.ghi("MO", "\(rel) | \((try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize.map { $0 >> 20 } ?? 0) MB | từ giây \(Int(o.tu)) | tốc độ \(o.tocDo)")
    tenTieng = [:]
    loiTieng = nil
    khung?.phuDe.cau = []

    let kem = KhoPhim.shared.kemCua(rel)
    let sub = kem.filter { KhoPhim.duoiPhuDe.contains(KhoPhim.duoi($0)) }
    let tieng = kem.filter { KhoPhim.duoiTieng.contains(KhoPhim.duoi($0)) }

    var chonTieng = o.tieng
    var nguon: MediaSource = .url(url)
    var moi: BanDoGhep?
    if !tieng.isEmpty {
      bao?("ghep", ["dang": true])
      defer { bao?("ghep", ["dang": false]) }
      let tam = FileManager.default.temporaryDirectory.appendingPathComponent("ghep-tieng-\(toi % 2)")
      let ds: [TiengRoi] = tieng.compactMap { r in
        guard let u = try? KhoPhim.shared.url(r) else { return nil }
        return TiengRoi(url: u, ten: (u.lastPathComponent as NSString).deletingPathExtension, ngonNgu: GhepTen.ngonNgu(u.lastPathComponent))
      }
      do {
        let (b, ids) = try await Task.detached(priority: .userInitiated) { () -> (BanDoGhep, [Int]) in
          let b = try GhepTieng.ghep(phim: url, tieng: ds, tam: tam, huy: { false })
          let p = try AetherEngine.probe(source: .custom(DocGhep(b), formatHint: b.vo))
          return (b, p.audioTracks.map(\.id))
        }.value
        guard toi == luot else { throw CancellationError() }
        guard ids.count >= ds.count else { throw LoiGhep("Bộ phát không đọc được tiếng rời") }
        let cuoi = ids.suffix(ds.count)
        for (id, t) in zip(cuoi, ds) { tenTieng[id] = t.ten }
        if chonTieng == nil { chonTieng = cuoi.first }
        nguon = .custom(DocGhep(b), formatHint: b.vo)
        moi = b
      } catch let e as CancellationError {
        throw e
      } catch {
        // Không ghép được thì vẫn xem phim bình thường, và nói rõ lý do.
        guard toi == luot else { throw CancellationError() }
        loiTieng = error.localizedDescription
      }
    }

    var lo = LoadOptions()
    lo.autoplay = o.phat
    lo.preferredAudioLanguages = o.ngonNguTieng
    lo.preferredSubtitleLanguages = []
    lo.audioDelaySeconds = o.treTieng
    lo.generatesBackgroundScrubPreviews = false
    lo.softwarePathHardwareDecode = true  // H.264, HEVC xen kẽ (1080i) cũng dùng chip giải mã, đỡ nóng máy
    lo.externalSubtitles = sub.compactMap { r in
      guard let u = try? KhoPhim.shared.url(r) else { return nil }
      let n = GhepTen.ngonNgu(u.lastPathComponent)
      return ExternalSubtitleTrack(url: u, name: r, language: n == "und" ? nil : n)
    }
    m.backgroundPlaybackEnabled = o.nghen
    pip?.canStartAutomaticallyFromInline = o.pipTuDong
    m.setNowPlayingInfo([MPMediaItemPropertyTitle: o.tieuDe])
    khung?.gan()
    do {
      _ = try await m.load(source: nguon, startPosition: o.tu > 1 ? o.tu : nil, options: lo, audioSourceStreamIndex: chonTieng.map(Int32.init))
    } catch {
      guard toi == luot else { throw CancellationError() }
      if moi != nil {
        // File ghép không chạy: phát phim gốc để vẫn xem được.
        loiTieng = "Bộ phát không chạy được tiếng rời của phim này"
        tenTieng = [:]
        moi = nil
        _ = try await m.load(source: .url(url), startPosition: o.tu > 1 ? o.tu : nil, options: lo)
      } else {
        throw error
      }
    }
    guard toi == luot else { throw CancellationError() }
    bando = moi
    if o.tocDo != 1 { m.setRate(o.tocDo) }
    guiTrangThai()
    NhatKy.shared.ghi("PHIM", String(format: "%dx%d điểm ảnh %.3f, %@ %@, %.3f khung/giây, %.1f Mbps, đường %@, giải mã %@, tiếng %@", m.sourceVideoWidth, m.sourceVideoHeight, m.sourceVideoPixelAspectRatio, m.sourceVideoCodecName ?? "?", "\(m.videoFormat)", m.sourceVideoFrameRate ?? 0, Double(m.sourceVideoBitrate) / 1e6, m.playbackBackend.rawValue, m.activeVideoDecoder ?? "?", m.audioTracks.map { "\($0.codec) \($0.channels)k" }.joined(separator: " + ")) + (moi == nil ? "" : " | ghép tiếng rời") + (loiTieng.map { " | " + $0 } ?? ""))
  }

  /// Một dòng số đo cho nhật ký, kèm tổng số khung bị rớt.
  func soLieu() -> (String, Int?) {
    guard let m = may, !phim.isEmpty else { return ("", nil) }
    var s = String(format: " | %@ t=%.1f x%.2f %@ %@", "\(m.state)", m.clock.currentTime, tocDo, m.playbackBackend.rawValue, m.activeVideoDecoder ?? "?")
    guard let l = m.liveTelemetry else { return (s, nil) }
    func them(_ t: String, _ v: Double?, _ d: Int = 1) { if let v { s += " \(t)=" + String(format: "%.\(d)f", v) } }
    them("hinh/giay", l.observedFps)
    them("rot", l.droppedFrameCount.map(Double.init), 0)
    them("tre", l.accumulatedFrameDelaySeconds, 2)
    them("dem", l.forwardBufferSeconds)
    them("demHinh", l.displayCushionSeconds, 2)
    them("Mbps", l.instantBitrateMbps)
    them("lechTiengMs", l.avSyncGapMs, 0)
    if l.producerRestartCount > 0 { s += " dungLai=\(l.producerRestartCount)" }
    if pip?.isActive == true { s += " cuaSoNho" }
    let hdr = Self.tenMau(m)
    // Màn đang cho sáng hơn mức thường bao nhiêu lần; về 1 là máy đã hạ HDR (nóng, tiết kiệm pin hay màn đang quá sáng).
    if !hdr.isEmpty { s += " \(hdr) sangHdr=" + String(format: "%.1f/%.1f", UIScreen.main.currentEDRHeadroom, UIScreen.main.potentialEDRHeadroom) }
    return (s, l.droppedFrameCount)
  }

  /// `id`: chỉ đóng khi phim đó còn đang mở (sang tập kế thì phim mới có thể đã mở trước).
  func dong(_ id: String? = nil) {
    if let id, id != phim { return }
    luot += 1
    pip?.stop()
    may?.clearSubtitle()
    may?.stop(finalTeardown: true)
    khung?.phuDe.cau = []
    bando = nil
    phim = ""
    NhatKy.shared.xem(false)
    let tam = FileManager.default.temporaryDirectory
    for i in 0...1 { try? FileManager.default.removeItem(at: tam.appendingPathComponent("ghep-tieng-\(i)")) }
  }

  private func veLai() {
    guard let may, !phim.isEmpty, may.needsForegroundVideoRestore else { return }
    Task { try? await may.reloadAtCurrentPosition() }
  }

  func themPhuDe(_ rel: String) throws -> Int {
    guard let may else { return -1 }
    let u = try KhoPhim.shared.url(rel)
    let n = GhepTen.ngonNgu(u.lastPathComponent)
    let t = may.addExternalSubtitleTrack(ExternalSubtitleTrack(url: u, name: rel, language: n == "und" ? nil : n))
    may.selectSubtitleTrack(index: t.id)
    return t.id
  }

  func datTocDo(_ v: Float) {
    tocDo = v
    may?.setRate(v)
  }

  func chonPhuDe(_ id: Int) {
    if id < 0 { may?.clearSubtitle() } else { may?.selectSubtitleTrack(index: id) }
  }

  // MARK: Báo ra giao diện

  private func guiGio(_ t: Double) {
    guard Date().timeIntervalSince(gioGui) >= 0.24 else { return }
    gioGui = Date()
    bao?("gio", ["t": t.isFinite ? t : 0])
  }

  private var ttCu = ""
  func guiTrangThai() {
    if let m = may, !phim.isEmpty {
      let x = "\(m.state) | tiếng \(m.activeAudioTrackIndex ?? -1) | phụ đề \(m.activeSubtitleTrackIndex ?? -1) | \(m.activeVideoDecoder ?? "?")" + (m.errorInfo.map { " | LỖI " + $0.message } ?? "")
      if x != ttCu { NhatKy.shared.ghi("TT", x + String(format: " | t=%.1f", m.clock.currentTime)) }
      ttCu = x
    }
    bao?("trangThai", trangThai())
  }

  /// Kiểu màu đang đưa ra màn hình. Phim thường (SDR) thì để trống, khỏi rối.
  private static func tenMau(_ m: AetherEngine) -> String {
    switch m.dynamicRangeState.videoFormat {
    case .sdr: return ""
    case .hdr10: return "HDR10"
    case .hdr10Plus: return "HDR10+"
    case .hlg: return "HDR HLG"
    case .dolbyVision: return "Dolby Vision"
    }
  }

  func trangThai() -> [String: Any] {
    guard let m = may else { return ["tt": "idle"] }
    let tt: String
    switch m.state {
    case .idle: tt = "idle"
    case .loading: tt = "loading"
    case .playing: tt = "playing"
    case .paused: tt = "paused"
    case .seeking: tt = "seeking"
    case .ended: tt = "ended"
    case .error: tt = "error"
    @unknown default: tt = "idle"
    }
    func track(_ t: TrackInfo, _ roi: Bool, _ ten: String) -> [String: Any] {
      ["id": t.id, "ten": ten, "ma": t.codec, "ngonNgu": t.language ?? "", "kenh": t.channels, "roi": roi, "atmos": t.isAtmos]
    }
    return [
      "tt": tt, "phim": phim, "dai": m.duration.isFinite ? m.duration : 0, "gio": m.clock.currentTime, "coHinh": m.hasFirstFrameReadyForDisplay,
      "tieng": m.audioTracks.map { track($0, tenTieng[$0.id] != nil, tenTieng[$0.id] ?? $0.name) },
      "phuDe": m.subtitleTracks.map { track($0, $0.isExternal, $0.name) },
      "chonTieng": m.activeAudioTrackIndex ?? -1, "chonPhuDe": m.activeSubtitleTrackIndex ?? -1,
      "giaiMa": m.activeVideoDecoder ?? "", "mau": Self.tenMau(m),
      "loi": m.errorInfo?.message ?? "", "loiTieng": loiTieng ?? "",
      "pip": pip?.isActive ?? false, "coPip": pip?.isPossible ?? false, "tocDoMax": m.maxSupportedRate,
      "nhiet": ProcessInfo.processInfo.thermalState.rawValue,
    ]
  }
}
