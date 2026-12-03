# F07 — Ôn tập và sổ lỗi sai

[Mục lục](../README.md) · [Từ vựng](F03-vocabulary.md) · [Dữ liệu](../03-data.md) · [Dịch](F04-translation.md)

T15 nâng cấp phiên Review S13. Quick mặc định cho dùng bốn nút Again/Hard/Good/Easy ngay trên mặt câu hỏi. Verified yêu cầu lật thẻ một lần trong lượt. Reader mặc định Luyện tự do, chỉ lấy nghĩa thuộc occurrence của phiên bản bài hiện tại và không cập nhật lịch. Ôn theo lịch lấy thẻ đến hạn hoặc thẻ mới trong ngân sách ngày, tính bằng thẻ duy nhất. Thẻ học lại chỉ xuất hiện khi tới giờ.

Phiên lưu nguồn, lựa chọn, thứ tự và con trỏ. Nghĩa được lấy từ Vocabulary. Hai chiều có lịch độc lập. Undo ghi sự kiện bù và khôi phục lịch trong cùng giao dịch. Kết quả tách số thẻ, số lượt và số bỏ qua. Lịch Ebbinghaus T11 vẫn chạy cho đến khi FSRS được xác minh native. Xem [T15](T15_Smart_Flashcards.md) và [ADR-0013](../../base-docs/decisions/ADR-0013-smart-flashcard-sessions.md).

Sổ lỗi: danh sách open/resolved, lọc type và nguồn. Người dùng chọn lưu từng lỗi từ Assessment đã lưu; idempotent theo assessment/error index. Xem snapshot đề, cách sửa, giải thích và nguồn nếu còn. Resolve/reopen thủ công; luyện lại mở chế độ liên quan với segment hiện tại hoặc snapshot cũ nếu hỗ trợ; không âm thầm đổi sang văn bản đã sửa. MVP không tạo bài tập cá nhân hóa.

## Nghiệm thu
- F07-A1: sense mới đến hạn ngay; archive khỏi hàng, restore giữ lịch.
- F07-A2: fake clock test mọi rating và ranh giới đến hạn; bấm hai lần chỉ một log.
- F07-A3: hiện đáp án/đánh giá offline, lưu sau restart; thông báo hàng rỗng.
- F07-A4: lưu lỗi hai lần chỉ một bản; resolve/reopen tồn tại.
- F07-A5: ngữ cảnh luyện cũ đọc được sau sửa/archive; không link hỏng.
