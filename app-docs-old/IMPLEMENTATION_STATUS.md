# Trạng thái triển khai

[Mục lục](README.md) · [Backlog](07-backlog.md)

**Ngày audit** · 02/12/2026

**T00 · PARTIAL** · Đã đối chiếu source với MVP1 và kiểm tra baseline JavaScript.

**T01 · PARTIAL** · Code và test local hoàn thành. Chủ dự án yêu cầu hoãn xác minh build/smoke native.

**T02 · PARTIAL** · Thư viện và từ điển JSON đã tích hợp. Còn smoke native.

**T03 · PARTIAL** · Reader, ghi chú và tiến độ đã tích hợp. Còn smoke native.

**T04 · PARTIAL** · Từ vựng offline, ngữ cảnh Reader và thẻ ôn đầu tiên đã tích hợp. Còn smoke native.

**T05 · PARTIAL** · Gemini API key cá nhân và dịch câu mẫu đã qua kiểm thử local. Chờ xác minh iOS, Android và Gemini thật. T10–T13 chưa triển khai.

**T06 · PARTIAL** · Reader song ngữ, gợi ý nghĩa và luyện dịch hai chiều đã qua kiểm thử local. Chờ nghiệm thu native và Gemini thật.

**T07 · PARTIAL** · Đã triển khai tạo/cache/phát audio mẫu theo câu và bổ sung giãn dòng, ghi chú trên chữ. Nghiệm thu trên thiết bị và Gemini thật hoãn theo yêu cầu.

**T08 · PARTIAL** · Luyện nghe và chép chính tả offline đã qua kiểm thử local. Nghiệm thu thiết bị tiếp tục hoãn.

**T09 · PARTIAL** · Ghi và phát bản nháp local đã triển khai. Kiểm thử native và quyền mic thực tiếp tục hoãn.

**T10 · PARTIAL** · Hai chế độ luyện nói local, bài nộp bất biến và đánh giá AI tùy chọn đã qua kiểm thử local. Chờ nghiệm thu native, shadowing đồng thời và Gemini thật.

**T11 · PARTIAL** · Ôn tập SRS, lịch sử `review_logs`, Sổ lỗi sai và tích hợp lưu lỗi trên màn hình kết quả đã qua kiểm thử local. Màn S13 đã tối ưu phiên học với thẻ co theo vùng nhìn thấy, rating/footer cố định và phần đáp án dài cuộn bên trong thẻ. Chờ kiểm tra component và nghiệm thu native.

**T12 · PARTIAL** · Đồng bộ 5 tab (`Today`, `Library`, `Vocabulary`, `Practice`, `Progress`), đẩy `Settings` (S17) + `BackupRestore` (S19) vào stack, cài đặt mục tiêu/ngôn ngữ/giọng đọc và export/restore `.zip` không chứa secret/`ai_cache` đã qua kiểm thử local. Chờ smoke native. T13 chưa triển khai.

## T00 — Phạm vi và nguồn đối chiếu

