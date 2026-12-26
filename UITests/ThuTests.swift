import XCTest

// Mỗi bản (mã 4.9.4, 4.9.5): chạm ô nhập, chụp và ghi khoảng hở lớn nhất (px CSS) giữa ô nhập và bàn phím lúc phím mở.
final class ThuTests: XCTestCase {
  let dir = ProcessInfo.processInfo.environment["SHOT_DIR"] ?? "/tmp/shots"
  func ghi(_ app: XCUIApplication, _ ten: String) {
    let png = XCUIScreen.main.screenshot().pngRepresentation
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    try? png.write(to: URL(fileURLWithPath: "\(dir)/\(ten).png"))
    let kb = app.keyboards.firstMatch
    let kbTop = kb.exists ? kb.frame.minY : -1
    let gui = app.webViews.staticTexts["SEND"].firstMatch
    let g = gui.exists ? gui.frame.maxY : -1
    let doT = app.webViews.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'GAP'")).firstMatch
    let line = "\(ten)\tkbTop=\(kbTop)\tguiDay=\(g)\tche=\(kbTop > 0 && g > kbTop)\t\(doT.exists ? doT.label : "-")\n"
    let f = "\(dir)/ketqua.txt"
    if let h = FileHandle(forWritingAtPath: f) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() }
    else { try? line.write(toFile: f, atomically: true, encoding: .utf8) }
  }
  func chay(_ ma: String) {
    let app = XCUIApplication()
    app.launchArguments = [ma]
    app.launch()
    sleep(3)
    let ta = app.webViews.textViews.firstMatch
    XCTAssertTrue(ta.waitForExistence(timeout: 10))
    ta.tap(); sleep(3)
    ghi(app, "\(ma)_1_cham_o_nhap")
    let b = app.webViews.buttons["ADD3"].firstMatch
    if b.waitForExistence(timeout: 3) { b.tap() }
    sleep(1); ghi(app, "\(ma)_2_them_anh")
    app.webViews.staticTexts["Message 30 sample text so the chat can scroll."].firstMatch.tap()
    sleep(2); ghi(app, "\(ma)_3_phim_dong")
    ta.tap(); sleep(3); ghi(app, "\(ma)_4_cham_lai")
    app.terminate()
  }
  func test1C494() { chay("c494") }
  func test2C495() { chay("c495") }
}
