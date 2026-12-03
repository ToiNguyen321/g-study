# 06 — Nghiệm thu và chiến lược kiểm thử

[Mục lục](README.md) · [Backlog](07-backlog.md)

Dùng test runner và script hiện có; không thêm framework thứ hai nếu không có lý do. Unit test: offset chia câu (từ lặp, Unicode, dấu câu), chuẩn hóa, lịch ôn với clock inject, edit distance chính tả, validate AI/cache key, xung đột version và manifest backup. Integration test với DB/file store tạm: rollback transaction, migration từ fixture cũ, lưu graph từ vựng, submit/retry attempt, ôn nguyên tử, cache thiếu file, restore lỗi. Dùng fake AI/native media adapter để test xác định; CI không bắt buộc API trả phí. Smoke test native riêng Android/iOS được base hỗ trợ: quyền mic từ chối/cho phép, gián đoạn audio, background, tốc độ, ghi/phát đồng thời, export/import file. Không bịa kết quả test thiết bị.

## Kịch bản phát hành
| ID | Kịch bản | Tiêu chí feature |
|---|---|---|
| E01 | Dán → đọc → lưu cụm → ôn → khởi động lại | F01-A1, F02-A1/A2/A3, F03-A1/A2, F07-A1/A3 |
| E02 | Sửa nguồn, giữ ghi chú/audio/lịch sử cũ | F01-A3, F02-A5, F04-A5, F07-A5 |
| E03 | AI dịch timeout, retry cùng attempt | F04-A2/A3 |
| E04 | Tạo audio, nghe cache offline, chép chính tả | F05-A1/A3/A4 |
| E05 | Ghi/phát lại, AI lỗi, retry; quyền | F06-A1–A5 |
| E06 | Archive từ, restore, đánh giá một lần, lưu lỗi hai lần | F03-A4, F07-A2/A4 |
| E07 | Export/restore, rollback backup hỏng | F08-A2/A3/A4 |
| E08 | Khởi động offline, chức năng local dùng được, không lộ secret | Các tiêu chí local F01–F08 |

Definition of Done mỗi task: ánh xạ tiêu chí, thêm test hoặc ghi lý do, chạy script hiện có, không thêm lỗi type, không refactor ngoài phạm vi, test migration nếu đổi, có UI empty/loading/error, cập nhật docs/status. Nghiệm thu Gemini thật cần endpoint và phản hồi/audio thật; thiếu credential là blocker, không phải đạt. Phát hành cần P0 gồm AI thật nếu cấu hình và smoke native thực tế trên nền tảng tuyên bố hỗ trợ. Tách lỗi baseline khỏi lỗi mới.


## Chuẩn UI bổ sung

T15 dùng [AC01–45](features/T15_Smart_Flashcards.md#13-acceptance-criteria--qa-checklist). Kiểm tra thêm Review T11 và Sổ lỗi sai, occurrence F03-A6, restore schema 14–17, Reduce Motion, font lớn và hai theme. Metro bundle và Jest chỉ xác nhận phần JS/SQLite của môi trường kiểm thử. Gate bật FSRS cần nghiệm thu Hermes trên bản native.
Nghiệm thu UI bổ sung UI-A01–A10; ghi kết quả thật trong trạng thái. Xem [UI Specification](ui/05-ui-qa.md).
