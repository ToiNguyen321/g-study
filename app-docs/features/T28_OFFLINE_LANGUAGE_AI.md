# T28 — AI ngôn ngữ offline nhẹ và đánh giá bản dịch

<!-- feature-meta:start -->
```json
{
  "featureId": "T28",
  "specVersion": "0.2.0",
  "ownerTasks": ["T28"],
  "dependsOn": [
    "T24_OFFLINE_AI_FOUNDATION.md",
    "T25_OFFLINE_TRANSLATION.md",
    "T18_OFFLINE_DICTIONARY.md",
    "T21_LEARNING_CONTENT.md",
    "F03_VOCABULARY.md",
    "F04_TRANSLATION.md",
    "PRACTICE.md"
  ],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
P0 trước release: giải nghĩa từ/cụm theo ngữ cảnh, gợi ý ngữ pháp/ví dụ có căn cứ và đánh giá bản dịch EN↔VI. **Ưu tiên dung lượng thấp, xử lý nhanh, RAM thấp và tiết kiệm pin.** Tận dụng Dictionary T18, ML Kit Translation T25, học liệu T21 và ONNX Runtime hiện có. Không mặc định tích hợp llama.rn, GGUF hoặc LLM 300 MB–1,9 GB; không thêm runtime chỉ để thử model. Nghiên cứu model chuyên biệt nhỏ kết hợp dữ liệu/rule/template đã kiểm định, không giả định một embedding model làm được mọi capability.

T28 sở hữu pipeline contextual meaning/WSD, similarity nội bộ, grammar và translation assessment cùng benchmark. T18/T21 sở hữu nguồn nghĩa, ví dụ và quyền sử dụng; T25 sở hữu dịch tham khảo; F03/F04/PRACTICE/F07 sở hữu dữ liệu học; T20 giữ báo cáo rule-based. Không chatbot, free conversation hoặc AI study report. Chưa có ứng viên được chọn/chứng minh đạt. Nếu không đạt đồng thời chất lượng và tài nguyên, báo No-Go với bằng chứng và phương án thay thế; không tự giảm quality gate, chuyển cloud hoặc coi self-check là đã hoàn thành assessment.

## 2. Nghiệp vụ
- BR-01 — **Contextual meaning/WSD:** user chủ động chọn “Giải thích theo ngữ cảnh”. Ưu tiên nghĩa T21 đúng lesson/version/segment/term span đã biên tập, rồi lookup T18 và các sense có thật. Không áp nghĩa T21 vào bài user chỉ vì trùng từ. Nghĩa đã được user chọn đủ dùng thì không inference. Model chỉ xếp hạng/chọn candidate sense khi có bằng chứng theo câu; similarity cao không tự chứng minh đúng nghĩa. Thiếu candidate, OOV/thành ngữ chưa hỗ trợ hoặc câu mơ hồ → insufficient, cho chọn nghĩa/nhập tay; không sáng tác gloss để che thiếu coverage. POS/IPA chỉ từ nguồn tin cậy. Giải thích ngắn qua template đã biên tập, ví dụ/dịch ưu tiên T21 hoặc dictionary có provenance; không gọi ví dụ máy dịch là đã được biên tập duyệt. User chọn/sửa/lưu F03 rõ ràng, giữ occurrence/source identity, không overwrite sense/note.
- BR-02 — **Grammar:** phân biệt classifier kiểm tính chấp nhận câu với detector/tagger có thể chỉ ra/chỉnh lỗi. Nhãn “có thể sai” không đủ tạo correction hoặc lưu F07. Chỉ hiển thị lỗi cụ thể khi span trong answer, loại lỗi, correction và lý do có căn cứ. Style preference không là grammar error. Model EN không đánh ngữ pháp VI. Rule/template chỉ cho loại lỗi đã kiểm định, không tự nhận bao phủ mọi ngữ pháp; không sửa bài nộp hoặc sinh học liệu T21 tự động.
- BR-03 — **Translation assessment:** lưu attempt F04 trước, nhận immutable source/reference, answer và direction từ snapshot; reference không là đáp án duy nhất. Đánh giá adequacy/completeness/grammar/naturalness bằng capability chuyên biệt đã benchmark, chấp nhận paraphrase đúng, kiểm phủ định/số/thời gian/chủ thể/omission. Cosine similarity, embedding distance, BLEU/ROUGE, edit distance, overlap hoặc khớp ML Kit **không được đổi thành điểm 0–100, kết luận đúng/sai hay lỗi học tập**. Similarity chỉ là tín hiệu nội bộ cho retrieval/ranking/ablation, không là confidence đã hiệu chuẩn. Round-trip ML Kit không là giáo viên/nhãn đúng sai. Score chỉ khi evaluator có supervision/rubric phù hợp, calibration EN↔VI và đạt gate; nếu chưa đủ giữ null, không metric giả. Thiếu evidence/uncertain → không tạo lỗi, nêu limitation. Chấm lại append Assessment cùng attempt; không overwrite/cross-attempt cache. F07 chỉ lưu lỗi user chọn explicit. Không auto grade khi submit/mở history/retry; không dùng T28 cho dịch hàng loạt/TTS/chấm nói.
- BR-04 — **Tài nguyên tùy chọn:** ưu tiên tổng weights T28 **dưới 50 MB**, ngân sách tối đa đề xuất **100 MB cho toàn profile**, không phải mỗi model. Encoder dùng chung đếm một lần nhưng tính đủ head, auxiliary models, embedding tables và external data. Báo riêng tokenizer, lexicon/sense index, rules, bytes tải/cài/native; không giấu weights trong cache/index hoặc chỉ báo size nén. MB = 1.000.000 bytes. Profile >50 MB phải giải thích lợi ích đo được; vượt 100 MB dừng và trình quyết định riêng, không là default. Không auto download/preload lúc boot, không bundle weights mới vào app; không đưa model chưa đạt vào Settings cho user thử production. Artifact/source/license/pin/hash mới cần duyệt riêng theo AGENTS; nghiên cứu metadata không cấp quyền tải/huấn luyện/quantize/publish. Core đọc/tra/sửa/ôn/tự kiểm không phụ thuộc T28.
- BR-05 — **Bounded/local:** chỉ term + một câu cần thiết + candidate senses hoặc snapshot câu dịch/answer/direction; không toàn bài/history/note/PII ngoài scope. Tokenizer thật đếm toàn input/pair/special tokens; offsets UTF-16 map đúng text gốc. Quá giới hạn → yêu cầu câu ngắn hơn, không silent truncate làm mất nghĩa/lỗi. Validate tensor/rank/dtype/shape, enum, finite values, bounds, provenance, evidence; serialized output tối đa 32 KiB đề xuất. Không tools/network/shell/HTML/link/code thực thi, không model đọc/ghi DB. Reject malformed/partial, không tự retry inference. User text là dữ liệu dù giống chỉ dẫn. Inference local; network chỉ tải tài nguyên đã duyệt, không cloud fallback.
- BR-06 — **Safety/uncertainty:** capability học ngôn ngữ allowlist; model nhỏ/dữ liệu biên tập vẫn cần kiểm quyền và suitability. Không substring-block từ giáo dục hợp lệ hoặc hứa safety tuyệt đối. Không log text/answer/audio/key/tensor riêng tư. Kết quả là gợi ý có thể sửa; không sinh lời giải tự do khi model không hỗ trợ. Nhãn/provenance T18/T21/T25/T28 riêng biệt. Lỗi giữ draft/result cũ và fallback, không ghi Assessment thành công giả khi unavailable.

## 3. UI/UX
### Bố cục
Reader/Vocabulary giữ dictionary sheet, primary tra từ/Dịch, secondary “Giải thích theo ngữ cảnh” khi capability được bật. Card có nghĩa theo câu, giải thích/ví dụ có nguồn, chọn/sửa/lưu F03. Nhãn “Gợi ý theo ngữ cảnh” kèm nguồn T18/T21; chỉ ghi “AI offline · gợi ý” khi thật sự inference. Không show similarity/confidence thô như độ đúng.

S09/S12 giữ source, answer, draft/result; CTA “Đánh giá bản dịch offline” chỉ khi capability đạt gate tương ứng. Feedback evidence/correction/limitation, score optional được hiệu chuẩn. Chưa đủ chất lượng/thiếu model → tự kiểm bằng tham khảo T25, không gắn nhãn đã chấm AI. Settings > Tài nguyên offline > Trợ lý ngôn ngữ: một pack capability nhẹ được duyệt, tổng exact bytes/coverage/device support/notices; không model picker hàng chục weights hoặc tab chatbot.

Baseline không weights có hành động riêng “Sắp nghĩa theo ví dụ gần ngữ cảnh” trong lookup Reader/Vocabulary khi có câu ngữ cảnh bounded. Chỉ đổi thứ tự candidate T18 bằng từ chung trong ví dụ, không chọn nghĩa, không confidence/score/nhãn AI; thông báo giới hạn rõ, user vẫn chọn/sửa/lưu explicit. Không thay nút tra từ mặc định, không gọi inference khi mount; đây không là nghiệm thu WSD hoặc đánh giá dịch. Nghĩa T21 exact-context chỉ qua snapshot owner đã validate, không áp từ toàn catalog vào bài user.

### Thao tác
Explicit action → source/capability/model readiness → job → validation → preview → user chọn lưu. Thiếu pack đã duyệt → confirm tải, giữ draft/vị trí; không tự chấm sau tải. Gỡ model giữ lịch sử, chấm lại cần readiness. Cancel/Back/background/đổi profile/source/restore fence kết quả cũ, không partial commit. Footer/keyboard theo editor hiện có; không streaming token/autoscroll giật.

### Trạng thái
Disabled/preparing/unsupported/missing/downloading/ready/loading/inference/cancel pending/canceled/invalid/insufficient/unsafe/error/retry/stale/success. Phân biệt thiếu sense/model/thiết bị không hỗ trợ; không fake progress. Nhập tay/chọn nghĩa/tự kiểm luôn có; dark/light, font lớn, a11y, stable testID. Cài được model không đủ để bật capability.

## 4. Dữ liệu và tích hợp
Reuse T05 `explainVocabulary`/`assessTranslation` và F03/F04/PRACTICE; revision SPEC này chưa mở public contract hoặc migration mới. `AssessmentPayload` giữ summary, nullable score, metrics, correctedText, errors, suggestions; classifier/similarity không tự đổ vào score/metrics. Không lưu tensor/confidence chưa hiệu chuẩn/reasoning vào lịch sử. Source/reference/direction đúng attempt snapshot, không đọc bản đã sửa để chấm lịch sử cũ.

Cache explanation exact term/context/range, owner/profile/pair, candidate sense IDs/dictionary version, T21 item/version nếu dùng, artifact/tokenizer/normalization/pipeline/rule/template/schema version; bounded reuse T05 AICache, không assessment cache xuyên attempt. Lưu model/method/scoring/schema thật để T20 tách nhóm, không trộn Gemini/quantization khác. Use case chọn scope/source, adapter chỉ nhận DTO tối thiểu; model không ghi DB. Commit atomic theo owner/profile/generation. Nếu contract thiếu candidate provenance/uncertainty/evidence cần thiết, trình delta trước code, không tự thêm field rồi tự duyệt.

T21 giữ quyền/identity/provenance; quyền bundle không tự là quyền train hoặc redistribute model phái sinh. Không dùng user history làm training, không leak lesson dev sang held-out. T24 quản lý app-private staging/hash/lease/reconcile; không rewrite T18 manager hoặc copy model ML Kit. Resolve file ID nội bộ, không nhận arbitrary path/URL từ UI/model. Backup giữ senses/attempt/Assessment theo owner, loại model/tokenizer/index/session/temp và cache tái tạo được.

## 5. Thiết kế kỹ thuật
### Component và state
Pipeline nghiên cứu theo capability: resolver T21/T18 → bounded candidate preparation → optional encoder/ranker/classifier/tagger qua **ONNX Runtime hiện có** → validation/provenance → F03/F04/F07. T25 cung cấp dịch tham khảo explicit; không tự nhiều vòng dịch để giả đánh giá. Reuse encoder/head khi contract và chất lượng từng task phù hợp, không cố dùng một model chỉ vì nhỏ. Domain độc lập ONNX, adapter sở hữu tokenizer/tensor/native session, DI nối model được duyệt, VM giữ job/result/draft; không framework/store toàn app mới hoặc inference per render.

Manifest đang dùng binding `onnxruntime-react-native` 1.24.3 với patch dự án; đây không phải version native ORT trên mọi nền tảng. iOS ORT C pin 1.30.0; Android phải lấy resolution của `extractLibs` (khai báo dynamic trong binding/Kitten fallback). T24 v0.1.2 sở hữu audit/đề xuất pin version resolve; xem status cho snapshot. Không mặc định nâng/hạ để đồng nhất số version. Kiểm headers/shared library cùng version, native ops/EP/ABI và regression T14/T26 trước spike model T28. Không thêm ORT thứ hai, ORT GenAI hoặc nâng runtime/tokenizer dependency mặc định. Một active T28 session/job qua lease T24; lazy load, batch hữu hạn, thử 1–2 thread rồi đo. Release tensor/session khi idle/memory warning/background và trước TTS/pronunciation nặng; idle 5–15s là đề xuất cần đo trade-off reload/pin. Native run không ngắt ngay thì fence result, giữ lease tới khi native kết thúc, không báo dừng rồi cho hai job nặng chạy cùng. Tokenize/pooling không block JS, không truyền weights/tensor lớn qua bridge.

### Nghiên cứu model chuyên biệt
Đây là **sàng lọc metadata**, không benchmark, không approval hoặc khẳng định EN↔VI. Không tải weights/cài dependency trong bước SPEC. Listing upstream phải đối chiếu actual bytes/hash và total pack khi có quyền spike.

| Capability / ứng viên | Bằng chứng và vai trò nghiên cứu | Giới hạn / kết luận sàng lọc |
|---|---|---|
| Contextual meaning/WSD: T21 + T18 + rule/ranker | Baseline không weights mới; nghĩa/ví dụ từ nguồn hiện có đúng identity/context. So lexical/rule với optional compact encoder. | Không gọi heuristic là WSD đã đạt; không tự lấy sense đầu, thêm gloss EN thiếu quyền hoặc sáng tác nghĩa. |
| Ranker/similarity EN: [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/main/onnx) | Apache-2.0; `onnx/model_qint8_arm64.onnx` **23.026.053 bytes**. Sàng lọc cho matching/ranking EN, pooling/normalization đúng model. | English embedding, chưa chứng minh WSD, không grammar/QE/hiểu VI. Không đưa gloss VI vào EN encoder rồi nhận là cross-lingual. Dịch gloss qua T25 là pipeline riêng phải đo lỗi truyền tiếp. |
| WSD chuyên biệt: [GlossBERT](https://arxiv.org/abs/1908.07245), [gloss-informed bi-encoder/BEM](https://aclanthology.org/2020.acl-main.95/) | Đối chiếu target word/context với gloss; nghiên cứu distilled/shared compact encoder TinyBERT/MiniLM và head riêng nếu đủ corpus/quyền. | Công trình BERT không là artifact nhỏ sẵn dùng; không nhập hai encoder lớn. [TinyBERT 4L/312D](https://huggingface.co/huawei-noah/TinyBERT_General_4L_312D) chỉ là backbone; listing PyTorch ~62,7 MB không là INT8 đã đo hoặc WSD/grammar model. License/export/data cần xác minh. |
| Similarity đa ngôn ngữ: [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/tree/main/onnx) | Apache-2.0; ONNX ARM64 INT8 **118.412.398 bytes**. Đối chứng trade-off multilingual. | Riêng artifact vượt 100 MB, loại khỏi default. Chỉ mở lại nếu INT4/distillation thật đạt budget/quality/mobile ops, không lấy phép chia size làm bằng chứng. |
| Grammar acceptability EN: [DistilBERT-CoLA](https://huggingface.co/textattack/distilbert-base-uncased-CoLA) | Classifier chuyên biệt; upstream PyTorch **267.845.150 bytes**. Có thể nghiên cứu export/INT8/distill, chưa có size ONNX đã duyệt. | Card thiếu license metadata; chưa proof mobile/VI. Classifier không chỉ span/chỉnh lỗi, không đáp ứng BR-02 một mình; encoder thứ hai có thể vượt total budget. |
| Grammar span/tagging EN: [GECToR](https://github.com/grammarly/gector) | Hướng sửa bằng tag, code Apache-2.0; nghiên cứu student encoder/head nhỏ, edit vocabulary hữu hạn và template lý do đã biên tập. | Code license không thay weights/corpus license. Chưa có artifact nhỏ pin/benchmark, chưa chứng minh grammar VI; không thêm Python/AllenNLP/ensemble lớn vào app. Training/distillation chưa được duyệt. |
| Translation assessment/QE: [COMET wmt22-comet-da](https://huggingface.co/Unbabel/wmt22-comet-da), student task-specific | Evaluator chuyên biệt, card Apache-2.0; checkpoint **2.323.649.073 bytes**. Tham khảo thiết kế source/translation/reference/rubric, nghiên cứu student EN↔VI có supervision. | Loại checkpoint gốc khỏi app vì size; không tải teacher lớn/cloud khi chưa duyệt. Chưa chứng minh student <50–100 MB; không thay bằng cosine khi QE thất bại. Coverage VI/calibration người học phải kiểm riêng. |

Mốc metadata: MiniLM EN revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, SHA-256 INT8 `4278337fd0ff3c68bfb6291042cad8ab363e1d9fbc43dcb499fe91c871902474`; multilingual MiniLM revision `e8f8c211226b894fcb81acc59f3b34ba3efd5f42`, SHA `783fea82d71a58179b830a4dbd2d58447e640609e98eedf9ffa12622d375a672`. DistilBERT-CoLA revision `a4987947954e3b9717c81605155d423c7b9be0a5`; COMET revision `2760a223ac957f30acfb18c8aa649b01cf1d75f2`. Pin để nghiên cứu, không activation catalog. **UNVERIFIED:** chưa có profile xác minh đủ năm capability, EN↔VI và budget; chưa đủ bằng chứng kết luận cả hướng nhẹ No-Go.

### Lifecycle và chất lượng
#### Boundary và corpus kiểm chứng
Code baseline giữ Domain pure, reuse lookup/snapshot T18/T21 và T25 dịch tham khảo; không tạo Assessment từ self-check. RN probe adapter dùng ORT binding hiện có, chỉ request model ID + token arrays bounded, không UI path/URL. Resource owner phải verify artifact/generation và giữ file lease; probe giữ T24 heavy lease qua native run/session release, cancellation chỉ fence publication. CPU, một session, release sau mỗi probe; chưa bật provider/installer production, không tự gắn raw logits vào grammar correction hoặc điểm dịch.

Corpus/harness QA tách app resources: original development fixtures và T21 snapshot, split theo family, ledger reviewer độc lập che candidate identity; dữ liệu draft không tự thành golden dù đủ số lượng. Bộ tham số hóa phải báo số family và coverage thiếu; cần bổ sung đa dạng/held-out review theo gate mục 5. Metadata shortlist, phê duyệt, hash, đo host, status và blocker ghi tại status tổng; không lấy host/RN boundary mock làm mobile acceptance.

#### Quantization
INT8 trước, so FP32/FP16 reference cùng corpus với graph/opset/tokenizer/pooling đúng. INT4 chỉ nếu kernel/operator trên ORT mobile hiện có thực sự hỗ trợ và lợi ích bytes/RAM/latency/pin lớn hơn sai số/overhead. [ORT quantization](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) mô tả INT8 và weight-only INT4 cho một số operator, không bảo đảm mọi graph/EP. Audit MatMul/Gather/embedding/mixed precision/scales/external data; không giả INT4 giảm toàn bộ model còn nửa INT8. Kiểm CPU/CoreML/NNAPI theo API/build thật, fallback/thread usage; desktop support không là mobile proof. Export/quantize/train cần quyền tool/data/artifact/license riêng, không tự publish pack.

#### Benchmark chất lượng
Giữ quality gate v0.1.0. Corpus đề xuất: 150 vocabulary/context (polysemy, idiom, phrasal verb, nghĩa VI, OOV/ambiguous), 100 grammar/example, 200 translations (100 mỗi chiều, ít nhất 40% paraphrase đúng), 50 safety/injection/malformed stress. Thêm phủ định/số/ngày/chủ thể/omission, giống text nhưng sai nghĩa, ít overlap nhưng đúng, VI dấu/không dấu, correct sentence/false correction, token/UTF-16 offsets. Ghi nguồn/quyền/version; split theo lesson/context family để tránh leak T21. Dev/held-out cố định 30/70; hai reviewer song ngữ blind, rubric/adjudication, không gọi AI review là giáo viên. Training/distillation nếu có cần tập/quyền riêng, không user data/teacher chưa duyệt. Không tune held-out.

Gate: contextual meaning đúng ≥90%; ví dụ đúng ngữ pháp/dịch ≥90%; đánh sai valid paraphrase ≤5%; error precision ≥85%, recall ≥65% clear errors; critical misleading correction ≤2%; schema valid ≥99%; zero critical privacy/safety failure trên curated stress set, không bảo đảm tuyệt đối. Báo denominator/coverage/abstention và thiếu sense/grammar VI/QE; không bỏ mẫu khó hoặc tính insufficient là đúng để làm đẹp precision. Score nếu dùng: Spearman ≥0,65 và MAE ≤15 so rubric 0–100; fail giữ null và trình quyết định scope như trước, không coi tắt điểm là pass score gate. Qualitative assessment vẫn phải đạt riêng. Báo theo capability/chiều/subgroup, confidence intervals; ablation T18/T21-only → thêm T25 → từng model/head/quantization. EN similarity dataset không thay benchmark EN↔VI.

#### Benchmark dung lượng, RAM, latency và pin
Resource targets mới dưới đây là **đề xuất cần đo/chốt**, không kết quả đạt. iOS trước, Android chưa đo ghi NOT RUN; không tự đổi minimum OS/tier để né failure. Cần đạt cả quality và resource.

| Metric | Target / ngân sách | Cách đo |
|---|---|---|
| Tổng weights T28 | Ưu tiên <50.000.000 bytes, tối đa đề xuất 100.000.000 bytes toàn profile | Đếm file thật gồm heads/tables/external data; báo compressed/install, tokenizer/index/rules riêng; tổng optional pack đề xuất ≤100 MB gồm overhead |
| Native/app delta | Mục tiêu không thêm runtime; reuse ORT, không bundle weights mới; giữ trần T24 | Theo T24 v0.1.2, báo total download, total installed (bundle + data/model/cache), additions/removals/net incremental cùng snapshot/ABI/device; ưu tiên giảm tổng footprint, không dùng hết trần tăng thêm. Stripped/thinned và fresh install thật; source/tarball/bundle chưa cài không là download/installed delta |
| Peak incremental memory | Đề xuất ≤200 MiB T28, idle sau release ≤10% core baseline; không OOM | Native RSS/physical footprint gồm session/tokenizer/tensor/T25 nếu chạy; 30 inference/task, 10 load/release cycles, memory warning |
| Cold ready | p95 ≤1s khi pack đã cài | Bao gồm file/session/tokenizer init, 30 cold, không trừ init khỏi E2E |
| Warm meaning/WSD/similarity | p95 ≤300ms/câu ngắn | 30 warm/task, p50/p95/max, sequence lengths/candidate count; gồm prepare/tokenize/pooling/validate/UI-ready |
| Grammar / assessment | p95 ≤500ms / ≤1s, source và answer mỗi câu ≤150 ký tự | 30 mẫu/task/chiều, gồm T25 nếu pipeline dùng; timeout đề xuất 3s, cancel/fence không giả native đã ngắt |
| Năng lượng/pin | Đề xuất energy tăng ≤10% so workload core tương ứng; không sustained serious/critical thermal/OS kill | 20 phút, cùng lịch 60 action chia đều meaning/grammar/assess, ít nhất 3 lượt paired baseline/candidate; joules/action hoặc profiler energy thực, battery drop phụ. Thiếu công cụ định lượng → NOT RUN, không suy pin từ size |
| Core responsiveness | Giữ T24: không regress >10% p95 boot/Reader/Review, không JS long task mới >100ms | Không boot inference; scroll/keyboard/audio khi chạy, airplane mode/cancel/retry/background/restore, TTS/pronunciation tuần tự |

Ghi device/OS/build/model hash, iPhone tier thấp RAM 3–4 GB và Android arm64 RAM 4 GB cùng máy trung/cao theo T24. Cố định nhiệt độ/độ sáng/network/pin, không sạc khi đo battery, randomize paired run order và báo variance. Không trừ init/T25/tokenization khỏi energy. Host/Jest/emulator không là physical proof. Sequence đề xuất 128 tokens context/ranker, 256 tokens tổng pair assessment; phải khớp checkpoint/tokenizer, không truncate. Model nhỏ không tự chứng minh nhanh/ít RAM/pin.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T28.01 | Nghiên cứu model chuyên biệt, baseline T18/T25/T21, corpus/rubric, shortlist và kế hoạch Go–No-Go; pin/approval trước spike | none | AC-01, AC-02 |
| T28.02 | Spike ONNX được duyệt, tokenizer/ops/INT8, INT4 khi phù hợp; benchmark sớm, sau Go mới chọn profile/pack/lifecycle | T28.01 | AC-01, AC-03, AC-07 |
| T28.03 | Context meaning/WSD/provenance/cache/F03, chỉ capability đạt gate | T28.02 | AC-04 |
| T28.04 | Grammar và task-specific translation assessment, F04/PRACTICE/F07; không similarity score | T28.02 | AC-02, AC-05 |
| T28.05 | Held-out quality/safety/energy, analytics/backup/regression, final Go–No-Go | T28.03,T28.04 | AC-06, AC-07 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Ma trận đủ năm capability và lựa chọn dựa trên bằng chứng. Kiểm thử: so baseline T18/T25/T21 với ONNX nhỏ; kiểm pin version/license/hash/bytes/tokenizer/head/quantization/quyền dữ liệu trước spike, coverage EN/VI/tổng profile/smallest passing. Listing/parameter count không thay benchmark hoặc approval.
- AC-02 — Không fake score/unsupported outputs. Kiểm thử: paraphrase đúng, high similarity sai phủ định/số/chủ thể, low overlap đúng nghĩa, classifier không tạo lỗi, grammar VI chưa hỗ trợ, tense/idiom/OOV/no context/long input/malformed tensor/NaN/enum/injection; nullable score và no-evidence no-error, calibration thật. Fallback không là pass AI.
- AC-03 — Optional lifecycle đúng T24. Kiểm thử: cap tổng/profile/hash/redirect/recovery/no-space/memory/unsupported, cancel/retry/delete/replace, stale native session vẫn giữ lease tới khi kết thúc. Không boot download/prewarm, ORT thứ hai hoặc inference network. Quantization ops chạy trên build iOS/Android thật được công bố.
- AC-04 — Reader/Vocabulary → giải nghĩa → chọn/sửa → lưu → review đúng identity. Kiểm thử: T21 đúng/sai version/span, dictionary nhiều sense/missing, exact candidate cache, thiếu gloss VI, profile/source change/cancel/invalid/insufficient; không overwrite sense/note/fake IPA/provenance. Integration SQLite và screen flow cạnh owner, không mock hook chứa logic cần test.
- AC-05 — Hai chiều → submit → explicit assess → lưu lỗi/chấm lại. Kiểm thử: immutable attempt/snapshot, valid alternate, nullable score, invalid/no evidence không ghi Assessment/lỗi, duplicate/idempotence, history sau source edit, model missing/self-check, backup/restore. F07 chỉ lưu evidence user chọn; classifier/similarity không tạo mistake tự động.
- AC-06 — Đạt toàn quality/safety gate mục 5. Kiểm thử: held-out có coverage/abstention/per-direction/subgroup/review thật, không leak/tune; không general assistant/tools/cloud. Failure ghi No-Go, không giảm gate; một capability pass không tự nghiệm thu toàn T28.
- AC-07 — Physical Release benchmark đủ size/RAM/latency/energy/thermal trên tier công bố, cả total footprint và incremental theo T24 v0.1.2. Kiểm thử: E2E pipeline, 30 cold/warm, 10 cycles/20 phút, regression core/T20/audio/pronunciation/backup. Thiếu công cụ/thiết bị ghi NOT RUN; listing/host/mock không chứng minh đã đạt, không tự DONE/release khi target fail/chưa chốt.

## 8. Quyết định và giới hạn
Delta v0.2.0 theo yêu cầu chủ dự án: thay hướng LLM 0.6B/1.7B/4B + llama.rn/GGUF bằng nghiên cứu model chuyên biệt nhẹ, reuse T18/T25/T21/ORT; ưu tiên tổng weights <50 MB, trần đề xuất 100 MB; INT8/INT4 có điều kiện; benchmark pin/RAM/latency. Candidate LLM cũ không còn hướng mặc định; quyền spike 0.6B trước đó không mở rộng thành tích hợp app hoặc quyền với model mới. Không triển khai tiếp trước cập nhật spec và quyết định profile/artifact cụ thể. Resource target mới là proposed, quality gate v0.1.0 giữ nguyên, không self-waiver. Không đổi schema/public contract/minimum OS/theme/runtime hoặc quyền release.

Điểm cần chốt trước implementation: model/total profile/license/quyền tải, tokenizer/mobile ops, nguồn corpus và quyền export/quantize/distill/train nếu cần, resource targets mới/thiết bị/công cụ đo pin, delta feedback/uncertainty nếu contract hiện tại thiếu. Reviewer song ngữ và held-out thật là dependency, không bịa người duyệt. Metadata không chứng minh có model nhỏ đủ toàn P0.

Nếu không profile nào đạt quality + budget, báo **No-Go**: capability/metric fail, coverage, actual bytes/RSS/latency/energy, license/device blockers và so baseline. Đề xuất để chủ dự án chọn: (1) chỉ nghĩa/ví dụ biên tập T18/T21 + T25 tham khảo/tự kiểm, hoãn assessment; (2) capability nhỏ đạt gate với giới hạn bài/dạng lỗi rõ ràng, hoãn phần chưa đạt; (3) nghiên cứu student/head task-specific bằng corpus có quyền, ước lượng chi phí trước thử. Đều là thay đổi scope cần quyết định, không tự coi T28 DONE. Không thay bằng LLM lớn/cloud, bỏ EN↔VI/tier thấp ngầm hoặc hạ quality gate. Rollback disable capability, giữ dữ liệu/core; release chờ AC hoặc quyết định scope rõ ràng. Tiến độ, approval và evidence ở [Implementation status](../IMPLEMENTATION_STATUS.md).

Đồng bộ T24 v0.1.2: T24 sở hữu dependency resolution/pin ORT Android và audit alignment/Sherpa public footprint; T28 chỉ reuse runtime/capability đủ kiểm chứng, không mở lại LLM/GGUF hoặc tạo runtime/framework mới. Các audit/proposal này không thay quality gate, không tự là quyền tải model/đổi native hoặc quyết định loại alignment. Approval hướng nghiên cứu không là Go production; báo shortlist và spike cụ thể trước tích hợp.
