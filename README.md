# Camera 6s
App camera giám sát cho iPhone 6s (iOS 15, TrollStore). Swift thuần, WebRTC, nén H.264 bằng chip.
Mã ở `native/camera`. Đẩy nhánh `camera-6s` thì GitHub Actions build, kết quả ở nhánh `ipa-camera-6s`.
Bản 1.0: chỉ xem trong Wi-Fi nhà, trang xem do chính app phục vụ ở cổng 8080, link có khóa.
Bản 1.4, camera cố định: `native/canh` là tiến trình canh chạy quyền root do app mở (TrollStore), giữ pin trong khoảng đã chọn và mở lại app khi văng. Có jailbreak rootless thì tự cài thêm LaunchDaemon để chạy lại sau khi jailbreak. IPA `-du-phong` là bản chạy trong hộp cát, không có phần canh, tắt đèn nền.
`quyen.plist` phải có platform-application: 6s này mở app no-sandbox mà thiếu nó là văng ngay (BatPC thu2, Camera 1.4).
