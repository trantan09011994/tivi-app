import SwiftUI

extension Color {
    static let nen = Color(red: 0.055, green: 0.067, blue: 0.078), the = Color(red: 0.106, green: 0.125, blue: 0.145)
    static let nut = Color(red: 0.165, green: 0.188, blue: 0.216), xanh = Color(red: 0.184, green: 0.49, blue: 0.882), mo = Color(red: 0.66, green: 0.70, blue: 0.73)
}

@main struct DonMayApp: App {
    @StateObject private var m = May()
    var body: some Scene { WindowGroup { Man().environmentObject(m).preferredColorScheme(.dark).tint(.xanh) } }
}

struct Hang<P: View>: View {
    var t: String, s = "", p: P
    init(_ t: String, _ s: String = "", @ViewBuilder _ p: () -> P) { self.t = t; self.s = s; self.p = p() }
    var body: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 1) {
                Text(t).font(.system(size: 15, weight: .medium)).foregroundColor(.white)
                if !s.isEmpty { Text(s).font(.system(size: 12)).foregroundColor(.mo).fixedSize(horizontal: false, vertical: true) }
            }
            Spacer(minLength: 6)
            p.font(.system(size: 14)).foregroundColor(.mo)
        }.frame(minHeight: 33).padding(.vertical, 5).contentShape(Rectangle())
    }
}
extension Hang where P == Text { init(_ t: String, _ v: String, ghiChu: String = "") { self.init(t, ghiChu) { Text(v) } } }
struct Ke: View { var body: some View { Rectangle().fill(Color.nut).frame(height: 1) } }
struct The<C: View>: View {
    var d: String, c: C
    init(_ d: String = "", @ViewBuilder _ c: () -> C) { self.d = d; self.c = c() }
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            if !d.isEmpty { Text(d).font(.system(size: 13, weight: .semibold)).foregroundColor(.mo).padding(.leading, 12) }
            VStack(spacing: 0) { c }.padding(.horizontal, 13).background(Color.the).cornerRadius(12)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
struct Nut: View {
    var t: String, phu = false, lam: () -> Void
    init(_ t: String, phu: Bool = false, _ lam: @escaping () -> Void) { self.t = t; self.phu = phu; self.lam = lam }
    @Environment(\.isEnabled) private var bat
    var body: some View { Button(action: lam) { Text(t).font(.system(size: 16, weight: .semibold)).foregroundColor(.white).frame(maxWidth: .infinity, minHeight: 44).background(phu ? Color.nut : .xanh).cornerRadius(12).opacity(bat ? 1 : 0.45) } }
}
struct Dau: View {
    var bat: Bool
    var body: some View { Image(systemName: bat ? "checkmark.circle.fill" : "circle").font(.system(size: 22)).foregroundColor(bat ? .xanh : .mo) }
}
struct Chu: View { var t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(.system(size: 13)).foregroundColor(.mo).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 12) } }

/// Khung chung: tiêu đề nằm bên trái, nội dung bắt đầu dưới 106 điểm để tránh chỗ màn hỏng góc trên phải.
struct Khung<C: View>: View {
    var t: String, c: C
    init(_ t: String, @ViewBuilder _ c: () -> C) { self.t = t; self.c = c() }
    var body: some View {
        VStack(spacing: 0) {
            HStack { Text(t).font(.system(size: 26, weight: .bold)).foregroundColor(.white).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 236, alignment: .leading); Spacer() }
                .padding(.leading, 16).frame(height: 106, alignment: .bottom).padding(.bottom, 8)
            ScrollView { VStack(spacing: 11) { c }.padding(.horizontal, 14).padding(.bottom, 20) }.clipped()
        }.background(Color.nen).ignoresSafeArea(edges: .top)
    }
}

