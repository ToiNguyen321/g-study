# ADR-0003 — Hồ sơ local và SQLite

**Trạng thái** · Accepted. Chủ dự án duyệt OP-SQLite 19.0.4 và các quyết định hợp đồng ghi trong [03](../../app-docs/03-data.md).

## Quyết định

GStudy giữ RN CLI, Hermes và SwiftPM. OP-SQLite 19.0.4 là adapter DB local. SQLite dùng một kết nối cho phiên app, bật khóa ngoại và WAL. Dữ liệu nghiệp vụ đi qua repository. Adapter không lộ kiểu dữ liệu SDK ra Domain.

Migration 1 chỉ tạo `local_profiles`, `language_profiles` và `app_settings`. Migration chạy trong transaction và tăng `user_version` sau khi áp dụng thành công. Từ chối DB mới hơn app. Seed ba bản ghi nguyên tử, sinh UUIDv4 trên thiết bị, dùng UTC ISO và giữ ID khi khởi động lại. Mặc định hồ sơ học en-US, giải thích và UI tiếng Việt, mục tiêu 20, AI tắt và `providerConfigId = NULL` khi chưa có gateway.

Composition tại `src/di/local-app.ts` gộp các yêu cầu khởi động đang chạy. Root app đợi DB sẵn sàng và hiển thị lỗi có nút thử lại. Kiểu lỗi nội bộ giữ nguyên nguyên nhân để chẩn đoán, màn hình chỉ hiển thị thông báo đã dịch.

## Kiểm chứng và phạm vi tiếp theo

Test SQLite thật trên Node kiểm tra migration, rollback, khóa ngoại và mở lại file tạm. Chạy build và smoke native sau theo yêu cầu của chủ dự án để xác minh adapter ở runtime iOS/Android.

`Vocabulary.status = 'archived'` và `PracticeAttempt.contentVersion = 0` cho bài không gắn segment là quy tắc cho các migration tương ứng ở task sau. T01 chỉ ghi hợp đồng đã chốt.
