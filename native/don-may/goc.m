// goc: phần chạy quyền root của Dọn Máy 6s. In JSON ra stdout.
// Chỉ tắt nhãn có trong danh-muc.json và không có trong danh sách khóa.
#import <Foundation/Foundation.h>
#import <mach/mach.h>
#import <mach/mach_time.h>
#import <mach-o/dyld.h>
#import <sys/resource.h>
#import <sys/stat.h>
#import <sys/file.h>
#import <sys/wait.h>
#import <fts.h>
#import <spawn.h>
#import <dirent.h>
#import "khoa.h"
extern char **environ;
int proc_listallpids(void *, int);
int proc_pidpath(int, void *, uint32_t);
int proc_name(int, void *, uint32_t);
int proc_pid_rusage(int, int, void *);

#define FM NSFileManager.defaultManager
static NSString *bien(const char *k) { const char *v = getenv(k); return v ? @(v) : @""; }
#if TARGET_OS_SIMULATOR
static NSString *G(NSString *p) { return [bien("DON_GOC") stringByAppendingString:p]; }
static NSString *H(NSString *p) { return [bien("SIMULATOR_ROOT") stringByAppendingString:p]; }
#else
static NSString *G(NSString *p) { return p; }
static NSString *H(NSString *p) { return p; }
#endif
#define KHO G(@"/var/mobile/Library/DonMay6s")
#define TEP_TT [KHO stringByAppendingPathComponent:@"trang-thai.plist"]
#define CHO [KHO stringByAppendingPathComponent:@"Cho"]
#define DAU_JB [KHO stringByAppendingPathComponent:@"dang-ap"]
#define PLIST_JB G(@"/var/jb/Library/LaunchDaemons/com.trantan.donmay6s.plist")

static NSString *minh(void) { char b[4096]; uint32_t n = sizeof b; _NSGetExecutablePath(b, &n); return @(b); }
static void ra(id o) {
    NSData *d = [NSJSONSerialization dataWithJSONObject:o options:0 error:nil];
    fwrite(d.bytes, 1, d.length, stdout); fflush(stdout);
}
static void nhatKy(NSString *s) {
    NSString *p = [KHO stringByAppendingPathComponent:@"nhat-ky.txt"];
    FILE *f = fopen(p.fileSystemRepresentation, "a"); if (!f) return;
    if (ftell(f) > 200000) { fclose(f); f = fopen(p.fileSystemRepresentation, "w"); if (!f) return; }
    fprintf(f, "%s %s\n", NSDate.date.description.UTF8String, s.UTF8String); fclose(f);
}

