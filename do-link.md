# Dò luồng trực tiếp chính thức: VTV1-VTV10, THVL1-THVL5

Đo ngày 14/12/2026, khoảng 16:19-16:27 (giờ VN), từ PC Windows, mạng trong nước, trình duyệt sạch, không đăng nhập.

## Kết luận

- **VTV1-VTV10: có đủ** trên VTVgo, miễn phí, không đăng nhập, HLS (.m3u8) không DRM, không mã hóa, H.264 + AAC. Đây là định dạng AVPlayer hỗ trợ; chưa phát thử trên iPhone thật.
- **THVL1: có** trên VTVgo, dưới tên "Truyền hình Vĩnh Long 1".
- **THVL2-THVL5: chưa có kết quả.** VTVgo không liệt kê. Trang THVLi hỏi độ tuổi trước khi vào, chưa trả lời nên chưa thấy luồng nào.
- **Điều khoản VTVgo là điểm vướng** (xem mục cuối).

## Bảng kênh (VTVgo)

Trang: `https://vtvgo.vn/channel/<slug>`. Mọi kênh dưới đây: xem được không cần đăng nhập, `drmType: none`, không có `EXT-X-KEY`, tải được segment, ffprobe đọc được h264 + aac.

| Kênh | channelId | slug | Mức miễn phí |
|---|---|---|---|
| VTV1 | 1 | vtv1 | 720p / 480p / 360p |
| VTV2 | 2 | vtv2 | 720p / 480p / 360p |
| VTV3 | 3 | vtv3 | 720p / 480p / 360p |
| VTV4 | 4 | vtv4 | 720p / 480p / 360p |
| VTV5 | 5 | vtv5 | 720p / 480p / 360p |
| VTV6 | 13 | vtv6 | 720p / 480p / 360p |
| VTV7 | 27 | vtv7 | 720p / 480p / 360p |
| VTV8 | 36 | vtv8 | 720p / 480p / 360p |
| VTV9 | 39 | vtv9 | 720p / 480p / 360p |
| VTV10 | 6 | vtv10 | 720p / 480p / 360p |
| Vĩnh Long 1 (THVL1) | 10009 | truyen-hinh-vinh-long-1 | 720p / 480p / 360p |
| THVL2-THVL5 | - | - | chưa có kết quả |

Bitrate trên máy chủ `vtvgolive-vtv02`: 720p 1,8 Mbps; 480p 1,0 Mbps; 360p 0,7 Mbps. Vĩnh Long 1 (`vtvgolive-ssaimh`): 2,1 / 1,2 / 0,86 Mbps. Với VTV1-VTV10, mức 1080p trên VTVgo là gói trả phí (`isVip: 1`), không đụng tới.

## URL luồng

Trang gọi API để lấy URL, URL không cố định:

```
POST https://api.vtvdigital.org/live-channel/v21.0/playback/source
Content-Type: application/json
{"channelId":"1","platform":"webPC","appVersion":"20261210","deviceId":"<uuid ngẫu nhiên>"}
```

- Gọi từ ngoài trình duyệt, không Origin/Referer, không chữ ký: trả 200 (thử với VTV2).
- Kết quả nằm ở `data.sourceModes[]` (lấy mục `isVip: 0`) -> `multiSource[].sources[].url`. Thường có 2-4 máy chủ, dùng để dự phòng.
- Mẫu URL: `https://vtvgolive-vtv02.vtvdigital.vn/<token>/<hạn>/hls/vtv/live/vtv1/free/master.m3u8`

Token và header:

- Hạn ghi trong URL: khoảng 16 giờ (`vtvgolive-vtv02`), 8-9 giờ (`live-vtv-aws`), 6 giờ (`vtvgolive-ssaimh`).
- Tải lại sau khoảng 7 phút vẫn 200. **Chưa chờ tới lúc hết hạn** để xem máy chủ có chặn thật không. App nên xin URL mới mỗi lần mở kênh và khi luồng báo lỗi.
- Không cần Referer/Origin: không gửi, hoặc gửi sai, đều 200.

## Nguồn phụ: vtv.vn

- `https://vtv.vn/truyen-hinh-truc-tuyen/vtv1.htm`: VTV1 miễn phí tới **1080p** (3,6 Mbps; 720p 2,6; 480p 2,0; 360p 0,7), không mã hóa, hạn URL khoảng 1,5 giờ. URL được trình phát nhúng của trang lấy, chưa tìm cách lấy ngoài trang.
- Trang VTV2, 3, 4, 5, 7, VTV Cần Thơ, vtv8.vtv.vn, vtv9.vtv.vn: không thấy luồng nào trong khoảng 14 giây sau khi mở.

## Lịch phát sóng (EPG)

```
GET https://api.vtvdigital.org/display/v21.0/epg?channelIDs=1,2,3,4,5,13,27,36,39,6,10009&from=2026-12-14&to=2026-12-14
```

- Công khai, không cần header, một lần gọi được nhiều kênh. Có `title`, `description`, `startTime`, `endTime` (giờ UTC, cộng 7).
- Hôm nay đủ cả 11 kênh. Ngày mai gần như trống lúc đo, nên chỉ chắc chắn lịch trong ngày.
- Danh sách kênh + logo: `https://api.vtvdigital.org/display/v21.0/catalogs/with-channels?namespaceID=6a95b9e9cc5bb9fa8eeac4fd&platform=webPC`
- THVL: trang `https://thvl.vn/lich-phat-song` xem được bằng trình duyệt, gọi `lichphatsong.php?ngay=YYYY-MM-DD&kenh=THVL1`. Gọi bằng công cụ ngoài trình duyệt bị 403, nên không nên dựa vào cho app.

## Rủi ro

1. **Điều khoản VTVgo** (API `get-about-privacy`, mục `termsOfUse`): cấm ghi, phát lại, phân phối nội dung VTVgo, cấm dùng cho mục đích thương mại, và cấm trưng bày/phân phối nội dung khi chưa được đồng ý bằng văn bản. Phát luồng trong app riêng, kể cả chỉ để mình xem, không được điều khoản cho phép rõ ràng. Đưa lên App Store hay chia sẻ thì cần xin phép VTV.
2. API này không có tài liệu công khai, VTV có thể đổi hoặc chặn bất cứ lúc nào.
3. Điều khoản nói VTVgo có thể giới hạn vùng theo bản quyền. Chỉ đo từ trong nước.

Cách ít vướng hơn: app mở trang `vtvgo.vn/channel/...` trong WebView, dùng trình phát và quảng cáo của chính VTVgo.
