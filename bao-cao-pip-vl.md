# Vì sao THVL2-5 không tự ra cửa sổ nhỏ khi thoát app (báo cáo 2.4)

## Kết luận ngắn

Không phải lỗi của app. iPhone **không cho** video nằm trong một trang web tự ra cửa sổ nhỏ khi vuốt về màn hình chính. Muốn có cửa sổ nhỏ, người xem phải tự chạm. Các kênh khác tự ra được vì app phát chúng bằng trình phát riêng của iPhone. THVL2-5 thì không phát bằng trình phát đó được, vì đài khóa luồng (HLS mã hóa AES-128, chữ ký theo từng máy).

Bản 2.4 đi đường vòng mà iPhone cho phép: bấm nút **Toàn màn hình** ở THVL2-5 (khi cầm dọc) để mở trình phát iPhone. Trong trình phát đó vuốt thoát app thì iPhone tự ra cửa sổ nhỏ. Chỉ kiểm được thật trên iPhone.

## 1. Nguyên nhân kỹ thuật

- Các kênh tự ra cửa sổ nhỏ (VTV, HTV, THVL1…) phát bằng trình phát gốc của iPhone (AVKit, qua expo-video). Trình phát này có chế độ "tự vào cửa sổ nhỏ khi app về nền" (`canStartPictureInPictureAutomaticallyFromInline`). App đã bật chế độ đó.
- THVL2-5 phát bằng thẻ `<video>` trong trang thvli.vn, chạy trong WKWebView. Kỹ sư Apple (DTS) trả lời đúng câu hỏi này trên diễn đàn Apple: tự vào cửa sổ nhỏ mà không cần người xem chạm thì phải dùng AVPlayerViewController. Họ cũng nói video phát trong trang (`playsinline`) không được chuyển sang trình phát đó, và sự kiện `visibilitychange` không được tính là người xem chạm.
  https://developer.apple.com/forums/thread/819235
- Kỹ sư WebKit cho biết toàn màn hình và cửa sổ nhỏ đều cần cú chạm của người xem. Khi video đã vào toàn màn hình thì không còn cần nữa.
  https://bugs.webkit.org/show_bug.cgi?id=172051
- Bản 2.3 đã gỡ cờ cấm cửa sổ nhỏ và gửi lệnh `webkitSetPresentationMode('picture-in-picture')` lúc thoát app. Theo người dùng thử, vẫn chỉ có tiếng. Kết quả này khớp với hai nguồn trên: lệnh gửi từ app lúc thoát không có cú chạm nên bị bỏ qua. Nút Cửa sổ nhỏ trong giao diện chạy được vì đó là cú chạm thật của người xem.

## 2. Luồng THVL2-5 là gì (đã mở thử thật trên máy tính ngày 16/12/2026)

Tôi mở trang thvli.vn/live/thvl2-hd … thvl5-hd bằng Chrome trên máy tính, chọn "Tôi từ 18 tuổi trở lên" như app vẫn làm, rồi chỉ ghi lại các yêu cầu mạng của trang.

| Kênh | Xem trên máy tính | Hình | Loại luồng |
|---|---|---|---|
| THVL2 | Chạy, 30 giây không dừng | 1920x1080 | HLS mã hóa AES-128 |
| THVL3 | Chạy, 30 giây không dừng | 1920x1080 | HLS mã hóa AES-128 |
| THVL4 | Chạy, 30 giây không dừng | 1920x1080 | HLS mã hóa AES-128 |
| THVL5 | Chạy, 30 giây không dừng | 1920x1080 | HLS mã hóa AES-128 |

Cách trang lấy luồng:
- Trang hỏi api.thvli.vn (`get_play_info`, `drm_ver=2`), nhận về link `live.thvli.vn/thvlN/playlist.m3u8?sig=…`. Mỗi kênh có 3 mức 1080p, 720p, 480p, nằm trong thư mục `thvli-drm`.
- Từng đoạn video bị mã hóa (`#EXT-X-KEY:METHOD=AES-128`). Khóa giải mã lấy từ `drm.thvli.vn/hls.key` kèm chữ ký `sig`.
- Chữ ký `sig` ghi trong nó trình duyệt nào xin (dev), địa chỉ mạng của người xem (cip) và giờ cấp. Tức là đài khóa luồng theo từng người xem, từng máy.
- Đây không phải FairPlay hay Widevine (không có máy chủ cấp phép riêng), nhưng là lớp bảo vệ đài cố ý đặt, có khóa riêng.

