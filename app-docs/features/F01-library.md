# F01 — Thư viện

[Mục lục](../README.md) · [Dữ liệu](../03-data.md) · [UX](../04-ux.md) · [Tiếp: Reader](F02-reader.md)

Nhu cầu: dán nội dung tiếng Anh của mình và quay lại học. Đầu vào title, sourceText, tags tùy chọn. Đầu ra Material, Segment, ReadingProgress. Dùng hồ sơ ngôn ngữ hiện tại. Giới hạn đã duyệt là 120 đơn vị UTF-16 cho tiêu đề đã bỏ khoảng trắng đầu/cuối và 30.000 đơn vị UTF-16 cho văn bản gốc nguyên trạng. Từ chối đầu vào toàn khoảng trắng. MVP không import ngoài.

Luồng: Library → thêm → validate → chia câu → lưu material+segments trong transaction → Reader. Chia câu tiếng Anh bằng processor xác định, test viết tắt, số thập phân, dấu câu, xuống dòng; giữ offset chính xác, không phụ thuộc AI. Tìm theo title/tags không phân biệt hoa thường; mới cập nhật trước, lọc archive. Sửa metadata không vô hiệu nội dung; sửa văn bản theo vòng đời version trong 03, cảnh báo annotation/audio cũ trở thành lịch sử. Archive đảo ngược được. Xóa bài cần xác nhận và ẩn khỏi cả Đang học lẫn Lưu trữ. Xóa mềm giữ lịch sử luyện tập đã nộp và các tham chiếu liên quan.

Ở T02, sau khi lưu, editor hiển thị bản xem trước của tài liệu đã lưu và có nút về Thư viện. Reader và điều hướng đọc đầy đủ thuộc T03. Khi sửa nguồn, giữ câu của các phiên bản cũ và snapshot đã được tính năng khác lưu. Phần văn bản gốc đầy đủ thuộc phiên bản hiện hành. Tiến độ đặt về câu đầu của phiên bản mới.

## Nghiệm thu
- F01-A1: tạo material hợp lệ, segment đúng thứ tự và khớp slice nguồn; mở lại app vẫn còn.
- F01-A2: từ chối rỗng/quá dài, không ghi dở; transaction lỗi không để segment mồ côi.
- F01-A3: sửa metadata giữ version; sửa nguồn tăng version, giữ tham chiếu cũ, reset tiến độ.
- F01-A4: archive ẩn khỏi danh sách hoạt động; restore hiện lại; lịch sử luyện còn xem được.
- F01-A5: tìm/lọc, empty và lỗi storage hoạt động offline.
- F01-A6: hủy xác nhận giữ nguyên bài; xác nhận xóa ẩn bài khỏi cả hai danh sách và giữ lịch sử đã nộp.
