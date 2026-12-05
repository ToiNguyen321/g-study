# Implementation status — GStudy

**Nguồn trạng thái live duy nhất.** Khởi tạo từ snapshot tài liệu 02/12/2026 và các đặc tả T14/T15; lần chỉnh docs này không kiểm tra source/build. Không suy diễn tiến độ từ checkbox AC, mô tả migration hoặc việc có tài liệu. Snapshot lịch sử: [baseline](features/_BASELINE.md). Các thay đổi bổ sung trước đây được giữ trong baseline, không phải gate mới.

## Cách cập nhật (bắt buộc sau mỗi task)
- Chỉ sửa dòng task cha/con bị ảnh hưởng, thêm dòng nếu task mới; giữ task ID, link spec và kết quả cũ trong nhật ký ngắn bên dưới. Không tạo status thứ hai trong feature. Spec chứa dependency/AC, không chứa PASS/FAIL động. Không tạo backlog tổng khác.
- Status: `SPECIFIED` đã có đặc tả, chưa xác minh bắt đầu; `TODO` chưa làm theo bằng chứng; `IN_PROGRESS` đang làm có bằng chứng; `PARTIAL` đã làm một phần/còn gate; `BLOCKED` không thể tiếp tục phần chính; `UNVERIFIED` tài liệu/source chưa đủ kết luận; `DONE` đạt AC/gate hoặc waiver được duyệt ghi rõ. Trạng thái cha không DONE khi subtask P0/gate bắt buộc còn thiếu; P1/P2 hoãn có phê duyệt, ghi rõ. Không đánh dấu tất cả con DONE theo trạng thái cha.
- Gate: PASS/FAIL/NOT RUN/N/A (có lý do). Thiếu thiết bị/credential = NOT RUN, không PASS; không tuyên bố release khi thiếu gate chưa được waiver. Báo baseline lỗi riêng với lỗi mới; ngày, commit/worktree hoặc môi trường nếu có.

