<!-- legacy-spec: {"featureId":"F05","ownerTasks":["T07","T08"]} -->
# F05 — Luyện nghe và chép chính tả

**Task:** T07, T08 · **Phụ thuộc:** T05, T02; T07 trước T08 · **UI:** S10 · **Sở hữu:** AudioAsset reference, dictation extension

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Nhu cầu: nghe câu nhiều lần và kiểm tra nghe. Chọn segment → tạo audio mẫu nếu thiếu → play/pause, nghe lại/lặp, trước/sau, tốc độ nếu hỗ trợ, bật/tắt transcript. Audio cache nghe offline. Chỉ tạo theo yêu cầu, không tạo hàng loạt cả thư viện. Đổi segment dừng audio cũ; bỏ callback cũ. Chính tả ẩn transcript đến khi nộp (cho hiện rõ ràng; đánh dấu trợ giúp nếu hỗ trợ), ghi câu trả lời và tính edit distance theo token local. Chuẩn hóa hoa thường/khoảng trắng, bỏ dấu câu tiếng Anh, giữ apostrophe trong từ, Unicode xác định. Điểm = làm tròn max(0, 100*(1-distance/max(1,referenceTokenCount))); gắn nhãn độ khớp văn bản, không phải trình độ nghe. Hiện token thiếu/thừa/thay thế; không cần AI. Lưu attempt snapshot và assessment xác định (provider local, version thuật toán). Cho lưu lỗi vào sổ.

### Tích hợp theo task

T07 có nút Nghe câu trong Reader để tạo, phát lại và kiểm tra cache audio mẫu. Chuyển câu bằng điều khiển Reader. T08 thêm màn Luyện nghe từ Reader, chế độ Chép chính tả, lưu nháp, hiện/ẩn câu gốc và kết quả chấm offline. Khi người dùng xem câu gốc trong lượt làm bài, kết quả hiện dấu trợ giúp. Có thể trả lời rỗng và nhận 0% nếu câu gốc có từ. Điểm là Độ khớp văn bản. Lưu mục khác biệt vào Sổ lỗi sai được tích hợp ở T11.

### Nghiệm thu
- F05-A1: audio tạo được lưu, dùng sau restart/offline; cache miss/file thiếu có nút tạo lại.
- F05-A2: pause/replay/next/repeat chạy; vô hiệu tốc độ không hỗ trợ.
- F05-A3: chính tả khớp sau chuẩn hóa đạt 100, rỗng/sai xử lý xác định; hiện khác biệt token.
- F05-A4: attempt/kết quả lưu offline; tạo lỗi/hủy không để file hỏng trạng thái ready.
- F05-A5: chuyển câu nhanh/background giải phóng hoặc dừng audio an toàn; không phát nhầm cũ.


## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| AudioAsset | kind, mimeType, relativePath, byteLength, durationMs, status | segmentId, contentVersion, textHash, cacheKey, voice, model, checksum; kind reference/recording; status ready/missing |

Migration 8 lưu giãn dòng trong `app_settings`. Migration 9 lưu audio mẫu dạng `reference` trong `audio_assets`, kèm phiên bản câu và đường dẫn tương đối `reference-audio/<id>.wav`. Tệp và checksum được xác minh trước khi dùng lại. Audio đã tạo giữ theo phiên bản câu; ghi âm và liên kết bài nói thuộc các task sau.

Migration 10 mở rộng `practice_sessions` và `practice_attempts` để nhận loại `dictation`. Nó sao chép các phiên, bài dịch và đánh giá hiện có trong một giao dịch, giữ ID và nội dung snapshot. Một nháp hoạt động theo hồ sơ, loại, câu, phiên bản và cặp ngôn ngữ. Chính tả dùng cùng ngôn ngữ ở nguồn và đích. Trường `transcript_revealed` ghi nhận người dùng đã xem câu gốc trong lượt làm bài. Bài chính tả được phép nộp câu trả lời rỗng. Khi nộp, app lưu bài và assessment `local` nguyên tử. `metrics` lưu khoảng cách và số token câu gốc; `errors` lưu khác biệt thiếu/thừa/thay theo thứ tự. Bài đã nộp vẫn dùng snapshot sau khi nội dung nguồn đổi phiên bản.

Index audio(cacheKey).

### Vòng đời media

Audio mẫu theo segment và settings; dùng lại cache nếu file tồn tại. Playback service hỗ trợ play/pause/seek/stop, repeat, speed nếu nền tảng hỗ trợ; tốc độ phát không đổi audio cache. Record service hỗ trợ start/stop/cancel, thời lượng, phát file lưu; không giả định đuôi file là codec thực. Chuyển/đóng gói output provider đúng (ví dụ PCM thô cần metadata/container hợp lệ). Chọn codec/mimeType tương thích native/provider; không hardcode định dạng không hỗ trợ. Tuần tự hóa trạng thái player/recorder, giải phóng khi background/gián đoạn. Vô hiệu cache khi text/version/settings đổi. MVP không bảo đảm timestamp từng từ, chỉ audio từng câu. Giới hạn ghi âm đề xuất 60 giây/câu, cấu hình sau audit; dừng an toàn, giữ bản ghi thành công khi đánh giá lỗi.

### T07 — Audio mẫu theo câu