struct Man: View {
    @EnvironmentObject var m: May
    @State private var the = Int(ProcessInfo.processInfo.environment["THE"] ?? "") ?? 0
    @Environment(\.scenePhase) private var pha
    var body: some View {
        VStack(spacing: 0) {
            Group { switch the { case 1: DonRac(); case 2: TienTrinh(); case 3: DoMay(); default: TongQuan(the: $the) } }.frame(maxHeight: .infinity)
            if let h = m.han { XacNhan(han: h) }
            HStack(spacing: 0) {
                ForEach(Array(["Tổng quan", "Dọn rác", "Tiến trình", "Đo máy"].enumerated()), id: \.0) { i, t in
                    Button { the = i } label: { Text(t).font(.system(size: 13, weight: the == i ? .semibold : .regular)).foregroundColor(the == i ? .xanh : .mo).frame(maxWidth: .infinity, minHeight: 48) }
                }
            }.background(Color.the.ignoresSafeArea(edges: .bottom))
        }
        .background(Color.nen.ignoresSafeArea())
        .overlay { if m.ban { ZStack { Color.black.opacity(0.35); ProgressView().scaleEffect(1.4) }.ignoresSafeArea() } }
        .alert("Dọn Máy 6s", isPresented: Binding(get: { m.tin != nil }, set: { if !$0 { m.tin = nil } })) { Button("Được") {} } message: { Text(m.tin ?? "") }
        .onChange(of: pha) { if $0 == .active { Task { await m.moi() } } }
        .task {
            await m.moi()
            let e = ProcessInfo.processInfo.environment // chỉ dùng khi thử trên máy ảo
            if e["THU_QUET"] != nil { m.quet() }
            if let k = e["THU_LUU"].flatMap({ Int($0) }) { m.muc = k; m.luu() }
            if e["THU_GIU"] != nil { m.giu() }
            if e["THU_DO"] != nil { m.batDauDo(); try? await Task.sleep(nanoseconds: 5_000_000_000); m.xongDo() }
        }
    }
}

struct XacNhan: View {
    @EnvironmentObject var m: May
    var han: Date
    var body: some View {
        TimelineView(.periodic(from: Date(), by: 1)) { t in
            let c = max(0, Int(han.timeIntervalSince(t.date)))
            VStack(spacing: 9) {
                Text("Máy vẫn ổn chứ? Thử Wi-Fi, Camera rồi bấm Giữ. Còn \(c / 60):\(String(format: "%02d", c % 60)) là app tự trả về như trước.").font(.system(size: 14)).foregroundColor(.white).frame(maxWidth: .infinity, alignment: .leading)
                HStack { Nut("Vẫn ổn, giữ") { m.giu() }; Nut("Trả về mức cũ", phu: true) { m.tra() } }
            }.padding(13).background(Color.the).onChange(of: c) { if $0 == 0 { Task { for _ in 0..<3 { try? await Task.sleep(nanoseconds: 7_000_000_000); await m.moi() } } } }
        }
    }
}

struct TongQuan: View {
    @EnvironmentObject var m: May
    @Binding var the: Int
    private var khoe: String {
        guard let d = m.pin.day, let g = m.pin.goc else { return "" }
        return "Chứa được \(d) trên \(g) mAh" + (m.pin.lan.map { ", đã sạc \($0) lần" } ?? "") + (d >= g ? ". Chip pin tự báo, pin thay ngoài có thể báo sai" : d * 100 / g < 80 ? ". Nên thay pin" : "")
    }
    private var o: (Double, Double) {
        let a = try? FileManager.default.attributesOfFileSystem(forPath: NSHomeDirectory())
        return ((a?[.systemFreeSize] as? NSNumber)?.doubleValue ?? 0, (a?[.systemSize] as? NSNumber)?.doubleValue ?? 1)
    }
    var body: some View {
        Khung("Dọn Máy 6s") {
            The("Bộ nhớ") {
                Hang("Còn trống", "\(doDung(o.0)) / \(doDung(o.1))")
                GeometryReader { g in ZStack(alignment: .leading) { Capsule().fill(Color.nut); Capsule().fill(Color.xanh).frame(width: g.size.width * (1 - o.0 / o.1)) } }.frame(height: 8).padding(.bottom, 12)
            }
            The("Pin và máy") {
                Hang("Mức pin hiện tại", m.pin.muc.map { "\($0)%" } ?? "Không đọc được"); Ke()
                Hang("Độ khỏe pin", m.pin.khoe.map { $0 > 100 ? "Hơn lúc mới" : "\($0)%" } ?? "Không đọc được", ghiChu: khoe); Ke()
                Hang("Dòng pin", m.pin.dong.map { "\(abs($0)) mA" + ($0 > 0 ? ", đang vào pin" : m.pin.sac ? ", cắm sạc" : ", đang dùng") } ?? "Không đọc được"); Ke()
                Hang("RAM trống", m.anh.map { "\(so($0.ram)) MB" } ?? "…"); Ke()
                Hang("Đang chạy", m.anh.map { "\($0.tt.count) tiến trình" } ?? "…")
            }
            The("Tắt sâu") {
                Hang("Jailbreak", m.tt.jb ? "Đang bật" : "Chưa bật", ghiChu: m.tt.jb ? "" : "Mở Dopamine bấm Jailbreak thì mới tắt được"); Ke()
                Hang("Đang tắt", "\(m.tt.tat.count) trên \(m.tt.co.count)", ghiChu: m.songLai.isEmpty ? "" : "\(m.songLai.count) cái đã giữ đang chạy lại, vào Tiến trình tắt lại"); Ke()
                Hang("Tự tắt lại sau khi jailbreak", "Chỉ áp dụng phần bạn đã bấm Giữ") { Toggle("", isOn: Binding(get: { m.tt.tuJB }, set: { m.tuJB($0) })).labelsHidden().tint(.green).disabled(!m.tt.jb) }
            }
            Nut("Quét rác, chưa xóa gì") { the = 1; m.quet() }
            Nut("Chọn mức tắt", phu: true) { the = 2 }
        }
    }
}

