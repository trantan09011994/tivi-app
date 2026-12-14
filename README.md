# Xem Tivi

App iPhone xem VTV, THVL, HTV và đài địa phương, chỉ dùng riêng. Chỉ dùng luồng miễn phí chính thức (VTVgo, vtv.vn, htvc.com.vn), dự phòng là trang xem của đài. Kết quả dò nguồn: do-link.md.
Build: GitHub Actions (.github/workflows/ios-ipa.yml) tạo XemTivi.ipa chưa ký ở nhánh `ipa`, cài bằng AltStore.

## Ghi chương trình (1.3)

- `src/rec/media.ts` tách hình và tiếng từ từng đoạn HLS rồi ghép thẳng vào MP4, không nén lại. `recorder.ts` là vòng tải, `store.ts` lo file và Thư viện ảnh.
- Mỗi đoạn tải xong được ghi ngay xuống máy kèm một dòng sổ chỉ mục, nên app bị tắt ngang vẫn cứu được phần đã ghi ở lần mở sau.
- `scripts/patch-native.js` sửa vài chỗ trong expo-video (cửa sổ nhỏ bay về khung hình) và expo-screen-orientation (không nháy ngang khi về dọc, ẩn thanh vuốt thoát khi xem ngang). Hai thư viện này vì vậy được dịch từ mã nguồn.

## Cài đặt (1.4)

- `src/prefs.ts` giữ mọi lựa chọn (AsyncStorage, khóa `cai-dat`) và tính ra danh sách kênh đang hiện. Đài mới ở bản sau tự chèn đúng chỗ, không làm mất thứ tự đã lưu.
- `src/Settings.tsx` là trang cài đặt, `src/DragList.tsx` là danh sách kéo tay nắm để đổi chỗ, tự cuộn khi kéo tới mép.
- `src/build.ts`: GitHub ghi mã commit vào lúc build.
- Bộ ghi bỏ đoạn tải dở hoặc trang báo lỗi rồi tải lại, bỏ đoạn máy chủ phát lặp, theo được khi đài đánh số đoạn lại từ đầu.
