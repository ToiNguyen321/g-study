# ADR-0002 — Overlay dùng chung

**Trạng thái** · Accepted, theo yêu cầu và phê duyệt dependency của chủ dự án.

## Quyết định

`App.tsx` mount một `OverlayProvider`. Màn hình gọi `useOverlays()` để lấy `showBottomSheet`, `showModal`, `showPopup` và `showToast`. Mỗi hàm nhận JSX hoặc callback nhận `{ dismiss }`. Toast cũng nhận key tiếng Việt. `show*` trả handle để đóng đúng lần hiển thị đó. Host giữ tối đa một sheet/modal/popup và một toast. Một lần gọi mới cùng nhóm thay thế mục đang hiển thị. API feedback cũ tiếp tục gọi qua host này.

Modal toàn màn hình và popup căn giữa dùng `Modal` của React Native. Sheet dùng Gorhom để xử lý snap points, cử chỉ và tương tác cuộn. Nội dung, viền, nền, nút đóng và token của tất cả overlay thuộc GStudy. Popup và sheet đóng khi nhấn backdrop theo mặc định. Có thể tắt bằng `dismissOnBackdrop: false`. Toast thường tự đóng sau 5 giây. Toast lỗi giữ lại đến khi đóng hoặc thay thế. `durationMs: null` giữ toast hiện tại đến khi đóng hoặc thay thế.

## Dependency và kiểm chứng

Các gói được duyệt có license MIT. `@gorhom/bottom-sheet` 5.2.14 giới hạn ở adapter sheet. `react-native-gesture-handler` 3.5.1 cung cấp gesture root, `react-native-reanimated` 4.8.0 và `react-native-worklets` 0.14.1 cung cấp animation runtime. Cấu hình Babel dùng `react-native-worklets/plugin`. Các module native được autolink bằng Gradle và SwiftPM. Giữ menu/dialog đơn giản trên `Modal` gốc để giới hạn ảnh hưởng native ở sheet.

Kiểm tra đồng bộ SwiftPM, Metro và Jest. Native smoke trên iOS/Android cần xác nhận kéo sheet, snap points, backdrop, nút Back Android, keyboard và safe area. Jest dùng mock tại boundary Gorhom nên kiểm tra hợp đồng gọi, đóng và thay thế của host.

Tài liệu upstream [Gorhom](https://gorhom.dev/react-native-bottom-sheet/), [Gesture Handler](https://docs.swmansion.com/react-native-gesture-handler/docs/fundamentals/getting-started/) và [Reanimated/Worklets](https://docs.swmansion.com/react-native-reanimated/docs/guides/compatibility/).
