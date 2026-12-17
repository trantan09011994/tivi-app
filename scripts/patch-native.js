// Sửa vài chỗ trong mã iOS của thư viện. Thư viện đổi mã thì dừng lại báo, không vá ẩu.
const fs = require('fs');
function patch(pkg, file, pairs) {
  const f = require.resolve(`${pkg}/package.json`).replace('package.json', `ios/${file}`);
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (const [a, b] of pairs) {
    if (s.includes(b)) continue;
    if (s.split(a).length !== 2) throw new Error(`${pkg} đã đổi mã nguồn, xem lại scripts/patch-native.js (${file})`);
    s = s.replace(a, () => b);
  }
  fs.writeFileSync(f, s);
}

// Cửa sổ nhỏ: expo-video báo với iOS là không khôi phục được giao diện nên hình tắt ngang thay vì bay về khung.
// Trình phát của app vẫn nằm trên màn hình, báo true để iOS chạy đúng hoạt cảnh thu về.
patch('expo-video', 'OrientationAVPlayerViewController.swift', [
  ['    } else {\n      completionHandler(false)\n    }', '    } else {\n      completionHandler(playerViewController.view.window != nil)\n    }'],
]);

// Xoay: app luôn khóa rõ một hướng (xem src/turn.ts). Đang đứng đúng hướng thì không bắt iOS xoay lại,
// và bỏ cách ép hướng cũ của iOS 15 vốn để lại hướng ngang giả trong máy.
patch('expo-screen-orientation', 'ScreenOrientationRegistry.swift', [
  [
    '      let windowScene = SceneGeometry.windowScene(for: self.rootViewController?.view)\n',
    `      let actual = SceneGeometry.interfaceOrientation(for: self.rootViewController?.view)
      self.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
      if actual != .unknown && orientationMask.contains(actual) {
        if self.currentScreenOrientation != actual {
          self.screenOrientationDidChange(actual)
        }
        return
      }

      let windowScene = SceneGeometry.windowScene(for: self.rootViewController?.view)
`,
  ],
  [
    `      self.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
      UIDevice.current.setValue(newOrientation.rawValue, forKey: "orientation")
      UIViewController.attemptRotationToDeviceOrientation()
`,
    '      // xt: không ép hướng kiểu iOS 15\n',
  ],
]);
// Báo cho app khi người dùng xoay máy thật. Đang bật khóa dọc thì iOS không gửi tin này nên app đứng yên.
// Ra ngoài app vẫn giữ hướng đã khóa, bản gốc thả ra làm màn hình xoay lung tung lúc quay lại.
patch('expo-screen-orientation', 'ScreenOrientationModule.swift', [
  ['    Events(ScreenOrientationModule.didUpdateDimensionsEvent)\n', '    Events(ScreenOrientationModule.didUpdateDimensionsEvent, "xtTurn")\n'],
  [
    '    OnCreate {\n      screenOrientationRegistry.registerController(self)\n',
    `    OnCreate {
      screenOrientationRegistry.registerController(self)
      NotificationCenter.default.addObserver(forName: UIDevice.orientationDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
        let held = UIDevice.current.orientation
        if held == .portrait || held.isLandscape {
          self?.sendEvent("xtTurn", ["wide": held.isLandscape])
        }
      }
`,
  ],
  ['    OnAppEntersForeground {\n      screenOrientationRegistry.registerController(self)\n', '    OnAppEntersForeground {\n      // xt: vẫn đang đăng ký\n'],
  ['    OnAppEntersBackground {\n      screenOrientationRegistry.unregisterController(self)\n    }\n', '    OnAppEntersBackground {\n      // xt: giữ nguyên khóa hướng\n    }\n'],
]);

// Thanh vuốt thoát ở cạnh dưới: xem ngang thì để iOS tự ẩn, cầm dọc thì hiện như thường.
patch('expo-screen-orientation', 'ScreenOrientationViewController.swift', [
  [
    '  override var supportedInterfaceOrientations: UIInterfaceOrientationMask {\n',
    `  private var isWide = false
  override var prefersHomeIndicatorAutoHidden: Bool {
    return isWide
  }

  override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
`,
  ],
  [
    '    super.viewWillTransition(to: size, with: coordinator)\n',
    `    super.viewWillTransition(to: size, with: coordinator)
    isWide = size.width > size.height
    setNeedsUpdateOfHomeIndicatorAutoHidden()
`,
  ],
]);

// Phim màn ảnh rộng (2.7): đọc một khung hình đang phát, đo dải đen trên/dưới để app biết mà hiện nút phóng to.
// Chỉ đo nửa giữa chiều ngang để logo kênh và đồng hồ nằm trên dải đen không làm sai.
patch('expo-video', 'VideoModule.swift', [
  [
    '      Property("playing") { player -> Bool in\n',
    `      Function("xtBars") { (player: VideoPlayer) -> Double in
        guard let item = player.ref.currentItem else { return -1 }
        guard let out = item.outputs.compactMap({ $0 as? AVPlayerItemVideoOutput }).first else {
          item.add(AVPlayerItemVideoOutput(pixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]))
          return -1
        }
        let t = out.itemTime(forHostTime: CACurrentMediaTime())
        guard let buf = out.copyPixelBuffer(forItemTime: t, itemTimeForDisplay: nil) else { return -1 }
        CVPixelBufferLockBaseAddress(buf, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buf, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buf) else { return -1 }
        let w = CVPixelBufferGetWidth(buf), h = CVPixelBufferGetHeight(buf), rb = CVPixelBufferGetBytesPerRow(buf)
        if w < 64 || h < 64 { return -1 }
        let px = base.assumingMemoryBound(to: UInt8.self)
        func dark(_ y: Int) -> Bool {
          var n = 0, all = 0, x = w / 4
          let step = max(1, w / 96)
          while x < w * 3 / 4 {
            let o = y * rb + x * 4
            if Int(px[o]) + 2 * Int(px[o + 1]) + Int(px[o + 2]) < 4 * 26 { n += 1 }
            all += 1
            x += step
          }
          return n * 100 >= all * 96
        }
        let lim = h / 3
        var top = 0
        while top < lim && dark(top) { top += 1 }
        var bot = 0
        while bot < lim && dark(h - 1 - bot) { bot += 1 }
        if top >= lim || bot >= lim { return -2 }
        // 3.0: lấy dải hẹp hơn: phụ đề hay chữ nằm trên dải đen dưới làm hai dải lệch nhau, trước đây bỏ luôn.
        return Double(min(top, bot)) / Double(h)
      }

      Property("playing") { player -> Bool in
`,
  ],
]);
