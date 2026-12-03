# F02 — Đọc và ghi chú

[Mục lục](../README.md) · [Thư viện](F01-library.md) · [Dữ liệu](../03-data.md) · [Từ vựng](F03-vocabulary.md)

Nhu cầu: đọc, chọn chữ, lưu nghĩa/ghi chú không rời ngữ cảnh. Đầu vào materialId, segment hiện tại, khoảng chọn chính xác. Đầu ra Annotation, ReadingProgress, occurrence tùy chọn qua F03. Reader chỉ hiện version hiện tại; bật/tắt gốc/song ngữ, placeholder thiếu bản dịch, chuyển câu, tiếp tục vị trí. Chọn từ/cụm/cả câu trong một segment. Dùng native selection nếu trả đúng range; nếu không dùng chọn token/cụm với start/end chính xác hoặc thao tác chọn cả câu. Không đoán indexOf khi từ lặp. Highlight chồng lấn render xác định (chỉ báo ghi chú + trạng thái từ); không chỉ dùng màu. Trạng thái từ theo F03; nhận diện qua tài liệu có thể chỉ khớp token/cụm chuẩn hóa chính xác, không bắt buộc lemmatization. Cho sửa/xóa ghi chú thủ công.

Ở T03, Thư viện mở Reader bằng ID từ tài liệu đang hoạt động hoặc từ nút trong bản xem trước. Chọn một từ, hai đầu của một cụm hoặc cả câu. Ghi chú, đánh dấu, vị trí và cỡ chữ được lưu local. Lưu từ vựng thuộc T04. Hiển thị song ngữ và nhập bản dịch thuộc T06. Phần Reader bổ sung theo yêu cầu chủ dự án lưu ba mức giãn dòng Hẹp/Vừa/Rộng. Ghi chú của đoạn được tô màu hiện chữ nhỏ bên trên từ hoặc đầu cụm đã chọn. Có thể mở mục ghi chú để đọc nội dung đầy đủ.

## Nghiệm thu
- F02-A1: chọn từ lặp thứ hai lưu đúng range; test emoji/Unicode giữ slice.
- F02-A2: thêm/sửa/xóa annotation và vị trí đọc còn sau mở lại.
- F02-A3: lưu từ mở F03 kèm từ, context, range; hủy không tạo bản ghi.
- F02-A4: song ngữ hiện bản dịch hiện tại đã lưu; offline/thiếu AI có phương án thủ công.
- F02-A5: version cũ chặn mutation và refresh reader; xử lý item archive/thiếu.

## Chọn chữ để ghi chú

Khi mở bảng chọn chữ, chưa có chữ nào được chọn. Ở chế độ Một từ, chạm một từ để chọn hoặc thay thế từ đang chọn. Ở chế độ Cụm từ, chạm hai đầu của cụm theo thứ tự bất kỳ. App lấy cả phần văn bản ở giữa từ câu gốc. Chọn cả câu là một thao tác riêng. Bảng chỉ cho lưu ghi chú, tô màu, giải nghĩa hoặc thêm từ vựng khi đã chọn xong.

## Chế độ đọc

Reader mặc định chỉ hiện bản gốc. Có thể hiện bản dịch đã lưu cho câu đang đọc, cho câu có ghi chú cá nhân hoặc cho tất cả câu trong phiên bản hiện tại. Nút hiện/ẩn bản dịch cho phép điều chỉnh riêng câu đang đọc. Mở tùy chọn đọc để bật Đọc tập trung, ẩn thanh công cụ và nút chuyển câu trong khi giữ bản dịch, chú thích và thao tác chạm vào câu. Nút hình mắt trên tiêu đề khôi phục công cụ. Chế độ hiện bản dịch và Đọc tập trung áp dụng trong phiên mở Reader.

Trong công cụ của bài, **Ôn từ đã lưu của bài** mở T15 với phạm vi Reader cố định và mặc định Luyện tự do. Phiên dùng occurrence hiện hành của bài. Quay lại Reader giữ nguyên tiến độ đọc.
