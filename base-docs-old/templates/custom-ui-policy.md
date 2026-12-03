# Custom UI First — chính sách bắt buộc cho React Native

## 1. Ownership
- MUST tự sở hữu source code, public props, composition, styles, variants, design tokens, accessibility và tests của toàn bộ Base Component và feature UI. Xây dựng từ React Native primitives (View, Text, Pressable, TextInput, Image, Modal, FlatList, Animated...) và các API hỗ trợ được duyệt.
- MUST NOT cài, import, copy nguyên bộ UI Kit hoặc bọc component dựng sẵn từ React Native Paper, NativeBase, Tamagui, Gluestack UI, UI Kitten, RNEUI, hoặc các UI kit tương đương. Cấm cả khi package đã có trong lockfile; sự tồn tại không phải phê duyệt. Không dùng wrapper để lách quy định.
- Feature MUST dùng shared components nội bộ. Native primitives trực tiếp chỉ ở tầng implementation nội bộ hoặc ngoại lệ có lý do cho API native chưa được hỗ trợ; không dùng Text native trực tiếp tại feature. Không dùng style inline hoặc hardcode UI text, màu, spacing.
- Không lấy giao diện, preset theme hay component API của UI Kit bên ngoài làm nền tảng. UI theo design system của chủ dự án, không lấy màu/brand từ app cũ. Reuse source base nội bộ do chủ dự án quản lý.

## 2. Thư viện hỗ trợ: không phải UI Kit
Danh sách dưới đây là ứng viên, không phải allowlist đã duyệt hoặc yêu cầu cài đặt. Ưu tiên API React Native có sẵn; chỉ dùng lib khi có nhu cầu, đánh giá tương thích version/native build/license/security và được owner duyệt trong project context.

| Nhu cầu | Ứng viên | Giới hạn |
|---|---|---|
| Theme engine | react-native-unistyles | Style engine, không cung cấp UI kit |
| Gesture/animation | react-native-gesture-handler, react-native-reanimated | Behavior/animation, UI và styles nội bộ |
| Safe area | react-native-safe-area-context | Insets/provider |
| Vector rendering | react-native-svg | Vẽ SVG và icon nội bộ, không tự cài bộ icon |
| Navigation | React Navigation | Router, lifecycle; custom header/tab UI khi phù hợp |
| Form/state/validation | react-hook-form, zod, zustand | Logic; field UI tự viết |
| Large lists | FlatList mặc định; FlashList nếu có nhu cầu | Virtualization; item UI nội bộ |
| Test | Jest, React Native Testing Library | Dev/test only |
| OS integrations | native date picker, image/document picker, permission adapters | Chỉ dùng native surface khi cần/được duyệt; phần field/trigger/feedback vẫn nội bộ |

BottomSheet, dialog, select, toast, tab bar, checkbox, switch, skeleton, date calendar và chart: mặc định tự triển khai UI. Dùng gesture, animation, SVG hoặc API native làm nền nếu được duyệt. Native OS picker là ngoại lệ về giao diện hệ thống, không phải quyền dùng UI kit. Nếu cần lib chuyên biệt cung cấp UI (ví dụ sheet engine có sẵn view), phải dừng và xin duyệt riêng phạm vi; ưu tiên headless/behavior-only, không coi là mặc định. UI kit đa mục đích vẫn bị cấm trong base. Không tự cài package, kể cả ứng viên.

## 3. Ranh giới import và implementation
- `src/presentation/components/<name>/index.tsx`: implementation thực bằng primitives hoặc component nội bộ; `styles.ts`: theme tokens; `hook.ts`: logic tương tác; `types.ts`: contract khi cần; `__test__/`: tests.
- `src/presentation/components/<name>/hook.ts` hoặc adapter nội bộ phù hợp che giấu API thư viện hỗ trợ. Không expose type/props của vendor lên feature API nếu không cần thiết; không tạo tầng adapter rỗng.
- `src/styles/`: palette, semantic tokens, typography, radius, spacing, dimensions, theme registry; không import UI Kit theme.
- `src/assets/`: brand assets, font và icon được cấp quyền; typed icon registry; không tự lấy asset ngoài.
- `src/presentation/screens/`: compose nội bộ; không import component UI dựng sẵn từ package. Feature-local component phải theo cùng policy.
- `src/infrastructure/`: OS/service adapters (permission, media/file, storage...); không render UI.

Ví dụ hướng triển khai: Button = Pressable + Text nội bộ + Loading nội bộ; Input = TextInput + Block/Text nội bộ; BottomSheet = Modal/overlay + View + gesture/animation được duyệt; Select = Button/Pressable + nội bộ Modal/BottomSheet + List; DatePicker = lịch nội bộ hoặc OS picker đã duyệt + Input/trigger nội bộ; Chart = custom SVG primitives và accessible summary khi cần. Đây là hướng thiết kế, không phải source đã build. Kiểm tra focus, dismiss, gesture, keyboard, safe area, screen reader và native behavior trước khi công nhận hoàn thành.

## 4. Phê duyệt dependency
Mỗi đề xuất ghi tên package, version, lý do, API built-in đã xem xét, phạm vi import, phần UI sở hữu, license/security, native impact, test và owner approval. Chỉ cài sau phê duyệt; cập nhật manifest/lockfile/ADR khi được giao. Nếu repo cũ có UI kit, lập inventory và migration plan; không tự xóa dependency hoặc phá existing UI khi chưa duyệt. Không thêm usage mới.

## 5. Quality gate
- Kiểm tra manifest + lockfile + import source; phân biệt dependency trực tiếp với transitive, không xóa transitive dependency mù.
- CI/lint nên chặn import UI Kit bằng no-restricted-imports hoặc rule tương đương; kiểm tra cả subpath, require/dynamic import theo khả năng tool. Cấu hình thực tế theo repo, không tuyên bố đã cài.
- Kiểm tra dependency mới có approval, component catalog trỏ implementation nội bộ, theme/locale/testID/accessibility đúng, không có UI ngoài trá hình.
- Test behavior, showcase theme/locale/states và native smoke phù hợp. Nếu chưa chạy hoặc chưa có repo thì NOT RUN; không gọi PASS cho runtime.
