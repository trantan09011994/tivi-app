# Kênh khác: kết quả dò (16/12/2026)

Thử từ PC Windows, mạng trong nước, không Referer/Origin, không đăng nhập. Mỗi kênh: lấy luồng qua API VTVgo `playback/source` (như `src/api.ts`), tải playlist + 1 đoạn, thấy dữ liệu MPEG-TS (byte đầu 0x47), không `EXT-X-KEY`, `drmTypeID: none`, chỉ nguồn `isVip: 0`.

## Dò được

| id | Tên | Nhãn | Cách phát | Dự phòng | Ngôn ngữ | Thử |
|---|---|---|---|---|---|---|
| antv | Truyền hình Công an Nhân dân (ANTV) | ANTV | vtvgo `89`, slug `truyen-hinh-cong-an-nhan-dan` | 3 máy chủ | Việt | 16/12 |
| qpvn | Truyền hình Quốc phòng Việt Nam | QPVN | vtvgo `103`, slug `truyen-hinh-quoc-phong-viet-nam` | 4 máy chủ | Việt | 16/12 |
| vtv5tnb | VTV5 Tây Nam Bộ | VTV5 TNB | vtvgo `7`, slug `vtv5-tay-nam-bo` | 2 máy chủ | Việt (có tiếng Khmer) | 16/12 |
| vtv5tn | VTV5 Tây Nguyên | VTV5 TN | vtvgo `163`, slug `vtv5-tay-nguyen` | 2 máy chủ | Việt/dân tộc | 16/12 |
| fvuive | VTVgo Vui vẻ | Vui vẻ | vtvgo `vtvgo-fast-vui-ve`, slug `vtvgo-vui-ve` | không | Việt | 16/12 |
| fphim | VTVgo Phim truyện | Phim | vtvgo `vtvgo-fast-phim-truyen`, slug `vtvgo-phim-truyen` | không | Việt | 16/12 |
| ftailieu | VTVgo Phim tài liệu | Tài liệu | vtvgo `vtvgo-fast-tai-lieu`, slug `vtvgo-phim-tai-lieu` | không | Việt | 16/12 |
| fcanhac | VTVgo Ca nhạc | Ca nhạc | vtvgo `vtvgo-fast-ca-nhac`, slug `vtvgo-ca-nhac` | không | Việt | 16/12 |
| fgameshow | VTVgo Game show | Game show | vtvgo `vtvgo-fast-game-show`, slug `vtvgo-game-show` | không | Việt | 16/12 |
| fdulich | VTVgo Du lịch | Du lịch | vtvgo `vtvgo-fast-du-lich`, slug `vtvgo-du-lich-trai-nghiem-kham-pha` | không | Việt | 16/12 |
| fsuckhoe | VTVgo Sức khỏe | Sức khỏe | vtvgo `vtvgo-fast-suc-khoe-nguoi-gia`, slug `vtvgo-suc-khoe` | không | Việt | 16/12 |
| fthieunhi | VTVgo Thiếu nhi | Thiếu nhi | vtvgo `vtvgo-fast-thieu-nhi`, slug `vtvgo-thieu-nhi` | không | Việt | 16/12 |

Ghi chú:
- Tất cả cùng API và cùng điều kiện với VTV1-10 (cùng rủi ro điều khoản VTVgo như do-link.md). Không cần header đặc biệt.
- 8 kênh `f*` là kênh FAST (phát lặp danh mục) của VTVgo, chỉ có một nguồn, địa chỉ `fast-channel-stg.vtvdigital.vn/playout/channels/auto-*/master.m3u8` (tên máy chủ có "stg" nên có thể đổi). Chúng là chuỗi nội dung, không phải đài truyền hình có lịch phát; EPG VTVgo có thể trống. Cân nhắc có đưa vào hay không.
- Logo lấy từ danh mục VTVgo (`catalogs/with-channels`), lưu `assets/logo/<id>.png` cao 120px, nền trong suốt.
- Hà Nội 1, Hà Nội 2 đã có trong app (dp111, dp17).

## Không được

| Kênh | Lý do |
|---|---|
| Quốc hội TV | `quochoitv.vn`, `qh.vn`, `truyenhinhquochoi.vn` không kết nối được từ máy này (timeout/không phân giải). Không có trên VTVgo. Chưa thấy luồng công khai. |
| Nhân Dân TV | Tuổi Trẻ (16/01/2025) đưa tin ngừng phát sóng cùng VOVTV và 13 kênh VTC. Không có trên VTVgo. |
| VOVTV | Như trên; `vovtv.vn` không phân giải. |
| VTC1..VTC16 | Ngừng phát sóng 01/2025; `vtc.vn` chuyển về `vtc.org.vn` (không còn trang xem trực tiếp). Không có trên VTVgo. |
| VNews (TTXVN) | `vnews.gov.vn` nay là Trung tâm Nội dung số (trang tin). `/truc-tiep` không có trình phát; chỉ thấy video theo yêu cầu (VOD), không có luồng trực tiếp. |
| Vietnam Today | Có trên VTVgo (`vietnamtoday`, thử phát được) nhưng nói tiếng Anh, không phụ đề Việt. Mã nếu muốn: vtvgo `vietnamtoday`, slug `vietnam-today`. |
| KBS World, Arirang, NHK World, DW, CGTN | Tiếng Anh/Hàn/Trung, không có phụ đề tiếng Việt cố định trên luồng; không đạt tiêu chí. Không thử luồng. |
| VOA/RFI tiếng Việt | Không có luồng truyền hình chính thức trực tiếp tìm thấy. |
| Vĩnh Long (THVL1-5), HTV | Đã có sẵn trong app. |
| Kênh VTVcab, SCTV, Msky, Livestream | Mục trống/không công khai trong danh mục webPC, bỏ qua. |
