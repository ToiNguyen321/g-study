# T22 — User Identity & Feature Entitlements

<!-- feature-meta:start -->
```json
{
  "featureId": "T22",
  "specVersion": "0.2.1",
  "ownerTasks": ["T22"],
  "dependsOn": ["FOUNDATION.md", "F08_SETTINGS_BACKUP.md"],
  "ui": false,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

Chuẩn bị mô hình quyền sử dụng Free/Gold/Premium cho GStudy mà không làm mất quyền của người dùng thời kỳ đầu (grandfathering). Tách định danh dữ liệu học khỏi quyền thương mại. Đây là đặc tả đề xuất nền tảng P0, chưa quyết định giá/hạn mức/feature matrix, chưa bật giới hạn hay thu tiền. GStudy vẫn English-first, offline-first, không bắt buộc đăng nhập để học. Không phụ thuộc T20; không chặn release học tập vì chưa có billing.

Thực hiện sau T21 theo roadmap; giữ T00-T20 và các module đã có. Nếu source đã có phần implementation tương ứng, tận dụng và chỉ bổ sung phần thiếu, không rewrite hay audit lại toàn app.

## 2. Nghiệp vụ

- **ID:** base đã có UUID local owner/profile theo FOUNDATION/DATA_CONTRACT. Reuse `ownerId` làm khóa sở hữu dữ liệu học; không cấp lại ID mỗi lần boot/upgrade, không dùng device serial/advertising ID/email làm khóa. Không đổi ID khi mua gói, đăng nhập hoặc restore. `accountId` remote nullable khi có tài khoản thật; mapping tới owner local, không biến backup thành sync. Nếu cần `installationId` riêng cho đăng ký cài đặt, sinh UUID ngẫu nhiên, không dùng làm khóa sở hữu; reinstall có thể sinh mới.
- **Ba plan:** `free`, `gold`, `premium`. Plan không đồng nghĩa quyền từng feature. `legacyGrant` độc lập plan, không tạo plan thứ tư. Người dùng cũ giữ quyền/hạn mức thực sự được mở trước cutoff theo snapshot chính sách phiên bản; tính năng mới ra sau cutoff không mặc nhiên thuộc legacy, trừ chủ dự án cam kết thêm. Người dùng mới sau cutoff áp policy mới. Không tự coi người dùng cũ là Premium lifetime đối với mọi tính năng tương lai. Trong P0 mọi tính năng hiện được phát hành mở như cũ, không paywall, không quota mới. Future matrix/hạn mức/giá chỉ do owner duyệt.
- **Ngày tham gia:** thời điểm tạo local profile chỉ là bằng chứng local, không phải ngày server đáng tin cậy. P0 giữ `firstLocalSeenAt` một lần nếu có/được tạo (reuse createdAt đã có nếu đáng tin về mặt local), `firstObservedAppVersion`/build khi quan sát được; nâng cấp không ghi đè, không bịa version cài đầu nếu không biết. Không dựa vào thời gian thiết bị hoặc version app đang chạy để tự cấp quyền legacy chính thức.
- **Để bảo toàn quyền thật sau đổi máy/gỡ app:** trước khi bắt đầu phát hành có thu phí, cần cơ chế enrollment có nguồn tin cậy (dịch vụ nhỏ ghi `firstSeenAt` server UTC và subject ID, idempotent, chính sách cutoff và grant version). Không bắt login để học; có thể đăng ký anonymous khi được phép, liên kết tài khoản/store proof khi người dùng muốn bảo toàn xuyên thiết bị. Nếu chưa chọn backend, P0 chỉ chuẩn bị interface/local evidence, không tuyên bố đã bảo đảm quyền vĩnh viễn. Người học offline hoàn toàn trước cutoff hoặc gỡ app trước khi có enrollment có thể không xác minh được; chốt chính sách thiện chí/recovery trước khi bật paywall, không tự từ chối quyền cũ vì thiếu dữ liệu. Chỉ có store proof thực sự chứng minh điều kiện tương ứng mới được dùng; không giả receipt chứng minh ngày đầu mở app.
- **Future access:** `AccessPolicy`/`EntitlementService` quyết định theo feature key ổn định, policy version, trusted legacy grant và plan/entitlement hiệu lực. Legacy grants không mất khi hết subscription; paid grants hết hạn/refund/revocation theo nguồn thật; không xóa nội dung học khi đổi gói. Feature có hạn mức: đọc/xuất/backup dữ liệu cũ và truy cập core đã cam kết vẫn được; chỉ chặn tạo/thao tác mới theo policy, giải thích rõ. Không rải `if premium` ở screen, không dựa vào UI disable làm security boundary. Local gating cho UX, backend/provider có phí phải xác thực/kiểm tra quyền ở server khi triển khai. Không ship secret signing/IAP key vào app.
- **Thứ tự quyết định future:** maintenance/core/data safety → legacy grant hợp lệ → quyền mua còn hiệu lực → Free policy; có quyền từ nhiều nguồn lấy hợp nhất feature, quota theo chính sách có lợi đã duyệt, không tự hạ entitlement đang hợp lệ. Không có mạng: dùng snapshot quyền đã xác minh theo policy offline/grace được duyệt; lỗi refresh không lập tức xóa quyền cũ; chưa có bằng chứng không tự cấp Premium. P0 luôn allow vì chưa kích hoạt monetization, không tạo signed token giả. Chỉ server/store verification thực mới là nguồn quyền khi paid activation.

## 3. UI/UX

N/A: P0 chỉ chuẩn bị identity và access contract, không thêm login, paywall, tab, badge, pricing screen hoặc giới hạn. Khi future activation được chủ dự án duyệt, Settings có thể thêm mục Gói sử dụng/quản lý quyền, restore purchases, quyền đời đầu và giải thích hạn mức; thiết kế và QA riêng trước triển khai. Không hiện lời mời mua khi người dùng cũ đã được quyền tương ứng.

## 4. Dữ liệu và tích hợp

Không đổi bảng owner/profile hiện có nếu đã đủ. Contract logic đề xuất, có thể map vào source và mở rộng additive khi cần; không tạo bảng lớn hay migration chỉ để giữ placeholder cho future:

| Entity | Trường / ý nghĩa |
|---|---|
| Local identity | `ownerId` hiện có, `firstLocalSeenAt` UTC nullable khi không biết, `firstObservedAppVersion` nullable, `accountId` nullable khi chưa link. Local evidence không phải quyền được xác minh. |
| Access policy | `policyVersion`, `monetizationEnabled` (P0 false), feature keys/plan grants/limits theo cấu hình typed khi duyệt. Không rải mốc ngày hoặc feature limits trong UI. |
| Future verified identity | `subjectId` server, `firstSeenAt` server UTC, liên kết owner/account/store proof phù hợp, consent/privacy metadata tối thiểu; không lưu raw lịch sử học cho enrollment. |
| Future grant | `grantId`, `subjectId`, `source` (legacy/purchase/manual nếu duyệt), `featureKeys` hoặc policy snapshot version, hạn mức nếu có, `issuedAt`, `expiresAt` nullable, `status`, `policyVersion`; legacy grant đã cam kết không tự hết hạn vì plan đổi. |
| Future entitlement snapshot | signed/verified claims gắn subject, policy version, valid-until/grace theo policy, verifiedAt; dùng secure storage phù hợp, chống nhận nhầm subject; không tin `plan` do client/backup khai báo. |

Feature keys ví dụ `analytics.advanced`, `dictionary.full`, `vocabulary.import`, `decks.custom`, `ai.studyInsights` (chỉ là keys đề xuất; không quyết định gói). Port logic `getAccess(featureKey, context) -> allowed/denied(reason, limit, remaining?)`; P0 trả allow cho chức năng có thật, capability unavailable vẫn theo module riêng. Không coi tính năng chưa triển khai là được entitlement cấp và đã chạy. Chỉ thêm minimal interface nếu hữu ích, tránh wrapper thừa quanh mọi thao tác. Future quota theo count/period thật, idempotency và scope rõ khi chủ dự án duyệt.

Backup F08 giữ owner/data; không chứa purchase receipt, auth token, secret hoặc quyền trả phí tự khai. Restore bảo toàn dữ liệu; entitlement gắn với subject verified không bị ghi đè bởi nội dung backup; xử lý link/owner mapping rõ ràng, không tự nâng quyền bằng import file. Local first-seen evidence nếu lưu trong backup chỉ là evidence, không cấp grant. Migration additive theo registry thật, không sửa migration phát hành, không reset dữ liệu. Không gửi analytics/hardware ID để làm identity. Nếu sau này dùng dịch vụ enrollment, chỉ gửi anonymous enrollment ID tối thiểu qua HTTPS; công bố quyền riêng tư và xử lý xóa/link/khôi phục phù hợp trước bật.

## 5. Thiết kế kỹ thuật

### Component và state

P0 reuse LocalProfile/DI/repository hiện có; một domain service/policy resolver nhỏ, inject clock/policy khi cần test. Các feature tiêu thụ quyền qua contract này khi thực sự cần, không bắt sửa hàng loạt màn hình chưa có gate. Không đổi luồng học. Future billing adapter (Apple/Google hoặc giải pháp được duyệt), backend verifier/entitlement store và Settings UI thuộc pha triển khai riêng, chưa chọn dependency. Nếu cần secure recovery xuyên máy, chọn cơ chế account/link trước cutoff; không đặt login là dependency của learning analytics. Không cho Gemini quyền phân loại plan hoặc cấp entitlement.

### Lifecycle và chất lượng

Boot đọc identity local sẵn có, không chờ mạng, tạo id idempotent nếu chưa có. Không có request enrollment nếu chưa chốt backend/quyền riêng tư. Policy P0 mở tính năng; cache local nhẹ nếu có; không poll hoặc gọi billing mỗi screen render. Future refresh khi launch/foreground/purchase/restore phù hợp, cancellation/generation khi owner/account đổi; server quyết định cutoff UTC và snapshot version, không dùng device clock làm nguồn cấp quyền. Kiểm chứng chính sách thanh toán/store/account deletion tại thời điểm triển khai, hỗ trợ khôi phục mua hàng, xử lý hết hạn/hoàn tiền; không tự chọn phương thức thu tiền/giá. Không làm giảm hiệu năng Reader/T20 hoặc gửi dữ liệu học. Không commit/publish dịch vụ, bật payment hay thay signing khi chưa được giao.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T22.01 | P0 reuse owner identity, first-seen evidence tối thiểu, upgrade/restart | none | AC-01, AC-02 |
| T22.02 | P0 access policy contract mở mặc định, test legacy logic với fixture | T22.01 | AC-03, AC-04 |

P1 (chưa giao code): chốt cutoff, quyền legacy, matrix Free/Gold/Premium, nguồn xác minh/enrollment trước rollout thu phí, khôi phục đa thiết bị, store billing và offline grace. Đặc tả delta và AC sau khi có quyết định thực tế, không làm thành gate của P0.

## 7. Nghiệm thu và kiểm thử

- AC-01 — Owner UUID ổn định, nâng cấp/restart không tạo owner mới hoặc làm lạc dữ liệu. Kiểm thử: cài mới, restart, upgrade fixture, profile/backup restore, existing owner ID còn nguyên; first observed version không giả version cài đầu.
- AC-02 — Bằng chứng local không được giả làm entitlement đáng tin cậy. Kiểm thử: đổi giờ, sửa/restore firstLocalSeenAt, thiếu metadata và reinstall; không tự cấp legacy/Premium đã xác minh; không gửi PII/network hoặc log secret.
- AC-03 — P0 không hạn chế người dùng. Kiểm thử: Free/legacy/unknown/offline đều dùng được mọi chức năng hiện có; capability thật vẫn kiểm tra; không paywall, không login hoặc fetch chặn boot.
- AC-04 — Logic quyền có thể mở rộng mà không trộn với dữ liệu học. Kiểm thử: pure fixture, legacy grant giữ feature đã cam kết khi plan đổi/hết hạn, feature mới không mặc nhiên được cấp, grant subject khác không áp dụng; nhập backup không nâng quyền; test fixture không phải billing/server verification.

## 8. Quyết định và giới hạn

Đổi số từ T21 cũ sang T22 theo roadmap v1.0; không thay owner dữ liệu hoặc migration ID. T21 hiện là kho học liệu/xếp lớp. Không phụ thuộc T21 để triển khai identity; toàn bộ quyền vẫn mở. Trước khi hứa quyền vĩnh viễn xuyên thiết bị, phải có cơ chế xác minh thực, không coi local P0 là bảo đảm. Mức giá tham khảo chưa chốt: Gold 199.000đ early bird/299.000đ mua một lần; Premium 49.000đ/tháng hoặc 399.000đ/năm; Free 0đ. Không hardcode giá, quota hoặc mua hàng ở v1.0.

Chủ dự án dự kiến 3 plan Free/Gold/Premium và bảo toàn người dùng trước thời điểm thu phí. Đề xuất bảo toàn các feature/hạn mức đã mở ở ngày cutoff (không tự hứa mọi tính năng tương lai miễn phí), chưa có quyết định giá/matrix/cutoff hoặc cơ chế tài khoản/server/store. T22 chỉ là nền tảng đề xuất, không bật paywall, không thay mục tiêu không thu tiền MVP1 trong PROJECT. Muốn cam kết xuyên reinstall/thiết bị, cần xác minh enrollment trước thời điểm cutoff; UUID + local timestamp đơn độc không bảo đảm. Không buộc người dùng cũ migrate dữ liệu, không thu thập dữ liệu cá nhân thừa. T22 độc lập T20 và các feature học; chưa có source checkout để xác minh tên entity/port thực tế. Không thêm status DONE hoặc approval giả.
