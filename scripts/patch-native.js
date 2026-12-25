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

// Tiến độ phim 1.0: chỉ giữ 2 bản vá WebView của Xem Tivi 4.8.4 (kho đăng nhập riêng giữ cookie claude.ai, cửa sổ phụ đăng nhập Google).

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
