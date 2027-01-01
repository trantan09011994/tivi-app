import AVFoundation
import ExpoModulesCore
import LocalAuthentication
import MediaPlayer
import UIKit

/// Cầu nối giữa giao diện (src/xemphim) và phần máy của mục Xem phim. Dữ liệu qua lại là chuỗi JSON.
public final class XemPhimModule: Module {
  private static func json(_ x: Any) -> String {
    (try? JSONSerialization.data(withJSONObject: x)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
  }
  private static func doc(_ s: String) -> [String: Any] {
    (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any] ?? [:]
  }

  private var daSanSang = false
  /// Chỉ chuẩn bị (font, thư mục, đường báo) khi vào mục Xem phim lần đầu: mở app để xem tivi thì không chạy gì của mục này.
  @MainActor
  private func sanSang() {
    guard !daSanSang else { return }
    daSanSang = true
    FontPhuDe.dangKy()
    _ = FontPhuDe.rieng()
    KhoPhim.shared.bao = { [weak self] _ in self?.sendEvent("kho", [:]) }
    CongPhim.shared.bao = { [weak self] e in self?.sendEvent("cong", ["json": Self.json(e)]) }
    BoPhat.shared.bao = { [weak self] ten, d in self?.sendEvent(ten, ["json": Self.json(d)]) }
  }

  public func definition() -> ModuleDefinition {
    Name("XemPhim")
    Events("trangThai", "gio", "ghep", "kho", "cong", "tay")

    OnDestroy {
      Task { @MainActor in HuongTay.shared.tat() }
      guard self.daSanSang else { return }
      CongPhim.shared.tat()
      Task { @MainActor in BoPhat.shared.dong() }
    }

    // Thư viện
    AsyncFunction("kho") { () async -> String in
      await self.sanSang()
      KhoPhim.shared.doThongTin()
      return Self.json(KhoPhim.shared.danhSach())
    }
    AsyncFunction("xoa") { (id: String, kem: Bool) in try KhoPhim.shared.xoa(id, kem: kem) }
    AsyncFunction("doiTen") { (id: String, ten: String) -> String in try KhoPhim.shared.doiTen(id, ten) }
    AsyncFunction("nhap") { (uri: String, ten: String, phim: String?) -> String in
      let r = try KhoPhim.shared.nhap(uri, ten: ten, phim: phim)
      KhoPhim.shared.doThongTin()
      return r
    }
    AsyncFunction("nhapXong") { (ds: [String]) in KhoPhim.shared.ghepLuot(ds) }
    AsyncFunction("ganKem") { (file: String, phim: String?) in KhoPhim.shared.ganKem(file, phim) }
    AsyncFunction("fontRieng") { () -> String in Self.json(FontPhuDe.rieng()) }

    // Phát
    AsyncFunction("mo") { (id: String, tuyChon: String) async throws in
      await self.sanSang()
      let d = Self.doc(tuyChon)
      var o = BoPhat.TuyChon()
      o.tu = (d["tu"] as? NSNumber)?.doubleValue ?? 0
      o.tieng = (d["tieng"] as? NSNumber)?.intValue
      o.tieuDe = d["tieuDe"] as? String ?? ""
      o.phat = d["phat"] as? Bool ?? true
      o.ngonNguTieng = d["ngonNguTieng"] as? [String] ?? []
      o.tocDo = (d["tocDo"] as? NSNumber)?.floatValue ?? 1
      o.nghen = d["nghen"] as? Bool ?? true
      o.pipTuDong = d["pipTuDong"] as? Bool ?? true
      o.treTieng = (d["treTieng"] as? NSNumber)?.doubleValue ?? 0
      let chon = o
      try await BoPhat.shared.mo(id, chon)
    }
    AsyncFunction("dong") { (id: String) async in await MainActor.run { BoPhat.shared.dong(id) } }
    AsyncFunction("phat") { (chay: Bool) async in await MainActor.run {
      if chay { BoPhat.shared.may?.play() } else { BoPhat.shared.may?.pause() }
    } }
    AsyncFunction("tua") { (den: Double) async in
      let t = Date()
      await BoPhat.shared.may?.seek(to: max(0, den))
      NhatKy.shared.ghi("TUA", String(format: "tới %.1f, mất %.2f giây", den, Date().timeIntervalSince(t)))
    }
    AsyncFunction("tocDo") { (v: Double) async in await MainActor.run { BoPhat.shared.datTocDo(Float(v)) } }
    AsyncFunction("chonTieng") { (id: Int) async in await MainActor.run { BoPhat.shared.may?.selectAudioTrack(index: id) } }
    AsyncFunction("chonPhuDe") { (id: Int) async in await MainActor.run { BoPhat.shared.chonPhuDe(id) } }
    AsyncFunction("themPhuDe") { (file: String) async throws -> Int in try await MainActor.run { try BoPhat.shared.themPhuDe(file) } }
    AsyncFunction("treTieng") { (s: Double) async in await MainActor.run { BoPhat.shared.may?.setAudioDelay(s) } }
    AsyncFunction("kieuChu") { (j: String) async in await MainActor.run { BoPhat.shared.kieu = KieuChu(Self.doc(j)) } }
    AsyncFunction("pip") { () async in await MainActor.run {
      guard let p = BoPhat.shared.pip else { return }
      if p.isActive { p.stop() } else { p.start() }
    } }
    AsyncFunction("trangThai") { () async -> String in await MainActor.run { Self.json(BoPhat.shared.trangThai()) } }

    AsyncFunction("nhatKy") { () throws -> String in try NhatKy.shared.xuat().absoluteString }
    AsyncFunction("xoaNhatKy") { NhatKy.shared.xoa() }

    // Độ sáng, âm lượng
    AsyncFunction("sangTieng") { () async -> [Double] in await MainActor.run {
      [Double(UIScreen.main.brightness), Double(AVAudioSession.sharedInstance().outputVolume)]
    } }
    AsyncFunction("datSang") { (v: Double) async in await MainActor.run { UIScreen.main.brightness = CGFloat(min(1, max(0.01, v))) } }
    AsyncFunction("datTieng") { (v: Double) async in await MainActor.run { AmLuong.dat(Float(min(1, max(0, v)))) } }

    // Tay đang cầm máy đứng hay ngang
    // Chạy trên hàng chính, không dùng async: sang tập kế thì tắt rồi bật liền nhau, phải giữ đúng thứ tự.
    AsyncFunction("theoTay") { [weak self] (bat: Bool) in MainActor.assumeIsolated {
      guard bat else { return HuongTay.shared.tat() }
      HuongTay.shared.bat { h in self?.sendEvent("tay", ["json": Self.json(["huong": h])]) }
    } }.runOnQueue(.main)

    AsyncFunction("moKhoa") { (promise: Promise) in
      let c = LAContext()
      var e: NSError?
      guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return promise.resolve(false) }
      c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Mở thư viện phim") { ok, _ in promise.resolve(ok) }
    }

    // Cổng nhận phim
    AsyncFunction("moCong") { () async -> String in
      await self.sanSang()
      return Self.json(CongPhim.shared.bat())
    }
    AsyncFunction("dongCong") { CongPhim.shared.tat() }

    View(KhungPhim.self) {
      Prop("muc") { (v: KhungPhim, m: Int) in v.muc = min(3, max(1, m)) }
      Prop("day") { (v: KhungPhim, d: Double) in v.phuDe.day = CGFloat(d) }
      Prop("phai") { (v: KhungPhim, d: Double) in v.phai = CGFloat(d) }
    }
  }
}

/// iOS chỉ cho đổi âm lượng máy qua thanh trượt của MPVolumeView.
@MainActor
enum AmLuong {
  private static let v = MPVolumeView(frame: CGRect(x: -2000, y: -2000, width: 10, height: 10))
  static func dat(_ x: Float) {
    if v.superview == nil {
      UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first?.addSubview(v)
    }
    v.subviews.compactMap { $0 as? UISlider }.first?.value = x
  }
}
