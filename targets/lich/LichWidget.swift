import SwiftUI
import WidgetKit

// Lịch tháng cỡ lớn, theo mẫu app Lịch Việt người dùng quen xem: tiêu đề tháng to, hàng thứ, 6 hàng ngày.
// Số dương lịch to, âm lịch bên dưới chỉ ghi ngày; ghi "ngày/tháng" khi là mùng 1 âm lịch hoặc ngày 1 dương lịch.
// Thứ Bảy, Chủ Nhật đỏ cả số dương lẫn âm; hôm nay ô nền xanh dương đậm, viền xanh dương sáng; ngày tháng trước và sau màu xám.

struct DayEntry: TimelineEntry {
  let date: Date
}

struct DayProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) { completion(DayEntry(date: Date())) }
  // Mỗi ngày đổi một lần, đúng 0 giờ.
  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    let cal = Calendar.current
    let now = Date()
    let start = cal.startOfDay(for: now)
    var entries = [DayEntry(date: now)]
    for i in 1...3 {
      if let d = cal.date(byAdding: .day, value: i, to: start) { entries.append(DayEntry(date: d)) }
    }
    let next = cal.date(byAdding: .day, value: 4, to: start) ?? now.addingTimeInterval(86400)
    completion(Timeline(entries: entries, policy: .after(next)))
  }
}

struct Cell: Identifiable {
  let id: Int
  let day: Int
  let lunar: String
  let inMonth: Bool
  let weekend: Bool
  let today: Bool
}

enum Month {
  // 42 ô bắt đầu từ thứ Hai.
  static func cells(for date: Date) -> [Cell] {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone.current
    let comps = cal.dateComponents([.year, .month, .day], from: date)
    guard let first = cal.date(from: DateComponents(year: comps.year, month: comps.month, day: 1)) else { return [] }
    let wd = cal.component(.weekday, from: first) // 1 = Chủ Nhật
    let lead = (wd + 5) % 7 // số ô trước ngày 1 khi tuần bắt đầu từ thứ Hai
    guard let start = cal.date(byAdding: .day, value: -lead, to: first) else { return [] }
    var out: [Cell] = []
    for i in 0..<42 {
      guard let d = cal.date(byAdding: .day, value: i, to: start) else { continue }
      let c = cal.dateComponents([.year, .month, .day], from: d)
      let l = Lunar.from(c.day!, c.month!, c.year!)
      let col = i % 7
      out.append(Cell(
        id: i,
        day: c.day!,
        lunar: (l.day == 1 || c.day! == 1) ? "\(l.day)/\(l.month)" : "\(l.day)",
        inMonth: c.month == comps.month,
        weekend: col >= 5,
        today: c.year == comps.year && c.month == comps.month && c.day == comps.day
      ))
    }
    return out
  }
}

private let RED = Color(red: 0.95, green: 0.33, blue: 0.31)
private let GREY = Color(white: 0.6)
private let OUT = Color(white: 0.42)
private let TODAY_BG = Color(red: 0.05, green: 0.16, blue: 0.29)
private let TODAY_LINE = Color(red: 0.29, green: 0.6, blue: 1.0)
private let HEAD = ["HAI", "BA", "TƯ", "NĂM", "SÁU", "BẢY", "C.N"]

struct LichView: View {
  let entry: DayEntry

  var body: some View {
    let cal = Calendar.current
    let m = cal.component(.month, from: entry.date)
    let y = cal.component(.year, from: entry.date)
    let cells = Month.cells(for: entry.date)
    VStack(spacing: 2) {
      Text("Tháng \(m) - \(String(y))")
        .font(.system(size: 24, weight: .semibold))
        .foregroundColor(.white)
        .minimumScaleFactor(0.7)
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .center)
      HStack(spacing: 0) {
        ForEach(0..<7, id: \.self) { i in
          Text(HEAD[i])
            .font(.system(size: 15, weight: .regular))
            .foregroundColor(GREY)
            .minimumScaleFactor(0.6)
            .lineLimit(1)
            .frame(maxWidth: .infinity)
        }
      }
      .padding(.bottom, 2)
      VStack(spacing: 1) {
        ForEach(0..<6, id: \.self) { r in
          HStack(spacing: 1) {
            ForEach(cells[(r * 7)..<(r * 7 + 7)]) { c in
              DayView(c: c)
            }
          }
        }
      }
    }
    .padding(.horizontal, 8)
    .padding(.vertical, 10)
  }
}

struct DayView: View {
  let c: Cell
  var body: some View {
    let main: Color = !c.inMonth ? OUT : (c.weekend ? RED : .white)
    let sub: Color = !c.inMonth ? OUT : (c.weekend ? RED.opacity(0.8) : Color.white.opacity(0.62))
    VStack(spacing: 1) {
      Text("\(c.day)")
        .font(.system(size: 23, weight: .semibold))
        .foregroundColor(main)
        .minimumScaleFactor(0.6)
        .lineLimit(1)
      Text(c.lunar)
        .font(.system(size: 14, weight: .regular))
        .foregroundColor(sub)
        .minimumScaleFactor(0.6)
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(
      RoundedRectangle(cornerRadius: 8)
        .fill(c.today ? TODAY_BG : Color.clear)
    )
    .overlay(
      RoundedRectangle(cornerRadius: 8)
        .stroke(TODAY_LINE, lineWidth: c.today ? 1.5 : 0)
    )
  }
}

struct LichViet: Widget {
  let kind = "LichViet"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: DayProvider()) { entry in
      LichView(entry: entry)
        .containerBackground(Color.black, for: .widget)
    }
    .contentMarginsDisabled()
    .configurationDisplayName("Lịch Việt")
    .description("Lịch tháng âm và dương.")
    .supportedFamilies([.systemLarge])
  }
}

@main
struct LichBundle: WidgetBundle {
  var body: some Widget {
    LichViet()
    TiendoWidget()
  }
}
