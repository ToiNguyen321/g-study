# Bootstrap — triển khai foundation cho dự án mới

## Phase 0 — quyết định trước code
Điền project-context, chọn stack, phiên bản, package manager, min OS, product boundaries, locale/theme, capability. Xác nhận commands, dependency policy, CI, privacy. Với repo có sẵn, inventory, lập gap list và migration plan; không overwrite.

## Phase 1 — project shell
Khởi tạo framework bằng công cụ/version được duyệt; xác minh build mặc định. Configure TS strict, lint/format, alias runtime/test, CI và local scripts. Tạo folder cần thiết theo profile; `tools/scaffold-rn.py` chỉ tạo directories. Native projects do CLI sinh. Thiết lập env example không secret, asset/font handling, root app providers, DI, navigation typed, error boundary/logging phù hợp. Test harness + mock boundaries và smoke test trước thêm feature.

## Phase 2 — design foundation (RN)
Primitive palette → semantic theme → theme registry, Light/Dark/System nếu phù hợp; i18n dictionaries và typed keys. Build P0 theo catalog và dependency order, test mỗi component. Screen showcase nội bộ chứng minh variants, loading/disabled, long text, font scale, accessibility, themes. Không đưa nghiệp vụ cũ vào primitives.

## Phase 3 — application foundation
Thiết lập Result/error mapping, DI, state conventions, route contracts; chỉ thêm persistence/auth/network khi capability ON. Build một vertical slice nghiệp vụ nhỏ đã duyệt (Domain → Data khi cần → DI → ViewModel → UI) để chứng minh boundary, test, state transitions. Không tạo fake repository trong production.

## Phase 4 — readiness gate
- [ ] Project context ACTIVE, commands được xác minh, aliases cùng runtime/test.
- [ ] App build/smoke trên platform mục tiêu hoặc blocker được ghi.
- [ ] P0 components và token/i18n thực sự implement và test; catalog khớp source.
- [ ] Vertical slice được nghiệm thu; lint/typecheck/test PASS hoặc waiver.
- [ ] CI gate đã cấu hình theo project, không chỉ liệt kê tool.
- [ ] Docs/ADR, feature registry và owner cập nhật.

Chưa có hạ tầng native/CI thì ghi BLOCKED, không tuyên bố foundation production-ready. P1/P2 tạo theo nhu cầu, không build hết trước app đầu tiên.
