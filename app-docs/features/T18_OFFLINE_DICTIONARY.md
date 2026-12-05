# T18 — Dynamic Offline Dictionary & Language Packs

<!-- feature-meta:start -->
```json
{
  "featureId": "T18",
  "specVersion": "0.2.1",
  "ownerTasks": ["T18"],
  "dependsOn": ["T19_ONBOARDING.md", "F02_READER.md", "F03_VOCABULARY.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

Từ điển offline là nguồn tham khảo cho Reader, Vocabulary và Import; người dùng chọn ngôn ngữ chính/ngôn ngữ học, GStudy tự đề xuất gói đúng hướng. Dictionary-first, AI-assisted, local-first; không cần backend, không tải mọi từ điển vào APK/IPA, không cài LLM. P0: catalog curated, gói SQLite chuẩn hóa, tìm theo cặp, tải/cài/cập nhật/gỡ, tra đơn/hàng loạt, đề xuất trong T19, bổ sung từ vựng qua F03. P1: gói mở rộng, từ điển trung gian/ML Kit với provenance dịch máy nếu được duyệt, đề xuất từ trong bài theo rule. P2: import StarDict tùy ý. Không hỗ trợ mọi cặp ngôn ngữ ngay, không tự phân phối dữ liệu chưa rõ license.

Required: tự tìm theo profile, ưu tiên dung lượng thấp, không ép tải, giữ app nhanh. Observed: GStudy dùng OP-SQLite, F03 vocabulary/sense/occurrence riêng theo profile, T14 installer tài nguyên có lifecycle/security, DATA_SECURITY §7 ràng buộc artifact. Nguồn từng nghiên cứu (chưa audit data/license/schema/tốc độ thực tế): [FreeDict](https://freedict.org/documentation/), [WikDict](https://www.wikdict.com/page/download), [Skypedia](https://github.com/skypediacode/english-vietnamese-dictionary), [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), [Kaikki](https://kaikki.org/dictionary/). Danh mục upstream để discovery phía build, không phải nguồn auto-trust trong runtime. Ưu tiên một cặp en→vi có dữ liệu tốt; chỉ mở cặp khác khi audit nguồn và T19 capability thật. Không giả có gói tinh gọn 5 MB. Không có source app/asset thực để đo hoặc chứng minh giấy phép.

Dependency: T19 Phase A gate T19.05 (không đợi onboarding B); F02/F03 giữ ownership học liệu. T18.07 công bố Dictionary Contract Ready sau audit; T17 Core dùng unavailable adapter, T19.07 và T17.09 dùng production khi T18.06 đạt; T18 không phụ thuộc T17. T14 là reference lifecycle, không copy engine hoặc buộc tải TTS. Rules DATA_SECURITY/DATA_CONTRACT/ENGINEERING/ UI_UX/THEME và Design System áp dụng.

## 2. Nghiệp vụ

### BR-01 — Catalog và chọn pack

- Dùng curated catalog JSON versioned trên HTTPS static hosting đã duyệt (có thể GitHub Releases/hosting tĩnh, chưa chọn host). App có catalog bundled/cache last-known-good nhỏ, refresh khi mở màn tài nguyên/onboarding recommendation nếu online, không block boot/Reader; không gửi nội dung học lên catalog. Validate schema, source trust, limits, version/expiry; lỗi giữ last-known-good, ghi rõ offline/stale, không cài pack từ metadata hết hạn hoặc chưa xác minh. Không fallback sang arbitrary URL.
- Input targetLanguage và explanationLanguage từ profile T19, không dùng uiLocale/voice. Canonical BCP-47 map script/region theo bảng tương thích rõ; không tự đảo cặp, không gộp simplified/traditional nếu pack không declare coverage. Primary mặc định explanation của profile mới. Direct match đúng hướng, schema/format/app support/license verified, ưu tiên gói tinh gọn đủ chất lượng, sau đó rank deterministic theo tier/quality/version/download size/id. Không tự lấy nghĩa theo tiếng Anh nếu user muốn tiếng Việt. P0 nếu không direct: “Chưa có gói phù hợp”, có thể nhập tay/AI consent; cho user chủ động xem catalog gói khác nhưng không gắn sai profile. Dịch pivot P1 phải được chọn riêng và label.
- Recommendation group theo profile, dedupe packId+version, nếu đã cài hợp lệ hiện “Đã cài”; version mới tương thích hiện update, không tự update. Hiện count và download bytes, installed bytes riêng; chưa biết dung lượng không giả 0. Không chọn gói chỉ vì nhỏ nhất; report coverage trên corpus, POS/IPA/meaning/examples coverage, lỗi nguồn.

### BR-02 — Build pack ngoài điện thoại

- Script build local/CI sau quyền duyệt dependency/source: fetch version pinned từ nguồn allowlist, verify upstream provenance/checksum/license; normalize dữ liệu về schema chung, preserve source attribution per entry/sense, không gộp sense qua nguồn thiếu identity; mapping field thiếu nullable, không sinh dữ liệu bằng AI trong pipeline mặc định. Build SQLite index cho exact/batch lookup, variant/form alias nếu nguồn có, compress artifact (định dạng archive nén chọn sau spike; P0 ưu tiên gzip một file, không arbitrary archive); export manifest signed/trusted hash và schema/version, count/bytes/license/attribution. Không chạy script từ upstream. License audit data gốc/derived attribution/share-alike trước publish, không mặc định mọi repo MIT cho data; chưa rõ nguồn thì không ship. Không publish/upload trong SPEC hoặc khi chưa có quyền.
- Gói tinh gọn ưu tiên 5k–10k từ/cụm thông dụng theo danh sách tần suất có license phù hợp, nghĩa phổ biến, IPA/POS và example nếu có, bỏ media/HTML dư; preserve source fidelity và tag thiếu field. Không cắt từ theo sort alphabet hay tự chọn một nghĩa sai. Build full tham chiếu offline để so độ phủ nếu license cho phép, không bắt người dùng tải. Mục tiêu đề xuất tải ≤5 MiB, cài ≤12 MiB cho gói tinh gọn en→vi, không coi là dung lượng đã đo. Nếu chưa đạt độ phủ/chất lượng, report tradeoff và chủ dự án chốt pack, không tự hy sinh nghĩa để pass size. Không cần basic/standard/advanced/full đồng thời; P0 một pack đã kiểm định/cặp, mở rộng sau nhu cầu.

### BR-03 — Download/install lifecycle

- Settings/Onboarding/Reader CTA mở installer, confirm kích thước tải, peak disk cần thiết (compressed+expanded+staging+old pack nếu update, reserve), network policy theo app; không tải ngầm, không cần Wi-Fi bắt buộc nếu user xác nhận dữ liệu di động. State `available`, `queued`, `downloading`, `verifying`, `installing`, `ready`, `updateAvailable`, `failed`, `removing`, `missing/corrupt`; progress bytes thật, cancel/retry explicit, dedupe job identity, max 1 job active P0 để tránh I/O/CPU contention. Tải theo stream/native adapter có sẵn nếu phù hợp, không base64/JS buffer toàn file. Resume chỉ khi adapter hỗ trợ Range/validator và checksum đầy đủ; nếu không, restart rõ ràng. Pause khi background nếu không có capability đã duyệt; không giữ app sống hoặc claim download nền.
- Verify trust trước download, fixed HTTPS origin/redirect deny (hoặc allowlist đã duyệt và kiểm tra từng hop), actual compressed/decompressed bytes caps, streaming SHA-256 từ manifest đã xác thực/pinned trust, reject version/schema mismatch, path traversal/symlink/archive extra files. Hash từ cùng metadata chưa đáng tin không tự chứng minh publisher; chọn trust mechanism và key rotation khi audit. Không chạy extension/SQL từ artifact. SQLite open read-only, disable extension load/unsafe schema features (xác minh adapter), fixed queries, validate table/column/index/schema allowlist, integrity/quick_check theo budget, sample rows bounded. Không attach file vào user DB để execute arbitrary SQL. Không dùng pack không verify được; nếu OP-SQLite không hỗ trợ safe read-only/multi-DB, spike phương án tối thiểu cần duyệt, không đổi engine âm thầm.
- Stage trong sandbox, close handle/lease trước replace, atomic rename/promote và commit registry/recovery marker, không ghi đè version đang dùng; fail/cancel/kill giữ pack cũ ready, dọn partial/orphan đúng identity sau recovery. Startup chỉ hydrate registry nhẹ, validate on use/lazy, không full hash/integrity scan toàn pack mỗi boot, phát hiện file missing/corrupt và hiện repair/reinstall. Gỡ pack explicit confirm liệt kê profile sử dụng, stop new lookup/release handles trước remove, giữ Vocabulary/Sense/ReviewCard/media lịch sử. Resource dùng chung theo pack identity, không duplicate mỗi profile. Không tự purge pack đang dùng theo LRU; chỉ cache dẫn xuất được giới hạn.

### BR-04 — Lookup và lưu

- Exact surface/normalized lookup bằng LanguageProcessor/resolver T19, giữ cách viết/offset gốc; lookup alias/lemma chỉ khi source có mapping hoặc processor có capability đã duyệt; không đổi identity Vocabulary hoặc tự merge went/go. Search/autocomplete prefix nếu cần trong Vocabulary, debounce/cancel, query limit; không scan toàn DB hoặc lấy tất cả senses một lần. Trả danh sách `DictionaryEntry` có nhiều sense/reading/POS/source, field thiếu ẩn, không chọn nghĩa đầu làm đáp án mặc định khi ambiguity. Context Reader giữ offset gốc; từ điển không nhận toàn bài qua network. Batch lookup cho T17 dedupe normalized keys và chunk bind params theo giới hạn adapter, preserve mapping input row/order, missing/ambiguous/available riêng, không N+1. No fuzzy/semantic model P0.
- Reader chọn từ/cụm → “Tra từ điển” hoặc local suggestion khi entry có sẵn; Vocabulary add/edit → lookup → chọn sense(s) rõ ràng → draft F03; ưu tiên dữ liệu user đã lưu, không auto overwrite. Nếu user lưu nghĩa: copy snapshot nghĩa, reading/POS/example có thật và provenance (source pack id/version/entry/sense ref, source label/license attribution) vào dữ liệu học qua transaction F03, không FK bắt buộc tới file pack. T17 import cũng dùng draft, không tự lưu/thêm card. Không tạo occurrence nếu không phải selection Reader hợp lệ; F03 chuẩn hóa/identity/card rules giữ nguyên. Khi gỡ/cập nhật pack, dữ liệu đã lưu còn nguyên. Nếu thiếu nghĩa, manual hoặc T05 Gemini consent explicit, không silent cloud fallback. Từ điển chỉ là nguồn tham khảo, không thay dữ liệu user hoặc auto grade nghĩa.

## 3. UI/UX
### Bố cục

Reuse theme, C01/C02/C04/C05/C06/C07/C10/C15, C16. Entry S17 → T18-S01, S04 Reader/C10 word note và S07 Vocabulary editor lookup/installer CTA; T19-S03 chỉ tiêu thụ recommendation, không duplicate install screen.

```text
T18-S01 Tài nguyên từ điển               T18-O01 Tra từ điển (sheet)
H < Từ điển offline                     H Từ điển · resilient         [X]
B Đang học: English → Tiếng Việt        B /rɪˈzɪliənt/ · adjective
  Đã cài: [gói/version/dung lượng]         [ ] kiên cường / ...
  Đề xuất: [tên gói, nguồn, mục từ]        [ ] có khả năng phục hồi / ...
  Tải x MB · Cài y MB                      Ví dụ (nếu có) · Nguồn từ điển
  [Tải xuống / Cập nhật]                   [Nhập thủ công] [Gợi ý AI]
  [Tiến độ thật / Hủy / Thử lại]         F [Dùng nghĩa đã chọn]
  [Quản lý / Gỡ gói]
  Các hồ sơ khác (nếu có)
