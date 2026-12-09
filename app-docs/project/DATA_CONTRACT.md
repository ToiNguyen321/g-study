# Data contract — GStudy

Áp dụng [Data & Security rules](../rules/DATA_SECURITY.md). Đây là các quyết định riêng GStudy; schema nghiệp vụ thuộc feature, migration/source thật là bằng chứng hiện thực.

## Quy tắc lưu trữ bắt buộc

SQLite OP-SQLite theo base, bật `PRAGMA foreign_keys = ON`, WAL; migration tuần tự `user_version` trong transaction, không sửa migration đã triển khai, không reset DB để pass test. Kiểm tra FK, unique/index theo truy vấn thật, query có tham số; bulk insert transaction; Row snake_case map sang Entity camelCase tại boundary, kiểm tra null/JSON/enum. Owner/profile scope ở mọi query và relation; UUID local, UTC ISO (không đổi Unix ms theo mẫu khác), revision tăng, soft-delete theo hợp đồng. Log bất biến; Backup không phải sync. Secret trong native secure storage; không log PII/raw audio, key hoặc nội dung học. Media trong sandbox, chỉ relative path có validation/checksum. Không auto purge dữ liệu tham chiếu.

## Quy ước
Schema logic độc lập với thư viện. ID là UUID sinh local; thời gian UTC ISO; mã ngôn ngữ BCP-47; thời lượng số nguyên mili giây; offset UTF-16 nửa mở [start,end) tương thích JS slice. Validate trường JSON. Entity thay đổi được có trường chung: id, ownerId, createdAt, updatedAt, deletedAt nullable, revision số nguyên bắt đầu 1 (tăng mỗi mutation local). Log bất biến dùng id, ownerId, createdAt. Tất cả khóa ngoại cùng owner; bảo đảm transaction và toàn vẹn tham chiếu. Hồ sơ local có id, createdAt; ownerId tham chiếu hồ sơ. Tạo index theo truy vấn và unique của từng feature. Không lưu nhị phân audio hoặc bí mật trong dữ liệu quan hệ. Trường nullable phải rõ ràng, không lưu undefined.

## Migration và nhất quán media
Dùng migration hiện có hoặc migration theo phiên bản tuần tự; test nâng cấp trên fixture, rollback khi lỗi, không drop bảng lạ. Audio: ghi file tạm, kiểm tra định dạng/kích thước khác rỗng, chuyển nguyên tử sang đường dẫn tương đối cuối cùng rồi commit metadata; dọn nếu DB lỗi. Chỉ resolve đường dẫn tương đối trong sandbox; phát hiện file thiếu và cho tạo lại audio mẫu. Ghi âm thiếu không thể phục hồi nếu không có backup; hiện trạng thái rõ ràng, không giả file tồn tại. Định dạng backup tại [F08](../features/F08_SETTINGS_BACKUP.md).

## Nguyên tắc liên tính năng
- Giữ lịch sử đã nộp, snapshot, log bất biến; dùng action ID/transaction guard chống ghi trùng. Không cascade xóa dữ liệu học khi archive. Chỉ dọn file tạm/mồ côi không được tham chiếu.
- Ngoại lệ theo yêu cầu xóa dữ liệu đã xác nhận của [T31](../features/T31_USER_DATA_DELETION.md): được xóa toàn bộ learner graph/log/history/media và tạo owner mới. Durable cleanup intent giữ quá trình chặn cho tới khi dọn xong; không đưa journal vào backup, không xóa policy cập nhật bắt buộc hoặc gói offline đã tải. Đây là hành động người dùng chủ động, không là auto-purge/archive.
- Mọi thay đổi schema phải có contract, migration, fixture nâng cấp, rollback, foreign_key_check, chiến lược backup/restore và phạm vi dữ liệu được thêm ngay trong spec sở hữu thay đổi. Không duy trì bảng schema tổng thứ hai bằng tay.
- Backup validate toàn bộ trước mutation; stage media, không ghi đè file live trước commit; rollback giữ DB và byte file; secret nằm ngoài backup.

## Sync-readiness — không triển khai backend trong MVP

