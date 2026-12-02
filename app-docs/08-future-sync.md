# 08 — Ranh giới backend tương lai (không triển khai trong MVP)

[Mục lục](README.md) · [Dữ liệu](03-data.md)

Mục tiêu: tránh khóa chặt mô hình dữ liệu mà không xây sync chưa cần. ID local, owner scope, timestamp UTC, revision, tombstone, nội dung có version và log bất biến là chuẩn bị trong MVP. Dùng repository; local là nguồn chuẩn. Chưa cần Firebase SDK hoặc Node sync API. AI gateway độc lập với đồng bộ dữ liệu học.

Phương án A: Firestore document theo entity, Cloud Storage cho media, xác thực và security rules. Ánh xạ quan hệ rõ ràng; không giả định transaction quan hệ local chuyển nguyên xi. Phương án B: Node.js API + PostgreSQL + object storage; giữ quan hệ và validate phía server. Chưa chốt đến khi có yêu cầu thực tế. Cả hai cần ánh xạ owner local sang tài khoản xác thực, migration/upload ban đầu, phân quyền, checksum media và bảo vệ riêng tư.

Sync tương lai: transactional outbox (opId, entityType, entityId, operation, baseServerRevision, payload, createdAt, retry state); server idempotent theo opId, version chuẩn server, pull theo cursor, giữ tombstone. Revision local không phải revision server. Quy tắc xung đột rõ ràng: attempt/log append-only gộp theo ID; sửa material đồng thời cần bản sao xung đột/giải quyết thủ công; xung đột trường ghi chú/từ phải hiện cho người dùng thay vì ghi đè; lịch ôn tính/đối soát từ log theo thứ tự xác định; ghi quy tắc xung đột xóa. Upload media riêng có checksum/retry; không sync đường dẫn tuyệt đối local hoặc credential. Backup không phải sync. Không xây outbox trước khi chốt giao thức remote.

Đa ngôn ngữ: lưu ngôn ngữ học/giải thích và locale; thay LanguageProcessor theo ngôn ngữ; không giả định khoảng trắng phân tách từ tiếng Nhật/Trung. Khả năng TTS/model theo locale. Bản địa hóa UI độc lập với ngôn ngữ học. Chỉ thêm ngôn ngữ khi có test chia câu, chọn chữ, chuẩn hóa, đánh giá và voice.
