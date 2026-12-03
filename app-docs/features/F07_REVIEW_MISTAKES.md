<!-- legacy-spec: {"featureId":"F07","ownerTasks":["T11"]} -->
# F07 — Ôn tập và sổ lỗi sai

**Task:** T11 · **Phụ thuộc:** T04,T06,T08,T10 · **UI:** S13–S15 · **Sở hữu:** ReviewCard, ReviewLog, Mistake

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
**Baseline T11 (chỉ áp dụng trước khi nâng cấp T15):** Ôn nghĩa đã lưu và xem lại lỗi. Thẻ đầu tiên mỗi sense không rỗng, chiều ngôn ngữ học→giải thích; chiều ngược hoãn trừ khi base hỗ trợ an toàn. Hàng ôn gồm thẻ và từ đang hoạt động, dueAt <= now; cũ nhất trước rồi ID; giới hạn mục tiêu ngày (mặc định 20). Hiện nghĩa/ví dụ rồi đánh giá again/hard/good/easy. Lịch đơn giản đề xuất (không FSRS): again +10 phút, intervalDays=0, lapses+1; hard +max(1,ceil(oldDays*1.2)) ngày; good +max(1,ceil(oldDays*2)) ngày; easy +max(3,ceil(oldDays*3)) ngày; giới hạn 365 ngày; repetitions+1 mỗi đánh giá. Lưu UTC theo khoảng thời gian thực, hiện ngày local. Thẻ mới đến hạn ngay, intervalDays=0. Cố định hàng trong session; again chỉ quay lại khi đến hạn trong lần refresh sau, tránh lặp vô hạn. Trạng thái từ thủ công độc lập SRS, không tự tuyên bố đã thành thạo. Thêm ReviewLog và update card nguyên tử.

Màn Review S13 T11 có chọn phạm vi, footer rating cố định và mặt sau cuộn. Phần nâng cấp Review do [T15](T15_FLASHCARDS.md) sở hữu, chỉ áp dụng khi kích hoạt; Sổ lỗi sai giữ nguyên.

Sổ lỗi: danh sách open/resolved, lọc type và nguồn. Người dùng chọn lưu từng lỗi từ Assessment đã lưu; idempotent theo assessment/error index. Xem snapshot đề, cách sửa, giải thích và nguồn nếu còn. Resolve/reopen thủ công; luyện lại mở chế độ liên quan với segment hiện tại hoặc snapshot cũ nếu hỗ trợ; không âm thầm đổi sang văn bản đã sửa. MVP không tạo bài tập cá nhân hóa.

### Nghiệm thu
- F07-A1: sense mới đến hạn ngay; archive khỏi hàng, restore giữ lịch.
- F07-A2: fake clock test mọi rating và ranh giới đến hạn; bấm hai lần chỉ một log.
- F07-A3: hiện đáp án/đánh giá offline, lưu sau restart; thông báo hàng rỗng.
- F07-A4: lưu lỗi hai lần chỉ một bản; resolve/reopen tồn tại.
- F07-A5: ngữ cảnh luyện cũ đọc được sau sửa/archive; không link hỏng.

## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| ReviewCard | vocabularyId, senseId, direction, dueAt, intervalDays, repetitions, lapses | lastReviewedAt; unique thẻ hoạt động theo sense+direction |
| ReviewLog | cardId, rating, reviewedAt, previousDueAt, nextDueAt, intervalDays | bất biến; rating again/hard/good/easy |
| Mistake | attemptId, assessmentId, type, original, correction, explanation, status | segmentId nullable; status open/resolved; unique assessment+chỉ số lỗi |

Migration 13 bổ sung chỉ mục duy nhất `(owner_id, id)` cho `review_cards` và `assessments`, rồi tạo `review_logs` và `mistakes`. `review_logs` là log bất biến lưu `action_id` duy nhất theo `owner_id` để chống bấm lặp và tham chiếu `review_cards`. Mỗi lượt đánh giá cập nhật `review_cards` (`due_at`, `interval_days`, `repetitions`, `lapses`, `last_reviewed_at`, `revision`) và ghi `review_logs` trong cùng transaction mà không thay đổi `vocabulary.status`.