// ---- launchctl ----
static NSString *launchctl(void) {
#if TARGET_OS_SIMULATOR
    return H(@"/bin/launchctl");
#else
    for (NSString *p in @[@"/var/jb/usr/bin/launchctl", @"/var/jb/bin/launchctl"]) if (access(p.fileSystemRepresentation, X_OK) == 0) return p;
    return nil;
#endif
}
static int chay(NSArray<NSString *> *a, NSString **chu) {
    if (!a.count) return -1;
    int o[2]; if (pipe(o)) return -1;
    posix_spawn_file_actions_t fa; posix_spawn_file_actions_init(&fa);
    posix_spawn_file_actions_adddup2(&fa, o[1], 1); posix_spawn_file_actions_adddup2(&fa, o[1], 2);
    posix_spawn_file_actions_addclose(&fa, o[0]); posix_spawn_file_actions_addclose(&fa, o[1]);
    char **v = calloc(a.count + 1, sizeof(char *));
    for (NSUInteger i = 0; i < a.count; i++) v[i] = strdup(a[i].UTF8String);
    pid_t p; int e = posix_spawn(&p, v[0], &fa, NULL, v, environ);
    close(o[1]); posix_spawn_file_actions_destroy(&fa);
    NSMutableData *d = [NSMutableData data];
    if (!e) { char b[8192]; ssize_t n; while ((n = read(o[0], b, sizeof b)) > 0) [d appendBytes:b length:n]; }
    close(o[0]);
    for (NSUInteger i = 0; i < a.count; i++) free(v[i]); free(v);
    if (e) { if (chu) *chu = @(strerror(e)); return -1; }
    int s; waitpid(p, &s, 0);
    if (chu) *chu = [[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding] ?: @"";
    return WIFEXITED(s) ? WEXITSTATUS(s) : -1;
}
/// Nhãn đang được launchd giữ. nil khi không hỏi được.
static NSSet *dangNap(void) {
    NSString *l = launchctl(), *t; if (!l) return nil;
    NSMutableSet *r = [NSMutableSet set];
    if (chay(@[l, @"print", @"system"], &t) == 0) {
        BOOL trong = NO;
        for (NSString *dong in [t componentsSeparatedByString:@"\n"]) {
            NSString *s = [dong stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
            if ([s isEqual:@"services = {"]) { trong = YES; continue; }
            if (trong && [s isEqual:@"}"]) break;
            if (!trong) continue;
            NSString *c = [s componentsSeparatedByCharactersInSet:NSCharacterSet.whitespaceCharacterSet].lastObject;
            if (c.length) [r addObject:c];
        }
    }
    if (r.count < 20 && chay(@[l, @"list"], &t) == 0)
        for (NSString *dong in [t componentsSeparatedByString:@"\n"]) {
            NSArray *c = [dong componentsSeparatedByString:@"\t"]; if (c.count == 3) [r addObject:c[2]];
        }
    return r.count < 20 ? nil : r;
}
static NSDictionary<NSString *, NSString *> *tepNhan(void) {
    NSMutableDictionary *r = [NSMutableDictionary dictionary];
    NSString *d = H(@"/System/Library/LaunchDaemons");
    for (NSString *f in [FM contentsOfDirectoryAtPath:d error:nil]) {
        NSString *p = [d stringByAppendingPathComponent:f];
        NSString *l = [NSDictionary dictionaryWithContentsOfFile:p][@"Label"];
        if ([l isKindOfClass:NSString.class]) r[l] = p;
    }
    return r;
}
static NSSet *choPhep(void) {
    NSMutableSet *r = [NSMutableSet set];
    NSData *d = [NSData dataWithContentsOfFile:[minh().stringByDeletingLastPathComponent stringByAppendingPathComponent:@"danh-muc.json"]];
    NSArray *m = d ? [NSJSONSerialization JSONObjectWithData:d options:0 error:nil] : nil;
    for (NSDictionary *a in m) for (NSDictionary *n in a[@"nhom"]) [r addObjectsFromArray:n[@"nhan"]];
    [r minusSet:[NSSet setWithArray:[KHOA componentsSeparatedByString:@" "]]];
    return r;
}

// ---- trạng thái ----
static int khoaTep = -1;
static NSMutableDictionary *moTT(void) {
    [FM createDirectoryAtPath:KHO withIntermediateDirectories:YES attributes:nil error:nil];
    khoaTep = open([KHO stringByAppendingPathComponent:@"khoa"].fileSystemRepresentation, O_CREAT | O_RDWR | O_CLOEXEC, 0600);
    flock(khoaTep, LOCK_EX);
    return [NSMutableDictionary dictionaryWithContentsOfFile:TEP_TT] ?: [NSMutableDictionary dictionary];
}
static void dongTT(NSDictionary *t) { if (t) [t writeToFile:TEP_TT atomically:YES]; flock(khoaTep, LOCK_UN); close(khoaTep); }
static NSArray *hop(NSArray *a, NSArray *b) { NSMutableOrderedSet *s = [NSMutableOrderedSet orderedSetWithArray:a ?: @[]]; [s addObjectsFromArray:b ?: @[]]; return s.array; }
static NSArray *bo(NSArray *a, NSArray *b) { NSMutableArray *s = [a ?: @[] mutableCopy]; [s removeObjectsInArray:b ?: @[]]; return s; }

static void go(NSArray *nhan) {
    NSSet *n = dangNap(); NSString *l = launchctl(); if (!l) return;
    for (NSString *x in nhan) if (!n || [n containsObject:x]) {
        NSString *t; int k = chay(@[l, @"bootout", [@"system/" stringByAppendingString:x]], &t);
        if (k) nhatKy([NSString stringWithFormat:@"bootout %@: %d %@", x, k, [t stringByReplacingOccurrencesOfString:@"\n" withString:@" "]]);
    }
}
static void nap(NSArray *nhan) {
    NSSet *n = dangNap(); NSString *l = launchctl(); if (!l) return;
    NSDictionary *tep = tepNhan();
    for (NSString *x in nhan) if (tep[x] && !(n && [n containsObject:x])) {
        NSString *t; int k = chay(@[l, @"bootstrap", @"system", tep[x]], &t);
        if (k) nhatKy([NSString stringWithFormat:@"bootstrap %@: %d %@", x, k, [t stringByReplacingOccurrencesOfString:@"\n" withString:@" "]]);
    }
}
/// Những nhãn app này từng tắt. Nhãn iOS vốn không nạp trên máy này thì không tính là đã tắt.
static NSArray *cuaMinh(NSDictionary *t) { return hop(hop(t[@"daTat"], t[@"daGiu"]), t[@"choGiu"]); }
static void ghiPlistJB(void) {
    [@{@"Label": @"com.trantan.donmay6s", @"ProgramArguments": @[minh(), @"sau-jb"], @"RunAtLoad": @YES} writeToFile:PLIST_JB atomically:YES];
    chown(PLIST_JB.fileSystemRepresentation, 0, 0); chmod(PLIST_JB.fileSystemRepresentation, 0644);
}
static void traTT(void) {
    NSMutableDictionary *t = moTT(); dongTT(nil);
    NSDictionary *jb = [NSDictionary dictionaryWithContentsOfFile:PLIST_JB]; // cài bản mới thì đường dẫn app có thể đổi
    if (jb && ![[jb[@"ProgramArguments"] firstObject] isEqual:minh()]) ghiPlistJB();
    NSSet *n = dangNap(), *cua = [NSSet setWithArray:cuaMinh(t)]; NSDictionary *tep = tepNhan();
    NSMutableArray *co = [NSMutableArray array], *tat = [NSMutableArray array];
    for (NSString *x in choPhep()) if (tep[x]) { BOOL chayDo = [n containsObject:x]; if (!n || chayDo || [cua containsObject:x]) [co addObject:x]; if (n && !chayDo && [cua containsObject:x]) [tat addObject:x]; }
    double han = [t[@"han"] doubleValue], con = han ? MAX(0, han - NSDate.date.timeIntervalSince1970) : 0;
    ra(@{@"jb": n ? @YES : @NO, @"root": getuid() == 0 ? @YES : @NO, @"co": co, @"tat": tat, @"choGiu": t[@"choGiu"] ?: @[], @"daGiu": t[@"daGiu"] ?: @[],
         @"con": @((int)con), @"ma": t[@"ma"] ?: @"", @"tuJB": @([FM fileExistsAtPath:PLIST_JB]), @"choXoa": @([FM fileExistsAtPath:CHO])});
}
/// Chờ launchd gỡ hoặc nạp xong, tối đa 8 giây.
static void choXong(NSArray *nhan, BOOL conNap) {
    NSDictionary *tep = tepNhan();
    for (int i = 0; i < 16; i++) {
        usleep(500000); NSSet *n = dangNap(); if (!n) return; BOOL xong = YES;
        for (NSString *x in nhan) if (tep[x] && [n containsObject:x] != conNap) { xong = NO; break; }
        if (xong) return;
    }
}
/// Quên mốc để trả về, khi đã giữ hoặc đã trả xong.
static void boMoc(NSMutableDictionary *t) { [t removeObjectsForKeys:@[@"han", @"cuTat", @"cuGiu", @"cuMa"]]; }
/// Trả máy về như trước lần đổi chưa được giữ. Nhận t đang khóa, tự mở khóa. tatLai: tắt lại cả những cái mức cũ có tắt.
static void traCu(NSMutableDictionary *t, BOOL tatLai) {
    NSArray *c = t[@"choGiu"] ?: @[], *cu = t[@"cuTat"];
    NSArray *bat = bo(c, cu), *tat = !tatLai ? @[] : [cu filteredArrayUsingPredicate:[NSPredicate predicateWithBlock:^BOOL(id x, id _) { return [choPhep() containsObject:x]; }]] ?: @[];
    if (t[@"cuGiu"]) t[@"daGiu"] = t[@"cuGiu"];
    if (t[@"cuMa"]) t[@"ma"] = t[@"cuMa"];
    t[@"choGiu"] = @[]; boMoc(t); dongTT(t);
    nap(bat); if (tat.count) go(tat);
    choXong(bat, YES); if (tat.count) choXong(tat, NO);
}
/// Tiến trình canh giữ khóa này suốt đời nó.
static int moKhoaCanh(void) { return open([KHO stringByAppendingPathComponent:@"canh"].fileSystemRepresentation, O_CREAT | O_RDWR | O_CLOEXEC, 0600); }
/// Hết hạn mà không còn ai canh (máy khởi động lại giữa chừng, canh bị iOS đóng): bật lại phần chưa giữ, nhớ lại mức cũ.
static void donSot(void) {
    NSMutableDictionary *t = moTT(); double h = [t[@"han"] doubleValue];
    if (!h || h > NSDate.date.timeIntervalSince1970) { dongTT(nil); return; }
    int k = moKhoaCanh(); BOOL song = k >= 0 && flock(k, LOCK_EX | LOCK_NB) != 0; if (k >= 0) close(k);
    if (song) { dongTT(nil); return; }
    nhatKy(@"Lần đổi trước chưa được giữ, trả về như trước"); traCu(t, NO);
}
static void tachRa(NSString *lenh);
/// Đặt đúng một mức: tắt mọi nhãn trong a, bật lại những nhãn app từng tắt mà không có trong a.
static void datMuc(NSString *ma, NSArray *a) {
    donSot(); NSDictionary *tep = tepNhan(); NSSet *n = dangNap();
    NSMutableDictionary *t = moTT();
    if (!n) { dongTT(nil); return; }
    NSPredicate *dangTat = [NSPredicate predicateWithBlock:^BOOL(id x, id _) { return tep[x] && ![n containsObject:x]; }];
    NSPredicate *dangChay = [NSPredicate predicateWithBlock:^BOOL(id x, id _) { return tep[x] && [n containsObject:x]; }];
    NSArray *tat = [cuaMinh(t) filteredArrayUsingPredicate:dangTat], *can = [a filteredArrayUsingPredicate:dangChay], *thua = bo(tat, a);
    if (!t[@"cuTat"]) { t[@"cuTat"] = bo(tat, t[@"choGiu"]); t[@"cuGiu"] = t[@"daGiu"] ?: @[]; t[@"cuMa"] = t[@"ma"] ?: @""; }
    NSArray *dich = hop(can, bo(tat, thua)); // những cái sẽ tắt khi xong
    t[@"daTat"] = hop(t[@"daTat"], hop(tat, can));
    NSArray *giuSan = bo(bo(t[@"daGiu"], can), bo(t[@"daGiu"], dich));
    t[@"daGiu"] = giuSan; t[@"choGiu"] = bo(dich, giuSan); t[@"ma"] = ma;
    BOOL cho = [t[@"choGiu"] count] > 0;
    if (cho) t[@"han"] = @(NSDate.date.timeIntervalSince1970 + 3600); else boMoc(t);
    dongTT(t);
    if (cho) tachRa(@"canh");
    nap(thua); go(can); choXong(thua, YES); choXong(can, NO);
    if (!cho) return;
    NSString *giay = bien("DON_HAN"); t = moTT();
    if (t[@"han"]) t[@"han"] = @(NSDate.date.timeIntervalSince1970 + (giay.length ? giay.doubleValue : 120));
    dongTT(t);
}
static void canh(void) {
    [FM createDirectoryAtPath:KHO withIntermediateDirectories:YES attributes:nil error:nil]; flock(moKhoaCanh(), LOCK_EX);
    for (;;) {
        sleep(1);
        NSMutableDictionary *t = moTT(); double h = [t[@"han"] doubleValue]; NSArray *c = t[@"choGiu"];
        if (!h || !c.count) { dongTT(nil); return; }
        if (NSDate.date.timeIntervalSince1970 < h) { dongTT(nil); continue; }
        nhatKy(@"Không ai bấm Máy vẫn ổn, trả về như trước"); traCu(t, YES); return;
    }
}
static void tachRa(NSString *lenh) {
    posix_spawnattr_t a; posix_spawnattr_init(&a); posix_spawnattr_setflags(&a, 0x0400 /* SETSID */);
    posix_spawn_file_actions_t f; posix_spawn_file_actions_init(&f);
    for (int i = 0; i < 3; i++) posix_spawn_file_actions_addopen(&f, i, "/dev/null", O_RDWR, 0);
    char *v[] = {(char *)minh().fileSystemRepresentation, (char *)lenh.UTF8String, NULL}; pid_t p;
    int e = posix_spawn(&p, v[0], &f, &a, v, environ); if (e) nhatKy([NSString stringWithFormat:@"không mở được phần canh: %s", strerror(e)]);
}

// ---- soi ----
static void soi(void) {
    static int pid[4096]; int n = proc_listallpids(pid, sizeof pid);
    mach_timebase_info_data_t tb; mach_timebase_info(&tb);
    NSMutableArray *ds = [NSMutableArray array];
    for (int i = 0; i < n; i++) {
        if (!pid[i]) continue;
        char p[4096] = ""; if (proc_pidpath(pid[i], p, sizeof p) <= 0) proc_name(pid[i], p, sizeof p);
        struct rusage_info_v4 r; memset(&r, 0, sizeof r);
        BOOL ok = proc_pid_rusage(pid[i], RUSAGE_INFO_V4, &r) == 0;
        [ds addObject:@{@"pid": @(pid[i]), @"duong": @(p) ?: @"?", @"moc": [NSString stringWithFormat:@"%llu", r.ri_proc_start_abstime], @"doc": ok ? @YES : @NO,
            @"cpu": @((double)(r.ri_user_time + r.ri_system_time) * tb.numer / tb.denom / 1e9), @"ram": @((double)r.ri_phys_footprint / 1048576),
            @"thuc": @((double)(r.ri_pkg_idle_wkups + r.ri_interrupt_wkups))}];
    }
    mach_port_t h = mach_host_self();
    host_cpu_load_info_data_t c = {0}; mach_msg_type_number_t k = HOST_CPU_LOAD_INFO_COUNT; host_statistics(h, HOST_CPU_LOAD_INFO, (host_info_t)&c, &k);
    vm_statistics64_data_t v = {0}; k = HOST_VM_INFO64_COUNT; host_statistics64(h, HOST_VM_INFO64, (host_info64_t)&v, &k);
    double tr = ((double)v.free_count + v.external_page_count + v.purgeable_count) * vm_kernel_page_size / 1048576;
    ra(@{@"luc": @(NSDate.date.timeIntervalSince1970), @"ban": @((double)(c.cpu_ticks[0] + c.cpu_ticks[1] + c.cpu_ticks[3]) / 100), @"ram": @(tr), @"tt": ds});
}

// ---- dọn rác ----
static double co(NSString *p) {
    struct stat s0; if (lstat(p.fileSystemRepresentation, &s0)) return 0;
    char *a[] = {(char *)p.fileSystemRepresentation, NULL}; double t = 0;
    FTS *f = fts_open(a, FTS_PHYSICAL | FTS_XDEV | FTS_NOCHDIR, NULL); FTSENT *e;
    while (f && (e = fts_read(f))) if (e->fts_info == FTS_F || e->fts_info == FTS_SL || e->fts_info == FTS_D) t += e->fts_statp->st_blocks * 512.0;
    if (f) fts_close(f);
    return t;
}
static BOOL laThuMuc(NSString *p) { struct stat s; return !lstat(p.fileSystemRepresentation, &s) && S_ISDIR(s.st_mode); }
/// Con trực tiếp của thư mục, bỏ link mềm. Không đi qua thư mục là link mềm.
static NSArray *con(NSString *d) {
    NSMutableArray *r = [NSMutableArray array]; if (!laThuMuc(d)) return r;
    for (NSString *x in [FM contentsOfDirectoryAtPath:d error:nil]) {
        NSString *p = [d stringByAppendingPathComponent:x]; struct stat s;
        if (!lstat(p.fileSystemRepresentation, &s) && !S_ISLNK(s.st_mode)) [r addObject:p];
    }
    return r;
}
static void tepCu(NSString *d, NSMutableArray *r) {
    if (!laThuMuc(d)) return;
    time_t moc = time(NULL) - 7 * 86400; char *a[] = {(char *)d.fileSystemRepresentation, NULL};
    FTS *f = fts_open(a, FTS_PHYSICAL | FTS_XDEV | FTS_NOCHDIR, NULL); FTSENT *e;
    while (f && (e = fts_read(f))) if (e->fts_info == FTS_F && e->fts_statp->st_mtime < moc) [r addObject:@(e->fts_path)];
    if (f) fts_close(f);
}
static NSArray *appCai(void) {
    NSMutableArray *r = [NSMutableArray array];
    NSMutableArray *thu = [NSMutableArray arrayWithObject:H(@"/Applications")];
    [thu addObjectsFromArray:con(G(@"/var/containers/Bundle/Application"))];
    for (NSString *d in thu) for (NSString *p in con(d)) if ([p hasSuffix:@".app"]) {
        NSDictionary *i = [NSDictionary dictionaryWithContentsOfFile:[p stringByAppendingPathComponent:@"Info.plist"]];
        if (i[@"CFBundleIdentifier"]) [r addObject:@{@"id": i[@"CFBundleIdentifier"], @"ten": i[@"CFBundleDisplayName"] ?: i[@"CFBundleName"] ?: i[@"CFBundleIdentifier"], @"duong": p}];
    }
    return r;
}
/// {mã mục: {"" hoặc mã app: [đường dẫn]}}
static NSDictionary *tim(NSMutableDictionary *ten) {
    NSMutableDictionary *r = [NSMutableDictionary dictionary];
    void (^them)(NSString *, NSString *, NSArray *) = ^(NSString *m, NSString *a, NSArray *p) {
        if (!p.count) return; if (!r[m]) r[m] = [NSMutableDictionary dictionary];
        r[m][a] = [r[m][a] ?: @[] arrayByAddingObjectsFromArray:p];
    };
    static int pid[4096]; int n = proc_listallpids(pid, sizeof pid); NSMutableSet *mo = [NSMutableSet set];
    for (int i = 0; i < n; i++) { char p[4096]; if (proc_pidpath(pid[i], p, sizeof p) > 0) [mo addObject:[@(p) ?: @"" stringByDeletingLastPathComponent]]; }
    NSMutableDictionary *app = [NSMutableDictionary dictionary]; NSMutableSet *dangMo = [NSMutableSet set];
    for (NSDictionary *a in appCai()) {
        app[a[@"id"]] = a; ten[a[@"id"]] = a[@"ten"];
        NSString *p = a[@"duong"], *q = [@"/private" stringByAppendingString:p];
        if ([mo containsObject:p] || [mo containsObject:q]) [dangMo addObject:a[@"id"]];
    }
    for (NSString *d in con(G(@"/var/mobile/Containers/Data/Application"))) {
        NSString *b = [NSDictionary dictionaryWithContentsOfFile:[d stringByAppendingPathComponent:@".com.apple.mobile_container_manager.metadata.plist"]][@"MCMMetadataIdentifier"];
        // Không rõ của app nào, app của mình, TrollStore, Dopamine, app đang mở: bỏ qua.
        if (![b isKindOfClass:NSString.class] || [b hasPrefix:@"com.trantan."] || [b hasPrefix:@"com.opa334."] || [dangMo containsObject:b]) continue;
        NSString *lib = [d stringByAppendingPathComponent:@"Library"];
        if (laThuMuc(lib)) {
            them([b isEqual:@"com.apple.mobilesafari"] ? @"safari" : @"dem", b, con([lib stringByAppendingPathComponent:@"Caches"]));
            NSString *sb = [lib stringByAppendingPathComponent:@"SplashBoard"];
            if (laThuMuc(sb)) them(@"anhchup", b, con([sb stringByAppendingPathComponent:@"Snapshots"]));
        }
        them(@"tam", b, con([d stringByAppendingPathComponent:@"tmp"]));
    }
    NSMutableArray *ht = [NSMutableArray array];
    for (NSString *p in con(G(@"/var/mobile/Library/Caches"))) {
        NSString *t = p.lastPathComponent; BOOL giu = [t hasSuffix:@".plist"];
        for (NSString *x in @[@"com.apple.LaunchServices", @"com.apple.mobile.installation", @"com.apple.nsurlsessiond", @"com.apple.UIKit.pboard", @"com.apple.Pasteboard", @"com.apple.keyboards", @"com.apple.MobileGestalt", @"com.trantan.", @"com.opa334."]) if ([t hasPrefix:x]) giu = YES;
        if (!giu) [ht addObject:p];
    }
    them(@"hethong", @"", ht);
    NSMutableArray *nk = [NSMutableArray array];
    for (NSString *d in @[@"/var/mobile/Library/Logs", @"/var/log", @"/var/db/diagnostics/Persist", @"/var/db/diagnostics/Special", @"/var/db/diagnostics/HighVolume"]) tepCu(G(d), nk);
    them(@"nhatky", @"", nk);
    for (NSString *d in @[@"/var/MobileSoftwareUpdate/MobileAsset/AssetsV2", @"/var/MobileAsset/AssetsV2"])
        for (NSString *p in con([G(d) stringByAppendingPathComponent:@"com_apple_MobileAsset_SoftwareUpdate"])) if ([p hasSuffix:@".asset"]) them(@"ota", @"", @[p]);
    NSMutableArray *deb = [NSMutableArray array];
    NSString *apt = G(@"/var/jb/var/cache/apt/archives"); // /var/jb là link mềm của jailbreak, đi qua được
    for (NSString *d in @[apt, [apt stringByAppendingPathComponent:@"partial"]]) for (NSString *p in con(d)) if ([p hasSuffix:@".deb"]) [deb addObject:p];
    them(@"sileo", @"", deb);
    NSMutableArray *sot = [NSMutableArray array];
    for (NSString *p in con(G(@"/var/mobile/Library/Preferences"))) {
        if (![p hasSuffix:@".plist"]) continue; NSString *t = p.lastPathComponent.stringByDeletingPathExtension;
        if ([t componentsSeparatedByString:@"."].count < 3) continue;
        BOOL giu = NO;
        for (NSString *x in @[@"com.apple.", @"group.", @"systemgroup.", @"com.opa334.", @"org.coolstar.", @"xyz.willy.", @"com.trantan.", @"."]) if ([t hasPrefix:x]) giu = YES;
        for (NSString *x in app) if ([t isEqual:x] || [t hasPrefix:[x stringByAppendingString:@"."]]) giu = YES;
        if (!giu) [sot addObject:p];
    }
    if (app.count > 5) them(@"sot", @"", sot); // không đọc được danh sách app thì không đoán
    return r;
}
static void quet(void) {
    NSMutableDictionary *ten = [NSMutableDictionary dictionary], *r = [NSMutableDictionary dictionary]; NSDictionary *t = tim(ten);
    for (NSString *m in t) {
        NSMutableArray *a = [NSMutableArray array];
        for (NSString *b in t[m]) {
            double s = 0; for (NSString *p in t[m][b]) s += co(p);
            [a addObject:@{@"id": b, @"ten": b.length ? (ten[b] ?: b) : @"", @"co": @(s), @"so": @([t[m][b] count]), @"tep": [m isEqual:@"sot"] ? [t[m][b] valueForKey:@"lastPathComponent"] : @[]}];
        }
        r[m] = a;
    }
    NSMutableArray *goi = [NSMutableArray array]; NSString *chu;
#if !TARGET_OS_SIMULATOR
    if (access("/var/jb/usr/bin/apt-get", X_OK) == 0 && chay(@[@"/var/jb/usr/bin/apt-get", @"-s", @"autoremove"], &chu) == 0)
        for (NSString *d in [chu componentsSeparatedByString:@"\n"]) if ([d hasPrefix:@"Remv "]) [goi addObject:[d componentsSeparatedByString:@" "][1]];
#endif
    ra(@{@"muc": r, @"goi": goi, @"cho": @(co(CHO))});
}
/// Chuyển file. /var/jb nằm ở phân vùng khác nên phải chép rồi xóa.
static BOOL chuyen(NSString *tu, NSString *den) {
    if (rename(tu.fileSystemRepresentation, den.fileSystemRepresentation) == 0) return YES;
    if (errno != EXDEV) return NO;
    if (![FM copyItemAtPath:tu toPath:den error:nil]) { [FM removeItemAtPath:den error:nil]; errno = EIO; return NO; }
    if ([FM removeItemAtPath:tu error:nil]) return YES;
    [FM removeItemAtPath:den error:nil]; errno = EPERM; return NO;
}
static void don(NSArray *muc, NSSet *boApp) {
    NSDictionary *t = tim([NSMutableDictionary dictionary]);
    NSString *d = [CHO stringByAppendingPathComponent:[NSString stringWithFormat:@"%.0f", NSDate.date.timeIntervalSince1970 * 1000]];
    [FM createDirectoryAtPath:d withIntermediateDirectories:YES attributes:@{NSFilePosixPermissions: @0700} error:nil];
    NSMutableArray *ds = [NSMutableArray array];
    for (NSString *m in muc) for (NSString *b in t[m]) if (!b.length || ![boApp containsObject:b]) for (NSString *p in t[m][b])
        [ds addObject:@{@"tu": p, @"den": [d stringByAppendingPathComponent:[NSString stringWithFormat:@"%lu", (unsigned long)ds.count]]}];
    if (![ds writeToFile:[d stringByAppendingPathComponent:@"danh-sach.plist"] atomically:YES]) { ra(@{@"loi": @"Không ghi được chỗ chờ"}); return; }
    int ok = 0, hong = 0;
    for (NSDictionary *x in ds) if (chuyen(x[@"tu"], x[@"den"])) ok++; else {
        if (hong++ < 5) nhatKy([NSString stringWithFormat:@"không chuyển được %@: %s", x[@"tu"], strerror(errno)]);
    }
    ra(@{@"xong": @(ok), @"hong": @(hong), @"cho": @(co(CHO))});
}
static void khoiPhuc(void) {
    int ok = 0, moi = 0;
    for (NSString *d in con(CHO)) {
        int sot = 0;
        for (NSDictionary *x in [NSArray arrayWithContentsOfFile:[d stringByAppendingPathComponent:@"danh-sach.plist"]]) {
            struct stat s; const char *tu = [x[@"tu"] fileSystemRepresentation], *den = [x[@"den"] fileSystemRepresentation];
            if (lstat(den, &s)) continue;
            if (lstat(tu, &s) == 0) { moi++; sot++; continue; } // app đã tạo bản mới, giữ bản mới
            if (chuyen(x[@"den"], x[@"tu"])) ok++; else sot++;
        }
        if (!sot) [FM removeItemAtPath:d error:nil];
    }
    if (!con(CHO).count) [FM removeItemAtPath:CHO error:nil];
    ra(@{@"xong": @(ok), @"moi": @(moi), @"cho": @(co(CHO))});
}
static void tepLon(void) {
    NSMutableArray *r = [NSMutableArray array]; NSString *goc = G(@"/var/mobile"); char *a[] = {(char *)goc.fileSystemRepresentation, NULL};
    FTS *f = fts_open(a, FTS_PHYSICAL | FTS_XDEV | FTS_NOCHDIR, NULL); FTSENT *e;
    while (f && (e = fts_read(f))) if (e->fts_info == FTS_F && e->fts_statp->st_blocks * 512.0 >= 50 * 1048576.0) [r addObject:@{@"duong": @(e->fts_path) ?: @"?", @"co": @(e->fts_statp->st_blocks * 512.0)}];
    if (f) fts_close(f);
    [r sortUsingComparator:^(id x, id y) { return [y[@"co"] compare:x[@"co"]]; }];
    ra(@{@"tep": r.count > 60 ? [r subarrayWithRange:NSMakeRange(0, 60)] : r});
}

int main(int argc, char **argv) { @autoreleasepool {
    signal(SIGPIPE, SIG_IGN);
#if !TARGET_OS_SIMULATOR
    setgid(0); setuid(0);
#endif
    if (argc < 2) return 1;
    NSString *l = @(argv[1]); NSMutableArray *a = [NSMutableArray array];
    for (int i = 2; i < argc; i++) [a addObject:@(argv[i])];
    if ([l isEqual:@"soi"]) soi();
    else if ([l isEqual:@"trangthai"]) { donSot(); traTT(); }
    else if ([l isEqual:@"tat"]) {
        NSSet *p = choPhep(); [a filterUsingPredicate:[NSPredicate predicateWithBlock:^BOOL(id x, id _) { return [p containsObject:x]; }]];
        if (!launchctl() || !a.count) { traTT(); return 0; }
        donSot(); NSMutableDictionary *t = moTT();
        t[@"choGiu"] = hop(t[@"choGiu"], bo(a, t[@"daGiu"]));
        // Cái đã giữ từ trước mà máy vừa khởi động lại thì cũng phải xác nhận lại.
        NSSet *n = dangNap(); for (NSString *x in a) if ([n containsObject:x]) { t[@"choGiu"] = hop(t[@"choGiu"], @[x]); t[@"daTat"] = hop(t[@"daTat"], @[x]); }
        NSString *giay = bien("DON_HAN"); t[@"han"] = @(NSDate.date.timeIntervalSince1970 + 3600); dongTT(t);
        tachRa(@"canh"); go(a); choXong(a, NO);
        t = moTT(); t[@"han"] = @(NSDate.date.timeIntervalSince1970 + (giay.length ? giay.doubleValue : 120)); dongTT(t);
        traTT();
    }
    else if ([l isEqual:@"giu"]) {
        NSMutableDictionary *t = moTT(); t[@"daGiu"] = hop(t[@"daGiu"], t[@"choGiu"]); t[@"choGiu"] = @[]; boMoc(t); dongTT(t); traTT();
    }
    else if ([l isEqual:@"bat"]) {
        NSMutableDictionary *t = moTT(); if (!a.count) { a = [cuaMinh(t) mutableCopy]; t[@"ma"] = @""; }
        if (t[@"cuTat"]) t[@"cuTat"] = bo(t[@"cuTat"], a);
        t[@"daTat"] = hop(t[@"daTat"], hop(t[@"daGiu"], t[@"choGiu"]));
        t[@"daGiu"] = bo(t[@"daGiu"], a); t[@"choGiu"] = bo(t[@"choGiu"], a); if (![t[@"choGiu"] count]) boMoc(t); dongTT(t);
        NSSet *p = choPhep(); [a filterUsingPredicate:[NSPredicate predicateWithBlock:^BOOL(id x, id _) { return [p containsObject:x]; }]];
        nap(a); choXong(a, YES); traTT();
    }
    else if ([l isEqual:@"dat"]) { // dat <mã mức> [nhãn...]
        NSString *ma = a.firstObject ?: @""; if (a.count) [a removeObjectAtIndex:0];
        NSSet *p = choPhep(); [a filterUsingPredicate:[NSPredicate predicateWithBlock:^BOOL(id x, id _) { return [p containsObject:x]; }]];
        datMuc(ma, a); traTT();
    }
    else if ([l isEqual:@"tra"]) {
        NSMutableDictionary *t = moTT(); if ([t[@"han"] doubleValue] && [t[@"choGiu"] count]) traCu(t, YES); else dongTT(nil);
        traTT();
    }
    else if ([l isEqual:@"canh"]) canh();
    else if ([l isEqual:@"tu-jb"]) {
        [FM removeItemAtPath:PLIST_JB error:nil]; [FM removeItemAtPath:DAU_JB error:nil];
        if ([a.firstObject isEqual:@"1"]) ghiPlistJB();
        traTT();
    }
    else if ([l isEqual:@"sau-jb"]) {
        [FM createDirectoryAtPath:KHO withIntermediateDirectories:YES attributes:nil error:nil];
        if ([FM fileExistsAtPath:DAU_JB]) { // lần trước chưa qua 3 phút đã khởi động lại: thôi không tự tắt nữa
            nhatKy(@"Lần trước máy khởi động lại khi vừa tắt xong, ngưng tự tắt"); [FM removeItemAtPath:PLIST_JB error:nil]; [FM removeItemAtPath:DAU_JB error:nil]; return 0;
        }
        sleep(60); [@"1" writeToFile:DAU_JB atomically:YES encoding:NSUTF8StringEncoding error:nil];
        donSot(); NSDictionary *t = moTT(); dongTT(nil); NSSet *p = choPhep();
        go([t[@"daGiu"] ?: @[] filteredArrayUsingPredicate:[NSPredicate predicateWithBlock:^BOOL(id x, id _) { return [p containsObject:x]; }]]);
        nhatKy(@"Đã tắt lại sau jailbreak"); sleep(180); [FM removeItemAtPath:DAU_JB error:nil];
    }
    else if ([l isEqual:@"quet"]) quet();
    else if ([l isEqual:@"don"]) don([a.firstObject componentsSeparatedByString:@","], [NSSet setWithArray:a.count > 1 ? [a[1] componentsSeparatedByString:@","] : @[]]);
    else if ([l isEqual:@"khoiphuc"]) khoiPhuc();
    else if ([l isEqual:@"xoahan"]) { [FM removeItemAtPath:CHO error:nil]; ra(@{@"cho": @(co(CHO))}); }
    else if ([l isEqual:@"teplon"]) tepLon();
    else if ([l isEqual:@"nhatky"]) { NSData *d = [NSData dataWithContentsOfFile:[KHO stringByAppendingPathComponent:@"nhat-ky.txt"]]; fwrite(d.bytes, 1, d.length, stdout); }
    else return 1;
    return 0;
} }
