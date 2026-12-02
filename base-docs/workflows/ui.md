# UI workflow — component, screen, form

1. Đọc design contract, catalog, source/TSDoc, usages; kiểm tra token, locale, accessibility và navigation.
2. Define tree và scope: primitive/shared vs local; reuse trước khi tạo; ghi props và state matrix. Screen mới có typed route, MVVM hook, styles, test. Tab độc lập; modal nghiệp vụ local.
3. Thiết kế bằng token semantics, không hardcode; layout động qua component props hoặc API đã duyệt. Xác định safe area/keyboard/scroll, long locale, screen reader, reduced motion và platform differences.
4. Implement primitive trước adapters; screen render state/handlers từ ViewModel. Form dùng RHF/Zod nếu active, typed field, scroll error, submit guard, reset/dirty policy. Không viết SQL/SDK trong component.
5. Test props/events/disabled/loading/error, testID forward, translated text bằng translate thật; test state + navigation, manual theme/locale/device. Không coi static screenshot là test.
6. Update catalog nếu shared contract đổi; báo impacted usages và verification. Nếu thiếu primitive, bổ sung có test thay vì duplicate raw UI.
