import Foundation

/// Nhận ra phụ đề / tiếng rời là của phim nào, chỉ dựa vào tên file và thư mục.
enum GhepTen {
  private static let ma: [String: String] = [
    "vi": "vie", "vie": "vie", "viet": "vie", "vietnamese": "vie", "vietsub": "vie", "vn": "vie", "tiengviet": "vie", "thuyetminh": "vie", "longtieng": "vie",
    "en": "eng", "eng": "eng", "english": "eng", "engsub": "eng", "ko": "kor", "kor": "kor", "korean": "kor", "ja": "jpn", "jp": "jpn", "jpn": "jpn", "japanese": "jpn",
    "zh": "chi", "chi": "chi", "chs": "chi", "cht": "chi", "zho": "chi", "chinese": "chi", "fr": "fre", "fre": "fre", "fra": "fre", "french": "fre",
    "es": "spa", "spa": "spa", "spanish": "spa", "de": "ger", "ger": "ger", "deu": "ger", "german": "ger", "th": "tha", "tha": "tha", "thai": "tha",
    "ru": "rus", "rus": "rus", "russian": "rus", "it": "ita", "ita": "ita", "italian": "ita", "pt": "por", "por": "por",
  ]

  /// Tách tên thành các chữ thường không dấu.
  static func chu(_ ten: String) -> [String] {
    let t = (ten as NSString).lastPathComponent
    let than = (t as NSString).deletingPathExtension
    let s = than.lowercased().replacingOccurrences(of: "đ", with: "d").folding(options: [.diacriticInsensitive, .widthInsensitive], locale: Locale(identifier: "en_US"))
    return s.split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init)
  }

  static func ngonNgu(_ ten: String) -> String {
    let c = chu(ten)
    let duoi = Array(c.suffix(4))
    // Mã hai chữ (it, de…) dễ trùng chữ thường trong tên, chỉ tính khi đứng cuối.
    for (i, x) in duoi.enumerated().reversed() where x.count > 2 || i == duoi.count - 1 { if let m = ma[x] { return m } }
    for i in 0..<max(0, duoi.count - 1) { if let m = ma[duoi[i] + duoi[i + 1]] { return m } }
    return "und"
  }

  /// Mùa và tập: S01E02, 1x02, "tap 5", "ep 5".
  static func tap(_ ten: String) -> String? {
    let s = " " + chu(ten).joined(separator: " ") + " "
    func bat(_ mau: String) -> [String]? {
      guard let r = try? NSRegularExpression(pattern: mau), let m = r.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) else { return nil }
      return (1..<m.numberOfRanges).compactMap { Range(m.range(at: $0), in: s).map { String(s[$0]) } }
    }
    if let g = bat("[ ]s(\\d{1,2}) ?e(\\d{1,3})[ ]"), g.count == 2 { return "\(Int(g[0]) ?? 0)-\(Int(g[1]) ?? 0)" }
    if let g = bat("[ ](\\d{1,2})x(\\d{2,3})[ ]"), g.count == 2 { return "\(Int(g[0]) ?? 0)-\(Int(g[1]) ?? 0)" }
    if let g = bat("[ ](?:tap|ep|episode|e) ?(\\d{1,3})[ ]"), g.count == 1 { return "1-\(Int(g[0]) ?? 0)" }
    return nil
  }

  private static func dauTrung(_ a: [String], _ b: [String]) -> Int {
    var n = 0
    while n < a.count, n < b.count, a[n] == b[n] { n += 1 }
    return n
  }

  /// Thư mục phụ đề hay nằm con của thư mục phim ("Sub", "Subs", "Audio"…).
  private static func gan(_ kem: String, _ phim: String) -> Bool { kem == phim || (kem as NSString).deletingLastPathComponent == phim }

  static func ghep(phim: [(String, String)], kem: [(String, String)]) -> [String: String] {
    let p = phim.map { (id: $0.0, dir: $0.1, chu: chu($0.0), tap: tap($0.0)) }
    var ra: [String: String] = [:]
    for (id, dir) in kem {
      let c = chu(id)
      let goc = Array(c.reversed().drop(while: { ma[$0] != nil || ["forced", "sdh", "cc", "sub", "full"].contains($0) }).reversed())
      let t = tap(id)
      var tot: (diem: Int, id: String)?
      var hoa = false
      for x in p where gan(dir, x.dir) {
        if let t, let y = x.tap, t != y { continue }
        let n = dauTrung(c, x.chu)
        var d = 0
        if n == x.chu.count, n > 0 { d = 1000 + n * 10  // tên phim nằm trọn ở đầu tên phụ đề
        } else if !goc.isEmpty, dauTrung(goc, x.chu) == goc.count, goc.count >= 2 || goc == x.chu { d = 500 + goc.count * 10
        } else if t != nil, t == x.tap, n >= 1 { d = 100 + n * 10 }
        guard d > 0 else { continue }
        if dir == x.dir { d += 1 }
        if tot == nil || d > tot!.diem { tot = (d, x.id); hoa = false } else if d == tot!.diem { hoa = true }
      }
      if let tot, !hoa { ra[id] = tot.id }
    }
    return ra
  }
}
