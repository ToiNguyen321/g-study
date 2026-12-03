<!-- legacy-spec: {"featureId":"FOUNDATION","ownerTasks":["T00","T01"]} -->
# Foundation — audit, workspace và hồ sơ local

**Task:** T00, T01 · **Phụ thuộc:** T00 trước T01 · **Sở hữu:** composition, khởi tạo workspace/hồ sơ local, language processor; dữ liệu preference thuộc F08.

## Audit base (T00)
Ghi phiên bản RN/React/TS, package manager, Android minSdk/target, iOS deployment target, Hermes/new architecture, navigation, persistence, thư viện file/audio/permission, UI, state và data fetching, script test, module hiện có và tình trạng build. Ánh xạ module đặc tả vào thư mục thực tế. Không cài package trong audit. Chỉ chọn dependency tương thích sau audit; ưu tiên công cụ sẵn có. Nếu thiếu cơ chế lưu trữ phù hợp, đề xuất SQLite adapter được duy trì cho RN CLI, hỗ trợ transaction/migration. Nếu chỉ có KV store, đánh giá database có cấu trúc thay vì lưu một JSON khổng lồ.

T01: UUID local ổn định; tạo local profile, language profile và app settings nguyên tử; en-US/vi, dailyReviewGoal 20, AI mặc định tắt, providerConfigId null. OP-SQLite bật FK/WAL; migration 1, kiểm tra seed lặp, rollback và restart. Language processor giữ offset UTF-16 theo F01. Theme setup theo rules/THEME.md. Không cài lại framework.

## Nghiệm thu
Audit manifest, script, native config, code và tests; seed idempotent, migration rollback, FK, processor Unicode/viết tắt/số thập phân, khởi động loading/error/retry, theme hydrate.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
