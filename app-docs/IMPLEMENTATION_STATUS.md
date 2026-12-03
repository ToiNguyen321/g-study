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
| T02 | [F01_LIBRARY](features/F01_LIBRARY.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Library, migration 2; local test; smoke chưa đủ |
| T03 | [F02_READER](features/F02_READER.md) | LEGACY | Đã cập nhật nút Reader | NOT RUN sau thay đổi | NOT RUN | PARTIAL | Chọn cách nghe, công cụ câu và luồng T07 |
| T04 | [F03_VOCABULARY](features/F03_VOCABULARY.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Từ/sense/occurrence, thẻ đầu, migration 5 |
| T05 | [AI_PROVIDER](features/AI_PROVIDER.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Gemini BYOK/cache, migration 6; API thật chưa xác minh |
| T06 | [F04_TRANSLATION](features/F04_TRANSLATION.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Song ngữ/dịch hai chiều, migration 7; AI thật chưa xác minh |
| T07 | [F05_LISTENING](features/F05_LISTENING.md) | LEGACY | Đã cập nhật audio theo đoạn và mẫu giọng | NOT RUN sau thay đổi | NOT RUN | PARTIAL | Gemini thật chưa xác minh; cache mẫu dùng kho audio local hiện có |
| T08 | [F05_LISTENING](features/F05_LISTENING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Chính tả local, migration 10 |
| T09 | [F06_SPEAKING](features/F06_SPEAKING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Recording AAC/M4A, migration 11 |
| T10 | [F06_SPEAKING](features/F06_SPEAKING.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | Luyện nói, migration 12; shadowing đồng thời chưa xác minh |
| T11 | [F07_REVIEW_MISTAKES](features/F07_REVIEW_MISTAKES.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | SRS/S13, log/sổ lỗi, migration 13 |
| T12 | [F08_SETTINGS_BACKUP](features/F08_SETTINGS_BACKUP.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | PARTIAL | 5 tab, settings, ZIP; đã sửa lỗi file ID/rollback theo báo cáo |
| T13 | [T13_RELEASE_QA](features/T13_RELEASE_QA.md) | LEGACY | Theo baseline | Theo baseline | Chưa tái kiểm | TODO | Chưa có báo cáo hoàn tất task release; có một số smoke simulator cũ |
| T14 | [T14_OFFLINE_TTS](features/T14_OFFLINE_TTS.md) | LEGACY | Đã cập nhật luồng sửa model | NOT RUN sau thay đổi | NOT RUN | PARTIAL | Chờ kiểm chứng model thay thế, khả năng khôi phục và AC-10 trên thiết bị |
| T15 | [T15_FLASHCARDS](features/T15_FLASHCARDS.md) | LEGACY | Đã cập nhật preview khoảng ôn | NOT RUN sau thay đổi | NOT RUN | PARTIAL | Preview và rating dùng chung quy tắc chọn scheduler, cấu hình app vẫn dùng lịch T11 |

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
