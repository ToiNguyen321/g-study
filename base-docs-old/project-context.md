# Project context — GStudy

Status: ACTIVE cho profile và app shell. Các mục TBD cần chủ dự án xác nhận trước khi triển khai phần liên quan.

Khi yêu cầu hoặc quyết định triển khai chưa rõ hay cần tham vấn, hỏi chủ dự án trước khi thực hiện phần liên quan. Không tự commit code.

| Mục | Giá trị cần điền |
|---|---|
| Product / owner / scope | GStudy MVP1, theo [phạm vi sản phẩm](../app-docs/01-product.md). |
| Platforms / min OS | iOS 15.1 (CocoaPods). Android API 24 (Gradle). |
| Active profile | `react-native`. Foundation UI viết riêng bằng React Native. |
| Runtime / framework / versions | Node.js ≥ 22.11.0, React Native CLI 20.2.0, React Native 0.88.1, React 19.3.0, TypeScript 6.0.3 (strict qua cấu hình React Native). |
| Package manager / workspace | Yarn 4.3.1, `nodeLinker: node-modules`, lockfile `yarn.lock` tại root. |
| Source root / aliases / naming exceptions | `src/` với alias `@/*` trong TypeScript, Metro và Jest. Entry point `index.js` → `App.tsx`. Màn hình và navigation dưới `src/presentation`. |
| DI / state / navigation | React Navigation Native 7.5.2, Bottom Tabs 7.22.0 và Native Stack 7.21.1, dùng Static API. Stack có `Tabs` (Home, Library, Vocabulary, Practice, Progress), `Settings` (S17), `BackupRestore` (S19), `Reader` nhận materialId và nguồn tùy chọn, `WordDetail` nhận vocabularyId, `Translation`, `Listening` và `Recording` nhận materialId và segmentId, `PracticeResult` nhận attemptId, `Review` (S13), `Mistakes` (S14) và `MistakeDetail` nhận mistakeId. Header và tab bar do GStudy render. Unistyles quản lý theme hiệu lực. React Context giữ trạng thái cài đặt giao diện và điều phối overlay host. `src/di/local-app.ts` ghép repository local, clock và language processor; `src/di/backup.ts` ghép sao lưu/phục hồi với media bridge native. |
| Theme engine / themes / locales | React Native Unistyles 3.9.0 và [token nội bộ](../app-docs/ui/01-theme.md). Giao diện có ba chế độ Sáng, Tối, Theo hệ thống. App đọc lựa chọn local trước khi mở navigator. Hai từ điển `vi.json` và `en.json` có chung bộ khóa. Mặc định UI tiếng Việt, chưa có màn hình đổi ngôn ngữ. |
| Forms / validation | TBD |
| Storage / offline policy / sync | SQLite local qua OP-SQLite. Migration 1 lưu hồ sơ local, hồ sơ học và cài đặt. Migration 2 thêm tài liệu, câu và vị trí đọc. Migration 3 thêm chế độ giao diện vào cài đặt local. Migration 4 thêm annotation và cỡ chữ Reader. Migration 5 thêm từ vựng, nghĩa, ngữ cảnh và thẻ ôn. Migration 6 thêm cache AI văn bản. Migration 7 thêm bản dịch, phiên luyện, bài làm và đánh giá. Migration 8 thêm giãn dòng Reader. Migration 9 thêm metadata tệp audio mẫu. Migration 10 mở rộng phiên/bài/đánh giá dùng chung cho chép chính tả. Migration 11 thêm metadata và liên kết bản ghi nháp. Migration 12 thêm bài nói, mode của bản nháp và liên kết recording bất biến sau nộp. Migration 13 thêm `review_logs` và `mistakes` cho SRS và sổ lỗi sai. Migration 14 thêm `color` cho đánh dấu tô màu văn bản trong `annotations`. Migration 15 thêm tùy chọn tự lưu từ được tô màu, mặc định bật. Migration 16 thêm cache, cấu hình và lượt tạo audio KittenTTS. Migration 17 thêm phiên Flashcard và Undo. Cloud sync ngoài MVP1. |
| API / backend / auth / tenant / permissions | T05 có adapter gateway HTTPS với URL, route, transport, model và cổng đọc thông tin xác thực được truyền vào. Gemini cá nhân mặc định chưa cấu hình. Người dùng lưu key trong kho bảo mật native sau khi kiểm tra và dùng Gemini trực tiếp theo [ADR-0009](decisions/ADR-0009-personal-gemini-key.md). Gateway thật chưa cấu hình. T07 dùng Gemini TTS và native player không thêm package theo [ADR-0010](decisions/ADR-0010-reference-audio.md). T09 xin quyền mic khi ghi và lưu AAC local theo [ADR-0011](decisions/ADR-0011-local-recording.md). T10 lưu bài nói và gọi Gemini audio input sau xác nhận theo [ADR-0012](decisions/ADR-0012-speaking-attempts.md). |
| Data classification / privacy / retention | TBD |
| Performance budgets / device matrix | TBD |
| CI provider / release / rollback | GitHub Actions chạy install, test, typecheck, lint và format trên PR, push vào `main` và khi kích hoạt thủ công. Release và rollback TBD. |
| Approved dependency / architecture exceptions | UI dùng API React Native và `react-native-safe-area-context` để xử lý insets. Chủ dự án duyệt `react-native-svg`, `@fortawesome/fontawesome-svg-core`, `@fortawesome/free-solid-svg-icons` và `@fortawesome/react-native-fontawesome` để hiển thị icon SVG qua [Icon](../src/presentation/components/icon/index.tsx). Chủ dự án duyệt Unistyles 3.9.0, Nitro Modules 0.37.2, peer `@react-native/normalize-colors` 0.88.1 và chuyển iOS sang CocoaPods. Owner duyệt `@gorhom/bottom-sheet` 5.2.14, Gesture Handler 3.5.1, Reanimated 4.8.0 và Worklets 0.14.1 cho sheet. Owner duyệt `@op-engineering/op-sqlite` 19.0.4 cho DB local. Test UI dùng Jest/renderer, test migration dùng SQLite của Node. Xem [ADR-0001](decisions/ADR-0001-custom-ui-foundation.md), [ADR-0002](decisions/ADR-0002-overlay-host.md), [ADR-0003](decisions/ADR-0003-local-workspace-sqlite.md), [ADR-0004](decisions/ADR-0004-theme-preference.md), [ADR-0005](decisions/ADR-0005-reader-navigation.md), [ADR-0006](decisions/ADR-0006-vocabulary-archive.md), [ADR-0007](decisions/ADR-0007-ai-boundary.md) và [ADR-0008](decisions/ADR-0008-unistyles-cocoapods.md). |

