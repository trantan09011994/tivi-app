import AVFoundation
import UIKit

extension UIColor {
    static let nen = UIColor(red: 0.055, green: 0.067, blue: 0.078, alpha: 1)
    static let the = UIColor(red: 0.106, green: 0.125, blue: 0.145, alpha: 1)
    static let nut = UIColor(red: 0.165, green: 0.188, blue: 0.216, alpha: 1)
    static let xanh = UIColor(red: 0.184, green: 0.49, blue: 0.882, alpha: 1)
    static let doo = UIColor(red: 0.85, green: 0.24, blue: 0.24, alpha: 1)
    static let mo = UIColor(red: 0.66, green: 0.70, blue: 0.73, alpha: 1)
}

final class NutTron: UIButton {
    init(_ hinh: String, _ chu: String, _ lam: @escaping () -> Void) {
        super.init(frame: .zero)
        var c = UIButton.Configuration.filled()
        c.image = UIImage(systemName: hinh, withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .medium))
        c.cornerStyle = .capsule
        c.baseBackgroundColor = .nut; c.baseForegroundColor = .white
        configuration = c
        accessibilityLabel = chu
        addAction(UIAction { _ in lam() }, for: .touchUpInside)
        widthAnchor.constraint(equalToConstant: 48).isActive = true
        heightAnchor.constraint(equalToConstant: 48).isActive = true
    }
    required init?(coder: NSCoder) { nil }
    var bat = false { didSet { if bat != oldValue { configuration?.baseBackgroundColor = bat ? .xanh : .nut } } }

    /// Nút tròn kèm chữ nhỏ bên dưới.
    func kemChu() -> UIStackView {
        let l = UILabel(); l.text = accessibilityLabel; l.font = .systemFont(ofSize: 12); l.textColor = .white
        l.isAccessibilityElement = false
        let s = UIStackView(arrangedSubviews: [self, l]); s.axis = .vertical; s.alignment = .center; s.spacing = 5
        return s
    }
}

func thanhKieu(_ doi: @escaping () -> Void) -> UISegmentedControl {
    let s = UISegmentedControl(items: Kieu.allCases.map { $0.ten })
    s.selectedSegmentTintColor = .xanh; s.backgroundColor = .nut
    let c = UIFont.systemFont(ofSize: 14, weight: .semibold)
    s.setTitleTextAttributes([.foregroundColor: UIColor.white, .font: c], for: .normal)
    s.selectedSegmentIndex = Kieu.allCases.firstIndex(of: CaiDat.kieu)!
    s.addAction(UIAction { a in
        May.chung.doiKieu(Kieu.allCases[(a.sender as! UISegmentedControl).selectedSegmentIndex]); doi()
    }, for: .valueChanged)
    return s
}

final class NhanDen: UILabel {
    override init(frame: CGRect) {
        super.init(frame: frame)
        font = .systemFont(ofSize: 13, weight: .semibold); textColor = .white
        backgroundColor = UIColor(white: 0, alpha: 0.65); layer.cornerRadius = 8; layer.masksToBounds = true
        isUserInteractionEnabled = true
    }
    required init?(coder: NSCoder) { nil }
    override var intrinsicContentSize: CGSize { let s = super.intrinsicContentSize; return CGSize(width: s.width + 20, height: s.height + 12) }
    override func drawText(in r: CGRect) { super.drawText(in: r.insetBy(dx: 10, dy: 0)) }
}

final class ManChinh: UIViewController {
    private let may = May.chung
    private let xem = AVCaptureVideoPreviewLayer()
    private let trai = NhanDen(), phai = NhanDen()
    private let nenDuoi = UIView()
    private var truoc = UIStackView(), phat = UIStackView()
    private lazy var kieu = thanhKieu { [weak self] in self?.veLai() }
    private lazy var nTieng = NutTron("speaker.wave.2.fill", "Tiếng") { [weak self] in self?.may.doiTieng() }
    private lazy var nDen = NutTron("lightbulb.fill", "Đèn") { [weak self] in self?.may.den(!(self?.may.denBat ?? true)) }
    private let toiMan = UIView()
    private var henToi: Timer?
    private var sangCu: CGFloat = 0.5
    private var dangToi = false

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersStatusBarHidden: Bool { dangToi }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        xem.videoGravity = .resizeAspectFill
        view.layer.addSublayer(xem)

