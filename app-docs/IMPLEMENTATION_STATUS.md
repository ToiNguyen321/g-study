# Implementation status — GStudy

**Nguồn trạng thái live duy nhất.** Khởi tạo từ snapshot tài liệu 02/12/2026 và các đặc tả T14/T15; lần chỉnh docs này không kiểm tra source/build. Không suy diễn tiến độ từ checkbox AC, mô tả migration hoặc việc có tài liệu. Snapshot lịch sử: [baseline](features/_BASELINE.md). Các thay đổi bổ sung trước đây được giữ trong baseline, không phải gate mới.

## Cách cập nhật (bắt buộc sau mỗi task)
- Chỉ sửa dòng task cha/con bị ảnh hưởng, thêm dòng nếu task mới; giữ task ID, link spec và kết quả cũ trong nhật ký ngắn bên dưới. Không tạo status thứ hai trong feature. Spec chứa dependency/AC, không chứa PASS/FAIL động. Không tạo backlog tổng khác.
- Status: `SPECIFIED` đã có đặc tả, chưa xác minh bắt đầu; `TODO` chưa làm theo bằng chứng; `IN_PROGRESS` đang làm có bằng chứng; `PARTIAL` đã làm một phần/còn gate; `BLOCKED` không thể tiếp tục phần chính; `UNVERIFIED` tài liệu/source chưa đủ kết luận; `DONE` đạt AC/gate hoặc waiver được duyệt ghi rõ. Trạng thái cha không DONE khi subtask P0/gate bắt buộc còn thiếu; P1/P2 hoãn có phê duyệt, ghi rõ. Không đánh dấu tất cả con DONE theo trạng thái cha.
- Gate: PASS/FAIL/NOT RUN/N/A (có lý do). Thiếu thiết bị/credential = NOT RUN, không PASS; không tuyên bố release khi thiếu gate chưa được waiver. Báo baseline lỗi riêng với lỗi mới; ngày, commit/worktree hoặc môi trường nếu có.

