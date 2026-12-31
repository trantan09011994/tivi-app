// Tiến trình canh của Camera 6s, chạy quyền root, tách khỏi app để app văng thì vẫn còn.
//  - Giữ pin trong khoảng người dùng chọn (ngắt sạc, sạc lại).
//  - App đang phát mà văng, treo hay bị che lâu thì mở lại.
// Cách gọi:  canh bat    app gọi mỗi lần mở: thay bản cũ, cài hoặc gỡ phần tự chạy sau jailbreak, rồi chạy nền
//            canh vong   vòng canh
//            canh thu    tự kiểm phần tính toán, dùng lúc build
// Nói chuyện với app bằng 3 file trong THU: cai.json (app ghi), nhip (app ghi), canh.json (ở đây ghi). Chỉ nhận số, không nhận lệnh.
#import <Foundation/Foundation.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <unistd.h>
#include <objc/message.h>
#include <signal.h>
#include <spawn.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <sys/wait.h>

extern char **environ;
extern int proc_pidpath(int pid, void *buffer, uint32_t buffersize);

static NSString *const APP = @"com.trantan.camera6s";
static NSString *const NHAN = @"com.trantan.camera6s.canh";
static NSString *const JB_MAY = @"/var/jb/usr/local/libexec/camera6s-canh";
static NSString *const JB_CAI = @"/var/jb/Library/LaunchDaemons/com.trantan.camera6s.canh.plist";
static NSString *const JB_LENH = @"/var/jb/usr/bin/launchctl";
/// Tăng mỗi khi sửa file này, app so số này để biết phải thay bản đang chạy.
#define BAN 1
static NSString *THU;

static NSString *duong(NSString *f) { return [THU stringByAppendingPathComponent:f]; }
static double gio(void) { return [NSDate date].timeIntervalSince1970; }
static NSDictionary *docJson(NSString *f) {
    NSData *d = [NSData dataWithContentsOfFile:duong(f)];
    id o = d ? [NSJSONSerialization JSONObjectWithData:d options:0 error:nil] : nil;
    return [o isKindOfClass:NSDictionary.class] ? o : @{};
}
static int so(NSDictionary *o, NSString *k, int khong) { id v = o[k]; return [v isKindOfClass:NSNumber.class] ? [v intValue] : khong; }

// MARK: Phần tính toán, không đụng tới máy

/// Có nên ngắt sạc không. Giữa hai mức thì giữ nguyên việc đang làm, để không bật tắt liên tục. Pin quá thấp thì luôn cho sạc.
static BOOL nenNgat(int pin, int thap, int cao, BOOL dangNgat) {
    if (cao <= 0 || cao >= 100 || pin <= 20) return NO;
    if (pin >= cao) return YES;
    if (pin <= thap) return NO;
    return dangNgat;
}

typedef enum { YEN = 0, VANG, TREO, BI_CHE, YEU_CAU } LyDo;
/// App có cần mở lại không. im: số giây từ nhịp cuối, truoc: app đang ở trước màn, xin: app tự xin khởi động lại.
static LyDo xetApp(BOOL conSong, BOOL truoc, BOOL xin, double im) {
    if (!conSong) return xin ? YEU_CAU : VANG;
    if (truoc) return im > 60 ? TREO : YEN;
    return im > 180 ? BI_CHE : YEN;
}
/// Mở không được thì chờ lâu dần, khỏi làm máy nóng.
static double choLan(int lan) { static const double c[] = {0, 25, 60, 120, 300, 600}; return c[lan < 0 ? 0 : lan > 5 ? 5 : lan]; }

static int tuKiem(void) {
    int hong = 0;
#define K(x) do { if (!(x)) { hong++; fprintf(stderr, "SAI: %s\n", #x); } } while (0)
    K(nenNgat(70, 60, 70, NO)); K(nenNgat(65, 60, 70, YES)); K(!nenNgat(65, 60, 70, NO)); K(!nenNgat(60, 60, 70, YES));
    K(!nenNgat(100, 0, 100, NO)); K(!nenNgat(15, 60, 70, YES)); K(nenNgat(100, 60, 70, NO));
    K(xetApp(NO, YES, NO, 3) == VANG); K(xetApp(NO, YES, YES, 3) == YEU_CAU); K(xetApp(YES, YES, NO, 20) == YEN);
    K(xetApp(YES, YES, NO, 61) == TREO); K(xetApp(YES, NO, NO, 100) == YEN); K(xetApp(YES, NO, NO, 200) == BI_CHE);
    K(choLan(0) == 0); K(choLan(1) == 25); K(choLan(99) == 600);
    printf(hong ? "canh: %d chỗ sai\n" : "canh: đạt\n", hong);
    return hong ? 1 : 0;
}

