// Tải bộ phát AetherEngine và các thư viện kèm theo cho mục Xem phim (chỉ trên máy Mac, lúc npm ci).
// Không lưu mã người khác vào kho: mỗi thứ ghim đúng bản và kiểm mã SHA-256 / mã commit trước khi dùng.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const EP = process.argv.includes('--ep'); // chạy thử trên máy không phải Mac
if (process.platform !== 'darwin' && !EP) process.exit(0);

const AETHER = { ban: '7.87.0', commit: '5e6a6ca964baa62ad8131952d6800f842d9d5b8d' };
const DOVI = '3d77238a9be6d07d1a27c1b6bc8080e10bb3cbf7';
const FFMPEG = '4.5.0';
const ZIP = {
  AetherLibavcodec: 'cda2acb50b38161e889a009532187e95195f973383b21e8895b7c85df8b388d5',
  AetherLibavformat: '643235ebe5267ce7c00ff12f42f716287c3ff5bcfbf2b5b8b8546d46cfca6f0c',
  AetherLibavutil: '95efaf91d17e806c3a7747b3ae5e39618db3740d9eb4f2be732ac514c4e718a0',
  AetherLibswresample: '09fd50b861c6865524075507347f9b675373a4cb3a08512fe961bd243e605476',
  AetherLibswscale: '7add6d884728cd8dfe7283c834ccc0dbd8684732c015f6eb9a9407a0290e331a',
  AetherLibdav1d: '6eb2d99e26b66893d2e5fbd67ba60ff9cec81c9594cd413aa6cbaa7dac5f7e6b',
  AetherLibavfilter: '3853cefab624fee3766d036a7dc33e32c8f11b1b6895ff323b7f301c5b56e4c4',
  AetherLibzimg: '3bea651549586bf7d2a66384d137d063d287ec2550fe6ee135a94871afcbb0e6',
  AetherLibzvbi: '49c8be306f240fcf2dcc599a6fbd9e307e8108737533f30f4125066b8b92a95f',
};
const DOVI_TEP = {
  'ios-arm64/libdovi.a': '2437b4c2891330e81ee2152a4fb5b5a7d90be0bebe87c979b380d209dbd97260',
  'ios-arm64_x86_64-simulator/libdovi.a': '0ef17073508811586b6b27a27b7dfa60337121e2ad6971eca8557b38a60c963d',
  'ios-arm64/Headers/dovi.h': '4da974afa78b19fbee62b3dff3abd1704d797907324b3abff5237eaf10fec1c8',
};

const goc = path.join(__dirname, '..', 'modules', 'xem-phim', 'aether');
const dau = path.join(goc, '.da-tai');
const dauMoi = [AETHER.commit, FFMPEG, DOVI, '2'].join(' ');
if (fs.existsSync(dau) && fs.readFileSync(dau, 'utf8') === dauMoi) process.exit(0);

const tam = path.join(goc, '.tam');
for (const d of ['nguon', 'khung', 'dovi-headers', '.tam']) fs.rmSync(path.join(goc, d), { recursive: true, force: true });
for (const d of ['nguon', 'khung', 'dovi-headers', '.tam']) fs.mkdirSync(path.join(goc, d), { recursive: true });

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function tai(url, tep, ma) {
  execFileSync('curl', ['-fsSL', '--retry', '5', '--retry-delay', '3', '--retry-all-errors', '-o', tep, url], { stdio: 'inherit' });
  if (ma && sha(tep) !== ma) throw new Error(`Sai mã kiểm: ${url}`);
}

// 1. Nguồn AetherEngine (địa chỉ theo mã commit nên nội dung không đổi được)
const tgz = path.join(tam, 'ae.tgz');
tai(`https://codeload.github.com/superuser404notfound/AetherEngine/tar.gz/${AETHER.commit}`, tgz);
execFileSync('tar', ['-xzf', tgz, '-C', tam]);
fs.renameSync(path.join(tam, `AetherEngine-${AETHER.commit}`, 'Sources', 'AetherEngine'), path.join(goc, 'nguon', 'AetherEngine'));
fs.copyFileSync(path.join(tam, `AetherEngine-${AETHER.commit}`, 'LICENSE'), path.join(goc, 'nguon', 'LICENSE'));

