// Sửa vài chỗ trong mã iOS của thư viện. Thư viện đổi mã thì dừng lại báo, không vá ẩu.
const fs = require('fs');
function patch(pkg, file, pairs) {
  const f = require.resolve(`${pkg}/package.json`).replace('package.json', `ios/${file}`);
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

// Xoay: màn hình đang đứng đúng hướng được phép thì chỉ báo luật mới, không bắt iOS xoay lại.
// Bản gốc mỗi lần mở khóa đều đòi xoay, máy đang khóa dọc sẽ nháy sang ngang rồi mới về dọc.
patch('expo-screen-orientation', 'ScreenOrientationRegistry.swift', [
  [
    '      let windowScene = SceneGeometry.windowScene(for: self.rootViewController?.view)\n',
    `      let actual = SceneGeometry.interfaceOrientation(for: self.rootViewController?.view)
      if actual != .unknown && orientationMask.contains(actual) {
        self.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        if self.currentScreenOrientation != actual {
          self.screenOrientationDidChange(actual)
        }
        return
      }

      let windowScene = SceneGeometry.windowScene(for: self.rootViewController?.view)
`,
  ],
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
