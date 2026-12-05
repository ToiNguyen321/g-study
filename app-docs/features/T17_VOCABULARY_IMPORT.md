# T17 — Smart Vocabulary Import & Flashcard Deck

<!-- feature-meta:start -->
```json
{
  "featureId": "T17",
  "specVersion": "0.2.1",
  "ownerTasks": ["T17"],
  "dependsOn": ["T19_ONBOARDING.md", "T18_OFFLINE_DICTIONARY.md", "F03_VOCABULARY.md", "F07_REVIEW_MISTAKES.md", "T15_FLASHCARDS.md", "AI_PROVIDER.md", "F08_SETTINGS_BACKUP.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

Người học dán danh sách từ/cụm, nội dung tự do hoặc chọn file để tạo học liệu Flashcard nhanh; không buộc biết format, không buộc dùng AI, không nhập trùng hoặc reset lịch ôn. Hỗ trợ nhiều profile theo T19; dictionary-first theo T18; local parser trước, AI Gemini tùy chọn nếu cần extraction/enrichment. Không tạo backend, tài khoản, LLM offline, scheduler mới hay tab mới.

Required theo thảo luận 05/12/2026: Smart Import, preview sửa/chọn nghĩa, deck và học theo deck, nguồn gốc dữ liệu rõ, hiệu năng. P0: paste, TXT/CSV/TSV/JSON, parser và mapping, AI extraction/enrichment optional, dictionary batch, preview/dedupe, commit atomically, deck management/study, backup. P1: XLSX, image/PDF chỉ nếu được duyệt sau; P2 Anki/share/topic generation. Không import URL hoặc PDF trong P0, không scan bài tùy tiện để tạo nghĩa, không gửi dữ liệu nếu thiếu consent.

Observed từ F03: identity profile/normalizedForm/type, VocabularySense nhiều nghĩa, chưa có nghĩa vẫn lưu Vocabulary, tạo thẻ đầu khi có nghĩa; occurrence chỉ từ Reader selection hợp lệ. T15: card identity shared giữa Reader/deck/all, custom deck P1 chỉ membership, scheduled/free practice tách; status ghi active scheduler legacy T11 chưa FSRS gate. T17 đề xuất đưa text custom deck P0 vào owner T17, thay đúng scope custom-deck của T15 (T15 giữ scheduler/card/source semantics và context/cloze P1), không tạo hai hệ thống deck. Audit snapshot d80d0ae: identity/schema hiện có, DI dùng English processor và legacy scheduler, picker hiện chỉ cho ZIP backup, backup version 17 trong khi registry có migration 18; chi tiết và giới hạn trong status, chưa xác nhận compatibility. Parser đã có một phần ngoài gate, chưa coi là T17.03 hoàn tất. T17 Core sau T19.05 và T18.07 Dictionary Contract Ready; dictionary production integration sau T18.06; core parser/domain có thể phát triển độc lập với pack installed/AI ready, capability unavailable/manual vẫn học; không đợi T19 onboarding B hay FSRS hoàn tất. T19/T18 không phụ thuộc T17. T05 giữ provider/security/consent. F08 giữ backup semantics.

## 2. Nghiệp vụ

### BR-01 — Nhập dữ liệu, scope và parser

- Entry Vocabulary tab (S05) hoặc Deck detail → Import. Capture owner/profileId/targetLanguage/explanationLanguage theo T19; hiện cặp ngôn ngữ rõ, không dùng uiLocale làm nghĩa. Chọn đích: tạo deck mới (default cho import từ danh sách), deck có sẵn cùng profile, hoặc Vocabulary chung. Tên deck draft có thể lấy tên file sau sanitize, user sửa; không overwrite deck cũ do trùng tên. Profile switch khi draft dirty dùng confirm, cancel/invalidate async, không chuyển draft tự động sang profile khác.
- Paste hoặc file picker local TXT/CSV/TSV/JSON, giới hạn đề xuất 2 MiB UTF-8 đọc thực, tối đa 1.000 input rows (có thể chia thành nhiều import), UTF-8/BOM/CRLF/Unicode, reject invalid encoding/oversize/unsupported, không execute formula/HTML/script/URL. CSV parser quote/escape/newline/delimiter theo chuẩn thư viện hiện có hoặc parser nhỏ được test; không split(',') mù. Detect structured format/header và delimiter có confidence; preview mapping column khi ambiguous/missing header; không parse câu tiếng Trung theo khoảng trắng; dòng tự do một từ/cụm hoặc `term | meaning` / tab nếu rõ, không suy từ câu dài là term. User chọn mode/mapping thủ công khi không chắc. Preserve raw row chỉ trong draft bounded, không log/backup raw file; no content sniff unsupported network.
- Internal normalized import row versioned: term required, type optional default word nếu user/parser xác định một từ; ambiguous type gợi ý và user chọn, không giả type với ngôn ngữ không space; meaning/definition/reading(phonetic theo F03)/lemma/POS/example/exampleTranslation/personalNote nullable. Source/explanation languages theo profile, structured metadata khác cặp → cảnh báo chọn lại đúng profile/loại bỏ row sai, không tự translate. Một row một sense; nhiều nghĩa nguồn được preview thành nhiều candidate rows theo explicit delimiter/schema, không tự gộp hoặc tách dấu phẩy trong nghĩa.
- Mẫu format không bắt buộc: dòng `resilient | kiên cường`, `make progress` (chưa nghĩa); header `term,meaning,phonetic,partOfSpeech,example,exampleTranslation`; JSON `formatVersion: 1, targetLanguage, explanationLanguage, name?, items[]` với field logic nêu trên. Không ép mọi người dùng theo template; cung cấp ví dụ/copy format trong help.

### BR-02 — Dictionary và AI

- Sau local parse: batch lookup T18 trên term/cụm hợp lệ, dedupe keys, map kết quả về từng row; nếu meaning user đã cung cấp không ghi đè. Tìm thấy một nghĩa có thể gợi ý/preselect, nhiều nghĩa bắt user chọn hoặc nhập tay; nguồn gốc `user`, `dictionary` (pack/version/entry/sense + attribution), `aiExtracted`, `aiGenerated` phân biệt ở từng field/row; field thiếu vẫn nullable. Không yêu cầu tải pack để import. Missing pack/no match/timeout giữ draft; cho mở T18 management explicit, quay lại lookup lại đúng profile/rows.
- Với text freeform chưa parse được: nút “Trích xuất bằng AI” theo T05 consent, chỉ lấy term/nghĩa có trong input, không invent; output structured validate, limit và exact source trace/range hoặc row reference nếu khả thi, reject unsupported/malformed/invented candidate, người dùng kiểm tra. AI không quyết định identity/duplicate/DB/định dạng thực thi. Không tự gửi toàn văn bản Reader hoặc file người dùng; preview phần dữ liệu sẽ gửi, task/provider và estimate batch; cancel không commit. Nếu AI unavailable, hướng dẫn nhập tay/mapping, không fake results.
- “Bổ sung nghĩa bằng AI” là hành động riêng cho rows/fields thiếu được chọn; không tự làm giàu cả file, không overwrite user/dictionary trừ explicit replace trong preview. T05 provider thêm extraction adapter task theo contract duyệt, structured schema validate; enrichment reuse explainVocabulary theo term/context/languages nếu đủ. Tách batch nhỏ đề xuất 10–20 rows (size <= giới hạn request/64 KiB response/timeout T05, giảm nếu cần), concurrency 1, cache chỉ task được T05 duyệt với exact input/profile/task/prompt/model/schema version; draft results ephemeral, no assessment cache, no silent retry/network fallback. Retry riêng batch fail do user action theo quota/timeout, partial success giữ draft; cancel/late result discard theo generation. Không gửi input thô cho external provider khác ngoài consent. Có thể copy prompt template + paste output JSON (manual), P1 tiện ích không cần integration khác.

### BR-03 — Preview và duplicate

- Preview hiển thị totals rows, valid, thiếu nghĩa, ambiguity, duplicate/reuse, conflict/invalid, selected eligible; số từ/sense/card/deck membership tách riêng, không count row như card. Filter/search, select all eligible current scope/clear, edit row in sheet, skip invalid, bulk chọn dictionary suggestions rõ ràng chỉ khi unambiguous; selected rows phải có resolution trước commit (missing meaning được save Vocabulary-only explicit). Draft edits không chạm DB; source conflict field label, giữ input original và sửa được; select state keyed row ID, không by index.
- F03 identity owner/profile/normalizedForm/type. Normalize bằng processor T19, không auto stem/lemma/cross-profile merge; cùng term khác meaning tạo sense mới chỉ khi user xác nhận. So exact normalized meaning/explanationLanguage theo canonical whitespace/NFC và case policy đã duyệt, không semantic merge. Same term+same meaning reuse sense/card/membership; same file exact row collapse (hiện số skipped), conflict optional fields không overwrite, có thể explicit fill field trống sau preview. Existing archive phải explicit restore, không tạo record khác; preserve schedule/log/status. Same term multiple meanings user chọn reuse/new sense, không gộp tùy tiện. Cùng headword khác profile hoặc type là identity khác. Nếu row không có nghĩa, save word chung (hoặc reuse existing), không tạo card/membership sense-based; preview/success báo “Chưa có nghĩa — chưa vào bộ thẻ”, CTA bổ sung nghĩa sau đó thêm vào deck. Không tạo nghĩa/occurrence giả để link deck.
- Khi save, validate scope and captured revisions/identity trong transaction, re-resolve exact duplicates nếu race, nếu thay đổi cần user review mới → rollback toàn bộ, giữ draft và highlight conflicts, không silently chọn sense. Commit selected valid rows atomic gồm Vocabulary/Sense/ensure initial card F03/F07 + deck/membership; no network/inference trong txn. Use actionId/idempotency contract hiện có hoặc durable receipt unique theo owner/profile/import action khi cần xác minh retry sau crash, không tạo generic event framework. Nếu lỗi toàn bộ rollback; no partial write, retry same action; nếu đã commit nhưng UI mất ack, query receipt/committed IDs trả result cũ, không duplicate. Cancel trước commit không mutation, khi atomic commit đang chạy show saving/disable conflicting action, không hứa hủy giữa commit. Kết quả số liệu lấy committed graph/result, không dùng estimate preview.

### BR-04 — Deck và học

- Deck owner/profile; create name nonempty, trimmed, unique canonical name trong owner/profile cho mọi deck chưa soft-delete, gồm cả deck đã archive; rename/description/archive/restore explicit. Archive không giải phóng tên; trùng tên deck archived phải chọn khôi phục deck đó hoặc đặt tên khác, không auto merge. Create/rename/import/restore kiểm tra tên trong cùng transaction với mutation và có unique constraint tương ứng để chặn race; lỗi trùng tên giữ draft, không ghi một phần graph. Deck membership theo senseId, không duplicate per deck, no separate card/scheduler. Add existing valid sense từ Vocabulary, remove link only, archive deck giữ membership/schedule global; archived vocabulary tạm ngưng card theo F03, restore word giữ membership/schedule. Reader virtual deck vẫn derived from occurrences, không material giả để chứa import. Deck của profile khác không xuất hiện trong list/current import.
- Flashcard dashboard/Review setup T15 bổ sung source custom deck, filter eligible shared card theo membership trước daily cap/limit; recognition target→explanation, reverse nếu card type đã có trong active scheduler (không tự enable FSRS/direction mới). Scheduled lấy due/new theo policy hiện hành; free practice theo T15 không thay SRS nếu capability đó đã active, nếu chưa thì không giả chế độ. All/Reader/Deck dedupe card ID; một card ở hai deck và Reader giữ lịch chung, rating một lần theo session action guard. Empty deck/no due khác nhau, CTA add word/free practice nếu capability. Không ép học đa profile trong một session; switch kết thúc/guard T19.
- Result screen sau commit: count new words, reused words/senses, new senses/cards, added membership, skipped/unresolved, missing meaning; CTA Học ngay (source deck/current scope đủ eligible), Xem bộ, Về Từ vựng; nếu no cards, CTA bổ sung nghĩa, không tạo phiên rỗng. Back không replay import commit.

## 3. UI/UX
### Bố cục

Giữ 5 tabs và theme C01/C02/C03/C04/C05/C06/C07/C10/C15/C16. Vocabulary header thêm action Import bên cạnh existing add (overflow nếu space/font lớn), list filter scope All/By Reader/Deck theo T15, không đổi layout ngoài task. Route ID logic, typed profile/deck/importDraftId, không truyền raw file qua navigation params.

```text
T17-S01 Nhập từ vựng                     T17-S02 Xem trước
H < Nhập từ vựng                         H < Xem trước             [Sửa cột]
B Hồ sơ: English → Tiếng Việt             B 100 mục · 80 hợp lệ · 20 cần sửa
  Đích [Bộ mới / Có sẵn / Từ vựng]          [Tất cả] [Thiếu nghĩa] [Trùng] [Lỗi]
  Tên bộ [ ... ]                           [Chọn mục hợp lệ] [Tìm kiếm]
  [Dán nội dung] [Chọn tệp]                 [✓ resilient | kiên cường] [Từ điển]
  [ textarea / tên file + dung lượng ]      [ ] bank | Chọn nghĩa      [Sửa]
  [Format tự nhận / Chọn format]            [✓ ... | Chưa có nghĩa] [Sửa]
  [Ví dụ format / Trợ giúp]                 [Tra từ điển] [Bổ sung AI mục đã chọn]
