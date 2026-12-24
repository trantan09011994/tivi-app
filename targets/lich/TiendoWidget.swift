import SwiftUI
import WidgetKit

// 2026-12-24 anh: widget Tiến độ phim, ô vuông và ô dài (mẫu đã duyệt, chữ to hơn một chút, thêm thời gian đã chạy và giờ dự kiến xong).
// Số lấy từ PC (/widget, PC tóm tắt sẵn). App đang mở thì app lưu số mới và báo widget vẽ lại ngay;
// app đóng thì widget tự hỏi PC, iPhone cho khoảng 40-70 lần một ngày. Thời gian đã chạy do iPhone tự đếm từng giây.

enum TDStore {
  // AltStore đổi tên nhóm chia sẻ khi ký (thêm mã đội), tên thật nằm ở ALTAppGroups trong Info.plist.
  static var group: String {
    if let g = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String])?.first { return g }
    return "group.com.trantan.xemtivi"
  }
  static var defaults: UserDefaults? { UserDefaults(suiteName: group) }
  static func load() -> TDData? {
    guard let s = defaults?.string(forKey: "td.widget"), let d = s.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(TDData.self, from: d)
  }
}

struct TDPc: Codable { let gpu: Int?; let nhiet: Int?; let cpu: Int?; let ram: Int?; let vram: Int?; let o: Int? }
struct TDFilm: Codable {
  let id: String; let ten: String; let head: String; let mau: String; let vga: Bool
  let ok: Int; let all: Int; let cur: String; let ke: String
  let since: Double?; let eta: Double?; let etaLa: String; let claude: String
}
struct TDData: Codable { let at: Double; let pc: TDPc; let films: [TDFilm] }

struct TDEntry: TimelineEntry {
  let date: Date
  let data: TDData?
  let pcOk: Bool
}

struct TDProvider: TimelineProvider {
  func placeholder(in context: Context) -> TDEntry { TDEntry(date: Date(), data: nil, pcOk: true) }
  func getSnapshot(in context: Context, completion: @escaping (TDEntry) -> Void) {
    completion(TDEntry(date: Date(), data: TDStore.load(), pcOk: true))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<TDEntry>) -> Void) {
    let done: (TDData?, Bool) -> Void = { d, ok in
      // 15 phút xin vẽ lại một lần; iPhone có thể cho trễ hơn tùy số lần còn lại trong ngày.
      completion(Timeline(entries: [TDEntry(date: Date(), data: d, pcOk: ok)], policy: .after(Date().addingTimeInterval(15 * 60))))
    }
    let cached = TDStore.load()
    // App vừa lưu số mới (dưới 60 giây) thì dùng luôn, khỏi hỏi PC.
    if let c = cached, Date().timeIntervalSince1970 - c.at < 60 { return done(c, true) }
    guard let u = TDStore.defaults?.string(forKey: "td.url"), let k = TDStore.defaults?.string(forKey: "td.key"),
          let url = URL(string: u + "/widget") else { return done(cached, false) }
    var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
    req.setValue(k, forHTTPHeaderField: "X-Key")
    URLSession.shared.dataTask(with: req) { data, resp, _ in
      if let data = data, (resp as? HTTPURLResponse)?.statusCode == 200, let d = try? JSONDecoder().decode(TDData.self, from: data) {
        TDStore.defaults?.set(String(data: data, encoding: .utf8), forKey: "td.widget")
        done(d, true)
      } else {
        done(cached, false)
      }
    }.resume()
  }
}

private let XANH = Color(red: 0.37, green: 0.82, blue: 0.54)
private let VANG = Color(red: 0.96, green: 0.77, blue: 0.32)
private let DO = Color(red: 1.0, green: 0.35, blue: 0.32)
private let XAM = Color.white.opacity(0.55)

private func mauHead(_ m: String) -> Color { m == "g" ? XANH : m == "a" ? VANG : XAM }
private func muc(_ v: Int?, _ vang: Int, _ doo: Int) -> Color {
  guard let v = v else { return XAM }
  return v >= doo ? DO : v >= vang ? VANG : XANH
}
private func gio(_ t: Double) -> String {
  let f = DateFormatter(); f.dateFormat = "HH:mm"; return f.string(from: Date(timeIntervalSince1970: t))
}

/// Dòng thời gian: "⏱ 1:23:45" (iPhone tự đếm) và "xong ~18:45" (chỉ khi PC có số).
struct TDGio: View {
  let f: TDFilm
  let size: CGFloat
  var body: some View {
    HStack(spacing: 6) {
      if let s = f.since {
        HStack(spacing: 2) {
          Image(systemName: "timer").font(.system(size: size - 1, weight: .semibold))
          Text(Date(timeIntervalSince1970: s), style: .timer).monospacedDigit()
        }.foregroundStyle(.white)
      }
      if let e = f.eta {
        Text("xong ~\(gio(e))").foregroundStyle(VANG)
      } else {
        Text("chưa có giờ xong").foregroundStyle(XAM)
      }
    }
    .font(.system(size: size, weight: .semibold))
    .lineLimit(1).minimumScaleFactor(0.8)
  }
}

struct TDRing: View {
  let ok: Int; let all: Int
  var body: some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.14), lineWidth: 6)
      Circle().trim(from: 0, to: all > 0 ? CGFloat(ok) / CGFloat(all) : 0)
        .stroke(XANH, style: StrokeStyle(lineWidth: 6, lineCap: .round)).rotationEffect(.degrees(-90))
      Text("\(ok)/\(all)").font(.system(size: 15, weight: .heavy)).foregroundStyle(.white).minimumScaleFactor(0.7)
    }
    .frame(width: 50, height: 50)
  }
}

