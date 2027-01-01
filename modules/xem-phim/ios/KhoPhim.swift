import AetherEngine
import Foundation
import UIKit

/// Thư viện phim trong Tài liệu/Phim: liệt kê, ghép phụ đề và tiếng rời theo tên, đọc thời lượng, chụp ảnh nhỏ.
final class KhoPhim: @unchecked Sendable {
  static let shared = KhoPhim()

  static let duoiPhim: Set<String> = [
    "mkv", "mp4", "m4v", "mov", "webm", "avi", "ts", "m2ts", "mts", "wmv", "flv", "mpg", "mpeg", "vob", "3gp", "ogv", "rmvb", "rm", "asf", "divx",
  ]
  static let duoiPhuDe: Set<String> = ["srt", "ass", "ssa", "vtt", "sup"]
  static let duoiTieng: Set<String> = ["flac", "mp3", "m4a", "aac", "ac3", "eac3", "ec3", "dts", "dtshd", "wav", "ogg", "oga", "opus", "mka", "thd"]
  static let duoiFont: Set<String> = ["ttf", "otf"]

  struct Meta: Codable {
    var dai: Double = 0
    var rong: Int = 0
    var cao: Int = 0
    var ma: String = ""
    var anh: Bool = false
    var loi: Bool = false
  }

  let goc: URL
  let dangNhan: URL
  let thuFont: URL
  private let cache: URL
  private let q = DispatchQueue(label: "kho-phim")
  private var meta: [String: Meta] = [:]
  private var dangDo = false
  var bao: ((String) -> Void)?

  private init() {
    let fm = FileManager.default
    let docs = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
    goc = docs.appendingPathComponent("Phim", isDirectory: true)
    dangNhan = goc.appendingPathComponent(".dang-nhan", isDirectory: true)
    thuFont = goc.appendingPathComponent("Font", isDirectory: true)
    cache = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("xem-phim", isDirectory: true)
    for d in [goc, dangNhan, thuFont, cache] { try? fm.createDirectory(at: d, withIntermediateDirectories: true) }
    // Phim nặng: không đưa vào bản sao lưu iCloud.
    var g = goc
    var rv = URLResourceValues()
    rv.isExcludedFromBackup = true
    try? g.setResourceValues(rv)
    if let d = try? Data(contentsOf: cache.appendingPathComponent("meta.json")), let m = try? JSONDecoder().decode([String: Meta].self, from: d) {
      meta = m
    }
    // Phần nhận dở quá 3 ngày thì bỏ.
    for u in (try? fm.contentsOfDirectory(at: dangNhan, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [] {
      let t = (try? u.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? Date()
      if Date().timeIntervalSince(t) > 3 * 86400 { try? fm.removeItem(at: u) }
    }
  }

  // MARK: Đường dẫn

  /// Đường dẫn tương đối (từ JS hay từ mạng) thành URL, chỉ nhận trong thư mục Phim.
  func url(_ rel: String) throws -> URL {
    let phan = rel.split(separator: "/", omittingEmptySubsequences: false)
    guard !rel.isEmpty, !rel.hasPrefix("/"), !phan.contains(where: { $0 == ".." || $0 == "." || $0.isEmpty }) else { throw LoiGhep("Tên file không hợp lệ") }
    return goc.appendingPathComponent(rel)
  }

  private func rel(_ u: URL) -> String {
    let a = goc.standardizedFileURL.resolvingSymlinksInPath().path + "/"
    let b = u.standardizedFileURL.resolvingSymlinksInPath().path
    return b.hasPrefix(a) ? String(b.dropFirst(a.count)) : u.lastPathComponent
  }

  static func duoi(_ ten: String) -> String { (ten as NSString).pathExtension.lowercased() }

  /// Tên file an toàn: bỏ đường dẫn, ký tự điều khiển, dấu chấm đầu.
  static func tenSach(_ ten: String) -> String {
    var t = (ten.replacingOccurrences(of: "\\", with: "/") as NSString).lastPathComponent.precomposedStringWithCanonicalMapping
    t = String(t.unicodeScalars.filter { !CharacterSet.controlCharacters.contains($0) && !"/:\\".unicodeScalars.contains($0) })
    while t.hasPrefix(".") { t.removeFirst() }
    let e = (t as NSString).pathExtension
    var than = (t as NSString).deletingPathExtension
    while than.utf8.count > 200 { than.removeLast() }
    return than.isEmpty ? "" : (e.isEmpty ? than : than + "." + e)
  }

  /// Chỗ chưa có file nào trùng tên.
  func choTrong(_ ten: String, trong dir: URL) -> URL {
    let fm = FileManager.default
    var u = dir.appendingPathComponent(ten)
    let than = (ten as NSString).deletingPathExtension
    let e = (ten as NSString).pathExtension
    var i = 2
    while fm.fileExists(atPath: u.path) {
      u = dir.appendingPathComponent(e.isEmpty ? "\(than) (\(i))" : "\(than) (\(i)).\(e)")
      i += 1
    }
    return u
  }

  static func conTrong() -> Int64 {
    let u = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    return (try? u.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]))?.volumeAvailableCapacityForImportantUsage ?? 0
  }

  // MARK: Ghép theo tên

  private var ghepTay: [String: String] {
    get { UserDefaults.standard.dictionary(forKey: "xemphim.ghep") as? [String: String] ?? [:] }
    set { UserDefaults.standard.set(newValue, forKey: "xemphim.ghep") }
  }

  func ganKem(_ file: String, _ phim: String?) {
    q.sync {
      var m = ghepTay
      m[file] = phim ?? ""  // rỗng: người dùng bảo không ghép
      ghepTay = m
    }
  }

  // MARK: Liệt kê

  private struct Tep {
    let rel: String
    let ten: String
    let dir: String
    let size: Int64
    let ngay: Double
  }

  private func quetTep() -> [Tep] {
    let keys: [URLResourceKey] = [.isRegularFileKey, .fileSizeKey, .contentModificationDateKey, .creationDateKey]
    guard let e = FileManager.default.enumerator(at: goc, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles, .skipsPackageDescendants]) else { return [] }
    var ra: [Tep] = []
    for case let u as URL in e {
      guard let v = try? u.resourceValues(forKeys: Set(keys)), v.isRegularFile == true else { continue }
      let r = rel(u)
      ra.append(Tep(rel: r, ten: u.lastPathComponent, dir: (r as NSString).deletingLastPathComponent, size: Int64(v.fileSize ?? 0), ngay: (v.creationDate ?? v.contentModificationDate ?? Date()).timeIntervalSince1970))
    }
    return ra
  }

