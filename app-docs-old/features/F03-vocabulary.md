# F03 — Từ vựng

[Mục lục](../README.md) · [Reader](F02-reader.md) · [Ôn tập](F07-review.md) · [Dữ liệu](../03-data.md) · [AI](../05-ai-audio.md)

Nhu cầu: lưu từ/cụm có ngữ cảnh và ôn sau. Thêm thủ công hoặc chọn Reader; bắt buộc term, nghĩa/ghi chú tùy chọn, type word/phrase/idiom. Cho lưu khi thiếu nghĩa; chỉ tạo thẻ khi sense có nghĩa không rỗng. Chuẩn hóa tiếng Anh: Unicode NFC, trim, gộp khoảng trắng, case-fold theo locale nhất quán; giữ cách viết gốc; không tự stemming. Từ trùng hiện nghĩa hiện có, thêm nghĩa mới hoặc gắn nghĩa cũ; occurrence tham chiếu range chính xác. AI giải thích khi yêu cầu rõ ràng, trả gợi ý sửa được; chỉ lưu khi xác nhận. Danh sách tìm từ/nghĩa, lọc trạng thái; chi tiết nhiều nghĩa và ngữ cảnh nguồn. Người dùng sửa trạng thái học độc lập với lịch ôn. Cờ lưu trữ giữ nguyên trạng thái học, tạm ngưng thẻ và giữ lịch để dùng lại khi khôi phục. Lưu lại một từ đã lưu trữ cần khôi phục mục cũ.

T04 bổ sung tab Từ vựng, chi tiết và form dùng chung với Reader. Form chỉ thêm nghĩa mới hoặc gắn nghĩa cũ sau khi người dùng chọn. Reader nhận diện từ và cụm theo chuỗi chuẩn hóa và ưu tiên offset của ngữ cảnh đã lưu. T06 bổ sung gợi ý AI. T11 dùng thẻ đã tạo để chạy phiên ôn.

Reader mặc định lưu từ hoặc cụm từ khi người dùng bấm **Tô màu và lưu từ**. Từ có nghĩa được liên kết với Flashcard của bài qua ngữ cảnh đã chọn. Nếu đã mở gợi ý nghĩa, nút này xác nhận luôn việc lưu nghĩa đang hiển thị. Từ chưa có nghĩa được lưu kèm ngữ cảnh và có thẻ khi bổ sung nghĩa. Gắn lại cùng đoạn chọn dùng lại ngữ cảnh và thẻ hiện có. Từ đã lưu trữ cần được khôi phục thủ công.

## Nghiệm thu
- F03-A1: lưu thủ công offline; thêm nghĩa sau tạo đúng một thẻ.
- F03-A2: cùng từ hai ngữ cảnh dùng lại vocabulary, occurrence riêng; nghĩa thứ hai giữ riêng.
- F03-A3: AI lỗi giữ nháp; xác nhận không âm thầm ghi đè nghĩa cũ.
- F03-A4: archive/restore ảnh hưởng hàng ôn, giữ lịch sử.
- F03-A5: tìm và thay trạng thái tồn tại sau mở lại; Reader phản ánh trạng thái không trùng entity.
- F03-A6: tô màu từ hoặc cụm từ lưu ngữ cảnh cùng một thao tác khi tùy chọn bật. Từ có nghĩa xuất hiện trong hàng ôn của bài. Từ chưa có nghĩa vào hàng ôn sau khi bổ sung nghĩa.

T15 giữ một thẻ cho mỗi nghĩa và chiều ôn. Reader chỉ lấy occurrence thuộc phiên bản hiện tại. Occurrence thiếu sense ID dùng nghĩa duy nhất nếu có. Khi thiếu nghĩa hoặc còn mơ hồ, danh sách từ của bài dẫn đến Chi tiết từ. Tạm ngưng theo chiều ôn bảo toàn các lịch khác và lịch sử.
