# Context & Phạm vi yêu cầu: iOS Background Audio + Widgets (GStudy)

> **Mục đích file:** Tài liệu ghi chú tạm để gửi GPT lên bản Requirement / Specification chi tiết cho tính năng **nghe audio khi ẩn app / tắt màn hình** và **Widget iOS**.

---

## 1. Bối cảnh kỹ thuật hiện tại của repo (Bắt buộc tuân thủ)

- **Kiến trúc & Stack:**
  - React Native CLI `0.88.1` (New Architecture / TurboModules, Hermes, TypeScript strict).
  - **Không dùng Expo**, không tự ý đổi navigation/DB/state hay thêm thư viện ngoài khi native/base xử lý gọn.
  - Clean Architecture + MVVM (`src/domain`, `src/data`, `src/infrastructure`, `src/di`, `src/presentation`).
- **Local-first:**
  - Chưa có tài khoản, không cloud sync, không backend.
  - Dữ liệu học (bài đọc, từ vựng, lịch ôn SRS/FSRS, cài đặt) lưu trong SQLite qua `@op-engineering/op-sqlite` (`gstudy.sqlite`, mở tại `src/infrastructure/storage/open-local-database.ts`).
- **Audio & Media hiện có:**
  - Tự build qua TurboModule `GStudyMedia` (`src/specs/NativeGStudyMedia.ts`):
    - **iOS:** `ios/GStudy/GStudyMedia.mm` dùng `AVAudioPlayer` (`enableRate = YES`, `AVAudioSessionCategoryPlayback` / `AVAudioSessionModeSpokenAudio`).
    - **Android:** `android/app/src/main/java/com/gstudy/GStudyMediaModule.kt` dùng `MediaPlayer`.
  - File audio mẫu là các file `.wav` (PCM 24kHz) lưu local trong sandbox `reference-audio/<uuid>.wav` (từ Gemini TTS hoặc KittenTTS offline). Tốc độ phát chuẩn: `0.85× – 1.25×` (bước `0.05×`), hỗ trợ lặp và seek.
  - **Cơ chế phát cả bài hiện tại (`MaterialAudio`):** JS resolve từng đoạn/câu rồi chạy vòng lặp `while` + timer 300ms gọi `load` → `play` → poll `snapshot` từng file WAV (`src/domain/use-cases/audio/play-material.ts` + `src/presentation/components/material-audio/hook.ts`).
  - **Lý do hiện tại ẩn app là tắt tiếng:**
    1. Tầng JS (`useMaterialAudio`, `useSampleAudioPlayer`, `useOfflineClip`) đều tự gọi `stop()` khi `AppState !== 'active'` hoặc mất focus màn hình.
    2. iOS `Info.plist` chưa có `UIBackgroundModes: audio`, `NSSupportsLiveActivities`, `CFBundleURLTypes`.
    3. iOS `GStudyMedia.mm` đăng ký `UIApplicationWillResignActiveNotification` gọi `releasePlayer()` + `cancelCapture()`, đồng thời `loadFile` và `control` reject `'cancelled'` nếu `applicationState != UIApplicationStateActive`.
- **Cấu hình iOS hiện có:**
  - `PRODUCT_BUNDLE_IDENTIFIER = com.danik.gstudy`
  - `IPHONEOS_DEPLOYMENT_TARGET = 15.1`
  - `SWIFT_VERSION = 5.0`
  - `DEVELOPMENT_TEAM = WX7J8CMT49`
  - `ios/GStudy/SceneDelegate.swift` đã nối sẵn `RCTLinkingManager` (`openURLContexts` và `continue userActivity`).
  - React Navigation v7 dùng `createStaticNavigation(AppStack)` (`src/presentation/navigation/app-navigation.tsx`).

---

## 2. Phạm vi mục tiêu (Ưu tiên iOS trước)

*(Android và Jest test phải giữ fallback / interface an toàn để không gãy build và test suite, nhưng chưa triển khai background service / widget cho Android trong đợt này.)*

### A. Background Audio từ Reader (`MaterialAudio`)
- **Phạm vi:** Chỉ cho phép nghe liên tục khi **đang mở "Nghe cả bài" ở `ReaderScreen` rồi ẩn app hoặc tắt màn hình**.
- **Ngoài phạm vi đợt này:** Chưa làm mini-player chạy xuyên suốt khi chuyển sang tab khác trong app (rời `ReaderScreen` vẫn dừng phát như hiện tại).
- **Giữ nguyên hành vi ngắt khi ẩn app cho:**
  - Ghi âm luyện nói (`cancelCapture` — bắt buộc theo privacy & OS policy).
  - Nghe thử giọng (`useOfflineClip`) và nghe từng câu lẻ trong Reader/Dictation (`useSampleAudioPlayer` — giữ AC `F05-A5`).