struct DonRac: View {
    @EnvironmentObject var m: May
    @State private var hoi = false
    @State private var hoiXoa = false
    @State private var app = false
    @State private var sot = false
    @State private var lon = false
    var body: some View {
        Khung("Dọn rác") {
            if let r = m.rac {
                if r.cho > 0 {
                    The("Đang chờ, chưa xóa hẳn") {
                        Hang("Chỗ chờ", doDung(r.cho), ghiChu: "Máy và các app chạy ổn rồi hãy xóa hẳn")
                        HStack { Nut("Khôi phục", phu: true) { m.khoiPhuc() }; Nut("Xóa hẳn") { hoiXoa = true } }.padding(.bottom, 12)
                    }
                }
                The("Sẽ dọn") {
                    ForEach(May.mucRac, id: \.0) { k, t, g, _ in
                        if k != "dem" { Ke() }
                        HStack(spacing: 10) {
                            Hang(t, doDung(m.coMuc(k)), ghiChu: g).onTapGesture { if k == "dem" { app = true } else if k == "sot" { sot = true } else { doi(k) } }
                            Dau(bat: m.chon.contains(k)).onTapGesture { doi(k) }
                        }
                    }
                }
                Nut("Dọn \(doDung(m.tongChon)) đã chọn") { hoi = true }.disabled(m.tongChon == 0)
                The("Chỉ xem") {
                    Hang("File lớn trên 50 MB") { Image(systemName: "chevron.right") }.onTapGesture { lon = true }
                    if !r.goi.isEmpty { Ke(); Hang("Gói Sileo thừa", "\(r.goi.count) gói", ghiChu: r.goi.joined(separator: ", ")) }
                }
                Chu("Không đụng ảnh, tin nhắn, mật khẩu, Camera 6s, Xem Tivi, TrollStore, Dopamine và app đang mở.")
                Nut("Quét lại", phu: true) { m.quet() }
            } else {
                Chu("App quét rồi hiện dung lượng từng mục. Bạn chọn xong mới dọn, và có thể khôi phục trước khi xóa hẳn.")
                Nut("Quét") { m.quet() }
            }
        }
        .alert("Dọn \(doDung(m.tongChon))?", isPresented: $hoi) { Button("Dọn") { m.don() }; Button("Thôi", role: .cancel) {} } message: { Text("File được chuyển vào chỗ chờ, chưa xóa hẳn. App tải nhạc, phim có thể cất bản tải sẵn trong bộ nhớ đệm.") }
        .alert("Xóa hẳn chỗ chờ?", isPresented: $hoiXoa) { Button("Xóa hẳn", role: .destructive) { m.xoaHan() }; Button("Thôi", role: .cancel) {} } message: { Text("Xóa rồi thì không khôi phục được.") }
        .sheet(isPresented: $app) { ChonApp().environmentObject(m) }
        .sheet(isPresented: $sot) { XemTep(t: "Cài đặt sót", d: (m.rac?.muc["sot"] ?? []).flatMap { $0.tep }.sorted().map { ($0, "") }) }
        .sheet(isPresented: $lon) { FileLon() }
    }
    private func doi(_ k: String) { if m.chon.contains(k) { m.chon.remove(k) } else { m.chon.insert(k) } }
}

