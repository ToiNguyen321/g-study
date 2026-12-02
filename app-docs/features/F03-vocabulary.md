# F03 — Từ vựng

[Mục lục](../README.md) · [Reader](F02-reader.md) · [Ôn tập](F07-review.md) · [Dữ liệu](../03-data.md) · [AI](../05-ai-audio.md)

Nhu cầu: lưu từ/cụm có ngữ cảnh và ôn sau. Thêm thủ công hoặc chọn Reader; bắt buộc term, nghĩa/ghi chú tùy chọn, type word/phrase/idiom. Cho lưu khi thiếu nghĩa; chỉ tạo thẻ khi sense có nghĩa không rỗng. Chuẩn hóa tiếng Anh: Unicode NFC, trim, gộp khoảng trắng, case-fold theo locale nhất quán; giữ cách viết gốc; không tự stemming. Từ trùng hiện nghĩa hiện có, thêm nghĩa mới hoặc gắn nghĩa cũ; occurrence tham chiếu range chính xác. AI giải thích khi yêu cầu rõ ràng, trả gợi ý sửa được; chỉ lưu khi xác nhận. Danh sách tìm từ/nghĩa, lọc trạng thái; chi tiết nhiều nghĩa và ngữ cảnh nguồn. Người dùng sửa trạng thái học độc lập với lịch ôn. Cờ lưu trữ giữ nguyên trạng thái học, tạm ngưng thẻ và giữ lịch để dùng lại khi khôi phục. Lưu lại một từ đã lưu trữ cần khôi phục mục cũ.

T04 bổ sung tab Từ vựng, chi tiết và form dùng chung với Reader. Form chỉ thêm nghĩa mới hoặc gắn nghĩa cũ sau khi người dùng chọn. Reader nhận diện từ và cụm theo chuỗi chuẩn hóa và ưu tiên offset của ngữ cảnh đã lưu. T06 bổ sung gợi ý AI. T11 dùng thẻ đã tạo để chạy phiên ôn.

## Nghiệm thu
- F03-A1: lưu thủ công offline; thêm nghĩa sau tạo đúng một thẻ.
- F03-A2: cùng từ hai ngữ cảnh dùng lại vocabulary, occurrence riêng; nghĩa thứ hai giữ riêng.
- F03-A3: AI lỗi giữ nháp; xác nhận không âm thầm ghi đè nghĩa cũ.
- F03-A4: archive/restore ảnh hưởng hàng ôn, giữ lịch sử.
- F03-A5: tìm và thay trạng thái tồn tại sau mở lại; Reader phản ánh trạng thái không trùng entity.