struct TDSmall: View {
  let e: TDEntry
  var body: some View {
    if let f = e.data?.films.first {
      VStack(alignment: .leading, spacing: 3) {
        Text(f.ten).font(.system(size: 17, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
        Text(f.head).font(.system(size: 13, weight: .semibold)).foregroundStyle(mauHead(f.mau)).lineLimit(1)
        HStack(spacing: 9) {
          TDRing(ok: f.ok, all: f.all)
          Text(f.cur.isEmpty ? (f.ke.isEmpty ? "" : "○ \(f.ke)") : "✱ \(f.cur)")
            .font(.system(size: 12.5)).foregroundStyle(.white).lineLimit(3)
        }.padding(.vertical, 3)
        Spacer(minLength: 0)
        TDGio(f: f, size: 12.5)
        HStack {
          Circle().fill(e.pcOk ? XANH : DO).frame(width: 7, height: 7)
          Text("PC").font(.system(size: 12, weight: .semibold)).foregroundStyle(XAM)
          Spacer()
          Text(gio(e.data?.at ?? 0)).font(.system(size: 12)).foregroundStyle(XAM)
        }
      }
    } else {
      TDTrong()
    }
  }
}

struct TDMedium: View {
  let e: TDEntry
  var body: some View {
    if let d = e.data, let f = d.films.first {
      HStack(alignment: .top, spacing: 12) {
        VStack(alignment: .leading, spacing: 3) {
          Text(f.ten).font(.system(size: 17, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
          HStack(spacing: 4) {
            Text(f.head).foregroundStyle(mauHead(f.mau))
            Text("· \(f.ok)/\(f.all) việc").foregroundStyle(XAM)
          }.font(.system(size: 13, weight: .semibold)).lineLimit(1)
          ProgressView(value: f.all > 0 ? Double(f.ok) / Double(f.all) : 0).tint(XANH).padding(.vertical, 3)
          if !f.cur.isEmpty { Text("✱ \(f.cur)").font(.system(size: 13)).foregroundStyle(.white).lineLimit(1) }
          if !f.ke.isEmpty { Text("○ \(f.ke)").font(.system(size: 13)).foregroundStyle(XAM).lineLimit(1) }
          Spacer(minLength: 0)
          TDGio(f: f, size: 12.5)
          HStack(spacing: 4) {
            Circle().fill(e.pcOk ? XANH : DO).frame(width: 7, height: 7)
            Text("PC").foregroundStyle(XAM)
            Circle().fill(f.claude.isEmpty || f.claude == "tat" ? DO : XANH).frame(width: 7, height: 7).padding(.leading, 4)
            Text("Claude · \(gio(d.at))").foregroundStyle(XAM)
          }.font(.system(size: 11.5, weight: .semibold)).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        VStack(alignment: .leading, spacing: 6) {
          ForEach(d.films.dropFirst().prefix(2), id: \.id) { x in
            VStack(alignment: .leading, spacing: 1) {
              Text(x.ten).font(.system(size: 13.5, weight: .bold)).foregroundStyle(.white).lineLimit(1)
              HStack(spacing: 4) {
                if x.vga {
                  Text("VGA").font(.system(size: 10, weight: .heavy)).foregroundStyle(.black)
                    .padding(.horizontal, 3).background(XANH, in: RoundedRectangle(cornerRadius: 3))
                }
                Text(x.cur.isEmpty ? x.head : x.cur).font(.system(size: 12)).foregroundStyle(mauHead(x.mau)).lineLimit(1)
              }
            }
          }
          Spacer(minLength: 0)
          Grid(alignment: .leading, horizontalSpacing: 8, verticalSpacing: 2) {
            GridRow {
              so("GPU", d.pc.gpu.map { "\($0)%" }, muc(d.pc.gpu, 70, 90))
              so("Nhiệt", d.pc.nhiet.map { "\($0)°" }, muc(d.pc.nhiet, 70, 80))
            }
            GridRow {
              so("CPU", d.pc.cpu.map { "\($0)%" }, muc(d.pc.cpu, 60, 85))
              so("Ổ đĩa", d.pc.o.map { "\($0)%" }, muc(d.pc.o, 80, 90))
            }
          }
        }
        .frame(width: 128, alignment: .leading)
      }
    } else {
      TDTrong()
    }
  }
  private func so(_ k: String, _ v: String?, _ c: Color) -> some View {
    HStack(spacing: 3) {
      Text(k).foregroundStyle(XAM)
      Text(v ?? "–").fontWeight(.bold).foregroundStyle(c)
    }.font(.system(size: 12)).lineLimit(1)
  }
}

struct TDTrong: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Tiến độ phim").font(.system(size: 16, weight: .heavy)).foregroundStyle(.white)
      Text("Mở app Tiến độ phim một lần để widget có số.").font(.system(size: 12.5)).foregroundStyle(XAM)
    }
  }
}

struct TiendoWidgetView: View {
  @Environment(\.widgetFamily) var family
  let e: TDEntry
  var body: some View {
    Group {
      if family == .systemMedium { TDMedium(e: e) } else { TDSmall(e: e) }
    }
    .widgetURL(URL(string: "xemtivi://tiendo" + (e.data?.films.first.map { "?film=\($0.id)" } ?? "")))
    .containerBackground(for: .widget) { Color(red: 0.11, green: 0.12, blue: 0.14) }
  }
}

struct TiendoWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TiendoPhim", provider: TDProvider()) { e in TiendoWidgetView(e: e) }
      .configurationDisplayName("Tiến độ phim")
      .description("Phim đang làm, việc đang làm, thời gian đã chạy và giờ dự kiến xong.")
      .supportedFamilies([.systemSmall, .systemMedium])
  }
}
