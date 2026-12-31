import CoreImage.CIFilterBuiltins
import UIKit

/// Mã QR và link để mở trên máy xem.
final class ManMa: UIViewController {
    private var trong: UIView?
    private lazy var chon: UISegmentedControl = {
        let c = UISegmentedControl(items: ["Mọi nơi", "Trong Wi-Fi nhà"])
        c.selectedSegmentIndex = 0
        c.addAction(UIAction { [weak self] _ in self?.ve() }, for: .valueChanged); return c
    }()
    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Xem trên máy khác"; view.backgroundColor = .nen
        ve()
    }

    private func ve() {
        trong?.removeFromSuperview()
        let s = UIStackView(); trong = s; s.axis = .vertical; s.spacing = 18; s.alignment = .center
        func chu(_ t: String, _ c: CGFloat, _ m: UIColor) -> UILabel {
            let l = UILabel(); l.text = t; l.font = .systemFont(ofSize: c); l.textColor = m; l.numberOfLines = 0; l.textAlignment = .center; return l
        }
        let ngoai = NgoaiNha.daCai && chon.selectedSegmentIndex == 0
        if NgoaiNha.daCai { s.addArrangedSubview(chon) }
        if let link = ngoai ? NgoaiNha.link : MayChu.link {
            let f = CIFilter.qrCodeGenerator(); f.message = Data(link.utf8)
            if let o = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 8, y: 8)), let g = CIContext().createCGImage(o, from: o.extent) {
                let i = UIImageView(image: UIImage(cgImage: g)); i.layer.magnificationFilter = .nearest
                i.backgroundColor = .white; i.contentMode = .scaleAspectFit; i.accessibilityLabel = "Mã QR để xem camera"
                i.widthAnchor.constraint(equalToConstant: 240).isActive = true; i.heightAnchor.constraint(equalToConstant: 240).isActive = true
                s.addArrangedSubview(i)
            }
            s.addArrangedSubview(chu("Mở Camera trên máy xem, quét mã này rồi bấm vào link. " + (ngoai ? "Ở nhà hay ra ngoài đều dùng link này, nhớ lưu lại." : "Hai máy phải cùng Wi-Fi."), 16, .white))
            s.addArrangedSubview(chu(ngoai ? "Ai có mã này đều xem được camera, đừng gửi cho người lạ." : "Ai có mã này và ở cùng Wi-Fi đều xem được, đừng gửi cho người lạ.", 13, .mo))
        } else {
            s.addArrangedSubview(chu("Máy này chưa vào Wi-Fi. Vào Wi-Fi rồi mở lại màn này.", 16, .white))
        }
        view.addSubview(s); s.translatesAutoresizingMaskIntoConstraints = false
        let a = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([s.topAnchor.constraint(equalTo: a.topAnchor, constant: 24), s.leadingAnchor.constraint(equalTo: a.leadingAnchor, constant: 24),
                                     s.trailingAnchor.constraint(equalTo: a.trailingAnchor, constant: -24)])
    }
}

class ManBang: UITableViewController {
    struct Dong { var ten: String; var gia: String = ""; var lam: (() -> Void)?; var phu: UIView? }
    init() { super.init(style: .insetGrouped) }
    required init?(coder: NSCoder) { nil }
    var nhom: [(dau: String?, cuoi: String?, dong: [Dong])] { [] }

    override func viewDidLoad() { super.viewDidLoad(); tableView.backgroundColor = .nen; tableView.rowHeight = 48 }
    override func numberOfSections(in t: UITableView) -> Int { nhom.count }
    override func tableView(_ t: UITableView, numberOfRowsInSection s: Int) -> Int { nhom[s].dong.count }
    override func tableView(_ t: UITableView, titleForHeaderInSection s: Int) -> String? { nhom[s].dau }
    override func tableView(_ t: UITableView, titleForFooterInSection s: Int) -> String? { nhom[s].cuoi }
    override func tableView(_ t: UITableView, cellForRowAt i: IndexPath) -> UITableViewCell {
        let d = nhom[i.section].dong[i.row]
        let c = UITableViewCell(style: .value1, reuseIdentifier: nil)
        c.backgroundColor = .the; c.textLabel?.text = d.ten; c.detailTextLabel?.text = d.gia; c.detailTextLabel?.textColor = .mo
        c.accessoryView = d.phu; c.selectionStyle = d.lam == nil ? .none : .default
        if d.lam != nil { c.accessoryType = .disclosureIndicator }
        return c
    }
    override func tableView(_ t: UITableView, didSelectRowAt i: IndexPath) { t.deselectRow(at: i, animated: true); nhom[i.section].dong[i.row].lam?() }

    func chon(_ ten: String, _ ds: [(String, () -> Void)]) {
        let a = UIAlertController(title: ten, message: nil, preferredStyle: .actionSheet)
        for (n, k) in ds { a.addAction(UIAlertAction(title: n, style: .default) { [weak self] _ in k(); self?.tableView.reloadData() }) }
        a.addAction(UIAlertAction(title: "Hủy", style: .cancel)); present(a, animated: true)
    }
}