// MARK: Pin

typedef uint32_t Cong;
static CFMutableDictionaryRef (*ioKhop)(const char *);
static Cong (*ioTim)(Cong, CFDictionaryRef);
static int (*ioDoc)(Cong, CFMutableDictionaryRef *, CFAllocatorRef, uint32_t);
static int (*ioGhi)(Cong, CFTypeRef);
static Cong nguon;

static void moPin(void) {
    void *h = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_LAZY);
    if (!h) return;
    ioKhop = dlsym(h, "IOServiceMatching"); ioTim = dlsym(h, "IOServiceGetMatchingService");
    ioDoc = dlsym(h, "IORegistryEntryCreateCFProperties"); ioGhi = dlsym(h, "IORegistryEntrySetCFProperties");
    if (ioKhop && ioTim && ioDoc && ioGhi) nguon = ioTim(0, ioKhop("IOPMPowerSource"));
}
static NSDictionary *docPin(void) {
    CFMutableDictionaryRef p = NULL;
    if (!nguon || ioDoc(nguon, &p, NULL, 0) != 0 || !p) return nil;
    return CFBridgingRelease(p);
}
/// Ba cách ngắt, thử từ nhẹ tới mạnh. Cách 3 cắt cả nguồn vào nên máy chạy bằng pin tới mức dưới.
static BOOL datSac(BOOL ngat, int cach) {
    if (!nguon) return NO;
    NSDictionary *o = !ngat ? @{@"IsCharging": @YES, @"PredictiveChargingInhibit": @NO, @"ExternalConnected": @YES}
        : cach == 1 ? @{@"IsCharging": @YES, @"PredictiveChargingInhibit": @YES}
        : cach == 2 ? @{@"IsCharging": @NO, @"PredictiveChargingInhibit": @NO}
        : @{@"ExternalConnected": @NO};
    return ioGhi(nguon, (__bridge CFTypeRef)o) == 0;
}

static BOOL dangNgat, daNhac;
static int cachNgat = 1, hongPin;
static double lucNgat, lucHong;
static NSString *trangPin = @"tat";

static void xetPin(NSDictionary *cai) {
    static int thapCu = -1, caoCu = -1;
    int thap = so(cai, @"thap", 0), cao = so(cai, @"cao", 100);
    if (thap != thapCu || cao != caoCu) { thapCu = thap; caoCu = cao; hongPin = 0; cachNgat = 1; if (dangNgat) { datSac(NO, 0); dangNgat = NO; } }
    NSDictionary *p = docPin();
    if (!p || !p[@"CurrentCapacity"]) { trangPin = @"khongdoc"; return; }
    int toiDa = so(p, @"MaxCapacity", 100), pin = so(p, @"CurrentCapacity", 0);
    if (toiDa > 0 && toiDa != 100) pin = (int)lround(pin * 100.0 / toiDa);
    int dong = so(p, @"InstantAmperage", so(p, @"Amperage", 0));
    BOOL cam = so(p, @"ExternalConnected", 0) || (dangNgat && cachNgat == 3);
    if (hongPin && gio() - lucHong > 6 * 3600) { hongPin = 0; cachNgat = 1; } // pin nóng có khi tạm không nghe lệnh, 6 giờ sau thử lại
    BOOL muon = !hongPin && nenNgat(pin, thap, cao, dangNgat);
    if (muon && !cam && !dangNgat) muon = NO; // không cắm sạc thì chưa có gì để ngắt

    if (muon && !dangNgat) {
        dangNgat = YES; daNhac = NO; lucNgat = gio();
        while (!datSac(YES, cachNgat) && cachNgat < 4) cachNgat++;
    } else if (!muon && dangNgat) {
        dangNgat = NO; datSac(NO, 0);
    } else if (muon && gio() - lucNgat > 90 && dong <= 80) {
        daNhac = NO;
    } else if (muon && gio() - lucNgat > 90 && !daNhac) {
        daNhac = YES; lucNgat = gio(); datSac(YES, cachNgat); // có khi iOS tự bật sạc lại, nhắc lệnh một lần
    } else if (muon && gio() - lucNgat > 90) {
        // Nhắc rồi mà dòng vẫn vào pin: cách này không ăn, đổi cách mạnh hơn.
        daNhac = NO;
        datSac(NO, 0); cachNgat++; lucNgat = gio();
        while (cachNgat < 4 && !datSac(YES, cachNgat)) cachNgat++;
    }
    if (cachNgat > 3) { hongPin = 1; lucHong = gio(); cachNgat = 1; dangNgat = NO; datSac(NO, 0); }
    trangPin = cao >= 100 || cao <= 0 ? @"tat" : hongPin ? @"hong" : !cam ? @"rut" : !dangNgat ? @"sac" : gio() - lucNgat < 90 ? @"dangngat" : @"giu";
}