Nghe cả bài qua Gemini gom các câu liền nhau theo thứ tự phiên bản hiện tại, với giọng đang chọn và tốc độ phát 0.85×–1.25× (bước 0.05×). Mỗi request mang tối đa 480 ký tự để chừa khoảng trống dưới trần WAV 3 MiB. Câu dài được chia theo ranh giới từ khi có thể. Đoạn nhiều câu và phần của câu dài dùng cache riêng, được kiểm tra phạm vi và nội dung theo phiên bản. Audio một câu đầy đủ vẫn dùng được cho luyện nghe và dùng lại khi phát cả bài từ cache. Chỉ thao tác Tạo phần thiếu và phát gửi các đoạn chưa có audio đến Gemini. Trình phát dừng khi rời Reader, chuyển nền hoặc gặp lỗi và giữ những đoạn đã lưu.

Cài đặt và bộ chọn giọng Gemini của trình phát câu có nút nghe thử riêng cho Kore, Puck và Aoede. Mỗi giọng đọc cùng một câu mẫu tiếng Anh. Lần đầu người dùng bấm nghe thử, app gửi câu mẫu đã công bố tới Gemini và lưu WAV trong cache audio local theo hồ sơ, giọng, model và câu mẫu. Mở bộ chọn và nghe lại bản đã lưu không gọi Gemini. Nghe thử không đổi giọng đang chọn. Audio mẫu tái tạo được, nằm ngoài backup dữ liệu học.

Reader cho tạo audio một câu bằng Gemini key cá nhân. Model `gemini-3.8-flash-lite-tts` trả WAV PCM 24 kHz, mono, 16 bit qua `generateContent`. Dùng giọng đã cấu hình hoặc `Kore` nếu chưa chọn. Audio đã lưu phát local và dùng được khi mất mạng. iOS dùng AVAudioPlayer và Android dùng MediaPlayer. Player lấy trạng thái và thời gian từ native, hỗ trợ phát, tạm dừng, tua, lặp và đổi tốc độ. Khi đổi câu hoặc rời Reader, phiên phát cũ được giải phóng. Quyết định triển khai (`../base-docs/decisions/ADR-0010-reference-audio.md` — tham chiếu repo cũ) · [Tài liệu Gemini TTS](https://ai.google.dev/gemini-api/docs/speech-generation).

Trình phát cả bài dùng chung nút phát/tạm dừng, nghe lại phần đang phát, dừng và thanh tua theo thời lượng đo được. Người học chọn số câu hoặc phát từ câu đang đọc, và có nút Lặp cả bài. Khi bật lặp, sau mỗi lượt phát xong trình phát chờ 5 giây rồi mới phát lại từ đầu. Bấm Dừng trong khoảng chờ hủy vòng kế tiếp. KittenTTS theo từng câu. Gemini theo đoạn, hiện phạm vi câu và dùng cache bắt đầu đúng câu khi nhảy. Nếu chỉ có WAV của cả đoạn và thiếu audio từ câu đã chọn, app yêu cầu người dùng bấm tạo riêng. Lần tạo lại chỉ tạo từ câu đó đến cuối đoạn hiện tại và giữ nguyên nhóm/cache phía sau.

> **Ghi chú tương lai (hoãn):** Hỗ trợ nghe thụ động cả bài khi ẩn app hoặc tắt màn hình chưa được kích hoạt trong bản hiện tại (cần nâng cấp `UIBackgroundModes: audio` / `AVQueuePlayer` trên iOS, Foreground Media Service trên Android và gỡ chặn `AppState` ở tầng player).

Trước khi tạo bằng Gemini, player hiện số request tối đa cho kế hoạch đang chọn. HTTP 429 dừng lượt phát/tạo ở đoạn bị chặn và giữ cache đã lưu. Khi người dùng bấm Tiếp tục phần còn thiếu, player tiếp tục đúng chỉ số đoạn đó trong phiên, kể cả khi hai đoạn cùng thuộc một câu. Chỉ tạo những đoạn còn thiếu trong phần tiếp tục.

**Bản thử một lượt Gemini:** Nút thử riêng áp dụng cho bài 2–8 câu và tối đa 480 ký tự. Gửi một request với gợi ý khoảng nghỉ giữa câu. App cắt các WAV theo buffer PCM khi có đúng số khoảng nghỉ dài, có tín hiệu hai phía và đủ âm thanh ở mọi đoạn. Mốc là ước lượng; playlist thử có cache riêng và chỉ dùng để nghe kiểm tra, không thay audio Chính tả hoặc Nghe–nói. Nếu thiếu hoặc thừa mốc, app dừng bản thử và không gọi lại tự động.

## UI/UX riêng
### S10 — Luyện nghe / Chính tả (Listening)
Task T07/T08 · [F05](F05_LISTENING.md) · materialId, segmentId.
```
H  < Luyện nghe                Câu 3/12
B  [Nghe] [Chép chính tả]
   [Audio chưa tạo / Đang tạo / Sẵn sàng]
   00:12 ━━━━━────── 00:32
   [Trước] [Phát/Dừng] [Sau]
   [Lặp] [Nghe lại] [Tốc độ v]
   [Hiện transcript]
   [Transcript hoặc input chính tả]
F  [Nộp bài] (chỉ chính tả)
```
- C08; audio cache miss nút Tạo audio, online yêu cầu rõ; offline cache phát bình thường. Duration thật, seek chỉ nếu native hỗ trợ; không fake waveform. Đổi câu dừng audio trước. Dictation ẩn transcript mặc định; bật hiện rõ ràng, đánh dấu trợ giúp nếu hỗ trợ theo F05; nộp local mở S12 với token diff. Lỗi file thiếu nút tạo lại; tốc độ disabled có giải thích nếu không hỗ trợ. Khi T08, mở S10 trực tiếp từ Reader. Lưu nháp trước khi đổi câu hoặc quay lại nếu cần. Câu gốc được ẩn khi mở hoặc đổi chế độ; người học có thể hiện lại bằng nút rõ ràng.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