final class ManCaiDat: ManBang {
    private var hen: Timer?
    private let kieu = thanhKieu {}
    private lazy var tieng: UISwitch = {
        let s = UISwitch(); s.isOn = CaiDat.tieng
        s.addAction(UIAction { _ in May.chung.doiTieng() }, for: .valueChanged); return s
    }()

    private func gat(_ bat: Bool, _ lam: @escaping (Bool) -> Void) -> UISwitch {
        let s = UISwitch(); s.isOn = bat
        s.addAction(UIAction { a in lam((a.sender as! UISwitch).isOn) }, for: .valueChanged); return s
    }
    private lazy var tuPhat = gat(CaiDat.tuPhat) { CaiDat.tuPhat = $0 }
    private lazy var tatHan = gat(CaiDat.tatHan) { CaiDat.tatHan = $0 }
    private lazy var canh = gat(CaiDat.canh) { CaiDat.canh = $0; Canh.doiCai() }
    private lazy var chayJb = gat(CaiDat.chayJb) { CaiDat.chayJb = $0; Canh.doiJb() }

    override func viewDidLoad() {
        super.viewDidLoad(); title = "Cài đặt"
        let h = UIView(frame: CGRect(x: 0, y: 0, width: 0, height: 74)); h.addSubview(kieu)
        kieu.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([kieu.leadingAnchor.constraint(equalTo: h.leadingAnchor, constant: 20), kieu.trailingAnchor.constraint(equalTo: h.trailingAnchor, constant: -20),
                                     kieu.bottomAnchor.constraint(equalTo: h.bottomAnchor, constant: -14), kieu.heightAnchor.constraint(equalToConstant: 38)])
        tableView.tableHeaderView = h
    }
    override func viewWillAppear(_ a: Bool) {
        super.viewWillAppear(a); tableView.reloadData()
        hen = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in self?.tableView.reloadSections([3], with: .none) }
    }
    override func viewWillDisappear(_ a: Bool) { super.viewWillDisappear(a); hen?.invalidate() }

    private var daPhat: String {
        guard let b = May.chung.batDau else { return "Chưa phát" }
        let p = Int(Date().timeIntervalSince(b)) / 60
        return p < 60 ? "\(p) phút" : "\(p / 60) giờ \(p % 60) phút"
    }

    override var nhom: [(dau: String?, cuoi: String?, dong: [Dong])] {
        let m = May.chung
        return [
            (nil, "Tự động: mạng khỏe thì nét, mạng yếu thì ưu tiên nhanh. Nhanh dùng hình 540p và mức gửi riêng.", [
                Dong(ten: "Độ phân giải", gia: "\(CaiDat.cao)p", lam: { [weak self] in
                    self?.chon("Độ phân giải", [("1080p, nét nhất, nóng hơn", { CaiDat.cao = 1080; m.apDung() }), ("540p, mát hơn", { CaiDat.cao = 540; m.apDung() })]) }),
                Dong(ten: "Tốc độ khung", gia: "\(CaiDat.khung) hình/giây", lam: { [weak self] in
                    self?.chon("Tốc độ khung", [(15, "15, mát nhất"), (20, "20, vừa đủ"), (30, "30, mượt nhất")].map { k, t in (t, { CaiDat.khung = k; m.apDung() }) }) }),
                Dong(ten: "Mức gửi tối đa", gia: CaiDat.mucGui == 0 ? "Tự động" : "\(CaiDat.mucGui) Mbps", lam: { [weak self] in
                    self?.chon("Mức gửi tối đa", [(0, "Tự động"), (3, "3 Mbps, khoảng 1,4 GB mỗi giờ"), (5, "5 Mbps, khoảng 2,3 GB mỗi giờ"), (7, "7 Mbps, khoảng 3,2 GB mỗi giờ"), (10, "10 Mbps, khoảng 4,5 GB mỗi giờ")].map { k, t in (t, { CaiDat.mucGui = k; m.apDung() }) }) }),
                Dong(ten: "Tiếng", phu: tieng),
                Dong(ten: "Camera", gia: CaiDat.camTruoc ? "Trước" : "Sau", lam: { [weak self] in m.doiCamera(); self?.tableView.reloadData() }),
                Dong(ten: "Tự tối màn hình", gia: CaiDat.toi == 0 ? "Không" : "\(CaiDat.toi) giây", lam: { [weak self] in
                    self?.chon("Tự tối màn hình", [(15, "15 giây"), (30, "30 giây"), (60, "60 giây"), (0, "Không")].map { k, t in (t, { CaiDat.toi = k }) }) }),
            ]),
            ("Camera cố định", "Đừng bấm nút nguồn: khóa máy là iOS ngắt camera. Muốn nghỉ hẳn thì bấm Dừng phát, không thì app bị che quá 3 phút sẽ tự mở lại.", [
                Dong(ten: "Giữ pin trong khoảng", gia: CaiDat.chuMucPin, lam: { [weak self] in
                    self?.chon("Giữ pin trong khoảng", CaiDat.mucPin.map { k, t in (t, { CaiDat.pinCao = k; Canh.doiCai() }) }) }),
                Dong(ten: "Tự phát khi mở app", phu: tuPhat),
                Dong(ten: "Tắt hẳn đèn màn hình", phu: tatHan),
                Dong(ten: "Tự mở lại khi app văng", phu: canh),
                Dong(ten: "Tự chạy sau khi jailbreak", phu: chayJb),
            ]),
            (nil, NgoaiNha.daCai ? nil : "Muốn xem từ ngoài, dùng Camera của máy này quét mã cài đặt trên PC.", [Dong(ten: "Xem từ ngoài", gia: NgoaiNha.daCai ? NgoaiNha.chung.tinhTrang.rawValue : "Chưa cài"), Dong(ten: "Thử đường truyền", lam: { [weak self] in self?.navigationController?.pushViewController(ManThu(), animated: true) })]),
            ("Tình trạng máy", "Máy nóng thì app tự giảm: bớt mức gửi và khung hình (20, 15, 12), độ nét giữ nguyên.", [
                Dong(ten: "Sạc pin", gia: Canh.chuPin),
                Dong(ten: "Tự canh", gia: Canh.chuCanh),
                Dong(ten: "Số lần tự mở lại", gia: "\(Canh.tinh.soLan)"),
                Dong(ten: "Mức nóng", gia: May.tenNong[m.nong]),
                Dong(ten: "Nóng nhất từ lúc phát", gia: May.tenNong[m.nongNhat]),
                Dong(ten: "Nhiệt độ pin", gia: m.docPin().nhiet.map { String(format: "%.1f °C", $0) } ?? "Không đọc được"),
                Dong(ten: "Đã phát", gia: daPhat),
                Dong(ten: "Gửi file số liệu", lam: { [weak self] in
                    let ds = NhatKy.tatCa
                    guard let s = self, !ds.isEmpty else { return }
                    s.present(UIActivityViewController(activityItems: ds, applicationActivities: nil), animated: true)
                }),
            ]),
        ]
    }
}