- **Yêu cầu kiến trúc audio nền:**
  - Đưa hàng đợi phát nhiều file WAV từ vòng lặp JS xuống **Native Queue Player (`AVQueuePlayer`)** trong `GStudyMedia` để khi iOS suspend JS thread ở nền, bài đọc vẫn tự chuyển câu liên tục, hỗ trợ tốc độ `0.85×–1.25×`, lặp cả bài, Next/Prev câu, Seek.
  - Đồng bộ trạng thái ngược về JS (native event chuyển câu / play / pause / seek / stop) để khi người dùng mở lại app, `ReaderScreen` nhảy và cuộn đúng tới câu đang phát.
  - Cần làm rõ rule giữa bài **đã cache đủ WAV** vs bài đang chọn **"Tạo phần thiếu và phát" qua Gemini** khi người dùng ấn Home/khóa màn hình (ví dụ: chỉ đảm bảo phát nền với các đoạn đã có file local, xử lý thế nào nếu tới đoạn chưa tạo khi app đang ở nền).

### B. Hệ thống 3 Widget trên iOS
1. **Lock Screen & Control Center Media Control (`MPNowPlayingInfoCenter` + `MPRemoteCommandCenter`):**
   - Hiển thị tên bài đọc, vị trí câu (`Câu X/Y`), thời lượng/thanh tua, tốc độ phát.
   - Hỗ trợ Play / Pause, Câu trước / Câu sau, Seek trên màn hình khóa, Control Center và nút tai nghe/AirPods.
2. **Live Activity & Dynamic Island (iOS 16.2+ với `ActivityKit`, giữ deploy target app chính là iOS 15.1):**
   - Khởi tạo Live Activity khi bấm Phát bài ở foreground; tự cập nhật trực tiếp từ native mỗi khi `AVQueuePlayer` chuyển câu ở nền (không phụ thuộc JS wake).
   - Hiển thị gọn trên Dynamic Island (Compact / Minimal / Expanded) & Lock Screen: câu tiếng Anh đang đọc, bản dịch tiếng Việt (nếu có), vị trí `X/Y`, trạng thái phát/tạm dừng, nút điều khiển nhanh (nếu dùng AppIntent iOS 17+ hoặc chạm để mở bài).
   - Tự kết thúc Live Activity khi bấm Dừng, phát xong toàn bài (không lặp), hoặc rời Reader.
3. **Home Screen / Lock Screen Widget (`WidgetKit` Extension):**
   - Dùng **1 target `GStudyWidgetExtension` duy nhất** cho cả Home Screen Widget và Live Activity.
   - **Chia sẻ dữ liệu an toàn (không mở trực tiếp SQLite từ Extension):** Dùng **App Group** (`group.com.danik.gstudy`) để app chính ghi JSON snapshot nhẹ mỗi khi dữ liệu học thay đổi và gọi `WidgetCenter.shared.reloadAllTimelines()`.
   - Hỗ trợ Deep Link (`gstudy://...`) qua `Info.plist` (`CFBundleURLTypes`) + React Navigation `linking` khi chạm vào widget để mở đúng màn hình đích (`Review`, `Reader` bài đang đọc dở, hoặc `WordDetail`).

---

## 3. Đầu mục cần GPT lên Requirement chi tiết

1. **User Stories & Functional Requirements** cho cả 4 phần:
   - Background Audio từ Reader (`MaterialAudio`).
   - Lock Screen & Control Center Media Control.
   - Live Activity & Dynamic Island (iOS 16.2+).
   - Home Screen / Lock Screen Widget (kích cỡ Small / Medium / Lock Screen accessory và bộ dữ liệu hiển thị: thẻ Flashcard đến hạn hôm nay, bài đọc đang dở, từ vựng cần ôn kèm phiên âm & nghĩa).
2. **Edge cases & Ràng buộc hành vi:**
   - Gián đoạn cuộc gọi / rút hoặc đổi thiết bị Bluetooth / bấm ghi âm khi đang phát nền.
   - Hết bài ở nền vs chế độ Lặp cả bài.
   - Phát bằng KittenTTS offline vs Gemini chưa cache hết khi ẩn app.
   - Empty state của Home Screen Widget (chưa có từ vựng / chưa có bài đọc / không còn thẻ đến hạn).
   - Fallback theo phiên bản iOS (iOS 15.x không có Live Activity, iOS 16.2+ có Live Activity, nút tương tác AppIntent từ iOS 17+).
3. **Acceptance Criteria (AC) kiểm chứng được** trên simulator/máy thật iPhone và unit test JS.
4. **Đề xuất chia pha (Phase 1 vs Phase 2)** tách biệt rõ phần Native iOS (`Info.plist`, Entitlements/App Group, Xcode target) và phần JS/TS (`NativeGStudyMedia.ts`, hook, navigation deep link).
