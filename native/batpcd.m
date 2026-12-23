// batpcd: phần chờ lệnh Bật PC trên iPhone 6s. Giao thức: bat-pc/GIAO-THUC.md bản 1.
//   batpcd <cau-hinh.json>   chạy chờ lệnh
//   batpcd --mau             in số mẫu để so với bản tham chiếu
// Chỉ nhận ping và wake, chỉ đánh thức đúng MAC đã ghép. Không ghi khóa ra đâu cả.
// Tự thoát khi cấu hình bị xóa (gỡ app, gỡ ghép), bị tắt, hoặc đổi khóa.
#import <Foundation/Foundation.h>
#import <CommonCrypto/CommonCrypto.h>
#import <arpa/inet.h>
#import <dlfcn.h>
#import <fcntl.h>
#import <ifaddrs.h>
#import <net/if.h>
#import <signal.h>
#import <sys/file.h>
#import <sys/socket.h>
#import <sys/stat.h>

static NSString *const TRAM = @"https://ntfy.sh";
static NSString *hex(NSData *d) {
  NSMutableString *s = [NSMutableString string];
  const uint8_t *p = d.bytes;
  for (NSUInteger i = 0; i < d.length; i++) [s appendFormat:@"%02x", p[i]];
  return s;
}
static BOOL isHex(NSString *s, NSUInteger n, BOOL upper) {
  if (![s isKindOfClass:NSString.class] || s.length != n) return NO;
  NSCharacterSet *bad = [NSCharacterSet characterSetWithCharactersInString:upper ? @"0123456789abcdefABCDEF" : @"0123456789abcdef"].invertedSet;
  return [s rangeOfCharacterFromSet:bad].location == NSNotFound;
}
static NSData *unhex(NSString *s) {
  NSMutableData *d = [NSMutableData data];
  for (NSUInteger i = 0; i + 1 < s.length; i += 2) {
    uint8_t b = (uint8_t)strtoul([s substringWithRange:NSMakeRange(i, 2)].UTF8String, NULL, 16);
    [d appendBytes:&b length:1];
  }
  return d;
}
static NSData *mac256(NSData *k, NSString *s) {
  NSData *m = [s dataUsingEncoding:NSUTF8StringEncoding];
  NSMutableData *o = [NSMutableData dataWithLength:CC_SHA256_DIGEST_LENGTH];
  CCHmac(kCCHmacAlgSHA256, k.bytes, k.length, m.bytes, m.length, o.mutableBytes);
  return o;
}
static BOOL same(NSString *a, NSString *b) {
  NSData *x = [a dataUsingEncoding:NSUTF8StringEncoding], *y = [b dataUsingEncoding:NSUTF8StringEncoding];
  if (x.length != y.length) return NO;
  uint8_t d = 0;
  for (NSUInteger i = 0; i < x.length; i++) d |= ((const uint8_t *)x.bytes)[i] ^ ((const uint8_t *)y.bytes)[i];
  return d == 0;
}
static BOOL isInt(id n) {
  return [n isKindOfClass:NSNumber.class] && CFGetTypeID((__bridge CFTypeRef)n) != CFBooleanGetTypeID() && !CFNumberIsFloatType((__bridge CFNumberRef)n);
}
static NSString *sigOf(NSData *ky, NSString *t, NSString *i, long long ts, NSString *x) {
  return hex(mac256(ky, [NSString stringWithFormat:@"1|%@|%@|%lld|%@", t, i, ts, x]));
}

