import XCTest

// Chụp từng bước của bảng Ảnh và ghi kết quả vào ketqua.txt (thư mục SHOT_DIR, máy ảo dùng chung ổ với máy Mac).
final class ThuTests: XCTestCase {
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
  func anh(_ app: XCUIApplication) -> [XCUIElement] {
    // ảnh trong PHPicker (chạy ngoài tiến trình nhưng XCUITest vẫn thấy)
    let q = app.images.allElementsBoundByIndex.filter { $0.isHittable && $0.frame.width > 40 && $0.frame.width < 300 }
    return q
  }
  func test1Nhieu() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO10"].tap()
    sleep(3)
    ghi(app, "1_mo_nua_man", "so anh thay=\(anh(app).count)")
    let a = anh(app)
    if a.count >= 3 { a[0].tap(); sleep(1); a[2].tap(); sleep(1) }
    ghi(app, "2_chon_2", "so anh thay=\(a.count)")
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
    sleep(4)
    ghi(app, "5_sau_them")
  }
  func test2Huy() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO10"].tap()
    sleep(3)
    let a = anh(app)
    if a.count >= 1 { a[0].tap(); sleep(1) }
    let h = app.buttons["bangAnhHuy"]
    if h.exists { h.tap() }
    sleep(2)
    ghi(app, "6_sau_huy")
  }
  func test3VuotXuong() {
    let app = XCUIApplication()
    app.launch()
    app.buttons["MO1"].tap()
    sleep(3)
    ghi(app, "7_mo_mot_anh")
    let a = anh(app)
    if a.count >= 1 { a[1 < a.count ? 1 : 0].tap(); sleep(1) }
    ghi(app, "8_chon_1")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.53)).press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)))
    sleep(2)
    ghi(app, "9_vuot_xuong")
  }
}