  private func khoa(_ t: Tep) -> String { "\(t.rel)|\(t.size)" }

  private func tenAnh(_ khoa: String) -> String {
    var h: UInt64 = 14_695_981_039_346_656_037
    for b in khoa.utf8 { h = (h ^ UInt64(b)) &* 1_099_511_628_211 }
    return String(h, radix: 16) + ".jpg"
  }

  func danhSach() -> [String: Any] {
    q.sync {
      let tep = quetTep()
      let phim = tep.filter { Self.duoiPhim.contains(Self.duoi($0.ten)) && !$0.dir.hasPrefix("Font") }
      let kem = tep.filter { Self.duoiPhuDe.contains(Self.duoi($0.ten)) || Self.duoiTieng.contains(Self.duoi($0.ten)) }
      let tay = ghepTay
      let co = Set(phim.map(\.rel))
      let ghep = GhepTen.ghep(phim: phim.map { ($0.rel, $0.dir) }, kem: kem.map { ($0.rel, $0.dir) })
      var cua: [String: [Tep]] = [:]
      var roi: [[String: Any]] = []
      func mo(_ t: Tep) -> [String: Any] {
        ["id": t.rel, "ten": t.ten, "ngonNgu": GhepTen.ngonNgu(t.ten), "loai": Self.duoiTieng.contains(Self.duoi(t.ten)) ? "tieng" : "phude"]
      }
      for k in kem {
        var p = ghep[k.rel]
        if let t = tay[k.rel] { p = co.contains(t) ? t : nil }
        if let p { cua[p, default: []].append(k) } else { roi.append(mo(k)) }
      }
      let ds: [[String: Any]] = phim.map { t in
        let kh = khoa(t)
        let m = meta[kh]
        let anh = cache.appendingPathComponent(tenAnh(kh))
        return [
          "id": t.rel, "ten": (t.ten as NSString).deletingPathExtension, "duoi": Self.duoi(t.ten).uppercased(), "dir": t.dir, "size": t.size, "ngay": t.ngay,
          "dai": m?.dai ?? 0, "rong": m?.rong ?? 0, "cao": m?.cao ?? 0, "loi": m?.loi ?? false,
          "anh": m?.anh == true ? anh.absoluteString : "",
          "kem": (cua[t.rel] ?? []).sorted { $0.ten < $1.ten }.map(mo),
        ]
      }
      let nhanDo = ((try? FileManager.default.contentsOfDirectory(at: dangNhan, includingPropertiesForKeys: [.totalFileAllocatedSizeKey])) ?? [])
        .reduce(Int64(0)) { $0 + Int64((try? $1.resourceValues(forKeys: [.totalFileAllocatedSizeKey]))?.totalFileAllocatedSize ?? 0) }
      return ["phim": ds, "roi": roi, "trong": Self.conTrong(), "tong": phim.reduce(Int64(0)) { $0 + $1.size }, "nhanDo": nhanDo]
    }
  }

  /// File kèm đang ghép với một phim (đường dẫn tương đối).
  func kemCua(_ phim: String) -> [String] {
    let d = danhSach()
    let p = (d["phim"] as? [[String: Any]])?.first { $0["id"] as? String == phim }
    return (p?["kem"] as? [[String: Any]])?.compactMap { $0["id"] as? String } ?? []
  }

  // MARK: Đọc thời lượng và ảnh

