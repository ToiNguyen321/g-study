<!-- legacy-spec: {"featureId":"AI_PROVIDER","ownerTasks":["T05"]} -->
# AI Provider — hợp đồng tích hợp T05


> Delta 08/12/2026 — chủ dự án yêu cầu loại hoàn toàn Gemini và không giữ luồng tương thích vì app chưa public. Các phần Gemini BYOK/TTS/alignment bên dưới là contract lịch sử, được thay bởi T24 v0.1.3; T14/T25/T26/T27/T28 sở hữu capability offline hiện hành. Không bật lại provider/route/key hoặc tải Sherpa từ tài liệu cũ.
**Task:** T05; **Phụ thuộc:** T01; **Sở hữu:** AI gateway/Gemini BYOK, AICache, S18/O03. Không sở hữu nghiệp vụ dịch/nói/TTS của feature tiêu thụ.

## Ranh giới provider

Gemini là provider của T05. Chủ dự án duyệt dùng key cá nhân, do người dùng chủ động nhập trong Cài đặt. GStudy dùng Gemini Developer API qua HTTPS và giữ key trong kho bảo mật native. Gateway HTTPS còn là một adapter có thể cấu hình khi có dịch vụ và hợp đồng thật. Không dùng Expo API. Kiểm thử tự động dùng provider hoặc native module giả.

### Luồng Gemini cá nhân

