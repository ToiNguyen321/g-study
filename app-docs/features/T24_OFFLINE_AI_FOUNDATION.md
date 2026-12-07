# T24 — Nền tảng AI offline, phân phối tài nguyên và hiệu năng

<!-- feature-meta:start -->
```json
{
  "featureId": "T24",
  "specVersion": "0.1.0",
  "ownerTasks": [
    "T24"
  ],
  "dependsOn": [
    "AI_PROVIDER.md",
    "T14_OFFLINE_TTS.md",
    "T18_OFFLINE_DICTIONARY.md",
    "F08_SETTINGS_BACKUP.md"
  ],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
P0 trước T13. Người dùng GStudy English-first (en-US, giải thích vi) học trên điện thoại phổ thông, không tài khoản, API key, backend hay cloud inference. Sau khi chủ động tải tài nguyên, AI hoạt động trong airplane mode. T24 sở hữu capability/lifecycle dùng chung ở mức tối thiểu, quy tắc tải model mới, ngân sách hiệu năng và spike liên nền tảng; không sở hữu logic dịch, chấm nói hoặc LLM (T25–T28). T05 tiếp tục sở hữu AI gateway/cache; T14 sở hữu TTS; T18 sở hữu dictionary; T07/T16 sở hữu alignment/player/background audio. Không tạo resource framework tổng quát hoặc rewrite DI.

Baseline theo manifest, lockfile và cấu hình native: RN 0.88.1 New Architecture, ONNX RN 1.24.3 với bản vá Yarn iOS, ORT C 1.30.0 pin trên iOS. Gradle của ONNX RN resolve ORT Android qua `latest.integration`, vì vậy version ORT Android phải lấy từ dependency resolution của build. T07 có khoảng 56 MB tài nguyên bundled. Sherpa-onnx mang ORT link tĩnh riêng trên iOS và Android arm64. Android x86 link động tới `libonnxruntime.so`. Basic dictionary 7.749.632 bytes bundled, Full 39.428.096 bytes (gzip 14.141.992), T21 bundle 30 bài/10 Deck/25 placement. `hideGemini=true` ẩn UI và chặn adapter trước native request. Ở snapshot trước T24.02, transport còn được đưa vào composition native iOS/Android. Xem [Implementation status](../IMPLEMENTATION_STATUS.md) cho bằng chứng theo snapshot. Các ngưỡng dưới đây là đề xuất cần chủ dự án duyệt, không phải benchmark.

## 2. Nghiệp vụ
- BR-01 — Core luôn hoạt động: cài mới/offline/thiếu model/thiết bị yếu vẫn Reader, lưu từ, review, nhập dịch, ghi âm, nghe cache offline hợp lệ, quiz/placement. Không preload model, tải mạng, xin quyền mic hoặc bắt setup khi bootstrap/onboarding. Giữ 5 tab và T19/T21. Mỗi capability phân biệt build permission, device support, resource state và job state; không phụ thuộc `hideGemini`/key. Access policy T22 P0 vẫn mở, không đồng nghĩa model sẵn sàng.
- BR-02 — Giữ cờ Gemini; không thêm toggle remote, không bypass qua deep link/restore/legacy key/cache hay fallback. Public Release không được chứa đường thực thi tích hợp Gemini; ưu tiên loại adapter/transport khỏi composition và bundle bằng cơ chế build phù hợp, giữ code nguồn riêng nếu cần development. Nếu cấu hình build không chứng minh được yêu cầu loại tích hợp, báo chủ dự án, không mặc nhiên coi flag đủ điều khoản. Không xóa lịch sử Assessment/Translation, audio hoặc key cũ tự động; không dùng cache Gemini làm fallback tự phát (giữ policy đã có), có quyết định riêng nếu xử lý credential/media lịch sử. T20 báo cáo Gemini ẩn, rule-based insights giữ nguyên.
- BR-03 — Phân phối: chỉ bundle tài nguyên nhẹ đã duyệt hiện có (dictionary Basic, catalog, notice, hướng dẫn IPA đã kiểm định); model ML Kit do SDK Google tải, Kitten do T14 quản lý; T26 ưu tiên pack EN cố định từ upstream nếu đủ artifact, nếu cần repack English-only thì GitHub Release riêng sau kiểm tra quyền; T28 GGUF upstream revision cố định. Không bundle weights mới vào IPA/AAB; native runtime vẫn có thể làm tăng size, phải đo. Không upload file người dùng, tự publish hoặc tạo catalog remote. Không bắt tải Whisper, System Speech hay LLM thứ hai.
- BR-04 — Tải chỉ sau tap + xác nhận dung lượng thực hoặc ước tính rõ nhãn; Wi-Fi mặc định, mạng di động opt-in. Kiểm tra free space (bytes tải còn lại + file giải nén/đích + bản cũ cần giữ + headroom 128 MiB đề xuất; dùng peak thực, không cộng hai lần nếu atomic rename cùng file); nếu không đủ báo dung lượng cần, giữ tài nguyên cũ. Job một tải model lớn tại một thời điểm; duplicate tap join hoặc disable. Không resume tự động qua restart; có thể resume user-triggered khi server hỗ trợ Range/ETag mạnh và revision không đổi, nếu không tải lại từ đầu. Hủy thực khi API hỗ trợ, nếu không chỉ báo đang dừng/chờ hoàn tất, không giả cancel. SDK-managed chỉ hiện progress thực hoặc indeterminate.
- BR-05 — App-managed descriptor được pin trong build/lockfile đã duyệt: id, modelVersion, engine compatibility, language, immutable source URL/revision, bytes nén/cài hoặc từng file, SHA-256, format, license/notice, allowlist host, provenance, max bytes/unpack bounds. Không `latest`/`main`/URL do model/user cung cấp. HTTPS, kiểm từng redirect (tối đa 5; HTTPS, host chính xác được xác minh, port 443, không credentials, không mang auth/cookie); Hugging Face có thể chuyển sang CDN/Xet, spike ghi host thực và pin allowlist, không wildcard hoặc URL signed hết hạn trong descriptor. Download streaming native vào staging app-private, kiểm byte cap ngay cả thiếu Content-Length, timeout/connect/idle bounded (đề xuất 15s/30s; tổng timeout theo size), checksum streaming; reject archive traversal/symlink/duplicate paths/bomb/file ngoài manifest; kiểm schema/format và smoke init trước activate. Atomic promotion + registry commit, giữ bản cũ qua crash/lỗi; recovery chỉ dọn staging/orphan do owner sở hữu. Không gửi request inference; SDK telemetry phải được rà riêng.
- BR-06 — Model lifecycle: lazy init; native worker không block JS/main, chỉ truyền ID/file path nội bộ và payload nhỏ; không PCM/weights Base64 qua bridge. Một heavy inference job active toàn app (TTS generation, pronunciation, LLM, alignment nếu nặng); playback đã cache/recording ưu tiên, không tự pause audio nền để chấm. Native coordinator nhỏ nếu cần, không điều phối UI/navigation, không thay queue T16; không gọi SDK khi chỉ mở Settings. Release runtime khi memory warning/idle (đề xuất 30s pronunciation, 15s LLM; tune qua đo), trước load heavy engine khác nếu an toàn; không unload khi lease còn active. Hủy tại boundary/callback fencing, native không interrupt được thì hoàn tất rồi bỏ kết quả và giải phóng; không nhận job mới tới khi native kết thúc. App mất active/restore/profile switch/source edit fence callback; không chạy inference mới nền. Cache bounded, no eager full DB, no global per-token progress render; dùng event throttle 100–250ms nếu có.

## 3. UI/UX
### Bố cục
Settings S17 > Tài nguyên offline: reuse row/card hiện có, T14 voice và T18 dictionary giữ màn riêng. Thêm entry Dịch offline, Chấm phát âm, Trợ lý ngôn ngữ (chỉ sau capability được duyệt); mỗi màn detail do owner T25/26/28 sở hữu. Không tab mới, không wizard bắt tải, không màn AI chung phức tạp. Danh sách nhẹ, chỉ đọc trạng thái khi mở, không load model. Hiển thị kích thước thực đang chiếm nếu xác minh được, phân biệt chưa biết / ước tính. Model LLM có cảnh báo dung lượng, RAM và yêu cầu thiết bị trước tải. Theme/locale vi/en, row touch ≥48dp; không dùng màu làm tín hiệu duy nhất.
### Thao tác
Tap row → detail → Tải/Cập nhật/Xóa theo owner; confirm Wi-Fi/bytes; hủy trước promote, retry đúng revision; active job không gỡ; sau hoàn tất quay lại screen nguồn bằng route hiện có, không tự gửi/chấm. Khi thiếu model trên Reader/Practice chỉ hiện một CTA tải hoặc nhập tay/lưu bài. Không bắt rời màn và mất draft. Không tạo link giả khi artifact chưa duyệt.
### Trạng thái
Missing, unsupported, feature disabled, downloading (bytes thật/indeterminate), verifying, installing, ready, busy, canceled, error/retry, corrupt/repair, removing; SDK state ánh xạ theo khả năng. No-space rõ ràng; offline không ngăn dùng pack ready. Native lỗi phải giữ học liệu; stale result không render. Focus/a11y, font lớn/dark/light, testID ổn định, progress không spam screen reader.

## 4. Dữ liệu và tích hợp
Tái sử dụng registry/lifecycle do T14/T18 sở hữu chỉ nếu abstraction đã ổn định. T18 cấm generic framework: không đổi manager dictionary; có thể chia sẻ primitive streaming/hash/path guard nếu đúng contract. ML Kit SDK là source of truth model ready; không tự inspect hay sửa file SDK. App-managed T26/T28 dùng app-private durable, exclude OS backup, staging/cache tái tạo được; không đặt model ready trong cache dễ eviction nếu không có reconcile. Persist metadata tối thiểu theo owner (resource ID/version/path tương đối/hash/bytes/install revision); không lưu path tuyệt đối vào user data. Registry device-local, không vào ZIP backup; restore fence/cancel jobs và reconcile model đang có, không auto tải. Cache T05 chỉ dùng translation/vocab theo owner/profile/input/provider/model/schema; Assessment append-only theo PRACTICE, không cache cross-attempt. Không thêm schema/migration nếu storage hiện tại đủ. Không truyền secret, path user, transcript/audio vào log; perf report chỉ ID QA/metric.

## 5. Thiết kế kỹ thuật
### Component và state
Domain/use cases giữ contract feature; capability resolver nhỏ (build enabled + supported + ready), adapter theo engine, native runtime lease/worker riêng. UI chỉ gọi VM/use case, không import SDK. Không tạo base class mọi provider hoặc rewrite AI Service, không import tất cả SDK eager trong JS. SDK native linked vẫn tăng binary, lazy JS import không loại native binary. Tách component khi trách nhiệm/lifecycle khác; shared UI primitives theo Engineering. Native ORT audit symbol/dependency/link map/ABI: ưu tiên reuse T14 ORT nếu C++ linkage thật khả thi, kiểm sherpa static-ORT riêng; không ép dùng chung bằng cách thay version gây regression. Nếu không reuse được, đo incremental binary/RSS và quyết định trước production; không load 2 bản ORT mới, không strip operator tùy tiện khi chưa chạy đủ model. Disable experimental GPU/NPU mặc định; chỉ bật theo device/benchmark.

### Lifecycle và chất lượng
Spikes độc lập: T25 SDK min iOS/Android/telemetry; T26 native C++/ZIPA license, file list và ABI, audio decode; T28 model/runtime text quality; T07 alignment footprint audit. Không nâng min SDK/RN tự động. T07 model ~56 MB đã bundle là cơ hội tối ưu lớn: audit xem còn caller cần với Gemini disabled; nếu không cần trong public build, đề xuất loại asset/native deps theo variant hoặc chuyển model tải theo nhu cầu, nhưng không làm hỏng audio cache/player và cần duyệt delta F05. Nếu cần, giữ và ghi lý do/size. Không xóa code hoặc asset chưa kiểm caller.

Ngân sách đề xuất, đo bản Release cùng thiết bị/fixture trước/sau; baseline chính là snapshot mới nhất với Gemini disabled, chưa có T24–T28. Không dùng debug, emulator hoặc laptop làm bằng chứng physical. Bảng là mục tiêu/điểm cần quyết định, không bảo đảm khả thi.

| Metric | Target đề xuất | Cách đo |
|---|---|---|
| App download size incremental T24–T27 | ≤25 MiB so baseline; T28 runtime riêng ≤20 MiB thêm; không weights mới | iOS thinned IPA/App Store estimate; Android bundletool per-device split; báo cả stripped native libs |
| Installed size incremental không model | ≤60 MiB T24–T27; T28 riêng ≤50 MiB | Fresh install storage và bundle actual bytes; không cộng cache |
| Core model download | ≤180 MiB (dịch + Kitten Nano + EN pronunciation, không tính T18 Full/T28) | Actual bytes từng file, không dùng model card thay số đo |
| Cold/warm start, Reader/Review p95 | Không regress >10% baseline | 30 cold + 30 warm, 30 flow mỗi thiết bị, cùng DB fixture |
| Idle RSS / UI | ≤10% tăng RSS core; không inference ở boot; JS long task mới >100ms = fail | Instruments/Android profiler, Hermes trace; frame jank report |
| Heavy job memory | T26 peak incremental RSS ≤450 MiB mục tiêu; T28 theo T28, không OOM | 30 inference, low-memory warning, 10 vòng load/release; record peak và idle |
| Thermal / pin | 20 phút workload lặp, không sustained serious/critical thermal hoặc OS kill; report battery drop và baseline | Thiết bị thật, nhiệt độ/mức pin/độ sáng cố định, không cắm sạc khi đo pin |
| Cache/storage | Model tách media; giới hạn theo owner, không tăng vô hạn khi 100 retry | File counts, RSS/DB/disk trước-sau, cleanup khi lỗi/cancel/restart |

Thiết bị tối thiểu: iPhone cũ còn trong deployment target thực (ưu tiên RAM 3–4 GB), iPhone trung bình/cao, Android arm64 RAM 4 GB và 6–8 GB; exact OS/build ghi status. Nếu phát hành iOS trước, Android ghi NOT RUN và không công bố Android đã đạt; chỉ release nền tảng được nghiệm thu. p50/p95, min/max, n, sample duration, temperature, model hash, engine version, release build/commit; lưu raw metric QA không PII. Nếu target fail, tối ưu rồi đo lại hoặc trình waiver/scope quyết định; không giảm ngưỡng ngầm. Đo app download/installed/model/cache riêng. Không tự phát hành asset/app.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T24.01 | Audit source/lockfile, baseline size/perf, model/SDK/legal spike | none | AC-01, AC-06 |
| T24.02 | Capability resolver, giữ flag Gemini và kiểm đường gọi Release | T24.01 | AC-02 |
| T24.03 | Primitive downloader/integrity/recovery tối thiểu và Settings entry | T24.01 | AC-03, AC-04 |
| T24.04 | Heavy job coordination, memory/lifecycle, regression media/backup | T24.02,T24.03 | AC-05, AC-06 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Source audit và spike có bằng chứng từng nền tảng; không đổi min SDK ngầm. Kiểm thử: lockfile/link map/binary split, dependency duplicate, SDK native Debug/Release smoke, ghi Go/No-Go từng engine, license/telemetry và exact artifact; unresolved ghi status.
- AC-02 — Cài mới/upgrade/restore với key cũ không gọi Gemini ở bản public. Kiểm thử: Settings, Reader dịch/giải nghĩa/audio, Practice speaking/translation, Progress, deep link, adapter trực tiếp, offline/online; inspect bundle/config và network trace, no silent fallback; history giữ nguyên, core hoạt động.
- AC-03 — Tải model hợp lệ atomic; lỗi không làm mất bản trước. Kiểm thử: temp file real, stream thiếu length, overflow, redirect ngoài host, bad hash, archive traversal/bomb, no space, cancel, interrupted commit, restart, retry/range mismatch; không đọc whole file vào RAM, staging cleanup đúng owner.
- AC-04 — Settings và entry feature hiển thị state thật, không preload. Kiểm thử: App flow chọn model → confirm → progress → cancel/retry → ready → gỡ → Reader vẫn có draft/core, unsupported và no fake CTA; SDK progress indeterminate; screen tests cạnh screen `__test__/`, a11y/theme/font.
- AC-05 — Không concurrent heavy inference, audio không regress; không stale commit. Kiểm thử: TTS → chấm nói → LLM, recording/background playback/restore/profile switch, memory warning/cancel lúc native không interrupt, lease giữ file, 10 vòng release/reload; DB/ZIP round-trip không chứa pack.
- AC-06 — Ngân sách mục 5 đo đầy đủ và không có regression nghiêm trọng. Kiểm thử: baseline/candidate Release same-device workloads, size split, cold/warm/p95/RSS/thermal, 20 phút và airplane mode; thiếu thiết bị ghi NOT RUN, không lấy Jest/host làm mobile pass.

## 8. Quyết định và giới hạn
Proposed: T24–T28 là P0 trước release, T28 phải có kết quả feature thật hoặc chủ dự án chấp nhận thay đổi phạm vi; không mặc định waiver. Chủ dự án duyệt mức tối thiểu iOS 15.5 ngày 07/12/2026. T24 không chốt LLM/model cụ thể hoặc thay mức này nếu chưa duyệt thêm. T18/T21 license/quality vẫn là blocker cũ, không coi preview upload là quyền phân phối. Feature flag hiện tại chưa là bằng chứng loại tích hợp khỏi bản Release. Technical spike cần quyền dependency đích danh theo AGENTS; phần độc lập vẫn có thể chuẩn bị. Nguồn kỹ thuật tra cứu 07/12/2026: [ML Kit Android](https://developers.google.com/ml-kit/language/translation/android), [ML Kit iOS](https://developers.google.com/ml-kit/language/translation/ios), [Pronunciada](https://github.com/moglearn/pronunciada), [llama.rn](https://github.com/mybigday/llama.rn). Pin commit/bytes/hash/terms khi spike; chưa có artifact được duyệt. Rollback disable capability riêng, giữ dữ liệu, không bật Gemini. Không đổi signing/monetization hoặc publish.
