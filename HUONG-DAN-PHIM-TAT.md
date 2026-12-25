# Phím tắt "Tải Video" cho Xem Tivi 4.4

**Từ bản 4.9:** bảng Chia sẻ đã có sẵn mục **Tải Video** cho link video, không cần tạo phím tắt nữa. Chỉ cần phím tắt nếu muốn gửi ảnh, video từ app Ảnh sang máy tính ngay trong bảng Chia sẻ, hoặc khi cài bản không có mục Chia sẻ.

Tạo một lần trong app **Phím tắt** trên iPhone. Sau đó, khi bấm **Chia sẻ** trong TikTok, Safari hay app Ảnh, bạn sẽ thấy dòng "Tải Video".

Mình không gửi sẵn được file .shortcut. iOS chỉ nhận file đã ký trên máy Mac, nên bạn phải tạo tay theo các bước dưới.

## Các bước

1. Mở app **Phím tắt**, bấm **+** ở góc trên. Đặt tên là **Tải Video**.
2. Bấm **ⓘ** ở dưới, bật **Hiện trong Bảng chia sẻ**.
   - Ở dòng "Nhận", chỉ chọn: **URL, Văn bản, Hình ảnh, Phương tiện**.
3. Thêm tác vụ **Lấy URL từ Đầu vào**, đầu vào là "Đầu vào phím tắt".
4. Thêm tác vụ **Nếu**, điều kiện là "URL" **có giá trị bất kỳ**.
5. Trong nhánh **Nếu**:
   - thêm **Lấy mục từ Danh sách**, chọn Mục đầu tiên;
   - thêm **Mã hóa URL**;
   - thêm **Mở URL**, gõ `xemtivi://taivideo?url=`, rồi chèn biến "Văn bản đã mã hóa URL" ngay sau dấu `=`.
6. Trong nhánh **Nếu không** (khi bạn chia sẻ ảnh hoặc video từ app Ảnh):
   - thêm **Lưu tệp**, đầu vào là "Đầu vào phím tắt", tắt **Hỏi nơi lưu**;
   - chọn thư mục **Trên iPhone › Xem Tivi › Gửi PC**;
   - thêm **Mở URL** với `xemtivi://guipc`.
7. Bấm **Xong**.

## Cách dùng

- **Link video:** bấm Chia sẻ › Tải Video. Xem Tivi mở thẳng màn Tải Video, link đã điền sẵn và tải luôn.
- **Ảnh hoặc video trong app Ảnh:**
  1. Chọn nhiều tấm.
  2. Bấm Chia sẻ › Tải Video.
  3. Xem Tivi mở màn Tải Video và gửi sang TaiVideoPC.exe. Máy tính phải bật app và dùng cùng Wi-Fi.
  4. Gửi xong không lỗi thì file trong "Gửi PC" tự xóa.
- Thư mục "Gửi PC" chỉ hiện sau khi mở Xem Tivi 4.4 lần đầu.

## Lưu ý

- **Chất lượng:** Phím tắt thường giữ file gốc (ảnh HEIC, video MOV). Mình chưa thử được trên máy thật.
  - Nếu thấy file bị nén, dùng nút chọn ảnh có sẵn trong Tải Video (thanh "Gửi nhanh với máy tính"). Nút này lấy bản gốc, không nén.
- **Video dài:** video rất dài (vài GB) có thể làm Phím tắt báo hết bộ nhớ, vì Phím tắt chạy trong bảng Chia sẻ bị iOS giới hạn bộ nhớ.
  - Gặp trường hợp này thì dùng nút chọn ảnh trong Tải Video.