// MARK: App

static int soLan, lanThu, pidDem;
static double lucMoLai, lucThu;
static LyDo lyDoCuoi;

static BOOL laApp(int pid) {
    if (pid <= 1 || (kill(pid, 0) != 0 && errno == ESRCH)) return NO;
    char d[4096] = {0};
    return proc_pidpath(pid, d, sizeof d) > 0 && strstr(d, "/Camera6s.app/Camera6s") != NULL;
}

static void moApp(int lan) {
    // Lần lẻ xin mở kèm mở khóa màn (chỉ được khi máy không đặt mật mã), lần chẵn dùng đường thường.
    dlopen("/System/Library/PrivateFrameworks/FrontBoardServices.framework/FrontBoardServices", RTLD_LAZY);
    dlopen("/System/Library/Frameworks/CoreServices.framework/CoreServices", RTLD_LAZY);
    Class f = NSClassFromString(@"FBSSystemService");
    SEL chung = NSSelectorFromString(@"sharedService"), mo = NSSelectorFromString(@"openApplication:options:withResult:");
    id s = [f respondsToSelector:chung] ? ((id(*)(id, SEL))objc_msgSend)(f, chung) : nil;
    if (lan % 2 && [s respondsToSelector:mo]) {
        void (^xong)(NSError *) = ^(NSError *e) { if (e) NSLog(@"canh: mở app lỗi %@", e); };
        ((void(*)(id, SEL, id, id, id))objc_msgSend)(s, mo, APP, @{@"__UnlockDevice": @YES, @"__PromptUnlockDevice": @YES}, xong);
        return;
    }
    Class w = NSClassFromString(@"LSApplicationWorkspace");
    id k = w ? ((id(*)(id, SEL))objc_msgSend)(w, NSSelectorFromString(@"defaultWorkspace")) : nil;
    SEL m = NSSelectorFromString(@"openApplicationWithBundleID:");
    if ([k respondsToSelector:m]) ((BOOL(*)(id, SEL, id))objc_msgSend)(k, m, APP);
}

static void xetUngDung(NSDictionary *cai) {
    if (!so(cai, @"canh", 0) || !so(cai, @"phat", 0)) { lanThu = 0; return; }
    NSString *n = [NSString stringWithContentsOfFile:duong(@"nhip") encoding:NSUTF8StringEncoding error:nil];
    int pid = 0, truoc = 0, xin = 0; double luc = 0;
    if (!n || sscanf(n.UTF8String, "%d %lf %d %d", &pid, &luc, &truoc, &xin) != 4) return;
    LyDo l = xetApp(laApp(pid), truoc, xin, gio() - luc);
    if (l == YEN) { if (truoc && gio() - lucThu > 120) lanThu = 0; return; } // chạy ổn 2 phút mới coi là khỏe
    if (gio() - lucThu < choLan(lanThu)) return;
    if (l == TREO) { kill(pid, SIGKILL); usleep(800000); }
    if (pid != pidDem) { // một sự cố chỉ ghi một lần, dù phải thử mở vài lượt
        pidDem = pid;
        lucMoLai = gio(); lyDoCuoi = l;
        if (l == VANG || l == TREO) soLan++;
    }
    lanThu++; lucThu = gio();
    moApp(lanThu);
}

