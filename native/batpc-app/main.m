// Bật PC cho iPhone 6s: app nhỏ, tách riêng khỏi Xem Tivi để phần này có lỗi thì tivi vẫn mở được.
// Quét mã trên 15 Pro Max, lưu khóa vào file riêng 0600, rồi mở tiến trình chờ `batpcd`. Giao thức: bat-pc/GIAO-THUC.md bản 1.
// Lúc mở app không tự chạy gì khi chưa ghép. Không in khóa ra màn hình hay nhật ký.
#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>
#import <dlfcn.h>
#import <errno.h>
#import <signal.h>
#import <spawn.h>
#import <sys/stat.h>
#import <sys/sysctl.h>
#ifndef BUILD
#define BUILD "may-nha"
#endif
#ifndef THU
#define THU "0"
#endif

static NSString *folder(void) {
  NSString *d = [NSSearchPathForDirectoriesInDomains(NSApplicationSupportDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"batpc"];
  [NSFileManager.defaultManager createDirectoryAtPath:d withIntermediateDirectories:YES attributes:nil error:nil];
  return d;
}
static NSString *conf(void) { return [folder() stringByAppendingPathComponent:@"cau-hinh.json"]; }
static NSDictionary *load(NSString *name) {
  NSData *d = [NSData dataWithContentsOfFile:[folder() stringByAppendingPathComponent:name]];
  id o = d ? [NSJSONSerialization JSONObjectWithData:d options:0 error:nil] : nil;
  return [o isKindOfClass:NSDictionary.class] ? o : nil;
}
static BOOL store(NSDictionary *o) {
  NSString *tmp = [folder() stringByAppendingPathComponent:@"moi.json"];
  [NSFileManager.defaultManager removeItemAtPath:tmp error:nil];
  NSData *d = [NSJSONSerialization dataWithJSONObject:o options:0 error:nil];
  if (![NSFileManager.defaultManager createFileAtPath:tmp contents:d attributes:@{NSFilePosixPermissions: @0600}]) return NO;
  return rename(tmp.fileSystemRepresentation, conf().fileSystemRepresentation) == 0;
}
static double num(id o) { return [o isKindOfClass:NSNumber.class] ? [o doubleValue] : 0; }
static NSString *str(id o) { return [o isKindOfClass:NSString.class] ? o : @""; }
static double bootTime(void) {
  struct timeval t = {0};
  size_t n = sizeof t;
  return sysctlbyname("kern.boottime", &t, &n, NULL, 0) == 0 ? (double)t.tv_sec : 0;
}
// Tiến trình của root: tín hiệu 0 bị từ chối (EPERM) nghĩa là vẫn đang chạy. Số ghi trước lần khởi động máy gần nhất thì bỏ.
static BOOL alive(NSDictionary *s) {
  pid_t p = (pid_t)num(s[@"pid"]);
  return p > 0 && num(s[@"at"]) > bootTime() && (kill(p, 0) == 0 || errno == EPERM);
}
static int run(BOOL root) {
  NSString *bin = [NSBundle.mainBundle.bundlePath stringByAppendingPathComponent:@"batpcd"];
  posix_spawnattr_t a;
  posix_spawnattr_init(&a);
  if (root) {
    int (*f)(posix_spawnattr_t *, uid_t, uint32_t) = dlsym(RTLD_DEFAULT, "posix_spawnattr_set_persona_np");
    int (*u)(posix_spawnattr_t *, uid_t) = dlsym(RTLD_DEFAULT, "posix_spawnattr_set_persona_uid_np");
    int (*g)(posix_spawnattr_t *, gid_t) = dlsym(RTLD_DEFAULT, "posix_spawnattr_set_persona_gid_np");
    if (!f || !u || !g) return posix_spawnattr_destroy(&a), -2;
    f(&a, 99, 1);
    u(&a, 0);
    g(&a, 0);
  }
  char *argv[] = {strdup(bin.fileSystemRepresentation), strdup(conf().fileSystemRepresentation), NULL};
  pid_t pid = 0;
  int r = posix_spawn(&pid, argv[0], NULL, &a, argv, NULL);
  free(argv[0]);
  free(argv[1]);
  posix_spawnattr_destroy(&a);
  return r;
}
// 0 là gọi được. Quyền root bị chặn thì chạy bằng quyền thường, vẫn phát được gói đánh thức.
static int gErr, gRootErr;
static void start(void) {
  gRootErr = run(YES);
  gErr = gRootErr ? run(NO) : 0;
}
static NSDictionary *readCode(NSString *s) {
  NSURLComponents *c = [NSURLComponents componentsWithString:[s stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet]];
  if (![c.scheme.lowercaseString isEqual:@"xemtivi"] || ![c.host.lowercaseString isEqual:@"batpc"]) return nil;
  NSMutableDictionary *q = [NSMutableDictionary dictionary];
  for (NSURLQueryItem *i in c.queryItems) q[i.name] = i.value ?: @"";
  NSCharacterSet *bad = [NSCharacterSet characterSetWithCharactersInString:@"0123456789abcdefABCDEF"].invertedSet;
  NSString *k = q[@"k"] ?: @"", *m = q[@"mac"] ?: @"";
  if (![q[@"v"] isEqual:@"1"] || k.length != 64 || m.length != 12) return nil;
  if ([k rangeOfCharacterFromSet:bad].location != NSNotFound || [m rangeOfCharacterFromSet:bad].location != NSNotFound) return nil;
  return @{@"k": k.lowercaseString, @"mac": m.uppercaseString};
}

@interface Scan : UIViewController <AVCaptureMetadataOutputObjectsDelegate>
@property(copy) void (^got)(NSString *);
@end
@implementation Scan {
  AVCaptureSession *_s;
  AVCaptureVideoPreviewLayer *_p;
  dispatch_queue_t _q;
  BOOL _done;
}
- (void)viewDidLoad {
  [super viewDidLoad];
  self.view.backgroundColor = UIColor.blackColor;
  _s = [AVCaptureSession new];
  _q = dispatch_queue_create("batpc.scan", DISPATCH_QUEUE_SERIAL);
  _p = [AVCaptureVideoPreviewLayer layerWithSession:_s];
  _p.videoGravity = AVLayerVideoGravityResizeAspectFill;
  [self.view.layer addSublayer:_p];
  UILabel *l = [UILabel new];
  l.text = @"Đưa máy ảnh vào mã trên 15 Pro Max";
  l.textColor = UIColor.whiteColor;
  l.font = [UIFont systemFontOfSize:15 weight:UIFontWeightSemibold];
  l.translatesAutoresizingMaskIntoConstraints = NO;
  [self.view addSubview:l];
  [NSLayoutConstraint activateConstraints:@[
    [l.centerXAnchor constraintEqualToAnchor:self.view.centerXAnchor],
    [l.bottomAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.bottomAnchor constant:-28],
  ]];
  AVCaptureSession *s = _s;
  __weak Scan *me = self;
  dispatch_async(_q, ^{
    AVCaptureDevice *cam = [AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeVideo];
    AVCaptureDeviceInput *in = cam ? [AVCaptureDeviceInput deviceInputWithDevice:cam error:nil] : nil;
    AVCaptureMetadataOutput *out = [AVCaptureMetadataOutput new];
    if (!in || ![s canAddInput:in] || !me) return;
    [s beginConfiguration];
    [s addInput:in];
    if ([s canAddOutput:out]) {
      [s addOutput:out];
      [out setMetadataObjectsDelegate:me queue:dispatch_get_main_queue()];
      if ([out.availableMetadataObjectTypes containsObject:AVMetadataObjectTypeQRCode]) out.metadataObjectTypes = @[AVMetadataObjectTypeQRCode];
    }
    [s commitConfiguration];
    [s startRunning];
  });
}
- (void)viewDidLayoutSubviews {
  [super viewDidLayoutSubviews];
  _p.frame = self.view.bounds;
}
- (void)viewDidDisappear:(BOOL)a {
  [super viewDidDisappear:a];
  AVCaptureSession *s = _s;
  dispatch_async(_q, ^{ [s stopRunning]; });
}
- (void)captureOutput:(AVCaptureOutput *)o didOutputMetadataObjects:(NSArray<__kindof AVMetadataObject *> *)list fromConnection:(AVCaptureConnection *)c {
  AVMetadataObject *m = list.firstObject;
  if (_done || ![m isKindOfClass:AVMetadataMachineReadableCodeObject.class]) return;
  NSString *t = ((AVMetadataMachineReadableCodeObject *)m).stringValue;
  if (!t) return;
  _done = YES;
  [self dismissViewControllerAnimated:YES completion:^{ self.got(t); }];
}
@end

@interface Main : UIViewController
- (void)code:(NSString *)s;
- (void)check;
@end
@implementation Main {
  UILabel *_st, *_sub;
  UISwitch *_sw;
  UIStackView *_row;
  UIButton *_scan, *_again, *_drop;
  NSDate *_since;
}
- (UIButton *)button:(NSString *)t color:(UIColor *)c act:(SEL)a {
  UIButton *b = [UIButton buttonWithType:UIButtonTypeSystem];
  [b setTitle:t forState:UIControlStateNormal];
  [b setTitleColor:UIColor.whiteColor forState:UIControlStateNormal];
  b.titleLabel.font = [UIFont systemFontOfSize:17 weight:UIFontWeightBold];
  b.backgroundColor = c;
  b.layer.cornerRadius = 14;
  [b.heightAnchor constraintEqualToConstant:50].active = YES;
  [b addTarget:self action:a forControlEvents:UIControlEventTouchUpInside];
  return b;
}
- (void)viewDidLoad {
  [super viewDidLoad];
  self.view.backgroundColor = UIColor.blackColor;
  UILabel *h = [UILabel new];
  h.text = @"Bật PC từ xa · thử " THU;
  h.textColor = UIColor.whiteColor;
  h.font = [UIFont systemFontOfSize:26 weight:UIFontWeightHeavy];
  _st = [UILabel new];
  _st.font = [UIFont systemFontOfSize:19 weight:UIFontWeightBold];
  _st.numberOfLines = 0;
  _sub = [UILabel new];
  _sub.font = [UIFont systemFontOfSize:15];
  _sub.textColor = [UIColor colorWithWhite:.62 alpha:1];
  _sub.numberOfLines = 0;
  UILabel *l = [UILabel new];
  l.text = @"Chờ lệnh";
  l.textColor = UIColor.whiteColor;
  l.font = [UIFont systemFontOfSize:17];
  _sw = [UISwitch new];
  [_sw addTarget:self action:@selector(flip) forControlEvents:UIControlEventValueChanged];
  _row = [[UIStackView alloc] initWithArrangedSubviews:@[l, _sw]];
  _row.distribution = UIStackViewDistributionEqualSpacing;
  UIColor *g = [UIColor colorWithWhite:.16 alpha:1];
  _scan = [self button:@"Quét mã ghép" color:[UIColor colorWithRed:.18 green:.42 blue:.31 alpha:1] act:@selector(scan)];
  _again = [self button:@"Mở lại phần chờ" color:g act:@selector(again)];
  _drop = [self button:@"Gỡ ghép" color:g act:@selector(drop)];
  UIStackView *v = [[UIStackView alloc] initWithArrangedSubviews:@[h, _st, _sub, _row, _scan, _again, _drop]];
  v.axis = UILayoutConstraintAxisVertical;
  v.spacing = 16;
  v.translatesAutoresizingMaskIntoConstraints = NO;
  [self.view addSubview:v];
  UILayoutGuide *s = self.view.safeAreaLayoutGuide;
  [NSLayoutConstraint activateConstraints:@[
    [v.topAnchor constraintEqualToAnchor:s.topAnchor constant:28],
    [v.leadingAnchor constraintEqualToAnchor:s.leadingAnchor constant:20],
    [v.trailingAnchor constraintEqualToAnchor:s.trailingAnchor constant:-20],
  ]];
  _since = [NSDate date];
  __weak Main *me = self;
  [NSTimer scheduledTimerWithTimeInterval:1 repeats:YES block:^(NSTimer *t) { [me show]; }];
  [self show];
}
- (void)show {
  NSDictionary *c = load(@"cau-hinh.json"), *s = load(@"trang-thai.json");
  BOOL paired = str(c[@"k"]).length > 0, on = num(c[@"on"]) != 0, live = alive(s);
  BOOL up = live && num(s[@"up"]) != 0 && NSDate.date.timeIntervalSince1970 - num(s[@"at"]) < 240;
  BOOL slow = -_since.timeIntervalSinceNow > 20;
  UIColor *green = [UIColor colorWithRed:.42 green:.77 blue:.61 alpha:1], *red = [UIColor colorWithRed:.9 green:.33 blue:.29 alpha:1], *amber = [UIColor colorWithRed:.85 green:.7 blue:.37 alpha:1];
  if (![NSFileManager.defaultManager fileExistsAtPath:[NSBundle.mainBundle.bundlePath stringByAppendingPathComponent:@"batpcd"]]) {
    _row.hidden = _drop.hidden = _again.hidden = _scan.hidden = YES;
    _st.text = @"Mở được";
    _st.textColor = UIColor.whiteColor;
    _sub.text = @"Bản này chỉ để thử mở app, chưa có phần chờ lệnh.";
    return;
  }
  _row.hidden = _drop.hidden = !paired;
  _again.hidden = !(paired && on && !up && (gErr || slow));
  [_scan setTitle:paired ? @"Quét mã khác" : @"Quét mã ghép" forState:UIControlStateNormal];
  if (_sw.on != on) _sw.on = on;
  if (!paired) {
    _st.text = @"Chưa ghép";
    _st.textColor = UIColor.whiteColor;
    _sub.text = @"Trên 15 Pro Max: mở Xem Tivi, vào Tiến độ phim, bấm Bật PC để hiện mã. Rồi bấm nút dưới đây để quét.";
    return;
  }
  if (!on) _st.text = @"Đang tắt", _st.textColor = UIColor.grayColor;
  else if (up) _st.text = @"Đang chờ lệnh", _st.textColor = green;
  else if (gErr) _st.text = @"iPhone không cho chạy phần chờ", _st.textColor = red;
  else if (slow) _st.text = live ? @"Mất mạng, đang nối lại" : @"Phần chờ chưa chạy", _st.textColor = red;
  else _st.text = @"Đang nối…", _st.textColor = amber;
  NSMutableString *t = [NSMutableString string];
  double w = num(s[@"wake"]);
  if (w > 0) {
    NSDateFormatter *f = [NSDateFormatter new];
    f.dateFormat = @"HH:mm dd/MM";
    [t appendFormat:@"Lần bật gần nhất: %@\n", [f stringFromDate:[NSDate dateWithTimeIntervalSince1970:w]]];
  }
  if (on && !up && str(s[@"say"]).length) [t appendFormat:@"%@\n", s[@"say"]];
  if (on && !up && (gErr || gRootErr)) [t appendFormat:@"Mã lỗi: %d / %d\n", gRootErr, gErr];
  [t appendString:@"Cắm sạc và để 6s nối Wi-Fi nhà. Tắt màn hình hay thoát app vẫn chờ lệnh. Khởi động lại 6s thì mở app này một lần."];
  _sub.text = t;
}
// Đã ghép và đang bật mà phần chờ chưa chạy thì mở. App vừa cập nhật thì đổi cấu hình để bản chờ cũ tự thoát.
- (void)check {
  NSDictionary *c = load(@"cau-hinh.json");
  if (!str(c[@"k"]).length || !num(c[@"on"])) return;
  if (![str(c[@"build"]) isEqual:@BUILD]) return [self on:YES];
  if (!alive(load(@"trang-thai.json"))) [self again];
}
- (void)on:(BOOL)on {
  NSMutableDictionary *c = [load(@"cau-hinh.json") mutableCopy];
  if (!c) return;
  c[@"on"] = @(on);
  c[@"build"] = @BUILD;
  store(c);
  if (on) [self again];
  [self show];
}
- (void)again {
  _since = [NSDate date];
  start();
  [self show];
}
- (void)flip { [self on:_sw.on]; }
- (void)ask:(NSString *)t say:(NSString *)m yes:(NSString *)y act:(void (^)(void))f {
  UIAlertController *a = [UIAlertController alertControllerWithTitle:t message:m preferredStyle:UIAlertControllerStyleAlert];
  [a addAction:[UIAlertAction actionWithTitle:f ? @"Thôi" : @"Đóng" style:UIAlertActionStyleCancel handler:nil]];
  if (f) [a addAction:[UIAlertAction actionWithTitle:y style:UIAlertActionStyleDefault handler:^(UIAlertAction *x) { f(); }]];
  UIViewController *top = self.presentedViewController;
  if (top) [top dismissViewControllerAnimated:NO completion:^{ [self presentViewController:a animated:YES completion:nil]; }];
  else [self presentViewController:a animated:YES completion:nil];
}
- (void)drop {
  [self ask:@"Gỡ ghép?" say:@"6s sẽ không bật được PC nữa cho tới khi quét mã mới." yes:@"Gỡ ghép" act:^{
    [NSFileManager.defaultManager removeItemAtPath:conf() error:nil];
    [self show];
  }];
}
- (void)scan {
  [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL ok) {
    dispatch_async(dispatch_get_main_queue(), ^{
      if (!ok) return [self ask:@"Chưa cho dùng máy ảnh" say:@"Mở Cài đặt, cho Bật PC dùng Máy ảnh. Hoặc quét bằng app Camera của iPhone." yes:nil act:nil];
      Scan *v = [Scan new];
      v.got = ^(NSString *t) { [self code:t]; };
      [self presentViewController:v animated:YES completion:nil];
    });
  }];
}
- (void)code:(NSString *)s {
  NSDictionary *c = readCode(s);
  if (!c) return [self ask:@"Không phải mã ghép" say:@"Mở Xem Tivi trên 15 Pro Max, vào Tiến độ phim, bấm Bật PC rồi quét mã ở đó." yes:nil act:nil];
  NSMutableArray *p = [NSMutableArray array];
  for (int i = 0; i < 12; i += 2) [p addObject:[c[@"mac"] substringWithRange:NSMakeRange(i, 2)]];
  [self ask:@"Ghép với máy này?" say:[NSString stringWithFormat:@"iPhone 6s này sẽ chờ lệnh để bật PC có địa chỉ %@.", [p componentsJoinedByString:@":"]] yes:@"Ghép" act:^{
    if (!store(@{@"v": @1, @"k": c[@"k"], @"mac": c[@"mac"], @"on": @YES, @"build": @BUILD})) return [self ask:@"Chưa ghép được" say:@"Không lưu được mã vào máy. Thử quét lại." yes:nil act:nil];
    [self again];
  }];
}
@end

@interface App : UIResponder <UIApplicationDelegate>
@property(strong, nonatomic) UIWindow *window;
@end
@implementation App {
  Main *_m;
}
- (BOOL)application:(UIApplication *)a didFinishLaunchingWithOptions:(NSDictionary *)o {
  _m = [Main new];
  self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
  self.window.rootViewController = _m;
  [self.window makeKeyAndVisible];
  return YES;
}
- (void)applicationDidBecomeActive:(UIApplication *)a { [_m check]; }
- (BOOL)application:(UIApplication *)a openURL:(NSURL *)u options:(NSDictionary *)o {
  // Mở từ Xem Tivi bằng batpc6s:// thì chỉ hiện app; mã ghép thì hỏi, chờ màn hình lên xong.
  if ([u.scheme.lowercaseString isEqual:@"xemtivi"]) dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC / 2), dispatch_get_main_queue(), ^{ [self->_m code:u.absoluteString]; });
  return YES;
}
@end

int main(int argc, char **argv) {
  signal(SIGCHLD, SIG_IGN); // không giữ xác tiến trình con
  @autoreleasepool {
    return UIApplicationMain(argc, argv, nil, NSStringFromClass(App.class));
  }
}
