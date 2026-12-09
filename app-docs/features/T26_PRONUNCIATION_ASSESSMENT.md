# T26 — AI chấm phát âm offline theo câu mẫu

<!-- feature-meta:start -->
```json
{
  "featureId": "T26",
  "specVersion": "0.1.4",
  "ownerTasks": [
    "T26"
  ],
  "dependsOn": [
    "T24_OFFLINE_AI_FOUNDATION.md",
    "F06_SPEAKING.md",
    "PRACTICE.md"
  ],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
P0 release gate: người học đọc câu tiếng Anh và nhận điểm tham khảo, phản hồi từng từ/âm vị dựa trên acoustic evidence, không gửi audio. Pronunciada C++ + ZIPA là ứng viên chính, chưa phải SDK production đã kiểm chứng. Upstream [repository](https://github.com/moglearn/pronunciada) công bố 52 MB speech model, 93 MB tổng tài nguyên, ~0,36 GB RAM trên laptop benchmark; có thử trên iPhone 17 Pro Max, chưa có SDK iOS/Android đóng gói, CPU-only, ORT ≥1.23 theo upstream; không suy ra kết quả GStudy. T26 sở hữu engine/native boundary, score contract và pack EN; T27 sở hữu UX feedback/luyện lỗi, F06 giữ ghi âm/attempt; T07 alignment audio mẫu khác chấm phát âm, không dùng timestamp T07 làm score. Không thêm Whisper mặc định, không chấm tự do/hội thoại/CEFR.

## 2. Nghiệp vụ
- Mode read aloud, listen-repeat và shadowing thật khi F06 native hỗ trợ. User chọn chấm sau lưu/nộp attempt; giữ snapshot referenceText + recordingAssetId + checksum. Recording AAC/M4A ≤60s theo T09; v1 đánh giá một câu, đề xuất ≤200 ký tự hoặc 40 từ, audio ≤30s cho đường nhanh; nếu >30s đến 60s vẫn lưu/đọc lại, đánh giá chỉ khi benchmark engine đạt, nếu không báo giới hạn trước chấm, không tự cắt đoạn để sinh score. Không bắt đổi recording format hoặc ghi lại bằng SDK mới. Với shadowing, nếu lọt audio mẫu/mic nhiễu và không đủ evidence thì không chấm; khuyên tai nghe, không claim echo cancellation.
- Native resolve file bằng media ID + owner scope/checksum, canonical sandbox path, không nhận arbitrary URL/path từ UI; validate container/codec, duration/bytes thực, symlink reject, decode mono PCM sample rate đúng engine (xác minh upstream; thường 16 kHz, không hardcode chưa kiểm). Giới hạn decoded samples theo duration, xử lý streaming/chunk chỉ nếu engine cho kết quả tương đương, không cắt âm giữa từ. Native resample/normalize theo upstream, không tăng gain làm mất bằng chứng; silence/clipping/SNR/invalid decode trả insufficientAudio. Không lưu PCM lâu dài, cleanup finally.
- Engine pipeline: text normalize có mapping UTF-16 về snapshot, tokenize, lexicon/G2P hợp lệ en-US, pronunciation variants, model phoneme recognition (không mớm transcript để giả điểm), alignment/acoustic evidence, calibrated score, validation. OOV/numbers/abbreviations/punctuation/contractions và variant phải có quy tắc upstream; nếu không đánh giá được, mark unscorable, không tự tạo IPA. Không coi accent Việt là lỗi nếu biến thể chấp nhận; không trừ điểm vì giọng vùng miền hợp lệ. Nhãn low confidence/unknown nếu engine hỗ trợ bằng chứng; nếu không có confidence thực thì không tạo field giả.
- Điểm overall/accuracy/fluency/completeness/stress chỉ map metric upstream có semantics/scale xác định và validation; giữ raw model scale metadata và mapping 0–100 khi hợp lệ (không clamp score sai). Không tự tính trung bình phoneme thành overall hoặc sinh prosody metric nếu engine không cung cấp. V1 bắt buộc điểm overall và accuracy có căn cứ cùng evidence từng từ/âm vị. Nếu engine không đáp ứng hoặc không đạt kiểm định, No-Go cho bản phát hành; không bỏ điểm để coi tính năng đã hoàn thành. Fluency/completeness/stress chỉ hiện khi được benchmark riêng. Silence/no evidence → score null, không đánh 0. Đánh giá theo câu mẫu, không đánh năng lực nói tự do, không dùng làm chứng chỉ.
- Cancel/back/background/restore/profile change: attempt vẫn submitted, không commit stale score; native có lease, nếu không interrupt được thì bỏ result và chờ worker giải phóng. Retry cùng attempt, mỗi lần chấm thành công append Assessment riêng; duplicate submit/job không tạo attempt mới hoặc duplicate row. Luyện lại tạo attempt mới. Không tự lưu lỗi F07 cho đến user xác nhận T27. Không cloud fallback.
- Pack: chỉ English và thành phần runtime cần thật. Tải upstream artifact pinned nếu đầy đủ; nếu nhiều file/phải transform, build pack reproducible, pin upstream commits, source locks/bytes/SHA-256, manifest/license/NOTICE của code/model/calibration/lexicon/G2P/adapters/prosody/native variants. Không mặc định bỏ các file multilingual nếu engine phụ thuộc (smoke + regression equivalence). Không tải repo git hoặc Python/runtime dev/test corpora vào app. Có thể dùng GitHub Release asset riêng sau quyền phân phối và user publish approval, không dùng `latest`. Chỉ chọn một model Q4 nếu đạt; fallback model lớn hơn cần quyết định, không tự tải.

## 3. UI/UX
### Bố cục
Settings > Tài nguyên offline > Chấm phát âm: model English, version/bytes/nguồn/giấy phép, trạng thái, tải/cập nhật/gỡ. Tại S11/S12 dùng CTA “Chấm phát âm offline”; nếu chưa tải hiện sheet dung lượng và nút tải, giữ bản ghi. T26 cung cấp trạng thái/kết quả tối thiểu qua S12 hiện có; UI drilldown thuộc T27. Không tạo screen recorder mới.
### Thao tác
Nộp lưu bản ghi trước → tap Chấm → kiểm capability/ready → chạy native → lưu và hiện kết quả. Hủy chỉ tác vụ đánh giá, không xóa attempt. Retry không ghi âm lại. Không cho gỡ model đang lease; sau gỡ lịch sử vẫn hiện. Nếu audio lỗi/thiếu file cho ghi lượt mới, không hiện điểm giả.
### Trạng thái
Unsupported, missing, downloading, verifying, ready, assessing/indeterminate, cancel pending, canceled, insufficient audio, unsupported text, partial unscorable, error/retry, success. Giải thích điểm tham khảo; a11y/theme/font, không ẩn lý do chỉ bằng màu. Không promise progress từng % nếu C++ không expose.

## 4. Dữ liệu và tích hợp
Reuse PRACTICE Assessment append-only và `provider`, `model`, `promptVersion`, `schemaVersion` theo owner; với non-LLM `promptVersion` map version scoring config hoặc sentinel được định nghĩa, không giả prompt. Proposed typed extension `pronunciationDetails` nullable/versioned, không mở enum lỗi tùy ý, không lưu raw logits. Map vào payload đã validate hoặc additive column/table nếu source không hỗ trợ; migration next registry, backup cũ defaults null. Example logic (không phải schema đã duyệt):

```ts
type PronunciationDetails = {
  version: 1;
  engineVersion: string;
  artifactVersion: string;
  scoringVersion: string;
  locale: 'en-US';
  durationMs: number;
  words: Array<{
    startUtf16: number; endUtf16: number; text: string;
    startMs?: number; endMs?: number; score: number | null;
    phones: Array<{ expected: string; observed?: string;
      score: number | null; startMs?: number; endMs?: number;
      kind: 'matched' | 'substitution' | 'omission' | 'unknown' }>;
  }>;
  limitations: string[];
};
```

Chỉ lưu trường engine thực sự hỗ trợ; map loại lỗi từ bằng chứng âm học. Âm bị bỏ có thể thiếu timestamp, không biết điểm thì null. Validate substring UTF-16, offset có thứ tự/không chồng, điểm hữu hạn 0–100, timestamp 0..duration, mốc âm vị nằm trong mốc từ nếu cả hai có thật; giới hạn đề xuất ≤80 từ/≤400 âm vị/≤128 KiB kết quả serialize. Từ chối malformed/NaN, không truncate điểm âm thầm. Snapshot câu mẫu là nguồn sự thật; từ OOV có thể không chấm được. Không log PII. Map `errors` từ evidence hợp lệ, lời hướng dẫn do T27 sở hữu; không bịa cách sửa. Idempotence theo assessment job/attempt, reuse unique action hiện có. Restore dữ liệu cũ và xử lý detail phiên bản chưa hỗ trợ theo F08; không chứa model/PCM trong backup, giữ media bản ghi theo contract hiện tại.

### Delta hiện thực v0.1.1 — contract lưu trữ
- Required: giữ Assessment gốc và thêm hai cột nullable `pronunciation_details` (JSON version 1, tối đa 128 KiB UTF-8) và `pronunciation_job_id` (UUID); unique partial `(owner_id, attempt_id, pronunciation_job_id)` khi job ID khác null. Cả hai cùng có hoặc cùng null. Migration additive lấy số tiếp theo registry; không backfill score hoặc sửa migration đã phát hành. Các writer Gemini/dịch/chính tả để null. Speaking snapshot đọc details theo attempt referenceText; không buộc mappers cũ hiểu kết quả phiên bản mới.
- Required: details theo shape minh họa trên, thêm `rawScores: { overall: number; accuracy: number; scale: 'unit-interval'; overallMetric: 'scores.total'; accuracyMetric: 'scores.accuracy' }`. Overall/accuracy chỉ nhận raw hữu hạn trong `[0,1]`, nhân 100; không dùng `prob` hay trung bình âm vị thay metric bị thiếu. Word/phone score từ `prob` có semantics xác suất chấp nhận, ghi raw probability tương ứng cạnh score. Không tạo observed phone/confidence; `kind='unknown'` khi upstream không đưa phân loại lỗi trực tiếp. Không đưa fluency/stress/prosody/nativeness vào metrics v1. Invalid/insufficient audio không sinh Assessment có điểm.
- Required: append trong cùng transaction với job ID, recheck owner/profile, attempt/media fingerprint và publication guard sau các read async và trước INSERT; cùng job/payload trả row hiện hữu, khác payload cùng job báo conflict. Retry chủ động dùng job ID mới trên cùng attempt; bản ghi/attempt không bị thay.
- Required: backup schema tăng một phiên bản từ registry thật, export hai cột và media theo F08; backup cũ mặc định hai cột null. Validate details với referenceText, duration và speaking attempt thật trước restore; version tương lai từ chối unsupportedVersion, không bỏ details âm thầm. Upgrade giữ ID/lịch sử, migration và restore rollback theo owner F08; fixtures nâng cấp/cũ/round-trip/duplicate/invalid phải có, gate được ghi riêng tại status.

## 5. Thiết kế kỹ thuật
### Component và state
Native worker C++ core pinned commit; iOS ObjC++ wrapper + TurboModule codegen theo base, Android JNI/Kotlin arm64 target thực; no Python/server/WASM in app. Validate CPU features, ABI, iOS min, Android min and CMake/NDK; upstream not packaged mobile. Prefer C ABI stable wrapper, opaque engine handle, RAII, explicit close, one in-flight; handle lifetime scoped native not JS global. C++ only returns bounded result; JS adapter maps to domain, VM manages job and persistence. Native decoder reuses media helper if compatible without player ownership conflict. T14 ORT 1.24.3 RN bridge/1.30.0 C observed; T07 sherpa separate static ORT. Inspect symbols/ABI/linkage/duplicate runtime before choose; no new copy by default, if necessary report binary/RSS and approval; don't edit Pods/generated. CPU thread cap start 2 on low-tier, 4 on mid/high, test 1/2/4 vs latency/thermal; no GPU claim. Warm lease only within active practice, idle unload 30s proposed, on memory warning close when safe.
### Lifecycle và chất lượng
Upstream [model repository](https://huggingface.co/kimitonatsu/pronunciada), [ZIPA candidate](https://huggingface.co/anyspeech/zipa-small-crctc-500k), [licensing docs](https://github.com/moglearn/pronunciada/blob/main/docs/LICENSING.md). Code Apache-2.0; upstream identifies ZIPA as CC BY 4.0 for its default, but verify exact artifact/variants/derivatives/other assets before public pack, no license inference from filename. Pin commit after spike, do not use main runtime URLs. English pack target ≤100 MiB installed, ≤110 MiB download, report exact files, not assumed 93 MB; no source datasets in production. Cold initialization p95 ≤3s, warm scoring p95 ≤2s for 3–8s clip and ≤5s for 15s clip, target incremental peak RSS ≤450 MiB; 30 each low/mid/high, RTF = latency/audio duration, isolate decode/load/model/validation; 20-minute repeated practice, 10 load/unload cycles, no leak/kill/audio glitch. Native background no new job, if interruption clean state.

Quality evaluation mandatory: independent held-out English pronunciation dataset with redistribution/evaluation rights (e.g. Speechocean762 if license confirmed), plus Vietnamese-accent speakers with consent or licensed audio, no minors' real data without appropriate approvals. Proposed minimum 200 clips/≥20 speakers (diverse accent/device; separate from upstream fitting data where possible), include 40 good/native or accepted variant, targeted /θ ð s ʃ r l/ vowels/final consonants/stress, substitutions/omissions, silence/noise/repeated words/OOV. Two qualified reviewers independently label word/phone error and 0–100 utterance rubric; adjudicate disagreements and report inter-rater agreement. Compare against labels, not Azure alone. Proposed acceptance: utterance Spearman ≥0.65, MAE ≤15 pts, word error detection precision ≥0.75/recall ≥0.60 (report F1, per group and CI), false severe flag on accepted pronunciations ≤5%, insufficient/no-speech correctly rejected ≥95%; no fake scores for invalid inputs. Report accent subgroup gaps, false positives on valid variants and sample counts. Phone metrics only show if held-out phone precision ≥0.75 and recall ≥0.60, otherwise No-Go for P0 phone feature, not reinterpret as transcript. Fluency/stress separate rubric/gate; hide unsupported extras after explicit scope decision. Calibration thresholds from dev split only, evaluate held-out once; no test tuning. No downloading/redistributing QA audio without rights. Go/No-Go before shipping dependency; if fails optimize/select other specialized acoustic engine after approval, never downgrade to Whisper text-match as pronunciation.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T26.01 | Pin upstream/English pack, host reference run, license/quality feasibility | none | AC-01 |
| T26.02 | iOS/Android native build spike, ORT audit, decoder/bridge | T26.01 | AC-02 |
| T26.03 | Pack installer, lifecycle, native inference and validation | T26.02 | AC-03, AC-04 |
| T26.04 | Attempt/Assessment mapping, retry and backup | T26.03 | AC-05 |
| T26.05 | Held-out quality and device Release performance gates | T26.04 | AC-06, AC-07 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Provenance/English pack reproducible and legally reviewable. Kiểm thử: pin model/code/license for each file, compare full vs EN subset outputs on corpus, hashes/file list/bytes, no raw QA/training data; do not publish before rights approved.
- AC-02 — Native core runs actual model on supported platforms. Kiểm thử: iOS/Android Release build, arm64, audit ORT symbols and SDK versions, decode recorded AAC/M4A fixture → real scoring same output tolerance as upstream; no source change outside approved scope; no claim simulator proves device.
- AC-03 — Download/replace/remove safe. Kiểm thử: use T24 streaming/hash/atomic/recovery, wrong ABI/model/schema/invalid files, no space/cancel/restart, keep old pack, ready only after init; model absent still record/save.
- AC-04 — Acoustic output truthful. Kiểm thử: correct/mispronounced/omitted/variant/OOV/silence/noisy/overlong/NaN/corrupt output, UTF-16/timestamp bounds, no 0 score when insufficient, no metric invented; golden reference fixtures, native real output.
- AC-05 — App flow saved attempt → assessment → retry/restore consistent. Kiểm thử: UI with fake native boundary plus SQLite real, cancellation/back/source edit/profile restore, duplicate tap, retry append once, history older Gemini visible but not re-scored automatically, backup/restore details and media, no model/PCM.
- AC-06 — Quality meets held-out rubric. Kiểm thử: corpus/reviewers/inter-rater/per-group metrics and exact versions per section 5; fail → report No-Go, no fake phone score.
- AC-07 — Actual physical device performance/offline. Kiểm thử: 30 clips per length/tier, cold/warm/RSS/thermal/20 min, 10 cycles, memory warning, background audio regression, airplane mode and capture no inference network; T24 budget, record NOT RUN where unavailable.

## 8. Quyết định và giới hạn
Pronunciada là ứng viên, chưa duyệt native SDK; chưa có bằng chứng GStudy build được. License code/model, mobile linkage và chất lượng là gate quyết định. P0 chấm theo câu mẫu, không chấm nói tự do. Không thêm Whisper hoặc bản ORT khác nếu chưa chứng minh cần thiết. Baseline không chấm âm vị của F06/PROJECT chỉ thay đúng phạm vi T26/T27 được duyệt. Rollback tắt capability, giữ attempt/lịch sử. Upload asset hoặc phát hành cần quyền riêng. T27 có thể phát triển UI bằng fixture sau khi duyệt contract kết quả, nhưng không dùng fixture làm feature release giả.

Delta v0.1.1 đề nghị pin source Pronunciada `255fe7a5da6903eae9f94d690fcc77e9d1125cb7`, model repository revision `568fda17cd0064dc49fd4ded480e5dd7c002e3a0`; phạm vi duyệt và bằng chứng hiện thực theo status tổng, chưa nghiệm thu native/quality hoặc phát hành artifact. Đọc C API/source tại revision này xác định input mono 16 kHz và output JSON có human-scale `scores.total`/`scores.accuracy` trong `[0,1]` khi bật heads; phải kiểm thực tế trước enable. C++ target frontend hiện ở ngoài thiết bị/Python, nên cần target artifact chính xác hoặc local frontend tương đương đã được duyệt; không nhận IPA từ user/model để giả target, không thêm Python/server vào app. Metadata Hugging Face chưa có language bundle C++ EN rời; cần build/review reproducible English artifact và giấy phép, không bật catalog có URL/hash suy đoán. Delta lưu trữ mục 4 và quyền tích hợp source/chuẩn bị pack đã có quyết định của chủ dự án trong status ngày 07/12/2026; không đồng nghĩa quality approval. Có thể chuẩn bị validator/adapter/rules độc lập trong khi chờ, không coi chúng là engine native đã chạy.

Delta v0.1.2 ngày 08/12/2026: chủ dự án cho phép upload gói local đã chuẩn bị lên GitHub Release assets và nối URL thật để tải/cài, phục vụ test máy thật. Tag resource dùng `pronunciation-en-v1.0.0-<full manifest SHA-256>` vì GitHub từ chối tag chỉ gồm 40/64 ký tự hex; giữ nguyên manifest/ZIP/model bytes. Debug được phép chấm thử với nhãn “Bản thử nghiệm chấm phát âm. Kết quả chưa được nghiệm thu chất lượng.”; quality approval vẫn false và Release không được bật chấm khi chưa đạt gate. Không coi quyền publish resource preview là quality approval, không chấm bằng fixture hoặc giả score. Không push code hoặc phát hành binary trong phạm vi này.

Delta v0.1.3 ngày 08/12/2026 theo yêu cầu hiển thị dung lượng tải của chủ dự án: Card tải gói hiển thị đã tải/tổng MiB, phần trăm và thanh tiến trình từ byte đo thực của T24, tổng gồm tất cả file pack. Xác minh và cài đặt là phase riêng; 100% tải không được coi là cài xong. Hủy/lỗi/retry phải reset tiến độ, callback cũ không ghi state mới. Không đổi quality gate, model hoặc kết quả chấm.

Delta v0.1.4 ngày 08/12/2026 theo yêu cầu giảm thao tác chấm: khi runtime khả dụng, màn ghi âm có CTA “Dừng và chấm” thực hiện finish → lưu draft verified → submit attempt → mở kết quả và chấm một lần theo ý định explicit đó. Draft có “Nộp và chấm phát âm”. Vẫn giữ Dừng và lưu/Lưu bài nói để không chấm, không tự chấm khi dừng tự động do đủ thời lượng hoặc khi mở lịch sử. Route intent optional assessPronunciation được consume trước inference, không lưu DB; khóa tap trùng xuyên finish/submit, bảo toàn draft nếu submit lỗi và bảo toàn attempt nếu scoring lỗi. Retry explicit thêm assessment vào cùng attempt; Back/background/profile fence giữ nguyên. Không thay audio format, model, scoring, approval hoặc schema.


Delta Release thử nghiệm 08/12/2026: chủ dự án chọn “Bật bản thử nghiệm có nhãn tham khảo” sau khi đã thử chấm trên máy thật. Cho phép chấm ở production channel experimental với notice bắt buộc “Thử nghiệm – kết quả tham khảo”; giữ qualityApproved=false, không coi quyết định này là benchmark PASS hay nghiệm thu chất lượng rộng. Cấu hình kênh riêng; tắt kênh/notice thì Release không có quyền preview, Debug vẫn phục vụ QA. Giữ toàn bộ validation audio, asset hash, scope/job idempotence và lỗi đầu vào, không giả điểm. Các gate held-out/performance chưa chạy vẫn ghi NOT RUN cho bản thử nghiệm, không gỡ khỏi kế hoạch nghiệm thu chất lượng sau này.