## Tổng quan T00–T19
| Task | Đặc tả | Spec review | Code | Automated QA | Native QA | Status | Bằng chứng / việc còn lại |
|---|---|---|---|---|---|---|---|
| T00 | [FOUNDATION](features/FOUNDATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Audit và JS baseline; native chưa đủ |
| T01 | [FOUNDATION](features/FOUNDATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Hồ sơ local, OP-SQLite, migration 1; native chưa đủ |
| T02 | [F01_LIBRARY](features/F01_LIBRARY.md) | LEGACY | Tối ưu UI bộ lọc và menu thẻ | Jest mục tiêu PASS | NOT RUN sau thay đổi | PARTIAL | UI tab Thư viện gọn; chưa kiểm tra hiển thị trên thiết bị/simulator |
| T03 | [F02_READER](features/F02_READER.md) | LEGACY | Gộp chọn từ và cụm; cố định chiều cao và header sheet Ghi chú từ | 7 suites / 27 tests Jest, typecheck, ESLint, Prettier PASS cho lượt sửa overlay | iPhone 17 Pro iOS 26.5: XCTest chọn từ, cuộn và đóng sheet PASS | PARTIAL | Chưa QA sheet với bàn phím, cỡ chữ lớn hoặc Android; cập nhật dock và cuộn chuyển câu xem lịch sử |
| T04 | [F03_VOCABULARY](features/F03_VOCABULARY.md) | LEGACY | Sửa nghĩa Reader liên kết đúng occurrence khi một từ xuất hiện nhiều lần | word-note và VocabularyScreen luồng lưu từ lặp PASS; typecheck, ESLint, Prettier PASS | NOT RUN | PARTIAL | VocabularyScreen vẫn FAIL ca baseline vocabulary.statusFilter; chưa QA native |
| T05 | [AI_PROVIDER](features/AI_PROVIDER.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Gemini BYOK/cache, migration 6; API thật chưa xác minh |
| T06 | [F04_TRANSLATION](features/F04_TRANSLATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Song ngữ/dịch hai chiều, migration 7; AI thật chưa xác minh |
| T07 | [F05_LISTENING](features/F05_LISTENING.md) | LEGACY | Tua từng bước 5 giây khi bấm liên tiếp và nghỉ 5 giây giữa các vòng nghe cả bài | 5 suites / 19 tests Jest, typecheck, ESLint, Prettier PASS | NOT RUN | PARTIAL | Nghe nền iOS thuộc T16; `TranslationScreen` FAIL baseline migration 18 |
| T08 | [F05_LISTENING](features/F05_LISTENING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Chính tả local, migration 10 |
| T09 | [F06_SPEAKING](features/F06_SPEAKING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Recording AAC/M4A, migration 11 |
| T10 | [F06_SPEAKING](features/F06_SPEAKING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Luyện nói, migration 12; shadowing đồng thời chưa xác minh |
| T11 | [F07_REVIEW_MISTAKES](features/F07_REVIEW_MISTAKES.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | SRS/S13, log/sổ lỗi, migration 13 |
| T12 | [F08_SETTINGS_BACKUP](features/F08_SETTINGS_BACKUP.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | 5 tab, settings, ZIP; đã sửa lỗi file ID/rollback theo báo cáo |
| T13 | [T13_RELEASE_QA](features/T13_RELEASE_QA.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | TODO | Chưa có báo cáo hoàn tất task release; có một số smoke simulator cũ |
| T14 | [T14_OFFLINE_TTS](features/T14_OFFLINE_TTS.md) | LEGACY | Đã cập nhật luồng sửa model và cấu hình ONNX iOS | Jest còn lỗi baseline | iOS Simulator tải Nano INT8 và tạo WAV PASS | PARTIAL | Chờ kiểm chứng luồng thay thế/khôi phục qua UI và AC-10 trên thiết bị |
| T15 | [T15_FLASHCARDS](features/T15_FLASHCARDS.md) | LEGACY | Cố định popup Chọn bộ thẻ và sửa vòng xoay 3D hai mặt | 9 suites / 25 tests Jest, typecheck, ESLint, Prettier PASS | iPhone 17 Pro iOS 26.5: đổi tab và lật thẻ hai chiều PASS | PARTIAL | Chưa đo FPS hoặc thử Android/thiết bị thật; `ReviewMistakeScreen` có lỗi baseline `vocabulary.review` đã ghi |
| T16 | [T16_IOS_BACKGROUND_AUDIO_WIDGETS](features/T16_IOS_BACKGROUND_AUDIO_WIDGETS.md) | READY_FOR_REVIEW | Đã triển khai queue nền, Live Activity, Study Widgets, S17 và deep link; đã cấu hình App Groups cho app và extension | Build Debug Simulator, `yarn typecheck`, Jest widget và deep link 3/3 suites (12/12 tests) PASS | iPhone 17 Pro Simulator iOS 26.5: cài, mở và ghi snapshot hợp lệ vào App Group PASS | PARTIAL | Cần kiểm tra hiển thị widget trên Home Screen, Live Activity, Release và provisioning trên iPhone thật |
| T17 | [T17_VOCABULARY_IMPORT](features/T17_VOCABULARY_IMPORT.md) | READY_FOR_REVIEW | Chưa triển khai | NOT RUN | NOT RUN | SPECIFIED | Spec v0.2.0: tách baseline/after và Core/production dictionary; chờ review; T19.05/T18.07 trước Core, T18.06 trước integration |
| T18 | [T18_OFFLINE_DICTIONARY](features/T18_OFFLINE_DICTIONARY.md) | READY_FOR_REVIEW | Chưa triển khai | NOT RUN | NOT RUN | SPECIFIED | Spec v0.2.0: T18.07 Contract Ready, T18.06 Production Ready; audit/license/trust/native chưa đạt |
| T19 | [T19_ONBOARDING](features/T19_ONBOARDING.md) | READY_FOR_REVIEW | Chưa triển khai | NOT RUN | NOT RUN | SPECIFIED | Spec v0.2.0: Foundation T19.05 tách activation target thứ hai T19.09; baseline/after riêng, audit/budget cần duyệt |

Các task cross-feature đọc dependency trong spec: T06 còn F02/F03/AI_PROVIDER/PRACTICE, T08/T10/T11 còn PRACTICE, T12 còn PRACTICE; T14/T15 dùng delta đã đặc tả. Không suy ra T13 đã làm chỉ vì có smoke cũ.

## Gate và blocker baseline cần rà lại
| Gate | Kết quả lịch sử | Giới hạn |
|---|---|---|
| Jest tại snapshot auto-save lịch sử | FAIL: 132/138 | 6 ca lỗi được báo có trước thay đổi auto-save; chưa tái hiện lượt này |
| Test mục tiêu auto-save | PASS theo báo cáo | Không thay thế suite đầy đủ |
| Typecheck/lint/format/diff | PASS theo báo cáo | 98 warning no-bitwise baseline; không phải test mới |
| iOS Release simulator | PASS trong lượt lịch sử | iPhone 17 Pro iOS 26.5; 5 XCTest và restore ZIP không media; không xác nhận thiết bị vật lý hoặc mọi E2E |
| Android/native thiết bị vật lý | NOT RUN / chưa đủ bằng chứng | Cần kiểm tra trên môi trường thật |
| Gemini thật / đồng thời shadowing | NOT RUN / chưa đủ bằng chứng | Giữ capability gate; không tuyên bố đã đạt |
| T14 SDK / ONNX iOS | Smoke simulator theo báo cáo: tải Nano INT8, tạo WAV; lần lặp sau có vấn đề | Chưa tái kiểm; UI/restore/playback/thiết bị thật chưa đủ bằng chứng, không suy ra T14 DONE |
| FSRS T15 | UNVERIFIED; status ghi lịch T11 vẫn active | Đọc manifest/schema, xác minh adapter đang kích hoạt và spike theo spec |

## Nhật ký task (append, ngắn)
### 03/12/2026 · T04 · Nhập trực tiếp phiên âm, từ loại và chi tiết khi thêm từ vựng · PARTIAL
- Sửa câu lệnh `INSERT INTO vocabulary` trong `SqliteVocabularyRepository.save()` để ghi `lemma`, `phonetic` và `part_of_speech` khi tạo từ mới thay vì bỏ qua như trước.
- Mở sẵn ô nhập `Phiên âm` (`vocabulary.editor.phonetic`) và `Từ loại` (`vocabulary.editor.partOfSpeech`) ngay trong form tạo từ `VocabularyEditor` (không còn phụ thuộc vào việc bấm gợi ý AI hay mở sửa từ sau khi tạo), đồng thời thêm nút thu gọn/mở rộng `Thêm dạng gốc, ví dụ` (`vocabulary.editor.more`) để nhập thủ công `Dạng gốc` (`lemma`), `Định nghĩa`, `Ví dụ` và `Bản dịch ví dụ`; cập nhật guard `changeWord` cho giá trị chuỗi rỗng/undefined.
- Bằng chứng: 4 suites / 10 tests Jest (`vocabulary-ui.test.tsx`, `ReaderScreen.test.tsx`, `LibraryScreen.test.tsx`, `review-setup.test.tsx`), `tsc --noEmit`, `eslint` (0 lỗi, 0 cảnh báo), `prettier --check` PASS. Native QA trên thiết bị: NOT RUN.

### 03/12/2026 · T07 · Thanh chọn tốc độ dọc kiểu YouTube (0.85×–1.25× bước 0.05×) · PARTIAL
- Mở rộng dải tốc độ phát sang `[0.85, 1.25]` bước `0.05×` đồng bộ từ domain (`sample-audio.ts`), parser/tolerance float32 (`native-sample-audio.ts`) tới native iOS (`GStudyMedia.mm`) và Android (`GStudyMediaModule.kt`), bỏ qua mốc cũ `< 0.85`.
- Thêm component dùng chung `PlaybackSpeedPicker` kiểu thanh dọc kéo mượt theo bước `0.05×` giống YouTube, kèm nút `−`/`+` và 3 preset `1.25× / 1× / 0.85×`, nối vào nút tốc độ của cả `SampleAudioPlayer` và `MaterialAudio`.
- Bằng chứng: Jest (`playback-speed-picker`, `SampleAudioScreen`, `article-audio`, `MaterialAudio`, `OfflineTts`, `ReaderScreen`, `quick-listen`), `tsc --noEmit`, `eslint`, `prettier --check`, `docs.mjs check`, `git diff --check` PASS. Lưu ý: cần rebuild iOS/Android native để `GStudyMedia` nhận dải tốc độ mới trên thiết bị thật (`Native QA: NOT RUN`).

### 03/12/2026 · T03/T07 · Mở nhanh Nghe cả bài và tự cuộn tới đoạn đang phát trong Reader · PARTIAL
- Thêm nút tai nghe `reader.audio.article` ngay trên Header `ReaderScreen` và mục `Nghe cả bài` (`reader.audio.article.menu`) trong menu `...`, tự chọn sẵn KittenTTS nếu bài đã có audio offline hoặc mặc định Gemini (vẫn cho đổi nguồn trong header player).
- Sửa cơ chế tự cuộn khi nghe cả bài: bỏ điều kiện `!materialAudio` chặn retry `onLayout`, bổ sung `materialAudio` vào effect cuộn và gọi `scrollToSentence(nextIndex)` trực tiếp trong `onPlaybackSegment`.
- Bằng chứng: 5 suites / 18 tests Jest (`quick-listen`, `article-audio`, `ReaderScreen`, `SampleAudioScreen`, `MaterialAudio`), `tsc --noEmit`, `eslint` (0 lỗi, 1 cảnh báo `no-void` có sẵn tại dòng 475), `prettier --check`, `docs.mjs check`, `git diff --check` PASS. Native QA trên thiết bị: NOT RUN.

### 03/12/2026 · T07 · Đồng bộ UI trình phát cả bài (`MaterialAudio`) theo kiểu iOS · PARTIAL
- Nâng cấp `PlaybackTimeline` với thanh scrubber `4 dp`, chấm kéo tròn (`scrubberThumb`) và nhãn thời gian tách hai đầu trái/phải đồng bộ với `SampleAudioPlayer`.
- Thiết kế lại hàng điều khiển khi phát (`transport`) gồm `[Lặp] · [Nghe lại] · (Phát/Tạm dừng tròn 56dp) · [Dừng] · [Tốc độ 1 chạm]`, thu gọn hàng nhảy câu / lặp / tốc độ khi chưa phát thành pill chips; thêm icon `repeat` (`faRepeat`) và `rewind` (`faBackwardStep`) trong `Icon`.
- Bằng chứng: 6 suites / 20 tests Jest (`article-audio`, `MaterialAudio`, `SampleAudioScreen`, `OfflineTts`, `ReaderScreen`, `quick-listen`), `tsc --noEmit`, `eslint` (0 lỗi), `prettier --check` PASS. Native QA trên thiết bị: NOT RUN.

### 03/12/2026 · T15 · Mở thẳng màn Kết quả khi học xong hết thẻ Flashcard · PARTIAL
- Khi không còn thẻ sẵn sàng và không có thẻ chờ hẹn giờ (`!card && !state.waitingUntil`), `ReviewScreen` hiển thị thẳng card Kết quả phiên học với nút `Hoàn thành` (`finishAndExit`), `Học lại thẻ quên` (tự chốt `end` trước khi mở phiên mới) và `Hoàn tác` thẻ cuối nếu vừa thao tác; Back từ màn kết quả cũng tự chốt kết thúc phiên thay vì hỏi tạm dừng. Giữ nguyên bước chờ (`waitingUntil`) khi còn thẻ hẹn giờ lặp lại.
- Bằng chứng: 5 suites Jest PASS (`review-setup.test.tsx`, `ReaderScreen.test.tsx`, `DashboardBackupScreens.test.tsx`, `Review.test.ts`, `SmartFlashcards.test.ts`), `tsc --noEmit`, `eslint`, `prettier --check` PASS.

### 03/12/2026 · T15 · Nâng cấp hiệu ứng chuyển thẻ và nút học Flashcard · PARTIAL
- Nâng cấp `useReviewViewModel` + `ReviewScreen`: bỏ `overflow: 'hidden'` làm cắt góc khi lật/nghiêng thẻ; rút timing lật 3D (115ms mỗi nửa kèm `scale` nhẹ 1→0.96); đồng bộ lớp thẻ nền (`deckScale`/`deckLift`) trồi lên mượt khi thẻ trước trượt ra và vào vị trí bằng `Animated.spring` (Undo trượt ngược về giữa); tách `saving` khỏi phần animation để nút đánh giá không nháy mờ khi chuyển thẻ.
- Thiết kế lại dock nút dưới Flashcard: thanh trên 3 nút cân đối (`review.undo`, `review.reveal`/`review.flip` pill giữa, `review.hint.toggle` giữ spacer khi lật mặt sau); thanh đánh giá 1 hàng 4 thẻ (`Quên`, `Khó`, `Nhớ`, `Dễ`) nền `bg.surface`, vạch accent semantic 3dp phía trên và thêm tone `'warning'` trong `Text`.
- Bằng chứng: 5 suites Jest PASS (`review-setup.test.tsx`, `ReaderScreen.test.tsx`, `DashboardBackupScreens.test.tsx`, `Review.test.ts`, `SmartFlashcards.test.ts`), `tsc --noEmit`, `eslint`, `prettier --check`, `docs.mjs check`, `git diff --check` PASS. Ghi nhận `ReviewMistakeScreen.test.tsx` fail sẵn ở selector `vocabulary.review` cũ. Native QA trên thiết bị: NOT RUN.

### 03/12/2026 · T04/T06 · Sửa kiểm tra thay đổi chưa lưu (dirty) trong form Từ vựng và Dịch · PARTIAL
- Đổi `useVocabularyEditor` và `useTranslationEditor` sang so sánh giá trị hiện tại với snapshot ban đầu (giống `useMaterialEditor` và `useAnnotationSheet`) và bỏ qua thao tác no-op khi giá trị không đổi, tránh bật cảnh báo "Bỏ thay đổi chưa lưu?" khi form chưa sửa gì hoặc đã xóa về trạng thái gốc.
- Bằng chứng: `vocabulary-ui.test.tsx`, `ReaderScreen.test.tsx`, `LibraryScreen.test.tsx`, `tsc --noEmit`, `eslint` (0 lỗi), `prettier --check`, `docs.mjs check`, `git diff --check`: PASS. Ghi nhận sẵn lỗi baseline không thuộc phạm vi: `VocabularyScreen.test.tsx` (`vocabulary.statusFilter`) và `word-note.test.tsx`. Native QA trên thiết bị: NOT RUN.

### 03/12/2026 · T03 · Chia lô nhỏ, retry quota và thanh tiến độ khi dịch cả bài Reader · PARTIAL
- Tách `runArticleTranslation` / `chunkSegmentsForBatch` sang `src/presentation/screens/reader/translate-all.ts`: giảm kích thước mỗi lô từ 12 câu/2800 ký tự xuống 3 câu/900 ký tự để tránh chạm timeout 20s và giới hạn output của Gemini, đồng thời tự động retry có backoff khi gặp `quota` (429), `timeout` hoặc `unavailable`, giãn nhịp sau 3 lô đầu và fallback sang dịch từng câu khi một lô lỗi `invalidResponse`/`timeout`/`payloadTooLarge`.
- Thêm thanh tiến độ trực quan (`progressTrack`/`progressFill`) và `testID="reader.translation.progress"` trong `ReaderScreen` để cập nhật ngay khi từng câu được lưu vào SQLite.
- Bằng chứng: 7 suites / 34 tests Jest (`translate-all.test.ts`, `ReaderTranslateAll`, `ReaderScreen`, `GeminiSettings`, `AiService`, `quick-listen`, `article-audio`), `tsc --noEmit`, `eslint` (0 lỗi, 1 cảnh báo `no-void` có sẵn tại `reader/index.tsx#L475`), `prettier --check` PASS. Gemini API thật với bài >= 20 câu: NOT RUN trong sandbox offline.

### 03/12/2026 · T07 · Tinh gọn UI trình phát câu (SampleAudioPlayer) theo kiểu iOS · PARTIAL
- Thiết kế lại `SampleAudioPlayer` theo bố cục tinh gọn của iOS dùng semantic tokens của app: thanh scrubber tương tác có nút kéo (`sampleAudio.timeline`), thời gian tách trái/phải (`sampleAudio.elapsed`, `sampleAudio.duration`), nút Phát/Tạm dừng tròn làm tâm, nút Lặp câu và pill đổi tốc độ 1 chạm (`1× → 0.75× → 1.25×`); bỏ hai nút tua/về đầu và hàng nút tốc độ rời rạc.
- Bằng chứng: 8 suites / 22 tests Jest (`SampleAudioScreen`, `ReaderScreen`, `RecordingScreen`, `ListeningScreen`, `quick-listen`, `article-audio`, `OfflineTts`, `MaterialAudio`), `tsc --noEmit`, `eslint` (0 lỗi, 0 warning), `prettier --check` PASS. Lưu ý: `TranslationScreen.test.tsx` FAIL ở bước kiểm tra trước đó tại assertion `vocabulary_senses` (tồn tại sẵn từ migration 18, không thuộc phạm vi player). Native QA (kiểm tra hiển thị light/dark trên thiết bị): NOT RUN.

### 03/12/2026 · T03/T07 · Nghe câu một chạm và lặp cả bài trong Reader · PARTIAL
- Thêm nút nghe câu 1 chạm (`reader.audio.quick`) với `autoPlay` trong `SampleAudioPlayer` (fallback sang clip Gemini đã cache nếu cấu hình KittenTTS chưa có cache) và nút bật/tắt `Lặp cả bài` (`reader.audio.material.loop`) trong `MaterialAudio` / `playMaterial` (tự thoát an toàn nếu 0 đoạn có audio).
- Đã ghi chú phần nghe nền khi ẩn app (`UIBackgroundModes: audio`, Foreground Service Android, bỏ guard `AppState`) tại `app-docs/features/F05_LISTENING.md` để triển khai sau; không sửa native config trong lượt này.
- Bằng chứng: 7 suites / 21 tests Jest, `tsc --noEmit`, `eslint` (0 lỗi), `prettier --check` PASS. Native QA (nghe trên thiết bị / background): NOT RUN.

### 03/12/2026 · T04/T15 · Luồng học Flashcard từ Từ vựng và Tổng Flashcard · PARTIAL
- Trên `VocabularyScreen`, thay nút tĩnh bằng `VocabularyStudyBar` trong `ListHeaderComponent` hiển thị số thẻ đến hạn và tổng thẻ thật của scope đang chọn. Trên `ReviewScreen`, tách `StudySetup` luôn hiện `SegmentedControl` `Ôn theo lịch | Luyện tự do`, hiển thị tổng `từ · nghĩa` cho cả `Tổng Flashcard`, thêm CTA 1 chạm `Luyện tự do ngay` (`startPractice`) khi hết thẻ đến hạn nhưng vẫn còn thẻ trong kho, và hiển thị danh sách bộ thẻ theo bài học ngay dưới card cấu hình.
- Jest mục tiêu 10/10 suite (18/18 test: `review-setup.test.tsx`, `vocabulary-ui.test.tsx`, `library-ui.test.tsx`, `mistakes-ui.test.tsx`, `practice-ui.test.tsx`, `LibraryScreen.test.tsx`, `ReaderScreen.test.tsx`, `DashboardBackupScreens.test.tsx`, `Review.test.ts`, `SmartFlashcards.test.ts`), `tsc --noEmit`, `eslint` (`vocabulary`, `review`), `prettier --check` và `git diff --check`: PASS. Native QA trên thiết bị/simulator: NOT RUN.

### 03/12/2026 · T02/T04/T11/T12 · Tối ưu UI Thư viện, Từ vựng, Sổ lỗi sai và Luyện tập · PARTIAL
- Tách shared primitives `SearchBar` và `SegmentedControl`; đưa action chính lên `Header` ở tab Thư viện (`+`) và Từ vựng (`Sổ lỗi sai`, `+`); thay nút bấm rải rác/ghost button bằng thẻ bấm trực tiếp (`MaterialCard`, `VocabularyCard`, `MistakeCard`, `PracticeModeCard`) và bottom sheet menu `⋮` cho Thư viện.
- Jest mục tiêu 12/12 suite UI liên quan (`library-ui.test.tsx`, `vocabulary-ui.test.tsx`, `mistakes-ui.test.tsx`, `practice-ui.test.tsx`, `LibraryScreen.test.tsx`, `ReaderScreen.test.tsx`, `DashboardBackupScreens.test.tsx`, `RecordingScreen.test.tsx`, `ListeningScreen.test.tsx`, `ReaderTranslateAll.test.tsx`, `SampleAudioScreen.test.tsx`, `scroll-layout.test.tsx`), `tsc --noEmit`, `eslint` (các file chạm), `prettier --check` (các file chạm) và `git diff --check`: PASS. `LibraryDatabase.test.ts` fail assertion `user_version` 17 vs 18 do migration 18 mới trong workspace. Native QA trên thiết bị/simulator: NOT RUN.

### 03/12/2026 · T15 · Cập nhật Flashcard sau khi bổ sung nghĩa · PARTIAL
- Màn ôn tải lại số thẻ khi quay về từ chi tiết từ vựng. Ca kiểm thử Reader lưu từ chỉ có ghi chú, mở Flashcard của bài, bổ sung nghĩa từ danh sách từ, quay lại và bắt đầu ôn đúng thẻ. Ghi chú cá nhân vẫn là dữ liệu riêng với nghĩa dùng để tạo thẻ.
- Jest mục tiêu 14/14 ca trong 5 suite, `yarn typecheck` và `git diff --check`: PASS. Chưa chạy trên thiết bị.

### 03/12/2026 · T03/T04 · Ghi chú từ vựng và khoảng cách thanh cuộn · PARTIAL
- Sheet ghi chú một từ có checkbox mặc định bật để tạo hoặc cập nhật ghi chú cá nhân của mục từ và gắn đúng vị trí trong bài. Ghi chú Reader và thay đổi Từ vựng commit cùng transaction, giữ nghĩa và liên kết cũ. Công cụ câu mở trình chỉnh sửa ghi chú của từ đã lưu.
- Reader, Thư viện, Từ vựng và Lỗi sai cho danh sách cuộn tới mép vùng an toàn, giữ lề bằng padding trong nội dung. Rà wrapper cuộn, popup, sheet, ôn tập và danh sách chọn từ. Thêm đệm dưới danh sách từ cuộn ngang và đệm cuối nội dung trong danh sách chọn bộ thẻ.
- Jest mục tiêu 32/32 ca trong 10 suite, `yarn typecheck` và `git diff --check`: PASS. Chưa kiểm tra vị trí thanh cuộn trên thiết bị.

### 03/12/2026 · T03/T07 · Trình phát và ghi chú trong Reader · PARTIAL
- Gắn trình phát ở chân Reader và đưa các thao tác Chọn chữ, Công cụ câu vào thanh này khi nghe cả bài. Giữ thanh tua và vị trí khi đổi câu, bỏ phần lặp lại nội dung câu trong player và giữ kích thước của hàng đọc khi đổi màu câu hiện tại. Khi chưa có lựa chọn nguồn, ưu tiên KittenTTS nếu tìm được file đã lưu cho câu hiện tại.
- Reader hiển thị nghĩa từ vựng trên đúng vị trí có liên kết, cạnh ghi chú đã lưu. Cập nhật vị trí đang đọc trên bản document hiện tại để tránh che thay đổi ghi chú đồng thời. Không có migration hay chỉnh dữ liệu bài.
- Jest mục tiêu 25/25 ca trong 5 suite, `yarn typecheck` và `git diff --check`: PASS. `yarn lint`: 0 lỗi, 104 cảnh báo. Chưa kiểm tra bố cục và chuyển câu trên thiết bị.

### 03/12/2026 · T14 · Sửa lưu model ở lần cài đầu · PARTIAL
- Lần cài đầu chỉ chuyển model cũ sang cache khôi phục nếu có file hợp lệ và chỉ dọn cache legacy nếu thư mục tồn tại. Test hồi quy tái hiện `offlineDownloadFailed` trước khi sửa và PASS sau khi sửa.
- `yarn test --runInBand --no-watchman __tests__/KittenTtsProvider.test.ts`: 4/4 PASS. Typecheck và format hai file thay đổi PASS. Jest toàn bộ: 153/157 ca PASS, 4 lỗi baseline trong `App.test.tsx`.
- Một lần thử với file Nano INT8 thật đã tải và cache QA trên iPhone 17 Pro Simulator cài thành công, mở lại provider và tạo WAV. Lần lặp sau chờ ở bước tạo phiên ONNX. Đã gỡ mã thử tạm. Chưa xác minh lại từ UI hoặc trên thiết bị thật.

### 03/12/2026 · T14 · Khởi tạo model trên iOS · PARTIAL
- Log simulator ghi nhận `OrtApi is not initialized` ở bản dùng bridge proxy. Bản vá Yarn của ONNX Runtime React Native 1.24.3 chuyển iOS sang `RCTTurboModuleWithJSIBindings` và đăng ký bằng `TurboModuleRegistry`, giữ phần xử lý dev reload của SDK.
- `yarn ios --no-packager --verbose`: build Debug và mở app PASS trên iPhone 17 Pro Simulator, iOS 26.5. Smoke với đúng SDK và cache riêng đã tải Nano INT8, mở ONNX và phonemizer từ file local, tạo WAV 24 kHz dài 115.244 byte. Đã gỡ mã smoke tạm. Chưa xác minh luồng thay thế/khôi phục qua UI, phát WAV hoặc thiết bị thật.
- `yarn install --immutable`, `yarn typecheck`, Metro bundle và `git diff --check`: PASS. Jest vẫn 149/156 ca PASS, lint hoàn tất với 105 cảnh báo và format vẫn báo `SampleAudio.test.ts`, như lần kiểm tra trước.

### 03/12/2026 · T14 · Sửa Pods và build ONNX iOS · PARTIAL
- Cố định `onnxruntime-c` 1.30.0 từ NuGet chính thức của Microsoft qua HTTPS với SHA-256 vì host pod gốc trả lỗi TLS hostname. Yarn áp dụng cùng bản vá iOS cho dependency trực tiếp và KittenTTS để `onnxruntime-react-native` 1.24.3 dùng runtime của bridge proxy trên RN 0.88.1. CocoaPods cập nhật lockfile, cấu hình tích hợp và privacy manifest.
- `yarn install --immutable`, `cd ios && pod install --deployment`, `yarn typecheck` và `git diff --check`: PASS. `yarn lint` hoàn tất với 105 cảnh báo. `yarn ios --no-packager --verbose`: build Debug và mở app PASS trên iPhone 17 Pro Simulator, iOS 26.5 và Xcode 26.5.
- `yarn test --runInBand --no-watchman`: 149/156 ca PASS, 7 FAIL trong `App` và `KittenTtsProvider`, trùng kết quả ở commit nền `e0e84af`. `yarn format:check` còn báo `SampleAudio.test.ts` ở cả hai snapshot. Suy luận KittenTTS và thiết bị thật chưa xác minh.

### 03/12/2026 · Thử Gemini một lượt và cắt WAV · PARTIAL
- Reader có thao tác thử riêng cho bài 2–8 câu và tối đa 480 ký tự. Cắt theo khoảng nghỉ dài, giữ nguyên PCM, từ chối mốc thiếu/thừa. Playlist thử lưu tách với audio dùng để luyện tập.
- `yarn typecheck` và `git diff --check`: PASS. Jest mục tiêu: 13/13 ca trong 4 suite, gồm đường vào Reader, một request Gemini giả lập, phát từng clip và ca thiếu/thừa khoảng nghỉ. Gemini thật, thiết bị, build và Pods: NOT RUN.

### 03/12/2026 · Gemini TTS và hạn mức · PARTIAL
- Phát cả bài hiện số lượt gọi Gemini tối đa. Sau HTTP 429, giữ cache và tiếp tục từ đúng đoạn bị chặn khi người dùng thử lại. Bổ sung ca hồi quy cho payload gộp và nhánh tiếp tục.
- `yarn typecheck` và `git diff --check`: PASS. Gemini thật, Jest, native build và Pods: NOT RUN.

### 03/12/2026 · Trình phát audio cả bài · PARTIAL
- Gemini và KittenTTS dùng chung trình phát trong Reader với tạm dừng, nghe lại, tua và nhảy theo số câu. Reader theo câu KittenTTS hoặc đầu đoạn Gemini. Khi nhảy vào giữa đoạn Gemini, chỉ phát cache bắt đầu đúng câu; cần thao tác tạo nếu thiếu.
- Thêm test hồi quy cho nguồn phát khi tua và nhảy câu, tái sử dụng cache và kiểm tra consent. `yarn typecheck` và `git diff --check`: PASS. Jest, native build và Pods: NOT RUN.

### 03/12/2026 · Reader chọn nguồn audio · PARTIAL
- Chọn cách nghe có nguồn Gemini và KittenTTS cho Nghe câu/Nghe cả bài. KittenTTS thiếu model mở phần thiết lập; test hồi quy bao phủ giữ lựa chọn trong phiên, nhánh thiếu model và mở audio offline của bài.
- Jest, typecheck, lint, native build và Pods: NOT RUN.

### 03/12/2026 · Reader và Gemini audio · PARTIAL
- Reader tách Nghe câu và Nghe cả bài. Gemini tạo theo đoạn ở chế độ nghe cả bài. Cài đặt và bộ chọn giọng câu có nghe thử Kore/Puck/Aoede với cùng câu mẫu và cache theo giọng.
- Thêm ca hồi quy cho chọn chế độ, gộp đoạn, cache theo câu và replay mẫu giọng. Jest, typecheck, lint, build và Pods: NOT RUN theo phạm vi hiện tại.

### 03/12/2026 · T14/T15 · PARTIAL
- T14 tải model vào vùng tạm, khởi tạo kiểm tra rồi mới thay thế bản cũ, có đường khôi phục nếu gián đoạn khi đổi thư mục. T15 lấy preview từ cùng scheduler và quy tắc fallback khi lưu rating. Đã bổ sung ca regression cho hai thay đổi.
- Jest, typecheck, lint, build và native smoke: NOT RUN cho snapshot sau thay đổi. Hoãn kiểm thử, build và cập nhật Pods theo yêu cầu. Giới hạn WAV 3 MiB còn cần kiểm chứng với ca câu rất dài của AC-10.

### Mẫu — chưa phải kết quả kiểm thử
- Ngày / Task / AC / Status:
- Snapshot code (commit nền + diff/ID kiểm chứng), phạm vi gate, loại bằng chứng và giới hạn:
- File chính, migration/version, quyết định/sai khác đã duyệt:
- Lệnh thật và PASS/FAIL/NOT RUN/N/A; số test; môi trường/thiết bị/OS/ảnh:
- Baseline fail / lỗi mới / blocker / waiver:
- Findings/lỗi: ID, mức độ, tái hiện, tác động, trạng thái, retest, quyết định/waiver nếu có:
- Review độc lập (chỉ khi yêu cầu): session, số vòng, snapshot, kết quả, findings còn mở; không ghi approval giả.
- Task tiếp theo không bị chặn:

Không điền mẫu bằng số liệu giả. Lượt tổng hợp docs chỉ chỉnh tài liệu; không đổi code/migration, không chạy test ứng dụng.

## Review đặc tả
Spec review, implementation và quyền phát hành là ba khái niệm riêng. AI có thể ghi DONE khi AC/gate bắt buộc đã đạt, không tự ghi APPROVED/waiver/release approval. `DRAFT`, `NEEDS_DECISION`, `READY_FOR_REVIEW`, `APPROVED` được ghi ở cột spec review; `LEGACY` chỉ đặc tả định dạng cũ, không xác nhận approval mới. Không ghi trạng thái này trong feature metadata.
APPROVED cần nguồn xác nhận thật và phiên bản đặc tả hoặc snapshot xác định được (commit/diff/hash nếu cần). Đổi contract sau duyệt đầu tiên đưa về READY_FOR_REVIEW/NEEDS_DECISION, không dùng approval của bản cũ cho delta mới.

| Task | Spec version / hash | Quyết định / phạm vi | Nguồn xác nhận / ngày |
|---|---|---|---|
| T16 | 0.1.0 (phạm vi, không phải phê duyệt toàn spec) | Phát cached prefix rồi dừng; Gemini theo đoạn nếu thiếu timing; thanh tua toàn timeline khả dụng; nội dung khóa mặc định ẩn/opt-in; Live Activity chỉ mở Reader; không thêm tính năng | Chủ dự án chọn sáu quyết định trong chat GStudy, 04/12/2026 |
| T16 | 0.3.0 (policy privacy, không phải phê duyệt toàn spec) | Live Activity mặc định bật nếu iOS hỗ trợ/cho phép; restore success giữ Live Activity local/reset lock-content=false; restore fail giữ persisted preference nhưng effective deny đến xác nhận; cold start xác nhận lại, accessory lease tối đa 15 phút | Chủ dự án chốt bốn lựa chọn trong chat GStudy, 04/12/2026 |

Bảng này là lịch sử xác nhận phạm vi, không phải bảng task status thứ hai. Các quyết định trên không cấp quyền sửa code, signing/capability, không đồng nghĩa APPROVED toàn spec.

## Lịch sử DOCS-004 — kết quả gói trước (không phải gate hiện tại)
Phạm vi: tài liệu, template, generator/checker và tests cho công cụ docs. Không sửa source app, dependency, DB migration hoặc kết quả task sản phẩm. Kết quả dưới đây thuộc gói trước; không thay native/AI/QA baseline.

### Kết quả DOCS-004 ngày 03/12/2026
Status: DONE trong phạm vi tài liệu/công cụ docs; không thay status feature sản phẩm. Môi trường: Node.js v22.16.0, Linux container.

| Gate / lệnh đã chạy từ root gói | Kết quả | Phạm vi |
|---|---|---|
| `node --check scripts/docs.mjs` | PASS | Cú pháp CLI |
| `node --check scripts/docs.test.mjs` | PASS | Cú pháp test công cụ |
| `node scripts/docs.mjs check --all --ready` | PASS | Schema 2 của ví dụ, hash legacy/reference, file links local; không approval nghiệp vụ |
| `node --test scripts/docs.test.mjs` | PASS: 20/20 | Generator, schema, coverage, ownership, dependency, path safety, legacy và read-only |
| Source app / React Native / SDK / DB migration | NOT RUN | Không thuộc bản nâng docs này |

Bằng chứng phần mềm cũ vẫn là snapshot lịch sử, không được đổi FAIL/NOT RUN thành PASS vì công cụ docs đã đạt.

## DOCS-005 — tinh gọn Base (03/12/2026)
- DONE trong phạm vi tài liệu và công cụ docs, không phải phê duyệt feature hay release. Gộp quy trình/mẫu thành FEATURE_SPECIFICATION, format 3 có 8 mục; metadata legacy tại file owner, không khóa hash.
- Node.js 22.16.0: `node --check scripts/docs.mjs`, `node --check scripts/docs.test.mjs` PASS; `node --test scripts/docs.test.mjs` PASS 23/23, gồm regression UI thiếu actions/component, dependency subtask, UNVERIFIED, blocker, AC và ownership. `node scripts/docs.mjs check --all --ready` PASS kiểm tra cơ học; legacy/reference không được xác nhận format 3.
- Không chạy source app, native build, SDK, migration hoặc service thật. Các gate ứng dụng và trạng thái cũ không đổi.
- T14/T15 chỉ chỉnh contract logic timestamp/owner/migration, activation, ghi rõ SDK chưa xác minh và điểm cần quyết định; giữ 26/45 AC. Không phê duyệt mới hay cấp số migration. Các feature cũ khác giữ nội dung, chỉ thêm marker ownership/reference.

## T04/T15 — Note Reader và danh sách học từ vựng (03/12/2026)

- Note một từ trong Reader được lưu thành nghĩa của sense để tạo flashcard; câu nguồn đã xác thực được dùng làm ví dụ. Migration 18 backfill note cũ có occurrence nhưng chưa có nghĩa. Sửa lại note cập nhật sense tương ứng. Danh sách Vocabulary hỗ trợ lọc theo bài/toàn bộ và có CTA mở Review với phạm vi bài đang chọn.
- `yarn typecheck`, `git diff --check`, Prettier cho các file code thay đổi: PASS. Automated behavior tests và native UI QA: NOT RUN.


## 04/12/2026 · Audit docs và SPEC T16

- Phạm vi: bộ tài liệu nguồn Base 5.3.0 + ghi chú `ios-background-audio-widgets.md` + sáu lựa chọn chủ dự án; dựng lại cây docs từ các file được cung cấp (không có checkout source). Thêm một owner T16 format 3, spec 0.1.0, 11 subtask, 36 AC; SPECIFIED/READY_FOR_REVIEW. Không đổi BASE.json, AGENTS, rules/project, script docs hoặc ownership/migration đã có; không đưa ghi chú tạm vào feature tree để tránh hai nguồn requirement. Scope đã xác nhận trong bảng Review đặc tả, không tự APPROVED.
- Disposition audit: AUD-01/02 giải quyết ở F05/T16 bằng exception activation và mapping range/part; AUD-03/04 ở F07/T15/F08/T16 bằng active scheduler và đơn vị count; AUD-05 đồng bộ ghi nhận lịch sử F02/F04, còn cần verify source; AUD-06 sửa ví dụ tốc độ T14 theo F05; AUD-07 xử lý mapping SwiftUI riêng trong T16, không thay theme rules; AUD-08 tách gate T14 smoke và FSRS T15; AUD-09 deferred suggestion (không mở rộng checker; kiểm tra ownership/status T16 thủ công). Bổ sung liên kết F06 và release gate T13. Đây là xử lý tài liệu, không xác nhận defect đã sửa trong app.
- Gate tài liệu trong Linux container, Node.js v22.16.0: `node --check scripts/docs.mjs`, `node --check scripts/docs.test.mjs`, `node scripts/docs.mjs check --ready --file app-docs/features/T16_IOS_BACKGROUND_AUDIO_WIDGETS.md`, `node scripts/docs.mjs check --all --ready` PASS cơ học (T16 STRUCTURE_READY; 14 LEGACY, 1 REFERENCE); `node --test scripts/docs.test.mjs` PASS 23/23. Self-review checklist format 3, scope, AC mapping, owner/dependency, race/privacy/migration/fallback; không phải independent review hoặc approval nghiệp vụ. Mọi kết quả app cũ vẫn thuộc snapshot lịch sử.
- Gate source app/Jest/typecheck/lint/Codegen/native build/thiết bị/Apple signing/Gemini: NOT RUN trong lượt SPEC, không có source/manifest/native environment. Các quyết định chi tiết cần review tại T16 mục 8; chưa phê duyệt entitlement/signing, chưa cấp số migration. T16.01 kiểm tra capability thực tế trước code; không tự chuyển task.


## 04/12/2026 · T16 v0.2.0 — xử lý review Codex (SPEC)

- Input: review Codex do chủ dự án cung cấp cho v0.1.0. Codex báo checker T16 và toàn cây PASS, nhưng `node --test` 0/23 vì fixture trỏ `app-docs/app-docs/BASE.json`; source/build/signing không chạy trong lượt đó. Đây là báo cáo từ người dùng, không phải independent review do lượt sửa này thực thi. Không có checkout app để xác minh repo Reader hoặc layout script bên Codex.
- T16 vẫn SPECIFIED / READY_FOR_REVIEW; 8 mục format 3, 13 subtask, 39 AC; giữ ID T16.01–11 và AC-01–36, thêm T16.12/13 và AC-37–39. Sáu quyết định phạm vi 04/12 giữ nguyên, chưa phê duyệt contract mới. Không sửa rules/BASE, code app, dependency, native config hoặc migration thật.

| Finding Codex v0.1.0 | Disposition lượt SPEC v0.2.0 | Cần xác minh tiếp |
|---|---|---|
| 01 High — khảo sát gán build extension, D phụ thuộc C | fixed-pending-retest: AC-37 cho khảo sát; T16.12/AC-38 shared target; T16.10 không phụ thuộc C; T16.13/AC-39 gate D riêng, T16.11 gate C riêng | Codex review graph và actual build theo nhánh sau cấp quyền |
| 02 High — tắt privacy lỗi ghi/publish/restart/restore | fixed-pending-retest ở spec: effective gate, epoch, durable deny, pending/error, restart/restore, AC-29/36; giới hạn khi mọi storage write fail/OS cache đã nêu | Chủ dự án chốt default Live Activity on, device-local/restore success giữ live reset lock, rollback giữ persisted nhưng effective deny, cold-launch re-confirm và lease accessory 15 phút; sau đó native/store race QA |
| 03 High — checkpoint base revision cố định | fixed-pending-retest ở spec: expected revision + last sequence + progress cùng transaction, receipt/fence, manual invalidation kể cả no-op, AC-33 nhiều lần background/foreground và crash | Kiểm repository/migration/transaction thật; không coi receipt schema đã có |
| 04 Medium — link thiếu version | fixed-pending-retest ở spec: versioned Reader URL có version/profile, ID-only semantics tách rõ, AC-26/27 cold start và stale version | Parser/route/source và actual widget/Activity tap sau triển khai |
| Harness — fixture path | Bản sửa được báo PASS trong hai layout mô phỏng của gói Linux; có thêm regression root discovery | Đối chiếu lại trên checkout GStudy tại nhật ký v0.3.1 bên dưới |

- Gate tài liệu Node.js v22.16.0/Linux: `node --check scripts/docs.mjs`, `node --check scripts/docs.test.mjs`, `node scripts/docs.mjs check --ready --file app-docs/features/T16_IOS_BACKGROUND_AUDIO_WIDGETS.md`, `node scripts/docs.mjs check --all --ready`: PASS cơ học (T16 STRUCTURE_READY). `node --test scripts/docs.test.mjs`: PASS 24/24; copy hai scripts vào `app-docs/scripts/` trong bản kiểm tra tạm rồi `node --test app-docs/scripts/docs.test.mjs`: PASS 24/24, sau đó xóa bản copy. Regression thêm root discovery hai layout và missing root. Không phải app/native test hay approval. Gói vẫn dùng `scripts/` ở root.
- Source app/Jest/Codegen/build/physical device/signing/App Group: NOT RUN. Independent re-review v0.2.0: NOT RUN. Không tự đổi các finding thành verified nghiệp vụ; chờ Codex review lại spec và chủ dự án quyết định privacy, sau đó khảo sát T16.01 theo phạm vi được cấp quyền.


## 04/12/2026 · T16 v0.3.0 — chốt privacy (SPEC)

- Input: chủ dự án chọn đủ bốn policy privacy sau review Codex v0.1.0 và bản sửa v0.2.0. Quyết định ghi tại bảng Review đặc tả và T16 mục 8, giữ sáu quyết định phạm vi cũ. Finding 02 không còn chờ lựa chọn policy; cả 4 findings vẫn fixed-pending-retest, chưa có independent re-review.
- Delta: BR-06/08, S17, AppSettings device-local, privacy gate/lease, restore/recovery, AC-28/29/36 được đồng bộ. Giữ 13 subtask, 39 AC, mọi ID/dependency hiện có, không đổi BASE/rules/script hoặc feature khác. Chi tiết thực hiện: chỉ cấp/gia hạn accessory lease khi host foreground active có grant hợp lệ, timeline summary tại expiry, không gia hạn nền; cold start không tự cấp grant, warm foreground cùng process không bắt xác nhận lại nếu grant còn hiệu lực. Không bảo đảm OS xóa cached render sau đúng 15 phút; toàn bộ storage fail vẫn là giới hạn đã nêu. Các chi tiết kỹ thuật cần source/spike xác minh.
- T16 vẫn SPECIFIED / READY_FOR_REVIEW. Chốt policy không phải approval toàn spec hay cấp quyền code/capability/signing; T16.01 khảo sát read-only theo quyền riêng. App source/Jest/typecheck/native build/physical QA/signing/App Group: NOT RUN trong lượt SPEC.
- Gate tài liệu Node.js v22.16.0/Linux: syntax check hai script, checker riêng T16 và toàn cây `--ready` PASS (T16 STRUCTURE_READY); `node --test scripts/docs.test.mjs` PASS 24/24; bản copy tạm tại `app-docs/scripts/` PASS 24/24, đã bỏ bản copy. Self-review 8 mục, 13 subtask, 39 AC, policy và status; không phải business approval hay app QA.


## 04/12/2026 · T16 v0.3.1 — cập nhật sau re-review (SPEC)

- Re-review v0.3.0 xác nhận bốn finding v0.1.0 đã được xử lý ở mức đặc tả. v0.3.1 bổ sung quy tắc không kéo dài accessory lease khi chỉnh lùi giờ, ca kiểm thử AC-29 và hai kịch bản E12/E13 cho bản release có cả Live Activity và Study Widgets. T16 vẫn SPECIFIED / READY_FOR_REVIEW. Nguồn thời gian xuyên tiến trình cần xác minh ở T16.01.
- Gate trên checkout GStudy ở lượt SPEC (macOS, Node.js v22.14.0): `node app-docs/scripts/docs.mjs check --ready --file app-docs/features/T16_IOS_BACKGROUND_AUDIO_WIDGETS.md`, `node app-docs/scripts/docs.mjs check --all --ready` và `git diff --check` PASS. Trước khi sửa harness, `node --test app-docs/scripts/docs.test.mjs` FAIL (0/23 PASS) vì fixture tìm `app-docs/app-docs/BASE.json`. PASS 24/24 ở mục v0.3.0 thuộc gói Linux.
- E12/E13, app Jest, typecheck, native build, iPhone vật lý và signing: NOT RUN. Đây là thay đổi tài liệu.
- Sau khi sửa harness trên checkout GStudy (macOS, Node.js v22.14.0), `node --test app-docs/scripts/docs.test.mjs` PASS 24/24 ở root và chạy bằng đường dẫn tuyệt đối từ `/private/tmp` cũng PASS 24/24. Ca hồi quy bao phủ hai vị trí script `scripts/` và `app-docs/scripts/` cùng cách báo thiếu fixture. `node --check app-docs/scripts/docs.test.mjs`, checker toàn cây `--ready` và `git diff --check` PASS. Phạm vi sửa là test harness công cụ docs.


## 04/12/2026 · T16 · Giữ phiên Nghe cả bài khi iOS xuống nền

- Bật Background Audio theo quyền đã cấp. Reader giữ session của MaterialAudio, giữ WAV đang phát ở native, đợi foreground để đọc lại snapshot và chuyển WAV nếu clip trước đã hết. AppState vẫn hủy lượt tạo audio đang chạy. Rời Reader hoặc dừng chủ động vẫn giải phóng session. Android, nghe từng câu, thử nghiệm Gemini và ghi âm vẫn theo luồng cũ.
- Baseline khảo sát: React Native 0.88.1, React Navigation 7.5.2, Xcode 16.2 / SDK iOS 18.2, scheme GStudy, host iOS 15.1 và simulator iPhone 15 Pro iOS 17.5. DI dùng lịch legacy-srs. Reader và Material repository ghi ReadingProgress riêng, restore chèn lại từ backup; chưa triển khai receipt. Chưa xác minh nguồn thời gian xuyên tiến trình cho accessory.
- Jest mục tiêu `yarn test --runInBand --no-watchman --no-cache --runTestsByPath` cho Reader, MaterialAudio, nghe câu, ghi âm và OfflineTTS: PASS 7 suites / 22 ca. Flow Reader kiểm tra qua inactive/background/active giữ control và cùng session; test domain kiểm tra chờ foreground rồi phát tiếp. `yarn typecheck`, ESLint file đổi (0 lỗi, 5 warning đã đối chiếu với HEAD), Prettier file đổi, `plutil -lint ios/GStudy/Info.plist` và `git diff --check`: PASS.
- Build native, spike nhiều WAV, thử khóa màn hình trên thiết bị và signing: NOT RUN. Thay đổi giữ phiên hiện tại chỉ là một phần T16; AC-01 và nghiệm thu thiết bị vẫn chưa đạt bằng chứng.


## 04/12/2026 · T07 · Tua liên tiếp và khoảng nghỉ khi lặp cả bài

- Reader và Dictation dùng chung trình nghe từng câu. Lệnh tua liên tiếp xử lý theo thứ tự dựa trên vị trí native trả về sau mỗi lệnh, mỗi bước 5 giây và giới hạn theo thời lượng. Lặp cả bài chờ 5 giây giữa hai lượt; Stop hủy khoảng chờ.
- Jest mục tiêu chạy bằng `yarn test --runInBand --no-watchman --no-cache --runTestsByPath` cho SampleAudioScreen, MaterialAudio, hai ca Reader audio và OfflineTTS: PASS 5 suites / 19 ca. Bao phủ tua liên tiếp tới/lùi, chạm đầu timeline, đủ 5 giây trước vòng mới và Stop khi đang chờ. Typecheck, ESLint và Prettier phạm vi sửa, `git diff --check`: PASS. Build/native: NOT RUN.


## 04/12/2026 · T03/T07 · Ổn định giao diện Reader khi nghe cả bài và chuyển câu

- S04 chừa khoảng cách dưới Câu X/Y khi mở dock. Hàng trạng thái của dock giữ bố cục khi đổi giữa chuẩn bị đoạn, phát và tạm dừng. Giữ thanh tua và vị trí trong lúc nạp WAV kế.
- Dùng một yêu cầu cuộn sau khi câu mới được chọn; hủy frame/retry cũ và giữ phục hồi cho hàng chưa đo. Nền câu hiện tại hiện dần 160 ms, không đổi kích thước hàng. Giảm chuyển động áp dụng cho cuộn và nền câu.
- Jest mục tiêu với `yarn test --runInBand --no-watchman --no-cache --runTestsByPath` cho ReaderScreen, hai ca Reader audio, SampleAudioScreen, MaterialAudio và OfflineTTS: PASS 6 suites / 22 ca. Luồng Trước/Sau kiểm tra một lần cuộn và chế độ Giảm chuyển động; ca tạo audio xác minh giữ cùng hàng trạng thái và timeline. Typecheck, ESLint phạm vi sửa (0 lỗi, 1 warning có sẵn), Prettier, checker docs và `git diff --check`: PASS. Build và kiểm tra hình ảnh/chuyển động trên thiết bị: NOT RUN.


## 04/12/2026 · T03/T04 · Ghi chú từ ngay trong Reader

- Thêm nhãn Ghi chú từ vào Reader và lối mở trực tiếp từ Công cụ câu. Bảng điền nghĩa/màu của đúng khoảng đã lưu và đặt trường ghi chú ngay sau vùng chọn từ. Bản nháp giữ theo khoảng UTF-16 khi đổi lựa chọn. Lưu cập nhật bản ghi cũ theo revision.
- Ghi chú cá nhân được ưu tiên ở đúng vị trí từ. Reader tự ẩn bản dịch AI của câu có ghi chú một từ; người dùng vẫn có thể hiện lại từ Công cụ câu. Sửa ghi chú gắn Từ vựng cập nhật đúng nghĩa theo occurrence, bảo toàn nghĩa liên kết ở vị trí khác. Không đổi schema hoặc migration.
- `yarn test --runInBand --no-watchman --no-cache --runTestsByPath` cho word-note, article-audio, TranslationScreen, ReaderScreen và quick-listen: PASS 5 suites / 17 ca. VocabularyScreen luồng “lưu từ lặp từ Reader” PASS trên snapshot cuối. Lượt chạy cả VocabularyScreen còn tái hiện lỗi baseline vocabulary.statusFilter đã ghi trước. Kiểm tra hai occurrence trùng chữ, điền trước và lưu không nhân bản, ưu tiên ghi chú trước nghĩa/bản dịch AI, mở lại bản dịch. Typecheck, ESLint phạm vi sửa (0 lỗi, 1 warning có sẵn), Prettier, checker docs và `git diff --check`: PASS. Native QA và build: NOT RUN.

### 04/12/2026 · T16 & UI/Audio Fixes · Phát nền đa WAV, Live Activity, Study Widgets & Sửa lỗi UI/Audio · PARTIAL
- **Phát nền iOS & sửa lỗi Audio/UI**: Nâng cấp `GStudyMedia.mm` dùng `AVQueuePlayer` + lookahead WAV + `MPNowPlayingInfoCenter` + `MPRemoteCommandCenter` (hỗ trợ phát liên tục nhiều câu khi khóa màn hình/nền, play/pause/next/prev/seek/rate/loop 5s); sửa nhấp nháy UI `Đang tạo câu` (`OfflineLessonAudioScreen`), nhấp nháy nút Play/Pause & cắt chữ câu dài (`MaterialAudio`), căn dock `Nghe cả bài` sát đáy/2 cạnh và áp dụng ngay nguồn đọc khi bấm `X` (`ReaderScreen`/`ReaderAudioOptions`), chống tràn nhãn biểu đồ Ebbinghaus (`ForgettingCurveChart`) và căn giữa dọc `TextInput` đơn dòng (`Input`/`SearchBar`).
- **Live Activity, Study Widgets, S17 & Deep Link**: Bổ sung `StudyWidgetTypes.swift`, `GStudyWidgetBridge.swift`, `GStudyWidgetExtension` (`ReviewWidget`, `ContinueReadingWidget`, `VocabularyWidget` + `StudyLiveActivityWidget`, target Xcode đã gắn trong `project.pbxproj` không kèm `CODE_SIGN_ENTITLEMENTS`), `Info.plist` (`NSSupportsLiveActivities`, `gstudy://`), projection 48h `study-widget-snapshot.json` (gộp slot 5 phút, reset nửa đêm local, trần 600 mục / 512 KiB, lease monotonic 15 phút), hàng rào privacy tách SQLite `app_settings` (`UserDefaults` + `study-widget-privacy.json`), màn S17 `WidgetSettings` trong Settings, hook restore success/failure và `useStudyDeepLinkAndWidgets`.
- **Bằng chứng & Giới hạn**: Codegen iOS, `plutil -lint`, `clang++ -fsyntax-only ios/GStudy/GStudyMedia.mm` (0 lỗi, 0 cảnh báo), `swiftc -typecheck` (app target & `-application-extension` target 0 lỗi, 0 cảnh báo), `tsc --noEmit`, `eslint` (0 lỗi), Prettier, `node app-docs/scripts/docs.mjs check --all --ready`, `git diff --check`, và Jest 14 suites / 47 tests (`StudyWidget`, `widget-settings`, `deep-link`, `MaterialQueue`, `MaterialAudio`, `OfflineTts`, `offline-lesson-audio`, `article-audio`, `quick-listen`, `ReaderScreen`, `SampleAudioScreen`, `DashboardBackupScreens`, `forgetting-curve-chart`, `input`) PASS. Lưu ý: `App.test.tsx` vẫn fail pre-existing ở mock thiếu `localApp.offlineTts` (lỗi `localApp.widgets` đã được dọn sạch). Chưa bật capability App Group `group.com.danik.gstudy` (cần người dùng accept trong Xcode) và chưa QA thiết bị thật (`NOT RUN`).

## 04/12/2026 · T16 · Sửa build Debug iOS Simulator

- Build đã tái hiện lỗi thiếu khai báo lớp cha của `SceneDelegate` khi Objective-C++ đọc `GStudy-Swift.h`. Sau khi sửa import, linker báo thiếu symbol của CoreMedia và MediaPlayer. App target `GStudy` hiện link trực tiếp hai framework và `GStudyMedia.mm` dùng khai báo bridge do Swift sinh.
- Xcode 26.5: `xcodebuild -workspace ios/GStudy.xcworkspace -scheme GStudy -configuration Debug -destination 'platform=iOS Simulator,id=E4B831A4-5DCB-445B-B518-9D15F73C319E' -quiet build` PASS. `xcrun simctl install` và `xcrun simctl launch` PASS trên iPhone 17 Pro iOS 26.5. Đã thấy Reader hiển thị và xác nhận app bundle có `GStudyWidgetExtension.appex`.
- `yarn typecheck`, Jest mục tiêu `StudyWidget`, `MaterialQueue`, `MaterialAudio`, `deep-link` (4 suites / 24 ca), `plutil -lint` cấu hình iOS, checker docs và `git diff --check` PASS. Build còn cảnh báo deprecation trong header React Native và các cảnh báo Xcode. Release, audio nền, chức năng Widget/Live Activity, thiết bị thật: NOT RUN. ENG-M01/M02 N/A vì không sửa cấu trúc hoặc hành vi UI. ENG-M03/M04 được kiểm tra qua comment lý do import, build thật và smoke trên simulator.

## 04/12/2026 · T16 · App Group cho dữ liệu Study Widgets

- Thêm entitlement `group.com.danik.gstudy` cho `GStudy` và `GStudyWidgetExtension` ở Debug và Release theo quyền đã cấp trong chat. Dùng cùng ID với `StudyWidgetSnapshotStore`. Không đổi Team hay bundle ID.
- Xcode 26.5, `xcodebuild -workspace ios/GStudy.xcworkspace -scheme GStudy -configuration Debug -destination 'platform=iOS Simulator,id=E4B831A4-5DCB-445B-B518-9D15F73C319E' -quiet build`: PASS. Xác nhận nhóm có trong hai entitlement `*-Simulated.xcent`. Cài và mở trên iPhone 17 Pro iOS 26.5 PASS. `simctl get_app_container` xác nhận app có vùng dùng chung, app ghi `study-widget-snapshot.json` hợp lệ và chưa hết hạn với timeline ôn tập, tiến độ đọc và timeline từ vựng. Không trích nội dung học từ snapshot.
- `plutil -lint` project và hai entitlement, `yarn typecheck`, Jest `StudyWidget`, `deep-link`, `widget-settings` (3 suites / 12 ca), checker docs và `git diff --check`: PASS. Release, đăng ký group/provisioning trên Apple Developer, iPhone thật và Live Activity: NOT RUN. Chưa xác nhận nội dung cả ba widget trên Home Screen. ENG-M01/M02/M03 N/A vì thay đổi cấu hình capability. ENG-M04 được kiểm tra qua build, entitlement và lần ghi snapshot thật trên simulator.

## 04/12/2026 · T03 · Chọn từ và cụm liền nhau trong Reader

- O01 dùng một hàng chọn cho từ đơn và cụm. ViewModel giữ tập offset của các từ được chạm và dẫn xuất khoảng UTF-16 từ câu gốc. Khi có khoảng trống, giữ trạng thái từng từ và khóa lưu, tô màu, giải nghĩa và thêm từ vựng. **Chọn cả câu** là thao tác riêng, bấm lại để bỏ chọn. Bản nháp vẫn gắn với đúng khoảng.
- F02-A1, F02-A2, F02-A3: `yarn test --runInBand --no-watchman --no-cache --runTestsByPath` cho ReaderScreen, word-note, article-audio và TranslationScreen PASS 4 suites / 18 ca. Kiểm tra chọn từ lặp, bật/tắt từng từ, cụm hai hoặc ba từ, khóa lưu khi có từ rời và bật lại khi chọn đủ từ ở giữa, lưu đúng nội dung và offset. Typecheck, ESLint và Prettier phạm vi sửa, checker docs và `git diff --check`: PASS. UI native và build: NOT RUN. ENG-M01–M04: giữ state ở ViewModel và tái dùng tokenizer, giải thích điều kiện hợp lệ cạnh logic và kiểm tra hành vi qua Reader thật trong Jest.

## 04/12/2026 · T00/T03 · Giữ chiều cao và header của sheet Ghi chú từ

- C10 đo phần header của bottom sheet riêng với nội dung cuộn, giữ tiêu đề và nút đóng ngoài vùng cuộn, và chừa header màn hình cho popup. O01 dùng chiều cao cố định trong vùng còn lại dưới header Reader đã đo. Các nút trong nội dung sheet vẫn được hệ thống trợ năng nhận diện. Giữ guard xác nhận khi đóng với bản nháp.
- `yarn test --runInBand --no-watchman --runTestsByPath` cho Overlay, ReaderScreen, word-note, article-audio, library-ui, offline-lesson-audio và TranslationScreen: PASS 7 suites / 27 ca. Typecheck, ESLint phạm vi (0 lỗi, 1 cảnh báo `no-void` có sẵn), Prettier, checker docs và `git diff --check`: PASS. ENG-M01–M04: tái dùng chrome và scroll của overlay chung, Reader chọn kích thước; ghi lý do đo riêng cạnh code và kiểm tra qua host, Reader và các caller.
- Build Debug bằng Xcode 26.5 PASS. Cài vào iPhone 17 Pro Simulator iOS 26.5 đang bật và chạy XCTest bằng JS Debug qua Metro. Mép trên dưới header Reader, vị trí nút đóng lệch tối đa 1 pt so với vị trí ban đầu khi chọn từ, tạo khoảng trống, chọn đủ cụm và cuộn tới nút Lưu. Đóng bằng nút trên header PASS. Bàn phím, cỡ chữ lớn, Android và thiết bị thật: NOT RUN.

## 04/12/2026 · T00/T02/T15 · Rà popup và sửa hiệu ứng lật thẻ

- Popup dùng chung mặc định cuộn nội dung, giữ header và nút đóng ngoài vùng cuộn. Popup Chọn bộ thẻ có chiều cao cố định khi đổi tab và dùng vùng cuộn riêng cho danh sách. Danh sách thẻ của bài vẫn dùng FlatList với chiều cao bị chặn bởi popup. Menu tác vụ Thư viện cuộn nội dung khi cần.
- Lật thẻ dùng một vòng xoay 3D native 300 ms cho hai mặt trong cùng vùng. Trạng thái trợ năng chuyển ở giữa vòng xoay, còn thao tác đổi thẻ hoặc giảm chuyển động dọn animation cũ. ENG-M01–M04: overlay dùng chung giữ bố cục, Review sở hữu state lật và điều phối phiên học, kiểm tra callback trễ và hủy animation trong Jest.
- Jest Overlay, ReaderScreen, card-flip, review-setup, library-ui, quick-listen, article-audio, offline-lesson-audio và SampleAudioScreen PASS 9 suites / 25 ca. `yarn typecheck`, ESLint và Prettier phạm vi sửa, checker docs và `git diff --check`: PASS.
- iPhone 17 Pro Simulator iOS 26.5, JS Debug qua Metro: XCTest từ Từ vựng mở Chọn bộ thẻ, đổi ba tab và đóng PASS; vị trí nút đóng và hàng tab giữ trong sai số 1 pt. XCTest lật hai chiều PASS; trạng thái đáp án và vị trí hàng nút đúng sau mỗi lần lật. Không chấm thẻ trong ca test. FPS, Android, cỡ chữ lớn, thiết bị thật và Release: NOT RUN.

## 05/12/2026 · SPEC T17–T19 — đa hồ sơ, tài nguyên nhẹ và onboarding

- Chủ dự án thống nhất hướng đa Language Profile, ngôn ngữ chính/ngôn ngữ học, i18n, intro/setup, đề xuất tải theo nhu cầu; yêu cầu bảo toàn hiệu năng. Đây là chốt hướng, chưa APPROVED toàn bộ ba spec hoặc cấp quyền đổi dependency/phát hành. T17/T18/T19 v0.1.0, format 3; lần này chỉ thêm ba owner và cập nhật status, giữ các tài liệu baseline và kết quả T00–T16.
- T19 Phase A (T19.01–05) trước integration T18/T17; T19 Phase B (T19.06–08) không phụ thuộc T17, T19.07 dùng T18.06 hoặc unavailable được duyệt. Không có vòng dependency metadata. T17 đề xuất chuyển custom deck text/membership từ T15 P1 sang T17 P0 khi delta được duyệt; scheduler hiện hành giữ nguyên. T19 delta activation không thay dữ liệu legacy trước gate.
- Performance gate: workload release trên thiết bị thật, baseline/after p95, RAM, frame-time, SQL query/plan, storage/coverage và bounded resources. Các ngưỡng trong spec là đề xuất phải chốt sau baseline/spike; không có số đo app thực trong lượt SPEC.
- UNVERIFIED: source/manifest/schema, i18n/native caller, thứ hai language capability, nguồn/license/pack thật, parser/AI schema, thiết bị và benchmark. App code/Jest/typecheck/native build/performance: NOT RUN; không thêm package, migration, signing, publish hoặc gọi AI thật. Bước tiếp theo: review spec, duyệt phạm vi audit T19.01 trước implementation.
- Gate tài liệu lần này (Linux, bản script từ file dự án được cung cấp): `node scripts/docs.mjs check --all --ready` PASS; T17–T19 STRUCTURE_READY, T16 cũng STRUCTURE_READY, 14 LEGACY + 1 REFERENCE. `node --test scripts/docs.test.mjs` PASS 23/23. Đây là kiểm tra cơ học, không approval nghiệp vụ; số test 23 thuộc bộ script được cung cấp hiện tại, không thay bằng chứng 24 test ở snapshot T16 lịch sử.


## 05/12/2026 · SPEC fix sau review T17–T19

- Phạm vi: chỉ sửa đặc tả theo yêu cầu xử lý ba findings; không sửa app code, migration, dependency hoặc phần thay đổi có sẵn. T17/T19 tăng specVersion từ 0.1.0 lên 0.1.1; T18 giữ 0.1.0. Trạng thái vẫn READY_FOR_REVIEW/SPECIFIED, chưa APPROVED implementation.
- T19: bỏ câu mâu thuẫn “setup optional”; giữ BR-02 với setup tối thiểu bắt buộc cho cài mới khi Phase B kích hoạt, intro/tải có thể bỏ qua, nâng cấp/restore không ép setup lại. Bổ sung explanation picker theo target/Add, default và lựa chọn explicit khi đổi primary, Edit giữ cặp và mở Add cho cặp khác; hiển thị đủ cặp trong switcher và recommendation; AC-05/AC-13 bao phủ luồng tương ứng.
- T17: tên deck canonical giữ qua archive cho mọi deck chưa soft-delete cùng owner/profile; đồng bộ BR-04, unique constraint logic và AC-10. Kiểm tra create/rename/import/restore cùng transaction, thêm kịch bản trùng tên archived và concurrent import rollback.
- Kiểm chứng tại checkout macOS: `node app-docs/scripts/docs.mjs check --all --ready` PASS; T17/T18/T19 STRUCTURE_READY. `node --test app-docs/scripts/docs.test.mjs` PASS 24/24. `git diff --check -- app-docs/features/T17_VOCABULARY_IMPORT.md app-docs/features/T19_ONBOARDING.md app-docs/IMPLEMENTATION_STATUS.md` PASS. Đây là gate tài liệu; app/Jest/native/performance NOT RUN vì không đổi code. Kết quả 23 test Linux ở lượt SPEC trước là bằng chứng lịch sử, không thay thế kết quả checkout hiện tại.
- Self-review tài liệu: ba findings đã được xử lý ở BR/UI/data/AC liên quan; chưa xác minh source/native. Các quyết định audit/license/trust/capability/budget đã nêu trong spec vẫn cần bằng chứng/phê duyệt trước implementation; không tự cấp waiver hoặc chuyển task.


## 05/12/2026 · T17.01 — kiểm tra source bước đầu

- Snapshot nền `d80d0ae`; đã bắt đầu audit read-only theo yêu cầu triển khai T17. Chưa hoàn thành T17.01, chưa có thay đổi code T17.
- Đã đối chiếu `005-vocabulary.ts`: identity Vocabulary theo owner/profile/normalized form/type; sense theo vocabulary/ngôn ngữ/nghĩa chuẩn hóa; review card theo sense/direction. `sqlite-review-repository.ts` hiện tính các nhóm bài và chủ đề từ occurrence và tag bài; đây chưa phải bằng chứng có custom deck membership theo T17. Manifest có OP-SQLite 19.0.4; chưa kết luận phương án file picker/parser.
- T19.05 và T18.06 chưa đạt; source audit đầy đủ, baseline release trên thiết bị, quyết định contract và performance budget T17.01: NOT RUN/chưa chốt. Không coi tìm kiếm source bước đầu là audit hoàn chỉnh hoặc gate đã đạt. Chưa có kết quả kiểm thử app/native cho T17.


## 05/12/2026 · T17.01 — audit source tiếp tục

- Source snapshot `d80d0ae`; status là thay đổi tài liệu duy nhất chưa commit. `005-vocabulary.ts` có unique owner/profile/normalized_form/type, sense owner/vocabulary/explanation/normalized_meaning và card owner/sense/direction. `sqlite-vocabulary-repository.ts` dùng transaction riêng cho từng thao tác, tạo card khi thêm sense; T17 batch atomic cần boundary mới hoặc tái sử dụng logic tại transaction chung, không gọi lặp API tự mở transaction và giả là atomic.
- `src/di/local-app.ts` inject `englishLanguageProcessor` cố định; profile scope có truyền nhưng chưa đủ chứng minh chuyển profile/capability T19. Review repository tính All/material/topic từ card/occurrence/tags; cần audit kỹ contract T15 và source hiện tại trước khi thêm membership. DI review dùng default `legacy-srs`, dù source có adapter FSRS; không suy ra gate FSRS đã đạt.
- `migrate.ts` đăng ký 18 migration; `018-reader-note-senses.ts` là data migration; `src/domain/entities/backup/backup.ts` vẫn gán backup schema version 17, export dùng hằng số đó. Chênh lệch version cần đánh giá tương thích restore/migration bằng fixture trước khi thiết kế backup T17; chưa khẳng định gây mất dữ liệu. `sqlite-backup-repository.ts` export/restore danh sách bảng tường minh, membership mới cần được thêm qua contract/validation/restore được duyệt.
- Manifest/lock chưa thấy CSV parser hay document picker dependency. iOS `GStudyMedia.mm` có document picker cho ZIP backup; chưa xác minh Android hay khả năng mở TXT/CSV/JSON/stream bounded; không mặc định API đó dùng được cho T17. `AiInputs` có `explainVocabulary` đơn và chưa thấy task extraction; không tự thay public AI contract. Test tham chiếu: `__tests__/Backup.test.ts`, `__tests__/VocabularyScreen.test.tsx`, `src/presentation/screens/review/__test__/review-setup.test.tsx`.
- Thiết bị: `adb devices` không có thiết bị; `xcrun devicectl list devices` thấy iPhone 15 Pro Max paired/available, chưa chạy benchmark; `xcrun simctl list devices booted` không có simulator booted. Baseline release, workload, latency/memory/frame và đối chiếu Android/iPhone theo spec: NOT RUN. Chưa xác minh toàn bộ lockfile/native API, scheduler session, backup restore schema 17/18, parser/fixture hoặc AC-01/16; T17.01 chưa DONE, T17.02/.03 chưa bắt đầu. T19.05/T18.06 chưa đạt.


## 05/12/2026 · T17.01 — baseline tự động và file picker

- `yarn test --runInBand __tests__/Backup.test.ts __tests__/VocabularyScreen.test.tsx src/presentation/screens/review/__test__/review-setup.test.tsx`: FAIL 1 suite/1 test, PASS 2 suites/4 tests. `VocabularyScreen.test.tsx:83` không tìm thấy `vocabulary.open` sau lọc trạng thái/khôi phục; chưa xác định là lỗi app hay test, không coi là regression T17. Backup và review-setup PASS. Lần chạy đầu trong sandbox không kết nối được Watchman; chạy lại ngoài sandbox cho kết quả trên.
- iOS `GStudyMedia.mm:709` và Android `GStudyMediaModule.kt:644` đều chỉ expose picker backup ZIP; iOS đọc bounded rồi mã hóa base64, interface `NativeGStudyMedia.pickBackupFile` dùng riêng backup. Không coi đây là picker TXT/CSV/TSV/JSON hay streaming cho T17. Chưa triển khai adapter hoặc thêm dependency.
- T17.01 chưa đủ AC-01/AC-16: cần điều tra test baseline, fixture và thiết bị release theo spec, đo và chốt budget; T19.05/T18.06 chưa đạt. Chưa đổi spec/gate để bỏ dependency hoặc ghi DONE; T17 implementation NOT RUN.


## 05/12/2026 · T17 — parser bước đầu

- Theo yêu cầu code T17, thêm hàm parser CSV/TSV thuần cho delimiter được chọn rõ; hỗ trợ BOM, quoted delimiter, escaped quote, newline và báo lỗi quote sai. Chưa có boundary giới hạn bytes/rows, mapping, UI, lưu DB hoặc tích hợp; chưa dùng parser với input người dùng. T17.03 chưa hoàn tất.
- `yarn test --runInBand --watchman=false __tests__/VocabularyImportDelimited.test.ts`: PASS 2/2. Baseline test Vocabulary trước đó FAIL; native/performance NOT RUN. T17.01 chưa hoàn tất và ngân sách chưa duyệt; phần code này chưa được xác nhận đạt gate trước code của spec, không kết luận AC hay task DONE. T19.05/T18.06 vẫn chưa đạt.


## 05/12/2026 · SPEC/REVIEW T17–T19 — phân tách gate

- T17/T18/T19 đều v0.2.0, READY_FOR_REVIEW; không tự APPROVED. Giữ các quyết định deck uniqueness, profile identity, explanation và onboarding. Đối chiếu audit snapshot d80d0ae và bằng chứng baseline đã ghi; không suy diễn implementation, benchmark hay native QA đạt. Parser source/test có sẵn giữ nguyên, không sửa trong lượt SPEC.
- T17: AC-17 audit/baseline trước code tách AC-16 sau implementation; T17.04–07 Core dùng unavailable adapter sau T19.05 và T18.07, T17.09 tích hợp T18.06 thật và T17.10 tích hợp AI, T17.08 gate toàn bộ. Phạm vi parser/duplicate/preview/dictionary/commit/end-to-end được định nghĩa, không tự nới số.
- T18: AC-14 baseline và AC-15/T18.07 Contract Ready tách AC-12/T18.06 Production Ready; production vẫn yêu cầu native, license, trust, security, chất lượng và hiệu năng. T19: AC-18 baseline tách AC-16 after; Foundation T19.05 tách activation T19.09/AC-15, target thứ hai luôn disabled trước capability/native QA.
- Quyết định owner còn mở: contract dictionary version/result/cancellation, source/license/host/trust, AI schema, profile/deck delta, fixture và ngân sách sau baseline, thiết bị; không cấp waiver hoặc approval. Audit và baseline thiết bị trước/after, integration thật và release: NOT RUN.

- Gate tài liệu sau cập nhật: `node app-docs/scripts/docs.mjs check --all --ready` PASS, T17/T18/T19 STRUCTURE_READY; `git diff --check` phạm vi bốn file PASS. Checker chỉ kiểm cấu trúc/dependency nội bộ, không thay review nghiệp vụ hay phê duyệt.


## 05/12/2026 · T19 — capability foundation bước đầu

- Thêm resolver thuần cho processor tiếng Anh theo language tag, từ chối tag sai/ngôn ngữ chưa hỗ trợ thay vì fallback English; chưa nối DI/UI, chưa chứng minh capability đầy đủ hoặc bật target thứ hai. Test `yarn test --runInBand --watchman=false __tests__/LanguageCapabilities.test.ts`: PASS 2/2. Native Hermes/Intl, locale variants và hiệu năng: NOT RUN. T19.01/.02 chưa hoàn tất; T19/T18/T17 chưa DONE.


## 05/12/2026 · Quy trình implementation

- Theo quyền chủ dự án, AGENTS/ENGINEERING và T17–T19 v0.2.1 cho phép audit/baseline song song code an toàn, tự chuyển subtask và quyết định kỹ thuật nội bộ; giữ nguyên gate nghiệm thu/release, bảo toàn dữ liệu và security. Docs checker PASS; thay đổi implementation T19 chưa có trong lượt này.


## 05/12/2026 · T19 — profile repository bước đầu

- Bổ sung transaction chọn profile thuộc owner, chỉ chọn ngôn ngữ có processor, no-op khi chọn lại và giữ profile không hỗ trợ; đưa method qua DI. Chưa nối UI, session/media guards hoặc recovery, chưa hoàn tất T19.
- `yarn typecheck` PASS trước khi nối method DI; test mới chuyển profile PASS, suite `LocalProfileDatabase.test.ts` FAIL 1/6 do assertion baseline user_version 17 trong khi registry hiện 18. Native/benchmark NOT RUN.

## 05/12/2026 · T17/T19 — giới hạn parser và kiểm tra nền

- Parser CSV/TSV hỗ trợ giới hạn số hàng/cột do caller chỉ định, báo lỗi thay vì trả dữ liệu một phần; byte/encoding vẫn phải được kiểm tra trước khi decode, chưa có caller hoặc luồng import. Giới hạn nghiệp vụ vẫn chờ quyết định; T17.03 chưa hoàn tất.
- Cập nhật assertion migration cài mới từ 17 lên 18 theo registry hiện có; không thay migration hay schema. `yarn test --runInBand --watchman=false __tests__/LanguageCapabilities.test.ts __tests__/VocabularyImportDelimited.test.ts __tests__/LocalProfileDatabase.test.ts`: PASS 3 suites/11 tests. `yarn typecheck`, ESLint phạm vi sửa và `git diff --check`: PASS. Native, performance và các gate T17–T19 còn lại: NOT RUN; không đánh dấu DONE.
