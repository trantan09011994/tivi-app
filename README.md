# Xem Tivi bản iPhone 6s

Bản riêng của Xem Tivi 4.7.2 (tivi-app, commit ea53991) cho iPhone 6s, iOS 15.8.5, cài bằng TrollStore.

- Bản gốc dùng Expo 58, đòi iOS 16.4 nên trên 6s mở lên là bị đóng. Bản này dùng Expo 55 / React Native 0.83, chạy từ iOS 15.1. Đừng nâng Expo lên 56 trở lên.
- Bỏ: ngăn Ứng dụng, thẻ TV360, thẻ VTVgo+, tài khoản VTVgo, widget lịch, nhấn giữ biểu tượng. YouTube chỉ còn trang YouTube.
- VTV dùng luồng miễn phí của VTVgo (VTV1 có thêm luồng 1080p của vtv.vn). THVL1-5, HTV, đài tỉnh và logo giữ như bản gốc.
- Giảm nhẹ: không lớp mờ, chữ trong ô kênh đứng yên, không tự đo dải đen, khung phụ lúc xem 2 kênh lấy 480p, chỉ lấy sẵn link nhóm VTV, trang YouTube tự đóng sau 3 phút rời thẻ.
- `scripts/patch-native.js` vá expo-video và expo-screen-orientation (giữ cách xoay cũ của iOS 15).
- Build: GitHub Actions, nhánh `tivi-6s`, kết quả ở nhánh `ipa-6s`. Máy build tự chặn nếu có phần nào đòi iOS cao hơn 15.8.
