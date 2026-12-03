# Feature Specification — quy chuẩn duy nhất

Áp dụng cho AI và developer. [AGENTS](../../AGENTS.md) định tuyến; [Engineering](ENGINEERING.md) quy định chất lượng code. Tài liệu này sở hữu cả cách viết và mẫu; không tạo PRD, UI spec, data spec, task plan hoặc ví dụ riêng cho cùng một feature.

## A. Quy trình viết và cập nhật
1. **Inspect:** tìm owner hiện có, đọc yêu cầu, profile, dependency và source/test được cung cấp; ghi giới hạn kiểm chứng. Phân biệt `required`, `observed`, `proposed`, `unverified` tại thông tin có ảnh hưởng quyết định. Không biến đề xuất thành hiện trạng.
2. **Specify:** tạo một file `features/<ID>_<SLUG>.md` hoặc sửa owner hiện tại. Giữ 8 mục theo mẫu, cho phép mục con và mức độ chi tiết theo rủi ro. Không tạo bản FINAL/V2 song song, không chép lại rules hay contract owner khác. Extension nêu rõ phần thay thế, phần giữ, thời điểm kích hoạt.
3. **Review:** kiểm tra cấu trúc nếu có tool, rồi review nghiệp vụ bằng checklist C. Đưa điểm chặn vào mục 8; không giấu `UNVERIFIED` để pass. Chỉ ghi `BLOCKER:` khi thiếu quyết định/bằng chứng thực sự cản trở phần được đề nghị duyệt. Không tự chốt contract trọng yếu. Bug nhỏ có yêu cầu rõ và không đổi contract dùng spec hiện tại, không tạo thêm file chỉ để đủ thủ tục.
4. **Handoff:** cập nhật dòng task/status tại [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md). SPEC không cấp quyền code. Chủ dự án duyệt contract/delta trước implementation; không cần duyệt lại một contract không đổi. Đổi contract đã duyệt thì tăng specVersion và ghi delta mục 8. Kết quả test, approval và tiến độ chỉ ở status.

Metadata JSON ngắn giữa hai marker `feature-meta`: `featureId`, `specVersion`, `ownerTasks`, `dependsOn`, `ui`, `format` (3). `ownerTasks` chỉ gồm task thuộc file; subtask thuộc task cha (không khai báo lặp từng subtask). `dependsOn` là danh sách tên file Markdown cùng thư mục thực sự cần đọc trước; dependency cứng không vòng. Các file chỉ tích hợp/được tham chiếu có thể ghi ở mục 1 mà không biến thành dependency cứng. `ui` xác định có thay đổi UI không. Format 3 chỉ áp dụng file mới/đặc tả được chuyển đổi; marker `legacy-spec` trên tài liệu cũ xác định owner và không chứng minh đạt mẫu. Khi sửa legacy nhỏ, sửa trực tiếp đúng mục, giữ ID cũ; khi đổi lớn, chuyển sang mẫu 8 mục sau đối chiếu không mất yêu cầu. Không tạo registry/hash legacy thứ hai. File `reference-only` là lịch sử/hướng dẫn, không sở hữu task. Không thêm marker legacy cho file mới để né checker.

## B. Mẫu duy nhất (8 mục)
Phần giữa hai marker dưới đây được dùng nguyên văn bởi generator. Điền placeholder `[[...]]`, không ép số dòng/bảng. Mục không áp dụng ghi `N/A: lý do`. Với UI, các mục con Bố cục, Thao tác, Trạng thái và Component và state là tối thiểu; nhiều màn hình có thể dùng mục con cấp 4 hoặc bảng. Không ép vẽ wireframe nếu mô tả bố cục đã đủ; tính năng UI phức tạp cần wireframe. AC-01 trở đi bắt buộc và ổn định trong file; BR/UI/TC ID tùy độ phức tạp. Khi chia subtask, dùng bảng trong mẫu với ID, dependency (cùng file, `none` nếu không), AC; dependency ngoài file nêu mục 1/metadata. Một task không chia nhỏ dùng `N/A: thực hiện trực tiếp <task>` thay bảng.

<!-- feature-template:start -->
# __FEATURE_ID__ — __TITLE__

<!-- feature-meta:start -->
```json
__METADATA_JSON__
```
<!-- feature-meta:end -->

## 1. Tổng quan
[[Mục tiêu/user story, kết quả quan sát, trong/ngoài phạm vi, P0/P1 nếu có. Nguồn đã đọc và giới hạn source; dependency/contract owner, phần giữ nguyên.]]

## 2. Nghiệp vụ
[[Luồng chính: entry → guard → xử lý → commit → phản hồi. Quy tắc cụ thể, default/giới hạn/đơn vị, validation, trạng thái và chuyển trạng thái, nhánh lỗi/hủy/retry/restart nếu liên quan. BR-ID tùy độ phức tạp.]]

## 3. UI/UX
### Bố cục
[[Route/params, entry/exit/back, header/body/footer, scroll, bàn phím, nội dung dài; wireframe khi cần. Dùng design system hiện có.]]
### Thao tác
[[Control/label, điều kiện enabled/disabled/loading, event, kết quả/lỗi. Motion gắn event, reset/interrupt/reduce motion.]]
### Trạng thái
[[Loading, ready, empty, filtered empty, pending, error/retry, offline/missing/permission nếu áp dụng; accessibility, focus, font lớn, testID.]]

## 4. Dữ liệu và tích hợp
[[Input/output, validation/nullable/error, entity/schema delta và owner scope, unique/index/FK nếu có; use case/repository/API/adapter logic, transaction/idempotency, cache/media/backup. Tên chưa xác minh là đề xuất. Migration version lấy lúc tích hợp.]]

