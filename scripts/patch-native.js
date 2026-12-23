// Sửa vài chỗ trong mã iOS của thư viện. Thư viện đổi mã thì dừng lại báo, không vá ẩu.
const fs = require('fs');
function patch(pkg, file, pairs, dir = 'ios') {
  const f = require.resolve(`${pkg}/package.json`).replace('package.json', `${dir}/${file}`);
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (const [a, b] of pairs) {
    if (s.includes(b)) continue;
    if (s.split(a).length !== 2) throw new Error(`${pkg} đã đổi mã nguồn, xem lại scripts/patch-native.js (${file})`);
    s = s.replace(a, () => b);
  }
  fs.writeFileSync(f, s);
}

// Bản 6s dùng Expo 55 (iOS 15.1 trở lên): expo-video 55 không trả lời iOS lúc cửa sổ nhỏ đóng lại nên hình tắt ngang.
// Trình phát vẫn nằm trên màn hình, báo true để hình bay về khung.
patch('expo-video', 'VideoView.swift', [
  [
    '  public func playerViewControllerDidStopPictureInPicture(_ playerViewController: AVPlayerViewController) {\n',
    `  public func playerViewController(
    _ playerViewController: AVPlayerViewController,
    restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void
  ) {
    completionHandler(self.window != nil)
  }

  public func playerViewControllerDidStopPictureInPicture(_ playerViewController: AVPlayerViewController) {
`,
  ],
]);
patch('expo-video', 'OrientationAVPlayerViewController.swift', [
  [
    '  func playerViewControllerDidStopPictureInPicture(_ playerViewController: AVPlayerViewController) {\n',
    `  func playerViewController(
    _ playerViewController: AVPlayerViewController,
    restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void
  ) {
    completionHandler(playerViewController.view.window != nil)
  }

  func playerViewControllerDidStopPictureInPicture(_ playerViewController: AVPlayerViewController) {
`,
  ],
]);

// Xoay: app luôn khóa rõ một hướng (xem src/turn.ts). Đang đứng đúng hướng thì không bắt xoay lại.
// iOS 15 KHÔNG có requestGeometryUpdate, nên giữ nguyên cách xoay cũ của thư viện (setValue "orientation"), đừng bỏ như bản chính.
patch('expo-screen-orientation', 'ScreenOrientationRegistry.swift', [
  [
    '      if #available(iOS 16.0, *) {\n        let windowScene = self.rootViewController?.view.window?.windowScene\n',
    `      let actual = self.rootViewController?.view.window?.windowScene?.interfaceOrientation ?? .unknown
      if actual != .unknown && orientationMask.contains(actual) {
        if #available(iOS 16.0, *) {
          self.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        }
        if self.currentScreenOrientation != actual {
          self.screenOrientationDidChange(actual)
        }
        return
      }

      if #available(iOS 16.0, *) {
        let windowScene = self.rootViewController?.view.window?.windowScene
`,
  ],
  // iOS 15: thư viện luôn xoay về một phía cố định nên cầm nghiêng phía kia thì hình lộn đầu.
  // Xoay đúng phía máy đang nghiêng; chưa nghiêng lần nào thì nút Home nằm bên phải.
  ['  var lastOrientationMask: UIInterfaceOrientationMask\n', '  var lastOrientationMask: UIInterfaceOrientationMask\n  static var xtLand: UIInterfaceOrientation = .landscapeRight\n'],
  [
    '        UIDevice.current.setValue(newOrientation.rawValue, forKey: "orientation")\n',
    `        if newOrientation.isLandscape && orientationMask.contains(.landscape) {
          newOrientation = ScreenOrientationRegistry.xtLand
        }
        UIDevice.current.setValue(newOrientation.rawValue, forKey: "orientation")
`,
  ],
]);
// Báo cho app khi người dùng xoay máy thật; ra ngoài app vẫn giữ hướng đã khóa.
patch('expo-screen-orientation', 'ScreenOrientationModule.swift', [
  ['    Events(ScreenOrientationModule.didUpdateDimensionsEvent)\n', '    Events(ScreenOrientationModule.didUpdateDimensionsEvent, "xtTurn")\n'],
  [
    '    OnCreate {\n      screenOrientationRegistry.registerController(self)\n',
    `    OnCreate {
      screenOrientationRegistry.registerController(self)
      NotificationCenter.default.addObserver(forName: UIDevice.orientationDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
        let held = UIDevice.current.orientation
        // Máy nghiêng trái thì màn hình xoay phải và ngược lại.
        if held.isLandscape {
          ScreenOrientationRegistry.xtLand = held == .landscapeLeft ? .landscapeRight : .landscapeLeft
        }
        if held == .portrait || held.isLandscape {
          self?.sendEvent("xtTurn", ["wide": held.isLandscape])
        }
      }
`,
  ],
  [
    `    OnAppEntersForeground {
      screenOrientationRegistry.registerController(self)

      // Re-apply the last set orientation mask when the app comes to foreground
      if let lastMask = self.lastSetOrientationMask {
        screenOrientationRegistry.setMask(lastMask, forController: self)
      }
    }
`,
    '    OnAppEntersForeground {\n      // xt: vẫn đang đăng ký\n    }\n',
  ],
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

// Bản 6s: thoát app là tắt hẳn tiếng. iOS dừng mọi video của trang (kể cả khung YouTube) lúc app ra nền, mở lại thì cho phát.
// Chỉ chừa trang mà người xem đã tự bấm nút Cửa sổ nhỏ.
patch('react-native-webview', 'RNCWebViewImpl.m', [
  [
    '- (void)dealloc\n{\n  [[NSNotificationCenter defaultCenter] removeObserver:self];\n',
    `- (void)xtLeave
{
  if (@available(iOS 15.0, *)) {
    WKWebView *web = _webView;
    if (web == nil) return;
    __block UIBackgroundTaskIdentifier task = [UIApplication.sharedApplication beginBackgroundTaskWithExpirationHandler:^{
      [UIApplication.sharedApplication endBackgroundTask:task];
      task = UIBackgroundTaskInvalid;
    }];
    [web evaluateJavaScript:@"!!(window.__xtSmall&&window.__xtSmall())" completionHandler:^(id small, NSError *error) {
      BOOL keep = [small isKindOfClass:[NSNumber class]] && [small boolValue];
      if (!keep && UIApplication.sharedApplication.applicationState == UIApplicationStateBackground) {
        [web setAllMediaPlaybackSuspended:YES completionHandler:nil];
      }
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        if (task != UIBackgroundTaskInvalid) {
          [UIApplication.sharedApplication endBackgroundTask:task];
          task = UIBackgroundTaskInvalid;
        }
      });
    }];
  }
}

- (void)xtBack
{
  if (@available(iOS 15.0, *)) {
    [_webView setAllMediaPlaybackSuspended:NO completionHandler:nil];
  }
}

- (void)dealloc
{
  [[NSNotificationCenter defaultCenter] removeObserver:self];
`,
  ],
  [
    '  [[NSNotificationCenter defaultCenter]addObserver:self\n                                          selector:@selector(appDidBecomeActive)\n',
    `  [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(xtLeave) name:UIApplicationDidEnterBackgroundNotification object:nil];
  [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(xtBack) name:UIApplicationWillEnterForegroundNotification object:nil];
  [[NSNotificationCenter defaultCenter]addObserver:self
                                          selector:@selector(appDidBecomeActive)
`,
  ],
], 'apple');
