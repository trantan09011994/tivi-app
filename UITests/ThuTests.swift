import XCTest

// Chụp hình từng bước cho 2 cách xếp. Hình ghi thẳng vào thư mục trên máy Mac (máy ảo dùng chung ổ).
final class ThuTests: XCTestCase {
  let dir = ProcessInfo.processInfo.environment["SHOT_DIR"] ?? "/tmp/shots"
  func chup(_ app: XCUIApplication, _ ten: String) {
    sleep(1)
    let png = XCUIScreen.main.screenshot().pngRepresentation
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    try? png.write(to: URL(fileURLWithPath: "\(dir)/\(ten).png"))
    // vị trí nút GỬI so với bàn phím
    let kb = app.keyboards.firstMatch
    let kbTop = kb.exists ? kb.frame.minY : -1
    let gui = app.webViews.staticTexts["GỬI"].firstMatch
    let g = gui.exists ? gui.frame.maxY : -1
    let line = "\(ten)\tkbTop=\(kbTop)\tguiDay=\(g)\tche=\(kbTop > 0 && g > kbTop)\n"
    let f = "\(dir)/ketqua.txt"
    if let h = FileHandle(forWritingAtPath: f) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() }
    else { try? line.write(toFile: f, atomically: true, encoding: .utf8) }
  }
  func chay(_ mode: String) {
    let app = XCUIApplication()
    app.launchArguments = [mode]
    app.launch()
    sleep(3)
    chup(app, "\(mode)_0_mo")
    let ta = app.webViews.textViews.firstMatch
    XCTAssertTrue(ta.waitForExistence(timeout: 10))
    ta.tap(); sleep(2)
    chup(app, "\(mode)_1_phim_mo")
    app.webViews.buttons["+1 ảnh"].tap(); chup(app, "\(mode)_2_them1anh")
    app.webViews.buttons["+3 ảnh"].tap(); chup(app, "\(mode)_3_them3anh")
    app.webViews.buttons["nhiều dòng"].tap(); chup(app, "\(mode)_4_nhieudong")
    app.webViews.buttons["bỏ ảnh"].tap(); chup(app, "\(mode)_5_boanh")
    // như chọn ảnh từ thư viện: phím đóng, thêm ảnh, chạm ô nhập lại
    app.webViews.staticTexts["Tin nhắn 30 — nội dung mẫu để khung chat có thể cuộn."].firstMatch.tap(); sleep(1)
    if app.keyboards.count > 0 { app.swipeDown() }
    sleep(1); chup(app, "\(mode)_6_phim_dong")
    app.webViews.buttons["+3 ảnh"].tap(); sleep(1)
    ta.tap(); sleep(2); chup(app, "\(mode)_7_moanh_molai")
    app.terminate()
  }
  func test1Moi() { chay("moi") }
  func test2Cu() { chay("cu") }
}