## 5. Thiết kế kỹ thuật
### Component và state
[[Phân tách vùng UI/module, trách nhiệm, scope, state owner, props/events, reuse/caller. Theo Engineering 2.1, đánh giá dùng chung, composition hoặc tách riêng; nêu lý do ngắn nếu lựa chọn phức tạp/có ảnh hưởng caller, không ép tách hoặc nhân bản. Không gom toàn bộ vào screen/hook. Với feature không UI, mô tả module/use case/adapter hoặc N/A có lý do.]]
### Lifecycle và chất lượng
[[Boundary, race/cancel/cleanup, privacy/security, giới hạn tài nguyên và metric/cách đo nếu cần. Note/TSDoc cần giải thích invariant, lý do và hậu quả.]]

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| __FEATURE_ID__.01 | [[Slice có thể nghiệm thu]] | none | AC-01 |

## 7. Nghiệm thu và kiểm thử
[[Chiến lược theo Engineering mục 6.2: flow/entry thực sự bị ảnh hưởng, trạng thái ban đầu → thao tác → kết quả cuối, nhánh lỗi/hủy/retry và lifecycle theo phạm vi. Loại test, boundary mock/fixture, vị trí test theo owner, helper cần reuse và regression. Nếu không có UI, mô tả test logic/contract tương ứng, không ép user flow.]]

- AC-01 — [[Điều kiện + hành động + kết quả quan sát được]]. Kiểm thử: [[Kịch bản Arrange/Act/Assert hoặc Given/When/Then, kết quả cuối, loại test và regression liên quan]].

## 8. Quyết định và giới hạn
[[Quyết định/giả định/điểm chưa xác minh; BLOCKER: chỉ khi còn điểm chặn thực sự. Điều kiện kích hoạt theo capability, compatibility, migration/backfill/rollback/recovery nếu áp dụng; delta so với spec trước. Không ghi PASS/FAIL hoặc tiến độ ở đây.]]
<!-- feature-template:end -->

## C. Checklist review nội dung
- Scope/default/guard rõ đến mức hai developer không hiểu khác hành vi? UI action, state và đường lỗi đủ? Không dùng gesture mơ hồ để suy luận ý định, không animation thay nghiệp vụ.
- Nguồn thật, yêu cầu, đề xuất và chưa xác minh đã phân biệt? Contract nào sở hữu, contract nào tiêu thụ? Có phá dữ liệu, compatibility hoặc caller cũ?
- Component/state/use case có trách nhiệm rõ, lựa chọn reuse/composition/tách riêng phù hợp contract và phạm vi ảnh hưởng? Shared primitive/contract ổn định được reuse, nếu lặp UI đơn giản thì có lợi cho bảo trì và không nhân bản nghiệp vụ? Note/TSDoc giúp con người bảo trì? Không thêm tầng rỗng, không chia vụn.
- Mỗi hành vi quan trọng có AC và cách kiểm thử? Với UI, test đã bao phủ entry có ý nghĩa, thao tác thực và trạng thái cuối, nhánh lỗi/alternative theo contract; boundary mock, test owner và regression đã rõ theo Engineering 2.3/6.2? Subtask có AC, dependency hợp lệ, thứ tự thực hiện khả thi? Test case là kế hoạch, không phải bằng chứng chạy thật.
- Rollout/capability, migration/restore, error/permission/async/cleanup đã xem xét theo phạm vi? Không áp dụng ghi N/A kèm lý do. Không tự duyệt điểm chặn.

Ví dụ ngắn về chất lượng: AC-01 — Khi danh sách có cả mục đang hoạt động và đã lưu trữ, chọn lọc đang hoạt động chỉ hiển thị mục đang hoạt động; xóa bộ lọc khôi phục danh sách theo default. Test: mở danh sách dữ liệu trộn → chọn bộ lọc → kiểm tra mục hiển thị và bị loại → xóa bộ lọc → xác nhận danh sách trở về default; thêm ca không có kết quả. Screen flow đặt trong `__test__/` của màn hình sở hữu; nếu logic lọc độc lập, unit test tại module sở hữu. Không cần BR/TC riêng nếu không tăng giá trị truy vết.

## D. Tạo, kiểm tra, giao việc
Nếu repo có script được cung cấp, chạy từ root: `node scripts/docs.mjs new --id T16 --slug NEW_FEATURE --title "Ten tinh nang"` (thêm `--no-ui` nếu không UI); sau khi điền `node scripts/docs.mjs check --ready --file app-docs/features/T16_NEW_FEATURE.md`; kiểm tra toàn bộ `node scripts/docs.mjs check --all --ready`; test công cụ `node --test scripts/docs.test.mjs`. Không có script thì dùng mẫu và checklist thủ công. Checker kiểm tra cơ học, không phê duyệt nghiệp vụ, không chứng minh source hay native đã đạt. Legacy được báo riêng, không đánh đồng với format 3. `UNVERIFIED` là thông tin hợp lệ; blocker thực sự hoặc placeholder chưa điền không được qua ready.

Prompt dùng lại: “Đọc AGENTS.md. Chế độ SPEC: tạo/cập nhật đúng owner theo FEATURE_SPECIFICATION, giữ 8 mục, đủ nghiệp vụ/UI/data/component/AC theo phạm vi. Phân biệt bằng chứng và đề xuất, kiểm tra cấu trúc và checklist, cập nhật status, chưa code.” Khi triển khai: “Thực hiện <task> theo contract đã duyệt; đọc owner và dependency cần thiết, không viết lại docs; verify và cập nhật status.”
