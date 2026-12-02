# F07 — Ôn tập và sổ lỗi sai

[Mục lục](../README.md) · [Từ vựng](F03-vocabulary.md) · [Dữ liệu](../03-data.md) · [Dịch](F04-translation.md)

Nhu cầu: ôn nghĩa đã lưu và xem lại lỗi. Thẻ đầu tiên mỗi sense không rỗng, chiều ngôn ngữ học→giải thích; chiều ngược hoãn trừ khi base hỗ trợ an toàn. Hàng ôn gồm thẻ và từ đang hoạt động, dueAt <= now; cũ nhất trước rồi ID; giới hạn mục tiêu ngày (mặc định 20). Hiện nghĩa/ví dụ rồi đánh giá again/hard/good/easy. Lịch đơn giản đề xuất (không FSRS): again +10 phút, intervalDays=0, lapses+1; hard +max(1,ceil(oldDays*1.2)) ngày; good +max(1,ceil(oldDays*2)) ngày; easy +max(3,ceil(oldDays*3)) ngày; giới hạn 365 ngày; repetitions+1 mỗi đánh giá. Lưu UTC theo khoảng thời gian thực, hiện ngày local. Thẻ mới đến hạn ngay, intervalDays=0. Cố định hàng trong session; again chỉ quay lại khi đến hạn trong lần refresh sau, tránh lặp vô hạn. Trạng thái từ thủ công độc lập SRS, không tự tuyên bố đã thành thạo. Thêm ReviewLog và update card nguyên tử.

Màn Review bắt đầu bằng chọn phạm vi bài học, chủ đề hoặc toàn bộ thẻ. Sau khi chọn, hiển thị ngay mặt từ và các nút Again/Hard/Good/Easy ở cùng màn. Nút đánh giá luôn nằm dưới thẻ, bị khóa trước khi người học lật xem nghĩa. Không cần chạm vào thẻ để mở nút. Hiển thị tiến độ ở đầu và nghĩa, ví dụ trên mặt đáp án.

Sổ lỗi: danh sách open/resolved, lọc type và nguồn. Người dùng chọn lưu từng lỗi từ Assessment đã lưu; idempotent theo assessment/error index. Xem snapshot đề, cách sửa, giải thích và nguồn nếu còn. Resolve/reopen thủ công; luyện lại mở chế độ liên quan với segment hiện tại hoặc snapshot cũ nếu hỗ trợ; không âm thầm đổi sang văn bản đã sửa. MVP không tạo bài tập cá nhân hóa.

## Nghiệm thu
- F07-A1: sense mới đến hạn ngay; archive khỏi hàng, restore giữ lịch.
- F07-A2: fake clock test mọi rating và ranh giới đến hạn; bấm hai lần chỉ một log.
- F07-A3: hiện đáp án/đánh giá offline, lưu sau restart; thông báo hàng rỗng.
- F07-A4: lưu lỗi hai lần chỉ một bản; resolve/reopen tồn tại.
- F07-A5: ngữ cảnh luyện cũ đọc được sau sửa/archive; không link hỏng.
