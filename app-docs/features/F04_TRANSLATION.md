<!-- legacy-spec: {"featureId":"F04","ownerTasks":["T06"]} -->
# F04 — Luyện dịch

**Task:** T06 · **Phụ thuộc:** T04, T05 · **UI:** S09 · **Sở hữu:** Translation

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Nhu cầu: tự dịch rồi so sánh phản hồi AI. EN→VI lấy nguồn segment; VI→EN lấy bản dịch Việt đã lưu (thủ công/AI), nếu thiếu hướng dẫn tạo trước; snapshot lưu đề thực tế. Tạo bản dịch Reader khác đánh giá bài tập. Nhập câu trả lời, lưu nháp, nộp một lần rồi yêu cầu AI chấm; lưu attempt đã nộp dù offline. Hiện gốc, câu trả lời, sửa gợi ý, lỗi và giải thích; chấp nhận nhiều bản dịch hợp lệ. Bản dịch thủ công sửa được; AI không ghi đè nếu chưa xác nhận. Assessment là lịch sử riêng; retry không nộp lại attempt. Cho chọn phản hồi lưu sổ lỗi.

### Tích hợp T06

Reader mở thẳng Luyện dịch cho câu hiện tại. Mỗi chiều có nháp riêng. Đổi chiều hoặc quay lại xác nhận trước khi bỏ nội dung chưa lưu. Kết quả mở sau khi nộp local và cho chủ động yêu cầu Gemini đánh giá. Lịch sử của tài liệu mở được cả bài của phiên bản cũ. Lưu lỗi sang Sổ lỗi sai thuộc T11 theo đặc tả S12.

### Nghiệm thu
- F04-A1: hai chiều đúng nguồn/đích; thiếu đề chiều ngược hiện điều kiện cần.
- F04-A2: bài nộp tồn tại sau restart/lỗi mạng; retry gắn kết quả cùng attempt.
- F04-A3: từ chối AI sai schema, không điểm giả; kết quả hợp lệ được lưu/hiện.
- F04-A4: bản dịch thủ công giữ khi hủy tạo; Reader song ngữ refresh khi lưu rõ ràng.
- F04-A5: lưu lỗi idempotent, giữ snapshot cũ sau sửa material.

## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| Translation | segmentId, contentVersion, sourceLanguage, targetLanguage, translatedText, origin | provider/model nullable; origin manual/ai; một bản hiện hành mỗi chiều |

Migration 7 thêm `translations`, `practice_sessions`, `practice_attempts` và `assessments`. Bản dịch hiện hành duy nhất theo hồ sơ, câu, phiên bản và cặp ngôn ngữ. Mỗi câu và chiều có tối đa một bài nháp đang hoạt động. Một phiên luyện dịch bắt đầu khi mở nháp và kết thúc khi nộp. Đề được chụp khi mở nháp, nên sửa bản dịch Reader sau đó vẫn giữ đúng đề của bài đã mở. Nộp chốt câu trả lời và không sửa lại bài đã nộp. Luyện lại mở nháp mới hoặc tiếp tục nháp đang có. Đánh giá là bản ghi riêng được thêm sau khi phản hồi hợp lệ. Migration này chỉ nhận bài luyện dịch; bổ sung các loại luyện khác tại task tương ứng.

PracticeSession/Attempt/Assessment thuộc [PRACTICE](PRACTICE.md).

## UI/UX riêng
### S09 — Luyện dịch (Translation)
Task T06 · [F04](F04_TRANSLATION.md) · materialId, segmentId.
```
H  < Luyện dịch                Câu 3/12
B  [Anh → Việt] [Việt → Anh]
   Đề bài
   [I look forward to ...]
   Bản dịch của bạn
   [multiline ...]
   [Lưu nháp / trạng thái đã lưu]
   [Lưu ý AI cần mạng nếu offline]
F  [Nộp bài]
```
- Đổi chiều/câu khi draft dirty phải confirm. Chiều VI→EN thiếu bản dịch Việt thì hiện CTA tạo bản dịch Reader, không bịa đề. Nộp local trước, assessment sau; mở S12 khi attempt đã lưu; retry không tạo attempt mới. AI fail vẫn xem bài. Không hiện đáp án trước khi nộp trừ hành động chủ động được phân biệt với bài luyện.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.

Delta Reader T25 v0.1.1 (08/12/2026): action Dịch với Google chủ động có thể dịch/lưu/hiện ngay snapshot mới khi chưa có bản dịch. Không bắt mở form/Áp dụng/Lưu cho action này. Bản thủ công/catalog/đã lưu được tái sử dụng; thao tác sửa và confirm thay thế trong editor giữ nguyên. Không tự chấm hay tạo Assessment khi dịch.