final class ManThu: ManBang {
    private var kq: DoMang?
    private var dangDo = false
    private var hen: Timer?

    override func viewDidLoad() {
        super.viewDidLoad(); title = "Thử đường truyền"
        May.chung.khiDoXong = { [weak self] k in self?.hen?.invalidate(); self?.kq = k; self?.dangDo = false; self?.tableView.reloadData() }
        thu()
    }
    deinit { hen?.invalidate(); May.chung.khiDoXong = nil }

    private func thu() {
        kq = nil
        dangDo = May.chung.coNguoiXem
        if dangDo {
            May.chung.doMang()
            hen?.invalidate()
            hen = Timer.scheduledTimer(withTimeInterval: 25, repeats: false) { [weak self] _ in self?.dangDo = false; self?.tableView.reloadData() }
        }
        tableView.reloadData()
    }

    private var goiY: (String, Kieu) {
        guard let k = kq else { return ("", .tuDong) }
        return k.mbps < 4 || k.ms > 150 || k.rot > 5 ? ("Mạng yếu, nên chọn Nhanh", .nhanh) : k.mbps < 10 || k.ms > 60 ? ("Mạng vừa, nên để Tự động", .tuDong) : ("Mạng tốt, nên chọn Nét", .net)
    }

    override var nhom: [(dau: String?, cuoi: String?, dong: [Dong])] {
        let lai = Dong(ten: "Thử lại", lam: { [weak self] in self?.thu() })
        if dangDo { return [("Đang đo, chờ vài giây", nil, [])] }
        guard let k = kq else {
            return [(nil, May.chung.coNguoiXem ? "Chưa đo được. Giữ trang xem mở rồi thử lại." : "Bấm nút đỏ để phát, mở trang xem trên máy kia rồi bấm Thử lại. App đo đúng đường truyền giữa hai máy.", [lai])]
        }
        let g = goiY
        return [
            (nil, "Đo giữa máy này và máy đang xem, trong lúc vẫn phát hình.", [
                Dong(ten: "Tốc độ gửi", gia: String(format: "%.0f Mbps", k.mbps)), Dong(ten: "Độ trễ", gia: String(format: "%.0f ms", k.ms)),
                Dong(ten: "Rớt gói", gia: String(format: "%.1f%%", k.rot)), Dong(ten: "Hình đang gửi", gia: String(format: "%.1f Mbps", May.chung.guiMbps)),
            ]),
            (g.0, nil, [Dong(ten: "Dùng \(g.1.ten)", lam: { [weak self] in May.chung.doiKieu(g.1); self?.navigationController?.popViewController(animated: true) }), lai]),
        ]
    }
}