// Pin và nguồn điện, không đọc được thì bỏ qua.
static NSString *power(void) {
  void *h = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_LAZY);
  CFTypeRef (*info)(void) = h ? dlsym(h, "IOPSCopyPowerSourcesInfo") : NULL;
  CFArrayRef (*list)(CFTypeRef) = h ? dlsym(h, "IOPSCopyPowerSourcesList") : NULL;
  CFDictionaryRef (*desc)(CFTypeRef, CFTypeRef) = h ? dlsym(h, "IOPSGetPowerSourceDescription") : NULL;
  if (!info || !list || !desc) return @"";
  CFTypeRef i = info();
  if (!i) return @"";
  NSString *out = @"";
  CFArrayRef l = list(i);
  if (l) {
    if (CFArrayGetCount(l)) {
      NSDictionary *d = (__bridge NSDictionary *)desc(i, CFArrayGetValueAtIndex(l, 0));
      double c = [d[@"Current Capacity"] doubleValue], m = [d[@"Max Capacity"] doubleValue];
      if (m > 0) out = [NSString stringWithFormat:@";bat=%d;chg=%d", (int)lround(c * 100 / m), [d[@"Power Source State"] isEqual:@"AC Power"] ? 1 : 0];
    }
    CFRelease(l);
  }
  CFRelease(i);
  return out;
}

// Đang cắm sạc hay không cũng xin iOS đừng ngủ sâu, để Wi-Fi vẫn nhận lệnh lúc tắt màn hình.
static void stayAwake(void) {
  void *h = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_LAZY);
  int (*f)(CFStringRef, uint32_t, CFStringRef, uint32_t *) = h ? dlsym(h, "IOPMAssertionCreateWithName") : NULL;
  uint32_t a = 0;
  if (f) f(CFSTR("PreventUserIdleSystemSleep"), 255, CFSTR("Cho lenh Bat PC"), &a);
}
// Xin iOS đừng tắt tiến trình này khi máy thiếu bộ nhớ.
static void keepAlive(void) {
  int (*f)(uint32_t, int32_t, uint32_t, void *, size_t) = dlsym(RTLD_DEFAULT, "memorystatus_control");
  if (!f) return;
  struct { int32_t priority; uint64_t user; } p = {18, 0};
  f(16, getpid(), 0, NULL, 0); // không để hệ thống tự hạ mức
  f(2, getpid(), 0, &p, sizeof p);
}

// Phát gói đánh thức qua Wi-Fi (en0). Trả về nil nếu gửi được, "wifi" hoặc "send" nếu không.
static NSString *wol(NSData *mac) {
  struct ifaddrs *all = NULL;
  struct in_addr bc = {0};
  BOOL on = NO;
  if (getifaddrs(&all) == 0) {
    for (struct ifaddrs *i = all; i; i = i->ifa_next)
      if (i->ifa_addr && i->ifa_addr->sa_family == AF_INET && !strcmp(i->ifa_name, "en0") && (i->ifa_flags & IFF_RUNNING)) {
        on = YES;
        if (i->ifa_dstaddr) bc = ((struct sockaddr_in *)i->ifa_dstaddr)->sin_addr;
      }
    freeifaddrs(all);
  }
  if (!on) return @"wifi";
  NSMutableData *b = [NSMutableData data];
  uint8_t ff[6] = {255, 255, 255, 255, 255, 255};
  [b appendBytes:ff length:6];
  for (int i = 0; i < 16; i++) [b appendData:mac];
  int s = socket(AF_INET, SOCK_DGRAM, 0), yes = 1;
  if (s < 0) return @"send";
  unsigned idx = if_nametoindex("en0");
  setsockopt(s, SOL_SOCKET, SO_BROADCAST, &yes, sizeof yes);
  setsockopt(s, IPPROTO_IP, IP_BOUND_IF, &idx, sizeof idx);
  struct in_addr to[2] = {bc, {INADDR_BROADCAST}};
  int ok = 0;
  for (int i = 0; i < 2; i++) {
    if (!to[i].s_addr) continue;
    struct sockaddr_in a = {0};
    a.sin_len = sizeof a;
    a.sin_family = AF_INET;
    a.sin_port = htons(9);
    a.sin_addr = to[i];
    if (sendto(s, b.bytes, b.length, 0, (struct sockaddr *)&a, sizeof a) == (ssize_t)b.length) ok++;
  }
  close(s);
  return ok ? nil : @"send";
}

