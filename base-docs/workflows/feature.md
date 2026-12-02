# Feature workflow

1. BA: goal, non-goal, actor/roles, user stories, business rules, edge cases, BDD acceptance. Dùng feature-prd.
2. Technical design: impact analysis, entity/data/API contracts, security and migration, rollback, dependency, test plan. Dùng technical-spec + ADR nếu đổi kiến trúc.
3. UI/UX: flow, component tree, shared reuse, state matrix, token/locale/testID mapping, interaction. Dùng ui-spec khi có UI.
4. Plan: liệt kê files, scope, sequence, tests, blockers. Không đoán contract chưa duyệt.
5. Implement vertical slice: domain, data/mapper, DI, presentation theo scope; test cùng code. Verify từng lớp, kiểm tra no barrel/reuse theo profile.
6. Test acceptance: unit/integration/BDD; native/E2E/security/migration theo capability. Manual matrix cho UI.
7. Self-review: diff, usages, permissions, failure paths, race, compatibility, docs. Fix regression, không mở rộng scope.
8. Delivery: task-report, evidence và open issues; gate bắt buộc chưa đạt = PARTIAL/BLOCKED hoặc waiver được duyệt.

Spec đặt `docs/features/<feature>/prd.md`, `technical.md`, `ui.md`, `test-plan.md` khi cần; không tạo tài liệu rỗng chỉ để đủ sơ đồ. Task nhỏ gộp trong issue/spec, vẫn giữ acceptance/evidence.
