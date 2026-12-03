<!-- legacy-spec: {"featureId":"PRACTICE","ownerTasks":[]} -->
# Practice — lựa chọn luyện tập và kết quả dùng chung

**Task:** T06 (hợp đồng gốc), T12 (S08), tích hợp T08/T10/T11. **Phụ thuộc:** F01/F02, AI_PROVIDER khi đánh giá. **Sở hữu:** PracticeSession, PracticeAttempt, Assessment, S08, S12.

## Dữ liệu
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| PracticeSession | languageProfileId, type, startedAt | endedAt nullable, materialId nullable |
| PracticeAttempt | sessionId, type, referenceText, status, contentVersion | segmentId, vocabularyId, userAnswer, recordingAssetId, sourceLanguage, targetLanguage; status draft/submitted/abandoned; bất biến sau nộp trừ metadata được đặc tả |
| Assessment | attemptId, provider, model, promptVersion, schemaVersion, summary, metrics, errors | score nullable, correctedText, transcript, suggestions; thêm bản ghi mỗi lần đánh giá thành công; mới nhất theo timestamp+id |

- Nộp bài lưu snapshot referenceText, câu trả lời/link audio; Assessment là kết quả append-only riêng. AI lỗi không mất attempt. Lưu lỗi idempotent theo assessment+error index. Chấm lại tạo Assessment mới không ghi đè lịch sử; không tự tạo lỗi trùng khi chấm lại trừ khi người dùng chọn.

Index attempt(session,createdAt), assessment(attempt,createdAt). Mỗi mode khai báo phần mở rộng và validation trong spec sở hữu mode. Sổ lỗi thuộc F07.

## UI riêng
### S08 — Chọn luyện tập (Practice)
Task T12 (route tối thiểu T03 nếu cần) · [UX](../rules/UI_UX.md) · materialId?, segmentId?.
```
H  Luyện tập                     [Cài đặt nếu phù hợp]
B  [Tài liệu đang chọn v]
   [Câu đang chọn v] (nếu có)
   [Dịch       | Tự dịch và sửa lỗi >]
   [Nghe       | Nghe và chép chính tả >]
   [Luyện nói  | Nghe-nói / shadowing >]
   [Ôn từ      | Thẻ đến hạn >]
   [Sổ lỗi sai >]
F  Tabs nếu root; back nếu mở từ Reader
```
- Các mode có icon cùng style, không màu riêng; thiếu tài liệu hướng dẫn chọn/tạo. Tính năng chưa triển khai không có nút giả; route tạm chỉ dẫn mode đã sẵn sàng. Review không bắt buộc material.

### S12 — Kết quả luyện tập (PracticeResult)
Task T06/T08/T10/T11 · F04–F07 · attemptId.
```
H  < Kết quả luyện tập
B  Loại bài · ngày
   [Đã lưu] [Đang đánh giá / Chưa đánh giá]
   [Điểm nếu có + nhãn loại điểm]
   Đề gốc / Câu trả lời / Bản ghi
   Gợi ý sửa / Transcript (nếu có)
   Các lỗi cần chú ý
   [Lỗi | cách sửa | giải thích | Lưu lỗi]
F  [Luyện lại] [Câu tiếp theo] (nếu hợp lệ)
```
- Load snapshot theo attempt, không lấy câu mới thay thế. Điểm dictation ghi “Độ khớp văn bản”, AI ghi “Ước lượng AI”; không hiện score/metric thiếu. Lỗi AI inline retry cùng attempt, không khóa kết quả local. Token diff có nhãn thiếu/thừa/thay; audio playback nếu file còn, thiếu báo. C12 lưu lỗi từng mục idempotent sau T11; chưa T11 không hiện lưu giả. Luyện lại tạo attempt mới; câu tiếp theo chỉ từ material version hợp lệ; nếu nguồn cũ/archived hiển thị lịch sử và không tự nhảy.

## Nghiệm thu
Giữ snapshot, retry cùng attempt, idempotent submit, không hiện điểm giả, route đúng ID. AC mode theo F04–F07; UI QA chung.

## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
