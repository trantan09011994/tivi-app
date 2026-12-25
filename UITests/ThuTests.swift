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
    let gui = app.webViews.staticTexts["SEND"].firstMatch
    let g = gui.exists ? gui.frame.maxY : -1
    let line = "\(ten)\tkbTop=\(kbTop)\tguiDay=\(g)\tche=\(kbTop > 0 && g > kbTop)\n"
    let f = "\(dir)/ketqua.txt"
    if let h = FileHandle(forWritingAtPath: f) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() }
    else { try? line.write(toFile: f, atomically: true, encoding: .utf8) }
  }
  func bam(_ app: XCUIApplication, _ t: String) {
    let b = app.webViews.buttons[t].firstMatch
    if b.waitForExistence(timeout: 3) { b.tap() } else { chup(app, "khong_thay_\(t)") }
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
    if app.keyboards.count == 0 { ta.tap(); sleep(2); chup(app, "\(mode)_1b_phim_mo_lan2") }
    bam(app, "ADD1"); chup(app, "\(mode)_2_them1anh")
    bam(app, "ADD3"); chup(app, "\(mode)_3_them3anh")
    bam(app, "LINES"); chup(app, "\(mode)_4_nhieudong")
    bam(app, "CLEAR"); chup(app, "\(mode)_5_boanh")
    // như chọn ảnh từ thư viện: phím đóng, thêm ảnh, chạm ô nhập lại
    let xong = app.toolbars.buttons["Done"]
    if xong.exists { xong.tap() } else { app.webViews.staticTexts["Message 30 sample text so the chat can scroll."].firstMatch.tap() }
    sleep(2); chup(app, "\(mode)_6_phim_dong")
    bam(app, "ADD3"); sleep(1)
    ta.tap(); sleep(2); chup(app, "\(mode)_7_themanh_molai")
    bam(app, "CLEAR"); chup(app, "\(mode)_8_boanh_lan2")
    app.terminate()
  }
  func test1Cu() { chay("cu") }
  func test2Moi() { chay("moi") }
}