T14 ghim KittenTTS 1.2.0, ONNX Runtime React Native 1.24.3 và RNFS 2.41.0 theo đặc tả được giao. React Native CLI đã nhận diện dependency native. Trạng thái module trên thiết bị và benchmark còn chờ nghiệm thu. Xem [T14](../app-docs/features/T14_Offline_KittenTTS.md#16-ánh-xạ-triển-khai-trong-gstudy).

T15 ghim `ts-fsrs@5.2.3`. Schedule production còn dùng legacy T11 cho đến khi đạt gate native. Xem [ADR-0013](decisions/ADR-0013-smart-flashcard-sessions.md).

## Định danh ứng dụng

iOS Bundle ID và Android application ID dùng `com.danik.gstudy`. Android giữ namespace nguồn/Codegen `com.gstudy`. Các bản cài dùng ID cũ có sandbox riêng. Có thể dùng Sao lưu/Phục hồi để chuyển dữ liệu học, còn API key lưu riêng trên thiết bị và cần cấu hình lại.

## Capabilities (chọn rõ ON/OFF)
- SQLite và local-first: ON. Cloud sync và Firebase: OFF trong MVP1. Notifications, analytics, crash reporting, biometrics, media, export/import và E2E: theo phạm vi task được duyệt.

## Lệnh thực tế (không tự đoán)
| Gate | Command | Required? |
|---|---|---|
| Install (được phép) | `yarn install --immutable` | setup |
| Typecheck | `yarn typecheck` | yes |
| Lint / format check | `yarn lint` và `yarn format:check`. | yes |
| Unit / integration | `yarn test --runInBand --no-watchman` (Jest và React Test Renderer hiện có). | yes |
| Native smoke | iOS `(cd ios && pod install)`, rồi `yarn ios`. Android `yarn android`. | theo phạm vi |
| E2E | TBD | critical flows nếu có harness |
| Security / migration | TBD | khi áp dụng |

## Source of truth
- Product PRD: [Phạm vi MVP1](../app-docs/01-product.md).
- UI/UX: [Đặc tả UI](../app-docs/ui/README.md).
- Schema / API contracts: [Hợp đồng dữ liệu](../app-docs/03-data.md). Gateway thật chưa cấu hình. T07 dùng Gemini TTS và native player không thêm package theo [ADR-0010](decisions/ADR-0010-reference-audio.md). T09 xin quyền mic khi ghi và lưu AAC local theo [ADR-0011](decisions/ADR-0011-local-recording.md). T10 lưu bài nói và gọi Gemini audio input sau xác nhận theo [ADR-0012](decisions/ADR-0012-speaking-attempts.md).
- Current feature registry: [Đặc tả MVP1](../app-docs/README.md#feature-specs) và [trạng thái](../app-docs/IMPLEMENTATION_STATUS.md).
- Waivers: owner, reason, scope, expiration, follow-up issue.