static BOOL tungThay;
/// Người dùng đã xóa app thì trả sạc về bình thường và tự gỡ.
static BOOL daXoaApp(void) {
    dlopen("/System/Library/Frameworks/CoreServices.framework/CoreServices", RTLD_LAZY);
    Class w = NSClassFromString(@"LSApplicationWorkspace");
    id k = w ? ((id(*)(id, SEL))objc_msgSend)(w, NSSelectorFromString(@"defaultWorkspace")) : nil;
    SEL m = NSSelectorFromString(@"applicationIsInstalled:");
    if (![k respondsToSelector:m]) return NO;
    BOOL co = ((BOOL(*)(id, SEL, id))objc_msgSend)(k, m, APP);
    tungThay |= co; // chỉ tin câu "không có app" khi hệ thống từng trả lời là có
    return tungThay && !co;
}

// MARK: Chạy nền

static int chay(NSArray<NSString *> *a, BOOL tach) {
    char *c[12] = {0};
    for (NSUInteger i = 0; i < a.count && i < 11; i++) c[i] = (char *)a[i].UTF8String;
    posix_spawnattr_t t; posix_spawnattr_init(&t);
    if (tach) posix_spawnattr_setflags(&t, POSIX_SPAWN_SETSID | POSIX_SPAWN_CLOEXEC_DEFAULT);
    pid_t p = 0;
    int r = posix_spawn(&p, c[0], NULL, &t, c, environ);
    posix_spawnattr_destroy(&t);
    if (r || tach) return r;
    int s = 0; while (waitpid(p, &s, 0) < 0 && errno == EINTR) {}
    return WIFEXITED(s) ? WEXITSTATUS(s) : -1;
}

static void goJb(void) {
    NSFileManager *f = NSFileManager.defaultManager;
    if (![f fileExistsAtPath:JB_CAI]) return;
    chay(@[JB_LENH, @"bootout", [@"system/" stringByAppendingString:NHAN]], NO);
    [f removeItemAtPath:JB_CAI error:nil]; [f removeItemAtPath:JB_MAY error:nil];
}

static BOOL caiJb(NSString *toi) {
    NSFileManager *f = NSFileManager.defaultManager;
    if (![f isExecutableFileAtPath:JB_LENH]) return NO;
    goJb();
    NSDictionary *q = @{NSFilePosixPermissions: @0755, NSFileOwnerAccountID: @0, NSFileGroupOwnerAccountID: @0};
    [f createDirectoryAtPath:JB_MAY.stringByDeletingLastPathComponent withIntermediateDirectories:YES attributes:q error:nil];
    [f createDirectoryAtPath:JB_CAI.stringByDeletingLastPathComponent withIntermediateDirectories:YES attributes:q error:nil];
    if (![f copyItemAtPath:toi toPath:JB_MAY error:nil]) return NO;
    [f setAttributes:q ofItemAtPath:JB_MAY error:nil];
    NSDictionary *c = @{@"Label": NHAN, @"ProgramArguments": @[JB_MAY, @"vong"], @"RunAtLoad": @YES,
                        @"KeepAlive": @{@"SuccessfulExit": @NO}, @"ThrottleInterval": @30, @"ProcessType": @"Background"};
    if (![c writeToFile:JB_CAI atomically:YES]) return NO;
    [f setAttributes:@{NSFilePosixPermissions: @0644, NSFileOwnerAccountID: @0, NSFileGroupOwnerAccountID: @0} ofItemAtPath:JB_CAI error:nil];
    if (chay(@[JB_LENH, @"bootstrap", @"system", JB_CAI], NO) != 0) { goJb(); return NO; }
    return YES;
}