// Bundle.module chỉ có khi dựng bằng SwiftPM: đổi sang gói tài nguyên của pod.
const atmos = path.join(goc, 'nguon', 'AetherEngine', 'Audio', 'Spatial', 'AtmosOutputActivator.swift');
const cu = 'Bundle.module.url(forResource: "silent-atmos", withExtension: "mp4")!';
let s = fs.readFileSync(atmos, 'utf8');
if (s.split(cu).length !== 2) throw new Error('AetherEngine đã đổi mã, xem lại scripts/tai-aether.js');
s = s.replace(cu, 'Bundle(url: Bundle.main.url(forResource: "AetherEngineRes", withExtension: "bundle")!)!.url(forResource: "silent-atmos", withExtension: "mp4")!');
fs.writeFileSync(atmos, s);

// 2. FFmpeg (khung động, LGPL)
// Gói gốc ghi "cần iOS 26.0" trong Info.plist dù mã máy dựng cho iOS 16, và bọc thêm vỏ fat quanh đúng một kiến trúc.
// Sửa cả hai cho giống mọi khung khác trong app. Tệp chưa ký nên sửa được.
function chuanKhung(ten) {
  for (const lat of ['ios-arm64', 'ios-arm64_x86_64-simulator']) {
    const d = path.join(goc, 'khung', `${ten}.xcframework`, lat, `${ten}.framework`);
    const ip = path.join(d, 'Info.plist');
    const cu = fs.readFileSync(ip, 'utf8');
    const moi = cu.replace(/(<key>MinimumOSVersion<\/key>\s*<string>)[^<]+/, (_, a) => `${a}16.0`);
    if (!moi.includes('<string>16.0</string>')) throw new Error(`Không sửa được Info.plist: ${ten} ${lat}`);
    fs.writeFileSync(ip, moi);
    const may = path.join(d, ten);
    if (lat === 'ios-arm64' && fs.readFileSync(may).readUInt32BE(0) === 0xcafebabe && process.platform === 'darwin') {
      execFileSync('lipo', [may, '-thin', 'arm64', '-output', `${may}.mong`]);
      fs.renameSync(`${may}.mong`, may);
      fs.chmodSync(may, 0o755);
    }
  }
}
for (const [ten, ma] of Object.entries(ZIP)) {
  const z = path.join(tam, `${ten}.zip`);
  tai(`https://github.com/superuser404notfound/FFmpegBuild/releases/download/${FFMPEG}/${ten}.xcframework.zip`, z, ma);
  execFileSync('unzip', ['-q', z, '-d', path.join(goc, 'khung')]);
  fs.rmSync(z);
  if (!fs.existsSync(path.join(goc, 'khung', `${ten}.xcframework`, 'Info.plist'))) throw new Error(`Thiếu ${ten}`);
  chuanKhung(ten);
}

// 3. LibDovi: chỉ lấy phần iOS, tự ghi lại Info.plist; header để riêng để chỉ có một bản module Dovi.
const dovi = path.join(goc, 'khung', 'Dovi.xcframework');
for (const [tep, ma] of Object.entries(DOVI_TEP)) {
  const ra = tep.endsWith('.h') ? path.join(goc, 'dovi-headers', 'dovi.h') : path.join(dovi, tep);
  fs.mkdirSync(path.dirname(ra), { recursive: true });
  tai(`https://raw.githubusercontent.com/superuser404notfound/LibDovi/${DOVI}/Dovi.xcframework/${tep}`, ra, ma);
}
fs.writeFileSync(path.join(goc, 'dovi-headers', 'module.modulemap'), 'module Dovi {\n    header "dovi.h"\n    export *\n}\n');
const khuc = (id, arch, sim) => `<dict><key>BinaryPath</key><string>libdovi.a</string><key>LibraryIdentifier</key><string>${id}</string><key>LibraryPath</key><string>libdovi.a</string><key>SupportedArchitectures</key><array>${arch.map((a) => `<string>${a}</string>`).join('')}</array><key>SupportedPlatform</key><string>ios</string>${sim ? '<key>SupportedPlatformVariant</key><string>simulator</string>' : ''}</dict>`;
fs.writeFileSync(
  path.join(dovi, 'Info.plist'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>AvailableLibraries</key><array>${khuc('ios-arm64', ['arm64'])}${khuc('ios-arm64_x86_64-simulator', ['arm64', 'x86_64'], true)}</array><key>CFBundlePackageType</key><string>XFWK</string><key>XCFrameworkFormatVersion</key><string>1.0</string></dict></plist>\n`,
);

fs.rmSync(tam, { recursive: true, force: true });
fs.writeFileSync(dau, dauMoi);
console.log(`Đã tải AetherEngine ${AETHER.ban}, FFmpeg ${FFMPEG}, LibDovi`);
