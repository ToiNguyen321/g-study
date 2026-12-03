# 07 — Backlog triển khai

[Mục lục](README.md) · [Nghiệm thu](06-testing.md) · [Trạng thái](IMPLEMENTATION_STATUS.md)

Mọi task P0 trừ khi ghi P1. Triển khai tuần tự; chỉ song song khi dependency và schema chung đã điều phối. Mỗi dòng là task code có giới hạn. Task feature phải đạt tiêu chí feature được tham chiếu và Definition of Done chung.

| Task | Phụ thuộc | Sản phẩm bàn giao / điều kiện hoàn thành | Đọc |
|---|---|---|---|
| T00 | không | Audit base, ghi version package, đường dẫn thật, kiểm tra baseline, đề xuất dependency; không reset code | [02](02-architecture.md) |
| T01 | T00 | Hồ sơ local, migration DB, composition repository, language processor, test transaction | [03](03-data.md), [02](02-architecture.md) |
| T02 | T01 | Library CRUD/archive, chia câu, vòng đời version | [F01](features/F01-library.md) |
| T03 | T02 | Reader chọn chữ, annotation, tiến độ, route | [F02](features/F02-reader.md) (tích hợp từ/song ngữ sau) |
| T04 | T03 | Từ, nghĩa, occurrence, thêm thủ công và tạo thẻ | [F03](features/F03-vocabulary.md), [03](03-data.md) |
| T05 | T01 | AI interface, fake provider, gateway client, validate/cache, ranh giới credential | [05](05-ai-audio.md) |
| T06 | T04,T05 | AI bổ sung từ, bản dịch và luyện hai chiều; song ngữ Reader | [F03](features/F03-vocabulary.md), [F04](features/F04-translation.md) |
| T07 | T05,T02 | Native media adapter, metadata file, TTS/cache, player | [05](05-ai-audio.md), [F05](features/F05-listening.md) |
| T08 | T07 | Điều khiển nghe, chính tả offline, đánh giá local | [F05](features/F05-listening.md) |
| T09 | T07 | Ghi/phát lại, quyền và vòng đời audio native | [F06](features/F06-shadowing.md) |
| T10 | T09,T05 | Các chế độ shadowing, attempt nói và đánh giá AI | [F06](features/F06-shadowing.md) |
| T11 | T04,T06,T08,T10 | SRS, lịch sử ôn và sổ lỗi; tích hợp màn hình kết quả | [F07](features/F07-review.md) |
| T12 | T11 | Settings, Today/Progress, backup/restore di động | [F08](features/F08-settings.md) |
| T13 | T12 | Kiểm tra xuyên suốt, regression migration/restore, smoke native, báo cáo blocker | [06](06-testing.md) |
| T14 | T07, T09, T12 | KittenTTS local, model và giọng, audio theo câu, resume và dung lượng | [T14](features/T14_Offline_KittenTTS.md) |
| T15 | T11, T12 · T14 cho audio P1 | Quick/Verified, Reader Free Practice, phiên bền vững, Undo và FSRS | [T15](features/T15_Smart_Flashcards.md) |

T03/T04/T05 chỉ được hoãn tiêu chí chưa đủ đến task tích hợp đã nêu. T05 không tuyên bố deploy backend; thiếu gateway thì dùng fake và ghi blocker nghiệm thu thật. T07/T09 kiểm tra tương thích native thực tế. T13 không đánh dấu phát hành hoàn tất nếu còn blocker chưa công bố. FSRS thuộc T15. P1/tương lai: ngôn ngữ mới, cloud sync, import ngoài, roleplay; xem [08](08-future-sync.md).

Dùng [prompt tiếp tục](README.md#prompt-tiếp-tục) và các liên kết đặc tả trong bảng.


## Chuẩn UI bổ sung
T00 audit UI/theme; T01 thiết lập theme và component nền tảng; mỗi task áp dụng ma trận màn hình và UI QA. Chủ dự án duyệt đưa phần Giao diện của S17 vào phạm vi theme. Các hạng mục còn lại của S17 và T12 giữ theo backlog. Xem [UI Specification](ui/README.md).