        nenDuoi.backgroundColor = UIColor(white: 0, alpha: 0.6)
        view.addSubview(nenDuoi)
        let chup = UIButton(type: .custom)
        chup.accessibilityLabel = "Bắt đầu phát"
        chup.layer.cornerRadius = 36; chup.layer.borderWidth = 4; chup.layer.borderColor = UIColor.white.cgColor
        let ruot = UIView(); ruot.backgroundColor = .doo; ruot.layer.cornerRadius = 29; ruot.isUserInteractionEnabled = false
        chup.addSubview(ruot); ruot.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([chup.widthAnchor.constraint(equalToConstant: 72), chup.heightAnchor.constraint(equalToConstant: 72),
            ruot.widthAnchor.constraint(equalToConstant: 58), ruot.heightAnchor.constraint(equalToConstant: 58),
            ruot.centerXAnchor.constraint(equalTo: chup.centerXAnchor), ruot.centerYAnchor.constraint(equalTo: chup.centerYAnchor)])
        chup.addAction(UIAction { [weak self] _ in self?.batDau() }, for: .touchUpInside)
        let hang = UIStackView(arrangedSubviews: [NutTron("arrow.triangle.2.circlepath.camera", "Đổi camera") { [weak self] in self?.may.doiCamera() }.kemChu(), chup,
                                                  NutTron("slider.horizontal.3", "Cài đặt") { [weak self] in self?.moCaiDat() }.kemChu()])
        hang.distribution = .equalCentering; hang.alignment = .center
        truoc = UIStackView(arrangedSubviews: [kieu, hang]); truoc.axis = .vertical; truoc.spacing = 16

        let hang2 = UIStackView(arrangedSubviews: [NutTron("arrow.triangle.2.circlepath.camera", "Đổi camera") { [weak self] in self?.may.doiCamera() }.kemChu(),
            nTieng.kemChu(), nDen.kemChu(), NutTron("moon.fill", "Tối màn") { [weak self] in self?.lamToi() }.kemChu(),
            NutTron("slider.horizontal.3", "Cài đặt") { [weak self] in self?.moCaiDat() }.kemChu()])
        hang2.distribution = .equalSpacing
        var c = UIButton.Configuration.filled()
        c.title = "Dừng phát"; c.baseBackgroundColor = .doo; c.baseForegroundColor = .white; c.background.cornerRadius = 14
        c.contentInsets = .init(top: 14, leading: 0, bottom: 14, trailing: 0)
        let dung = UIButton(configuration: c, primaryAction: UIAction { [weak self] _ in self?.may.dungPhat(); self?.henLai() })
        phat = UIStackView(arrangedSubviews: [hang2, dung]); phat.axis = .vertical; phat.spacing = 14; phat.isHidden = true

        toiMan.backgroundColor = .black; toiMan.isHidden = true
        let t = UILabel(); t.text = "Chạm màn hình để sáng lại"; t.numberOfLines = 2; t.textAlignment = .center
        t.textColor = UIColor(white: 0.35, alpha: 1); t.font = .systemFont(ofSize: 15)
        toiMan.addSubview(t)

