# GStudy MVP1 — Mục lục đặc tả

Phiên bản 1.0 | Trạng thái: đặc tả đề xuất để triển khai | Tài liệu và UI tiếng Việt, định danh trong code tiếng Anh.

Mục tiêu: tái sử dụng nội dung học cá nhân cho đọc hiểu, dịch, từ vựng, nghe, shadowing và ôn tập. Dự án dùng React Native CLI, TypeScript và SQLite local qua OP-SQLite. Xem phần đã triển khai và các mục cần xác nhận trong [báo cáo trạng thái](IMPLEMENTATION_STATUS.md).

## Thứ tự đọc

1. [Phạm vi và quy tắc sản phẩm](01-product.md)
2. [Kiến trúc và tích hợp base](02-architecture.md)
3. [Mô hình dữ liệu, vòng đời và migration](03-data.md)
4. [Điều hướng và UX](04-ux.md)
5. [Hợp đồng AI và audio](05-ai-audio.md)
6. [Kiểm thử và nghiệm thu](06-testing.md)
7. [Backlog và dependency](07-backlog.md)
8. [Ranh giới đồng bộ cloud tương lai](08-future-sync.md)
9. [Trạng thái triển khai](IMPLEMENTATION_STATUS.md)

## Đặc tả tính năng

<a id="feature-specs"></a>

| ID  | Tài liệu                                             | Phụ thuộc                      |
| --- | ---------------------------------------------------- | ------------------------------ |
| F01 | [Thư viện](features/F01-library.md)                  | Nền tảng                       |
| F02 | [Đọc và ghi chú](features/F02-reader.md)             | F01                            |
| F03 | [Từ vựng](features/F03-vocabulary.md)                | F01, F02                       |
| F04 | [Luyện dịch](features/F04-translation.md)            | F02, AI                        |
| F05 | [Luyện nghe](features/F05-listening.md)              | F02, Audio                     |
| F06 | [Shadowing](features/F06-shadowing.md)               | F05, AI                        |
| F07 | [Ôn tập và lỗi sai](features/F07-review.md)          | F03, F04, F05, F06             |
| F08 | [Cài đặt, backup, tiến độ](features/F08-settings.md) | Nền tảng; F01–F07 cho thống kê |

[T14 — KittenTTS và audio offline](features/T14_Offline_KittenTTS.md) mở rộng audio mẫu theo câu.

[T15 — Smart Flashcards](features/T15_Smart_Flashcards.md) mở rộng Reader và phiên ôn tập S13.

## Prompt khởi động Codex

Đọc AGENTS.md và app-docs/README.md. Audit repository hiện tại, chỉ thực hiện T00 trong app-docs/07-backlog.md. Cập nhật app-docs/IMPLEMENTATION_STATUS.md với phát hiện và phương án tích hợp. Không tạo app mới hoặc thực hiện task khác.

## Prompt tiếp tục

Đọc AGENTS.md và app-docs/IMPLEMENTATION_STATUS.md. Chọn task đầu tiên không bị chặn trong app-docs/07-backlog.md. Đọc các hợp đồng và đặc tả feature liên quan, triển khai, kiểm thử, cập nhật trạng thái. Không mở rộng phạm vi.

## Triển khai theo task

Dùng [backlog T00–T13](07-backlog.md) để tra đặc tả và phụ thuộc của từng task. Mỗi phiên chỉ chạy một task và dừng để kiểm duyệt.

## Chuẩn UI bổ sung

Bộ UI Specification bổ sung theme, component, wireframe S01–S19, overlay và UI QA; đọc trước triển khai UI. Xem [UI Specification](ui/README.md).
