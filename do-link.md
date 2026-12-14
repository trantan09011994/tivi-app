# Dò luồng trực tiếp chính thức: VTV1-VTV10, THVL1-THVL5

Đo ngày 14/12/2026, khoảng 16:19-16:27 (giờ VN), từ PC Windows, mạng trong nước, trình duyệt sạch, không đăng nhập.

## Kết luận

- **VTV1-VTV10: có đủ** trên VTVgo, miễn phí, không đăng nhập, HLS (.m3u8) không DRM, không mã hóa, H.264 + AAC. Đây là định dạng AVPlayer hỗ trợ; chưa phát thử trên iPhone thật.
- **THVL1: có** trên VTVgo, dưới tên "Truyền hình Vĩnh Long 1".
- **THVL2-THVL5: chỉ phát bằng trang THVLi** (xem mục "THVL2-5 và An Giang"). VTVgo không liệt kê.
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
| THVL2-THVL5 | - | - | không có trên VTVgo |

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

- `https://vtv.vn/truyen-hinh-truc-tuyen/vtv1.htm`: VTV1 miễn phí tới **1080p** (3,6 Mbps; 720p 2,6; 480p 2,0; 360p 0,7), không mã hóa, hạn URL khoảng 1,5 giờ. Địa chỉ nhúng `https://ovp.sohatv.vn/embed?v=JnTu3cwriGGFMFAv` tự chuyển (302) tới luồng khi nơi gọi là app; trình duyệt thì nhận trang web.
- Trang VTV2, 3, 4, 5, 7, VTV Cần Thơ, vtv8.vtv.vn, vtv9.vtv.vn: không thấy luồng nào trong khoảng 14 giây sau khi mở.

## HTV và HTVC (đo 14/12/2026, khoảng 17:00)

Nguồn: trang xem chính thức `https://htvc.com.vn/xem-kenh-<slug>.html`, xem được không cần đăng nhập. Trang ghi sẵn địa chỉ luồng trong ô `link-live`, dạng `https://1011154949.vnns.net/CDN-FPT/<mã>/playlist.m3u8`.

| Kênh | Mã luồng | Mức cao nhất |
|---|---|---|
| HTV1 | HTV1-SD-ABR | 720p |
| HTV2 | HTV2-HD-ABR | 720p |
| HTV3 | HTV3-SD-ABR | 720p |
| HTV4 | HTV4-SD-ABR | 720p |
| HTV5 B Channel | HTV5-HD-ABR | 1080p |
| HTV7 | HTV7-HD-1080p | 1080p |
| HTV9 | HTV9-HD-ABR (thêm VTVgo id 10068, 720p) | 1080p |
| HTV Thể thao | HTV-THETHAO-HD-1080p | 1080p |
| HTVC Gia đình | HTVC-GIADINH-HD-ABR | 1080p |
| HTVC Phim | HTVC-PHIM-HD-ABR | 1080p |
| HTVC Phụ nữ | HTVC-PHUNU-HD-ABR | 1080p |
| HTVC Du lịch, HTVC Thuần Việt | không có luồng mở | mở trang đài |

- 11 kênh đầu: không mã hóa, tải playlist và segment đều 200 khi không gửi mã, không Referer.
- Trình phát của trang có gắn thêm mã `XSignKey`, xin bằng tài khoản viết sẵn trong mã trang. App **không dùng** tài khoản đó. Nếu sau này máy chủ bắt buộc có mã, app chuyển sang mở trang đài.
- HTVC Du lịch, HTVC Thuần Việt và trang HTVm (`htvm.htv.com.vn`) lấy luồng qua API của MyTV có chữ ký `x-api-sign`. Không giả chữ ký, nên không phát thẳng.
- Lịch: `https://htv.vn/ajax/programchannel.api?id=<id>&date=YYYY-MM-DD`, công khai, giờ VN. HTV7 = 2221, HTV9 = 2223, HTV4 = 22214. Chưa thấy lịch công khai của các kênh HTV khác.

## THVL2-THVL5