F [Xem trước]                               F [Lưu 80 mục] (hiện unresolved count)

T17-O01 Chỉnh mục / mapping sheet        T17-S03 Kết quả
H [Sửa mục / Chọn cột] [X]                H Nhập thành công
B term/type/meaning/IPA/POS/example       B Từ mới / dùng lại / nghĩa mới / thẻ mới
  source badge và conflict                  Thêm vào bộ ... / thiếu nghĩa / bỏ qua
  [Chọn nghĩa cũ / Tạo nghĩa mới]          F [Học ngay] [Xem bộ] [Về từ vựng]
  [Khôi phục mục lưu trữ] nếu cần
F [Áp dụng bản nháp]

T17-S04 Bộ thẻ / detail (Vocabulary)     T15 Review setup delta
H < Tên bộ                       [⋮]     B Nguồn: [Tất cả] [Reader] [Bộ thẻ]
B count từ / nghĩa / thẻ / due thật         [Tên bộ · due/total]
  [Tìm kiếm] [Thêm từ] [Import]             [Ôn theo lịch] [Luyện tự do nếu hỗ trợ]
  [term + nghĩa] [⋮ gỡ khỏi bộ]           F [Bắt đầu]
F [Học bộ này]
```

Deck list có thể là scope/section Vocabulary theo source audit, không bắt thêm tab. S01 paste textarea keyboard aware, picker cancel giữ input, format mapping sheet dùng C10 scroll/focus. Preview FlatList row key ổn định, không render all 1k rows; row edit mở sheet/screen fallback font lớn; preserve scroll/selection khi batch hoàn thành. Bottom sticky CTA chừa safe area/keyboard. Result chỉ hiện sau commit thật. Source labels text + icon, không chỉ màu. Labels toàn bộ vi/en i18n T19. No animation nặng.

### Thao tác

| Control | Guard và kết quả |
|---|---|
| Dán/Chọn file/Xem trước | Read bounded, validate, parse local; ambiguous mở mapping; no network tự động |
| AI extraction/enrichment | Explicit consent/task/rows, estimate, progress thật, cancel/retry riêng batch; không mutate DB |
| Dictionary lookup/chọn sense | Lookup đúng profile, missing/no pack → manual/installer, source visible; user confirm ambiguous |
| Edit/Select/Filter | Draft only, validation per row; giữ selection by ID, no invalid silently save |
| Lưu | Chọn >=1 resolved eligible, confirm missing meaning/restore/new sense decisions; atomic commit, disable double tap |
| Học ngay/Xem bộ | Sau commit, source scoped; no due/card hiển thị CTA hợp lệ, không fake session |
| Deck menu | Rename/archive/restore/add/remove link, confirmation ảnh hưởng, không xóa từ toàn cục |

### Trạng thái

Empty input, picker canceled, parser loading/error, ambiguous delimiter/header, oversized/invalid UTF-8, preview partial/missing/duplicates, dictionary unavailable/offline/no match, AI disabled/consent denied/quota/timeout/partial/canceled, dirty back, profile switched, commit pending/stale conflict/rollback/retry/success, deck empty/no due/archived, restore missing. Giữ draft khi lỗi, không percent giả, error localized. On process death trước save: draft nhỏ versioned app-private staging (nếu được duyệt), no auto resend AI; restore draft scope/revision hoặc explicit discard. Nếu staging không khả thi, thông báo draft chưa lưu khi thoát và không hứa resume; T17.01 chốt. Sau save receipt handles retry. Accessibility labels/errors/focus, large font, reduce motion, touch target, UI-A01–10; IDs logic `vocabulary.import`, `import.preview`, `import.save`, `deck.study` map source.

## 4. Dữ liệu và tích hợp

Delta logic, tên/migration thực sau audit. F03/F07 giữ Vocabulary/Sense/Card/Occurrence; T17 sở hữu custom deck membership và import receipt/draft, T15 dùng read-only source selector. Không duplicate entity/scheduler.

| Entity | Field/invariant |
|---|---|
| VocabularyDeck | common UUID/owner/revision/time/deletedAt; languageProfileId, name, normalizedName, description nullable, archived false; unique (ownerId, languageProfileId, normalizedName) khi deletedAt null, không lọc archived; archive giữ tên theo BR-04 |
| VocabularyDeckItem | common fields; deckId, senseId, orderIndex optional nếu UI cần; unique active membership deck+sense, FK/owner/profile consistency via sense→Vocabulary; restore/re-add link idempotent |
| ImportDraft | draftId, captured owner/profile/pair, revision/generation, target deck or new draft name, source format, bounded rows and selections/resolutions/source metadata, optional staged file path; no secret; app-private transient excluded backup |
| ImportReceipt | actionId unique owner/profile, committed deckId nullable, result counts/IDs or bounded digest, state; durable retry only if needed per existing transaction guard, no raw input; retention policy after audit avoids replay old action |

Import row field caps proposed: term 300 UTF-16, meaning/definition/example/exampleTranslation/personalNote 2,000 each, deck name 120, description 1,000; aggregate draft cap 8 MiB serialized, input 2 MiB, 1,000 rows incl expanded senses, parser limits validate before alloc/read; trim/NFC by contract, preserve original surface. Reject/mark invalid no silent truncate. IDs from existing UUID generator, UTC ISO, revision/soft delete from DATA_CONTRACT. Exact duplicate key scoped, parameterized SQL, index deck(profile,archived,name) + item(deck,sense), batched prefetch candidates and reuse existing F03 graph save, no SQL in screen. Validate all selected rows and deck/profile identity in txn, no network; ensure receipt and graph atomic where applicable. Audit F03 single-row use cases to extend batch without duplicating invariants. Migration next registry, no reset, FK check, old backups empty deck fields and optional provenance, new backup includes all decks/memberships and user data, excludes raw file/draft/cache/receipt derived (receipt restore invalidates old draft generation), no downloaded pack, secret. Restore replace F08, validate membership same profile, dangling refs reject, rollback preserve IDs/media. T19 unsupported profile backup preserve deck data, no active view cross scope.

Use cases: parse/validate/mapping (pure or worker boundary), resolveImportDraft (batch dictionary + existing vocabulary), requestExtraction/Enrichment through T05, commitImport, manageDeck/membership, study source adapter. Keep parser independent AI/pack, contract for unavailable; scope explicit throughout. AI_PROVIDER extension task schema and consent must be reviewed, no separate credentials/provider. T18 provenance reused. Format/version draft validation on restart; no arbitrary executable import.

## 5. Thiết kế kỹ thuật
### Component và state

ImportEntry/Preview/Result screen VM owns screen-local state; preview rows/filters/edit sheet local components, reuse existing Vocabulary editor fields when contract fits, not force giant generic form. Parser/mapping pure module, duplicate resolver/transaction use case, dictionary batch adapter via T18, AI task through T05. Deck list/detail/Review source uses existing repository/card scheduler rules; only new membership query, no copied cards. Draft store bounded and typed, selectors per row, stable IDs and callbacks; list virtualization, avoid global store entire preview/locale data. Tests per screen `__test__`, module tests at owner; reusable helpers only if actual reuse. TSDoc explains scope, identity, receipt, transaction and preview stale semantics.

### Lifecycle và chất lượng

Performance P0: local parse/normalization in bounded chunks, avoid synchronous long work on JS/UI thread; use available background/native/worker mechanism only after audit, otherwise yield between chunks with cancel, no fake timer progress. No full file/base64 decode repeatedly, no repeated all-row reparse on edit, no N+1 dictionary/vocabulary queries; SQL batch parameter limit, set/index maps keyed normalized identity, prefetch once per chunk; preview virtualization with bounded row render. Single atomic commit after validation, use batch writes/transaction, avoid nested txn or network, show real saving; no animation-heavy import. Release buffer/draft/handles on exit after policy, cancel stale tasks. Concurrency 1 AI; no inference on boot; dictionary missing not block local manual import. During import do not run audio generation/other expensive jobs automatically; preserve media arbitration T16.

Benchmark release on same devices/workload T19, fixture 100/1,000 rows, 30% duplicate, 10% missing, multi-sense/Unicode/CSV quotes, 3 profiles with existing 10k words/20k senses/50k logs; measure parser→first usable preview, dictionary batch separate, duplicate resolution, edit/filter/scroll, commit duration, p95 UI/JS stalls/frame ratio, SQL calls/plans, peak RSS/JS heap/storage after cancel. 20 repetitions for latency, report p50/p95 and baseline equivalent screen before/after; no paid API for benchmark, AI wait separate simulated/real if authorized, not included local SLA. Budget đề xuất chưa đo: local 100 rows preview ≤300 ms p95, 1k ≤2 s (excluding optional dictionary/AI network), 1k duplicate resolution ≤2 s, 1k atomic save ≤3 s p95 on target device; preview interaction p95 ≤100 ms, no new JS task >100 ms, scroll dropped-frame ratio ≤baseline +2pp, memory steady after 10 imports/cancel returns within +10% stabilized baseline (measure peak separately, proposed incremental peak ≤40 MiB for 1k), no boot/Reader/Review regression beyond T19. T17.01 đề xuất ngưỡng sau baseline; owner duyệt trước nghiệm thu theo gate, parser đã có ghi nhận riêng trong status; native QA cannot be replaced by Jest; if budget not feasible with safe transaction, profile/chunk preparation outside txn, keep atomic write, propose smaller limit for owner decision instead of silently reducing cap or dropping invariants.

Phạm vi đo: parser từ input bytes đã đọc/validated đến rows normalized, báo riêng decode/parse/mapping; duplicate resolution từ rows hợp lệ đến đủ quyết định trùng theo DB fixture, không gồm dictionary. First usable preview từ thao tác Xem trước đến frame render đầu tiên có thể sửa/chọn và có kết quả duplicate, gồm decode/parser/mapping/duplicate/UI, không gồm dictionary/AI; mốc parser và duplicate đo riêng không cộng p95 để suy ra end-to-end. Lookup T18 đo riêng từ request đến kết quả batch mapped, cold/warm; T17 còn đo end-to-end từ Xem trước đến preview đã cập nhật dictionary khi pack ready, không gồm tải/cài pack hay AI. Commit đo từ tap Lưu sau user resolve đến transaction commit durable và hiển thị result; báo riêng thời gian transaction atomic và validation/preparation ngoài transaction. Đo end-to-end từ Xem trước đến preview usable và từ Lưu đến result cùng p50/p95; không đặt ngưỡng số mới trước owner review, báo riêng/no gate số mới. Không gộp AI network; báo khi có cancel/error, không tính fail thành latency thành công. Các budget số hiện có vẫn áp dụng, không giảm.

Audit và baseline tiếp tục song song implementation an toàn: thiếu thiết bị hoặc benchmark không chặn code; dependency nghiệm thu/release và native QA vẫn giữ. Thứ tự subtask có thể điều chỉnh khi nhánh độc lập, ghi lý do và không đánh dấu gate đạt khi thiếu bằng chứng.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T17.01 | Audit source, baseline trước thay đổi, fixture và đề xuất budget/contract | none | AC-01, AC-17 |
| T17.02 | Deck/membership persistence and shared source scope, migration/backup delta | T17.01 | AC-10, AC-11, AC-12 |
| T17.03 | Local parser/format detection/mapping/validation/draft lifecycle | T17.01 | AC-02, AC-03, AC-04 |
| T17.04 | Duplicate resolver và adapter unavailable theo Dictionary Contract Ready | T17.02,T17.03 | AC-08, AC-14 |
| T17.05 | Atomic import graph commit, stale revision/receipt/retry/result | T17.04 | AC-08, AC-09, AC-10, AC-12 |
| T17.06 | Core import UI/preview/result với adapter unavailable và manual path | T17.05 | AC-02, AC-03, AC-04, AC-08, AC-09, AC-13, AC-14 |
| T17.07 | Deck management UI and Review/Flashcard source integration | T17.02,T17.06 | AC-10, AC-11, AC-13, AC-15 |
| T17.08 | Regression native/perf/backup/security/profile and release gate | T17.07,T17.09,T17.10 | AC-05, AC-06, AC-07, AC-09, AC-12, AC-13, AC-14, AC-15, AC-16 |
| T17.09 | Dictionary production integration T18.06, batch lookup/provenance và regression | T17.04,T17.06 | AC-05, AC-14 |
| T17.10 | AI extraction/enrichment sau duyệt schema và consumer integration | T17.06 | AC-06, AC-07 |

T17.01 audit độc lập; T17.02–07 Core sau T19.05 Foundation và T18.07 Dictionary Contract Ready, sử dụng unavailable adapter khi T18.06 chưa sẵn. T17.09 cần T18.06 Production Ready; T17.08 cần T17.09 và full AI contract, native QA, không release từ Core hay fake adapter. AC gán nhiều slice được nghiệm thu theo phần: T17.04/.06/.07 chỉ xác minh Core/unavailable/manual trong AC tương ứng; AC-05–07, AC-13/14 toàn bộ và T17.08 chỉ đạt khi adapter thật/AI paths tương ứng hoàn thành và regression native pass. Nếu AI task schema chưa duyệt, giữ manual path, không đánh dấu AI P0 hoặc AC toàn phần đạt. T19.07 only needs T18.06, not T17 completion.

## 7. Nghiệm thu và kiểm thử

Screen tests in `src/presentation/screens/<screen-name>/__test__/` according to Engineering 2.3/6.2, Vocabulary/Review/Reader integration tests at owner, parser/dup/repo/AI adapter tests at module, real temp DB transaction/FK/migration and backup/media fixtures; E2E native release separate. Mock external file/network/AI/clock only, use real UI action and observable final state; no API key/real user data, discovery verified. Record status and native evidence, UI-A gates.

- AC-01 — Audit confirms existing card identity, active scheduler, deck if any, scope/FK/transaction/backup/AI contract before changes. Kiểm thử: review source/file/lệnh thật, list unsupported/permissions and no invented API.
- AC-02 — Paste/TXT/CSV/TSV/JSON parse correctly without AI, map ambiguous headers/delimiter, preserve Unicode/quotes/newline/phrase. Kiểm thử: S01 paste → preview exact rows, CSV BOM/CRLF/multiline/quotes, TSV, JSON version, manual mapping, no network.
- AC-03 — Bounded input/format validation, invalid rows visible, picker cancel and dirty exit preserve data. Kiểm thử: oversize actual bytes, malformed/invalid UTF-8, 1k+1 rows, wrong pair, executable/unsupported file, field cap; no DB mutation; fix row → valid.
- AC-04 — Draft edit/select/filter/restart/cancel retains scope and choices, no save until explicit. Kiểm thử: preview edit row, filter, select, back/confirm, restart per approved draft policy, profile switch stale draft blocked.
- AC-05 — Dictionary batch fills only missing fields, source/ambiguity visible, no pack still usable. Kiểm thử: fixture match/ambiguous/missing/user meaning, choose sense, verify no overwrite and source; offline/no pack manual path, no silent AI.
- AC-06 — AI extraction explicit consent, structured validation only source content, no auto save. Kiểm thử: free text → request → fake valid/malformed/invented rows/timeout, consent deny no request, preview editable, cancel late response discarded.
- AC-07 — AI enrichment only selected missing fields, bounded batches/progress/retry/cancel, no overwrite/secret. Kiểm thử: 25 rows with 10 selected and partial failure, retry failed batch only, duplicate click no extra request, no network after cancel/switch; payload exact languages and consent.
- AC-08 — Duplicate exact collapse, same sense reuse, different sense explicit, archive restore explicit, preserve user fields and profile identity. Kiểm thử: repeated word within file and DB, same headword other profile/type, two meanings, missing meaning, archived word, edit conflict; preview counts and chosen resolution correct.
- AC-09 — Commit atomic graph and idempotent retry, stale revision re-preview, no fabricated occurrence or card without meaning. Kiểm thử: temp DB inject fail mid-write → unchanged rows/links/logs; duplicate save/relaunch after commit before ack → same receipt, changed meaning revision → rollback; selected counts actual.
- AC-10 — Deck create/rename/archive/restore/add/remove link with same-profile sense, no global deletion or schedule reset. Kiểm thử: import into new/existing/general, duplicate deck name active/archived; tạo A → archive A → tạo/import/rename deck khác thành A bị chặn và giữ draft → restore A giữ ID/membership/lịch; hai transaction tranh cùng canonical name chỉ một thành công, import thua rollback cả graph; add/remove same sense twice, archive/restore; word with no meaning stays Vocabulary-only and visible as missing, adding sense later can add deck; DB FK/scope negative cases.
- AC-11 — Deck/Reader/All shared card identity; source before due cap; scheduled and free practice follow actual T11/T15 capability. Kiểm thử: same sense in two decks/Reader, study deck → rate once → All due updated, no duplicate card/log; free practice doesn't change schedule when supported, no due/empty states correct.
- AC-12 — Backup migration/restore preserves deck/sense/card/history/media/profile; excludes draft/raw input/cache/secret and rejects cross-profile dangling links. Kiểm thử: old/new round-trip, rollback with media bytes, F08 validation/FK, restored archived/unsupported profile retained; no reset.
- AC-13 — UI end-to-end import→preview→edit/select→save→result→view deck/study, no stale action on back, theme/i18n/a11y. Kiểm thử: screen flow with fake boundaries, both locale, text scale, 320/390/430dp, keyboard/scroll/VoiceOver/TalkBack, actual counts and disabled guards.
- AC-14 — Error/retry/offline/no AI/no pack not block import; close/switch safely cancels pending work, no wrong profile commit. Kiểm thử: delayed lookup/AI, switch profile while preview, invalid path/picker error/commit failure then retry, verify A/B data and no stale navigation.
- AC-15 — Existing F03 manual/Reader note, T15 review/Undo, archive and F08 flows unaffected; active scheduler unchanged. Kiểm thử: regression save same word from Reader after import, real occurrence links existing sense/card, review then undo (if active), restore and restart; no new FSRS dependency.
- AC-16 — Local import/perf budget measured and approved on release devices, no startup/screen regression, bounded SQL/memory/frames. Kiểm thử: fixture and repeat counts in mục 5, parser/batch/commit metrics and EXPLAIN plans, trace cancel and UI scroll, baseline/after report; if fail keep feature gate off until fixed/waiver.

- AC-17 — Audit/baseline trước implementation: đo baseline của luồng hiện có theo workload/device mục 5, ghi fixture, baseline, giới hạn và đề xuất ngưỡng để owner chốt; không đòi số after. Kiểm thử: review raw aggregate/sanitized trace, lệnh và điều kiện release Android/iPhone; thiếu thiết bị ghi NOT RUN, không nhận đạt.

## 8. Quyết định và giới hạn

Delta v0.2.1: cho phép implementation an toàn song song audit/baseline; giữ nghiệm thu và gate release, không tự cấp PASS.


Delta v0.2.0: tách AC-17 baseline và AC-16 sau implementation; Core dùng unavailable adapter sau T19.05/T18.07, T17.09 và T17.08 vẫn bắt buộc T18.06/native/full P0. Bổ sung mốc đo riêng và end-to-end, giữ các ngưỡng đề xuất.

Delta v0.1.1 sau review: đồng nhất BR-04/schema/AC-10 về tên deck được giữ khi archive; unique áp dụng mọi deck chưa soft-delete trong cùng owner/profile, kiểm tra nguyên tử cả import và thao tác quản lý. Đây là sửa đặc tả, chưa xác minh migration/source hoặc phê duyệt implementation.

Hướng Smart Import + dictionary-first + AI tùy chọn + deck đã trao đổi. Đề xuất P0 chuyển custom deck text/membership từ T15 P1 sang T17 (T15 giữ source/scheduler rules, P1 context/cloze unchanged); cần owner duyệt delta và source audit, không triển khai hai deck schemas. Cần duyệt identity name/sense, missing meaning Vocabulary-only, draft retention/receipt policy, T05 extraction task schema, parser dependency nếu thiếu, limits và performance budget sau baseline. Không giả đã có pack; audit snapshot d80d0ae là bằng chứng từng phần, còn cần xác minh backup compatibility, scoped batch/transaction, file picker/parser/AI capability và native perf. Không đặt số migration, không sửa schema cũ, không tự bật FSRS/cloud, không thêm XLSX/PDF ngoài scope. Rollout gate T19/T18 + T17.08, manual path nếu dictionary/AI không sẵn; nếu import disabled, giữ dữ liệu đã lưu và deck học được ở safe existing path, không drop membership. Status/approval ở IMPLEMENTATION_STATUS.