struct Trang<C: View>: View {
    var t: String, c: C
    @Environment(\.dismiss) private var dong
    init(_ t: String, @ViewBuilder _ c: () -> C) { self.t = t; self.c = c() }
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 14) { Button("Xong") { dong() }; Text(t).font(.system(size: 18, weight: .bold)).foregroundColor(.white); Spacer() }.padding(.horizontal, 16).frame(height: 96, alignment: .bottom).padding(.bottom, 10)
            ScrollView { VStack(spacing: 11) { c }.padding(.horizontal, 14).padding(.bottom, 24) }.clipped()
        }.background(Color.nen.ignoresSafeArea()).preferredColorScheme(.dark)
    }
}
struct ChonApp: View {
    @EnvironmentObject var m: May
    var body: some View {
        Trang("Chọn app") {
            Chu("Bỏ dấu thì app đó được giữ nguyên bộ nhớ đệm, file tạm và ảnh chụp màn.")
            The { ForEach((m.rac?.muc["dem"] ?? []).sorted { $0.co > $1.co }, id: \.id) { a in
                Hang(a.ten, a.id) { HStack(spacing: 10) { Text(doDung(a.co)); Dau(bat: !m.boApp.contains(a.id)) } }.onTapGesture { if m.boApp.contains(a.id) { m.boApp.remove(a.id) } else { m.boApp.insert(a.id) } }
                Ke()
            } }
        }
    }
}
struct XemTep: View {
    var t: String, d: [(String, String)]
    var body: some View { Trang(t) { if d.isEmpty { Chu("Không có gì.") } else { The { ForEach(d, id: \.0) { x in Hang((x.0 as NSString).lastPathComponent, x.0.contains("/") ? x.0 : "") { Text(x.1) }; Ke() } } } } }
}
struct FileLon: View {
    @State private var d: [(String, String)]?
    var body: some View {
        Group { if let d = d { XemTep(t: "File lớn", d: d) } else { Trang("File lớn") { ProgressView() } } }
            .task { let r: TepLon? = await Goc.hoi("teplon"); d = (r?.tep ?? []).map { ($0.duong, doDung($0.co)) } }
    }
}

