# Dọn Máy 6s
App dọn rác và tắt tiến trình nền cho iPhone 6s (iOS 15, TrollStore, jailbreak rootless).
Mã ở `native/don-may`. Đẩy nhánh `don-may-6s` thì GitHub Actions build, kết quả ở nhánh `ipa-don-may-6s`.
Danh sách tiến trình: `danh-muc.json`. Danh sách cấm đụng: `khoa.h`.
`quyen-app.plist` phải có platform-application kèm ngoại lệ AGXDeviceUserClient, IOSurfaceRootUserClient (giống TrollStore): app no-sandbox thiếu nó thì văng ngay trên 6s (1.0).
