# Testing, QA & quality gates

| Tầng | Kiểm thử bắt buộc theo thay đổi |
|---|---|
| Domain | Unit: business rule, boundary, success/error, permission |
| Mapper/utils | Null, enum, đơn vị, round-trip, invalid input |
| Data | Integration: SQL thật/test DB, migration, transaction, repository, API contract |
| ViewModel/store | State transition, async, race, cleanup, retry, reset |
| Component/screen | RNTL: render, interaction, accessibility, i18n, loading/empty/error |
| Feature | BDD acceptance, E2E critical path trên nền tảng hỗ trợ |
| Security/sync | Negative permission, tenant isolation, offline, retry, conflict, restore |

- Các runner/queries dưới đây là ví dụ cho profile RN; stack khác dùng tương đương.
- Test theo Arrange–Act–Assert, tên mô tả hành vi. Không test implementation detail vô ích; không dùng snapshot thay cho assertion hành vi.
- Mock tại boundary (Repository/SDK/clock/network); không mock chính logic cần kiểm thử. Dữ liệu test deterministic, fake clock khi cần, reset mock/store/DB sau test.
- Dùng userEvent/fireEvent và findBy/waitFor đúng async; không sleep tùy tiện. Không bỏ test, sửa expectation để che bug hoặc cập nhật snapshot hàng loạt thiếu review.
- Mỗi bug fix có regression test nếu khả thi. Test mới đặt __test__/ theo convention gốc hoặc convention hiện hữu. Không ép coverage % tùy tiện; tuân thủ threshold dự án.
- Manual QA: thiết bị iOS/Android, theme/locale, keyboard, font scale, permission, offline/online, background/foreground, kill/relaunch, dữ liệu lớn và luồng cũ liên quan.
- Performance: đo trên release build và thiết bị đại diện; ghi dataset, device, metric. Mục tiêu tham khảo 60 FPS, query timeline <30ms, sync <2s chỉ khi PRD xác nhận; không tuyên bố đạt nếu chưa benchmark.



## Quy tắc chạy lệnh
Tra project-context, package scripts và lockfile. Chỉ gọi executable đã cài hoặc script repository; không dùng lệnh có thể tự tải package. Test mục tiêu → suite liên quan → lint/typecheck → build theo impact → E2E critical path nếu có harness. Không tự thêm runner. Không coi test JS là native build pass. Nếu E2E bắt buộc nhưng chưa có harness: BLOCKED hoặc waiver có owner; bổ sung manual QA không đồng nghĩa E2E PASS.

## Quality gate matrix
| Gate | Khi cần | Evidence |
|---|---|---|
| G1 Scope / acceptance | mọi task | diff, checklist, PRD |
| G2 Static | code typed/lint | typecheck, lint, format check |
| G3 Unit / component | logic/UI thay đổi | output runner |
| G4 Integration | I/O, schema, contract | real test DB/emulator/stub server |
| G5 Native/platform smoke | native/UI/release liên quan | device/OS/build và kết quả |
| G6 E2E | critical flow nếu harness active hoặc release yêu cầu | scenario, runner output |
| G7 Security / migration | permission, data, sync | negative tests, upgrade/rollback |
| G8 Review / docs | mọi task | review diff, docs/ADR cập nhật |

Có thể N/A nếu ngoài phạm vi và ghi lý do. Required gate NOT RUN/FAIL không được gắn DONE nếu chưa waiver. Coverage theo project, không tự đặt %. CI nên enforce typecheck/lint/test/boundary/secret scan/locale parity khi có tool; không giả định pipeline đã tồn tại.

## Manual UI matrix (RN)
Kiểm tra light/dark/theme khác được hỗ trợ; locale dài/ngắn, font scale lớn, screen reader, reduce motion, safe area, keyboard, thiết bị nhỏ/lớn, iOS/Android; states loading/empty/error/offline/retry; navigation/back/modal; data lớn và double tap. Test theo risk, ghi trường hợp chưa chạy. Test text dịch dùng translate thật theo profile RN, không prefix giả.

## Definition of Done
- [ ] Acceptance criteria và edge cases đã đáp ứng; không mở rộng scope trái phép.
- [ ] Đúng dependency rule, MVVM, folder, direct imports; không duplicate primitive.
- [ ] Type-safe, error handling, cleanup, DI, không secret/PII.
- [ ] Token-only styles, không inline style/hardcode text, locale đủ, testID/accessibility.
- [ ] UI state đầy đủ, kiểm tra theme/locale và platform liên quan.
- [ ] Unit/integration/regression/E2E theo gate matrix đã chạy hoặc ghi rõ blocker.
- [ ] Typecheck/lint/build liên quan đã chạy, kết quả trung thực.
- [ ] Migration, security, offline/sync và performance được kiểm tra nếu áp dụng.
- [ ] Diff không chứa thay đổi ngoài phạm vi; docs và public contract được cập nhật.
- [ ] Không còn blocker chưa được chấp nhận. Không đánh Done chỉ vì đã viết code.