struct TienTrinh: View {
    @EnvironmentObject var m: May
    @State private var kieu = Int(ProcessInfo.processInfo.environment["KIEU"] ?? "") ?? 0
    @State private var xem = false
    @State private var mo = Set<String>()
    var body: some View {
        Khung("Tiến trình") {
            Picker("", selection: $kieu) { Text("Mức tắt").tag(0); Text("Soi máy").tag(1); Text("Từng cái").tag(2) }.pickerStyle(.segmented)
            if kieu == 0 { mucTat } else if kieu == 1 { soi } else { tungCai }
        }.sheet(isPresented: $xem) { ChonNhom().environmentObject(m) }
    }
    private func dau(_ i: Int) -> some View {
        HStack(spacing: 8) { if m.tt.jb && m.tenDangLuu == i { Text(m.han != nil ? "Đang thử" : m.tt.tat.isEmpty && i >= 0 ? "Đã lưu" : "Đang dùng").font(.system(size: 13)) }; Dau(bat: m.muc == i) }
    }
    @ViewBuilder private var mucTat: some View {
        let ghi = ["Siri, phân tích ảnh, cập nhật iOS, số liệu Apple, Game Center, Mẹo, in, Watch", "Thêm iCloud, App Store, Spotlight, gợi ý thông minh, Sức khỏe, Nhà, Bản đồ, AirDrop, Ví", "Thêm iMessage, FaceTime, cuộc gọi, thông báo đẩy, Bluetooth. Máy chỉ còn làm camera", "Thêm phần ghi lỗi. Chỉ chọn khi Camera đã chạy ổn, vì không còn nhật ký để tìm lỗi"]
        let l = m.lech, dung = l.tat == 0 && l.bat == 0, chon = m.boNhom.intersection(m.nhomMuc.map(\.ten)).count
        The("Chọn mức") {
            Hang("Không tắt gì") { dau(-1) }.onTapGesture { m.muc = -1 }
            ForEach(0..<4) { i in Ke(); Hang(May.tenMuc[i], ghi[i]) { dau(i) }.onTapGesture { m.muc = i } }
            if m.muc >= 0 { Ke(); Hang("Bỏ bớt nhóm còn dùng") { HStack(spacing: 6) { Text("\(chon) nhóm"); Image(systemName: "chevron.right") } }.onTapGesture { xem = true } }
        }
        The { Hang("Tự tắt lại sau khi jailbreak", "Theo đúng mức đã lưu") { Toggle("", isOn: Binding(get: { m.tt.tuJB }, set: { m.tuJB($0) })).labelsHidden().tint(.green).disabled(!m.tt.jb) } }
        VStack(spacing: 8) {
            Nut(dung ? "Đang chạy đúng mức này" : l.tat == 0 ? "Lưu và bật lại ngay" : "Lưu và tắt ngay", phu: dung) { m.luu() }.disabled(!m.tt.jb || dung)
            Chu(m.tt.jb ? m.loiLech : "Chưa jailbreak nên chưa tắt được. Mở Dopamine bấm Jailbreak rồi quay lại.")
        }
        if m.muc >= 2 { Chu("Muốn tắt luôn sóng di động: bật Chế độ máy bay trong Trung tâm điều khiển rồi bật lại Wi-Fi.") }
        The("Luôn khóa, không tắt được") { Hang("Máy ảnh, tiếng, Wi-Fi, màn hình") { EmptyView() }; Ke(); Hang("Sạc, chống nóng, bảo mật, Tìm iPhone") { EmptyView() }; Ke(); Hang("Cài app, jailbreak, tự canh Camera") { EmptyView() } }
        The("Giao diện nhẹ hơn, tự bật trong Cài đặt") {
            Hang("Giảm chuyển động", UIAccessibility.isReduceMotionEnabled ? "Đang bật" : "Đang tắt", ghiChu: "Trợ năng, Chuyển động"); Ke()
            Hang("Giảm độ trong suốt", UIAccessibility.isReduceTransparencyEnabled ? "Đang bật" : "Đang tắt", ghiChu: "Trợ năng, Màn hình & Cỡ chữ"); Ke()
            Hang("Làm mới app trong nền", UIApplication.shared.backgroundRefreshStatus == .available ? "Đang bật" : "Đang tắt", ghiChu: "Cài đặt chung")
        }
    }
    @ViewBuilder private var soi: some View {
        if let a = m.anh {
            let d = May.hieu(m.viecDo?.anh, a)
            Chu(m.viecDo == nil ? "CPU tính từ lúc mỗi tiến trình bắt đầu chạy. Muốn so công bằng thì bấm Bắt đầu đo ở thẻ Đo máy." : "CPU tính từ lúc bấm Bắt đầu đo.")
            The("Ngốn CPU nhiều nhất") { ForEach(d.prefix(40)) { x in
                let l = m.nhanCua(x.duong)
                Hang(x.ten, (l.map { m.nhom($0) + ", " } ?? "") + "RAM \(so(x.ram)) MB") {
                    HStack(spacing: 8) { Text("\(so(x.cpu, x.cpu < 10 ? 1 : 0)) giây"); if let l = l { Button("Tắt") { m.tat([l]) }.disabled(!m.tt.jb) } }
                }
                Ke()
            } }
            Nut("Soi lại", phu: true) { m.lam { await m.moi() } }
        }
    }
    @ViewBuilder private var tungCai: some View {
        ForEach(May.ds, id: \.self) { mm in
            The("Mức \(mm.ten)") { ForEach(mm.nhom, id: \.self) { n in
                let co = n.nhan.filter(m.tt.co.contains), tat = co.filter(m.tt.tat.contains)
                Hang(n.ten, n.mat) { HStack(spacing: 6) { Text("tắt \(tat.count)/\(co.count)"); Image(systemName: mo.contains(n.ten) ? "chevron.up" : "chevron.down") } }
                    .onTapGesture { if mo.contains(n.ten) { mo.remove(n.ten) } else { mo.insert(n.ten) } }
                if mo.contains(n.ten) { ForEach(co, id: \.self) { l in
                    Hang("   " + m.gon(l)) { Toggle("", isOn: Binding(get: { !m.tt.tat.contains(l) }, set: { $0 ? m.bat([l]) : m.tat([l]) })).labelsHidden().tint(.green).disabled(!m.tt.jb) }
                } }
                Ke()
            } }
        }
        Chu("Nút xanh là đang cho chạy, nút xám là đã tắt.")
    }
}

