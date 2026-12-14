// expo-video báo với iOS là không khôi phục được giao diện khi đóng cửa sổ nhỏ, nên hình tắt ngang thay vì bay về khung.
// Trình phát của app vẫn nằm trên màn hình, báo true để iOS chạy đúng hoạt cảnh thu về.
const fs = require('fs');
const f = require.resolve('expo-video/package.json').replace('package.json', 'ios/OrientationAVPlayerViewController.swift');
const s = fs.readFileSync(f, 'utf8');
const a = '    } else {\n      completionHandler(false)\n    }';
const b = '    } else {\n      completionHandler(playerViewController.view.window != nil)\n    }';
const t = s.replace(/\r\n/g, '\n');
if (t.includes(b)) process.exit(0);
if (t.split(a).length !== 2) throw new Error('expo-video đã đổi mã nguồn, xem lại scripts/patch-video.js');
fs.writeFileSync(f, t.replace(a, b));