static void dungCu(void) {
    int p = [[NSString stringWithContentsOfFile:duong(@"pid") encoding:NSUTF8StringEncoding error:nil] intValue];
    char d[4096] = {0};
    if (p > 1 && p != getpid() && proc_pidpath(p, d, sizeof d) > 0 && (strstr(d, "/Camera6s.app/canh") || strstr(d, "camera6s-canh"))) {
        kill(p, SIGTERM);
        for (int i = 0; i < 30 && kill(p, 0) == 0; i++) usleep(100000);
        if (kill(p, 0) == 0) kill(p, SIGKILL);
    }
}

static int batLen(NSString *toi) {
    BOOL jb = so(docJson(@"cai.json"), @"jb", 1);
    goJb(); dungCu();
    if (jb && caiJb(toi)) { // chờ xem bản chạy từ jailbreak có sống thật không, không thì dùng cách thường
        double tu = gio();
        for (int i = 0; i < 40; i++) { usleep(200000); if ([docJson(@"canh.json")[@"luc"] doubleValue] > tu) return 0; }
        goJb(); dungCu();
    }
    return chay(@[toi, @"vong"], YES);
}

static volatile sig_atomic_t phaiDung;
static void nghe(int s) { phaiDung = 1; }

static int vong(BOOL tuJb) {
    int k = open(duong(@"khoa").fileSystemRepresentation, O_CREAT | O_RDWR | O_CLOEXEC | O_NOFOLLOW, 0644);
    if (k < 0 || flock(k, LOCK_EX | LOCK_NB) != 0) return 3; // đã có một bản đang canh
    [[NSString stringWithFormat:@"%d", getpid()] writeToFile:duong(@"pid") atomically:YES encoding:NSUTF8StringEncoding error:nil];
    signal(SIGTERM, nghe); signal(SIGINT, nghe); signal(SIGHUP, SIG_IGN); signal(SIGPIPE, SIG_IGN);
    NSDictionary *cu = docJson(@"canh.json");
    soLan = so(cu, @"soLan", 0); lucMoLai = [cu[@"lucMoLai"] doubleValue]; lyDoCuoi = (LyDo)so(cu, @"lyDo", 0);
    lanThu = so(cu, @"lanThu", 0); lucThu = [cu[@"lucThu"] doubleValue]; pidDem = so(cu, @"pidDem", 0); tungThay = so(cu, @"thay", 0);
    moPin(); datSac(NO, 0);
    int thieu = 0;
    for (long i = 0; !phaiDung; i++) {
        @autoreleasepool {
            NSDictionary *cai = docJson(@"cai.json");
            if (i % 3 == 0) xetPin(cai);
            xetUngDung(cai);
            if (i % 30 == 29) { thieu = daXoaApp() ? thieu + 1 : 0; if (thieu >= 3) { datSac(NO, 0); goJb(); return 0; } }
            NSDictionary *o = @{@"luc": @(gio()), @"pin": trangPin, @"cach": @(cachNgat), @"soLan": @(soLan), @"lucMoLai": @(lucMoLai), @"lyDo": @(lyDoCuoi), @"jb": @(tuJb),
                                @"ban": @(BAN), @"lanThu": @(lanThu), @"lucThu": @(lucThu), @"pidDem": @(pidDem), @"thay": @(tungThay)};
            [[NSJSONSerialization dataWithJSONObject:o options:0 error:nil] writeToFile:duong(@"canh.json") atomically:YES];
            chmod(duong(@"canh.json").fileSystemRepresentation, 0644);
        }
        for (int j = 0; j < 10 && !phaiDung; j++) sleep(1);
    }
    datSac(NO, 0); // tắt đi thì luôn trả sạc về bình thường
    return 0;
}

int main(int n, char **a) {
    @autoreleasepool {
        if (n > 1 && !strcmp(a[1], "thu")) return tuKiem();
#if TARGET_OS_SIMULATOR
        THU = @(getenv("CANH_THU") ?: "/tmp/camera6s");
#else
        THU = @"/var/mobile/Library/Camera6s";
#endif
        char d[4096] = {0}; proc_pidpath(getpid(), d, sizeof d);
        NSString *toi = @(d);
        if (n > 1 && !strcmp(a[1], "bat")) return batLen(toi);
        if (n > 1 && !strcmp(a[1], "vong")) return vong([toi containsString:@"camera6s-canh"]);
        return 2;
    }
}