  func doThongTin() {
    q.async {
      guard !self.dangDo else { return }
      let tep = self.quetTep().filter { Self.duoiPhim.contains(Self.duoi($0.ten)) }
      let con = tep.filter { self.meta[self.khoa($0)] == nil }
      let song = Set(tep.map { self.khoa($0) })
      for k in self.meta.keys where !song.contains(k) {
        self.meta[k] = nil
        try? FileManager.default.removeItem(at: self.cache.appendingPathComponent(self.tenAnh(k)))
      }
      guard !con.isEmpty else { return }
      self.dangDo = true
      Task.detached(priority: .utility) {
        for t in con {
          let m = await self.doMot(t)
          self.q.sync {
            self.meta[self.khoa(t)] = m
            self.luuMeta()
          }
          self.bao?("kho")
        }
        self.q.async {
          self.dangDo = false
          // Có phim mới tới trong lúc đang đo thì đo tiếp.
          if self.quetTep().contains(where: { Self.duoiPhim.contains(Self.duoi($0.ten)) && self.meta[self.khoa($0)] == nil }) { self.doThongTin() }
        }
      }
    }
  }

  private func luuMeta() {
    if let d = try? JSONEncoder().encode(meta) { try? d.write(to: cache.appendingPathComponent("meta.json"), options: .atomic) }
  }

  private func doMot(_ t: Tep) async -> Meta {
    var m = Meta()
    let u = goc.appendingPathComponent(t.rel)
    do {
      let p = try AetherEngine.probe(url: u)
      m.dai = p.durationSeconds.isFinite ? p.durationSeconds : 0
      m.rong = Int(p.videoWidth)
      m.cao = Int(p.videoHeight)
      m.ma = p.videoCodecName ?? ""
      guard m.rong > 0 else { return m }
      let f = FrameExtractor(url: u)
      let img = await f.thumbnail(at: max(1, min(m.dai * 0.12, 600)), maxWidth: 480)
      await f.shutdown()
      if let img, let d = UIImage(cgImage: img).jpegData(compressionQuality: 0.8) {
        m.anh = (try? d.write(to: cache.appendingPathComponent(tenAnh(khoa(t))))) != nil
      }
    } catch {
      m.loi = true
    }
    return m
  }

  // MARK: Sửa

  func xoa(_ r: String, kem: Bool) throws {
    let di = kem ? kemCua(r) : []
    for x in [r] + di { try FileManager.default.removeItem(at: url(x)) }
  }

  func doiTen(_ r: String, _ moi: String) throws -> String {
    let cu = try url(r)
    let e = cu.pathExtension
    let ten = Self.tenSach(moi + "." + e)
    guard !ten.isEmpty, (ten as NSString).pathExtension == e else { throw LoiGhep("Tên không hợp lệ") }
    let den = choTrong(ten, trong: cu.deletingLastPathComponent())
    // Phụ đề, tiếng rời đang ghép theo tên cũ thì ghi nhớ lại để không bị rời ra.
    let di = kemCua(r)
    try FileManager.default.moveItem(at: cu, to: den)
    let m = rel(den)
    for k in di { ganKem(k, m) }
    return m
  }

  /// Chuyển file từ chỗ khác (app Tệp) vào thư viện; `phim` để gắn thẳng phụ đề/tiếng với phim đang xem.
  func nhap(_ uri: String, ten: String, phim: String?) throws -> String {
    guard let nguon = URL(string: uri), nguon.isFileURL else { throw LoiGhep("Không đọc được file") }
    let sach = Self.tenSach(ten)
    let d = Self.duoi(sach)
    guard Self.nhanDuoc(d) else { throw LoiGhep("App chưa đọc được đuôi .\(d)") }
    let dir = Self.duoiFont.contains(d) ? thuFont : (phim.flatMap { try? url($0).deletingLastPathComponent() } ?? goc)
    let den = choTrong(sach, trong: dir)
    let quyen = nguon.startAccessingSecurityScopedResource()
    defer { if quyen { nguon.stopAccessingSecurityScopedResource() } }
    do { try FileManager.default.moveItem(at: nguon, to: den) } catch { try FileManager.default.copyItem(at: nguon, to: den) }
    let r = rel(den)
    if let phim, !Self.duoiPhim.contains(d), !Self.duoiFont.contains(d) { ganKem(r, phim) }
    return r
  }

  static func nhanDuoc(_ d: String) -> Bool { duoiPhim.contains(d) || duoiPhuDe.contains(d) || duoiTieng.contains(d) || duoiFont.contains(d) }

  /// Một lượt thả file từ PC: đúng một phim thì phụ đề, tiếng rời khác tên trong cùng lượt đi theo phim đó.
  func ghepLuot(_ files: [String]) {
    let phim = files.filter { Self.duoiPhim.contains(Self.duoi($0)) }
    guard phim.count == 1 else { return }
    let kem = files.filter { !Self.duoiPhim.contains(Self.duoi($0)) && !Self.duoiFont.contains(Self.duoi($0)) }
    guard !kem.isEmpty else { return }
    let d = danhSach()
    let roi = Set((d["roi"] as? [[String: Any]])?.compactMap { $0["id"] as? String } ?? [])
    for k in kem where roi.contains(k) { ganKem(k, phim[0]) }
  }
}
