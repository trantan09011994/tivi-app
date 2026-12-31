import AVFoundation
import UIKit

// Claude 1.1 anh: "thay gì gửi thì thành nút tạo ảnh lỗi, trong đó ghi đầy đủ thông tin để gửi lên bạn là bạn hiểu và sửa đúng".
// Lấy đúng khung hình của video xem trước ở giây t, vẽ vòng đỏ đánh số lên chỗ lỗi, dải trên ghi tên phim / mã phim / tên video /
// giây / số khung, dải dưới ghi từng lỗi theo số. Lưu JPEG vào thư mục tạm, trả đường dẫn file://.
enum AnhLoi {
  static func lam(_ o: [String: Any], xong: @escaping (String?, String?) -> Void) {
    guard let s = o["uri"] as? String, let url = URL(string: s) else { return xong(nil, "Thiếu địa chỉ video") }
    var opt: [String: Any] = [:]
    if let h = o["headers"] as? [String: String], !h.isEmpty { opt["AVURLAssetHTTPHeaderFieldsKey"] = h }
    let asset = AVURLAsset(url: url, options: opt)
    let gen = AVAssetImageGenerator(asset: asset)
    gen.appliesPreferredTrackTransform = true
    gen.requestedTimeToleranceBefore = .zero
    gen.requestedTimeToleranceAfter = .zero
    gen.maximumSize = CGSize(width: 1080, height: 1920)
    let t = CMTime(seconds: max(0, (o["t"] as? Double) ?? 0), preferredTimescale: 600)
    let ve: (CGImage?) -> Void = { cg in
      guard let cg = cg else { return xong(nil, "Không lấy được khung hình từ video") }
      xong(veAnh(UIImage(cgImage: cg), o), nil)
    }
    if #available(iOS 16.0, *) {
      gen.generateCGImageAsynchronously(for: t) { cg, _, _ in ve(cg) }
    } else {
      ve(try? gen.copyCGImage(at: t, actualTime: nil))
    }
  }

  static func veAnh(_ hinh: UIImage, _ tham: [String: Any]) -> String? {
    let W = max(hinh.size.width, 720)
    let fh = hinh.size.height * W / hinh.size.width
    let pad = W * 0.035
    let dau = (tham["dau"] as? String) ?? ""
    let phu = (tham["phu"] as? String) ?? ""
    let ghi = (tham["ghi"] as? [String]) ?? []
    let vong = (tham["vong"] as? [[String: Any]]) ?? []
    let fDau = UIFont.systemFont(ofSize: W * 0.046, weight: .heavy)
    let fPhu = UIFont.monospacedDigitSystemFont(ofSize: W * 0.034, weight: .semibold)
    let fGhi = UIFont.systemFont(ofSize: W * 0.042, weight: .bold)
    let ngat = NSMutableParagraphStyle(); ngat.lineBreakMode = .byWordWrapping
    let aDau: [NSAttributedString.Key: Any] = [.font: fDau, .foregroundColor: UIColor.white, .paragraphStyle: ngat]
    let aPhu: [NSAttributedString.Key: Any] = [.font: fPhu, .foregroundColor: UIColor(white: 0.82, alpha: 1), .paragraphStyle: ngat]
    let aGhi: [NSAttributedString.Key: Any] = [.font: fGhi, .foregroundColor: UIColor.white, .paragraphStyle: ngat]
    let rong = W - 2 * pad
    func cao(_ s: String, _ a: [NSAttributedString.Key: Any]) -> CGFloat {
      s.isEmpty ? 0 : ceil((s as NSString).boundingRect(with: CGSize(width: rong, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: a, context: nil).height)
    }
    let h1 = pad + cao(dau, aDau) + W * 0.012 + cao(phu, aPhu) + pad
    let hGhi = ghi.map { cao($0, aGhi) }
    let h2 = ghi.isEmpty ? 0 : pad + hGhi.reduce(0, +) + CGFloat(max(0, ghi.count - 1)) * W * 0.02 + pad
    // phóng to từng chỗ khoanh (tối đa 3 ô một hàng) để thấy rõ chi tiết nhỏ (chân chạm đất, mép xuyên...)
    let cot = min(max(vong.count, 1), 3), hang = vong.isEmpty ? 0 : (vong.count + 2) / 3
    let khe = W * 0.02
    let o = min((rong - CGFloat(cot - 1) * khe) / CGFloat(cot), W * 0.42)
    let aNhan: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: W * 0.03, weight: .semibold), .foregroundColor: UIColor(white: 0.75, alpha: 1)]
    let hNhan = vong.isEmpty ? 0 : ceil(("Phóng to" as NSString).size(withAttributes: aNhan).height)
    let hZ = vong.isEmpty ? 0 : pad + hNhan + W * 0.012 + CGFloat(hang) * o + CGFloat(hang - 1) * khe
    let size = CGSize(width: W, height: h1 + fh + hZ + h2)
    let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
    let anh = UIGraphicsImageRenderer(size: size, format: fmt).image { c in
      UIColor(red: 0.08, green: 0.08, blue: 0.09, alpha: 1).setFill(); c.fill(CGRect(origin: .zero, size: size))
      var y = pad
      (dau as NSString).draw(with: CGRect(x: pad, y: y, width: rong, height: 9999), options: [.usesLineFragmentOrigin], attributes: aDau, context: nil)
      y += cao(dau, aDau) + W * 0.012
      (phu as NSString).draw(with: CGRect(x: pad, y: y, width: rong, height: 9999), options: [.usesLineFragmentOrigin], attributes: aPhu, context: nil)
      hinh.draw(in: CGRect(x: 0, y: h1, width: W, height: fh))
      let do_ = UIColor(red: 1, green: 0.23, blue: 0.19, alpha: 1)
      for v in vong {
        let x = CGFloat((v["x"] as? Double) ?? 0.5) * W, yy = h1 + CGFloat((v["y"] as? Double) ?? 0.5) * fh
        let r = CGFloat((v["r"] as? Double) ?? 0.12) * W
        let p = UIBezierPath(ovalIn: CGRect(x: x - r, y: yy - r, width: 2 * r, height: 2 * r))
        p.lineWidth = W * 0.009
        UIColor.black.withAlphaComponent(0.55).setStroke(); p.lineWidth = W * 0.015; p.stroke()
        do_.setStroke(); p.lineWidth = W * 0.009; p.stroke()
        let so = "\((v["so"] as? Int) ?? 1)"
        let br = W * 0.038
        let bx = min(max(br, x - r * 0.72), W - br), by = min(max(h1 + br, yy - r * 0.72), h1 + fh - br)
        let b = UIBezierPath(ovalIn: CGRect(x: bx - br, y: by - br, width: 2 * br, height: 2 * br))
        do_.setFill(); b.fill(); UIColor.white.setStroke(); b.lineWidth = W * 0.005; b.stroke()
        let aSo: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: br * 1.15, weight: .heavy), .foregroundColor: UIColor.white]
        let sz = (so as NSString).size(withAttributes: aSo)
        (so as NSString).draw(at: CGPoint(x: bx - sz.width / 2, y: by - sz.height / 2), withAttributes: aSo)
      }
      if !vong.isEmpty, let cg = hinh.cgImage {
        let sx = CGFloat(cg.width) / W, sy = CGFloat(cg.height) / fh
        var zy = h1 + fh + pad
        ("Phóng to chỗ khoanh" as NSString).draw(at: CGPoint(x: pad, y: zy), withAttributes: aNhan)
        zy += hNhan + W * 0.012
        for (i, v) in vong.enumerated() {
          let cx = CGFloat((v["x"] as? Double) ?? 0.5) * W, cy = CGFloat((v["y"] as? Double) ?? 0.5) * fh
          let canh = max(CGFloat((v["r"] as? Double) ?? 0.12) * W * 2.6, W * 0.16)
          let khung = CGRect(x: (cx - canh / 2) * sx, y: (cy - canh / 2) * sy, width: canh * sx, height: canh * sy).intersection(CGRect(x: 0, y: 0, width: cg.width, height: cg.height))
          let ox = pad + CGFloat(i % 3) * (o + khe), oy = zy + CGFloat(i / 3) * (o + khe)
          let o1 = CGRect(x: ox, y: oy, width: o, height: o)
          UIColor.black.setFill(); c.fill(o1)
          if let cat = cg.cropping(to: khung) {
            let k = min(o / CGFloat(cat.width), o / CGFloat(cat.height))
            let w = CGFloat(cat.width) * k, h = CGFloat(cat.height) * k
            UIImage(cgImage: cat).draw(in: CGRect(x: ox + (o - w) / 2, y: oy + (o - h) / 2, width: w, height: h))
          }
          let vien = UIBezierPath(rect: o1); vien.lineWidth = W * 0.006; UIColor(red: 1, green: 0.23, blue: 0.19, alpha: 1).setStroke(); vien.stroke()
          let br = W * 0.032, bx = ox + br + W * 0.01, by = oy + br + W * 0.01
          let b = UIBezierPath(ovalIn: CGRect(x: bx - br, y: by - br, width: 2 * br, height: 2 * br))
          UIColor(red: 1, green: 0.23, blue: 0.19, alpha: 1).setFill(); b.fill()
          let so = "\((v["so"] as? Int) ?? i + 1)"
          let aSo: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: br * 1.15, weight: .heavy), .foregroundColor: UIColor.white]
          let sz = (so as NSString).size(withAttributes: aSo)
          (so as NSString).draw(at: CGPoint(x: bx - sz.width / 2, y: by - sz.height / 2), withAttributes: aSo)
        }
      }
      y = h1 + fh + hZ + pad
      for (i, g) in ghi.enumerated() {
        (g as NSString).draw(with: CGRect(x: pad, y: y, width: rong, height: 9999), options: [.usesLineFragmentOrigin], attributes: aGhi, context: nil)
        y += hGhi[i] + W * 0.02
      }
    }
    guard let data = anh.jpegData(compressionQuality: 0.88) else { return nil }
    let ten = ((tham["ten"] as? String) ?? "anh-loi").replacingOccurrences(of: "/", with: "-")
    let f = FileManager.default.temporaryDirectory.appendingPathComponent("\(ten)-\(Int(Date().timeIntervalSince1970 * 1000)).jpg")
    do { try data.write(to: f) } catch { return nil }
    return f.absoluteString
  }
}
