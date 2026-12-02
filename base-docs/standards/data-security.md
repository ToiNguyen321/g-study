# Data, API & security (capability-based)

Chỉ áp dụng các phần tương ứng năng lực đã bật. Không mặc định DB, cloud hay auth.

- API: xác minh endpoint/contract, validate DTO, timeout/cancel, typed errors, idempotency cho retry mutation; không log raw payload nhạy cảm. Pagination có stable cursor/order; test duplicate/out-of-order.
- Persistence: schema versioning, parameterized queries, transactions, indexes theo query thực; upgrade từ version còn hỗ trợ, fresh install, rollback khi thất bại. Không sửa migration đã phát hành. Giữ data contract và compatibility.
- Data classification: phân biệt public/internal/private/sensitive, ownership và retention; minimize data, redact logs, không dùng production data trong test. Backup/restore/export phải xác thực, versioned, validate và dọn file tạm.

- Least privilege, deny by default, RBAC/ownership/tenant isolation kiểm tra ở server và UseCase; ẩn nút UI không phải authorization. Test truy cập chéo tenant, spoof author/role, sửa trường bất biến, quyền bị thu hồi.
- Invite token ngẫu nhiên, hết hạn, single-use, redeem atomic phía server, chống brute force; không tin role do client tự khai.
- Phân loại dữ liệu shared/private/device-only; không sync dữ liệu private sang người khác. Logout/switch account phải dọn cache và listener đúng scope; xử lý dữ liệu offline khi quyền bị thu hồi.
- Guest-first/account linking nếu phù hợp; bảo toàn UID và dữ liệu; xử lý credential conflict, offline auth, restore, logout. Không tạo tài khoản mới thay linking nếu chưa có policy merge.
- Secrets dùng env/secure storage/backend; không commit credential, signing key. Media riêng tư không dùng public URL mặc định. Backup/export có xác thực phù hợp, mã hóa chuẩn khi cần, schema version, kiểm tra file và restore transaction; dọn file tạm.
- Analytics/Crashlytics qua interface và DI; event typed, không PII; consent và retention theo yêu cầu. Không gửi log nhạy cảm hoặc thông báo lock-screen chứa dữ liệu riêng tư mặc định.
- Không deploy rules, functions, production DB hoặc gửi notification thật khi chưa được phép. Test security rules bằng emulator nếu dùng Firebase.

## Threat / permission review
Với mỗi feature xác định actor, resource, operation, trust boundary, tenant/ownership, fields bất biến, revocation và abuse cases. Test deny-by-default, cross-tenant, spoof identity/role, expired/reused token. Client validation không thay server authorization. Không triển khai production hoặc chạy destructive migration nếu chưa có phê duyệt.
