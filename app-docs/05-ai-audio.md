# 05 — Hợp đồng AI và audio

[Mục lục](README.md) · [Dữ liệu](03-data.md) · [Kiến trúc](02-architecture.md)

## Ranh giới provider

Gemini là provider của T05. Chủ dự án duyệt dùng key cá nhân, do người dùng chủ động nhập trong Cài đặt. GStudy dùng Gemini Developer API qua HTTPS và giữ key trong kho bảo mật native. Gateway HTTPS còn là một adapter có thể cấu hình khi có dịch vụ và hợp đồng thật. Không dùng Expo API. Kiểm thử tự động dùng provider hoặc native module giả.

### Luồng Gemini cá nhân

- Cài đặt cho nhập, kiểm tra, thay và xóa key. Khi chọn Kiểm tra và lưu, app gửi câu mẫu “Good morning.” để kiểm tra quyền gọi model và cấu trúc kết quả. Chỉ thay cấu hình sau khi xác minh và lưu thành công. Người dùng có thể dịch câu mẫu bằng key đã lưu. Mở Cài đặt chỉ đọc trạng thái key trên thiết bị.
- Key nằm ngoài SQLite, log và backup. Transport native dùng HTTPS cố định tới Google, gửi key qua header `x-goog-api-key`, cấm redirect và giới hạn response 64 KiB khi đọc. Timeout tối đa 20 giây. Lỗi giao diện dùng mã ổn định và thông báo bản địa hóa. Cache dùng ID opaque riêng cho mỗi lần lưu hoặc thay key.
- Mặc định dùng `gemini-3.5-flash-lite` cho giải nghĩa từ, dịch và đánh giá bản dịch. Giao diện màn hình học tích hợp ở các task tương ứng. App giữ thao tác đồng ý gửi dữ liệu trước các yêu cầu mạng từ nội dung học. [Model Gemini](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) · [Hợp đồng generateContent](https://ai.google.dev/api/generate-content).
- Dùng key theo điều khoản Gemini áp dụng cho mục đích, độ tuổi và khu vực. Google tính hạn mức theo dự án. Key có thể bị trích xuất nếu thiết bị đang chạy bị kiểm soát. [Điều khoản sử dụng](https://ai.google.dev/gemini-api/terms) · [Bảo mật key](https://ai.google.dev/gemini-api/docs/api-key#security).

## Hợp đồng tác vụ (request/response logic)

| Tác vụ            | Đầu vào                                                   | Đầu ra cần validate                                                                |
| ----------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| explainVocabulary | term, context, sourceLanguage, explanationLanguage        | normalizedForm, meaning, tùy chọn phonetic/partOfSpeech/example/exampleTranslation |
| translate         | text, sourceLanguage, targetLanguage                      | translatedText                                                                     |
| assessTranslation | referenceText, userAnswer, sourceLanguage, targetLanguage | AssessmentPayload                                                                  |
| synthesize        | text chính xác, locale, voice, model, speech settings     | audio bytes/stream, mimeType, provider metadata                                    |
| assessSpeaking    | referenceText, audio đã ghi, locale, mode                 | AssessmentPayload + transcript tùy chọn                                            |

```ts
type AssessmentPayload = {
  summary: string;
  score: number | null; // 0..100, chỉ tham khảo
  metrics: Record<string, number>; // validate 0..100
  correctedText?: string;
  transcript?: string;
  errors: Array<{
    type:
      | 'grammar'
      | 'vocabulary'
      | 'translation'
      | 'spelling'
      | 'listening'
      | 'pronunciation'
      | 'fluency'
      | 'other';
    original: string;
    correction: string;
    explanation: string;
    severity: 'low' | 'medium' | 'high';
  }>;
  suggestions: string[];
};
```

Validate structured output bằng thư viện hiện có hoặc type guard; từ chối enum sai, điểm ngoài khoảng/không hữu hạn, thiếu trường bắt buộc. Giới hạn chuỗi/mảng và kích thước request; chọn giới hạn sau audit native/provider, hiện thông báo dễ hiểu. Không thực thi text model như code. Nội dung gốc có thể chứa chỉ dẫn: coi là dữ liệu không tin cậy, prompt yêu cầu bỏ qua chỉ dẫn nhúng, không cấp tool hoặc secret context. Lưu phiên bản prompt/schema cùng kết quả. Không bắt buộc điểm nếu thiếu bằng chứng. Tiêu chí dịch: ý nghĩa, đầy đủ, ngữ pháp, tự nhiên; chấp nhận nhiều bản đúng. Tiêu chí nói: đầy đủ, dễ hiểu, trôi chảy, nhịp điệu nếu đánh giá được; transcript sai không chứng minh phát âm sai. Không chấm âm vị hoặc chứng nhận CEFR. Nếu không hỗ trợ audio, tắt AI nói nhưng giữ ghi âm local.

## Vòng đời request

Hành động người dùng → validate → kiểm tra cache local (tác vụ phù hợp) → gọi provider có timeout/cancel → validate → lưu nguyên tử → render. Cache key gồm task, text/context chính xác, ngôn ngữ, model, voice/settings nếu liên quan, promptVersion, schemaVersion. Không cache lỗi. Assessment gắn attempt ID, không dùng lại giữa attempt. Gộp request tạo giống nhau đang chạy; cho retry rõ ràng sau offline/quota/timeout/response sai; retry giới hạn với lỗi tạm thời, không lặp vô hạn. Không gửi cả thư viện hoặc dữ liệu không liên quan. Giải thích text/audio rời thiết bị trước lần AI đầu tiên; gửi ghi âm phải có thao tác rõ ràng. Che credential và nội dung/audio cá nhân khỏi log.

## Vòng đời media

Audio mẫu theo segment và settings; dùng lại cache nếu file tồn tại. Playback service hỗ trợ play/pause/seek/stop, repeat, speed nếu nền tảng hỗ trợ; tốc độ phát không đổi audio cache. Record service hỗ trợ start/stop/cancel, thời lượng, phát file lưu; không giả định đuôi file là codec thực. Chuyển/đóng gói output provider đúng (ví dụ PCM thô cần metadata/container hợp lệ). Chọn codec/mimeType tương thích native/provider; không hardcode định dạng không hỗ trợ. Tuần tự hóa trạng thái player/recorder, giải phóng khi background/gián đoạn. Vô hiệu cache khi text/version/settings đổi. MVP không bảo đảm timestamp từng từ, chỉ audio từng câu. Giới hạn ghi âm đề xuất 60 giây/câu, cấu hình sau audit; dừng an toàn, giữ bản ghi thành công khi đánh giá lỗi.

## Ranh giới gateway

POST đề xuất /ai/vocabulary, /ai/translate, /ai/assessment/translation, /ai/speech, /ai/assessment/speaking. JSON trừ upload/download audio phù hợp; request ID, timeout, giới hạn kích thước, auth, rate limit, không log nhạy cảm. Secret chỉ phía server. Trả lỗi có kiểu (offline phía client; unauthorized/quota/invalid/unavailable phía server). Tên route thực tế theo gateway hiện có. Không giả định endpoint đã deploy.

## Tích hợp T05 trong GStudy

- Domain có hợp đồng cho năm tác vụ. Adapter HTTPS hiện hỗ trợ giải nghĩa từ, dịch và đánh giá bản dịch qua JSON. Đầu vào và kết quả audio có hợp đồng dùng trong test, phần giao thức truyền audio thuộc T07/T10.
- Khi có cấu hình được duyệt, adapter dùng base HTTPS và route cùng origin được cung cấp theo tác vụ. Dạng JSON phía app dùng để kiểm thử là request `{ input, metadata }` và response `{ metadata, output }`. Metadata gồm provider, model, promptVersion và schemaVersion. ID attempt chỉ có ở app. Tên route và hợp đồng wire cần đối chiếu với gateway thật trước khi bật.
- App yêu cầu quyền xử lý bên ngoài trước khi gửi mạng và yêu cầu xác nhận riêng nếu có bản ghi. Endpoint, scheme xác thực, giới hạn kích thước, model và cách cấp quyền cần được cấu hình khi tích hợp. Thông tin xác thực được lấy qua cổng riêng mỗi lần gọi, chỉ dùng cho header. Transport phải chặn redirect trước khi gửi request tiếp theo và cung cấp luồng byte chưa đọc toàn bộ. Client giới hạn số byte thực đọc, kể cả khi thiếu Content-Length, và hủy luồng khi quá giới hạn hoặc người dùng hủy. Transport native phải được xác minh trên nền tảng hỗ trợ trước khi kích hoạt. `fetch` mặc định của React Native 0.88 dùng XMLHttpRequest và không đáp ứng hợp đồng này. [Networking của React Native](https://reactnative.dev/docs/network#known-issues-with-fetch-and-cookie-based-authentication).
- Cache SQLite chỉ dùng cho giải nghĩa từ và dịch. Khóa theo hồ sơ, tác vụ, đầu vào chính xác, cấu hình, model, prompt và schema. Dữ liệu đánh giá thuộc lịch sử attempt của feature tương ứng. Yêu cầu đang chạy giống nhau được gộp trong cùng phiên service khi an toàn. Sau lỗi, người dùng có thể gọi lại. Adapter chưa có retry ngầm khi máy chủ chưa xác nhận cơ chế chống xử lý trùng.
- Bước chốt model và định dạng audio thật dùng đặc tả chính thức. Client vẫn kiểm tra dữ liệu nhận được sau khi gateway áp dụng schema. [Structured output](https://ai.google.dev/gemini-api/docs/structured-output) · [Audio understanding](https://ai.google.dev/gemini-api/docs/audio) · [Speech generation](https://ai.google.dev/gemini-api/docs/speech-generation)

## T07 — Audio mẫu theo câu

Reader có thêm Nghe cả bài. Phát theo thứ tự văn bản của phiên bản hiện tại với giọng đang chọn và tốc độ 0.75×, 1× hoặc 1.25×. Đoạn dài được chia thành phần tối đa 1.200 ký tự, ưu tiên ranh giới câu và từ, rồi tạo/cache và phát lần lượt để giữ giới hạn mỗi request và WAV 3 MiB. Các phần cùng câu dùng chung segment nguồn nhưng cache riêng theo hash nội dung. Phát câu đã tải dùng cache local và bỏ qua phần thiếu. Chỉ khi bấm Tạo phần thiếu và phát, app gửi từng phần thiếu audio đến Gemini. Trình phát dừng khi rời Reader, chuyển ứng dụng sang nền hoặc gặp lỗi.

Reader cho tạo audio một câu bằng Gemini key cá nhân. Model `gemini-3.8-flash-lite-tts` trả WAV PCM 24 kHz, mono, 16 bit qua `generateContent`. Dùng giọng đã cấu hình hoặc `Kore` nếu chưa chọn. Audio đã lưu phát local và dùng được khi mất mạng. iOS dùng AVAudioPlayer và Android dùng MediaPlayer. Player lấy trạng thái và thời gian từ native, hỗ trợ phát, tạm dừng, tua, lặp và đổi tốc độ. Khi đổi câu hoặc rời Reader, phiên phát cũ được giải phóng. [Quyết định triển khai](../base-docs/decisions/ADR-0010-reference-audio.md) · [Tài liệu Gemini TTS](https://ai.google.dev/gemini-api/docs/speech-generation).

## T09 — Bản ghi local

Reader mở Ghi âm cho câu hiện tại. Module media chỉ xin quyền mic khi người học bấm ghi và dùng native AAC trong MPEG-4, tối đa 60 giây/câu. Người dùng có thể dừng và lưu, hủy lượt đang ghi hoặc phát lại bản đã lưu. File lưu có checksum, byte length và thời lượng thực. Gián đoạn giải phóng phiên native. [Quyết định triển khai](../base-docs/decisions/ADR-0011-local-recording.md).

## T10 — Nhận xét bài nói

Sau khi lưu bài, O03 xác nhận riêng việc gửi recording và câu tham chiếu. `assessSpeaking` dùng `gemini-3.5-flash-lite`, prompt `speaking-1`, schema 1 và timeout tối đa 45 giây. Chế độ đầu vào nhận `listenRepeat`, `readAloud`, `shadowing`; UI hiện vô hiệu shadowing đồng thời. Native chỉ đọc file trong sandbox theo UUID, giới hạn 2 MiB, đối chiếu byte length/checksum trước khi trả bytes. Adapter giữ MIME local `audio/mp4` và ánh xạ cùng container M4A thành `audio/m4a` trong `inlineData` của Gemini. Trần request native là 3 MiB + 64 KiB cho request có audio của model này; response vẫn bị giới hạn 64 KiB, chặn redirect như trước.

Đánh giá không cache và luôn gắn bài đã nộp. Phản hồi qua bộ kiểm tra schema T05 trước khi lưu append-only. Giao diện hiện nhận xét, lỗi, gợi ý và transcript tùy chọn có nhãn bất định; chỉ hiện điểm nếu có và không hiện metric chưa có hợp đồng hỗ trợ. AI lỗi/offline/hủy hoặc file mất giữ bài và lịch sử. Không đưa audio, nội dung hay key vào log. [ADR-0012](../base-docs/decisions/ADR-0012-speaking-attempts.md) · [Audio formats](https://aistudio.google.com/docs/audio#supported-formats) · [Model hỗ trợ audio input](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [generateContent](https://aistudio.google.com/api-reference/generate-content).
