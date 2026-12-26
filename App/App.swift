import UIKit

// Thử BangAnh.swift của Xem Tivi 4.9.7 (chép nguyên tệp): mở bảng, chọn, Thêm / Hủy, kết quả hiện ở nhãn KQ.
@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    window?.rootViewController = VC()
    window?.makeKeyAndVisible()
    return true
  }
}

class VC: UIViewController {
  let kq = UILabel()
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    let b = UIButton(type: .system)
    b.setTitle("MO10", for: .normal)
    b.addTarget(self, action: #selector(mo10), for: .touchUpInside)
    let b1 = UIButton(type: .system)
    b1.setTitle("MO1", for: .normal)
    b1.addTarget(self, action: #selector(mo1), for: .touchUpInside)
    kq.text = "KQ chua"
    kq.textColor = .white
    kq.numberOfLines = 0
    let st = UIStackView(arrangedSubviews: [b, b1, kq])
    st.axis = .vertical
    st.spacing = 12
    st.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(st)
    NSLayoutConstraint.activate([st.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 20), st.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20), st.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -20)])
  }
  @objc func mo10() { mo(10) }
  @objc func mo1() { mo(1) }
  func mo(_ n: Int) {
    kq.text = "KQ dang mo"
    let bang = BangAnh(toiDa: n) { [weak self] ds in
      let co = ds.filter { FileManager.default.fileExists(atPath: URL(string: $0)!.path) }
      let kt = ds.compactMap { URL(string: $0).flatMap { UIImage(contentsOfFile: $0.path) } }.map { "\(Int($0.size.width * $0.scale))x\(Int($0.size.height * $0.scale))" }
      self?.kq.text = "KQ \(ds.count) anh, co file \(co.count), co \(kt.joined(separator: " ")) loi=\(BangAnh.loiCuoi)"
    }
    present(bang, animated: true)
  }
}
