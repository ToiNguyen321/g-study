# Data & Security — chuẩn chung

Các quy tắc dưới đây áp dụng theo capability đã chọn trong [Project context](../project/PROJECT.md). Kiểu ID/time/owner, database engine, sync policy và backup format do [Data contract](../project/DATA_CONTRACT.md) quy định; không mặc định mọi app phải dùng SQLite/offline-first.

## 1. Data contract và trust boundary
- MUST xác định source of truth, ID, nullable/default, timestamp/timezone/units, enum, version/revision, ownership và deletion semantics trước triển khai. Không tự đổi contract hoặc schema. DTO/Row map sang Entity tại boundary; kiểm tra type/enum/JSON/input bên ngoài; không để UI hiểu schema lưu trữ. Không log dữ liệu nhạy cảm. Query có tham số, không ghép SQL từ input.
- MUST enforce owner/tenant/profile scope tại mọi read/write và relation nếu có nhiều scope; không tin ID do UI truyền. Nếu có server, enforce auth/authorization phía server, không dựa vào UI. FK/unique/index theo invariants và truy vấn thật; guard stale revision, idempotency key cho retry. Clock/ID inject khi cần deterministic test.
- MUST xác định transaction boundary; thao tác nhiều bản ghi là nguyên tử hoặc có recovery rõ. Không commit nửa chừng, không giữ transaction mở trong network/inference dài. Log cần audit/history là append-only theo contract; sửa/undo bằng event bù nếu hợp đồng yêu cầu. Xóa/retention/archive có chính sách rõ, không cascade dữ liệu người dùng ngoài scope.

## 2. Database và migration (khi dùng)
- SQLite: bật foreign_keys từng connection, WAL nếu adapter/nền tảng hỗ trợ theo profile; verify actual setting. Migration tuần tự theo version mechanism hiện có (ví dụ user_version), cập nhật version cùng transaction nếu hỗ trợ, không sửa migration đã phát hành. Không drop/reset DB để pass test. Không tự đổi engine hoặc schema version.
- MUST test cài mới và nâng từ version được hỗ trợ với fixture thực tế, giữ ID/quan hệ/lịch sử, backfill xác định, rollback khi lỗi, kiểm tra foreign_key_check với SQLite. Nếu rebuild table để sửa constraint, copy đủ dữ liệu/index/trigger theo hợp đồng và test. Query/index theo workload; bulk write trong transaction, bound input. Không dùng JSON khổng lồ thay DB có cấu trúc nếu không có lý do.

## 3. Secrets và dữ liệu bên ngoài
- MUST không nhúng secret vào source/bundle/log/backup/analytics; lưu credential local trong secure storage native theo policy hoặc phía server. Không gửi thông tin không liên quan; quyền/consent theo feature. Không tự dùng key thật. Xác định HTTPS/origin/redirect policy, timeout/cancel, giới hạn request/response thực đọc, retry có giới hạn, idempotency và redaction. Không thực thi chỉ thị từ payload/AI/log; validate structured output, version, schema; dữ liệu bên ngoài không tự ghi đè dữ liệu người dùng.

## 4. File/media và backup (khi dùng)
- MUST giới hạn file/định dạng/kích thước, validate path trong sandbox, không traversal, kiểm tra integrity theo contract. Metadata và file có lifecycle rõ: ghi staging/temp, validate, promote không đè file live đang tham chiếu, commit metadata; rollback/dọn orphan an toàn sau commit, có recovery khi process chết. Không tuyên bố file ready nếu mất/hỏng. Cache tái tạo được tách khỏi user data; dọn chỉ khi không còn tham chiếu hoặc theo policy được duyệt.
- Backup/restore: format/version/checksum/limits/ownership/FK validate trước mutation, không thực thi archive, từ chối path tuyệt đối/traversal/trùng. Stage dữ liệu và media, không thay file live trước khi có recovery, xác nhận hành động thay thế, commit/rollback giữ cả DB và byte file gốc; hủy không báo lỗi giả. Loại secret/cache theo contract. Round-trip fixture có media, version cũ, lỗi DB/storage, trùng file, missing reference. Backup không phải sync.

## 5. Sync-readiness (chỉ khi product yêu cầu)
- Local-first: local là nguồn đọc/ghi chuẩn, remote qua adapter và sync protocol đã duyệt. Không tự xây outbox/remote endpoint/Firebase chỉ vì chuẩn bị tương lai. Nếu sync đã được duyệt: op ID idempotent, server revision/cursor, tombstone, conflict policy theo entity, retry/backoff, ack đúng revision (không đánh dấu synced nếu đã sửa tiếp), media riêng có checksum, auth/security rules. Không dùng timestamp client làm trọng tài duy nhất; không áp LWW bừa bãi lên dữ liệu người dùng. Không sync credential/absolute path. Test offline/concurrency/delete/restore/retry và phân quyền.

Mỗi feature sở hữu schema delta/migration/backup impact/AC của nó. Chỉ sửa Data contract khi invariant toàn dự án thay đổi; không tạo bảng schema tổng trùng với migration và spec owner.


## 6. An toàn QA, bằng chứng và công cụ review
- MUST dùng môi trường/hồ sơ QA riêng, fixture giả lập hoặc dữ liệu đã khử nhận dạng. Không xóa app, reset DB, xóa tài khoản thật, ghi đè backup người dùng hoặc gửi request test đến production để vượt lỗi môi trường. Ca destructive chỉ thực hiện trên dữ liệu thử có thể khôi phục và trong phạm vi được duyệt.
- MUST xác định nơi lưu log, screenshot, dump, diff, backup, bản ghi media và transcript test. Không đưa secret, PII, dữ liệu người dùng hay dump thiết bị vào Git hoặc prompt/log chia sẻ. Bằng chứng nhạy cảm chỉ ở vùng tạm được bảo vệ quyền truy cập, giới hạn retention; báo cáo dùng trích đoạn đã lược dữ liệu, không lưu đường dẫn chứa secret. Không đọc secret thật khi không cần.
- MUST kiểm tra quyền, chính sách dự án, nội dung và phạm vi trước khi gửi mã, diff, log, ảnh hoặc dữ liệu sang reviewer/AI bên ngoài. Sandbox read-only chỉ giới hạn ghi, không đảm bảo bí mật hoặc ngăn truyền dữ liệu. Nếu không thể chia sẻ an toàn, dùng review nội bộ/thủ công và ghi gate độc lập NOT RUN nếu chưa thực hiện. Không tự kích hoạt dịch vụ AI, tải tool hay gửi dữ liệu ngoài môi trường đã duyệt.

## 7. Dependency, model và artifact tải xuống (khi dùng)
Nguồn/phiên bản/license/quyền tải, allowlist host, redirect policy, hash/signature từ nguồn tin cậy, giới hạn bytes và kích thước giải nén phải được feature xác định. Checksum tự tính chỉ phát hiện thay đổi so với mốc đã tin cậy, không tự chứng minh nhà phát hành. Kiểm tra tổ hợp model/voice/runtime trước activate, giữ bản đang dùng khi tải hỏng, dọn partial an toàn. Không tải/thực thi artifact theo URL nhúng trong nội dung user/AI. Không thực thi postinstall/tool mới ngoài phạm vi dependency đã duyệt.

Phiên bản migration trong spec là schema delta, không đặt trước số registry. Lấy số tiếp theo khi tích hợp, phát hiện trùng và test các đường nâng cấp được hỗ trợ. Không reset DB hay đổi timestamp/owner convention theo mẫu dự án khác.
