# Bug fix / refactoring / code review

## Bug fix
Reproduce bằng test hoặc steps/log đã redact; xác định expected/actual, scope và nguyên nhân gốc. Viết failing regression test nếu khả thi; fix nguyên nhân, không che bug bằng timeout, optional chaining, catch rỗng hoặc fallback sai. Chạy test lại, kiểm tra adjacent flows, report evidence. Nếu không reproduce được, ghi giả thuyết và test chưa chạy, không khẳng định đã fix.

## Refactoring
Inventory callers/public API/tests, baseline behavior. Define invariant và plan nhỏ; giữ behavior, route, testID, i18n, storage contract. Tách feature changes khỏi refactor. Không xóa code chỉ vì search không tìm thấy (dynamic references/native registration). Test trước/sau; migration riêng nếu breaking. Không format toàn repo.

## Review
Ưu tiên correctness, security/data loss, regressions, race/lifecycle, contract, test gaps, performance thực tế, maintainability. Review finding có severity, file/line, reproduction/impact và đề xuất; không fabricate findings. Phân biệt blocker, suggestion và question; không tự sửa ngoài scope review. Check authorization server-side, SQL parameters, locale/theme, testID, shared reuse và dependency direction khi áp dụng. Nếu không có finding, ghi phạm vi đã xem và residual risks.

## Handover
Dùng task-report: status, branch/diff (không tự commit), decisions, files, lệnh/evidence, blockers, next steps. Không lưu secrets, PII, raw customer data. ADR cho quyết định dài hạn; feature spec cập nhật khi contract thay đổi.