Có chuyển sang trình phát của app được không: về kỹ thuật thì trình phát iPhone đọc được HLS AES-128. Nhưng muốn vậy, app phải tự xin link có chữ ký và khóa thay cho trang web của đài, rồi đưa ra ngoài trang để phát. Như vậy là lấy nội dung đài đã khóa ra khỏi trình phát của đài, tức là lách lớp bảo vệ. App từ trước đến nay luôn bỏ qua mọi luồng có khóa (src/api.ts), nên tôi **không làm**. THVL1 không có khóa, nên đang phát bằng trình phát của app và tự ra cửa sổ nhỏ được.

## 3. Các cách còn lại

| Cách | Có làm được không | Hợp lệ không |
|---|---|---|
| (a) Mở video của trang bằng trình phát iPhone (toàn màn hình), rồi vuốt thoát | **Được.** Nhiều người báo trên diễn đàn Apple: từ toàn màn hình vuốt về nền thì cửa sổ nhỏ tự ra. Nhưng vào toàn màn hình cũng cần một cú chạm, nên app không tự làm thay lúc thoát được | Hợp lệ: dùng đúng video và trình phát của trang |
| (b) Chụp lại từng khung hình của trang rồi chiếu lên cửa sổ nhỏ riêng (AVSampleBufferDisplayLayer) | Gần như không: iPhone thường chụp ra màn hình đen với video có khóa; trang web bị iPhone dừng khi app về nền; nặng máy | Chụp hình nội dung đài đã khóa là lách bảo vệ, không làm |
| (c) Phát bằng trình phát gốc như kênh khác | Chỉ được nếu luồng không có khóa. THVL2-5 có khóa AES-128 theo từng người xem nên không được | Không làm |
| (d) Nhắc người xem bấm nút Cửa sổ nhỏ trước khi thoát | Được, đã có từ 2.3 | Hợp lệ |

## 4. Bản 2.4 đã làm

- Ở THVL2-5 khi cầm dọc, nút **Toàn màn hình** giờ mở trình phát iPhone ngay trên video của trang (cách (a)). Ai muốn xem rồi thoát ra để cửa sổ nhỏ tự bật thì xem bằng nút này. Khi cầm ngang thì nút vẫn như cũ.
- Nếu lần thoát trước không ra được cửa sổ nhỏ, lúc quay lại app sẽ nhắc: xem bằng nút Toàn màn hình, hoặc bấm nút Cửa sổ nhỏ trước khi thoát. Dòng nhắc có kèm lý do ngắn. Tối đa 3 lần mỗi lần mở app.
- Lúc đang ở trình phát iPhone, app không gửi thêm lệnh cửa sổ nhỏ nữa, để iPhone tự làm.

## Cần thử trên iPhone

1. Mở THVL2, cầm dọc, bấm nút Toàn màn hình (góc phải dưới), rồi vuốt về màn hình chính. Mong đợi: cửa sổ nhỏ tự bật.
2. Mở THVL2 xem trong khung rồi vuốt thoát. Mong đợi: chỉ có tiếng (iPhone không cho), quay lại thì thấy dòng nhắc.

## 5. Bổ sung (người xem hỏi thêm)

**App tự bấm Toàn màn hình lúc thoát app (thử nghiệm trong 2.4).** Lúc bạn bắt đầu vuốt thoát app, app thử tự mở trình phát iPhone cho video THVL2-5. Không được thì app thử mở cửa sổ nhỏ. Quay lại app thì video trở về khung như cũ. Theo quy định của WebKit, mở toàn màn hình cũng cần cú chạm thật của người xem, nên nhiều khả năng iPhone sẽ chặn. Nếu bị chặn, lúc quay lại app sẽ hiện dòng nhắc kèm lý do ngắn (ví dụ `full-NotAllowedError`). Thử trên máy tính thì Chrome chặn đúng như vậy. Phải thử trên iPhone mới biết chắc.