        for v in [truoc, phat, trai, phai, toiMan, t, nenDuoi] as [UIView] { v.translatesAutoresizingMaskIntoConstraints = false }
        for v in [truoc, phat, trai, phai, toiMan] as [UIView] { view.addSubview(v) }
        let a = view.safeAreaLayoutGuide
        for s in [truoc, phat] {
            NSLayoutConstraint.activate([s.leadingAnchor.constraint(equalTo: a.leadingAnchor, constant: 16), s.trailingAnchor.constraint(equalTo: a.trailingAnchor, constant: -16),
                                         s.bottomAnchor.constraint(equalTo: a.bottomAnchor, constant: -14)])
        }
        NSLayoutConstraint.activate([
            nenDuoi.leadingAnchor.constraint(equalTo: view.leadingAnchor), nenDuoi.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            nenDuoi.bottomAnchor.constraint(equalTo: view.bottomAnchor), nenDuoi.topAnchor.constraint(equalTo: truoc.topAnchor, constant: -14),
            trai.topAnchor.constraint(equalTo: a.topAnchor, constant: 10), trai.leadingAnchor.constraint(equalTo: a.leadingAnchor, constant: 12),
            phai.topAnchor.constraint(equalTo: trai.bottomAnchor, constant: 8), phai.leadingAnchor.constraint(equalTo: trai.leadingAnchor), // góc phải màn 6s bị hỏng một đốm
            toiMan.topAnchor.constraint(equalTo: view.topAnchor), toiMan.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            toiMan.leadingAnchor.constraint(equalTo: view.leadingAnchor), toiMan.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            t.centerXAnchor.constraint(equalTo: toiMan.centerXAnchor), t.centerYAnchor.constraint(equalTo: toiMan.centerYAnchor),
        ])
        phai.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(moMa)))

        xem.session = may.mayAnh.captureSession
        may.khiDoi = { [weak self] in self?.veLai() }
        may.khiMan = { [weak self] toi in if toi { self?.lamToi() } else { self?.sangLai(); self?.henLai() } }
        let biVang = CaiDat.dangPhat // lần trước đang phát mà app mất, giờ tự phát tiếp
        if CaiDat.sangCu > 0 { UIScreen.main.brightness = CaiDat.sangCu; CaiDat.sangCu = 0; DenNen.bat() }
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.sangLai(); self?.may.raNen() }
        nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in DenNen.bat(); self?.may.vaoLai(); self?.henLai() }
        nc.addObserver(forName: UIApplication.willTerminateNotification, object: nil, queue: .main) { [weak self] _ in
            self?.sangLai()
            CaiDat.dangPhat = false; Canh.ghiCai() // người dùng vuốt tắt app thì thôi, không tự mở lại
        }
        AVCaptureDevice.requestAccess(for: .video) { duoc in
            DispatchQueue.main.async { [weak self] in
                self?.may.capNhatMayAnh(); self?.veLai()
                if duoc || ProcessInfo.processInfo.environment["SIMULATOR_UDID"] != nil, CaiDat.tuPhat || biVang { self?.batDau(biVang) }
                #if targetEnvironment(simulator)
                if ProcessInfo.processInfo.environment["TU_PHAT"] != nil { self?.may.batDauPhat(); self?.henLai() }
                if ProcessInfo.processInfo.environment["MO_MA"] != nil { self?.moMa() }
                if ProcessInfo.processInfo.environment["MO_CAI_DAT"] != nil { self?.moCaiDat() }
                #else
                if !duoc { self?.bao("Chưa cho dùng máy ảnh", "Vào Cài đặt của iPhone, chọn Camera 6s rồi bật Camera.") }
                #endif
            }
        }
        veLai()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        CATransaction.begin(); CATransaction.setDisableActions(true); xem.frame = view.bounds; CATransaction.commit()
    }

    private func veLai() {
        if dangToi { return } // màn tối thì không vẽ gì
        let p = may.dangPhat
        if truoc.isHidden != p { truoc.isHidden = p; phat.isHidden = !p; nenDuoi.isHidden = p }
        kieu.selectedSegmentIndex = Kieu.allCases.firstIndex(of: CaiDat.kieu)!
        let chuTrai = NSMutableAttributedString(string: p ? "● Trực tiếp" : "Sẵn sàng")
        if p { chuTrai.addAttribute(.foregroundColor, value: UIColor.doo, range: NSRange(location: 0, length: 1)) }
        trai.attributedText = chuTrai
        phai.text = p ? (may.coNguoiXem ? "Đang xem: 1" : "Mã để xem") : "\(CaiDat.cao)p · \(CaiDat.kieu.ten)"
        nTieng.bat = CaiDat.tieng; nDen.bat = may.denBat; nDen.isEnabled = !CaiDat.camTruoc
    }

    private func batDau(_ biVang: Bool = false) {
        AVCaptureDevice.requestAccess(for: .audio) { _ in
            DispatchQueue.main.async { [weak self] in
                guard let s = self else { return }
                s.may.batDauPhat(); s.henLai()
                if biVang { s.toiSau(10); return } // mở lại sau khi văng thì tối ngay cho mát
                if !UserDefaults.standard.bool(forKey: "daHienMa") { UserDefaults.standard.set(true, forKey: "daHienMa"); s.moMa() }
            }
        }
    }

    private func bao(_ t: String, _ n: String) {
        let a = UIAlertController(title: t, message: n, preferredStyle: .alert); a.addAction(UIAlertAction(title: "Đóng", style: .cancel)); present(a, animated: true)
    }

    private func moCaiDat() { present(boc(ManCaiDat()), animated: true) }
    @objc private func moMa() { if may.dangPhat { present(boc(ManMa()), animated: true) } }
    private func boc(_ v: UIViewController) -> UIViewController {
        let n = UINavigationController(rootViewController: v)
        n.overrideUserInterfaceStyle = .dark; n.navigationBar.prefersLargeTitles = false
        v.navigationItem.leftBarButtonItem = UIBarButtonItem(title: "Xong", primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true); self?.veLai() })
        return n
    }

    // MARK: Tự tối màn hình

    func henLai() {
        henToi?.invalidate(); henToi = nil
        toiSau(CaiDat.toi)
    }
    private func toiSau(_ giay: Int) {
        henToi?.invalidate(); henToi = nil
        guard may.dangPhat, !dangToi, CaiDat.toi > 0 else { return }
        henToi = Timer.scheduledTimer(withTimeInterval: Double(giay), repeats: false) { [weak self] _ in self?.lamToi() }
    }

    /// Màn đen, đèn nền thấp nhất, tắt hình xem trước. Không ai xem thì máy ảnh cũng tắt.
    private func lamToi() {
        guard may.dangPhat, !dangToi else { return }
        presentedViewController?.dismiss(animated: false)
        henToi?.invalidate(); henToi = nil
        dangToi = true; sangCu = UIScreen.main.brightness; CaiDat.sangCu = max(Double(sangCu), 0.05)
        toiMan.isHidden = false; xem.isHidden = true; xem.connection?.isEnabled = false
        UIScreen.main.brightness = 0; DenNen.tat()
        may.hienHinh = false
        setNeedsStatusBarAppearanceUpdate()
    }

    private func sangLai() {
        guard dangToi else { return }
        dangToi = false; CaiDat.sangCu = 0
        if !DenNen.manKhoa { DenNen.bat() } // bấm nút nguồn thì màn do iOS lo
        UIScreen.main.brightness = sangCu
        may.hienHinh = true
        xem.connection?.isEnabled = true; xem.isHidden = false; toiMan.isHidden = true
        setNeedsStatusBarAppearanceUpdate(); veLai()
    }

    func coCham() { if dangToi { sangLai() }; henLai() }
}

