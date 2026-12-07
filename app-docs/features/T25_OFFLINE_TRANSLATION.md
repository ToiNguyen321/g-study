# T25 — Dịch văn bản Anh–Việt offline

<!-- feature-meta:start -->
```json
{
  "featureId": "T25",
  "specVersion": "0.1.0",
  "ownerTasks": [
    "T25"
  ],
  "dependsOn": [
    "T24_OFFLINE_AI_FOUNDATION.md",
    "F04_TRANSLATION.md",
    "F02_READER.md"
  ],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
P0: người học dịch câu, cụm và cả bài không cần key/mạng sau khi tải model. ML Kit Translation thường là ứng viên chính, không dùng ML Kit GenAI. T25 sở hữu delta dịch offline và quản lý model dịch; F04/T06 vẫn sở hữu Translation, attempt, draft và lịch sử; F02 sở hữu Reader, T18 dictionary lookup, T28 đánh giá dịch. Không tạo điểm AI từ dịch máy, không thay bản dịch T21 đã biên tập. T24 gate tương thích trước dependency.

## 2. Nghiệp vụ
- EN↔VI theo profile hiện có; rõ chiều, không tự detect rồi đổi đề. Check exact input/segment version, owner/profile; từ/cụm chọn từ Reader có thể dịch nếu không có nghĩa từ điển hoặc người dùng chọn Dịch, không ghi giả nghĩa dictionary/IPA. Mặc định ưu tiên bản dịch đã lưu (manual/catalog/history được phép hiển thị), tạo mới chỉ khi user yêu cầu, không overwrite bản thủ công hoặc catalog nếu chưa confirm. Dịch không tự tạo vocabulary/assessment.
- Thiếu model: cho tải explicit, Wi-Fi default, thông báo khoảng 30 MB/model theo SDK, size tổng kiểm tra khả năng SDK báo; không giả số byte. SDK quản lý file, không rehost/copy model. iOS native download notifications, Android RemoteModelManager/Translator, enumerate installed models theo API thật; nếu SDK không cancel/delete ngay thì báo đúng. Xóa không xóa Translation, người dùng có thể dịch lại sau tải. Không tự tải trong `translate()` khi readiness false; guard cả adapter/native.
- Dịch cả bài dùng flow hiện tại của Reader (`translate-all` theo status): bỏ quota/backoff Gemini cho local, không rewrite UI/DB. Chụp stable segment IDs/contentVersion/owner; từng câu (hoặc batch chỉ khi đảm bảo mapping) xử lý tuần tự; skip bản đã lưu mặc định; commit từng kết quả đã xác minh đúng scope với action ID/unique hiện có, hiển thị progress số câu thật. Cancel dừng tại boundary, giữ partial đã lưu, retry chỉ phần chưa có; source sửa/restore đổi generation dừng, không map nhầm offset. Không nối cả bài rồi tự split bản dịch. Input giới hạn đề xuất 2.000 UTF-16/request và tối đa 1 active job; nếu quá dài báo/chia theo ranh giới câu xác minh, không truncate. Dịch câu trực tiếp ưu tiên sau câu đang chạy; không block audio playback.
- Luyện dịch F04: lưu attempt trước đánh giá, VI→EN lấy bản dịch Việt thực đã lưu; nếu thiếu cho tạo/nhập trước mở draft. Đáp án tham khảo chỉ nhãn “Bản dịch tham khảo bằng máy”, hiển thị source/câu trả lời và gợi ý tự kiểm, không text-match score hoặc kết luận sai từ khác biệt. T28 chấm ngữ nghĩa độc lập; chưa sẵn sàng thì score null, vẫn giữ attempt.
- Attribution theo ML Kit Translation terms/Google Cloud Translation attribution áp dụng, không claim bản dịch do người biên soạn; không dùng nếu review điều khoản/SDK telemetry và đối tượng trẻ chưa đạt. Không gửi text học lên cloud; network chỉ tải model/telemetry đã khai báo. Không fallback Gemini.

## 3. UI/UX
### Bố cục
Reader giữ toolbar/công cụ câu/hiển thị song ngữ, action Dịch offline thay entry Gemini đã ẩn; sheet preview bản dịch, nguồn, sửa/lưu theo F04. Dịch cả bài giữ progress n/N và cancel. Settings > Tài nguyên offline > Dịch văn bản: cặp Anh–Việt, model status, dung lượng, tải/xóa, attribution, không cần key. S09/S12 giữ form và kết quả cũ; thêm bản tham khảo khi có, tách CTA đánh giá T28.
### Thao tác
Tap Dịch → nếu ready chạy → preview/save hoặc luồng commit đã duyệt; nếu missing mở sheet tải, không mất vị trí Reader/draft. User confirm overwrite; cancel không commit kết quả chưa xác nhận. Retry đúng câu/chiều/attempt; gỡ model xác nhận nếu không busy, lịch sử vẫn xem được. Back giữ draft theo F04. Không hiển thị button tải khi platform unsupported.
### Trạng thái
Missing, downloading/indeterminate, ready, processing, partial n/N, cancel, invalid input, unsupported, download/model error, stale version, no result, success. Lỗi localized, nút nhập tay luôn có. Font lớn, keyboard/footer, screen reader và theme theo shared UI.

## 4. Dữ liệu và tích hợp
Reuse Translation origin manual/ai và provider/model nullable hiện có; provider offline ID theo registry thật, không gắn nhãn Gemini. Nếu model version SDK không expose, ghi SDK version + model identifier có thật và unknown model revision; không bịa hash; không cache qua version không tương thích nếu chưa xác minh. Cache key exact input/owner/profile/pair/provider/version/schema; giữ Translation snapshot theo contentVersion. Không thêm bảng cho SDK model; readiness query SDK. Contract minh họa: `getStatus(pair)`, `download(pair,networkPolicy)`, `delete(pair)`, `translate(input,jobId)`, `close()`; map existing ports, không tạo interface trùng. Native bridge truyền string bounded, typed error; cancel token/generation; không network transport T05 cho inference. Backup F08 giữ bản dịch/lịch sử, không model. Không đổi migration 7 đã phát hành.

## 5. Thiết kế kỹ thuật
### Component và state
Reuse use case/DI T06, Reader translate-all và editor; native adapter Swift/ObjC++ hoặc Kotlin theo base. Chọn RN wrapper chỉ nếu maintain/license/New Architecture + quản lý model đủ; nếu không TurboModule nhỏ theo native conventions. Tách download lifecycle khỏi VM screen, một translator per direction được lease, close khi idle; không tạo per render/câu. Giới hạn cached translator tối đa 1 mặc định (hoặc 2 nếu benchmark tốt); không preload cả hai hướng. SDK tự quản lý model, không dùng generic installer T24.
### Lifecycle và chất lượng
Nguồn: [Android SDK](https://developers.google.com/ml-kit/language/translation/android) nêu API 23+ và dependency 17.0.3 tại ngày tra cứu; [iOS SDK](https://developers.google.com/ml-kit/language/translation/ios) chỉ 64-bit. Deployment target của GStudy là iOS 15.5 theo quyết định của chủ dự án. Podspec [GoogleMLKit 8.0.0](https://raw.githubusercontent.com/CocoaPods/Specs/master/Specs/b/e/b/GoogleMLKit/8.0.0/GoogleMLKit.podspec.json) trong hướng dẫn và [9.0.0](https://raw.githubusercontent.com/CocoaPods/Specs/master/Specs/b/e/b/GoogleMLKit/9.0.0/GoogleMLKit.podspec.json) đều yêu cầu iOS 15.5, phù hợp với minimum OS của GStudy. Podspec của cả hai phiên bản loại arm64 simulator, nên spike phải kiểm trên iPhone thật. Không tự nâng deployment target hoặc dùng SDK cũ thiếu support chỉ để build. Nếu No-Go, spike ứng viên dịch compact khác chỉ sau duyệt, không dùng LLM làm default. [Usage guidelines](https://developers.google.com/ml-kit/language/translation/translation-terms), [translation overview](https://developers.google.com/ml-kit/language/translation), [ML Kit terms](https://developers.google.com/ml-kit/terms). Kiểm quyền dùng với trẻ/telemetry trước release.

Benchmark đề xuất: 100 EN→VI + 100 VI→EN, bao gồm thành ngữ/phrasal verbs/phủ định/thì/số/ngữ cảnh, người review song ngữ không nhìn tên model. Rubric adequacy 0–2, fluency 0–2, critical semantic reversal/omission riêng; ≥85% câu đạt adequacy 2, ≥80% fluency 2, critical ≤2% và không lỗi nghiêm trọng ở fixture bắt buộc; báo theo chiều. Target warm p95 ≤1s/câu ≤150 ký tự, cold ready ≤3s, 30 câu ≤30s trên tier thấp, RSS incremental ≤150 MiB mục tiêu; đo Release thật, không tính download. Báo p50/p95, memory, model bytes, accuracy; không cắt text hoặc fake timing để đạt. Batch không block JS/scroll; close translator khi idle/memory warning theo T24.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T25.01 | Native SDK spike, compatibility/terms, model lifecycle | none | AC-01, AC-02 |
| T25.02 | Adapter/use case, cache, Reader dịch câu/cụm | T25.01 | AC-03 |
| T25.03 | Dịch cả bài, partial/cancel và luyện dịch | T25.02 | AC-04, AC-05 |
| T25.04 | Native quality/performance, backup và release QA | T25.03 | AC-06 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Native SDK hợp lệ trên platform được công bố, điều khoản/attribution review. Kiểm thử: pin dependency, Podspec/Gradle/Release build, no hidden min SDK change, airplane mode after model ready, network capture không gửi nội dung học; ghi SDK telemetry thực.
- AC-02 — Tải/gỡ/retry model SDK đúng state. Kiểm thử: no model → tap → confirm Wi-Fi → fail/retry → ready → restart offline → dịch → gỡ → lịch sử vẫn đọc; không auto download, no progress giả.
- AC-03 — Dịch đúng source/chiều và giữ manual/catalog. Kiểm thử: Reader chọn từ/câu → preview/edit/save → song ngữ/restart, cache scoped, confirm overwrite, invalid/stale/no model, no dictionary field giả; screen tests tại `__test__/`, fake adapter và SQLite thật.
- AC-04 — Dịch cả bài partial an toàn. Kiểm thử: 30 câu trộn manual/cache/missing, cancel ở câu 5, retry, duplicate tap, source edit, profile/restore race, progress thật, không đổi các bản đã lưu. Audio/scroll regression.
- AC-05 — Luyện dịch không điểm giả. Kiểm thử: hai chiều, thiếu đề Việt, lưu nháp, nộp offline, tham khảo nhiều đáp án đúng không auto mark wrong; T28 unavailable giữ null score, retry đánh giá cùng attempt.
- AC-06 — Corpus/target mục 5 và backup/native gate. Kiểm thử: 200 câu blind review, 30 cold/warm, low-tier device, airplane mode, cache/DB backup round-trip và upgrade, theme/a11y; report NOT RUN nếu thiếu.

## 8. Quyết định và giới hạn
ML Kit là ứng viên chưa được duyệt dependency, iOS min target và điều khoản là điều kiện Go/No-Go. Không thay manual fallback, không mở cloud, không dùng ML Kit GenAI. Dung lượng/timing là mục tiêu, chỉ status ghi evidence. T25 mở sau T24 contract/spike; T28 không bắt T25 chờ. Khi rollback disable translation provider, bản dịch đã lưu và draft không mất.
