# ADR-0007 — Ranh giới AI và cache văn bản

**Ngày** · 02/12/2026  
**Trạng thái** · Áp dụng cho nền tảng T05. Cấu hình gateway thật chờ chủ dự án duyệt.

## Quyết định

- Dùng cổng provider, cache và nguồn thông tin xác thực có thể truyền vào. Service chọn model theo tác vụ, xác minh quyền gửi dữ liệu và đọc lại cấu hình trước khi dùng kết quả. Fake provider chỉ nằm trong bộ kiểm thử.
- Giữ secret nhà cung cấp phía gateway. Adapter chỉ nhận giá trị Authorization tạm thời từ nguồn được truyền vào. Lưu trữ credential có bảo vệ trên thiết bị thuộc cấu hình AI của T12. Client kiểm tra HTTPS và cùng origin. Transport được tích hợp sau khi xác minh khả năng chặn redirect trên thiết bị.
- Graph hiện tại giữ `AppSettings.aiEnabled = false` cho hồ sơ mới. `providerConfigId` mặc định `NULL` trước khi gateway được thiết lập. Các luồng học offline tiếp tục dùng nguồn dữ liệu local.
- Migration 6 thêm cache văn bản SQLite theo hồ sơ. Định danh cache dùng SHA-256 thông qua cổng được truyền vào. Khóa giữ khác biệt của từng đầu vào chính xác, model, cấu hình, prompt và schema. Chỉ lưu output đã kiểm tra. Backup bỏ cache theo F08.
- Chờ xác nhận lần triển khai gateway thật cho model, wire schema, auth, giới hạn request/response, retention text/audio, khả năng crypto và transport native. Audio giữ hợp đồng dữ liệu ở T05, codec và giao thức truyền thuộc T07/T10.

Xem [hợp đồng AI](../../app-docs/05-ai-audio.md) và [trạng thái triển khai](../../app-docs/IMPLEMENTATION_STATUS.md).
