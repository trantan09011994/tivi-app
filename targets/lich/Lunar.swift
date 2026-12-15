import Foundation

// Âm lịch Việt Nam: thuật toán của Hồ Ngọc Đức, múi giờ +7.
// Chép đúng từng bước từ bản JS đã so với các ngày Tết 2023-2027, tháng nhuận 2023 và 2025.
enum Lunar {
  private static let tz = 7.0

  static func jd(_ dd: Int, _ mm: Int, _ yy: Int) -> Int {
    let a = (14 - mm) / 12
    let y = yy + 4800 - a
    let m = mm + 12 * a - 3
    // Tách nhỏ phép tính cho trình biên dịch Swift kiểm kiểu nhanh.
    let base: Int = dd + (153 * m + 2) / 5 + 365 * y
    let leapDays: Int = y / 4 - y / 100 + y / 400
    var jd: Int = base + leapDays - 32045
    if jd < 2299161 { jd = base + y / 4 - 32083 }
    return jd
  }

  private static func newMoon(_ k: Int) -> Double {
    let kd = Double(k)
    let T: Double = kd / 1236.85
    let T2: Double = T * T
    let T3: Double = T2 * T
    let dr: Double = Double.pi / 180
    var jd1: Double = 2415020.75933 + 29.53058868 * kd
    jd1 += 0.0001178 * T2 - 0.000000155 * T3
    jd1 += 0.00033 * sin((166.56 + 132.87 * T - 0.009173 * T2) * dr)
    var M: Double = 359.2242 + 29.10535608 * kd
    M += -0.0000333 * T2 - 0.00000347 * T3
    var Mpr: Double = 306.0253 + 385.81691806 * kd
    Mpr += 0.0107306 * T2 + 0.00001236 * T3
    var F: Double = 21.2964 + 390.67050646 * kd
    F += -0.0016528 * T2 - 0.00000239 * T3
    var c1: Double = (0.1734 - 0.000393 * T) * sin(M * dr)
    c1 += 0.0021 * sin(2 * dr * M)
    c1 += -0.4068 * sin(Mpr * dr)
    c1 += 0.0161 * sin(dr * 2 * Mpr)
    c1 += -0.0004 * sin(dr * 3 * Mpr)
    c1 += 0.0104 * sin(dr * 2 * F)
    c1 += -0.0051 * sin(dr * (M + Mpr))
    c1 += -0.0074 * sin(dr * (M - Mpr))
    c1 += 0.0004 * sin(dr * (2 * F + M))
    c1 += -0.0004 * sin(dr * (2 * F - M))
    c1 += -0.0006 * sin(dr * (2 * F + Mpr))
    c1 += 0.0010 * sin(dr * (2 * F - Mpr))
    c1 += 0.0005 * sin(dr * (2 * Mpr + M))
    var deltat: Double
    if T < -11 {
      deltat = 0.001 + 0.000839 * T + 0.0002261 * T2
      deltat += -0.00000845 * T3 - 0.000000081 * T * T3
    } else {
      deltat = -0.000278 + 0.000265 * T + 0.000262 * T2
    }
    return jd1 + c1 - deltat
  }

  private static func sunLong(_ jdn: Double) -> Double {
    let T: Double = (jdn - 2451545.0) / 36525
    let T2: Double = T * T
    let dr: Double = Double.pi / 180
    var M: Double = 357.52910 + 35999.05030 * T
    M += -0.0001559 * T2 - 0.00000048 * T * T2
    let L0: Double = 280.46645 + 36000.76983 * T + 0.0003032 * T2
    var DL: Double = (1.914600 - 0.004817 * T - 0.000014 * T2) * sin(dr * M)
    DL += (0.019993 - 0.000101 * T) * sin(dr * 2 * M)
    DL += 0.000290 * sin(dr * 3 * M)
    var L: Double = (L0 + DL) * dr
    L -= Double.pi * 2 * floor(L / (Double.pi * 2))
    return L
  }

  private static func newMoonDay(_ k: Int) -> Int { Int(floor(newMoon(k) + 0.5 + tz / 24)) }
  private static func sunSector(_ d: Int) -> Int { Int(floor(sunLong(Double(d) - 0.5 - tz / 24) / Double.pi * 6)) }

  private static func month11(_ yy: Int) -> Int {
    let off = Double(jd(31, 12, yy) - 2415021)
    let k = Int(floor(off / 29.530588853))
    var nm = newMoonDay(k)
    if sunSector(nm) >= 9 { nm = newMoonDay(k - 1) }
    return nm
  }

  private static func leapOffset(_ a11: Int) -> Int {
    let k = Int(floor((Double(a11) - 2415021.076998695) / 29.530588853 + 0.5))
    var last = 0, i = 1
    var arc = sunSector(newMoonDay(k + i))
    repeat {
      last = arc
      i += 1
      arc = sunSector(newMoonDay(k + i))
    } while arc != last && i < 14
    return i - 1
  }

  /// Ngày, tháng, năm âm lịch và tháng nhuận của một ngày dương lịch.
  static func from(_ dd: Int, _ mm: Int, _ yy: Int) -> (day: Int, month: Int, year: Int, leap: Bool) {
    let dayNumber = jd(dd, mm, yy)
    let k = Int(floor((Double(dayNumber) - 2415021.076998695) / 29.530588853))
    var monthStart = newMoonDay(k + 1)
    if monthStart > dayNumber { monthStart = newMoonDay(k) }
    var a11 = month11(yy), b11 = a11
    var year: Int
    if a11 >= monthStart {
      year = yy
      a11 = month11(yy - 1)
    } else {
      year = yy + 1
      b11 = month11(yy + 1)
    }
    let day = dayNumber - monthStart + 1
    let diff = Int(floor(Double(monthStart - a11) / 29))
    var leap = false
    var month = diff + 11
    if b11 - a11 > 365 {
      let lm = leapOffset(a11)
      if diff >= lm {
        month = diff + 10
        if diff == lm { leap = true }
      }
    }
    if month > 12 { month -= 12 }
    if month >= 11 && diff < 4 { year -= 1 }
    return (day, month, year, leap)
  }
}