Mục tiêu: tránh khóa chặt mô hình dữ liệu mà không xây sync chưa cần. ID local, owner scope, timestamp UTC, revision, tombstone, nội dung có version và log bất biến là chuẩn bị trong MVP. Dùng repository; local là nguồn chuẩn. Chưa cần Firebase SDK hoặc Node sync API. AI gateway độc lập với đồng bộ dữ liệu học.

Phương án A: Firestore document theo entity, Cloud Storage cho media, xác thực và security rules. Ánh xạ quan hệ rõ ràng; không giả định transaction quan hệ local chuyển nguyên xi. Phương án B: Node.js API + PostgreSQL + object storage; giữ quan hệ và validate phía server. Chưa chốt đến khi có yêu cầu thực tế. Cả hai cần ánh xạ owner local sang tài khoản xác thực, migration/upload ban đầu, phân quyền, checksum media và bảo vệ riêng tư.

Sync tương lai: transactional outbox (opId, entityType, entityId, operation, baseServerRevision, payload, createdAt, retry state); server idempotent theo opId, version chuẩn server, pull theo cursor, giữ tombstone. Revision local không phải revision server. Quy tắc xung đột rõ ràng: attempt/log append-only gộp theo ID; sửa material đồng thời cần bản sao xung đột/giải quyết thủ công; xung đột trường ghi chú/từ phải hiện cho người dùng thay vì ghi đè; lịch ôn tính/đối soát từ log theo thứ tự xác định; ghi quy tắc xung đột xóa. Upload media riêng có checksum/retry; không sync đường dẫn tuyệt đối local hoặc credential. Backup không phải sync. Không xây outbox trước khi chốt giao thức remote.

Đa ngôn ngữ: lưu ngôn ngữ học/giải thích và locale; thay LanguageProcessor theo ngôn ngữ; không giả định khoảng trắng phân tách từ tiếng Nhật/Trung. Khả năng TTS/model theo locale. Bản địa hóa UI độc lập với ngôn ngữ học. Chỉ thêm ngôn ngữ khi có test chia câu, chọn chữ, chuẩn hóa, đánh giá và voice.

## Learning Analytics T20

Migration 27 thêm `study_preferences` theo `(owner_id, language_profile_id)` và `study_segments` với ID UUID, activity, material/content version nullable, khoảng UTC đã xác minh, cumulative active duration và revision. Không backfill thời lượng lịch sử. Backup schema 21 giữ hai bảng này; schema cũ thiếu analytics được restore thành rỗng và khởi tạo mục tiêu phút 20 khi profile được truy cập. Checkpoint upsert theo ID/revision không cộng lặp delta. Material link không có FK bắt buộc để giữ lịch sử khi nguồn thay đổi; Reader history chỉ mở khi content version còn khớp. Migration 28 bổ sung `study_segments.content_version` nếu bản schema 27 đầu kỳ chưa có cột này. Giữ nguyên thời lượng đã ghi và để version cũ là null khi chưa có bằng chứng.

Migration 29 khôi phục metadata checkpoint bị thiếu ở bản schema 28 đầu kỳ từ các mốc bắt đầu và kết thúc đã được xác minh. Migration 30 thêm `study_segments.attempt_id` nullable cho Dịch và Chép chính tả khi có ID bản nháp thật. Backup schema 21 giữ liên kết tùy chọn này và đọc bản cũ với giá trị null. Lịch sử chỉ gắn thời lượng vào bài nộp khi owner, hồ sơ, loại và bài nguồn khớp. Thời gian chưa liên kết được hiển thị theo phiên đã đo.

## Pronunciation T26

Theo delta lưu trữ T26 v0.1.1 được chủ dự án duyệt ngày 07/12/2026, migration 31 bổ sung cặp nullable `assessments.pronunciation_job_id`/`pronunciation_details` và unique partial theo owner/attempt/job. Details JSON v1 có giới hạn 128 KiB UTF-8, kiểm tra với snapshot văn bản và thời lượng bản ghi; điểm từ các expert head thực, không suy ra từ transcript. Assessment cũ giữ null; bài đã nộp không bị sửa khi chấm lại.

Backup schema 22 giữ hai cột; bản 14–21 được chuẩn hóa về null. Phiên bản details tương lai trả `unsupportedVersion`, dữ liệu sai/ghi trùng job bị từ chối trước restore. Backup tiếp tục sở hữu recording media, không chứa pack/model hoặc PCM tạm của engine.
