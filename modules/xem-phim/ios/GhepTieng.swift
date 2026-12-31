import AetherLibavcodec
import AetherLibavformat
import AetherLibavutil
import Foundation

/// Ghép file âm thanh rời vào phim mà KHÔNG chép lại phim: tạo một "file ảo" gồm nhiều khúc
/// (khúc lấy thẳng từ file phim, khúc lấy từ file tiếng đã đóng gói tạm, khúc nằm trong bộ nhớ).
/// - MKV/WebM: chèn cụm (Cluster) tiếng ngay trước cụm hình cùng thời gian, viết lại Tracks và Cues.
/// - MP4/MOV: nối tiếng vào cuối, viết moov mới có thêm một trak, moov cũ đổi thành free.
/// Tiếng giữ nguyên, không nén lại.
struct LoiGhep: LocalizedError {
  let errorDescription: String?
  init(_ s: String) { errorDescription = s }
}

struct TiengRoi {
  var url: URL
  var ten: String
  /// Mã ISO 639-2 ("vie", "eng") hoặc "und".
  var ngonNgu: String
}

// MARK: - File ảo

final class BanDoGhep: @unchecked Sendable {
  enum Nguon {
    case tep(Int, Int64)
    case nho([UInt8])
  }
  private struct Khuc {
    let dau: Int64
    let dai: Int64
    let nguon: Nguon
  }
  private var khuc: [Khuc] = []
  private var fd: [Int32] = []
  private(set) var tong: Int64 = 0
  /// Loại vỏ, để bộ phát mở đúng bộ đọc.
  var vo = "matroska"

  deinit { for f in fd { close(f) } }

  func moTep(_ url: URL) throws -> Int {
    let f = open(url.path, O_RDONLY)
    guard f >= 0 else { throw LoiGhep("Không mở được \(url.lastPathComponent)") }
    fd.append(f)
    return fd.count - 1
  }

  func them(tep: Int, tu: Int64, dai: Int64) {
    guard dai > 0 else { return }
    khuc.append(Khuc(dau: tong, dai: dai, nguon: .tep(tep, tu)))
    tong += dai
  }

  func them(_ bytes: [UInt8]) {
    guard !bytes.isEmpty else { return }
    khuc.append(Khuc(dau: tong, dai: Int64(bytes.count), nguon: .nho(bytes)))
    tong += Int64(bytes.count)
  }

  func doc(_ dst: UnsafeMutablePointer<UInt8>, viTri: Int64, dai: Int) -> Int {
    guard viTri >= 0, viTri < tong else { return 0 }
    var lo = 0
    var hi = khuc.count - 1
    while lo < hi {
      let m = (lo + hi + 1) / 2
      if khuc[m].dau <= viTri { lo = m } else { hi = m - 1 }
    }
    var xong = 0
    while xong < dai, lo < khuc.count {
      let k = khuc[lo]
      let lech = viTri + Int64(xong) - k.dau
      let lay = Int(min(Int64(dai - xong), k.dai - lech))
      switch k.nguon {
      case .nho(let b):
        b.withUnsafeBufferPointer { p in
          (dst + xong).update(from: p.baseAddress! + Int(lech), count: lay)
        }
        xong += lay
      case .tep(let i, let tu):
        let n = pread(fd[i], dst + xong, lay, off_t(tu + lech))
        if n < 0 {
          if errno == EINTR { continue }
          return xong > 0 ? xong : -1
        }
        if n == 0 { return xong }
        xong += n
        if n < lay { continue }
      }
      lo += 1
    }
    return xong
  }
}

/// Con trỏ đọc trên file ảo; mỗi bộ đọc một con trỏ riêng, dữ liệu dùng chung.
final class DocGhep: @unchecked Sendable {
  private let bando: BanDoGhep
  private let khoa = NSLock()
  private var viTri: Int64 = 0

  init(_ b: BanDoGhep) { bando = b }

  func read(_ buffer: UnsafeMutablePointer<UInt8>?, size: Int32) -> Int32 {
    guard let buffer, size > 0 else { return 0 }
    khoa.lock()
    defer { khoa.unlock() }
    let n = bando.doc(buffer, viTri: viTri, dai: Int(size))
    if n > 0 { viTri += Int64(n) }
    return Int32(n)
  }

  func seek(offset: Int64, whence: Int32) -> Int64 {
    khoa.lock()
    defer { khoa.unlock() }
    var moi: Int64
    switch whence & ~0x20000 {
    case 65536: return bando.tong
    case SEEK_SET: moi = offset
    case SEEK_CUR: moi = viTri + offset
    case SEEK_END: moi = bando.tong + offset
    default: return -1
    }
    guard moi >= 0 else { return -1 }
    moi = min(moi, bando.tong)
    viTri = moi
    return moi
  }

