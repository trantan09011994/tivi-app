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
        func luma(_ y: Int) -> Int {
          var s = 0, all = 0, x = w / 4
          let step = max(1, w / 96)
          while x < w * 3 / 4 {
            let o = y * rb + x * 4
            s += (Int(px[o]) + 2 * Int(px[o + 1]) + Int(px[o + 2])) / 4
            all += 1
            x += step
          }
          return s / max(1, all)
        }
        let lim = h / 3
        var top = 0
        while top < lim && dark(top) { top += 1 }
        var bot = 0
        while bot < lim && dark(h - 1 - bot) { bot += 1 }
        if top >= lim || bot >= lim { return -2 }
        // 3.1: hàng trên cùng có hình là chắc chắn không có viền (chương trình 16:9, quảng cáo).
        if top * 100 < h * 3 { return 0 }
        // Viền thật là dải đen phẳng cắt ngang thẳng: ngay dưới mép dải phải sáng hẳn lên. Cảnh tối (đêm, trời tối,
        // chuyển cảnh) tối dần không có mép thì báo "không chắc" = -3 - độ cao dải tối (app so với viền đang phóng).
        let band = luma(top / 2), edge = max(luma(min(h - 1, top + 1)), luma(min(h - 1, top + 2)))
        let unsure = -3 - Double(top) / Double(h)
        if edge < 34 || edge < band * 3 + 12 { return unsure }
        // Dải dưới hay bị phụ đề, chữ chạy đè lên nên lấy dải trên; dải dưới chỉ cần có (ít nhất 1/3 dải trên).
        if bot * 3 < top { return unsure }
        return Double(top) / Double(h)
      }

      Property("playing") { player -> Bool in
`,
  ],
]);

// Trình duyệt (3.1): gắn bộ chặn quảng cáo của iPhone (WKContentRuleList) cho đúng WebView của Trình duyệt.
// Trình duyệt đánh dấu bằng applicationNameForUserAgent có chữ "XTNoAds"; trang đài, VTVgo và các phần khác không có dấu này
// nên không bị chặn gì. Luật là các file JSON app ghi vào Documents/xt-block (đổi từ danh sách công khai lúc chạy);
// biên dịch một lần rồi iPhone giữ sẵn theo tên file, lần sau mở tức thì.
patch('react-native-webview', 'RNCWebViewImpl.m', [
  [
    '  if (_applicationNameForUserAgent) {\n    wkWebViewConfig.applicationNameForUserAgent',
    `  // 3.2: Trình duyệt (dấu "XTWeb") có kho dữ liệu riêng (iOS 17+): cookie, đăng nhập của trang web không lẫn với
  // trang đài/VTVgo của phần Tivi; xóa dữ liệu duyệt không làm mất đăng nhập VTVgo. Tab riêng tư vẫn dùng kho tạm.
  if (_applicationNameForUserAgent && [_applicationNameForUserAgent containsString:@"XTWeb"] && !_incognito) {
    if (@available(iOS 17.0, *)) {
      WKWebsiteDataStore *xtStore = [WKWebsiteDataStore dataStoreForIdentifier:[[NSUUID alloc] initWithUUIDString:@"6F1C2B9E-3D4A-4C5B-9E8F-7A6B5C4D3E21"]];
      wkWebViewConfig.websiteDataStore = xtStore;
      // 4.7.1: giữ đăng nhập TV360 như VTVgo. iOS bỏ cookie "phiên" (không ghi hạn) khi tắt hẳn app, nên mỗi lần mở
      // WebView của kho này và mỗi lần app vào nền, cookie phiên của tv360.vn (4.7.2: và claude.ai) được ghi lại với hạn 30 ngày.
      void (^xtKeep)(void) = ^{
        [xtStore.httpCookieStore getAllCookies:^(NSArray<NSHTTPCookie *> *xtAll) {
          for (NSHTTPCookie *xtC in xtAll) {
            if (xtC.expiresDate || !([xtC.domain hasSuffix:@"tv360.vn"] || [xtC.domain hasSuffix:@"claude.ai"])) continue;
            NSMutableDictionary *xtP = [xtC.properties mutableCopy];
            xtP[NSHTTPCookieExpires] = [NSDate dateWithTimeIntervalSinceNow:30 * 86400];
            [xtP removeObjectForKey:NSHTTPCookieDiscard];
            NSHTTPCookie *xtN = [NSHTTPCookie cookieWithProperties:xtP];
            if (xtN) [xtStore.httpCookieStore setCookie:xtN completionHandler:nil];
          }
        }];
      };
      xtKeep();
      static dispatch_once_t xtOnce;
      dispatch_once(&xtOnce, ^{
        [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidEnterBackgroundNotification object:nil queue:[NSOperationQueue mainQueue] usingBlock:^(NSNotification *xtNote) { xtKeep(); }];
      });
    }
  }
  if (_applicationNameForUserAgent && [_applicationNameForUserAgent containsString:@"XTNoAds"]) {
    WKUserContentController *xtUcc = wkWebViewConfig.userContentController;
    NSString *xtDir = [NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"xt-block"];
    NSArray<NSString *> *xtFiles = [[NSFileManager defaultManager] contentsOfDirectoryAtPath:xtDir error:nil] ?: @[];
    // Luật đã nạp giữ trong bộ nhớ: tab mới, tải lại gắn ngay, không chờ (trang không kịp lọt quảng cáo).
    static NSMutableDictionary<NSString *, WKContentRuleList *> *xtCache;
    if (!xtCache) xtCache = [NSMutableDictionary new];
    NSMutableSet<NSString *> *xtIds = [NSMutableSet new];
    // 3.3: ghi kết quả nạp từng gói (<gói>.status: "ok" hoặc lỗi biên dịch) để app biết bộ chặn có chạy thật không;
    // iPhone bỏ cả gói nếu một luật hỏng mà không báo gì, app thấy lỗi thì dựng lại gói bản an toàn.
    void (^xtMark)(NSString *, NSString *) = ^(NSString *xtWho, NSString *xtMsg) {
      [xtMsg writeToFile:[xtDir stringByAppendingPathComponent:[xtWho stringByAppendingString:@".status"]] atomically:YES encoding:NSUTF8StringEncoding error:nil];
    };
    for (NSString *xtFile in xtFiles) {
      if ([xtFile hasSuffix:@".json"]) [xtIds addObject:[xtFile stringByDeletingPathExtension]];
    }
    // Bản cũ (sau khi danh sách cập nhật) thì xóa khỏi kho luật của iPhone cho nhẹ máy.
    [WKContentRuleListStore.defaultStore getAvailableContentRuleListIdentifiers:^(NSArray<NSString *> *xtAll) {
      for (NSString *xtOld in xtAll) {
        if ([xtOld hasPrefix:@"ads-"] && ![xtIds containsObject:xtOld]) {
          [WKContentRuleListStore.defaultStore removeContentRuleListForIdentifier:xtOld completionHandler:^(NSError *xtE) {}];
          dispatch_async(dispatch_get_main_queue(), ^{ [xtCache removeObjectForKey:xtOld]; });
        }
      }
    }];
    for (NSString *xtId in xtIds) {
      NSString *xtPath = [xtDir stringByAppendingPathComponent:[xtId stringByAppendingString:@".json"]];
      WKContentRuleList *xtHave = xtCache[xtId];
      if (xtHave) {
        [xtUcc addContentRuleList:xtHave];
        continue;
      }
      [WKContentRuleListStore.defaultStore lookUpContentRuleListForIdentifier:xtId completionHandler:^(WKContentRuleList *xtList, NSError *xtErr) {
        if (xtList) {
          xtMark(xtId, @"ok");
          dispatch_async(dispatch_get_main_queue(), ^{ xtCache[xtId] = xtList; [xtUcc addContentRuleList:xtList]; });
          return;
        }
        NSString *xtJson = [NSString stringWithContentsOfFile:xtPath encoding:NSUTF8StringEncoding error:nil];
        if (!xtJson) return;
        [WKContentRuleListStore.defaultStore compileContentRuleListForIdentifier:xtId encodedContentRuleList:xtJson completionHandler:^(WKContentRuleList *xtNew, NSError *xtErr2) {
          xtMark(xtId, xtNew ? @"ok" : [@"err " stringByAppendingString:xtErr2.localizedDescription ?: @"?"]);
          if (xtNew) dispatch_async(dispatch_get_main_queue(), ^{ xtCache[xtId] = xtNew; [xtUcc addContentRuleList:xtNew]; });
        }];
      }];
    }
  }
  if (_applicationNameForUserAgent) {
    wkWebViewConfig.applicationNameForUserAgent`,
  ],
  [
    `  if (includeDiskFiles) {
    [dataTypes addObjectsFromArray:@[`,
    `  // 3.2: Trình duyệt xóa cả cookie, nhưng chỉ khi có kho riêng (iOS 17+), để không đụng tới phiên của phần Tivi.
  if (@available(iOS 17.0, *)) {
    if (includeDiskFiles && _applicationNameForUserAgent && [_applicationNameForUserAgent containsString:@"XTWeb"]) [dataTypes addObject:WKWebsiteDataTypeCookies];
  }
  if (includeDiskFiles) {
    [dataTypes addObjectsFromArray:@[`,
  ],
], 'apple');

// 4.4.9: lối tắt nhấn giữ biểu tượng app (expo-quick-actions 6.0.2). Expo 58 chạy app theo "scene": lối tắt bấm lúc app
// TẮT HẲN không còn nằm trong launchOptions (nên `initial` luôn rỗng) mà được gọi qua performActionFor ngay lúc khởi động,
// khi JS chưa kịp nghe, thế là mất: app mở ra màn Tivi thay vì app đã chọn. Ghi lối tắt đó vào initialAction để
// `QuickActions.initial` (đọc lúc JS nạp xong) có giá trị. Lúc app đang chạy sẵn thì vẫn đi đường sự kiện như cũ.
patch('expo-quick-actions', 'AppDelegate.swift', [
  [
    '    NotificationCenter.default.post(name: Notification.Name(onQuickAction), object: shortcutItem)\n',
    '    if initialAction == nil {\n      initialAction = shortcutItem\n    }\n    NotificationCenter.default.post(name: Notification.Name(onQuickAction), object: shortcutItem)\n',
  ],
]);

// 4.7.2: đăng nhập Claude không xong ở bước cuối. Nút "Continue with Google" của claude.ai mở cửa sổ phụ (accounts.google.com)
// rồi trả kết quả về trang mẹ qua window.opener. react-native-webview không có cửa sổ phụ: nạp trang Google đè lên trang mẹ,
// mất trang mẹ nên kết quả không về được. WebView có dấu "XTPop" (thẻ Chat, Đăng nhập Claude) giờ mở cửa sổ phụ thật
// (WKWebView con dùng đúng cấu hình iOS đưa, cùng kho đăng nhập), nằm đè lên trang; trang tự đóng là cửa sổ phụ biến mất.
patch('react-native-webview', 'RNCWebViewImpl.m', [
  [
    '{\n  if (!navigationAction.targetFrame.isMainFrame) {\n    NSURL *url = navigationAction.request.URL;\n',
    `{
  if (!_onOpenWindow && _applicationNameForUserAgent && [_applicationNameForUserAgent containsString:@"XTPop"]) {
    WKWebView *xtPop = [[WKWebView alloc] initWithFrame:webView.bounds configuration:configuration];
    xtPop.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    xtPop.UIDelegate = self;
    xtPop.allowsBackForwardNavigationGestures = YES;
    [webView addSubview:xtPop];
    UIButton *xtX = [UIButton buttonWithType:UIButtonTypeSystem];
    [xtX setTitle:@"Đóng" forState:UIControlStateNormal];
    xtX.titleLabel.font = [UIFont boldSystemFontOfSize:15];
    xtX.tintColor = UIColor.whiteColor;
    xtX.backgroundColor = [UIColor colorWithWhite:0.1 alpha:0.75];
    xtX.layer.cornerRadius = 17;
    xtX.frame = CGRectMake(webView.bounds.size.width - 80, webView.bounds.size.height - 60, 68, 34);
    xtX.autoresizingMask = UIViewAutoresizingFlexibleLeftMargin | UIViewAutoresizingFlexibleTopMargin;
    __weak WKWebView *xtWeak = xtPop;
    [xtX addAction:[UIAction actionWithHandler:^(__kindof UIAction *xtA) { [xtWeak removeFromSuperview]; }] forControlEvents:UIControlEventTouchUpInside];
    [xtPop addSubview:xtX];
    return xtPop;
  }
  if (!navigationAction.targetFrame.isMainFrame) {
    NSURL *url = navigationAction.request.URL;
`,
  ],
  [
    '/**\n * Enables file input on macos',
    `- (void)webViewDidClose:(WKWebView *)webView
{
  if (webView != _webView) [webView removeFromSuperview];
}

/**
 * Enables file input on macos`,
  ],
], 'apple');

// 4.9.5 anh: "mở thẳng như này nhưng nó tràn lên trên, hiện nhỏ vừa ở dưới": thư viện Ảnh gọi kiểu pageSheet (nút + chat Claude)
// mở nửa màn dưới, vuốt lên là lớn. Kiểu khác giữ như cũ.
patch('expo-image-picker', 'ImagePickerModule.swift', [
  [
    '    picker.modalPresentationStyle = context.options.presentationStyle.toPresentationStyle()\n',
    `    picker.modalPresentationStyle = context.options.presentationStyle.toPresentationStyle()
    if #available(iOS 15.0, *), picker.modalPresentationStyle == .pageSheet, let sheet = (picker as? UIViewController)?.sheetPresentationController {
      sheet.detents = [.medium(), .large()]
      sheet.selectedDetentIdentifier = .medium
      sheet.prefersGrabberVisible = true
      sheet.prefersScrollingExpandsWhenScrolledToEdge = false
    }
`,
  ],
]);
