import XCTest

// Chụp từng bước của bảng Ảnh và ghi kết quả vào ketqua.txt (thư mục SHOT_DIR, máy ảo dùng chung ổ với máy Mac).
final class ThuTests: XCTestCase {
  override func setUp() { executionTimeAllowance = 240; continueAfterFailure = true }
  let dir = ProcessInfo.processInfo.environment["SHOT_DIR"] ?? "/tmp/shots"
  func ghi(_ app: XCUIApplication, _ ten: String, _ them: String = "") {
    sleep(1)
    let png = XCUIScreen.main.screenshot().pngRepresentation
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    try? png.write(to: URL(fileURLWithPath: "\(dir)/\(ten).png"))
    let kq = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'KQ'")).firstMatch
    let them2 = app.buttons["bangAnhThem"]
    let huy = app.buttons["bangAnhHuy"]
    let line = "\(ten)\tkq=\(kq.exists ? kq.label : "-")\tthem=\(them2.exists ? "\(them2.label) en=\(them2.isEnabled) y=\(Int(them2.frame.minY))" : "khong")\thuy=\(huy.exists ? "co y=\(Int(huy.frame.minY))" : "khong")\t\(them)\n"
    let f = "\(dir)/ketqua.txt"
    if let h = FileHandle(forWritingAtPath: f) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() }
    else { try? line.write(toFile: f, atomically: true, encoding: .utf8) }
  }
  func cho(_ app: XCUIApplication, _ ten: String) {
    sleep(8)
    ghi(app, "cho_\(ten)")
    let ok = app.buttons["OK"]
    if ok.waitForExistence(timeout: 3) { ok.tap(); sleep(2) }
  }
  // ô ảnh thứ i (hàng 0, cột 0..2) theo vị trí: lưới 3 cột ngay dưới thanh Hủy / Thêm
  func cham(_ app: XCUIApplication, _ cot: Int, _ hang: Int = 0) {
    let them = app.buttons["bangAnhHuy"].frame
    let w = app.frame.width / 3
    let y = them.maxY + 24 + w * (CGFloat(hang) + 0.5)
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: w * (CGFloat(cot) + 0.5), dy: y)).tap()
    sleep(1)
  }
  func anh(_ app: XCUIApplication) -> [XCUIElement] {
    // ảnh trong PHPicker (chạy ngoài tiến trình nhưng XCUITest vẫn thấy)
    let q = app.images.allElementsBoundByIndex.filter { $0.isHittable && $0.frame.width > 40 && $0.frame.width < 300 }
    return q
  }
  func test1Nhieu() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO10"].tap()
    cho(app, "nhieu")
    ghi(app, "1_mo_nua_man")
    sleep(6)
    cham(app, 0); cham(app, 2)
    ghi(app, "2_chon_2")
    // kéo bảng lên cao hết rồi xuống lại
    let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.52))
    start.press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)))
    sleep(2)
    ghi(app, "3_keo_len")
    XCUIDevice.shared.orientation = .landscapeLeft
    sleep(2)
    ghi(app, "4_xoay_ngang")
    XCUIDevice.shared.orientation = .portrait
    sleep(2)
    let t = app.buttons["bangAnhThem"]
    if t.exists { t.tap() }
    _ = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'KQ ' AND NOT label CONTAINS 'dang mo'")).firstMatch.waitForExistence(timeout: 30)
    ghi(app, "5_sau_them")
  }
  func test2Huy() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO10"].tap()
    cho(app, "huy")
    cham(app, 1)
    ghi(app, "6a_chon_truoc_huy")
    let h = app.buttons["bangAnhHuy"]
    if h.exists { h.tap() }
    sleep(2)
    ghi(app, "6_sau_huy")
  }
  func test3VuotXuong() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO1"].tap()
    cho(app, "mot")
    ghi(app, "7_mo_mot_anh")
    cham(app, 0)
    ghi(app, "8_chon_1")
    let t = app.buttons["bangAnhThem"]
    if t.exists && t.isEnabled { t.tap(); _ = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'KQ ' AND NOT label CONTAINS 'dang mo'")).firstMatch.waitForExistence(timeout: 30); ghi(app, "8b_them_mot"); app.buttons["MO1"].tap(); cho(app, "mot2") }
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.53)).press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)))
    sleep(2)
    ghi(app, "9_vuot_xuong")
  }

  // ảnh giữa (thác nước) ở bảng nhiều ảnh: lượt trước ảnh này không đọc được ở bảng một ảnh
  func test4AnhGiua() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO10"].tap()
    cho(app, "giua")
    cham(app, 1)
    cham(app, 0, 1)
    ghi(app, "10_chon_giua")
    let t = app.buttons["bangAnhThem"]
    if t.exists && t.isEnabled { t.tap() }
    _ = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'KQ ' AND NOT label CONTAINS 'dang mo'")).firstMatch.waitForExistence(timeout: 30)
    ghi(app, "11_them_giua")
  }

  // đọc ảnh nhiều lần liền: đếm số lần ra ảnh và thời gian (kq có " | 1.2s")
  func test5Lap() {
    let app = XCUIApplication()
    app.launch()
    for n in 0..<6 {
      app.buttons[n % 2 == 0 ? "MO10" : "MO1"].tap()
      cho(app, "lap\(n)")
      cham(app, n % 3, n % 2)
      if n % 2 == 0 { cham(app, (n + 1) % 3, 1 - n % 2) }
      let t = app.buttons["bangAnhThem"]
      if t.exists && t.isEnabled { t.tap() }
      _ = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'KQ ' AND NOT label CONTAINS 'dang mo'")).firstMatch.waitForExistence(timeout: 45)
      ghi(app, "12_lap\(n)")
    }
  }
}
