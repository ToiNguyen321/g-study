# T25 — Dịch văn bản Anh–Việt offline

<!-- feature-meta:start -->
```json
{
  "featureId": "T25",
  "specVersion": "0.1.7",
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
- Model đã tải do SDK lưu trên thiết bị và dùng lại qua các lần dịch/đổi câu/đổi chiều/đóng mở app; lấy installed registry của SDK làm nguồn readiness, không chỉ giữ boolean JS. Tải lại chỉ khi thật sự thiếu model (xóa model/dữ liệu app hoặc SDK không còn tài nguyên). Không gọi downloader nếu registry đã ready, không xóa model khi close translator/idle/unmount.
- Thiếu model: cho tải explicit qua Internet hiện tại sau xác nhận dung lượng/phí dữ liệu, thông báo khoảng 30 MB/model theo SDK, size tổng kiểm tra khả năng SDK báo; không giả số byte. SDK quản lý file, không rehost/copy model. iOS native download notifications, Android RemoteModelManager/Translator, enumerate installed models theo API thật; nếu SDK không cancel/delete ngay thì báo đúng. Xóa không xóa Translation, người dùng có thể dịch lại sau tải. Không tự tải trong `translate()` khi readiness false; guard cả adapter/native.
- Dịch cả bài dùng flow hiện tại của Reader (`translate-all` theo status): bỏ quota/backoff Gemini cho local, không rewrite UI/DB. Chụp stable segment IDs/contentVersion/owner; từng câu (hoặc batch chỉ khi đảm bảo mapping) xử lý tuần tự; skip bản đã lưu mặc định; commit từng kết quả đã xác minh đúng scope với action ID/unique hiện có, hiển thị progress số câu thật. Cancel dừng tại boundary, giữ partial đã lưu, retry chỉ phần chưa có; source sửa/restore đổi generation dừng, không map nhầm offset. Không nối cả bài rồi tự split bản dịch. Input giới hạn đề xuất 2.000 UTF-16/request và tối đa 1 active job; nếu quá dài báo/chia theo ranh giới câu xác minh, không truncate. Dịch câu trực tiếp ưu tiên sau câu đang chạy; không block audio playback.
- Luyện dịch F04: lưu attempt trước đánh giá, VI→EN lấy bản dịch Việt thực đã lưu; nếu thiếu cho tạo/nhập trước mở draft. Đáp án tham khảo chỉ nhãn “Bản dịch tham khảo bằng máy”, hiển thị source/câu trả lời và gợi ý tự kiểm, không text-match score hoặc kết luận sai từ khác biệt. T28 chấm ngữ nghĩa độc lập; chưa sẵn sàng thì score null, vẫn giữ attempt.
- Attribution theo ML Kit Translation terms/Google Cloud Translation attribution áp dụng: badge chính thức cạnh kết quả Google ML Kit, gồm Reader và editor; không gắn vào bản nhập tay/học liệu. Dùng asset short gốc 122 × 16 dp, color trên nền sáng, white trên nền tối, giữ tỷ lệ/màu, không thu nhỏ thêm. Trang attribution không nêu minimum bằng số; không gọi kích thước này là minimum pháp lý đã xác nhận. Nút inference “Dịch với Google (Offline)”; tên tính năng “AI dịch ngoại tuyến”, GStudy giữ nhận diện chủ đạo. Tiêu đề “Bản dịch tham khảo”, metadata “AI ngoại tuyến”; không coi kết quả là biên tập hoặc điểm bài làm. Chi tiết NMT/ML Kit, link dịch vụ, telemetry và disclaimer có trong Thông tin; không gửi văn bản tới dịch vụ dịch trực tuyến, network SDK có thể tải/cập nhật model và telemetry đã khai báo. Không fallback Gemini.

## 3. UI/UX
### Bố cục
Reader giữ toolbar/công cụ câu/hiển thị song ngữ; một action trực tiếp “Dịch với Google (Offline)” ở hàng công cụ câu. Khi model ready, câu chưa có bản dịch được dịch → lưu snapshot F04 → hiện ngay dưới câu, không mở editor/preview hay yêu cầu Áp dụng/Lưu lần nữa. Bản thủ công/catalog/đã lưu được hiển thị lại thay vì chạy SDK hoặc ghi đè. Bấm trên bản đang hiện để ẩn; muốn sửa/đổi bản đã lưu vẫn qua editor và xác nhận riêng theo F04. Dịch cả bài giữ progress n/N và cancel. Settings > Tài nguyên offline > AI dịch ngoại tuyến: cặp Anh–Việt, trạng thái, tải/gỡ gói dịch, thông báo lưu trên máy. Thông tin dung lượng ước tính, quyền riêng tư và giới hạn AI nằm trong mục Thông tin thu gọn, không trình bày API key/SDK trong luồng chính. S09/S12 giữ form và kết quả cũ; thêm bản tham khảo khi có, tách CTA đánh giá T28.
### Thao tác
Tap action câu Dịch với Google → nếu ready chạy một lần, khóa tap trùng/loading rồi commit bản mới và hiện inline; nếu missing mở sheet tải, không mất vị trí Reader/draft. User confirm overwrite; cancel không commit kết quả chưa xác nhận. Retry đúng câu/chiều/attempt; gỡ model xác nhận nếu không busy, lịch sử vẫn xem được. Back giữ draft theo F04. Không hiển thị button tải khi platform unsupported.
### Trạng thái
Missing, downloading có tiến độ đo được hoặc indeterminate theo capability SDK, ready, processing, partial n/N, cancel, invalid input, unsupported, download/model error, stale version, no result, success. Lỗi localized, nút nhập tay luôn có. Font lớn, keyboard/footer, screen reader và theme theo shared UI.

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

Delta v0.1.1 ngày 08/12/2026 theo yêu cầu chủ dự án: Reader dịch/lưu/hiện bản mới trong một action; editor riêng vẫn bảo vệ draft/manual/catalog. Compact attribution bỏ caption lặp, giữ badge Google bắt buộc. Tài nguyên SDK được dùng lại qua restart, không tải theo từng lần dịch. Không đổi schema, SDK, model hay đánh giá bài dịch. Nguồn kiểm tra: [ML Kit guidelines](https://developers.google.com/ml-kit/language/translation/translation-terms), [Google attribution](https://docs.cloud.google.com/translate/attribution).

Lịch sử v0.1.2 (đã được v0.1.3 thay thế) ngày 08/12/2026 theo yêu cầu rõ của chủ dự án: dùng nhãn AI, bỏ badge và tên Google ở luồng dịch, gồm Reader; gọn nội dung tài nguyên và gom chi tiết vào Thông tin. Giữ nguyên engine ML Kit, provider ID và nguồn gốc snapshot nội bộ. **BLOCKER phát hành:** yêu cầu attribution của upstream vẫn áp dụng; yêu cầu đổi UI không phải quyền miễn điều khoản. Cần giải quyết attribution với upstream hoặc thay engine đã được duyệt trước phát hành; không coi delta này là release approval.

Delta v0.1.3 ngày 08/12/2026 thay thế quyết định bỏ attribution của v0.1.2 theo bộ nội dung mới do chủ dự án cung cấp: khôi phục badge chính thức và nhãn action Google (Offline), giữ tên AI dịch ngoại tuyến, mô tả ngắn và metadata AI ngoại tuyến. Mô tả chi tiết: “Sử dụng mô hình dịch máy neural (NMT) của Google ML Kit, chạy trực tiếp trên thiết bị, không gửi văn bản đến dịch vụ Google Translate trực tuyến. Hoạt động không cần Internet sau khi tải mô hình.” Điểm chặn do quyết định bỏ attribution v0.1.2 không còn áp dụng khi tuân thủ delta này; các gate chất lượng/telemetry/audience và release approval riêng vẫn giữ.

Delta v0.1.4 ngày 08/12/2026 theo yêu cầu hiển thị dung lượng tải của chủ dự án: Tiến độ tải ML Kit xuất tùy chọn trong status, tương thích binary cũ. iOS đọc NSProgress thật; chỉ gọi là byte khi kind=NSProgressKindFile, nếu là units chỉ hiện phần trăm. Android SDK hiện không expose byte progress: giữ indeterminate và thêm thời gian chờ, không quét private SDK file hay giả phần trăm. Poll khi đang tải/foreground, cleanup khi unmount, không tự tải hoặc giả hủy SDK. Không thay engine/branding hoặc lưu lịch sử.

Delta v0.1.5 ngày 08/12/2026 theo báo lỗi tải mãi trên iPhone và xác nhận máy dùng 4G/5G: mỗi lần tải mở xác nhận mạng với Hủy / Chỉ Wi-Fi / Cho phép 4G/5G (cảnh báo phí); không giữ toggle ẩn hoặc tự dùng cellular. iOS dùng NWPathMonitor native trên worker hiện có, từ chối trước khi gọi SDK nếu mất mạng hoặc Wi-Fi-only trên cellular, trả lỗi localized và cho retry sau xác nhận mới. Nếu đang tải mà mạng đổi, status mô tả waitingForWifi/waitingForNetwork thật. Tải tương tác dùng allowsBackgroundDownloading=NO để không bị hoãn theo lịch background; rời màn hình trong app vẫn giữ SDK task, app background có thể tạm dừng, không giả hủy hoặc khởi chạy lượt trùng. Readiness thật của installed registry được dùng để settle promise nếu terminal notification bị lỡ; không coi progress=100% là model ready. Không thêm dependency hoặc đổi SDK, model, attribution, DB hoặc quyền mạng của lượt đang chạy.

Delta bổ sung 10/12/2026: SDK-managed download không giữ khóa writer của gói app-managed T14/T26/T28 vì SDK sở hữu private store và Android không có API hủy đáng tin cậy. Kiểm tra native connectivity trước SDK request, chờ tối đa120 giây hoặc dừng chờ/mất mạng; UI giải thích rõ SDK có thể tiếp tục nền, không gọi đó là hủy transfer. Theo dõi/rejoin cùng SDK Task cho retry, không tạo request trùng; late completion chỉ cập nhật SDK registry, không giữ global app download lock. Inference vẫn giữ lease tới native settle theo T24, remove vẫn giữ guard riêng.


Delta v0.1.7 — sửa tải bị kẹt và hiển thị tiến độ, 10/12/2026, theo xác nhận chủ dự án:

- Xác nhận Hủy/Tải qua Internet hiện tại, áp dụng cả hotspot/cellular; bỏ lựa chọn Wi-Fi-only trong UI. Model khác chỉ đồng bộ hộp thoại mạng, giữ nguyên downloader/lifecycle.
- Android dùng RemoteModelManager public API để kiểm readiness trước mỗi lượt explicit: model đã cài được dùng lại; model thiếu thì deleteDownloadedModel dọn SDK loader/task dở trước khi download với điều kiện mới. Translate17.0.3 có khả năng hủy pending loader qua API này (đã đối chiếu artifact và smoke trên OPPO), thay nhận định cũ không thể phục hồi task SDK. Không dùng internal API/reflection/private prefs/file hoặc model tải ngoài SDK. restartDownload chỉ cho Android retry sau timeout/đổi policy; ticket fence callback task cũ để không giải phóng task mới. Stop-wait vẫn chỉ dừng UI wait, không giả hủy transfer.
- Android đọc progress bytes/state qua public DownloadManager metadata chỉ trong UID app: bind duy nhất row mới sau request, nếu không xác định duy nhất/không có quyền metadata thì giữ unknown. Hiện Translation là client DownloadManager duy nhất của app; nếu thêm client phải chuyển sang binding request-ID tường minh, không gán bừa row. Không đọc/đếm file SDK; model readiness vẫn theo registry, không theo100%. Có preparing/downloading/waiting/installing.
- UI gói dịch dùng thanh indeterminate chạy liên tục nếu chưa đo byte; Reduce Motion dùng indicator tĩnh. Không tạo KB/phần trăm giả. Khi có progress thật thì hiện MiB/% đo được. Đồng hồ bắt đầu ở task owner, đóng/mở modal chỉ subscribe; chỉ lượt mới/restart mới có mốc mới. Các consumer shared khác giữ presentation cũ mặc định.
-120giây là idle timeout không nhận được tiến độ tăng, không phải hard deadline toàn lượt; byte/unit tăng giữ lượt khỏe sống lâu hơn2phút. Unknown progress quá hạn vẫn dừng UI wait và cho restart explicit; không tuyên bố đã hủy SDK.
- Regression: Android retry timeout/policy, callback cũ, healthy transfer>120s, offline/network loss, same-task stop/rejoin; screen confirmation/draft preservation; task-owned elapsed across remount, indeterminate no numeric accessibility value, other consumers unchanged. Native progress/retry/dịch thật kiểm trên máy, ghi bằng chứng và giới hạn tại status. Không thay DB, engine/SDK version hoặc lifecycle model khác.