@interface Cho : NSObject <NSURLSessionDataDelegate>
@end
@implementation Cho {
  NSString *_conf, *_dir, *_lenh, *_bao, *_since, *_say;
  NSData *_raw, *_ky, *_mac;
  NSMutableDictionary *_seen; // id -> [giờ, kết quả]
  NSMutableData *_buf;
  NSURLSession *_net, *_post;
  BOOL _up;
  long long _wake;
  int _wait;
  double _hold;
}
- (BOOL)open:(NSString *)path {
  _conf = path;
  _dir = path.stringByDeletingLastPathComponent;
  _raw = [NSData dataWithContentsOfFile:path];
  NSDictionary *c = _raw ? [NSJSONSerialization JSONObjectWithData:_raw options:0 error:nil] : nil;
  if (![c isKindOfClass:NSDictionary.class] || ![c[@"on"] isKindOfClass:NSNumber.class] || ![c[@"on"] boolValue]) return NO;
  if (!isHex(c[@"k"], 64, YES) || !isHex(c[@"mac"], 12, YES)) return NO;
  NSData *k = unhex(c[@"k"]);
  _mac = unhex(c[@"mac"]);
  _ky = mac256(k, @"batpc1/ky");
  _lenh = [@"x" stringByAppendingString:[hex(mac256(k, @"batpc1/lenh")) substringToIndex:40]];
  _bao = [@"x" stringByAppendingString:[hex(mac256(k, @"batpc1/bao")) substringToIndex:40]];
  _seen = [NSMutableDictionary dictionary];
  NSData *s = [NSData dataWithContentsOfFile:[_dir stringByAppendingPathComponent:@"da-gap.json"]];
  id old = s ? [NSJSONSerialization JSONObjectWithData:s options:0 error:nil] : nil;
  if ([old isKindOfClass:NSDictionary.class]) [_seen addEntriesFromDictionary:old];
  _since = [NSString stringWithFormat:@"%lld", (long long)time(NULL) - 300];
  _say = @"";
  _wait = 1;
  return YES;
}
- (void)write:(id)o to:(NSString *)name {
  NSString *f = [_dir stringByAppendingPathComponent:name];
  NSData *d = [NSJSONSerialization dataWithJSONObject:o options:0 error:nil];
  if ([d writeToFile:f atomically:YES]) chmod(f.fileSystemRepresentation, 0644);
}
- (void)state {
  [self write:@{@"pid": @(getpid()), @"up": @(_up), @"at": @(time(NULL)), @"wake": @(_wake), @"say": _say} to:@"trang-thai.json"];
}
- (void)run {
  NSURLSessionConfiguration *c = NSURLSessionConfiguration.ephemeralSessionConfiguration;
  c.timeoutIntervalForRequest = 120; // 120 giây không có dữ liệu thì coi như rớt
  c.timeoutIntervalForResource = 7 * 86400;
  c.HTTPAdditionalHeaders = @{@"User-Agent": @"curl/8"};
  _net = [NSURLSession sessionWithConfiguration:c delegate:self delegateQueue:NSOperationQueue.mainQueue];
  NSURLSessionConfiguration *p = NSURLSessionConfiguration.ephemeralSessionConfiguration;
  p.timeoutIntervalForRequest = 15;
  p.HTTPAdditionalHeaders = @{@"User-Agent": @"curl/8"};
  _post = [NSURLSession sessionWithConfiguration:p delegate:nil delegateQueue:NSOperationQueue.mainQueue];
  // Cấu hình bị xóa, bị tắt hay đổi khóa thì thoát; app tự mở bản mới.
  [NSTimer scheduledTimerWithTimeInterval:3 repeats:YES block:^(NSTimer *t) {
    if (![[NSData dataWithContentsOfFile:self->_conf] isEqualToData:self->_raw]) {
      unlink([self->_dir stringByAppendingPathComponent:@"trang-thai.json"].fileSystemRepresentation);
      exit(0);
    }
  }];
  [self state];
  [self link];
}
- (void)link {
  _buf = [NSMutableData data];
  [[_net dataTaskWithURL:[NSURL URLWithString:[NSString stringWithFormat:@"%@/%@/json?since=%@", TRAM, _lenh, _since]]] resume];
}
- (void)URLSession:(NSURLSession *)s dataTask:(NSURLSessionDataTask *)t didReceiveResponse:(NSURLResponse *)r completionHandler:(void (^)(NSURLSessionResponseDisposition))go {
  NSHTTPURLResponse *h = (NSHTTPURLResponse *)r;
  _hold = 0;
  if (h.statusCode == 429) _hold = MAX(1, [([h valueForHTTPHeaderField:@"Retry-After"] ?: @"60") doubleValue]);
  if (h.statusCode != 200) _say = [NSString stringWithFormat:@"Trạm tin trả lời %ld", (long)h.statusCode];
  go(h.statusCode == 200 ? NSURLSessionResponseAllow : NSURLSessionResponseCancel);
}
- (void)URLSession:(NSURLSession *)s dataTask:(NSURLSessionDataTask *)t didReceiveData:(NSData *)d {
  _up = YES;
  _wait = 1;
  _say = @"";
  [_buf appendData:d];
  for (;;) {
    NSRange n = [_buf rangeOfData:[NSData dataWithBytes:"\n" length:1] options:0 range:NSMakeRange(0, _buf.length)];
    if (n.location == NSNotFound) break;
    NSData *line = [_buf subdataWithRange:NSMakeRange(0, n.location)];
    [_buf replaceBytesInRange:NSMakeRange(0, n.location + 1) withBytes:NULL length:0];
    [self line:line];
  }
  if (_buf.length > 65536) [t cancel];
  [self state];
}
- (void)URLSession:(NSURLSession *)s task:(NSURLSessionTask *)t didCompleteWithError:(NSError *)e {
  _up = NO;
  if (e && !_hold && !_say.length) _say = [NSString stringWithFormat:@"Mất mạng (%ld)", (long)e.code];
  [self state];
  _wait = MIN(60, _wait * 2);
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(MAX(_hold, _wait) * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [self link]; });
}
- (void)line:(NSData *)d {
  NSDictionary *e = [NSJSONSerialization JSONObjectWithData:d options:0 error:nil];
  if (![e isKindOfClass:NSDictionary.class] || ![e[@"event"] isEqual:@"message"]) return;
  if ([e[@"id"] isKindOfClass:NSString.class] && [e[@"id"] length] < 40 && [e[@"id"] rangeOfCharacterFromSet:NSCharacterSet.alphanumericCharacterSet.invertedSet].location == NSNotFound) _since = e[@"id"];
  if ([e[@"message"] isKindOfClass:NSString.class]) [self order:e[@"message"]];
}
- (void)order:(NSString *)raw {
  NSDictionary *m = [NSJSONSerialization JSONObjectWithData:[raw dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
  if (![m isKindOfClass:NSDictionary.class] || !isInt(m[@"v"]) || [m[@"v"] longLongValue] != 1 || !isInt(m[@"ts"])) return;
  NSString *t = m[@"t"], *i = m[@"id"], *x = m[@"x"], *sig = m[@"sig"];
  if (![t isKindOfClass:NSString.class] || ![x isKindOfClass:NSString.class] || ![sig isKindOfClass:NSString.class] || !isHex(i, 16, NO) || x.length > 200) return;
  if (![t isEqual:@"ping"] && ![t isEqual:@"wake"]) return;
  long long ts = [m[@"ts"] longLongValue], now = time(NULL);
  if (!same(sig, sigOf(_ky, t, i, ts, x))) return;
  if (now - ts > 300 || ts - now > 60) return;
  if ([t isEqual:@"ping"]) return [self tell:@"pong" id:i x:[@"ver=1" stringByAppendingString:power()] left:3];
  NSArray *had = _seen[i];
  NSString *kq = [had isKindOfClass:NSArray.class] && had.count == 2 ? had[1] : nil;
  if (!kq) {
    kq = wol(_mac) ?: @"sent";
    if ([kq isEqual:@"sent"]) {
      _wake = now;
      NSData *mac = _mac;
      for (NSNumber *s in @[@1, @3]) dispatch_after(dispatch_time(DISPATCH_TIME_NOW, s.intValue * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ (void)wol(mac); });
    }
    for (NSString *k in _seen.allKeys) if (![_seen[k] isKindOfClass:NSArray.class] || now - [[_seen[k] firstObject] longLongValue] > 1200) [_seen removeObjectForKey:k];
    _seen[i] = @[@(now), kq];
    [self write:_seen to:@"da-gap.json"];
  }
  BOOL ok = [kq isEqual:@"sent"];
  [self tell:ok ? @"sent" : @"err" id:i x:ok ? @"" : kq left:3];
}
- (void)tell:(NSString *)t id:(NSString *)i x:(NSString *)x left:(int)left {
  long long ts = time(NULL);
  NSMutableURLRequest *r = [NSMutableURLRequest requestWithURL:[NSURL URLWithString:[NSString stringWithFormat:@"%@/%@", TRAM, _bao]]];
  r.HTTPMethod = @"POST";
  r.HTTPBody = [NSJSONSerialization dataWithJSONObject:@{@"v": @1, @"t": t, @"id": i, @"ts": @(ts), @"x": x, @"sig": sigOf(_ky, t, i, ts, x)} options:0 error:nil];
  [[_post dataTaskWithRequest:r completionHandler:^(NSData *d, NSURLResponse *res, NSError *e) {
    NSHTTPURLResponse *h = (NSHTTPURLResponse *)res;
    if ((!e && h.statusCode < 300) || left <= 1) return;
    double w = h.statusCode == 429 ? MAX(1, [([h valueForHTTPHeaderField:@"Retry-After"] ?: @"60") doubleValue]) : 3;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(w * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [self tell:t id:i x:x left:left - 1]; });
  }] resume];
}
@end

int main(int argc, char **argv) {
  @autoreleasepool {
    if (argc < 2) return 2;
    if (!strcmp(argv[1], "--mau")) {
      NSMutableData *k = [NSMutableData data];
      for (uint8_t i = 0; i < 32; i++) [k appendBytes:&i length:1];
      NSData *ky = mac256(k, @"batpc1/ky");
      printf("%s\n%s\n%s\n%s\n%s\n", hex(ky).UTF8String, [@"x" stringByAppendingString:[hex(mac256(k, @"batpc1/lenh")) substringToIndex:40]].UTF8String,
             [@"x" stringByAppendingString:[hex(mac256(k, @"batpc1/bao")) substringToIndex:40]].UTF8String,
             sigOf(ky, @"wake", @"0011223344556677", 1800000000, @"").UTF8String, sigOf(ky, @"pong", @"0011223344556677", 1800000002, @"ver=1;bat=80;chg=1").UTF8String);
      return 0;
    }
    signal(SIGHUP, SIG_IGN);
    signal(SIGPIPE, SIG_IGN);
    setsid();
    int z = open("/dev/null", O_RDWR);
    for (int i = 0; i < 3 && z >= 0; i++) dup2(z, i);
    NSString *path = @(argv[1]);
    // Chỉ chạy một bản: chờ bản cũ thoát tối đa 15 giây.
    int l = open([path.stringByDeletingLastPathComponent stringByAppendingPathComponent:@"khoa.lock"].fileSystemRepresentation, O_CREAT | O_RDWR | O_CLOEXEC, 0644);
    if (l < 0) return 3;
    int n = 0;
    while (flock(l, LOCK_EX | LOCK_NB) != 0) {
      if (++n > 30) return 0;
      usleep(500000);
    }
    Cho *c = [Cho new];
    if (![c open:path]) return 4;
    keepAlive();
    stayAwake();
    [c run];
    [NSRunLoop.mainRunLoop run];
  }
  return 0;
}
