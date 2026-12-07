<!-- legacy-spec: {"featureId":"T13","ownerTasks":["T13"]} -->
# T13 — Nghiệm thu phát hành và regression

**Task:** T13 · **Phụ thuộc:** T12 và T24–T28 · **Sở hữu:** regression xuyên tính năng và báo cáo release; chạy thêm AC của extension đã triển khai khi nghiệm thu bản mới.

## Nghiệm thu xuyên suốt

Bắt đầu T13 sau khi hoàn tất T24 → T25 → T26 → T27 → T28. Giữ các gate offline trên thiết bị, chất lượng model và tương thích của từng đặc tả. Nghiệm thu bản public kiểm tra việc loại đường thực thi Gemini theo T24 AC-02.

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

E09–E11 cho bản có T14/T15: dùng AC của [T14](T14_OFFLINE_TTS.md), [T15](T15_FLASHCARDS.md) và round-trip DB/backup trước/sau migration, rollback giữ cả byte media live. Không coi test mock là native pass; cần thiết bị/nền tảng được tuyên bố hỗ trợ và Gemini thật nếu scope có yêu cầu. Tách blocker và waiver.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