## Tổng quan T00–T15
| Task | Đặc tả | Spec review | Code | Automated QA | Native QA | Status | Bằng chứng / việc còn lại |
|---|---|---|---|---|---|---|---|
| T00 | [FOUNDATION](features/FOUNDATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Audit và JS baseline; native chưa đủ |
| T01 | [FOUNDATION](features/FOUNDATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Hồ sơ local, OP-SQLite, migration 1; native chưa đủ |
| T02 | [F01_LIBRARY](features/F01_LIBRARY.md) | LEGACY | Tối ưu UI bộ lọc và menu thẻ | Jest mục tiêu PASS | NOT RUN sau thay đổi | PARTIAL | UI tab Thư viện gọn; chưa kiểm tra hiển thị trên thiết bị/simulator |
| T03 | [F02_READER](features/F02_READER.md) | LEGACY | Nghe nhanh 1 chạm + dịch cả bài chia lô nhỏ/retry | 7 suites / 34 tests Jest, tsc, eslint, prettier PASS | NOT RUN | PARTIAL | Nút `reader.audio.quick`, `runArticleTranslation` và thanh tiến độ `reader.translation.progress` |
| T04 | [F03_VOCABULARY](features/F03_VOCABULARY.md) | LEGACY | Nhập phiên âm, từ loại, dạng gốc khi thêm từ + backfill note Reader | `vocabulary-ui`, `ReaderScreen`, `LibraryScreen`, `review-setup` + tsc/eslint/prettier PASS | NOT RUN | PARTIAL | `sqlite-vocabulary-repository` lưu đủ `lemma/phonetic/part_of_speech`; còn fail baseline `TranslationScreen`/`word-note` và chưa Native QA |
| T05 | [AI_PROVIDER](features/AI_PROVIDER.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Gemini BYOK/cache, migration 6; API thật chưa xác minh |
| T06 | [F04_TRANSLATION](features/F04_TRANSLATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Song ngữ/dịch hai chiều, migration 7; AI thật chưa xác minh |
| T07 | [F05_LISTENING](features/F05_LISTENING.md) | LEGACY | Nghe câu 1 chạm + UI player tinh gọn + lặp bài | 8 suites / 22 tests Jest, tsc, eslint, prettier PASS | NOT RUN | PARTIAL | Nghe nền khi ẩn app hoãn làm sau (note F05); `TranslationScreen` FAIL baseline migration 18 |
| T08 | [F05_LISTENING](features/F05_LISTENING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Chính tả local, migration 10 |
| T09 | [F06_SPEAKING](features/F06_SPEAKING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Recording AAC/M4A, migration 11 |
| T10 | [F06_SPEAKING](features/F06_SPEAKING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Luyện nói, migration 12; shadowing đồng thời chưa xác minh |
| T11 | [F07_REVIEW_MISTAKES](features/F07_REVIEW_MISTAKES.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | SRS/S13, log/sổ lỗi, migration 13 |
| T12 | [F08_SETTINGS_BACKUP](features/F08_SETTINGS_BACKUP.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | 5 tab, settings, ZIP; đã sửa lỗi file ID/rollback theo báo cáo |
| T13 | [T13_RELEASE_QA](features/T13_RELEASE_QA.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | TODO | Chưa có báo cáo hoàn tất task release; có một số smoke simulator cũ |
| T14 | [T14_OFFLINE_TTS](features/T14_OFFLINE_TTS.md) | LEGACY | Đã cập nhật luồng sửa model và cấu hình ONNX iOS | Jest còn lỗi baseline | iOS Simulator tải Nano INT8 và tạo WAV PASS | PARTIAL | Chờ kiểm chứng luồng thay thế/khôi phục qua UI và AC-10 trên thiết bị |
| T15 | [T15_FLASHCARDS](features/T15_FLASHCARDS.md) | LEGACY | Tổng Flashcard 1 chạm + chuyển động & nút học thẻ mượt | 5 suites Jest mục tiêu, tsc, eslint, prettier PASS | NOT RUN sau thay đổi | PARTIAL | Cấu hình app vẫn dùng lịch T11; `ReviewMistakeScreen` fail baseline `vocabulary.review` |

Các task cross-feature đọc dependency trong spec: T06 còn F02/F03/AI_PROVIDER/PRACTICE, T08/T10/T11 còn PRACTICE, T12 còn PRACTICE; T14/T15 dùng delta đã đặc tả. Không suy ra T13 đã làm chỉ vì có smoke cũ.

## Gate và blocker baseline cần rà lại
| Gate | Kết quả lịch sử | Giới hạn |
|---|---|---|
| Jest gần nhất trong tài liệu | FAIL: 132/138 | 6 ca lỗi được báo có trước thay đổi auto-save; chưa tái hiện lượt này |
| Test mục tiêu auto-save | PASS theo báo cáo | Không thay thế suite đầy đủ |
| Typecheck/lint/format/diff | PASS theo báo cáo | 98 warning no-bitwise baseline; không phải test mới |
| iOS Release simulator | PASS trong lượt lịch sử | iPhone 17 Pro iOS 26.5; 5 XCTest và restore ZIP không media; không xác nhận thiết bị vật lý hoặc mọi E2E |
| Android/native thiết bị vật lý | NOT RUN / chưa đủ bằng chứng | Cần kiểm tra trên môi trường thật |
| Gemini thật / đồng thời shadowing | NOT RUN / chưa đủ bằng chứng | Giữ capability gate; không tuyên bố đã đạt |
| T14 SDK / FSRS T15 | UNVERIFIED | Đọc manifest/schema và thực hiện spike theo spec |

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

Chưa điền quyết định thay người dùng. Bảng này là lịch sử xác nhận, không phải bảng task status thứ hai.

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