- Cài đặt cho nhập, kiểm tra, thay và xóa key. Khi chọn Kiểm tra và lưu, app gửi câu mẫu “Good morning.” để kiểm tra quyền gọi model và cấu trúc kết quả. Chỉ thay cấu hình sau khi xác minh và lưu thành công. Người dùng có thể dịch câu mẫu bằng key đã lưu. Mở Cài đặt chỉ đọc trạng thái key trên thiết bị.
- Key nằm ngoài SQLite, log và backup. Transport native dùng HTTPS cố định tới Google, gửi key qua header `x-goog-api-key`, cấm redirect và giới hạn response 64 KiB khi đọc. Timeout tối đa 20 giây. Lỗi giao diện dùng mã ổn định và thông báo bản địa hóa. Cache dùng ID opaque riêng cho mỗi lần lưu hoặc thay key.
- Mặc định dùng `gemini-3.5-flash-lite` cho giải nghĩa từ, dịch và đánh giá bản dịch. Giao diện màn hình học tích hợp ở các task tương ứng. App giữ thao tác đồng ý gửi dữ liệu trước các yêu cầu mạng từ nội dung học. [Model Gemini](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) · [Hợp đồng generateContent](https://ai.google.dev/api/generate-content).
- Dùng key theo điều khoản Gemini áp dụng cho mục đích, độ tuổi và khu vực. Google tính hạn mức theo dự án. Key có thể bị trích xuất nếu thiết bị đang chạy bị kiểm soát. [Điều khoản sử dụng](https://ai.google.dev/gemini-api/terms) · [Bảo mật key](https://ai.google.dev/gemini-api/docs/api-key#security).

## Tạm ẩn Gemini theo bản build (07/12/2026)

Theo yêu cầu chủ dự án, `hideGemini` mặc định là `true`. Cài đặt Gemini, báo cáo học tập, điều khiển gửi dữ liệu để dịch, gợi ý, tạo âm thanh và chấm bài không xuất hiện. Không dùng cache giọng Gemini làm nguồn dự phòng. Adapter chặn request trước khi gọi module native, kể cả xác minh khóa và gọi từ cấu hình cũ. Khóa và dữ liệu đã lưu được giữ lại. Ghi âm, lưu bài, dịch thủ công, từ điển, audio ngoại tuyến và nội dung học trên thiết bị tiếp tục dùng được. Khi kiểm thử nhánh Gemini, dùng cấu hình test bật tính năng và provider giả. `hideGemini` điều khiển UI và adapter trong build phát triển. Mã nguồn bản public chỉ giữ hàm băm SHA-256 cho audio cũ ở module native và trả `unavailable` ở các thao tác Gemini. Điều kiện loại đường thực thi khỏi bản public thuộc [T24 BR-02 và AC-02](T24_OFFLINE_AI_FOUNDATION.md), bao gồm kiểm tra bundle và transport native.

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

## Ranh giới gateway

POST đề xuất /ai/vocabulary, /ai/translate, /ai/assessment/translation, /ai/speech, /ai/assessment/speaking. JSON trừ upload/download audio phù hợp; request ID, timeout, giới hạn kích thước, auth, rate limit, không log nhạy cảm. Secret chỉ phía server. Trả lỗi có kiểu (offline phía client; unauthorized/quota/invalid/unavailable phía server). Tên route thực tế theo gateway hiện có. Không giả định endpoint đã deploy.

## Tích hợp T05 trong GStudy

- Domain có hợp đồng cho năm tác vụ. Adapter HTTPS hiện hỗ trợ giải nghĩa từ, dịch và đánh giá bản dịch qua JSON. Đầu vào và kết quả audio có hợp đồng dùng trong test, phần giao thức truyền audio thuộc T07/T10.
- Khi có cấu hình được duyệt, adapter dùng base HTTPS và route cùng origin được cung cấp theo tác vụ. Dạng JSON phía app dùng để kiểm thử là request `{ input, metadata }` và response `{ metadata, output }`. Metadata gồm provider, model, promptVersion và schemaVersion. ID attempt chỉ có ở app. Tên route và hợp đồng wire cần đối chiếu với gateway thật trước khi bật.
- App yêu cầu quyền xử lý bên ngoài trước khi gửi mạng và yêu cầu xác nhận riêng nếu có bản ghi. Endpoint, scheme xác thực, giới hạn kích thước, model và cách cấp quyền cần được cấu hình khi tích hợp. Thông tin xác thực được lấy qua cổng riêng mỗi lần gọi, chỉ dùng cho header. Transport phải chặn redirect trước khi gửi request tiếp theo và cung cấp luồng byte chưa đọc toàn bộ. Client giới hạn số byte thực đọc, kể cả khi thiếu Content-Length, và hủy luồng khi quá giới hạn hoặc người dùng hủy. Transport native phải được xác minh trên nền tảng hỗ trợ trước khi kích hoạt. `fetch` mặc định của React Native 0.88 dùng XMLHttpRequest và không đáp ứng hợp đồng này. [Networking của React Native](https://reactnative.dev/docs/network#known-issues-with-fetch-and-cookie-based-authentication).
- Cache SQLite chỉ dùng cho giải nghĩa từ và dịch. Khóa theo hồ sơ, tác vụ, đầu vào chính xác, cấu hình, model, prompt và schema. Dữ liệu đánh giá thuộc lịch sử attempt của feature tương ứng. Yêu cầu đang chạy giống nhau được gộp trong cùng phiên service khi an toàn. Sau lỗi, người dùng có thể gọi lại. Adapter chưa có retry ngầm khi máy chủ chưa xác nhận cơ chế chống xử lý trùng.
- Bước chốt model và định dạng audio thật dùng đặc tả chính thức. Client vẫn kiểm tra dữ liệu nhận được sau khi gateway áp dụng schema. [Structured output](https://ai.google.dev/gemini-api/docs/structured-output) · [Audio understanding](https://ai.google.dev/gemini-api/docs/audio) · [Speech generation](https://ai.google.dev/gemini-api/docs/speech-generation)

## Dữ liệu
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| AICache | ownerId, task, cacheKey, schemaVersion, payload, createdAt | SQLite T05 dùng khóa SHA-256 và unique(ownerId,task,cacheKey) cho giải nghĩa từ và dịch. Payload là phản hồi đã kiểm tra, không gồm thông tin xác thực. Giữ media bằng tham chiếu ở task audio. Có thể xóa cache và loại khỏi backup. |

Index cache(task,cacheKey).

## UI riêng
### S18 — Cấu hình AI (AISettings logic)
Task T05/T12 · F08 · hợp đồng AI & Audio.
```
H  < Cấu hình AI
B  [Bật AI]
   Gemini API key [••••••]   [Thay/Xóa]
   [Kiểm tra và lưu] [Dịch câu mẫu]
   Trạng thái thực tế / lỗi
```
- BYOK đã được duyệt ở T05, key native secure storage; mở màn hình chỉ đọc trạng thái, không gọi mạng. Kiểm tra câu mẫu khi bấm; giữ key cũ nếu lỗi. Không log/backup key. Gateway chỉ hiển thị nếu có hợp đồng và config thật, không dựng UI giả. Không tự gửi nội dung học khi bật AI. Xác nhận O03 riêng cho audio.

### O03 — Xác nhận gửi audio AI
C10: “Gửi bản ghi để AI nhận xét?”; giải thích audio và văn bản tham chiếu gửi qua gateway/provider, lựa chọn “Chỉ lưu bài” và “Gửi nhận xét AI”. Không auto gửi khi bật AI. Offline giữ file và attempt; retry rõ ràng. Không nói audio không được lưu bởi provider nếu chưa xác minh.

## Nghiệm thu
Test validate, consent, cache owner, timeout/cancel, response/redirect/size, key secure storage, retry không mất draft. AI thật phải được bật chủ động.

## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
