import SwiftUI
import WidgetKit

// Lịch tháng cỡ lớn: tiêu đề tháng, hàng thứ, 6 hàng ngày. Số dương lịch to, âm lịch nhỏ bên dưới.
// Thứ Bảy, Chủ Nhật màu đỏ; hôm nay có viền xanh ngọc; ngày của tháng trước và sau màu xám.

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
  let firstOfLunarMonth: Bool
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
        lunar: "\(l.day)/\(l.month)",
        firstOfLunarMonth: l.day == 1,
        inMonth: c.month == comps.month,
        weekend: col >= 5,
        today: c.year == comps.year && c.month == comps.month && c.day == comps.day
      ))
    }
    return out
  }
}

private let RED = Color(red: 0.93, green: 0.33, blue: 0.31)
private let TEAL = Color(red: 0.37, green: 0.78, blue: 0.72)
private let GREY = Color(white: 0.55)
private let HEAD = ["HAI", "BA", "TƯ", "NĂM", "SÁU", "BẢY", "C.N."]

struct LichView: View {
  let entry: DayEntry

  var body: some View {
    let cal = Calendar.current
    let m = cal.component(.month, from: entry.date)
    let y = cal.component(.year, from: entry.date)
    let cells = Month.cells(for: entry.date)
    VStack(spacing: 4) {
      Text("Tháng \(m) - \(String(y))")
        .font(.system(size: 17, weight: .bold))
        .foregroundColor(.white)
        .frame(maxWidth: .infinity, alignment: .center)
        .padding(.bottom, 2)
      HStack(spacing: 0) {
        ForEach(0..<7, id: \.self) { i in
          Text(HEAD[i])
            .font(.system(size: 10, weight: .semibold))
            .foregroundColor(i >= 5 ? RED : GREY)
            .frame(maxWidth: .infinity)
        }
      }
      VStack(spacing: 2) {
        ForEach(0..<6, id: \.self) { r in
          HStack(spacing: 2) {
            ForEach(cells[(r * 7)..<(r * 7 + 7)]) { c in
              DayView(c: c)
            }
          }
        }
      }
    }
  }
}

struct DayView: View {
  let c: Cell
  var body: some View {
    let main: Color = !c.inMonth ? Color(white: 0.32) : (c.weekend ? RED : .white)
    let sub: Color = !c.inMonth ? Color(white: 0.28) : (c.firstOfLunarMonth ? TEAL : GREY)
    VStack(spacing: 0) {
      Text("\(c.day)")
        .font(.system(size: 17, weight: .semibold))
        .foregroundColor(main)
      Text(c.lunar)
        .font(.system(size: 9, weight: .regular))
        .foregroundColor(sub)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .overlay(
      RoundedRectangle(cornerRadius: 9)
        .stroke(TEAL, lineWidth: c.today ? 1.5 : 0)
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
    .configurationDisplayName("Lịch Việt")
    .description("Lịch tháng âm và dương.")
    .supportedFamilies([.systemLarge])
  }
}

@main
struct LichBundle: WidgetBundle {
  var body: some Widget { LichViet() }
}
