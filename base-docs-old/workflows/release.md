# Release & delivery workflow

Release chỉ khi được người dùng/chủ dự án yêu cầu. Kiểm tra scope, version/build, env, secrets/signing, privacy/permissions, migration compatibility, backend rule/contract, feature flag, rollback và monitoring. Xác minh release build + smoke test trên platform mục tiêu; E2E critical paths nếu được yêu cầu. Test backup/restore và dữ liệu version cũ khi có migration. Không deploy rules/production DB hoặc publish store không được cấp quyền.

## Evidence
Ghi commit/build identifier nếu có, environment, platform/device, test matrix, known issues, waiver owner, rollout/rollback plan, monitoring owner. Build PASS không đồng nghĩa release published. Không claim test chưa chạy. Khi gate fail, dừng release phần liên quan và báo blocker.