`mistakes` lưu bản chụp `reference_text`, `user_answer`, `original`, `correction`, `explanation`, `practice_type`, `material_id`, `segment_id` tùy chọn, `content_version` và trạng thái `open`/`resolved`. Chỉ mục duy nhất `(owner_id, assessment_id, error_index) WHERE deleted_at IS NULL` bảo đảm lưu lỗi từ kết quả luyện dịch, chính tả và luyện nói là idempotent. Sửa hoặc lưu trữ tài liệu giữ nguyên bản chụp để xem lại và vô hiệu hành động luyện lại trực tiếp.

- Đánh giá thẻ cập nhật card và thêm log cùng transaction. Chống bấm hai lần bằng action ID duy nhất hoặc transaction guard. Thời gian UTC, hiển thị ngày local. Lịch ôn xem F07 và [T15](T15_FLASHCARDS.md).

Index reviewCard(dueAt), reviewLog(card,reviewedAt), mistake(status,createdAt).

## UI/UX riêng
### S13 — Ôn tập (Review) — baseline T11, chỉ trước khi kích hoạt T15
Task T11/T15 · [F07](F07_REVIEW_MISTAKES.md).
```
H  < Bộ thẻ             [Thống kê] [Đổi bộ]
B  3/20  ━━━━━━━━━────
   [Mới] [Đang học] [Đến hạn]
   ╭──────────────────────────╮
   │       reluctant          │
   │       /rɪˈlʌktənt/       │
   ╰──────────────────────────╯
F  [Undo] [Hiện đáp án] (tùy chọn)
   [Quên] [Khó] [Nhớ] [Dễ] (T11: khóa trước reveal)
```
- Trong phiên học, bỏ thanh chọn mode/phạm vi để nhường chiều cao; header giữ Đổi bộ và Thống kê. Tiến độ nằm gọn trên thẻ. Thẻ co theo chiều cao khả dụng, mặt đáp án cuộn bên trong khi dài; footer rating cố định. T11 khóa rating trước reveal và không lộ đáp án qua accessibility tree; chỉ tiến sau atomic save. Hàng cố định theo F07, không chèn lại ngay. Empty “Không có thẻ đến hạn”, CTA về từ vựng; hoàn tất hiện số đã ôn thật, về nguồn. Lỗi lưu giữ thẻ để retry. UI nâng cấp sau T15 theo spec T15, không mô tả lại tại đây.

### S14 — Sổ lỗi sai (Mistakes)
Task T11 · [F07](F07_REVIEW_MISTAKES.md).
```
H  < Sổ lỗi sai
B  [Chưa xử lý] [Đã xử lý]
   [Loại lỗi v] [Nguồn v]
   [Grammar | since two years]
   [Sửa: for two years        >]
   [Dịch · ngày ...]
```
- C04, C05; row mở S15, filter clear. Empty theo trạng thái, hướng dẫn lưu lỗi từ kết quả. Không tự tạo lỗi từ điểm thấp.

### S15 — Chi tiết lỗi (MistakeDetail logic)
Task T11 · [F07](F07_REVIEW_MISTAKES.md) · mistakeId.
```
H  < Chi tiết lỗi
B  [Loại] [Chưa xử lý]
   Đề gốc
   Câu trả lời / đoạn sai
   Cách sửa
   Giải thích
   [Xem kết quả gốc >]
F  [Đánh dấu đã xử lý] [Luyện lại nếu hợp lệ]
```
- Resolve/reopen thủ công, lưu trước đổi state. Xem snapshot còn sau archive; luyện lại chỉ khi ngữ cảnh hợp lệ hoặc snapshot được hỗ trợ, nếu không nêu lý do. Không đổi sang source mới âm thầm.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
