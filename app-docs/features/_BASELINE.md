<!-- reference-only -->
# Lịch sử baseline (chỉ đọc khi audit/regression)

Snapshot chuyển đổi tài liệu, không phải status tổng cần cập nhật mỗi task. Mọi task mới ghi status tại [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md).

## Stack được ghi nhận (xác minh manifest lại trước code)

RN CLI 20.2.0, RN 0.88.1, React 19.3.0, TypeScript 6.0.3 strict, Node tại audit 22.14.0 (manifest ≥22.11.0), Yarn 4.3.1 node-modules. React Navigation 7.5.2 / Bottom Tabs 7.22.0, OP-SQLite 19.0.4, Reanimated 4.8.0, Worklets 0.14.1, Gesture Handler 3.5.1, Gorhom 5.2.14, Unistyles 3.9.0, Nitro 0.37.2. Android minSdk 24, target 36, compile 37 tại audit; Hermes/New Architecture bật. iOS 15.1+, đã chuyển SwiftPM sang CocoaPods, dùng GStudy.xcworkspace. Jest 29.7.0, ESLint/Prettier và scripts hiện có. Các phiên bản này không phải yêu cầu nâng/cài lại.

## Tiến độ hiện có

| Task | Status theo snapshot | Bằng chứng / phần còn thiếu |
|---|---|---|
| T00 | PARTIAL | Audit baseline và JS test; native lúc audit chưa đủ |
| T01 | PARTIAL | OP-SQLite hồ sơ local, language processor, migration 1; test local |
| T02 | PARTIAL | Library/editor/segment/progress, migration 2; theme mode migration 3 |
| T03 | PARTIAL | Reader chọn range, annotation, tiến độ, migration 4; native còn thiếu |
| T04 | PARTIAL | Vocabulary/Sense/Occurrence/thẻ đầu, archive, migration 5 |
| T05 | PARTIAL | AI boundary/cache migration 6; Gemini BYOK, secure storage, native transport; Gemini thật chưa test |
| T06 | PARTIAL | Song ngữ, dịch hai chiều, attempt, assessment, migration 7 |
| T07 | PARTIAL | Giãn dòng migration 8, audio mẫu migration 9, player C08; native TTS thật còn thiếu |
| T08 | PARTIAL | Nghe/chính tả, score edit distance, migration 10 |
| T09 | PARTIAL | Ghi âm AAC/M4A, 60 giây, draft, migration 11 |
| T10 | PARTIAL | Luyện nói, assessment consent, migration 12; shadowing đồng thời disabled chưa xác minh |
| T11 | PARTIAL | SRS legacy, review_logs/mistakes migration 13; S13 footer cố định, thẻ mặt sau cuộn |
| T12 | PARTIAL | 5 tab, Settings, Today/Progress, ZIP backup/restore; regression file ID/rollback media đã sửa |
| T13 | Chưa hoàn thành | Gate release, native và Gemini thật còn thiếu |
| T14 | Chưa xác minh | Data doc mô tả migration 16; không có log nghiệm thu T14 đủ trong snapshot. Kiểm tra source trước kết luận |
| T15 | Đặc tả | Bản 1.1 hợp nhất, chưa code/test |

## Thay đổi bổ sung cần giữ

- Theme Unistyles 3, iOS CocoaPods; cài theme system/light/dark persist, hydrate trước navigator. UI dùng teal trung tính, shared primitives.
- Reader có giãn dòng, note trên từ, chế độ tập trung, hiển thị bản dịch theo câu/tất cả/ghi chú, nghe cả bài, chọn từ/cụm theo range chính xác. Tự lưu từ tô màu mặc định bật (migration 15), giữ tùy chọn; backup schema 14 restore mặc định bật. Schema 14 không mô tả đầy đủ trong snapshot, kiểm tra migration thật. Migration 16 được ghi trong hợp đồng dữ liệu, chưa coi là đã build.
- T12 backup sửa lỗi record ID khác file ID và rollback media trùng ID; cần giữ ca regression. Player baseline Kore/Puck/Aoede, 0.75/1/1.25; T14 phải dùng danh sách thực tế, không ghi đè voice cũ.
- Native iOS Release simulator iPhone 17 Pro iOS 26.5/Xcode 26.5: build/cài và 5 XCTest luồng cơ bản, export/import ZIP không media PASS tại thời điểm ghi. Không suy ra PASS thiết bị vật lý, Gemini thật, tất cả E01–E08 hoặc restore có media. Android native chưa có bằng chứng đầy đủ.
- Snapshot gần nhất sau auto-save highlight: Jest 132/138 đạt; 6 ca lỗi đã tồn tại trước thay đổi (ReaderScreen, ListeningScreen, RecordingScreen, SampleAudioScreen, ReviewMistakeScreen). Test mục tiêu và typecheck/lint/format/diff PASS theo báo cáo; 98 warning no-bitwise baseline ở SHA-256/ZIP. Đây là lịch sử, không phải kết quả lượt tổng hợp docs.

