# Nghiên cứu ghi lại chương trình tivi

Đo ngày 14/12/2026 trên PC Windows, mạng trong nước. Chưa viết vào app, chưa thử trên iPhone.

## Kết luận

- **Làm được về kỹ thuật**: tải nguyên các đoạn luồng đài phát ra rồi ghép thành MP4, không nén lại. Hình giữ y như gốc, tiếng khớp, máy gần như không phải xử lý nên ít nóng.
- **Không bảo đảm được 100% nguyên vẹn trên iPhone**: cuộc gọi đến hoặc mất mạng lâu hơn phần đài còn giữ lại thì mất đoạn đó. Không app nào chặn được cuộc gọi.
- **Điều khoản VTVgo cấm ghi lại, HTVC cấm tự ý sao chép nội dung.** Ghi để xem riêng cũng không được cho phép rõ ràng. Cần chủ app tự quyết trước khi làm.

## Kênh nào ghi được

| Kênh | Nguồn | Định dạng | Dung lượng | Đài còn giữ lại |
|---|---|---|---|---|
| VTV1 | vtv.vn 1080p | fMP4, hình và tiếng tách riêng | 1,5 GB/giờ | 10 giây |
| VTV3 (đại diện VTV2-10) | VTVgo 720p | TS | 0,8-1,2 GB/giờ | 20-40 giây |
| THVL1 | VTVgo 720p | TS | 0,9 GB/giờ | 40 giây |
| An Giang 1 | VTVgo 720p | TS | 1,0 GB/giờ | 24 giây |
| HTV7, HTV9, HTVC Phim | 1080p | TS | 0,8-1,1 GB/giờ | 12-16 giây |
| HTV3 | 720p | TS | 1,3 GB/giờ | 17 giây |
| THVL2-5 | trang THVLi | có khoá mã hoá của đài | **không ghi** | - |
| An Giang 2, 3 | trang của đài | chỉ phát trong trang | **không ghi** | - |

Tất cả luồng ghi được đều là H.264 + AAC, không khoá. Dung lượng đo trên vài đoạn gần nhất, thay đổi theo chương trình.

## Đã mô phỏng trên PC

Mỗi lần ghi khoảng 1,5-2,5 phút từ luồng thật, soi lại từng gói hình và tiếng.

| Cách thử | Kết quả |
|---|---|
| VTV3 ghi liền | Đạt: 128 giây, hình tiếng lệch không quá 23 ms, không lỗi |
| HTV7 1080p ghi liền | Đạt: 95 giây, lệch không quá 91 ms, không lỗi |
| VTV1 1080p, ghép hai luồng hình và tiếng | Đạt: 100 giây, không lỗi; phần tiếng cuối ngắn hơn 2 giây do dừng trước, cần cắt cho bằng |
| VTV3 mất mạng 25 giây | Đạt: có mạng lại tải bù đủ, không mất giây nào |
| VTV3 mất mạng 55 giây | Mất 4 đoạn, khoảng 16 giây. Tiếng vẫn khớp |
| HTV7 mất mạng 25 giây | Mất 4 đoạn, khoảng 11 giây. Tiếng vẫn khớp |
| Đang ghi thì app bị tắt, kiểu ghi thẳng một file MP4 | **Hỏng cả file**, không mở được |
| Đang ghi thì app bị tắt, kiểu lưu từng đoạn rồi mới ghép | Giữ được tất cả, chỉ lỗi vài khung ở đoạn cuối đang tải dở |
| Đổi sang máy chủ khác giữa chừng, nối thẳng | Có cảnh báo thời gian; hai máy chủ dùng tần số tiếng khác nhau (44,1 và 48 kHz) nên iPhone dễ lỗi |
| Đổi máy chủ, ghép MP4 theo phần | **Lệch tiếng 12 giây**, không dùng |

Ghép 100 giây hình chỉ mất 0,1-0,2 giây trên PC.

## Cách nên làm

1. Tải đoạn gốc về máy, lưu từng đoạn ngay khi xong; không quay màn hình, không nén lại.
2. Khoá một máy chủ suốt buổi ghi. Buộc phải đổi thì tách thành file phần 2, không nối.
3. Dừng ghi thì ghép sang MP4 bằng bộ ghép viết riêng trong app (AVAssetWriter chế độ giữ nguyên), rồi lưu vào Thư viện. AVFoundation không đọc thẳng file TS rời, nên phải tự tách gói TS: đây là phần khó nhất. ffmpeg-kit đã ngừng bảo trì.
4. Mở lại app sau khi bị tắt thì tự cứu phần đã ghi.
5. Cuối buổi báo rõ: ghi đủ, hay thiếu mấy giây ở phút nào.
6. Cần chỗ trống khoảng 2 lần dung lượng bản ghi trong lúc ghép.

## Ghi ngầm và cuộc gọi (theo quy định iOS, chưa đo trên máy)

- App đang phát tiếng ở nền hoặc cửa sổ nhỏ thì vẫn chạy, nên ghi tiếp được. Phải để kênh đang phát.
- Không phát gì thì iOS cho app ngủ sau khoảng 30 giây: không ghi ngầm kiểu tắt hẳn kênh được.
- Tải nền của hệ thống (background URLSession) dành cho ít file lớn, không gấp. Luồng trực tiếp là hàng nghìn đoạn nhỏ, chỉ tồn tại 10-40 giây, nên không hợp.
- Có cuộc gọi: iOS ngắt tiếng của app, app ở nền có thể bị ngủ. Gọi lâu hơn 10-40 giây là mất đoạn.
- App không được phép chặn cuộc gọi hay thông báo. Người dùng tự bật: **Chế độ máy bay + Wi-Fi** (chắc nhất, nhớ tắt Gọi qua Wi-Fi) hoặc chế độ Tập trung. App chỉ nhắc được trước khi ghi.
- Tài khoản Apple miễn phí: app hết hạn sau 7 ngày, hẹn giờ ghi cũng dừng theo.
- Hẹn giờ ghi: không tin cậy, vì iOS không cho app tự thức đúng giờ để phát. Chỉ làm được thông báo nhắc "sắp tới giờ, bấm để ghi".

## Điều khoản

- VTVgo: cấm ghi, phát lại, phân phối nội dung (xem do-link.md). Áp dụng cho VTV2-10, THVL1, An Giang 1.
- HTVC (kênh HTV, điều khoản HTVC mục 8.3): không được tự ý sao chép, phân phối hay tái sử dụng nội dung.
- vtv.vn (VTV1): chưa đọc được điều khoản về ghi hình.
- Cách chính thức: lịch của VTVgo đánh dấu nhiều chương trình cho xem lại (`catchUpEnabled`), xem lại ngay trên VTVgo, không cần ghi.

## Muốn chắc chắn nhất

Ghi bằng PC đang bật sẵn thì không bị cuộc gọi và không bị iOS cho ngủ. Vẫn vướng điều khoản như trên và vẫn cần mạng ổn định.