**Vì sao xem THVL2-5 chỉ thấy 720p.** Trang của đài có 3 mức: 1080p, 720p, 480p. Trang tự chọn mức theo mạng và cỡ khung xem, và không có menu chọn chất lượng. Trên máy tính, kể cả khung nhỏ cỡ iPhone (390 điểm), trang mở 480p trước rồi lên 1080p sau vài giây. Trên iPhone, thường là trình phát của chính iPhone chọn mức theo cỡ khung (tính theo điểm ảnh thật) và theo mạng. Khung dọc nhỏ thì hay dừng ở 720p, xoay ngang hoặc toàn màn hình thì thường lên 1080p. App không có cách hợp lệ nào để ép mức trong trang đài. Bản 2.4 hiện độ phân giải đang phát thật trên nút Nguồn (ví dụ "Trang đài · 1080p") để bạn thấy rõ.

**Khung lớn để lên 1080p (2.4).** Khi xem trang đài và Chất lượng xem không đặt 720p, app dựng khung phát của trang ở cỡ 1920x1080 rồi thu nhỏ cho vừa màn hình. Trang đài thấy khung lớn như lúc xem toàn màn hình nên chọn mức 1080p. Thử trên máy tính với THVL4 trong khung cỡ iPhone (390x220): trang tải đoạn 1080p sau 6 giây, khung thường là 9 giây; hình hiện đủ, không lệch. Trên máy tính khung thường cũng lên 1080p, nên khác biệt nhỏ. Trên iPhone, nếu iPhone giới hạn mức theo cỡ khung thì cách này giúp lên 1080p; xem nút Nguồn ("Trang đài · 1080p") để kiểm.

## 6. Bản 2.5 (sau khi thử 2.4 trên iPhone)

Kết quả 2.4 trên iPhone: THVL2-5 vẫn 720p (khung lớn không có tác dụng: iPhone tự chọn mức); nút Toàn màn hình không mở được trình phát iPhone; tự mở lúc thoát báo `no-inline`; xoay ngang lộ phần trang hai bên.

- **1080p:** trang đài cấp cho người xem 3 mức cùng một chữ ký (`thvli-drm/thvlN-1080p|720p|480p/chunks.m3u8`). App đưa cho video của trang địa chỉ mức 1080p thay cho danh sách tự động, giống chọn chất lượng ở menu. Không đổi chữ ký, không lấy khóa. Hình đứng 3 lần trong 30 giây thì trả về tự động. Thử trên máy tính: địa chỉ 1080p trả 200, có đoạn hình và khóa của trang.
- **Nút Toàn màn hình:** lỗi do lớp chặn chạm của app che đúng chỗ nút trong suốt của trang. Đã chừa ô trống cho nút này.
- **Xoay ngang:** khung lớn giờ cùng tỉ lệ màn hình nên phủ kín, hai bên là nền đen.
- **Bỏ mọi dòng chữ nhắc về cửa sổ nhỏ.**
- **THVL1:** app phát qua VTVgo, nơi mức miễn phí cao nhất là 720p. Trang THVLi có THVL1 1080p nhưng cũng bị khóa như THVL2-5, nên nếu chuyển sang trang thì mất tự ra cửa sổ nhỏ khi thoát app.

## 7. Nghiên cứu 2.6: nội dung khác của gói VTV GO PLUS (16/12/2026)
- Danh mục: `content/v21.0/get-home-category` (các hàng chủ đề) + `content/v21.0/vod/list-vod?nodeId=…` (video trong hàng), chi tiết `get-detail-vod?id=…`, tập `vod/episode`, liên quan `vod/relate`. Không cần đăng nhập để đọc danh mục.
- Phát video: `POST live-channel/v21.0/playback/source {id, isVOD:true}` → HLS, drmType none (đã thử tin tức, phim tài liệu nước ngoài "They Called Him Mostly Harmless").
- Xem lại: kênh có `catchUpEnabled`, giữ tối đa 192 giờ (8 ngày), trễ 30 phút; gói PLUS ("VTVPrime-VTVgoPlus") có quyền xem từ đầu (startOver). Lịch: `display/v21.0/epg?channelIDs=3&from=…&to=…`, mỗi chương trình có catchUpEnabled. Cách xin luồng xem lại cụ thể (tham số timeshift) còn phải dò thêm khi làm.
- Nguyên tắc: nội dung nào trả về DRM thì app chỉ mở trang VTVgo, không lách.
- Bản xem trước: xem-truoc-2.6-vtvgo-plus.html (+ .png).
