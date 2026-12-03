# Nguồn & quyết định chuẩn hóa

Nguồn trực tiếp: `quy_chuan_phat_trien_du_an.md` (mục 1–9), `styles_theme_engine.md` (mục 1–9), `REACT_HOOK_FORM_GUIDE.md` (mục 1–7), `AGENTS.md` v1.0; bối cảnh nghiệp vụ và các đặc tả sprint của Cẩm nang dạy bé (Sprint 1–7 gồm 6.1). Bộ mới giữ quy tắc kỹ thuật, không đóng gói schema/brand/role/KPI sản phẩm nguồn. Các file gốc không được sửa.

| Quy tắc / nguồn | Điểm đến |
|---|---|
| Context-first, no barrel, dependency, MVVM, shared layout (quy chuẩn mục 1–2, 6) | AGENTS, architecture, RN structure/components |
| Theme tokens, Unistyles, ergonomics, localization (theme engine, quy chuẩn mục 5) | RN design-system |
| Form schema, useController, nameTrigger, FormButton, scroll-to-error (form guide) | RN screens-forms, components |
| TestID, translate thật, unit tests (quy chuẩn mục 7) | RN design-system, testing |
| SQLite, migration, sync (quy chuẩn mục 3–4) | RN offline-sync, data-security |
| Workflow, workspace, git (quy chuẩn mục 8–9) | AGENTS, workflows, engineering |
| PRD, state/role/edge case, BDD & UI mapping (Sprint specs, tổng hợp v1) | templates, feature/ui workflows, capability standards |

## Chủ động chuẩn hóa (đề xuất mới, không phải claim đã implement)
- Tách universal, RN và capability; thêm project context, ADR, quality gates, impact analysis, review, refactor, security/performance checks, handover.
- Catalog P0/P1/P2 và contract props minh họa, internal showcase, scaffold folder. Không mặc định catalog đã có trong repo nguồn; P1/P2 mở rộng theo nhu cầu.
- Ưu tiên quy tắc index.tsx thật/no inline thay cho ví dụ Avatar.tsx/inline style cũ; tab độc lập thay home/tabs; hook.ts trừ khi JSX.
- RN mới có `app/` và `infrastructure/` để tách adapters khỏi pure utils; repo cũ giữ location đến khi duyệt migration. DI provider/injection là lựa chọn mới, giữ DIContainer pattern hiện hữu.
- Form mới mặc định `name`, nguồn dùng `nameTrigger`; bảo toàn API repo cũ. Không copy msb-shared-component hoặc Unistyles API version cụ thể. i18n test dịch giữ translate thật.
- Offline sync dùng integer migration tăng dần, version-aware ACK, conflict policy theo entity và scope. Không copy schema hoặc mâu thuẫn sprint numbering/timestamp.
- Không kiểm chứng runtime code, dependencies, native build, CI, SDK versions vì không có repository app. Script scaffold và link nội bộ được kiểm tra riêng; chỉ là documentation-first base.
