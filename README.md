# Xem Tivi

App iPhone xem VTV, THVL, HTV và đài địa phương, chỉ dùng riêng. Chỉ dùng luồng miễn phí chính thức (VTVgo, vtv.vn, htvc.com.vn), dự phòng là trang xem của đài. Kết quả dò nguồn: do-link.md.
Build: GitHub Actions (.github/workflows/ios-ipa.yml) tạo XemTivi.ipa chưa ký ở nhánh `ipa`, cài bằng AltStore.

## Ghi chương trình (1.3)

- `src/rec/media.ts` tách hình và tiếng từ từng đoạn HLS rồi ghép thẳng vào MP4, không nén lại. `recorder.ts` là vòng tải, `store.ts` lo file và Thư viện ảnh.
- Mỗi đoạn tải xong được ghi ngay xuống máy kèm một dòng sổ chỉ mục, nên app bị tắt ngang vẫn cứu được phần đã ghi ở lần mở sau.
- `scripts/patch-video.js` sửa một dòng của expo-video để cửa sổ nhỏ bay về khung hình khi mở lại app. expo-video vì vậy được dịch từ mã nguồn.