/// Bỏ dấu nhóm nào thì nhóm đó vẫn chạy.
struct ChonNhom: View {
    @EnvironmentObject var m: May
    var body: some View {
        Trang("Nhóm sẽ tắt") {
            Chu("Bỏ dấu nhóm nào bạn còn dùng, bấm Xong, rồi bấm Lưu.")
            The { ForEach(m.nhomMuc, id: \.self) { n in
                Hang(n.ten, n.mat) { Dau(bat: !m.boNhom.contains(n.ten)) }.onTapGesture { if m.boNhom.contains(n.ten) { m.boNhom.remove(n.ten) } else { m.boNhom.insert(n.ten) } }
                Ke()
            } }
        }
    }
}

struct DoMay: View {
    @EnvironmentObject var m: May
    var body: some View {
        Khung("Đo máy") {
            if let v = m.viecDo {
                TimelineView(.periodic(from: Date(), by: 1)) { t in
                    let p = t.date.timeIntervalSince1970 - v.anh.luc
                    VStack(spacing: 11) {
                        The("Đang đo") { Hang("Đã chạy", "\(Int(p) / 60) phút \(Int(p) % 60) giây"); Ke(); Hang("Sạc", v.sac || m.pin.sac ? "Đang cắm, không đo được pin" : "Đã rút") }
                        Chu("Khóa máy hoặc dùng như thường, app không cần mở. Đủ 30 phút thì số pin mới đáng tin, ít nhất 10 phút.")
                        Nut("Xong, xem kết quả") { m.xongDo() }.disabled(p < 600)
                        Nut("Hủy", phu: true) { m.boDo() }
                    }
                }
            } else {
                Chu("Đo một lần trước khi tắt, một lần sau khi tắt, cùng một kiểu dùng máy. Rút sạc thì mới đo được pin.")
                Nut("Bắt đầu đo") { m.batDauDo() }
            }
            soSanh
            Nut("Chép bảng số đo", phu: true) { Task { UIPasteboard.general.string = await m.baoCao(); m.tin = "Đã chép. Dán vào khung chat cho Claude xem." } }
        }
    }
    private var soSanh: some View {
        let a = m.truoc, b = m.sau
        func h(_ t: String, _ f: (BanDo) -> Double?, _ n: Int, _ dv: String) -> some View {
            let x = a.flatMap(f), y = b.flatMap(f)
            var g = ""
            if let x = x, let y = y, x > 0 { let c = (y - x) / x * 100; g = abs(c) < 5 ? "Không khác biệt" : (c < 0 ? "Giảm " : "Tăng ") + so(abs(c)) + "%" }
            return Hang(t, g) { Text("\(x.map { so($0, n) + dv } ?? "Chưa đo")  →  \(y.map { so($0, n) + dv } ?? "Chưa đo")") }
        }
        return VStack(spacing: 11) {
            The("Trước  →  sau khi tắt") {
                h("Pin", { $0.mA }, 0, " mA"); Ke(); h("CPU bận", { $0.cpu }, 1, "%"); Ke(); h("RAM trống", { $0.ram }, 0, " MB"); Ke()
                h("Tiến trình", { Double($0.soTT) }, 0, ""); Ke(); h("Đánh thức mỗi giây", { $0.thuc }, 1, "")
            }
            if let b = m.banDo.first { The("Lần đo mới nhất, \(so(b.phut)) phút") { ForEach(b.dinh, id: \.self) { Hang($0) { EmptyView() }; Ke() } } }
        }
    }
}