## Backlog gốc T00–T15 (lịch sử)

Mọi task P0 trừ khi ghi P1. Triển khai tuần tự; chỉ song song khi dependency và schema chung đã điều phối. Mỗi dòng là task code có giới hạn. Task feature phải đạt tiêu chí feature được tham chiếu và Definition of Done chung.

| Task | Phụ thuộc | Sản phẩm bàn giao / điều kiện hoàn thành | Đọc |
|---|---|---|---|
| T00 | không | Audit base, ghi version package, đường dẫn thật, kiểm tra baseline, đề xuất dependency; không reset code | Engineering |
| T01 | T00 | Hồ sơ local, migration DB, composition repository, language processor, test transaction | Data & Security, Engineering |
| T02 | T01 | Library CRUD/archive, chia câu, vòng đời version | F01 |
| T03 | T02 | Reader chọn chữ, annotation, tiến độ, route | F02 (tích hợp từ/song ngữ sau) |
| T04 | T03 | Từ, nghĩa, occurrence, thêm thủ công và tạo thẻ | F03, Data & Security |
| T05 | T01 | AI interface, fake provider, gateway client, validate/cache, ranh giới credential | AI & Audio |
| T06 | T04,T05 | AI bổ sung từ, bản dịch và luyện hai chiều; song ngữ Reader | F03, F04 |
| T07 | T05,T02 | Native media adapter, metadata file, TTS/cache, player | AI & Audio, F05 |
| T08 | T07 | Điều khiển nghe, chính tả offline, đánh giá local | F05 |
| T09 | T07 | Ghi/phát lại, quyền và vòng đời audio native | F06 |
| T10 | T09,T05 | Các chế độ shadowing, attempt nói và đánh giá AI | F06 |
| T11 | T04,T06,T08,T10 | SRS, lịch sử ôn và sổ lỗi; tích hợp màn hình kết quả | F07 |
| T12 | T11 | Settings, Today/Progress, backup/restore di động | F08 |
| T13 | T12 | Kiểm tra xuyên suốt, regression migration/restore, smoke native, báo cáo blocker | Nghiệm thu + UI QA |
| T14 | T07, T09, T12 | KittenTTS local, model và giọng, audio theo câu, resume và dung lượng | T14 |
| T15 | T11, T12; T14 chỉ cho audio P1 | Nâng cấp F07/S13, học theo Reader, Quick/Verified, FSRS, session/Undo, motion | T15 |

Mọi T03/T04/T05 chỉ hoãn tiêu chí đúng dependency. T13 không tuyên bố hoàn tất phát hành khi thiếu gate. T15 core không bị chặn bởi audio P1. Các mục tương lai: sync, ngôn ngữ mới, import, roleplay, notifications, tối ưu tham số FSRS; không tự làm.

## Nghiệm thu xuyên suốt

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

Definition of Done mỗi task: ánh xạ tiêu chí, thêm test hoặc ghi lý do, chạy script hiện có, không thêm lỗi type, không refactor ngoài phạm vi, test migration nếu đổi, có UI empty/loading/error, ghi kết quả tại IMPLEMENTATION_STATUS theo AGENTS mới. Nghiệm thu Gemini thật cần cấu hình BYOK/endpoint phù hợp và phản hồi/audio thật; thiếu credential là blocker, không phải đạt. Phát hành cần P0 gồm AI thật nếu cấu hình và smoke native thực tế trên nền tảng tuyên bố hỗ trợ. Tách lỗi baseline khỏi lỗi mới.

| ID mới | Kịch bản | Điều kiện |
|---|---|---|
| E09 | T14 tải model, airplane mode, tạo bài 5–10k, pause/resume và phát tốc độ khác nhau | Checklist AC T14 theo đặc tả, không gen lại khi đổi tốc độ |
| E10 | T15 Reader A/B chung nghĩa, Quick, Practice, SRS, Undo/restart | T15 AC01–AC45; bảo toàn T11 và backup |
| E11 | Nâng DB/restore trước và sau T14/T15 | Giữ data, lịch, file live khi rollback; model không bắt buộc |

UI-A01–A10 nằm trong UI/UX. Báo trạng thái theo Engineering và Status; không bịa thiết bị/test. Mỗi task có acceptance riêng, không dùng E2E thay cho unit/integration.

Các kịch bản E01–E11 ở trên là baseline regression; AC mới sở hữu tại feature mới. Không sửa snapshot để ghi tình trạng mới.