/// Bắt mọi lần chạm để tính giờ tự tối; lần chạm đánh thức không bấm nhầm nút nào vì màn đen che hết.
final class CuaSo: UIWindow {
    override func sendEvent(_ e: UIEvent) {
        super.sendEvent(e)
        if e.type == .touches, e.allTouches?.contains(where: { $0.phase == .ended || $0.phase == .cancelled }) == true { (rootViewController as? ManChinh)?.coCham() }
    }
}

@main final class UngDung: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        CaiDat.macDinh(); Canh.batLen()
        let w = CuaSo(frame: UIScreen.main.bounds)
        w.overrideUserInterfaceStyle = .dark; w.tintColor = .xanh
        w.rootViewController = ManChinh(); w.makeKeyAndVisible()
        window = w
        return true
    }

    /// Link cài đặt "xem từ ngoài", quét từ mã trên PC. Luôn hỏi lại trước khi lưu.
    func application(_ a: UIApplication, open u: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        guard let (m, k) = NgoaiNha.docLink(u), let g = window?.rootViewController else { return false }
        let h = UIAlertController(title: "Bật xem từ ngoài?", message: "Camera này sẽ xem được qua \(m). Chỉ đồng ý nếu bạn vừa quét mã trên PC của mình.", preferredStyle: .alert)
        h.addAction(UIAlertAction(title: "Hủy", style: .cancel))
        h.addAction(UIAlertAction(title: "Đồng ý", style: .default) { _ in NgoaiNha.luu(m, k) })
        let hien = { g.present(h, animated: true) }
        if g.presentedViewController != nil { g.dismiss(animated: false, completion: hien) } else { hien() }
        return true
    }
}