  func close() {}
  func cancel() {}
  func banSao() -> DocGhep { DocGhep(bando) }
}

// MARK: - Đọc gói từ file tiếng

final class NguonTieng {
  private var fmt: UnsafeMutablePointer<AVFormatContext>?
  private var goi: UnsafeMutablePointer<AVPacket>?
  let luong: Int32
  private(set) var par: UnsafeMutablePointer<AVCodecParameters>
  let tb: AVRational
  /// AAC trong file .aac có đầu ADTS ở mỗi gói; MKV không dùng đầu này.
  private(set) var adts = false
  private(set) var rieng: [UInt8] = []

  init(_ url: URL) throws {
    var ctx: UnsafeMutablePointer<AVFormatContext>?
    guard avformat_open_input(&ctx, url.path, nil, nil) >= 0, let c = ctx else {
      throw LoiGhep("Không đọc được file tiếng \(url.lastPathComponent)")
    }
    guard avformat_find_stream_info(c, nil) >= 0 else {
      avformat_close_input(&ctx)
      throw LoiGhep("Không đọc được file tiếng \(url.lastPathComponent)")
    }
    let i = av_find_best_stream(c, AVMEDIA_TYPE_AUDIO, -1, -1, nil, 0)
    guard i >= 0, let s = c.pointee.streams[Int(i)] else {
      avformat_close_input(&ctx)
      throw LoiGhep("\(url.lastPathComponent) không có tiếng")
    }
    fmt = c
    luong = i
    par = s.pointee.codecpar
    tb = s.pointee.time_base
    goi = av_packet_alloc()
    for k in 0..<Int(c.pointee.nb_streams) where k != Int(i) {
      c.pointee.streams[k]?.pointee.discard = AVDISCARD_ALL
    }
    if let e = par.pointee.extradata, par.pointee.extradata_size > 0 {
      rieng = Array(UnsafeBufferPointer(start: e, count: Int(par.pointee.extradata_size)))
    }
  }

  deinit {
    av_packet_free(&goi)
    avformat_close_input(&fmt)
  }

  /// Gói kế tiếp của luồng tiếng, nil khi hết.
  func ke() -> UnsafeMutablePointer<AVPacket>? {
    guard let fmt, let goi else { return nil }
    while true {
      av_packet_unref(goi)
      guard av_read_frame(fmt, goi) >= 0 else { return nil }
      if goi.pointee.stream_index == luong, goi.pointee.size > 0 { return goi }
    }
  }

  /// Dựng AudioSpecificConfig từ đầu ADTS của gói đầu.
  func nhanAdts(_ p: UnsafePointer<UInt8>, _ n: Int) {
    guard rieng.isEmpty, n > 7, p[0] == 0xFF, p[1] & 0xF6 == 0xF0 else { return }
    adts = true
    let kieu = (p[2] >> 6) + 1
    let tan = (p[2] >> 2) & 0xF
    let kenh = ((p[2] & 1) << 2) | (p[3] >> 6)
    rieng = [(kieu << 3) | (tan >> 1), ((tan & 1) << 7) | (kenh << 3)]
  }
}

// MARK: - Ghép

enum GhepTieng {
  static func ghep(phim: URL, tieng: [TiengRoi], tam: URL, huy: () -> Bool = { false }) throws -> BanDoGhep {
    guard !tieng.isEmpty else { throw LoiGhep("Không có file tiếng") }
    try? FileManager.default.removeItem(at: tam)
    try FileManager.default.createDirectory(at: tam, withIntermediateDirectories: true)
    let f = try TepDoc(phim)
    let dau = try f.doc(0, 12)
    if dau.count >= 4, dau[0] == 0x1A, dau[1] == 0x45, dau[2] == 0xDF, dau[3] == 0xA3 {
      return try mkv(f, phim, tieng, tam, huy)
    }
    if dau.count >= 8 {
      let loai = String(decoding: dau[4..<8], as: UTF8.self)
      if ["ftyp", "moov", "mdat", "free", "wide", "skip"].contains(loai) {
        return try mp4(f, phim, tieng, tam, huy)
      }
    }
    throw LoiGhep("Tiếng rời chỉ ghép được với phim MKV hoặc MP4")
  }