Trang từng kênh trên THVLi có dạng `https://www.thvli.vn/live/thvl2-hd` (suy từ địa chỉ `thvl1-hd` trong mã trang, chưa mở được để kiểm chứng). Trang hỏi độ tuổi trước, chưa trả lời nên chưa dò luồng.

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

## THVL2-5 và An Giang (đo 14/12/2026, khoảng 18:25-18:40)

- **THVL2-5**: trang `https://www.thvli.vn/live/thvlN-hd`, miễn phí, không đăng nhập, tới 1080p. Luồng bị mã hoá AES-128, khoá lấy từ `drm.thvli.vn` kèm chữ ký do trang tự sinh. App không lấy luồng này ra ngoài, mà phát bằng trình phát của trang và phóng khung phát cho đầy màn hình.
- Quảng cáo đầu của THVLi chạy bằng Google IMA. App để chạy bình thường, chỉ bấm "Bỏ qua" khi quảng cáo đã hiện nút đó.
- Lịch THVL2-5: `https://api.thvli.vn/backend/cm/epg/?channel_id=<id>&schedule_date=YYYY-MM-DD&platform=web`.
- **An Giang 1**: VTVgo, channelId 231, HLS không DRM, 720p / 480p / 360p.
- **An Giang 2, 3**: chỉ có trên `https://angiangtv.vn` (ô chọn kênh: TV = ATV1, TV3 = ATV2, TV2 = ATV3). Máy chủ `tv.angiangtv.vn` trả 403 khi gọi từ ngoài trang, nên app phát bằng trang của đài.
- Lịch An Giang: `https://angiangtv.vn/lichphatsong.php?ngay=YYYY-MM-DD&kenh=TV|TV2|TV3`.

## Đài địa phương (đo 14/12/2026, khoảng 19:10-19:50)

- 33 kênh tỉnh, thành lấy từ VTVgo (cùng API ở trên), HLS không DRM, đa số 720p. Mã kênh nằm trong `src/channels.ts`.
- Lai Châu, Lào Cai, Cao Bằng có máy chủ chỉ phát một mức hình: danh sách là các đoạn luôn, không có danh sách tổng.
- Gia Lai chỉ có 480p. Cần Thơ 1 có một máy chủ trả 404, máy chủ còn lại chạy.
- API lịch báo `TOO_MANY_CHANNELS` khi hỏi 45 kênh, 20 kênh thì được. App chia mỗi lần 20 kênh.
- Chưa dò kênh thứ hai của các tỉnh (Cần Thơ 2, Đồng Tháp 2...).

## Kênh thứ hai, thứ ba của đài địa phương (đo 14/12/2026, khoảng 20:15-20:45)

Cả 34 tỉnh, thành đều đã có ít nhất một kênh trong app. Phần dưới là các kênh phụ, lấy luồng ghi sẵn trong trang công khai của đài, xác nhận bằng logo trên hình.

| Kênh | Trang của đài | Kết quả |
|---|---|---|
| Đồng Tháp 2 (Miền Tây) | thdt.vn/truyen-hinh | Có trong app |
| Cần Thơ 2, Cần Thơ 3 | canthotv.vn/can-tho-2, can-tho-3 | Có trong app |
| Đồng Nai 2 | baodongnai.com.vn | Có trong app |
| Đà Nẵng 2 | danangtv.vn | Có trong app |
| Hà Tĩnh 2 | baohatinh.vn/tv | Luồng trả 404 |
| Gia Lai 2 | gialaitv.vn | Trang không có luồng kênh 2 |
| Tây Ninh 2 | baotayninh.vn | Trang chỉ có kênh 1 |
| Quảng Ngãi, Hưng Yên, Bắc Ninh, Ninh Bình: luồng thứ hai | trang của đài | Là phát thanh hoặc màn hình chờ, không phải kênh truyền hình |
| Bắc Ninh (luồng có chữ ký trong địa chỉ) | bacninhtv.vn | Không dùng, đã có kênh trên VTVgo |

Không tìm được trang xem công khai cho kênh phụ của các đài còn lại.