F (scroll, không bắt CTA cố định)
```

S01 list groups installed/recommended, show license/attribution detail, no match CTA tải sau/nhập tay. Lookup sheet giữ draft/selection Reader khi đổi pack state, không lồng virtual list sai. Màn quản lý dùng lại cho T19/T17. Search input và results bounded; CTA khi ambiguous chưa chọn disabled; kết quả duy nhất có thể preselect nhưng vẫn cần save explicit. UI locale không phụ thuộc ngôn ngữ từ điển.

### Thao tác

| Control | Guard và kết quả |
|---|---|
| Tải/Cập nhật | Trust/format/capability/space check, confirm bytes, enqueue once; update giữ version cũ đến commit |
| Hủy/Retry | Cancel pre-commit, cleanup an toàn; retry đúng pack/version, không duplicate |
| Gỡ | Confirm ảnh hưởng tra cứu, không xóa học liệu, release handles; lỗi giữ trạng thái nhất quán |
| Tra từ / chọn nghĩa | Scope/version validate, kết quả từ pack đang active, cancel stale lookup khi đổi query/profile |
| Dùng nghĩa / AI / nhập tay | Explicit draft, F03/T17 save owner; AI chỉ theo consent T05 |

### Trạng thái

Catalog loading độc lập, cached stale, no match, offline, unsupported, size unknown, download pending/cancel/error, corrupt/missing file, update failed giữ bản cũ, empty search, partial metadata, ambiguity, query error. Không spinner vô hạn hoặc fake count/percent. Error có retry đúng action, no secret/path/raw SQL. Accessibility labels/status, focus restore sheet, font lớn, reduced motion, theme light/dark, safe area; testID `dictionary.pack.download`, `dictionary.lookup`, `dictionary.sense.select` theo source. Reader vẫn đọc/lưu thủ công nếu pack chưa tải.

## 4. Dữ liệu và tích hợp

Contract logic (chưa phải schema source):

| Đối tượng | Trường/invariant |
|---|---|
| Catalog | schemaVersion, catalogVersion, generatedAt/validUntil, packs[], trust/signature metadata; size cap/version compatibility |
| Pack descriptor | packId stable, version, source/sourceVersion, targetLanguage, explanationLanguage, coverage tags/scripts, format/schemaVersion/minAppCompatibility, entryCount, downloadBytes, installedBytes, URL, SHA-256, license/attribution, quality/tier; validate positive bounds, unknown không giả |
| Installed pack registry | packId/version unique, relativePath sandbox, ready/state/verified hash/schema, bytes, installedAt, lastUsedAt optional; device-local, not learning profile owner data; no secret |
| DictionaryEntry | source-local stable entryId, language, headword, normalizedForm, type, forms/readings (system IPA/Pinyin/Kana/locale), senses[] |
| DictionarySense | stable source senseId, partOfSpeech nullable, explanationLanguage, meaning nonempty, definition/example/exampleTranslation nullable, source attribution; mapping optional, không tạo fake ID matching cross-source |
| Lookup request | captured owner/profile context + target/explanation, terms[], optional selected span/context local only; result per input with status match/ambiguous/missing/unavailable/error and provenance |

Pack DB read-only independent from gstudy.db, schema small tables entry/form/sense/reading hoặc compact equivalent after spike; exact index normalizedForm + type, form alias index nếu có; FTS optional only after measured need. Query parameterized, no dynamic SQL from pack. Close idle handles, bounded LRU result cache key packId/version/lookup locale/normalized key, no user data. Registry reuse resource store nếu contract phù hợp, không tạo generic framework khổng lồ. Saved sense provenance optional additive field/storage theo F03 source audit, preserve attribution in backup user records, do not store only remote pointer. F03 owns vocabulary schema, T18 delta provenance scope cần review, migration registry next, old backup nullable; no downloaded pack/registry/cache in backup. Restore giữ device-installed valid packs nhưng recompute recommendation theo restored profiles, invalidate stale jobs/UI; no automatic downloads. User records/backup keep exact snapshot.

Limits đề xuất trước benchmark: catalog ≤1 MiB, pack compressed ≤20 MiB và expanded ≤50 MiB P0, single lookup ≤20 entry candidates và ≤100 senses/page (paginate/explicit more), batch ≤100 normalized unique keys/call, chunk theo bind budget, result text/rows bounded by import caps T17; cache ≤512 keys và ≤4 MiB measured, max 1 open active dictionary handle + bounded leased extra (đóng idle; đo thực tế trước chốt). Không dùng limits để truncate nghĩa đã lưu; preview báo thêm dữ liệu có thể mở. T19/T17 API typed `findPacks(pair)`, `getInstalledPack`, `lookup`, `batchLookup`, `install/update/remove`, `resolveLanguagePair`, names map actual. T19 chỉ gọi recommendation; T17 chỉ đọc lookup; installer không biết onboarding/Reader.

## 5. Thiết kế kỹ thuật
### Component và state

DictionaryCatalog/PackResolver pure logic + source adapter phía build tool (không ship parser cho mọi upstream format). Installer/native file boundary reuse T14 patterns khi stable, không gộp dictionary/TTS lifecycle thành một giant service. PackRegistry/SqliteDictionaryRepository read-only + mapper, scoped lookup use case, F03 draft mapper; screen VM gọi use case, shared download progress component nếu contract thực sự chung; lookup sheet local component ở owner, không duplicate logic query/save. Script build chạy ngoài app; version pinned/license/fixture deterministic, không execute remote code. Không thêm package/host trước duyệt.

### Lifecycle và chất lượng

Không tải/mở/parse pack ở boot hoặc switch profile; chỉ mở khi tra cứu, recommendation đọc registry/catalog metadata nhỏ. No JSON raw dataset vào JS heap; native streaming decompression, batch query, no UI-thread blocking. Dùng exact index và explain plan, tránh full table scan cho lookup, batch chunk, bounded list results, debounce/cancel stale. File lease + serialized install/removal; read cũ đang chạy finish hoặc cancel trước replace, new request chỉ ready version; không giữ transaction user DB qua lookup/network; stale profile guard T19. Download/memory pressure ưu tiên playback/Reader/recording; pause/cancel khi adapter không đủ tài nguyên, đo jank song song; không tự keepalive.

Performance spike cùng release device/fixture T19.01, đo download/installed/peak staging bytes, cold/warm lookup p50/p95 (100 exact hits/misses/phrases/aliases có fixture, 20 cold opens), batch 100/1000 qua chunks, query plans/count, RSS/JS heap peak, UI frame-time khi scroll Reader và install. Coverage: corpus tối thiểu 20 bài mẫu không PII, 1.000 token/cụm đã gắn expected lookup/meaning do người kiểm tra, báo hit/ambiguity/meaning appropriateness riêng; từ thường gặp và long-tail, không coi hit là nghĩa đúng. So mini vs full candidate và baseline app không pack. Ngân sách đề xuất chưa đo: pack compact ≤5 MiB tải/≤12 MiB installed, ≥90% hit trên tập phổ biến đã định nghĩa (báo riêng phrase/long-tail, review chất lượng), p95 warm exact ≤50 ms end-to-end, cold open+lookup ≤250 ms, batch 100 ≤500 ms, 1.000 chunk ≤5 s; khi install không làm Reader scroll dropped-frame tăng >2 điểm phần trăm so cùng workload, không thêm JS long task >100 ms, RSS steady sau close trở về trong +10% baseline sau ổn định; no startup regression ngoài T19 budget. T18.01 chốt budget/fixture sau spike với owner, không claim đạt trước đo, không hạ threshold tùy tiện. Nếu native/quality/size gate chưa đạt, giữ pack không recommend/activate, manual/AI path hoạt động; không buộc T19 onboarding chờ.

Phạm vi đo lookup: warm từ request repository đến kết quả mapped trong app với handle mở; cold gồm mở handle, query và map; batch tính từ một request các keys đến kết quả mapped đủ thứ tự, gồm mọi chunk. Đo query SQLite và mapping riêng cùng end-to-end cold/warm/batch, không cộng p95 từng pha. Import preview có dictionary end-to-end do T17 đo, không tính download/install hay AI vào lookup. Dung lượng và install đo riêng; báo lỗi/cancel riêng khỏi latency thành công. Các ngưỡng mục 5 giữ nguyên, ngưỡng end-to-end bổ sung chỉ là đề xuất cần owner chốt.

Audit và baseline tiếp tục song song implementation an toàn: thiếu thiết bị hoặc benchmark không chặn code; dependency nghiệm thu/release và native QA vẫn giữ. Thứ tự subtask có thể điều chỉnh khi nhánh độc lập, ghi lý do và không đánh dấu gate đạt khi thiếu bằng chứng.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T18.01 | Audit nguồn/license, fixture, khả thi adapter và baseline trước implementation | none | AC-01, AC-14 |
| T18.02 | Build tool, normalized SQLite schema, curated manifest/catalog/pair resolver (sau duyệt nguồn/trust) | T18.01,T18.07 | AC-02, AC-03, AC-04 |
| T18.03 | Registry/installer/update/remove/recovery, space/security/lease, fake file tests | T18.02 | AC-05, AC-06, AC-07, AC-08 |
| T18.04 | Read-only lookup/batch, provenance mapper/backup, Reader/Vocabulary integration | T18.03 | AC-09, AC-10, AC-11 |
| T18.05 | Management UI, recommendation contract T19, offline/error states | T18.03,T18.04 | AC-03, AC-05, AC-07, AC-09, AC-13 |
| T18.06 | Dictionary Production Ready: native/performance/security/license/quality và real adapter | T18.05,T18.07 | AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-12, AC-13 |

| T18.07 | Dictionary Contract Ready: typed boundary, unavailable semantics và consumer fixtures | T18.01 | AC-15 |

Contract Ready không có nghĩa có pack thật: contract mô tả pair/scope, result match/ambiguous/missing/unavailable/error, provenance, batch order/dedupe/chunk, cancellation/stale và version compatibility; fake contract tests kiểm cả consumers, không dùng mock làm production evidence. Production Ready là T18.06 với real pack, license/trust, integration, native và AC-12; không publish/activate trước gate. T18.07 không phụ thuộc T19.05 hay T17; integration T18.04 cần T19.05. T18.01 đo baseline app/adapter khả thi trong quá trình implementation, AC-12 đo candidate sau build; không yêu cầu after ở audit.

## 7. Nghiệm thu và kiểm thử

Flow tests theo Engineering 2.3/6.2 tại screen `__test__/`, Reader/Vocabulary entry tests tại owner, pure catalog/normalization/lookup/installer tests cạnh module, integration DB/file temp thật, fake network/native at boundary. CI không tải file lớn hoặc license chưa duyệt, fixture tiny valid/corrupt. Native release Android/iOS, profile switch/background/low space/audio regression; ghi evidence status. No production content/credentials.

- AC-01 — Audit nguồn/phiên bản/license/provenance/host trust và adapter khả thi trước publish. Kiểm thử: review source URL/version/license thực, fixture reproducible, report permission và benchmark plan; nguồn không đạt bị loại.
- AC-02 — Build pack chuẩn hóa giữ đúng meaning/reading/source, không merge sai sense hoặc fake fields. Kiểm thử: fixture Unicode, duplicate headword/multi-sense/IPA/Pinyin, missing field, deterministic build/content/count/hash; validate license attribution.
- AC-03 — Tìm đúng target→explanation, canonical/script compatibility, ưu tiên pack đủ quality, dedupe theo identity, no reverse/pivot silent. Kiểm thử: chọn vi/en và en/zh, missing/direct/installed/update/multiple profiles, invalid catalog cached fallback, UI đúng size metadata/no fake match.
- AC-04 — Catalog trust/version/schema/bytes validation, không execute artifact hoặc tải URL tùy ý. Kiểm thử: fake unsigned/tampered hash, untrusted host/redirect, wrong format/schema, oversized catalog/archive/traversal/symlink, unexpected DB schema; reject trước activate.
- AC-05 — Download/install explicit, progress bytes thật, no space/offline/cancel/timeout/retry, dedupe jobs. Kiểm thử: S01 tap tải → confirm → progress → ready; cancel/fail retry đúng identity, no automatic download on profile switch; disk fixture low space.
- AC-06 — Update/kill/recovery atomic giữ pack cũ, no stale lease/partial ready. Kiểm thử: inject failure at verify/stage/promote/registry commit, process restart, concurrent lookup, missing/corrupt ready file; check old bytes and state.
- AC-07 — Remove pack explicit giữ Vocabulary/Flashcard lịch và data của mọi profile. Kiểm thử: save sense → review → gỡ pack → reopen/review offline → install new version; ID/sense/log/meaning unchanged, no handle leak.
- AC-08 — Download/cache/model registry không vào backup, snapshot provenance có attribution, restore cũ/nhiều profile an toàn. Kiểm thử: round-trip F08 with media/pack missing, old backup nullable provenance, fail rollback, installed device pack remains, no auto download.
- AC-09 — Reader/Vocabulary lookup offline đúng profile/selected span, ambiguity cho chọn, missing/manual/AI explicit, không ghi đè user. Kiểm thử: Reader chọn repeated word → lookup → chọn sense 2 → save F03 → review; user meaning exists retained; query error/offline no pack manual path; late profile switch rejected.
- AC-10 — Batch dedupe, chunks/query bounded, giữ mapping input/order/missing, không N+1 hay full scan. Kiểm thử: DB fixture 1k inputs trùng/phrase/Unicode → batch → assert result/order/count and EXPLAIN/SQL calls; cancellation/profiles stale.
- AC-11 — Save source snapshot qua F03 transaction, no fake occurrence hoặc duplicate card; pack update/remove không thay nghĩa. Kiểm thử: existing/new/archived word, explicit restore/sense add, same sense reused; failure rollback graph, source metadata preserved.
- AC-12 — Size/coverage/latency/RSS/frame budgets đạt ngưỡng đã duyệt trên fixture và device mục 5, startup không eagerly open pack. Kiểm thử: release native benchmark mini/full candidate, p95/cold/warm/batch/scroll while install, query plan và traces; report chưa đo NOT RUN, không publish pack nếu gate fail.
- AC-13 — UI C01–C16 applicable, light/dark, font lớn, loading/error/no match/offline, accurate progress, no new tabs. Kiểm thử: flow S17→S01→install→lookup→remove, VoiceOver/TalkBack, 320/390/430 dp, back/dirty and restore focus; T19 recommendation consumer fake catalog.

- AC-14 — Baseline trước implementation: fixture, thiết bị release, phương pháp và số đo app/adapter khả thi, cùng đề xuất budget được ghi và trình owner; không yêu cầu pack production hay after. Kiểm thử: review báo cáo, raw aggregate/trace và thiết bị; thiếu evidence ghi NOT RUN.
- AC-15 — Dictionary Contract Ready có boundary typed versioned và unavailable rõ, không đòi pack production. Kiểm thử: contract fixtures match/missing/ambiguous/unavailable/error, batch mapping/order, scope, cancel/stale, provenance và consumer T17/T19; không network/ghi học liệu khi unavailable.

## 8. Quyết định và giới hạn

Delta v0.2.1: cho phép implementation an toàn song song audit/baseline; giữ nghiệm thu và gate release, không tự cấp PASS.


Delta v0.2.0: AC-14 baseline tách AC-12 production; T18.07/AC-15 Contract Ready độc lập T18.06 Production Ready. Gate native, security, license và quality giữ nguyên.

Đã thống nhất tải theo nhu cầu/cặp ngôn ngữ, không AI tìm URL, không bắt buộc dùng từ điển, ưu tiên nhẹ. Đề xuất curated static catalog, SQLite compact pack build ngoài app, một pack/cặp P0, không pivot mặc định. Nguồn/host/signature/license/schema/limits/budget là quyết định kỹ thuật cần audit/chủ dự án duyệt trước publish; chưa có file dictionary thật hoặc số đo, không tuyên bố 5 MiB/90% khả thi cho mọi ngôn ngữ. T18.01 xác minh en→vi trước, cặp khác chỉ theo T19 capability; nếu chưa có nguồn đủ license/quality thì P0 lookup không activate cho cặp đó, hiển thị no match. Rollback tắt recommendation/lookup, preserve installed/user data và lịch, không reset DB. Không đổi T14 engine, không thêm server/package, không sửa migration cũ. Status/approval tại IMPLEMENTATION_STATUS.