- Đọc [AGENTS.md](../AGENTS.md), [mục lục MVP1](README.md), đặc tả [01–08](README.md) và [F01–F08](README.md#feature-specs). Đối chiếu với [project context](../base-docs/project-context.md), [kiến trúc base](../base-docs/standards/architecture.md), [quy ước RN](../base-docs/profiles/react-native/structure.md), [Custom UI First](../base-docs/profiles/react-native/custom-ui-policy.md) và [quy chuẩn kiểm thử](../base-docs/standards/testing.md).
- Snapshot là working tree GStudy trên nhánh `main`, HEAD `fa12c7e`, gồm các thay đổi staged và chưa commit đã có khi audit. Báo cáo này là tệp duy nhất được cập nhật trong T00. Không có thay đổi source, dependency, migration hay dữ liệu.
- Theo thứ tự ưu tiên của `AGENTS.md`, [01](01-product.md) quyết định phạm vi, [03](03-data.md) quyết định hợp đồng dữ liệu, [05](05-ai-audio.md) quyết định AI và [06](06-testing.md) quyết định nghiệm thu. Các phương án bên dưới là đề xuất để duyệt.

## Nền tảng thực tế

| Hạng mục | Phát hiện | Bằng chứng |
|---|---|---|
| Runtime và công cụ | React Native CLI 20.2.0, RN 0.88.1, React 19.3.0, TypeScript 6.0.3 (strict qua cấu hình RN). Node tại máy 22.14.0, manifest yêu cầu ≥22.11.0. Yarn 4.3.1 qua Corepack, linker `node-modules`. Alias `@/*` → `src/*` nhất quán trong TS, Metro, Jest. | [Manifest](../package.json), [lockfile](../yarn.lock), [Yarn](../.yarnrc.yml), [TS](../tsconfig.json), [Metro](../metro.config.js), [Jest](../jest.config.js) |
| Navigation | React Navigation Native 7.5.2, Bottom Tabs 7.22.0, Screens 4.30.1 có bản vá SwiftPM, Safe Area Context 5.11.1. Static API suy ra route type. Hiện có `Home` mặc định và `Settings`, tab bar và header tự viết. Chưa có navigator dạng stack, route chi tiết, cấu hình deep link phía JS hoặc điều hướng theo ID nghiệp vụ. | [Navigator](../src/presentation/navigation/app-navigation.tsx), [Tab bar](../src/presentation/navigation/tab-bar/index.tsx), [lockfile](../yarn.lock) |
| UI, state và composition | `index.js` → `App.tsx` → theme, safe area, overlay, navigator. React Context đang phục vụ theme/overlay. Theme sáng/tối theo hệ thống, `StyleSheet` theo token, từ điển tiếng Việt. Có `ScreenWrapper`, `Header`, `Input`, `Button`, trạng thái tải/rỗng/lỗi, API show sheet/modal/popup/toast. `Home` hiện chào mừng, `Settings` hiển thị theme qua ViewModel. Chưa có DI nghiệp vụ, store liên màn hình, form engine/validator hay data fetching app. | [Entry](../index.js), [App](../App.tsx), [theme](../src/styles/theme.ts), [từ điển tiếng Việt, hiện ở JSON](../src/locales/vi.json), [shared UI](../src/presentation/components), [Settings ViewModel](../src/presentation/screens/settings/hook.ts) |
| Overlay và native UI | Gorhom 5.2.14, Gesture Handler 3.5.1, Reanimated 4.8.0, Worklets 0.14.1. Babel đã có plugin Worklets. CLI nhận diện autolinking hai nền tảng cho Gesture Handler, Reanimated, Safe Area Context, Screens và Worklets. | [Overlay](../src/presentation/components/overlay-host/index.tsx), [Babel](../babel.config.js), [ADR-0002](../base-docs/decisions/ADR-0002-overlay-host.md) |
| Persistence, file, audio, quyền | Kiểm tra manifest, lockfile, cây source, native entry và CLI config chưa thấy DB/KV ứng dụng, schema/migration, nơi lưu credential, adapter file/audio/permission, picker, archive hoặc gateway AI. Android có `INTERNET`, chưa khai báo `RECORD_AUDIO`. iOS chưa có `NSMicrophoneUsageDescription`. Các thư viện native hiện có phục vụ UI. | [Manifest](../package.json), [AndroidManifest](../android/app/src/main/AndroidManifest.xml), [Info.plist](../ios/GStudy/Info.plist), [source](../src) |
| Android | `minSdk=24`, `targetSdk=36`, `compileSdk=37`, Build Tools 37.0.0, Gradle 9.4.1, Kotlin 2.2.0, NDK 27.1.12297006. New Architecture và Hermes bật. Máy hiện có JDK 17.0.14 và đúng NDK. SDK Platform chỉ có 34/35, Build Tools chưa có 37.0.0. | [Gradle](../android/build.gradle), [properties](../android/gradle.properties), [wrapper](../android/gradle/wrapper/gradle-wrapper.properties), [app Gradle](../android/app/build.gradle) |
| iOS | Deployment target 15.1. Xcode project dùng SwiftPM với `Autolinked` và Hermes `hermesvm`; `RCTNewArchEnabled` bật. `SceneDelegate` khởi chạy app RN. Máy có Xcode 16.2, thư mục SwiftPM sinh sẵn có đủ năm module trên. `Podfile` còn trong repo và lỗi cú pháp ở dòng 18. Đây là lỗi baseline của đường CocoaPods, chưa có kết luận về build SwiftPM. SwiftPM vẫn là tùy chọn thử nghiệm của RN 0.88. | [Xcode project](../ios/GStudy.xcodeproj/project.pbxproj), [SceneDelegate](../ios/GStudy/SceneDelegate.swift), [Podfile](../ios/Podfile), [ghi chú RN 0.88](https://reactnative.dev/blog/2026/10/19/react-native-0.88) |
| Test và CI | Jest 29.7.0, React Test Renderer 19.3.0, ESLint 8.57.1, Prettier 2.8.8. Test hiện có kiểm tra chuyển tab, component và overlay, dùng mock tại ranh giới Gorhom/gesture/safe area. GitHub Actions có bước cài bất biến, test, typecheck, lint và format. Chưa có bộ test DB/file hoặc kịch bản E01–E08. | [Test](../__tests__), [Mock Jest](../jest.setup.js), [CI](../.github/workflows/ci.yml), [lockfile](../yarn.lock) |

## Đối chiếu MVP1 và phương án tích hợp

Giữ RN CLI, TypeScript, Yarn, Static API, UI tự viết và alias hiện có. Các đường dẫn nghiệp vụ bên dưới là vị trí đề xuất theo `base-docs`. Hiện chưa có `src/domain/`, `src/data/`, `src/infrastructure/` hoặc `src/di/`. Thêm từng phần khi có task sử dụng.

- **Composition và dependency.** Giữ `App.tsx` làm điểm ghép nối. Đăng ký implementation qua composition factory trong `src/di/` khi T01 có repository thật. Screen trong `src/presentation/screens/<tên>/index.tsx` gọi ViewModel trong `hook.ts`, ViewModel gọi use case. Entity, cổng repository/service và use case nằm ở `src/domain/`, DTO/mapper/repository implementation ở `src/data/`, adapter DB/file/audio/gateway/clock ở `src/infrastructure/` hoặc datasource tương ứng. Giữ Domain thuần TypeScript. Truyền dependency và clock khi kiểm thử. Theo quy ước base, dùng lỗi có mã ổn định và thông báo UI tiếng Việt.
- **Dữ liệu local.** Chưa có kho ứng dụng để tái sử dụng. Đề xuất đưa SQLite sau repository và mapper, lấy DB local làm nguồn đọc/ghi chuẩn. Ưu tiên thử `@op-engineering/op-sqlite` **19.0.4** (MIT), chế độ SQLite local. Upstream có API transaction/rollback và khai báo SwiftPM, nhưng đây là bằng chứng mức tài liệu, chưa xác nhận trên RN 0.88.1 của GStudy. Chờ duyệt thử với đúng Xcode/SwiftPM, Gradle SDK 37, Hermes, New Architecture và ABI sẽ hỗ trợ trước khi khóa version. Kiểm tra license/advisory của gói phát hành, mở DB, FK, WAL, query có tham số, transaction lỗi phải rollback và migration tăng tuần tự. Giữ ISO UTC ở hợp đồng, UTF-16 nửa mở và owner scope theo 03, map sang cột `snake_case` tại ranh giới. Audio ở file sandbox, DB giữ metadata. [Phát hành OP-SQLite](https://github.com/OP-Engineering/op-sqlite/releases/tag/19.0.4) · [Manifest upstream](https://raw.githubusercontent.com/OP-Engineering/op-sqlite/19.0.4/package.json) · [API transaction](https://op-engineering.github.io/op-sqlite/docs/api/#transactions)
- **Route và trạng thái.** Mở rộng `src/presentation/navigation/` khi từng màn hình có dữ liệu thật. Đề xuất ánh xạ `Home` thành Today khi đến dashboard và giữ `Settings` ở vị trí hiện tại đến khi chốt UX. Bổ sung route theo 04, params chỉ mang ID, kiểm tra thiếu/archive và version cũ qua use case. Có thể đánh giá `@react-navigation/native-stack` cùng dòng 7 khi cần stack chi tiết, sau khi duyệt route và chứng minh chạy với Screens 4.30.1 đã vá. React state/ViewModel xử lý state màn hình, repository sở hữu dữ liệu, context dùng cho composition theo nhu cầu. [Static API React Navigation 7](https://reactnavigation.org/docs/7.x/static-configuration/)
- **UI và convention.** Tái sử dụng primitive nội bộ, theme, `ScreenWrapper`, header và overlay host. Giữ state nháp và nội dung overlay nghiệp vụ trong screen/ViewModel sở hữu. Dùng `FlatList` cho danh sách dài, canh keyboard/safe area và test font lớn, accessibility, trạng thái tải/rỗng/lỗi/offline. Chuỗi giao diện qua từ điển locale trong `src/locales/`, định danh code tiếng Anh.

| Mã | Hiện trạng | Đề xuất theo thứ tự backlog, chưa thực hiện |
|---|---|---|
| Nền tảng · T01 | Chưa có hồ sơ local, hồ sơ ngôn ngữ, DB hoặc processor. | Chốt DB trước migration. Khởi tạo hồ sơ ổn định và hồ sơ học en-US, giải thích vi theo 01. Processor thuần TS bảo toàn nguồn và offset. Kiểm tra viết tắt, số thập phân, Unicode, khoảng trắng, seed lặp lại và rollback transaction. |
| F01 · T02 | Chưa có Library, editor, tài liệu hoặc segment. | Screen `library`/`material-edit` trong `src/presentation/screens/`; use case và adapter Material/Segment trong Domain/Data. Lưu graph nguyên tử, quản lý version, archive/restore và tìm lọc offline. |
| F02 · T03, T06 | Chưa có Reader hay hợp đồng selection. Shared `Text` hiện phục vụ hiển thị văn bản. | Reader và ViewModel riêng. Đánh giá API chọn native bằng ca từ lặp/emoji trên hai nền tảng. Nếu không lấy được range tin cậy, dùng token/cụm hoặc chọn cả câu với offset chính xác theo F02. Tiến độ/ghi chú gắn version, song ngữ tích hợp đúng mốc T06. |
| F03 · T04, T06 | Chưa có Vocabulary, Sense, Occurrence hoặc thẻ. | T04 làm luồng thủ công offline và graph lưu nguyên tử. T06 bổ sung gợi ý AI theo thao tác xác nhận. Kiểm tra khác nghĩa, lặp occurrence, archive/restore và lưu từ khi thiếu nghĩa. |
| AI · T05 và F04 · T06 | Chưa có gateway, validator, cache, attempt hoặc đánh giá. | T05 định nghĩa cổng theo tác vụ, bắt đầu bằng fake ở test. Đề xuất transport HTTPS qua `fetch`/hủy request khi đã xác minh và type guard theo 05 trước khi xem xét thêm thư viện. T06 tách lưu bản dịch khỏi nộp attempt, lưu snapshot offline rồi retry đánh giá trên cùng attempt. |
| F05 · T07, T08 | Chưa có file store, TTS/cache, player hay chính tả. | T07 đánh giá adapter file/media riêng trong Infrastructure, chỉ tích hợp sau smoke native. Cache audio theo segment/version/settings, giữ đường dẫn tương đối và phát hiện file thiếu. T08 thêm so khớp token xác định trong Domain và lưu attempt offline. |
| F06 · T09, T10 | Chưa có recorder, quyền mic, chế độ nói hoặc xác nhận gửi audio. | T09 xin quyền khi người dùng ghi, lưu và phát lại local, giải phóng khi gián đoạn. T10 tích hợp đánh giá AI tùy chọn. Kiểm tra playback/record đồng thời trên từng nền tảng, báo không khả dụng và tách rõ listen-repeat nếu cần. |
| F07 · T11 | Chưa có lịch ôn, ReviewLog hoặc sổ lỗi. | Dùng clock inject, cập nhật thẻ và log trong cùng transaction, chống bấm lặp. Lưu lỗi idempotent theo assessment và chỉ số. Giữ snapshot cũ. |
| F08 · T12 | Settings mới hiển thị theme. Chưa có dashboard, cấu hình AI/backup. | Tái sử dụng Settings ViewModel và Home khi đến task. Dashboard truy vấn dữ liệu thật, trạng thái rỗng hiển thị 0. Export/restore do người dùng chủ động, validate archive/version/checksum/FK, staging và rollback trước khi đổi dữ liệu live. Credential nằm ngoài backup. |
| Nghiệm thu · T13 | Chưa có test nghiệp vụ hoặc smoke thiết bị cho MVP1. | Giữ Jest trong CI. Từng task thêm test nhỏ ở tầng tương ứng. Khi tới T13 đối chiếu E01–E08, migration/restore và smoke hai nền tảng. AI thật chỉ chạy khi đã chủ động bật và cấu hình. |

Giữ audio, picker/share, secure storage và archive qua cổng độc lập. Chốt package ở T07/T09/T12 theo khả năng hỗ trợ RN CLI, SwiftPM/Gradle, codec, permission, vòng đời, kích thước và license. Cloud sync, tài khoản người học, thanh toán, import URL/PDF/video và việc tự động dọn dữ liệu mang tính phá hủy nằm ngoài MVP1.

## Câu hỏi và điều kiện cần phê duyệt

Đây là danh sách tại thời điểm T00. Các quyết định đã xử lý được ghi trong từng mục T01 và T02 bên dưới.

| Mốc | Điểm cần quyết định | Ảnh hưởng |
|---|---|---|
| Trước T01 | Duyệt thử `@op-engineering/op-sqlite` 19.0.4, SQLite local và kế hoạch kiểm tra trên hai nền tảng? Xác nhận môi trường có Android SDK/Build Tools 37 và máy iOS dùng cho smoke. Nếu một adapter yêu cầu rời SwiftPM, cần duyệt riêng cách xử lý. | Chưa thể khóa DB/migration hay xác nhận tích hợp native. |
| Trước khi khóa schema T01 | 03 dùng UTC ISO, profile base tùy chọn gợi ý Unix ms. Áp dụng UTC ISO theo 03 cho MVP1. Cần chốt biểu diễn archive của Vocabulary vì 03 có `status` và `deletedAt` nhưng F03 yêu cầu sửa trạng thái học độc lập với archive/restore. Chốt `contentVersion` cho attempt không có segment, vì 03 để `segmentId` tùy chọn nhưng `contentVersion` bắt buộc. | Tránh phải đổi schema sau khi F03/F07 hoặc backup đã ghi dữ liệu. |
| Trước T02/T03 | 03 giữ segment và lịch sử phiên bản cũ. Cần xác nhận có phải lưu lại **toàn bộ văn bản gốc của từng phiên bản**, gồm các khoảng trắng nằm giữa segment, hay chỉ cần nội dung/snapshot lịch sử đã mô tả. F01 ghi giới hạn title 120 và source 30.000 UTF-16 là đề xuất. Chốt trước khi khóa validation. | Ảnh hưởng cấu trúc version, restore và thông báo lỗi nhập. |
| Trước T03/T06 | Chốt vị trí Settings và tab nào xuất hiện theo từng task. Xác nhận mốc có nút nhập bản dịch thủ công trong Reader, vì 01/F02 yêu cầu đường thủ công còn backlog đưa song ngữ vào T06. Chọn fallback khi native selection không trả đúng range trên một nền tảng sau khi thử. | Ảnh hưởng route và tiêu chí được hoãn đúng mốc. |
| Trước AI thật | MVP1 bỏ tài khoản người học, 05 vẫn yêu cầu gateway xác thực. Ai vận hành gateway, URL/contract thật, phương thức cấp credential dành cho app, model/modality từng tác vụ, giới hạn payload và việc lưu text/audio phía gateway đều cần duyệt. BYOK là quyết định riêng. | Có thể thiết kế cổng và test fake ở T05 sau T01. Nghiệm thu AI thật chờ cấu hình, xác nhận quyền riêng tư và test chủ động. |
| Trước T07/T09 | Chốt codec/container, giới hạn ghi âm 60 giây đang ở mức đề xuất, và thiết bị mục tiêu cho audio đồng thời. Xác nhận package/native module sau khi có bằng chứng hai nền tảng. | Không thể coi listen-repeat là shadowing đồng thời hoặc báo đạt trên nền tảng chưa thử. |
| Trước T11/T12 | Xác nhận lịch SRS đề xuất ở F07 và quy tắc ngày local của dashboard khi đổi múi giờ. Chốt định dạng/container backup, cách xử lý `ownerId` khi restore vào bản cài mới và phạm vi phục hồi `AppSettings`/gateway config. | Ảnh hưởng lịch ôn, chỉ số, khả năng chuyển thiết bị và rollback. |
| Tài liệu | `app-docs/README.md` còn prompt trỏ `docs/`; README gốc còn liên kết `docs/project-context.md`; project context base còn mô tả chưa có đặc tả GStudy. Audit dùng `app-docs/` cho MVP1 và `base-docs/` cho quy chuẩn, theo AGENTS và đường dẫn có thật. | Các tham chiếu cũ được ghi nhận để xử lý riêng. |

## Kết quả kiểm tra baseline

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 3 bộ test, 11 test. Bao phủ base hiện có, chưa đại diện nghiệm thu MVP1. |
| `yarn typecheck` | PASS | Exit 0. |
| `yarn lint` | PASS | Exit 0. |
| `yarn format:check` | PASS | Tất cả file thuộc phạm vi script đạt chuẩn. |
| `yarn react-native config` | PASS | CLI nhận diện project Android/iOS và 5 dependency native nói trên. Đây là kiểm tra cấu hình. |
| `plutil -lint ios/GStudy/Info.plist ios/GStudy.xcodeproj/project.pbxproj` | PASS | Cả hai tệp hợp lệ về cú pháp. |
| `ruby -c ios/Podfile` | FAIL | Lỗi cú pháp baseline tại dòng 18. Giữ nguyên tệp trong T00. Build hiện cấu hình qua SwiftPM. |
| `git diff --check` và `git diff --cached --check` | PASS | Kiểm tra whitespace của diff hiện có. |
| `yarn install --immutable` | NOT RUN | Audit đọc manifest/lockfile và dùng dependency đã có. |
| Metro bundle, build/smoke Android và iOS, GitHub Actions từ xa | NOT RUN | Lượt audit giữ phạm vi kiểm tra local. Android thiếu SDK/Build Tools đã nêu. iOS chưa build framework/khởi chạy. Không dùng test mock hoặc CLI config để suy ra build pass. |
| Migration/restore, E01–E08 và AI thật | N/A | Chưa có implementation nghiệp vụ. Thiếu cấu hình gateway cho kiểm chứng AI thật. |

## T01 — Hồ sơ local, migration và bộ xử lý ngôn ngữ

### Thay đổi và quyết định

- Đã cài `@op-engineering/op-sqlite` **19.0.4** bằng Yarn theo phê duyệt. [Migration 1](../src/data/datasources/local/sqlite/migrations/001-local-profile.ts) tạo `local_profiles`, `language_profiles` và `app_settings`. Bật khóa ngoại và WAL. [Migration runner](../src/data/datasources/local/sqlite/migrate.ts) ghi `user_version` cùng transaction và từ chối schema mới hơn.
- [Repository local](../src/data/repositories/local-profile/sqlite-local-profile-repository.ts) tạo ba bản ghi trong một transaction và giữ lại ID cùng cài đặt khi mở lại. UUIDv4 sinh trên thiết bị, thời gian UTC ISO, hồ sơ học en-US, giải thích vi và mục tiêu 20. AI mặc định tắt, `providerConfigId` là `NULL` khi chưa có gateway. [Composition](../src/di/local-app.ts) dùng một kết nối trong phiên app và gộp yêu cầu khởi động đồng thời. [App root](../App.tsx) hiển thị tải, lỗi và thử lại bằng component hiện có.
- [Bộ chia câu tiếng Anh](../src/domain/services/english-language-processor.ts) giữ offset UTF-16 theo văn bản gốc, xử lý dấu câu, xuống dòng, số thập phân và các viết tắt thông dụng. Chuẩn hóa để so sánh tách riêng khỏi chia câu. Các viết tắt mơ hồ áp dụng quy tắc xác định, có thể bổ sung fixture khi gặp trường hợp mới.
- Đã ghi quyết định dùng `Vocabulary.status = 'archived'` và chọn `PracticeAttempt.contentVersion = 0` khi bài luyện không có segment vào [hợp đồng 03](03-data.md). Hai bảng tương ứng thuộc phần triển khai sau. Cách chọn trạng thái học sau khi khôi phục từ cần chốt ở F03.
- Đã sửa cú pháp [Podfile](../ios/Podfile) và khôi phục lời gọi RN còn thiếu. Project iOS tiếp tục dùng SwiftPM. Đã cập nhật liên kết tài liệu GStudy và ghi quyết định lưu trữ ở [ADR-0003](../base-docs/decisions/ADR-0003-local-workspace-sqlite.md).

### Kiểm chứng T01

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 20 test trong 5 bộ. SQLite thật trên Node kiểm tra rollback migration, seed lỗi, khóa ngoại, dữ liệu tồn tại khi mở lại và từ chối schema mới hơn. App test kiểm tra tải, lỗi và thử lại. Bộ chia câu kiểm tra offset, từ lặp, emoji/Unicode, dấu câu, số thập phân và viết tắt. |
| `yarn typecheck`, `yarn lint`, `yarn format:check` | PASS | Kiểm tra local. |
| `ruby -c ios/Podfile` | PASS | `Syntax OK`. Chưa chạy CocoaPods. |
| `yarn react-native config`, `yarn react-native spm sync` | PASS | OP-SQLite có metadata autolink trên Android và iOS. SwiftPM nhận `OpSqlite`. |
| `./gradlew :app:assembleDebug --no-daemon --max-workers=2 -PreactNativeArchitectures=arm64-v8a` | FAIL | Hai lần thử trước khi được yêu cầu hoãn build đều dừng ở tải Kotlin 2.2.0 do xác thực chứng chỉ Maven Central. Chưa đến bước compile app. SDK/Build Tools 37 vẫn chưa cài. |
| Build/smoke native tiếp theo | NOT RUN | Chủ dự án yêu cầu hoãn. Chưa xác minh mở DB, seed và khởi động lại trên thiết bị. |

## T02 — Thư viện tài liệu

### Thay đổi và quyết định

- [Migration 2](../src/data/datasources/local/sqlite/migrations/002-library.ts) bổ sung `materials`, `segments` và `reading_progress`. Giữ nguyên [migration 1](../src/data/datasources/local/sqlite/migrations/001-local-profile.ts). [Repository](../src/data/repositories/material/sqlite-material-repository.ts) giới hạn theo chủ sở hữu và hồ sơ học, dùng tham số SQL và transaction cho tài liệu/câu/tiến độ. Kiểm tra revision khi ghi để chặn chỉnh sửa bản cũ.
- [Use case](../src/domain/use-cases/material/library.ts) áp dụng giới hạn được duyệt, tìm theo tiêu đề/thẻ không phân biệt hoa thường, giữ nguyên UTF-16 của văn bản gốc và chỉ tách câu lại khi nguồn đổi. Phiên bản cũ giữ câu và snapshot có tham chiếu thay vì một bản sao văn bản đầy đủ. Sửa metadata giữ phiên bản và tiến độ, sửa nguồn sau xác nhận tăng phiên bản và đặt tiến độ về câu đầu.
- Tab [Thư viện](../src/presentation/screens/library/index.tsx) hỗ trợ thêm, sửa, tìm kiếm, lưu trữ và khôi phục. Editor dùng modal chung, giữ nháp, chặn lưu lặp, xác nhận đóng khi có thay đổi. Sau khi lưu, hiển thị bản xem trước ngay trong editor theo lựa chọn của chủ dự án. Hành vi này chưa bao gồm Reader hoặc ghi vị trí khi đọc. Các phần đó thuộc T03.
- Chuyển từ điển sang [vi.json](../src/locales/vi.json) và [en.json](../src/locales/en.json), kiểm tra đồng bộ khóa và giữ tiếng Việt là mặc định. Giữ dependency hiện có.

### Kiểm chứng T02

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 28 test trong 7 bộ. Kiểm tra nâng DB từ T01, lưu/mở lại, giới hạn UTF-16, rollback tạo/sửa nguồn, giữ phiên bản và tiến độ, lọc archive, tìm Unicode, preview, xác nhận bỏ nháp và retry lỗi lưu trữ. |
| `yarn typecheck`, `yarn lint`, `yarn format:check` | PASS | Kiểm tra local, gồm hai file JSON. |
| Build/smoke native | NOT RUN | Tiếp tục hoãn theo yêu cầu. Cần xác minh bàn phím, paste, Back Android và lưu/mở lại với OP-SQLite trên thiết bị. |
| Lịch sử luyện tập và nghiệm thu Reader | N/A cho T02 | SQLite giữ câu và tiến độ. UI lịch sử luyện tập cùng Reader thuộc task tương ứng. |

**Task kế tiếp theo backlog** · T03. Triển khai riêng Reader, làm rõ thao tác chọn range và dùng ID tài liệu để tích hợp màn hình đọc.

## Theo dõi task
| Task | Trạng thái | Bằng chứng / blocker |
|---|---|---|
| T00 | PARTIAL | Audit và kiểm tra JavaScript đã hoàn thành. Podfile đã sửa ở T01. Còn xác minh native. |
| T01 | PARTIAL | Code và test local hoàn thành. Đã ghi quyết định schema. Chủ dự án yêu cầu hoãn build/smoke native. |
| T02 | PARTIAL | Code và test local hoàn thành. Còn smoke native. |
| T03 | PARTIAL | Reader, chọn chữ, annotation, tiến độ và cỡ chữ đã qua test local. Còn kiểm tra thiết bị. |
| T04 | PARTIAL | Đã kiểm tra lưu từ, nghĩa, ngữ cảnh, thẻ và archive/restore ở mức local. Còn kiểm tra thiết bị. |
| T05 | PARTIAL | Luồng Gemini cá nhân qua kiểm thử local. Chờ nghiệm thu native và Gemini thật. |
| T06 | PARTIAL | Đã kiểm tra local Reader song ngữ, gợi ý nghĩa, bài nộp hai chiều và thử đánh giá lại. Chờ native và Gemini thật. |
| T07 | PARTIAL | Audio mẫu theo câu và kho file đã có. Kiểm tra local; chờ thiết bị và Gemini thật. |
| T08 | PARTIAL | Luyện nghe, chép chính tả local, hiển thị kết quả và migration đã qua kiểm thử. Chờ native. |
| T09 | PARTIAL | Kiểm tra local ghi/phát bản nháp, tránh mất bản cũ, quyền mic và migration. Chờ nghiệm thu native. |
| T10 | PARTIAL | Hai chế độ nói, lưu bài nói bất biến, đánh giá audio AI sau xác nhận và migration 12 đã qua kiểm thử local. Chờ native và Gemini thật. |
| T11 | PARTIAL | Lịch SRS, `review_logs`, Sổ lỗi sai (S14/S15), màn Ôn từ (S13), lưu lỗi idempotent trên S12 và migration 13 đã qua kiểm thử local. Chờ smoke native. |
| T12 | PARTIAL | 5 tab (`Home`/`Library`/`Vocabulary`/`Practice`/`Progress`), cài đặt học tập (S17), export/restore `.zip` (S19) và bridge SAF/UIDocumentPicker đã qua kiểm thử local. Chờ smoke native. |
| T13 | chưa làm | - |

## Mẫu cập nhật mỗi task
- Task / mã yêu cầu:
- File thay đổi và migration:
- Quyết định / sai khác đặc tả:
- Lệnh thực sự chạy và kết quả:
- Kiểm tra native thực sự chạy:
- Tiêu chí chưa kiểm chứng / blocker:
- Task tiếp theo không bị chặn:

## Audit bổ sung và tích hợp theme GStudy

**Trạng thái** · PARTIAL. Bộ theme và phần Giao diện của S17 đã qua kiểm tra local. Kiểm tra thiết bị tiếp tục hoãn theo yêu cầu của chủ dự án.

### Đối chiếu với đặc tả UI

| Phạm vi | Kết quả rà soát và tích hợp |
|---|---|
| [Token và theme](ui/01-theme.md) | Base trước đó dùng slate/xanh dương, bốn kiểu chữ và chỉ đọc theme hệ thống. Đã đưa hai palette trung tính/teal, màu trạng thái, highlight từ vựng, chín vai trò chữ và kích thước vào [token dùng chung](../src/styles/theme.ts). Các tính năng Reader và từ vựng sẽ dùng token highlight khi đến task tương ứng. |
| [Component](ui/02-components.md) · C01–C04, C10, C14, C16 | Tích hợp token vào các component hiện có, gồm ScreenWrapper, header, nút, input, card, tab bar và overlay. Nội dung màn hình căn giữa tối đa 720 dp, padding 16 dp hoặc 24 dp từ chiều rộng cửa sổ 768 dp. Reader có token 640 dp dành cho T03. Giữ API show của overlay. Giới hạn chiều cao sheet, focus restore và fallback khi chữ lớn cần kiểm chứng theo từng luồng overlay. |
| [Điều hướng và trạng thái](ui/03-patterns.md) | Home hiện dùng chỗ của Today, Library giữ tab hiện tại, Settings vẫn mở từ tab riêng. Thiết kế đích có năm tab và mở Settings từ header Today/Progress. Giữ cách vào màn hình hiện tại trong lượt theme. |
| [Màn hình](ui/04-screens.md) · S02, S03, S17 | Thư viện và editor nhận theme từ component chung. Base chuyển trực tiếp vào preview trong editor theo phê duyệt T02. Chỉ triển khai phần Giao diện của S17 trong lượt này theo xác nhận của chủ dự án. |
| [Mục lục](README.md) và [backlog](07-backlog.md) | Đã cập nhật hiện trạng OP-SQLite, sửa đường dẫn trong prompt và thay các liên kết đến `prompts/README.md` chưa tồn tại bằng backlog cùng prompt tiếp tục hiện có. |

### Lưu lựa chọn và khởi động

- [Migration 3](../src/data/datasources/local/sqlite/migrations/003-theme-mode.ts) thêm `AppSettings.themeMode` và giữ các bản ghi cũ. Thiết bị nâng cấp nhận mặc định Theo hệ thống. Chỉ lưu lựa chọn `system`, `light` hoặc `dark`.
- [App root](../App.tsx) mở navigator sau khi đọc cài đặt local. Màn tải và màn lỗi khởi động theo OS. Header, tab, overlay và StatusBar dùng cùng theme với màn hình hiện tại. [Cài đặt](../src/presentation/screens/settings/index.tsx) áp dụng lựa chọn ngay, khóa thao tác khi lưu, phục hồi chế độ cũ và hiển thị lỗi nếu lưu thất bại.
- Phạm vi xác nhận, tương thích và lựa chọn kỹ thuật ghi tại [ADR-0004](../base-docs/decisions/ADR-0004-theme-preference.md).

### Điểm còn lệch hoặc cần xác nhận

- [Hợp đồng dữ liệu](03-data.md) hiện lược bỏ quy tắc `Vocabulary.status = 'archived'`, `PracticeAttempt.contentVersion = 0` khi thiếu segment và mô tả `providerConfigId` nullable. Báo cáo T01 còn ghi các quyết định này, repository cũng vẫn lưu `NULL` cho cấu hình gateway chưa có. Cần xác nhận nội dung hợp đồng trước các task từ vựng, luyện tập và gateway.
- Phần lịch sử trong [hợp đồng dữ liệu](03-data.md) thiếu mô tả giữ câu và snapshot cho phiên bản cũ đã duyệt ở [F01](features/F01-library.md). S03 mô tả mở Reader sau khi lưu, trong khi T02 đã chốt xem trước trong editor. Cần đối chiếu lại văn bản và vị trí đưa hành động mở Reader khi đến T03.
- Phần hướng dẫn GStudy trong [AGENTS.md](../AGENTS.md) vẫn trỏ tới `docs/`, gồm cả mục prompt chưa có trong repo. Lượt này dùng `app-docs/` và `base-docs/` theo yêu cầu trực tiếp của chủ dự án và đường dẫn hiện có.
- Mốc chuyển từ ba tab sang năm tab và chuyển Settings vào header theo [điều hướng đích](ui/03-patterns.md) vẫn cần chốt khi triển khai các màn hình liên quan. Cần xác nhận ThemeMode có đi cùng bản sao lưu khi đến T12.
- Metadata màu `text.muted` trên nền Light `surfaceMuted` đo được 4,34:1. Dùng `text.secondary` nếu cần chữ phụ trên nền này. Các cặp metadata trên nền màn hình và card đạt 4,5:1.

### Kiểm chứng

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| UI-A01 · đối chiếu source với token | PASS | Component và màn hình đã chỉnh lấy màu, cỡ chữ, spacing và bo góc từ token chung. |
| UI-A02 · Jest và SQLite Node | PASS | Chế độ đã lưu được đọc trước navigator. Đổi màu màn hình và StatusBar, chặn ghi trùng, phục hồi khi lỗi và thử lại. Kiểm tra mở lại DB, nâng schema 1 và 2, ràng buộc giá trị. |
| UI-A04 · tương phản và ngữ nghĩa ở cấp component | PASS | Các cặp sử dụng trong test đạt 4,5:1 cho chữ và 3:1 cho control. Selector có vai trò radio, nhãn, checked và disabled. |
| UI-A10 · `yarn test --runInBand --no-watchman` | PASS | 35 test trong 8 bộ, gồm regression Library, overlay và các ca theme. |
| UI-A10 · `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra local. |
| Build/smoke iOS và Android · UI-A02/A03/A04/A06/A09 | NOT RUN | Hoãn theo yêu cầu. Chưa xác minh OP-SQLite trên thiết bị, chuyển theme hệ thống khi app chạy, splash, StatusBar của native modal, safe area, font lớn, bàn phím, VoiceOver/TalkBack hoặc ảnh chụp. |
| UI-A07 và kiểm thử backup/restore | N/A | Audio, bản sao lưu và phục hồi nằm ngoài lượt theme. |

## T03 — Reader và ghi chú

**Trạng thái** · PARTIAL. Scope gồm S02, S03, S04 và O01 theo [F02](features/F02-reader.md). Chủ dự án đã duyệt Native Stack và cài gói với Yarn. Native smoke tiếp tục hoãn.

### Thay đổi và quyết định

- [Điều hướng](../src/presentation/navigation/app-navigation.tsx) giữ ba tab trong màn gốc và thêm route `Reader` nhận `materialId`. Người dùng mở từ tài liệu đang hoạt động hoặc bấm Mở Reader trong preview. Khi quay lại, Thư viện làm mới dữ liệu và giữ bộ lọc. [ADR-0005](../base-docs/decisions/ADR-0005-reader-navigation.md) ghi quyết định dùng dependency.
- [Reader](../src/presentation/screens/reader/index.tsx) tải đúng phiên bản tài liệu, hiện câu hiện tại và thanh tiến độ, cho chọn câu hoặc bấm Trước/Sau. Lưu vị trí khi đổi câu, khôi phục khi mở lại. Cỡ chữ 16/18/20/22 dùng token chung và lưu trên thiết bị. Reader tái sử dụng editor và đọc lại sau khi lưu chỉnh sửa.
- [Sheet chọn chữ](../src/presentation/screens/reader/components/annotation-sheet/index.tsx) cho chọn từ, cụm bằng hai đầu hoặc cả câu. Khoảng UTF-16 được lấy trực tiếp từ từng lần xuất hiện, rồi đối chiếu với chuỗi trong SQLite trước khi ghi. Hỗ trợ đánh dấu, thêm/sửa ghi chú và xác nhận xóa hoặc bỏ nháp. Đánh dấu chồng lấn có đường gạch chân. Khi đóng sheet, Reader gửi yêu cầu trả focus về nút Chọn chữ.
- [Migration 4](../src/data/datasources/local/sqlite/migrations/004-reader.ts) thêm bảng annotation và cỡ chữ đọc mặc định 18. Xóa annotation dùng soft delete. Repository kiểm tra chủ sở hữu, hồ sơ học, phiên bản và revision trước khi ghi. Sửa nguồn giữ annotation cũ trong SQLite, tải phiên bản mới và đặt tiến độ về câu đầu. Cài đặt giao diện và dữ liệu T02 vẫn tồn tại.
- Lưu từ vựng thuộc T04. Hiển thị song ngữ và nhập bản dịch thuộc T06. Không có hành động giả để vào các luồng đó.

### Kiểm chứng T03

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F02-A1 · từ lặp và Unicode | PASS | Chọn và lưu đúng lần xuất hiện thứ hai, chọn cụm bằng hai đầu. Kiểm tra emoji, dấu kết hợp, sai slice và cắt đôi surrogate. |
| F02-A2 · annotation và vị trí | PASS | Trên SQLite Node, kiểm tra đánh dấu, sửa, xóa mềm, bỏ nháp, khôi phục tiến độ và cỡ chữ sau mở lại. |
| F02-A5 · phiên bản và phạm vi | PASS | Ghi vào phiên bản cũ hoặc tài liệu lưu trữ bị chặn. Reader cập nhật phiên bản sau sửa nguồn, giữ annotation lịch sử và không hiển thị trên phiên bản mới. Kiểm tra hồ sơ sai scope. |
| Migration 4 | PASS | Kiểm tra nâng schema 1, 2 và 3, rollback nếu tạo bảng thất bại, giữ cài đặt và dữ liệu hiện có. |
| `yarn test --runInBand --no-watchman` | PASS | 41 test trong 10 bộ, gồm 6 ca Reader và regression T01/T02/theme. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra local. |
| Build/smoke iOS và Android · UI-A02/A03/A04/A06/A09 | NOT RUN | Hoãn theo yêu cầu. Chưa xác nhận cử chỉ quay lại, cuộn tới câu với tài liệu dài/chữ lớn, bàn phím, VoiceOver/TalkBack hoặc ảnh thiết bị. |
| F02-A3 / F02-A4 và hành trình E01 đầy đủ | N/A cho T03 | Test xuyên luồng lưu từ và song ngữ theo T04/T06 và nghiệm thu phát hành. |

**Mốc kế tiếp trong backlog** · T04. Hợp đồng trạng thái học và lưu trữ từ vựng cần được đối chiếu với các quyết định đã duyệt trước khi thêm schema.

## T04 — Từ vựng offline

**Trạng thái** · PARTIAL. Phạm vi gồm O01, S05, S06 và S07 của [F03](features/F03-vocabulary.md). Build và kiểm tra native tiếp tục hoãn theo yêu cầu của chủ dự án.

### Triển khai

- Thêm [tab Từ vựng](../src/presentation/screens/vocabulary/index.tsx) với tìm theo từ hoặc nghĩa, lọc trạng thái học và mở kho lưu trữ. [Chi tiết từ](../src/presentation/screens/word-detail/index.tsx) hỗ trợ sửa từ, thêm/sửa nhiều nghĩa, xem ngữ cảnh, lịch ôn gần nhất và xác nhận lưu trữ/khôi phục.
- [Form dùng chung](../src/presentation/components/vocabulary-editor/index.tsx) mở từ tab hoặc từ cụm được chọn trong Reader. Khi trùng từ chuẩn hóa và loại, người dùng chọn gắn nghĩa cũ, thêm nghĩa mới hoặc dùng từ chưa gắn nghĩa. Hủy hoặc bỏ nháp chưa ghi dữ liệu.
- [Migration 5](../src/data/datasources/local/sqlite/migrations/005-vocabulary.ts) tạo từ, nghĩa, ngữ cảnh và thẻ. Từ chưa có nghĩa vẫn lưu được. Mỗi nghĩa hợp lệ tạo một thẻ đến hạn ngay theo F07. Cờ `archived` giữ nguyên trạng thái học, lịch và thẻ theo phê duyệt. [ADR-0006](../base-docs/decisions/ADR-0006-vocabulary-archive.md).
- Reader dùng palette trạng thái và nhãn cho từ/cụm khớp chính xác sau chuẩn hóa, ưu tiên offset của lần xuất hiện đã lưu. Từ chi tiết có thể mở đúng câu nếu phiên bản nguồn còn hiện hành. Nguồn đã sửa hoặc được lưu trữ hiển thị ngữ cảnh đã lưu.
- Phạm vi T04 dừng ở từ và thẻ đầu tiên. AI gợi ý nghĩa thuộc T06. Hàng ôn, đánh giá thẻ và review log thuộc T11.

### Kiểm chứng T04

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F03-A1 / F07-A1 phần thẻ mới | PASS | Tạo từ không có nghĩa, thêm nghĩa sau và giữ đúng một thẻ chiều ngôn ngữ học sang giải thích. Thẻ đến hạn ngay. |
| F03-A2 · từ trùng và nhiều ngữ cảnh | PASS | Dùng một từ qua hai offset khác nhau, giữ nghĩa riêng, gắn nghĩa cũ khi xác nhận và giữ snapshot sau sửa nguồn. |
| F02-A3 · lưu từ từ Reader | PASS | Mở form với offset và câu gốc. Hủy không ghi dữ liệu. Từ chi tiết mở đúng câu nguồn còn hiện hành. |
| F03-A4 · archive/restore | PASS | Khi lưu trữ, thẻ rời tập thẻ đang hoạt động. Khi khôi phục, thẻ, lịch và trạng thái học giữ nguyên. |
| F03-A5 · danh sách và Reader | PASS | Tìm Unicode theo từ/nghĩa, lọc và đổi trạng thái, mở lại SQLite. Reader dùng matching từ/cụm chuẩn hóa và offset đã lưu. |
| Migration 5 và toàn vẹn | PASS | Nâng schema 4 giữ annotation. Xung đột schema hoặc lỗi chèn thẻ rollback transaction. Kiểm tra nguồn sai phiên bản và truy cập sai hồ sơ. |
| `yarn test --runInBand --no-watchman` | PASS | 49 test trong 12 bộ, gồm 8 ca T04 và regression Reader, Thư viện, theme. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra local. |
| Build/smoke iOS và Android · UI-A03/A04/A06/A09 | NOT RUN | Hoãn theo yêu cầu. Chưa xác nhận OP-SQLite trên thiết bị, chuyển sheet sang form, bàn phím, font lớn, VoiceOver/TalkBack hoặc ảnh thiết bị. |
| F03-A3 · gợi ý AI | N/A cho T04 | Thuộc T06. |

**Mốc kế tiếp trong backlog** · T05.

## T05 — Nền tảng AI

**Trạng thái** · PARTIAL. Đã triển khai và kiểm tra cổng AI, fake provider, client HTTPS, validation và cache theo [05](05-ai-audio.md). Gateway thật chưa cấu hình.

### Triển khai

- [Domain](../src/domain/entities/ai/ai.ts) có hợp đồng cho giải nghĩa từ, dịch, đánh giá bản dịch, tổng hợp giọng nói và đánh giá bản nói. [Validation](../src/domain/use-cases/ai/validation.ts) giữ trường hợp lệ, kiểm tra phiên bản và model, từ chối dữ liệu ngoài giới hạn. Điểm có thể là null. ID attempt và trường ngoài hợp đồng ở lại trong app.
- [Client HTTPS](../src/infrastructure/ai/gateway-provider.ts) dùng cấu hình truyền vào cho ba tác vụ văn bản. Kiểm tra origin, MIME, JSON và kích thước. Đọc thông tin xác thực qua cổng riêng sau bước kiểm tra request, ánh xạ lỗi thành mã ổn định. Test dùng transport giả và URL miền test.
- [Service](../src/domain/use-cases/ai/ai.ts) kiểm tra AI đã bật, cấu hình và quyền gửi dữ liệu. Gộp yêu cầu văn bản giống nhau đang chạy, hủy độc lập từng lượt gọi, hủy provider khi hết người chờ và giới hạn thời gian. Khi thất bại, lượt thử lại là thao tác rõ ràng. Audio có hợp đồng và kiểm thử quyền gửi, phần truyền media thuộc T07/T10.
- [Migration 6](../src/data/datasources/local/sqlite/migrations/006-ai-cache.ts) thêm cache giải nghĩa từ và dịch. Khóa gồm đầu vào chính xác, cấu hình/model/phiên bản và tách theo hồ sơ. Có thể đọc cache khi offline. Không dùng cache cho đánh giá. [ADR-0007](../base-docs/decisions/ADR-0007-ai-boundary.md).

### Kiểm chứng T05

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| Provider, metadata và schema | PASS | Fake provider kiểm tra ý nghĩa, bản dịch, đánh giá, trường tùy chọn, enum, điểm, giới hạn và sai phiên bản. |
| Gateway và quyền gửi | PASS | Kiểm tra URL, route, header, payload, trạng thái HTTP, MIME, kích thước và tình huống response khác origin với transport giả. |
| Hủy, timeout và cache | PASS | Kiểm tra gộp request, người gọi hủy độc lập, timeout, bỏ kết quả khi tắt AI và giữ cache đúng qua mở lại SQLite. |
| Migration 6 | PASS | Fixture schema 5 giữ hồ sơ, trạng thái AI mặc định tắt và thẻ ôn. Xung đột schema rollback. |
| `yarn test --runInBand --no-watchman` | PASS | 82 test trong 15 bộ, gồm 33 ca T05. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra local. |
| Gateway và Gemini thật | NOT RUN | Chờ URL, hợp đồng dữ liệu, cách cấp thông tin xác thực, model theo tác vụ, giới hạn và retention được chủ dự án phê duyệt. Chưa xác nhận HTTPS/redirect và giới hạn tải xuống trên transport React Native. |
| Build/smoke iOS và Android | NOT RUN | Tiếp tục hoãn theo yêu cầu. Migration và cache đã thử với SQLite Node. |
| Giao diện AI, media và ghi đánh giá vào attempt | N/A cho T05 | Các phần tích hợp theo T06, T07, T10 và T12. |

### Bổ sung T05 sau chuyển Unistyles

Chủ dự án xác nhận hiện chưa có gateway. [Client HTTPS](../src/infrastructure/ai/gateway-provider.ts) đọc JSON theo luồng byte và dừng khi vượt giới hạn, kể cả khi thiếu Content-Length. Client giải mã UTF-8 qua ranh giới chunk, bỏ luồng khi request bị hủy và từ chối transport chỉ cung cấp toàn bộ nội dung đã tải sẵn.

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 87 test. Ba ca mới kiểm tra dừng khi vượt số byte, Unicode bị chia giữa các chunk và hủy luồng đang chờ. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra local. |
| Gateway và Gemini thật | NOT RUN | Chưa có gateway. Trước khi bật AI cần hợp đồng xác thực/model và transport native hỗ trợ chặn redirect và đọc có giới hạn. |

### Bổ sung T05 — Gemini API key cá nhân

**Trạng thái** · PARTIAL. Chủ dự án đã duyệt nhập key trên thiết bị khi chưa có gateway. Phạm vi gồm quản lý key và dịch câu mẫu trong Cài đặt.

- [Cài đặt Gemini](../src/presentation/screens/settings/components/gemini-settings/index.tsx) dùng UI dùng chung, nhãn Việt/Anh, ô nhập che key và trạng thái thành công hoặc lỗi. Chỉ gửi câu mẫu khi người dùng chủ động bấm. Kiểm tra thất bại giữ cấu hình cũ.
- [Composition](../src/di/personal-gemini.ts) dùng model `gemini-3.5-flash-lite` và service T05 cho bản dịch mẫu. Provider văn bản giữ kiểm tra đầu vào, kết quả, consent và cache của service. Mỗi lần lưu hoặc thay key có ID ngẫu nhiên mới. Bản dịch mẫu dùng tiếng Anh sang tiếng Việt theo hồ sơ MVP1.
- [Android](../android/app/src/main/java/com/gstudy/GStudyGeminiModule.kt) dùng Android Keystore và file mã hóa ngoài backup. [iOS](../ios/GStudy/GStudyGemini.mm) dùng Keychain giới hạn theo thiết bị. Native client khóa origin Google, chặn redirect và giới hạn byte đọc. [ADR-0009](../base-docs/decisions/ADR-0009-personal-gemini-key.md).

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 91 test trong 16 bộ. Bổ sung luồng Cài đặt, xác thực lỗi, hủy request và consent. Gemini và kho native được giả lập. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra source và diff local. |
| Codegen Android, iOS và `plutil -lint` | PASS | Sinh spec trong thư mục tạm, kiểm tra tên module, package Android, provider iOS và cấu hình Xcode. |
| Đồng bộ CocoaPods | FAIL | Lần thử ban đầu bị giới hạn quyền ghi cache. Bỏ qua lần chạy lại theo yêu cầu chủ dự án. |
| Build/smoke Android, iOS và Gemini thật | NOT RUN | Theo yêu cầu chỉ làm code. Chưa xác nhận key tồn tại sau mở lại app, thay/xóa qua kho thiết bị và tình huống chuyển hướng trên transport thật. |

**Phạm vi còn lại** · Tích hợp AI vào màn hình học theo backlog. Trước phát hành Gemini cần xác nhận nhóm người dùng, mục đích và khu vực theo điều khoản sử dụng. [Điều khoản Gemini](https://ai.google.dev/gemini-api/terms).

**Mốc tích hợp sau T05** · T06.

## Nâng cấp theme — React Native Unistyles

**Trạng thái** · PARTIAL. Theme đã chuyển sang Unistyles và iOS đã tích hợp CocoaPods theo xác nhận của chủ dự án. Build và smoke trên thiết bị tiếp tục hoãn.

- [Cấu hình Unistyles](../src/styles/unistyles.ts) đăng ký palette Sáng/Tối, breakpoint 768 dp và chế độ Theo hệ thống. [App root](../App.tsx) áp dụng lựa chọn đọc từ SQLite trước khi mở navigator. Đổi giao diện có hiệu lực ngay và quay về lựa chọn trước nếu lưu lỗi. Schema và cài đặt SQLite hiện có được giữ nguyên.
- Stylesheet của component và màn hình dùng `StyleSheet.create` từ Unistyles. StatusBar và Navigation đọc tên theme đang hoạt động. SafeAreaView và Gorhom nhận style qua adapter Unistyles. [Cấu hình Metro](../metro.config.js) dùng resolver Unistyles và giữ alias `@/`.
- iOS chuyển từ SwiftPM sang CocoaPods qua `spm deinit` và `pod install`. Dùng [workspace GStudy](../ios/GStudy.xcworkspace/contents.xcworkspacedata). Yarn khóa Unistyles 3.9.0, Nitro Modules 0.37.2 và Normalize Colors 0.88.1. [ADR-0008](../base-docs/decisions/ADR-0008-unistyles-cocoapods.md).

| Gate / lệnh | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 84 test trong 15 bộ. Kiểm tra khôi phục Sáng/Tối, theo OS, lựa chọn thủ công, lỗi lưu và theme của popup/sheet đang mở với mock Unistyles. |
| `yarn typecheck`, `yarn lint`, `yarn format:check` | PASS | Kiểm tra source, cấu hình Metro và mock. |
| `yarn install --immutable` | PASS | Dùng cache Yarn. Các cảnh báo peer cũ thuộc preset công cụ RN/Babel. Peer Unistyles cần thiết đã đủ. |
| `yarn react-native config`, kiểm tra resolver Metro | PASS | Nhận Unistyles/Nitro ở iOS và Android. Resolver nhận alias và chuyển import component React Native qua Unistyles. |
| `pod install --no-repo-update`, `xcodebuild -list -workspace ios/GStudy.xcworkspace` | PASS | CocoaPods tích hợp 94 pod. Xcode nhận GStudy, Unistyles và NitroModules. |
| `git diff --check` | PASS | Diff working tree không có lỗi khoảng trắng. `git diff --cached --check` báo khoảng trắng trong tài liệu đã stage từ các lượt trước. |
| Build/smoke iOS và Android | NOT RUN | Đã kiểm tra cấu hình. Chưa xác nhận đổi theme native, chế độ hệ thống, safe area và overlay trên thiết bị. |

## T06 — Reader song ngữ, gợi ý nghĩa và luyện dịch

**Trạng thái** · PARTIAL. Luồng local và AI giả lập đã kiểm tra. Pod, build, smoke native và Gemini thật tiếp tục hoãn.

- S04 đọc bản gốc/song ngữ và mở trình sửa bản dịch theo câu. Người dùng có thể tự nhập khi offline. AI trả bản xem trước, người dùng áp dụng vào ô nhập rồi lưu. Bản dịch phiên bản cũ vẫn còn trong SQLite và không xuất hiện ở Reader phiên bản mới. [Reader](../src/presentation/screens/reader/index.tsx) · [Form bản dịch](../src/presentation/components/translation-editor/index.tsx).
- S07 gợi ý nghĩa từ form dùng chung của tab Từ vựng, Chi tiết từ và luồng chọn chữ từ Reader. Gemini nhận từ/cụm và ngữ cảnh câu nếu có. Người dùng xem, áp dụng, sửa và lưu qua quy tắc trùng từ/giữ nghĩa hiện tại. Lỗi AI giữ dữ liệu đã nhập. [Form từ vựng](../src/presentation/components/vocabulary-editor/index.tsx).
- S09 mở trực tiếp từ Reader vì màn chọn nhiều chế độ thuộc T12. Mỗi câu và chiều có một nháp đang hoạt động. Anh → Việt dùng câu gốc, Việt → Anh dùng bản dịch đã lưu và hướng dẫn tạo nếu thiếu. Bài nộp được ghi local trước khi mở S12. S09 có lịch sử của tài liệu, gồm cả bài thuộc phiên bản cũ. [Luyện dịch](../src/presentation/screens/translation/index.tsx).
- S12 đọc snapshot theo ID bài đã nộp. Nút đánh giá giải thích dữ liệu gửi sang Gemini. Khi AI lỗi, người dùng thử lại trên cùng bài. Mỗi đánh giá hợp lệ được thêm vào lịch sử. Điểm chỉ hiển thị khi có giá trị hợp lệ. Lưu lỗi vào Sổ lỗi sai thuộc T11 theo S12. [Kết quả](../src/presentation/screens/practice-result/index.tsx).
- Migration 7 thêm bản dịch, phiên, bài làm và đánh giá. Dùng khóa ngoại cùng hồ sơ, ràng buộc nháp đang hoạt động, revision và transaction khi nộp. Giới hạn trường nhập local là 30.000 ký tự UTF-16, cùng giới hạn văn bản nguồn hiện có. Gemini giữ giới hạn T05. Prompt đánh giá dùng phiên bản `byok-2`, giải thích bằng tiếng Việt và giữ bản sửa theo ngôn ngữ đích. [Hợp đồng dữ liệu](03-data.md) · [Migration](../src/data/datasources/local/sqlite/migrations/007-translation.ts).

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F02-A4, F03-A3, F04-A1–A4 | PASS local | UI giả lập và SQLite thật của Node kiểm tra song ngữ, gợi ý không tự ghi, giữ dữ liệu khi lỗi, nguồn từng chiều, nháp/nộp và đánh giá lại. |
| F04-A5 · giữ snapshot khi sửa nguồn | PASS local | Sau đổi version và mở lại DB, lịch sử đọc đúng đề và bài nộp cũ. |
| F04-A5 · lưu lỗi idempotent | N/A cho T06 | Nút lưu vào Sổ lỗi sai được đặc tả S12 đặt ở T11. |
| Migration 6 → 7, foreign key và rollback | PASS | Fixture giữ hồ sơ/cache schema 6. Xung đột rollback, dữ liệu cũ vẫn đọc được. |
| `yarn test --runInBand --no-watchman` | PASS | 96 test trong 18 bộ, gồm 5 ca T06. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra code và diff local. |
| Pod, build, UI QA trên thiết bị và Gemini thật | NOT RUN | Theo yêu cầu bỏ Pod và build. Chưa xác minh bàn phím, thao tác back native, hai theme trên thiết bị và đánh giá Gemini bằng key thật. |

## T07 — Audio mẫu và bổ sung Reader

**Trạng thái** · PARTIAL. Chủ dự án yêu cầu triển khai trước, nghiệm thu sau.

- Reader bổ sung ba mức giãn dòng có lưu SQLite, giữ mức Vừa làm mặc định. Ghi chú trên vùng tô màu đặt ở token chứa đầu khoảng chọn theo offset UTF-16. Ghi chú dài hiện rút gọn tại chỗ và vẫn mở đọc/sửa đầy đủ. [Reader](../src/presentation/screens/reader/index.tsx) · [Render ghi chú theo offset](../src/presentation/screens/reader/components/sentence-text/runs.ts).
- Nút Nghe câu mở player C08 tại câu hiện tại. Người dùng chủ động tạo WAV bằng Gemini key cá nhân. Bản đã lưu dùng lại offline. Player có thời lượng native, tạm dừng, tua, lặp và tốc độ 0,75×, 1×, 1,25×. Android dùng MediaPlayer, iOS dùng AVAudioPlayer. [Player](../src/presentation/components/sample-audio-player/index.tsx) · [ADR-0010](../base-docs/decisions/ADR-0010-reference-audio.md).
- Migration 8 lưu giãn dòng, migration 9 lưu metadata audio. Khóa cache gắn câu/phiên bản/văn bản/giọng/model. Tệp WAV nằm trong sandbox, xác minh byte và checksum. File lỗi/hủy được dọn trong luồng xử lý. [Use case audio](../src/domain/use-cases/audio/sample-audio.ts) · [Metadata](../src/data/datasources/local/sqlite/migrations/009-reference-audio.ts).
- Phạm vi T07 dừng ở audio mẫu. Chính tả và điều khiển màn Luyện nghe thuộc T08. Ghi âm thuộc T09.

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| Kiểm thử local | PASS | Xác minh WAV, cache khi mở lại SQLite, file thiếu, rollback/hủy, thao tác player giả lập và ghi chú trên đúng từ lặp. |
| `yarn test --runInBand --no-watchman` | PASS | 100 test trong 20 bộ. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra source và diff local. |
| Codegen Android/iOS và `plutil -lint` | PASS | Sinh spec ra thư mục tạm, xác nhận đăng ký module và cấu hình Xcode. |
| F05-A1/A2/A5 trên native và Gemini thật | NOT RUN | Hoãn theo yêu cầu. Còn kiểm tra codec thật, vòng đời, audio focus, kết nối TTS và cách hiển thị ghi chú/giãn dòng trên thiết bị. |
| F05-A3 và phần bài nộp chính tả của F05-A4 | N/A cho T07 | Thuộc T08. |

**Mốc tích hợp sau T07** · T08.

## T08 — Luyện nghe và chép chính tả offline

**Trạng thái** · PARTIAL. Đã kiểm tra trên Jest và SQLite Node. Nghiệm thu thiết bị tiếp tục hoãn.

- Reader mở S10 cho câu hiện tại. Hai chế độ Nghe và Chép chính tả dùng player T07. Điều khiển trước/sau thay câu và dừng phiên phát cũ. Audio đã cache phát qua adapter local. Câu gốc mặc định ẩn, hành động hiện câu ghi cờ trợ giúp cho bài đang làm. Đổi câu hoặc rời màn hình yêu cầu xác nhận nếu còn sửa nháp chưa lưu. [Luyện nghe](../src/presentation/screens/listening/index.tsx).
- Domain chấm bằng khoảng cách chỉnh sửa theo token, chuẩn hóa NFC, hoa thường và dấu câu, giữ apostrophe bên trong từ. Giới hạn 512 token ở mỗi phía và 30.000 ký tự UTF-16 cho mỗi trường để giữ chi phí tính toán hữu hạn. Câu trả lời rỗng nhận 0% nếu đề có từ. Với đề không có từ, hiện hướng dẫn chọn câu khác. Thuật toán `dictation-1`, provider `local`. [Thuật toán](../src/domain/use-cases/dictation/score.ts).
- S12 mở theo ID bài, hiện Độ khớp văn bản, câu gốc snapshot, câu trả lời, cờ xem câu gốc và khác biệt thiếu/thừa/thay. Lịch sử của tài liệu mở được bài ở phiên bản cũ. Nếu file audio của snapshot còn tồn tại thì có thể nghe lại. Lưu lỗi vào Sổ lỗi sai theo T11. [Kết quả chính tả](../src/presentation/screens/practice-result/components/dictation-result/index.tsx).
- Migration 10 mở rộng bảng phiên/bài/đánh giá dùng chung cho loại `dictation`. Dữ liệu T06 giữ nguyên ID và snapshot. Bài nộp cùng đánh giá được commit trong một transaction. Retry cùng câu trả lời nhận lại bài đã nộp. [Migration](../src/data/datasources/local/sqlite/migrations/010-dictation.ts) · [Repository](../src/data/repositories/dictation/sqlite-dictation-repository.ts).

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F05-A3, F05-A4 | PASS local | Test so khớp Unicode/dấu câu, câu trả lời rỗng, token thiếu/thừa/thay, ẩn câu gốc, lưu cờ trợ giúp, rollback, nộp lặp, đọc sau mở lại và giữ snapshot khi đổi nguồn. |
| F05-A1, F05-A2, F05-A5, E04 | PASS với giả lập local | Tạo audio qua transport giả, dùng cache trong S10, chuyển câu dừng phiên phát và chuyển sang S12 qua route thật của app trong test. |
| Migration 9 → 10 | PASS | Fixture có phiên dịch, bài đã nộp và kết quả AI cũ. Kiểm tra rollback khi xung đột, dữ liệu giữ nguyên và kiểm tra khóa ngoại. |
| `yarn test --runInBand --no-watchman` | PASS | 105 test trong 22 bộ. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra local. |
| Pod, build, nghiệm thu iOS/Android và Gemini thật | NOT RUN | Theo yêu cầu hoãn. Chờ thử phát cache khi mất mạng, chuyển nền/ngắt audio, thao tác bàn phím và back trên thiết bị. |
| Lưu mục khác biệt vào Sổ lỗi sai | N/A cho T08 | Giao diện và tính idempotent của Sổ lỗi sai thuộc T11. |

**Mốc tích hợp sau T08** · T09.

## T09 — Ghi âm và phát lại trên thiết bị

**Trạng thái** · PARTIAL. Code và kiểm thử local đã chạy. Tiếp tục hoãn nghiệm thu thiết bị theo yêu cầu.

- Reader mở Ghi âm tại câu đã chọn. Chỉ bấm ghi mới xin quyền mic. Khi bị chặn, app mở cài đặt hệ thống. Có đồng hồ theo trạng thái native, Dừng và lưu, Hủy lượt ghi, ghi lại và phát bản nháp. [Màn Ghi âm](../src/presentation/screens/recording/index.tsx).
- Native dùng AAC/M4A với giới hạn 60 giây/câu. Phiên đang ghi được giải phóng khi rời màn, chuyển nền hoặc nhận sự kiện gián đoạn. Dữ liệu chỉ lưu local. [ADR-0011](../base-docs/decisions/ADR-0011-local-recording.md).
- Migration 11 mở rộng metadata audio và thêm con trỏ bản nháp. App giữ bản cũ khi người dùng hủy, lưu lỗi hoặc dữ liệu đã bị thay. Tệp nháp cũ dọn sau commit. [Migration](../src/data/datasources/local/sqlite/migrations/011-recording.ts).
- Các chế độ luyện nói, bài nộp, kiểm chứng phát và ghi đồng thời, đánh giá AI thuộc T10.

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F06-A1/A2 với native giả lập | PASS | Chỉ xin quyền khi bấm, từ chối quyền không mở recorder, lưu/phát lại, hủy lượt mới giữ bản cũ. |
| Migration 10 → 11 và dữ liệu local | PASS | Giữ metadata audio mẫu, rollback khi xung đột, đọc lại bản ghi sau mở lại SQLite và thay nháp nguyên tử. |
| `yarn test --runInBand --no-watchman` | PASS | 109 test trong 24 bộ. |
| `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra source và diff T09. |
| Codegen iOS/Android và `plutil -lint` | PASS | Kiểm tra signature module sinh trong thư mục tạm và cấu hình iOS. |
| Pod, build, quyền mic, codec và vòng đời trên thiết bị | NOT RUN | Hoãn. Chờ nghiệm thu iOS/Android, đặc biệt ngắt bởi cuộc gọi, chạy đủ 60 giây và phát lại sau mở app. |
| F06-A3/A4/A5 ở các chế độ luyện nói và AI | N/A tại T09 | Thuộc T10. |

**Mốc kế tiếp** · T10.

## T10 — Chế độ luyện nói và nhận xét AI tùy chọn

**Trạng thái** · PARTIAL. Luồng local, migration và AI giả lập đã qua kiểm thử. Shadowing đồng thời, nghiệm thu iOS/Android và Gemini thật chưa chạy trên thiết bị.

- [Màn Luyện nói](../src/presentation/screens/recording/index.tsx) tái sử dụng route `Recording` cho S11 với ba lựa chọn chế độ: `readAloud` (mặc định), `listenRepeat` (hiển thị [trình phát mẫu](../src/presentation/components/sample-audio-player/index.tsx) và khóa thao tác ghi/nộp khi mẫu đang tạo hoặc phát) và `shadowing` (vô hiệu cùng giải thích chưa hỗ trợ phát/ghi đồng thời trên thiết bị). Bản nháp lưu kèm chế độ và khóa đổi chế độ khi đã có nháp.
- [Use case](../src/domain/use-cases/speaking/speaking.ts) và [Repository](../src/data/repositories/speaking/sqlite-speaking.ts) nộp bài nguyên tử vào `practice_sessions` / `practice_attempts` (`type = 'speaking'`), xóa con trỏ `recording_drafts` và giữ lại file/metadata `audio_assets` làm lịch sử bất biến. Nộp lặp cùng `recording_asset_id` là idempotent; giữ `speaking.history` theo tài liệu.
- [Kết quả luyện nói](../src/presentation/screens/practice-result/components/speaking-result/index.tsx) đọc snapshot theo `attemptId`, cho phát lại bản ghi và nghe lại audio mẫu cached (không phát chồng hai audio). Gửi AI (`assessSpeaking`) chỉ thực hiện sau xác nhận O03 (`discloseExternalProcessing` và `sendRecording`), hiển thị nhãn bất định transcript/ước lượng và lưu assessment append-only; lỗi AI giữ nguyên bài đã lưu để thử lại.
- [Migration 12](../src/data/datasources/local/sqlite/migrations/012-speaking.ts) mở rộng bảng practice cho loại `speaking` và giữ toàn bộ bài dịch/chính tả/đánh giá từ schema 11. [Native media](../src/infrastructure/media/native-recording.ts) đọc file M4A từ sandbox (tối đa 2 MiB, kiểm tra byte length/checksum) và [Gemini provider](../src/infrastructure/ai/gemini-provider.ts) gửi `audio/m4a` tới `gemini-3.5-flash-lite` với prompt `speaking-1` và timeout 45 giây. [ADR-0012](../base-docs/decisions/ADR-0012-speaking-attempts.md).

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F06-A1/A2/A3 (listen-repeat, read-aloud, shadowing) | PASS local | Kiểm tra quyền mic, gián đoạn nền, hủy giữ bản nháp cũ, khóa ghi khi mẫu đang phát và trạng thái vô hiệu của shadowing. |
| F06-A4/A5 · consent, retry và snapshot | PASS local | Chặn gửi trước consent, lỗi offline/AI hoặc response sai giữ bài nộp, retry append assessment không trùng attempt, giữ snapshot sau sửa nguồn/mở lại DB. |
| Migration 11 → 12 và rollback | PASS | Fixture giữ bài dịch, chính tả, cờ trợ giúp, đánh giá và nháp ghi âm (`readAloud`); rollback khi xung đột và sạch `PRAGMA foreign_key_check`. |
| `node --experimental-sqlite ./node_modules/jest/bin/jest.js --runInBand --no-watchman` | PASS | 115 test trong 26 bộ (gồm `Speaking.test.ts`, `SpeakingMigration.test.ts` và `RecordingScreen.test.tsx`). |
| `./node_modules/.bin/tsc --noEmit`, `./node_modules/.bin/eslint .`, `./node_modules/.bin/prettier --check`, `plutil -lint`, `git diff --check` | PASS | Kiểm tra tĩnh, format và cú pháp plist/pbxproj trên working tree. |
| Build/smoke iOS/Android, shadowing đồng thời và Gemini thật | NOT RUN | Tiếp tục hoãn nghiệm thu native và chưa cấu hình key thật để kiểm tra codec M4A/timeout/upload trên thiết bị. |
| Lưu lỗi từ kết quả nói vào Sổ lỗi sai | N/A cho T10 | Thuộc T11 theo backlog. |

**Mốc kế tiếp** · T11.

## T11 — Ôn tập SRS và Sổ lỗi sai

**Trạng thái** · PARTIAL. Luồng local, migration 13 và giao diện S12–S15 đã qua kiểm thử trên Jest và SQLite Node. Build và smoke test trên thiết bị tiếp tục hoãn.

- [Lịch SRS](../src/domain/use-cases/review/schedule.ts) và [Review use case](../src/domain/use-cases/review/review.ts) tính bốn mức `again` (+10 phút, `lapses + 1`), `hard`, `good`, `easy` giới hạn 365 ngày với clock inject. [SQLite Review Repository](../src/data/repositories/review/sqlite-review-repository.ts) lấy hàng thẻ hoạt động đến hạn theo `daily_review_goal`, cập nhật thẻ và ghi `review_logs` nguyên tử trong cùng transaction, chống bấm lặp bằng `action_id` duy nhất và giữ nguyên `vocabulary.status`.
- [S13 Ôn từ](../src/presentation/screens/review/index.tsx) cố định hàng ôn trong phiên, không đưa đáp án vào cây giao diện trước khi bấm Hiện đáp án, chặn bấm lặp khi đang lưu và giữ thẻ hiện tại nếu lưu lỗi. Mở từ tab [Từ vựng](../src/presentation/screens/vocabulary/index.tsx).
- [Mistake use case](../src/domain/use-cases/mistake/mistake.ts) và [SQLite Mistake Repository](../src/data/repositories/mistake/sqlite-mistake-repository.ts) lưu lỗi idempotent theo `(owner_id, assessment_id, error_index)` từ kết quả dịch, chính tả (`listening`) và luyện nói. Sửa hoặc lưu trữ tài liệu giữ nguyên bản chụp đề/lỗi để xem lại và mở kết quả gốc, đồng thời vô hiệu luyện lại trực tiếp.
- Tích hợp C12 [FeedbackCard](../src/presentation/components/feedback-card/index.tsx) và [useAttemptMistakes](../src/presentation/hooks/use-attempt-mistakes.ts) vào ba chế độ của [S12 Kết quả luyện tập](../src/presentation/screens/practice-result/index.tsx). Thêm [S14 Sổ lỗi sai](../src/presentation/screens/mistakes/index.tsx) (lọc trạng thái `open`/`resolved`, loại lỗi, nguồn luyện) và [S15 Chi tiết lỗi](../src/presentation/screens/mistake-detail/index.tsx) (đánh dấu đã xử lý/mở lại, xem kết quả gốc, luyện lại khi nguồn còn hợp lệ).
- [Migration 13](../src/data/datasources/local/sqlite/migrations/013-review-mistakes.ts) bổ sung `review_logs` và `mistakes` cùng khóa ngoại và rollback khi xung đột.

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F07-A1 · thẻ mới, archive/restore | PASS local | Thẻ mới đến hạn ngay; archive rời hàng ôn; restore giữ lịch; `vocabulary.status` không đổi khi review. |
| F07-A2/A3 · lịch SRS, double-tap và restart | PASS local | Fake clock test bốn mức, ranh giới đến hạn, trần 365 ngày, bấm hai lần cùng `actionId` chỉ một log, mở lại DB giữ dữ liệu. |
| F07-A4/A5 · lỗi idempotent và snapshot | PASS local | Lưu lỗi dịch/chính tả hai lần chỉ một bản; resolve/reopen giữ qua restart; sửa nguồn giữ snapshot và tắt `canRetry`. |
| Migration 12 → 13 và UI S12–S15 | PASS local | Kiểm tra nâng schema 12, rollback khi xung đột, ẩn đáp án trước reveal trên S13 và luồng lưu/xử lý lỗi S12→S14→S15. |
| `node --experimental-sqlite ./node_modules/jest/bin/jest.js --runInBand --no-watchman` | PASS | 121 test trong 30 bộ (gồm `Review.test.ts`, `Mistake.test.ts`, `ReviewMistakesMigration.test.ts`, `ReviewMistakeScreen.test.tsx`). |
| `./node_modules/.bin/tsc --noEmit`, `./node_modules/.bin/eslint .`, `./node_modules/.bin/prettier --check`, `git diff --check` | PASS | Kiểm tra kiểu, lint, format và whitespace trên toàn bộ source/test. |
| Build/smoke iOS và Android · UI-A03/A04/A06/A09 | NOT RUN | Hoãn theo yêu cầu. Chưa xác minh font lớn, VoiceOver/TalkBack, safe area và điều hướng native trên thiết bị. |

**Mốc kế tiếp** · T12.

## T12 — Settings, Today/Progress và Sao lưu/Phục hồi di động

**Trạng thái** · PARTIAL. Luồng local, tổng hợp số liệu thực, định dạng ZIP/SHA-256 nội bộ, validation gói sao lưu và màn hình S01/S08/S16/S17/S19 đã qua kiểm thử trên Jest và SQLite Node. Build và smoke test SAF/`UIDocumentPickerViewController` trên thiết bị tiếp tục hoãn.

- [Dashboard use case](../src/domain/use-cases/dashboard/dashboard.ts) và [SQLite Dashboard Repository](../src/data/repositories/dashboard/sqlite-dashboard-repository.ts) tính số liệu thực cho [S01 Hôm nay](../src/presentation/screens/home/index.tsx) (`dueCardsCount`, `activeVocabularyCount`, `continueReading`, bài nộp gần đây) và [S16 Tiến độ](../src/presentation/screens/progress/index.tsx) (`activeVocabularyCount`, `reviewLogsCount`, `submittedAttemptsCount`, `activeLocalDaysCount` theo ranh giới ngày lịch local); zero-state trả `0`, không bịa streak hoặc thời lượng.
- [Cổng điều hướng](../src/presentation/navigation/app-navigation.tsx) và [TabBar](../src/presentation/navigation/tab-bar/styles.ts) đồng bộ đúng 5 tab chính (`Home`, `Library`, `Vocabulary`, [Practice](../src/presentation/screens/practice/index.tsx), `Progress`); [Cài đặt S17](../src/presentation/screens/settings/index.tsx) chuyển vào stack mở từ biểu tượng Cài đặt ở header của Hôm nay và Tiến độ, bổ sung mục tiêu ôn tập (`1..100`), ngôn ngữ đọc (`en-US`/`en-GB`), giọng đọc qua `updateLearningPreferences` trên [SQLite Local Profile Repository](../src/data/repositories/local-profile/sqlite-local-profile-repository.ts) và lối vào `Sao lưu và phục hồi`.
- [Backup use case](../src/domain/use-cases/backup/backup.ts), [Validation](../src/domain/use-cases/backup/validation.ts), [STORE ZIP](../src/domain/use-cases/backup/zip.ts), [SHA-256 thuần TS](../src/domain/use-cases/backup/sha256.ts) và [SQLite Backup Repository](../src/data/repositories/backup/sqlite-backup-repository.ts) tạo và kiểm tra gói `.zip` di động (`manifest.json` với `formatVersion: 1`, `schemaVersion: 13`, `checksums`; `data.json`; `media/...`), không cài thư viện ngoài. Export loại `ai_cache`, ép `ai_enabled = 0` và `provider_config_id = null`, cảnh báo thiếu media để xác nhận tiếp tục (`incompleteExport`).
- [S19 Sao lưu và phục hồi](../src/presentation/screens/backup-restore/index.tsx), [Native Media Backup Port](../src/infrastructure/media/native-backup.ts), [GStudyMediaModule.kt](../android/app/src/main/java/com/gstudy/GStudyMediaModule.kt) và [GStudyMedia.mm](../ios/GStudy/GStudyMedia.mm) nối export/import file di động qua SAF và `UIDocumentPickerViewController`, xem trước gói, yêu cầu xác nhận O02 trước khi thay thế toàn bộ dữ liệu local, rollback khi lỗi DB/storage, dọn file audio cũ sau restore và gọi reload workspace + đồng bộ theme preference trong [LocalWorkspaceProvider](../src/app/local-workspace-provider.tsx) và [useThemePreference](../src/app/use-theme-preference.ts).

| Gate / tiêu chí | Kết quả | Bằng chứng hoặc lý do |
|---|---|---|
| F08-A1 · Settings, Today/Progress & navigation | PASS local | Kiểm tra số liệu thực, zero-state `0`, ngày hoạt động theo ranh giới local, validate `dailyReviewGoal` `1..100`, 5 tab và lối vào Settings/Practice/Mistakes. |
| F08-A2/A5 · Export/restore di động & loại secret/`ai_cache` | PASS local | Kiểm tra round-trip dữ liệu DB (gồm phiên bản cũ, từ vựng, `review_logs`, `mistakes`) + WAV/M4A trên 2 DB khác `ownerId`, loại `ai_cache` và secret AI. |
| F08-A3/A4 · Từ chối gói lỗi, thiếu media & rollback | PASS local | Kiểm tra từ chối archive hỏng, sai version, path traversal, checksum sai; xác nhận thiếu audio khi export; rollback không đổi dữ liệu khi ghi storage lỗi; hủy picker không báo lỗi. |
| `node --experimental-sqlite ./node_modules/jest/bin/jest.js --runInBand --no-watchman` | PASS | 125 test trong 33 bộ (gồm `Dashboard.test.ts`, `Backup.test.ts`, `DashboardBackupScreens.test.tsx`, `App.test.tsx`, `GeminiSettings.test.tsx`, `presentation.test.tsx`). |
| `./node_modules/.bin/tsc --noEmit`, `./node_modules/.bin/eslint .`, `./node_modules/.bin/prettier --check`, `git diff --check` | PASS | Typecheck, ESLint (`0` error; 98 cảnh báo `no-bitwise` ở `sha256.ts`/`zip.ts`), Prettier và whitespace check đạt. |
| `plutil -lint ios/GStudy/Info.plist ios/GStudy.xcodeproj/project.pbxproj` | PASS | Cú pháp cấu hình iOS hợp lệ. |
| Build/smoke iOS/Android & SAF/UIDocumentPicker thật | NOT RUN | Hoãn theo yêu cầu. Chưa chạy picker tài liệu/cài đặt font/VoiceOver trên thiết bị thật. |

**Mốc kế tiếp** · T13.

## Rà soát T00–T12 · 02/12/2026

**Trạng thái: PARTIAL.** Working tree có implementation đến T12. Hai vấn đề của T12 cần xử lý trước nghiệm thu phát hành.

1. **P1 · Xuất và nhập audio mẫu tạo lại.** [Repository audio](../src/data/repositories/audio/sqlite-sample-audio.ts#L138) có thể giữ ID bản ghi cũ khi đổi đường dẫn sang file mới. [Export](../src/domain/use-cases/backup/backup.ts#L45) vẫn dùng ID bản ghi để đọc file và [validator](../src/domain/use-cases/backup/validation.ts#L143) yêu cầu đường dẫn khớp ID đó. Hệ quả là có thể báo thiếu audio dù phát được, hoặc từ chối gói đã xuất. Cần dùng định danh file từ đường dẫn đã kiểm tra và có ca round-trip sau khi tạo lại audio mẫu.
2. **P1 · Khôi phục có thể đổi file live trước khi DB commit.** [Restore](../src/domain/use-cases/backup/backup.ts#L189) ghi media trước transaction thay thế DB. Nhánh lỗi chỉ dọn ID mới, nên file trùng ID nhưng khác nội dung có thể không được khôi phục nếu transaction thất bại. Cần stage/recovery và kiểm tra cả byte file gốc khi mô phỏng lỗi DB.

| Gate | Kết quả | Bằng chứng |
|---|---|---|
| `yarn test --runInBand --no-watchman` | PASS | 125 test trong 33 bộ. Hai tình huống trên được phát hiện qua đọc code. |
| `yarn typecheck`, `yarn format:check` | PASS | Exit 0. |
| `yarn lint` | PASS | 0 lỗi, 98 cảnh báo `no-bitwise` trong SHA-256 và ZIP. |
| `git diff --check`, `git diff --cached --check`, `plutil -lint`, Codegen iOS/Android | PASS | Whitespace, cú pháp cấu hình iOS và sinh chữ ký native. |
| Build/smoke native, picker tài liệu thật, Gemini thật | NOT RUN | Kiểm tra thiết bị trong sandbox không kết nối được CoreSimulator/ADB. Chưa nghiệm thu E01–E08 trên thiết bị. |

Ưu tiên UX sau khi sửa backup: thống nhất lối vào luyện tập từ Reader theo câu đang đọc, thêm trạng thái tải/lỗi riêng khi chọn tài liệu trong tab Luyện tập, và đo độ mượt của bộ chọn câu và backup lớn trên thiết bị. Giữ bộ theme hiện tại và kiểm tra chữ lớn, safe area, VoiceOver/TalkBack trong T13.

## Cải thiện sau rà soát T00–T12

**Trạng thái PARTIAL.** Đã xử lý hai lỗi sao lưu, cập nhật Reader, tab Luyện tập và cài đặt giọng cho trình phát. Không thêm migration hoặc dependency.

- [Trình phát](../src/presentation/components/sample-audio-player/index.tsx) và Cài đặt dùng chung ba lựa chọn Kore, Puck, Aoede. Chọn trực tiếp trong trình phát lưu giọng mặc định, chỉ cập nhật trường giọng, tra lại cache và dừng phiên phát trước. Audio chưa có cache vẫn cần bấm Tạo audio. Giá trị giọng cũ được giữ đến khi người dùng đổi.
- [Reader](../src/presentation/screens/reader/index.tsx) dùng nút Luyện tập cho câu đang đọc, mở ba lựa chọn Dịch, Nghe, Nói. Nghe mẫu vẫn ở cạnh nội dung câu. [Tab Luyện tập](../src/presentation/screens/practice/index.tsx) hiển thị trạng thái tải câu và thử lại khi lỗi.
- [Sao lưu](../src/domain/use-cases/backup/backup.ts) phân biệt ID hàng SQLite và ID file WAV, bỏ lượt đọc kiểm tra trùng lặp trước export và chặn gói vượt giới hạn trước khi cấp phát bộ đệm ZIP. Restore ghi bản trùng tên vào đường dẫn khác và cập nhật liên kết trong giao dịch SQLite. File đang dùng được giữ đến sau khi commit. Ca kiểm thử xác nhận nội dung cũ vẫn nguyên nếu SQLite từ chối restore.

| Gate | Kết quả |
|---|---|
| `yarn test --runInBand --no-watchman` | PASS, 125 test trong 33 bộ. Bao gồm đổi giọng/cache, WAV có ID file khác ID DB, rollback khi bản ghi trùng tên và luồng điều hướng mới. |
| `yarn typecheck`, `yarn format:check`, `yarn lint --quiet`, `git diff --check` | PASS. ESLint đầy đủ ghi nhận 98 cảnh báo `no-bitwise` hiện có. |
| Native, Gemini thật, đo bộ nhớ gói lớn | NOT RUN. Còn nghiệm thu T13 trên thiết bị. |

## Kiểm tra iOS Release trên simulator · 02/12/2026

**Trạng thái PARTIAL.** iPhone 17 Pro Simulator, iOS 26.5, Xcode 26.5. Build và kiểm tra trực tiếp trên simulator đạt ở các luồng bên dưới. Chưa nghiệm thu thiết bị vật lý hoặc Gemini thật.

- Sửa hai lỗi build iOS. [GStudyMedia.mm](../ios/GStudy/GStudyMedia.mm) dùng đúng lời gọi NSURL khi tạo file tạm. [Target GStudy](../ios/GStudy.xcodeproj/project.pbxproj) liên kết AVFoundation để dùng recorder/player.
- [Điểm vào JS](../index.js) nạp cấu hình Unistyles trước khi đăng ký app, xử lý crash bản Release do Metro trì hoãn import chỉ được sử dụng trong effect. Picker iOS trả `NSNull` khi hủy nhập để khớp hợp đồng JS và không báo lỗi nhầm.

| Gate | Kết quả | Phạm vi |
|---|---|---|
| `xcodebuild` Release và cài trên simulator | PASS | Bundle Hermes, biên dịch/link native, cài và khởi động. |
| XCTest trên bản Release | PASS | 5 ca gồm năm tab, tạo tài liệu và mở Reader, mở màn dịch, hiển thị ba giọng và giữ Aoede qua mở lại, nộp chính tả với câu trả lời trống, ghi âm/phát lại/nộp bài nói với quyền mic cấp trên simulator và chọn chỉ lưu local, thêm từ và ôn, hủy picker nhập và lưu ZIP trong Files. |
| XCTest phục hồi ZIP | PASS | Chọn gói vừa xuất từ Files, xem trước, xác nhận và nhận thông báo phục hồi thành công. Gói kiểm tra này không có media. |
| `yarn test --runInBand --no-watchman` | PASS | 125 test trong 33 bộ. |
| `plutil -lint`, `git diff --check` | PASS | Info.plist, project Xcode và whitespace. |
| Thiết bị vật lý, Gemini thật, playback TTS từ Gemini, kiểm thử toàn bộ E01–E08 | NOT RUN | Chưa xác minh gửi dữ liệu tới Gemini, nộp bản dịch qua bàn phím iOS, restore gói có media bằng Files, hoặc độ ổn định mic trên iPhone thật. Các ca Jest dùng provider/native giả ở ranh giới. |

## Đọc tập trung, chế độ dịch và nghe cả bài

**Trạng thái PARTIAL.** Đã triển khai và kiểm tra local. Chủ dự án yêu cầu bỏ qua build native trong lượt thiết lập này.

- [Reader](../src/presentation/screens/reader/index.tsx) có Đọc tập trung và bốn chế độ hiển thị bản dịch. Chế độ theo ghi chú hiện bản dịch đã lưu của câu có ghi chú riêng. Bộ lọc và chế độ tập trung áp dụng trong phiên mở Reader.
- [Nghe cả bài](../src/presentation/screens/reader/components/material-audio/index.tsx) phát tuần tự theo giọng đã chọn, có ba tốc độ, dùng audio local nếu có và chỉ gửi câu thiếu đến Gemini sau thao tác xác nhận. App dừng phiên phát khi rời Reader hoặc ứng dụng chuyển nền. Không thay đổi schema hay thêm dependency.

| Gate | Lệnh hoặc kịch bản | Kết quả | Bằng chứng |
|---|---|---|---|
| Test | `yarn test --runInBand --no-watchman` | PASS | 133 test trong 34 bộ, gồm lọc bản dịch, ẩn/hiện thanh công cụ, thứ tự phát, cache, xác nhận tạo audio và dừng giữa bài. |
| Kiểm tra tĩnh | `yarn typecheck`, `yarn lint --quiet`, `yarn format:check`, `git diff --check` | PASS | TypeScript, ESLint, định dạng và whitespace. |
| Build và kiểm thử thực tế | iOS, Android và Gemini thật | NOT RUN | Bỏ qua build theo yêu cầu; test playback dùng player giả. |

## Sửa chọn từ và cụm từ trong Reader (F02)

**Trạng thái PARTIAL.** Lỗi được tái hiện bằng test khi nút lưu đang bật ngay lúc mở bảng chọn. [Bảng ghi chú](../src/presentation/screens/reader/components/annotation-sheet/index.tsx) mặc định chưa chọn chữ và có ba chế độ Một từ, Cụm từ và Chọn cả câu. Từ lặp được nhận diện theo vị trí trong câu. Cụm giữ nguyên văn bản gốc giữa hai đầu theo thứ tự đọc. Phản hồi giải nghĩa từ lựa chọn trước được bỏ qua sau khi đổi lựa chọn.

| Gate | Lệnh hoặc kịch bản | Kết quả | Bằng chứng |
|---|---|---|---|
| Test | `yarn test --runInBand --no-watchman` | PASS | 134 test trong 34 bộ, gồm đổi giữa hai từ lặp, chọn cụm từ phải sang trái, lưu đúng offset trong SQLite và bỏ qua phản hồi AI cũ. |
| Kiểm tra tĩnh | `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | ESLint có 0 lỗi và 98 cảnh báo `no-bitwise` có sẵn trong mã sao lưu. |
| Build và kiểm thử thiết bị | iOS và Android | NOT RUN | Bỏ qua build theo yêu cầu. |

## Tự lưu từ tô màu vào Flashcard của bài (F03-A6, F08-A1)

**Trạng thái PARTIAL.** [Reader](../src/presentation/screens/reader/components/annotation-sheet/index.tsx) lưu từ hoặc cụm từ cùng ngữ cảnh trong giao dịch tô màu. Từ có nghĩa vào Flashcard của bài và từ chưa có nghĩa có thẻ sau khi bổ sung nghĩa. [Cài đặt học tập](../src/presentation/screens/settings/index.tsx) lưu ngay lựa chọn bật hoặc tắt. [Migration 15](../src/data/datasources/local/sqlite/migrations/015-auto-save-highlighted-vocabulary.ts) bật mặc định cho cả cài mới và nâng cấp. Thay đổi áp dụng từ lần tô màu tiếp theo. Backup schema 14 được phục hồi với mặc định bật.

Tài liệu thực tế nằm trong `app-docs/`. Repo hiện thiếu thư mục prompt được dẫn từ AGENTS.md. Phiên bản dependency, cấu hình native và đường dẫn điều hướng được giữ theo manifest và source hiện có.

| Gate | Lệnh hoặc kịch bản | Kết quả | Bằng chứng |
|---|---|---|---|
| Test mục tiêu | Jest · ReaderDatabase, ReaderScreen (ca tô màu), DashboardBackupScreens, LocalProfileDatabase, Backup | PASS | Sao lưu schema cũ, lưu tùy chọn, gắn đúng offset và bài, tránh trùng thẻ, thẻ sau khi thêm nghĩa và rollback khi lỗi ghi. |
| Kiểm tra tĩnh | `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | ESLint giữ 98 cảnh báo `no-bitwise` của baseline và có 0 lỗi. |
| Toàn bộ Jest | `yarn test --runInBand --no-watchman` | FAIL | 132/138 ca đạt. Sáu ca lỗi cũng có trước thay đổi trong ReaderScreen, ListeningScreen, RecordingScreen, SampleAudioScreen và ReviewMistakeScreen. |
| Build và smoke test | iOS, Android | NOT RUN | Chưa xác minh giao diện hoặc SQLite trên thiết bị ở lượt này. |

## T14 — KittenTTS offline

**PARTIAL.** Đã ghim SDK 1.2.0 và tích hợp tải/chọn model, nghe thử giọng, tạo WAV theo từng câu, resume, cache dùng chung và quản lý dung lượng. Reader, Listening, màn luyện nói và chi tiết từ dùng lại lớp phát hiện có. [Phạm vi, cách dùng và trạng thái AC-01–26](features/T14_Offline_KittenTTS.md#16-ánh-xạ-triển-khai-trong-gstudy).

| Gate | Lệnh | Kết quả | Bằng chứng |
|---|---|---|---|
| Dependency JavaScript | `yarn add --exact` và `yarn react-native config` | PASS | CLI thấy ONNX Runtime và RNFS trên iOS/Android, module SDK trên Android. |
| Kiểm tra tĩnh | `yarn typecheck`, `yarn format:check`, `yarn lint`, `git diff --check` | PASS | Kiểm tra mã và định dạng. |
| Jest | `yarn test --runInBand --no-watchman` | NOT RUN | Hoãn theo yêu cầu. Đã thêm ca cache và tạm dừng/tiếp tục trong [OfflineTts.test.ts](../__tests__/OfflineTts.test.ts). |
| CocoaPods và T14.01 | Build native, phát WAV và tạo lại khi máy bay | NOT RUN | Bỏ qua cập nhật Pods và kiểm thử theo yêu cầu. Chưa có kết quả xác minh engine native, benchmark hoặc chọn model theo chất lượng nghe thật. |

## T15 — Smart Flashcards

**PARTIAL.** Đã triển khai Quick/Verified, Luyện tự do theo Reader, hai chiều ôn, phiên lưu hàng đợi, Undo, chờ theo lịch và kết quả. Hợp đồng backup schema 17 đọc gói 14–16. [Phạm vi và trạng thái nghiệm thu](features/T15_Smart_Flashcards.md#17-kết-quả-triển-khai-trong-repo).

| Gate | Lệnh/kịch bản | Kết quả | Bằng chứng |
|---|---|---|---|
| Jest | `yarn test --runInBand --no-watchman` | PASS | 142/142 ca trong 37 bộ, gồm Review/Sổ lỗi sai, thử adapter FSRS, auto-save Reader, backup phiên và Undo. |
| Kiểm tra tĩnh | `yarn typecheck`, `yarn lint`, `yarn format:check`, `git diff --check` | PASS | Kiểm tra TypeScript, lint, định dạng và whitespace. |
| Bundle và biên dịch bytecode | Metro iOS production bundle và `hermesc -O -emit-binary` | PASS | Biên dịch bundle ứng dụng với dependency đã ghim bằng trình biên dịch hiện có. |
| T15.01 và nghiệm thu native | iOS/Android release, offline restart, theme/font scale, benchmark | NOT RUN | Bỏ qua Pods và thao tác thiết bị theo yêu cầu trước. Scheduler đang dùng ở app là legacy T11. |