  final class TepDoc {
    let fd: Int32
    let dai: Int64
    init(_ url: URL) throws {
      fd = open(url.path, O_RDONLY)
      guard fd >= 0 else { throw LoiGhep("Không mở được \(url.lastPathComponent)") }
      dai = Int64(lseek(fd, 0, SEEK_END))
    }
    deinit { close(fd) }
    /// Đọc tối đa n byte (có thể ít hơn ở cuối file).
    func doc(_ tu: Int64, _ n: Int) throws -> [UInt8] {
      guard tu >= 0, n >= 0 else { throw LoiGhep("File phim bị hỏng") }
      let can = Int(max(0, min(Int64(n), dai - tu)))
      var b = [UInt8](repeating: 0, count: can)
      var xong = 0
      while xong < can {
        let r = b.withUnsafeMutableBytes { pread(fd, $0.baseAddress! + xong, can - xong, off_t(tu) + off_t(xong)) }
        if r < 0, errno == EINTR { continue }
        guard r > 0 else { throw LoiGhep("Đọc file phim bị lỗi") }
        xong += r
      }
      return b
    }
  }

  final class TepGhi {
    private let h: FileHandle
    private(set) var dai: Int64 = 0
    init(_ url: URL) throws {
      guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw LoiGhep("Không tạo được file tạm") }
      h = try FileHandle(forWritingTo: url)
    }
    func ghi(_ b: [UInt8]) throws {
      do { try h.write(contentsOf: Data(b)) } catch { throw LoiGhep("Hết dung lượng để ghép tiếng") }
      dai += Int64(b.count)
    }
    func dong() { try? h.close() }
  }

  // MARK: MKV

  private static let khongRo = Int64.max

  /// Đọc id + độ dài một phần tử EBML ở vị trí i của mảng.
  private static func phanTu(_ b: [UInt8], _ i: Int) -> (id: UInt32, dai: Int64, dau: Int)? {
    guard i < b.count, b[i] != 0 else { return nil }
    let l = b[i].leadingZeroBitCount + 1
    guard l <= 4, i + l < b.count else { return nil }
    var id: UInt32 = 0
    for k in 0..<l { id = id << 8 | UInt32(b[i + k]) }
    let j = i + l
    guard b[j] != 0 else { return nil }
    let m = b[j].leadingZeroBitCount + 1
    guard j + m <= b.count else { return nil }
    var v = Int64(b[j]) & ((Int64(1) << (8 - m)) - 1)
    var het1 = v == (Int64(1) << (8 - m)) - 1
    for k in 1..<max(m, 1) where m > 1 {
      v = v << 8 | Int64(b[j + k])
      if b[j + k] != 0xFF { het1 = false }
    }
    return (id, het1 ? khongRo : v, l + m)
  }

  private static func con(_ b: [UInt8], _ tu: Int, _ den: Int) -> [(id: UInt32, tu: Int, den: Int, goc: Int)] {
    var ra: [(id: UInt32, tu: Int, den: Int, goc: Int)] = []
    var i = tu
    while i < den, let e = phanTu(b, i) {
      let a = i + e.dau
      guard e.dai != khongRo, e.dai <= Int64(den - a) else { break }
      ra.append((e.id, a, a + Int(e.dai), i))
      i = a + Int(e.dai)
    }
    return ra
  }

  private static func so(_ b: [UInt8], _ tu: Int, _ den: Int) -> Int64 {
    var v: Int64 = 0
    for k in tu..<den { v = v << 8 | Int64(b[k]) }
    return v
  }

  private static func maId(_ id: UInt32) -> [UInt8] {
    var ra: [UInt8] = []
    for s in [24, 16, 8, 0] {
      let x = UInt8(id >> UInt32(s) & 0xFF)
      if x != 0 || !ra.isEmpty { ra.append(x) }
    }
    return ra
  }

  private static func maDai(_ n: Int64) -> [UInt8] {
    var l = 1
    while l < 8, n >= (Int64(1) << (7 * l)) - 1 { l += 1 }
    var ra = [UInt8](repeating: 0, count: l)
    for k in 0..<l { ra[l - 1 - k] = UInt8(n >> Int64(8 * k) & 0xFF) }
    ra[0] |= UInt8(0x80 >> (l - 1))
    return ra
  }

  private static func maDai8(_ n: Int64) -> [UInt8] {
    var ra = (0..<8).map { UInt8(n >> Int64(8 * (7 - $0)) & 0xFF) }
    ra[0] = 0x01
    return ra
  }

  private static func pt(_ id: UInt32, _ than: [UInt8]) -> [UInt8] { maId(id) + maDai(Int64(than.count)) + than }

  private static func pt(_ id: UInt32, so n: Int64) -> [UInt8] {
    var b: [UInt8] = []
    for k in stride(from: 56, through: 0, by: -8) {
      let x = UInt8(n >> Int64(k) & 0xFF)
      if x != 0 || !b.isEmpty || k == 0 { b.append(x) }
    }
    return pt(id, b)
  }

  private static func pt(_ id: UInt32, thuc x: Double) -> [UInt8] {
    let v = x.bitPattern
    return pt(id, (0..<8).map { UInt8(v >> UInt64(8 * (7 - $0)) & 0xFF) })
  }

  private static func pt(_ id: UInt32, chu s: String) -> [UInt8] { pt(id, Array(s.utf8)) }

  private static func trackTieng(_ n: NguonTieng, so stt: Int64, _ t: TiengRoi) throws -> [UInt8] {
    let p = n.par.pointee
    var ma: String
    var rieng = n.rieng
    var them: [UInt8] = []
    var bit: Int64 = 0
    switch p.codec_id {
    case AV_CODEC_ID_FLAC:
      ma = "A_FLAC"
      if rieng.count >= 34, rieng.prefix(4) != [0x66, 0x4C, 0x61, 0x43] {
        rieng = [0x66, 0x4C, 0x61, 0x43, 0x80, 0, 0, 34] + rieng.prefix(34)
      }
    case AV_CODEC_ID_MP3: ma = "A_MPEG/L3"; rieng = []
    case AV_CODEC_ID_MP2: ma = "A_MPEG/L2"; rieng = []
    case AV_CODEC_ID_AAC:
      ma = "A_AAC"
      guard rieng.count >= 2 else { throw LoiGhep("File AAC \(t.url.lastPathComponent) thiếu thông tin") }
    case AV_CODEC_ID_AC3: ma = "A_AC3"; rieng = []
    case AV_CODEC_ID_EAC3: ma = "A_EAC3"; rieng = []
    case AV_CODEC_ID_DTS: ma = "A_DTS"; rieng = []
    case AV_CODEC_ID_TRUEHD: ma = "A_TRUEHD"; rieng = []
    case AV_CODEC_ID_VORBIS: ma = "A_VORBIS"
    case AV_CODEC_ID_ALAC:
      ma = "A_ALAC"
      if rieng.count >= 36 { rieng = Array(rieng[12...]) }
    case AV_CODEC_ID_OPUS:
      ma = "A_OPUS"
      let tre = rieng.count >= 12 ? Int64(rieng[10]) | Int64(rieng[11]) << 8 : 312
      them = pt(0x56AA, so: tre * 1_000_000_000 / 48000) + pt(0x56BB, so: 80_000_000)
    case AV_CODEC_ID_PCM_S16LE, AV_CODEC_ID_PCM_S24LE, AV_CODEC_ID_PCM_S32LE, AV_CODEC_ID_PCM_U8:
      ma = "A_PCM/INT/LIT"
      rieng = []
      bit = Int64(av_get_bits_per_sample(p.codec_id))
    case AV_CODEC_ID_PCM_F32LE, AV_CODEC_ID_PCM_F64LE:
      ma = "A_PCM/FLOAT/IEEE"
      rieng = []
      bit = Int64(av_get_bits_per_sample(p.codec_id))
    default:
      let ten = String(cString: avcodec_get_name(p.codec_id))
      throw LoiGhep("Chưa ghép được tiếng kiểu \(ten.uppercased())")
    }
    var am = pt(0xB5, thuc: Double(p.sample_rate)) + pt(0x9F, so: Int64(max(1, p.ch_layout.nb_channels)))
    if bit > 0 { am += pt(0x6264, so: bit) }
    var b = pt(0xD7, so: stt) + pt(0x73C5, so: Int64.random(in: 1...(Int64(1) << 50))) + pt(0x83, so: 2)
    b += pt(0x88, so: 0) + pt(0x9C, so: 0) + pt(0x22B59C, chu: t.ngonNgu) + pt(0x536E, chu: t.ten)
    b += pt(0x86, chu: ma)
    if !rieng.isEmpty { b += pt(0x63A2, rieng) }
    b += them + pt(0xE1, am)
    return pt(0xAE, b)
  }

  private static func mkv(_ f: TepDoc, _ phim: URL, _ tieng: [TiengRoi], _ tam: URL, _ huy: () -> Bool) throws -> BanDoGhep {
    let hong = LoiGhep("File MKV này có cấu trúc lạ, chưa ghép được tiếng rời")
    func dauPt(_ o: Int64) throws -> (id: UInt32, dai: Int64, dau: Int)? { phanTu(try f.doc(o, 16), 0) }

    guard let e0 = try dauPt(0), e0.dai != khongRo else { throw hong }
    let segO = Int64(e0.dau) + e0.dai
    guard let seg = try dauPt(segO), seg.id == 0x1853_8067 else { throw hong }
    let goc = segO + Int64(seg.dau)
    let het = seg.dai == khongRo ? f.dai : min(f.dai, goc + seg.dai)

    var info: [UInt8] = []
    var tracks: [UInt8] = []
    var cues: [UInt8] = []
    var giu: [(tu: Int64, dai: Int64)] = []
    var cum: [(o: Int64, dai: Int64, t: Int64)] = []
    var o = goc
    var dem = 0
    while o < het {
      let b = try f.doc(o, 64)
      guard let e = phanTu(b, 0) else { break }
      guard e.dai != khongRo else { throw hong }
      let tong = Int64(e.dau) + e.dai
      let day = o + tong <= f.dai
      switch e.id {
      case 0x1549_A966, 0x1654_AE6B, 0x1C53_BB6B:
        guard day, e.dai < 64 << 20 else { throw hong }
        let than = try f.doc(o + Int64(e.dau), Int(e.dai))
        if e.id == 0x1549_A966 { info = than } else if e.id == 0x1654_AE6B { tracks = than } else { cues = than }
      case 0x1F43_B675:
        // Timestamp thường là phần tử đầu, có thể đứng sau CRC-32, Position hay PrevSize.
        var i = e.dau
        var t: Int64?
        while let c = phanTu(b, i), c.dai < 32 {
          let a = i + c.dau
          guard a + Int(c.dai) <= b.count else { break }
          if c.id == 0xE7 { t = so(b, a, a + Int(c.dai)); break }
          i = a + Int(c.dai)
        }
        guard let t else { throw hong }
        cum.append((o, min(tong, f.dai - o), t))
      case 0x1941_A469, 0x1043_A770, 0x1254_C367:
        if day { giu.append((o, tong)) }
      default: break
      }
      o += tong
      dem += 1
      if dem % 256 == 0, huy() { throw CancellationError() }
    }
    guard !tracks.isEmpty, !cum.isEmpty else { throw hong }

    var nhip: Int64 = 1_000_000
    for c in con(info, 0, info.count) where c.id == 0x2AD7B1 { nhip = max(1, so(info, c.tu, c.den)) }
    var sttMax: Int64 = 0
    for c in con(tracks, 0, tracks.count) where c.id == 0xAE {
      for d in con(tracks, c.tu, c.den) where d.id == 0xD7 { sttMax = max(sttMax, so(tracks, d.tu, d.den)) }
    }
    guard sttMax > 0, sttMax + Int64(tieng.count) < 127 else { throw hong }

    // Mốc thời gian của từng cụm, luôn không giảm, để tìm cụm cho mỗi gói tiếng.
    var moc: [Int64] = []
    for c in cum { moc.append(max(moc.last ?? c.t, c.t)) }
    moc.append(moc.last! + 30_000_000_000 / nhip)

    let ra = BanDoGhep()
    let tepPhim = try ra.moTep(phim)
    var trackMoi: [UInt8] = []
    /// chen[i]: các khúc tiếng đứng trước cụm i.
    var chen = [[(tep: Int, tu: Int64, dai: Int64)]](repeating: [], count: moc.count)

    for (k, t) in tieng.enumerated() {
      let n = try NguonTieng(t.url)
      let stt = sttMax + Int64(k) + 1
      let url = tam.appendingPathComponent("tieng-\(k).bin")
      let ghi = try TepGhi(url)
      let tep = try ra.moTep(url)
      let giay = Double(n.tb.num) / Double(max(1, n.tb.den)) * 1e9 / Double(nhip)
      var daViet = false
      var vung = 0
      var than: [UInt8] = []
      var goT: Int64 = 0
      var keTiep = 0.0

      func xa() throws {
        guard !than.isEmpty else { return }
        let b = pt(0x1F43_B675, pt(0xE7, so: goT) + than)
        chen[vung].append((tep, ghi.dai, Int64(b.count)))
        try ghi.ghi(b)
        than.removeAll(keepingCapacity: true)
      }

      while let g = n.ke() {
        var p = UnsafePointer(g.pointee.data!)
        var dai = Int(g.pointee.size)
        if !daViet {
          if n.par.pointee.codec_id == AV_CODEC_ID_AAC { n.nhanAdts(p, dai) }
          trackMoi += try trackTieng(n, so: stt, t)
          daViet = true
        }
        if n.adts, dai > 7, p[0] == 0xFF {
          let bo = p[1] & 1 == 1 ? 7 : 9
          p += bo
          dai -= bo
        }
        let pts = g.pointee.pts != Int64.min ? g.pointee.pts : g.pointee.dts
        let x = pts != Int64.min ? Double(pts) * giay : keTiep
        keTiep = x + Double(g.pointee.duration) * giay
        let mo = max(0, Int64(x.rounded()))
        guard dai > 0 else { continue }
        var v = vung
        while v + 1 < moc.count, moc[v + 1] <= mo { v += 1 }
        if v != vung || mo - goT > 32000 || mo < goT || than.count > 4 << 20 {
          try xa()
          vung = v
          if huy() { throw CancellationError() }
        }
        if than.isEmpty { goT = mo }
        let lech = UInt16(bitPattern: Int16(mo - goT))
        than += [0xA3]
        than += maDai(Int64(dai + 4))
        than += [0x80 | UInt8(stt), UInt8(lech >> 8), UInt8(lech & 0xFF), 0x80]
        than.append(contentsOf: UnsafeBufferPointer(start: p, count: dai))
      }
      try xa()
      ghi.dong()
      guard daViet else { throw LoiGhep("\(t.url.lastPathComponent) không có tiếng") }
    }

    // Vị trí mới của từng cụm (tính từ đầu thân Segment).
    let infoB = pt(0x1549_A966, info)
    let trackB = pt(0x1654_AE6B, tracks.isEmpty ? trackMoi : boCrc(tracks) + trackMoi)
    func vietCues(_ vt: [Int64: Int64]?) -> [UInt8] {
      var ds: [UInt8] = []
      for c in con(cues, 0, cues.count) where c.id == 0xBB {
        var diem: [UInt8] = []
        for d in con(cues, c.tu, c.den) {
          if d.id == 0xB3 { diem += cues[d.goc..<d.den] }
          if d.id == 0xB7 {
            var than: [UInt8] = []
            var co = false
            for g in con(cues, d.tu, d.den) {
              if g.id == 0xF7 { than += cues[g.goc..<g.den] }
              if g.id == 0xF1 {
                co = true
                let cu = so(cues, g.tu, g.den)
                than += [0xF1, 0x88] + maSo8(vt?[cu] ?? 0)
              }
            }
            if co { diem += pt(0xB7, than) }
          }
        }
        ds += pt(0xBB, diem)
      }
      return ds.isEmpty ? [] : pt(0x1C53_BB6B, ds)
    }
    let cuesDai = vietCues(nil).count
    var p = Int64(infoB.count + trackB.count + cuesDai) + giu.reduce(0) { $0 + $1.dai }
    var vt: [Int64: Int64] = [:]
    for (i, c) in cum.enumerated() {
      vt[c.o - goc] = p  // trỏ vào cụm tiếng đứng trước để tua xong là có tiếng ngay
      p += chen[i].reduce(0) { $0 + $1.dai } + c.dai
    }
    p += chen[cum.count].reduce(0) { $0 + $1.dai }

    ra.them(tep: tepPhim, tu: 0, dai: segO)
    ra.them([0x18, 0x53, 0x80, 0x67] + maDai8(p) + infoB + trackB)
    for g in giu { ra.them(tep: tepPhim, tu: g.tu, dai: g.dai) }
    ra.them(vietCues(vt))
    for (i, c) in cum.enumerated() {
      for x in chen[i] { ra.them(tep: x.tep, tu: x.tu, dai: x.dai) }
      ra.them(tep: tepPhim, tu: c.o, dai: c.dai)
    }
    for x in chen[cum.count] { ra.them(tep: x.tep, tu: x.tu, dai: x.dai) }
    ra.vo = "matroska"
    return ra
  }

  /// Thân Tracks đổi nên mã CRC-32 cũ (nếu có, luôn đứng đầu) không còn đúng.
  private static func boCrc(_ b: [UInt8]) -> [UInt8] {
    if let e = phanTu(b, 0), e.id == 0xBF { return Array(b[(e.dau + Int(e.dai))...]) }
    return b
  }

  private static func maSo8(_ n: Int64) -> [UInt8] { (0..<8).map { UInt8(n >> Int64(8 * (7 - $0)) & 0xFF) } }
  private static func maSo4(_ n: Int64) -> [UInt8] { (0..<4).map { UInt8(n >> Int64(8 * (3 - $0)) & 0xFF) } }

  // MARK: MP4

  private static func hop(_ loai: String, _ than: [UInt8]) -> [UInt8] {
    maSo4(Int64(than.count + 8)) + Array(loai.utf8) + than
  }

  private static func hopCon(_ b: [UInt8], _ tu: Int, _ den: Int) -> [(loai: String, tu: Int, den: Int, goc: Int)] {
    var ra: [(loai: String, tu: Int, den: Int, goc: Int)] = []
    var i = tu
    while i + 8 <= den {
      var n = so(b, i, i + 4)
      var d = 8
      if n == 1, i + 16 <= den { n = so(b, i + 8, i + 16); d = 16 }
      if n == 0 { n = Int64(den - i) }
      guard n >= Int64(d), n <= Int64(den - i) else { break }
      ra.append((String(decoding: b[(i + 4)..<(i + 8)], as: UTF8.self), i + d, i + Int(n), i))
      i += Int(n)
    }
    return ra
  }

  private static func hopNgoai(_ f: TepDoc) throws -> [(loai: String, o: Int64, dau: Int, dai: Int64)] {
    var ra: [(loai: String, o: Int64, dau: Int, dai: Int64)] = []
    var o: Int64 = 0
    while o + 8 <= f.dai {
      let b = try f.doc(o, 16)
      var n = so(b, 0, 4)
      var d = 8
      if n == 1, b.count == 16 { n = so(b, 8, 16); d = 16 }
      if n == 0 { throw LoiGhep("File MP4 này có cấu trúc lạ, chưa ghép được tiếng rời") }
      guard n >= Int64(d) else { break }
      ra.append((String(decoding: b[4..<8], as: UTF8.self), o, d, n))
      o += n
    }
    return ra
  }

  private static func thangDo(_ moov: [UInt8]) -> Int64 {
    for c in hopCon(moov, 0, moov.count) where c.loai == "mvhd" {
      let a = c.tu + (moov[c.tu] == 1 ? 20 : 12)
      return max(1, so(moov, a, a + 4))
    }
    return 1000
  }

  /// Chép tiếng (không nén lại) sang một file m4a tạm, để lấy sẵn bảng mẫu.
  private static func dongM4a(_ t: TiengRoi, _ ra: URL, vo: String, _ huy: () -> Bool) throws {
    let n = try NguonTieng(t.url)
    var out: UnsafeMutablePointer<AVFormatContext>?
    guard avformat_alloc_output_context2(&out, nil, vo, ra.path) >= 0, let c = out else { throw LoiGhep("Không ghép được tiếng") }
    defer { avformat_free_context(c) }
    guard let s = avformat_new_stream(c, nil), avcodec_parameters_copy(s.pointee.codecpar, n.par) >= 0 else {
      throw LoiGhep("Không ghép được tiếng")
    }
    s.pointee.codecpar.pointee.codec_tag = 0
    s.pointee.time_base = n.tb
    av_dict_set(&s.pointee.metadata, "language", t.ngonNgu, 0)
    c.pointee.strict_std_compliance = -2
    let kieu = String(cString: avcodec_get_name(n.par.pointee.codec_id)).uppercased()
    guard avio_open(&c.pointee.pb, ra.path, AVIO_FLAG_WRITE) >= 0 else { throw LoiGhep("Không tạo được file tạm") }
    defer { avio_closep(&c.pointee.pb) }
    guard avformat_write_header(c, nil) >= 0 else { throw LoiGhep("Chưa ghép được tiếng kiểu \(kieu) vào MP4") }
    var ke: Int64 = 0
    var dem = 0
    while let g = n.ke() {
      if g.pointee.pts == Int64.min { g.pointee.pts = ke }
      if g.pointee.dts == Int64.min { g.pointee.dts = g.pointee.pts }
      ke = g.pointee.pts + g.pointee.duration
      av_packet_rescale_ts(g, n.tb, s.pointee.time_base)
      g.pointee.stream_index = 0
      g.pointee.pos = -1
      guard av_interleaved_write_frame(c, g) >= 0 else { throw LoiGhep("Không ghép được tiếng, có thể máy đã hết dung lượng") }
      dem += 1
      if dem % 256 == 0, huy() { throw CancellationError() }
    }
    guard dem > 0, av_write_trailer(c) >= 0 else { throw LoiGhep("Không ghép được tiếng kiểu \(kieu)") }
  }

  /// Viết lại một trak: số track mới, thời lượng theo thang của phim, chỗ mẫu dời đi `doi` byte.
  private static func suaTrak(_ b: [UInt8], _ tu: Int, _ den: Int, id: Int64, doi: Int64, tuThang: Int64, sangThang: Int64) -> [UInt8] {
    func nhan(_ v: Int64) -> Int64 { Int64((Double(v) * Double(sangThang) / Double(tuThang)).rounded()) }
    var ra: [UInt8] = []
    for c in hopCon(b, tu, den) {
      var x = Array(b[c.tu..<c.den])
      switch c.loai {
      case "mdia", "minf", "stbl", "edts":
        ra += hop(c.loai, suaTrak(b, c.tu, c.den, id: id, doi: doi, tuThang: tuThang, sangThang: sangThang))
      case "tkhd":
        x[3] = 6  // không phải track mặc định
        if x[0] == 1 {
          x.replaceSubrange(20..<24, with: maSo4(id))
          x.replaceSubrange(28..<36, with: maSo8(nhan(so(x, 28, 36))))
        } else {
          x.replaceSubrange(12..<16, with: maSo4(id))
          x.replaceSubrange(20..<24, with: maSo4(min(nhan(so(x, 20, 24)), 0xFFFF_FFFF)))
        }
        ra += hop("tkhd", x)
      case "elst":
        let co = x[0] == 1 ? 20 : 12
        let w = x[0] == 1 ? 8 : 4
        for k in 0..<Int(so(x, 4, 8)) {
          let a = 8 + k * co
          guard a + co <= x.count else { break }
          let v = nhan(so(x, a, a + w))
          x.replaceSubrange(a..<(a + w), with: w == 8 ? maSo8(v) : maSo4(v))
        }
        ra += hop("elst", x)
      case "stco", "co64":
        let w = c.loai == "co64" ? 8 : 4
        let sl = Int(so(x, 4, 8))
        var moi = [UInt8](repeating: 0, count: 4) + maSo4(Int64(sl))
        moi.reserveCapacity(8 + sl * 8)
        for k in 0..<sl { moi += maSo8(so(x, 8 + k * w, 8 + (k + 1) * w) + doi) }
        ra += hop("co64", moi)
      default:
        ra += b[c.goc..<c.den]
      }
    }
    return ra
  }

  private static func mp4(_ f: TepDoc, _ phim: URL, _ tieng: [TiengRoi], _ tam: URL, _ huy: () -> Bool) throws -> BanDoGhep {
    let ngoai = try hopNgoai(f)
    guard let m = ngoai.first(where: { $0.loai == "moov" }), m.dai < 256 << 20, m.o + m.dai <= f.dai,
      let cuoi = ngoai.last, cuoi.o + cuoi.dai <= f.dai
    else { throw LoiGhep("File MP4 bị thiếu hoặc chưa tải xong") }
    var moov = try f.doc(m.o + Int64(m.dau), Int(m.dai) - m.dau)
    let ds = hopCon(moov, 0, moov.count)
    guard let mv = ds.first(where: { $0.loai == "mvhd" }), !ds.contains(where: { $0.loai == "mvex" || $0.loai == "cmov" }) else {
      throw LoiGhep("MP4 kiểu chia đoạn, chưa ghép được tiếng rời")
    }
    let thang = thangDo(moov)
    var idMax: Int64 = 0
    for t in ds where t.loai == "trak" {
      for k in hopCon(moov, t.tu, t.den) where k.loai == "tkhd" {
        let a = k.tu + (moov[k.tu] == 1 ? 20 : 12)
        idMax = max(idMax, so(moov, a, a + 4))
      }
    }

    let ra = BanDoGhep()
    let tepPhim = try ra.moTep(phim)
    ra.them(tep: tepPhim, tu: 0, dai: m.o + 4)
    ra.them(Array("free".utf8))
    ra.them(tep: tepPhim, tu: m.o + 8, dai: cuoi.o + cuoi.dai - m.o - 8)
    var trak: [UInt8] = []
    for (k, t) in tieng.enumerated() {
      let url = tam.appendingPathComponent("tieng-\(k).m4a")
      do { try dongM4a(t, url, vo: "mp4", huy) } catch let e as LoiGhep {
        do { try dongM4a(t, url, vo: "mov", huy) } catch is LoiGhep { throw e }
      }
      let g = try TepDoc(url)
      let hs = try hopNgoai(g)
      guard let gm = hs.first(where: { $0.loai == "moov" }), let md = hs.first(where: { $0.loai == "mdat" }) else {
        throw LoiGhep("Không ghép được tiếng")
      }
      let b = try g.doc(gm.o + Int64(gm.dau), Int(gm.dai) - gm.dau)
      guard let tr = hopCon(b, 0, b.count).first(where: { $0.loai == "trak" }) else { throw LoiGhep("Không ghép được tiếng") }
      let doi = ra.tong - md.o
      ra.them(tep: try ra.moTep(url), tu: md.o, dai: md.dai)
      idMax += 1
      trak += hop("trak", suaTrak(b, tr.tu, tr.den, id: idMax, doi: doi, tuThang: thangDo(b), sangThang: thang))
    }
    moov.replaceSubrange((mv.den - 4)..<mv.den, with: maSo4(idMax + 1))
    let sau = ds.last(where: { $0.loai == "trak" })?.den ?? mv.den
    ra.them(hop("moov", Array(moov[0..<sau]) + trak + Array(moov[sau...])))
    ra.vo = "mov"
    return ra
  }
}
