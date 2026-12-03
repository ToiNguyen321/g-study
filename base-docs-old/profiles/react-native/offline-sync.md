# RN Optional capabilities: SQLite, offline-first & sync

- Offline-first: SQLite là nguồn dữ liệu nghiệp vụ cho UI; remote sync cập nhật local rồi UI đọc local. Không bypass qua API để hiển thị cùng một entity. Auth và thao tác online-only đi qua UseCase/Service riêng.
- Bật foreign_keys và WAL theo connection/database; dùng parameterized SQL, không nối chuỗi từ input. Transaction cho batch, seed, multi-table write; rollback khi lỗi.
- Row snake_case, Domain camelCase; Mapper là boundary duy nhất chuyển đổi, xử lý null/undefined, boolean 0/1, enum và đơn vị.
- UUIDv4 client cho entity sync; timestamps Unix ms cho instant; YYYY-MM-DD cho ngày lịch; định nghĩa timezone và DST rõ ràng. Không dùng số ngày cố định thay cho phép tính ngày lịch khi nghiệp vụ yêu cầu.
- Bảng sync thường có id, created_at, updated_at, version, is_deleted, sync_state; chỉ thêm field cần thiết. Query nghiệp vụ lọc tombstone; soft delete tăng version và đánh DIRTY. Hard delete chỉ theo retention/privacy policy được duyệt.
- Migration tăng dần qua PRAGMA user_version; không sửa migration đã phát hành. Không dùng CREATE TABLE IF NOT EXISTS để giả lập thêm cột vào bảng cũ. Chỉ tăng version khi migration thành công. Kiểm tra upgrade từ mọi version hỗ trợ, fresh install, rollback, dữ liệu cũ và FK.
- Index theo query thực, composite/partial index khi phù hợp; EXPLAIN QUERY PLAN và benchmark dữ liệu đại diện. Không SELECT * hoặc full scan không cần thiết.

## Sync / background
- UI không import SDK cloud; SyncEngine chạy qua adapters. Local write thành công độc lập với mạng nếu nghiệp vụ cho phép.
- State machine DIRTY → SYNCING → SYNCED; lỗi quay DIRTY với retry/backoff; recovery trạng thái SYNCING sau crash. ACK chỉ đánh SYNCED khi version/revision gửi đi vẫn khớp, không chỉ kiểm tra state.
- Conflict policy phải thống nhất theo entity: append-only giữ các ID khác nhau; mutable dùng version/LWW hoặc merge được duyệt; tie-break deterministic, xử lý clock skew và tombstone. Không tự chọn timestamp thay Lamport khi tài liệu mâu thuẫn.
- Delta pull theo cursor ổn định, scope user/tenant/entity; xử lý timestamp trùng, pagination, tombstone; commit cursor cùng transaction apply dữ liệu. Full hydration khi restore hoặc cursor không còn hợp lệ.
- Listener có scope và cleanup; debounce/batch phù hợp; realtime giới hạn không được bỏ sót sửa/xóa lịch sử, cần delta reconciliation. Tối ưu quota nhưng không hy sinh correctness.
- Batch có idempotency key, retry an toàn và policy atomic/partial failure rõ ràng. Test mạng chập chờn, duplicate event, out-of-order, concurrent edit, revocation, crash giữa sync.
- API typed DTO, timeout, cancellation, error mapping; retry chỉ thao tác an toàn/idempotent. Không tự đoán endpoint.
- Background job tuân thủ giới hạn OS; không cam kết chạy đúng giờ khi app bị kill. Notification có permission, token rotation, cancel/reschedule, timezone, quiet hours và fallback được SDK/OS hỗ trợ.

## Enablement
Chỉ áp dụng SQLite + local-first khi project-context chọn; không kéo migration/schema của Cẩm nang dạy bé sang sản phẩm mới. Nếu dùng op-sqlite, kiểm tra API version thật. Firebase rules test emulator khi Firebase được bật. Version migration là integer monotonic, không dùng numbering sprint kiểu 6.1. Conflict policy entity-specific được duyệt, không tự sao chép LWW mâu thuẫn với Lamport. Đặc biệt kiểm tra stale ACK, cursor tie-break, scope revoke, media two-phase cleanup, restore/account linking nếu có.
