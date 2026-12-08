# T18 — Từ điển Anh–Việt offline: Basic + Full

<!-- feature-meta:start -->
```json
{
  "featureId": "T18",
  "specVersion": "0.3.3",
  "ownerTasks": ["T18"],
  "dependsOn": ["F02_READER.md", "F03_VOCABULARY.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
Một cặp en→vi, hai pack cố định dùng chung schema/repository/installer và UI tra cứu. **Basic** bundle pack 7.005 mục hiện có, tra cứu không mạng ngay lần cài đầu; không chờ Full. **Full** build toàn bộ entry tiếng Anh/nghĩa tiếng Việt hợp lệ từ cùng nguồn, tải tùy chọn qua GitHub Releases. Không catalog remote, resource framework, DB engine mới, fuzzy/semantic search hoặc tự sinh nghĩa. Thay phạm vi v0.3.1 và yêu cầu Basic-only trước đó theo chỉ dẫn chủ dự án; triển khai local/QA ngay, quyền phát hành tách riêng. T17/T19 vẫn hoạt động độc lập.

## 2. Nghiệp vụ
- Full đã cài, đúng descriptor/hash/schema và đọc được → dùng Full. Chưa tải, gỡ, thiếu/hỏng/không được hỗ trợ hoặc query lỗi → đóng Full và dùng Basic. Một lần không tìm thấy từ trong Full hợp lệ trả no match, không mở thêm Basic để tìm từng từ. Không đổi dữ liệu học khi chuyển pack.
- Basic là asset bất biến đi cùng app, không có tải/gỡ; version được cập nhật cùng app. iOS mở file bundle read-only. Android lazily copy asset vào cache ngoài backup khi cần, xác minh hash/kích thước rồi mở read-only. Không tạo registry Full cho Basic; OS xóa cache thì lần dùng sau dựng lại từ asset. Không mở dictionary tại boot.
- Mỗi thời điểm chỉ giữ một handle của database đang dùng. Lease query, cancel/stale generation, LRU và indexed lookup tái sử dụng implementation hiện có. Đóng handle idle sau 30 giây. Cài/gỡ Full đợi lease và đóng handle cũ trước thay đổi file; lần tra sau tự chọn nguồn.
- Tra đúng normalized surface/form có thật. Không tự suy lemma hoặc alias. Nhiều nghĩa phải cho chọn; không tự chọn nghĩa đầu. Copy snapshot meaning/IPA/POS/example/source có thật vào draft F03, giữ field user đã nhập theo F03. Save F03 mới commit; occurrence chỉ khi nguồn Reader hợp lệ. Pack update/gỡ không sửa vocabulary, review, lịch sử hay snapshot.
- Full chỉ tải theo thao tác rõ ràng. Stream gzip → kiểm bytes/SHA-256 nén → giải nén có output cap → kiểm bytes/SHA-256 SQLite/schema/integrity/count → promote file immutable và commit registry nguyên tử. Cancel/timeout/no-space/hash/gzip/schema/DB lỗi giữ bản Full cũ; nếu bản cũ không dùng được thì Basic. Recovery chỉ dọn staging/orphan do installer sở hữu.
- T17 batch lookup dùng cùng pack đang active, dedupe/chunk/order/cancel hiện có; không overwrite dữ liệu user và không tự gửi mạng.

## 3. UI/UX
### Bố cục
Settings → Từ điển offline hiển thị hai card. Basic: tên, version, 7.005 mục và byte SQLite thật, trạng thái Có sẵn trong app/Đang dùng. Full: version, số mục, byte tải/cài thật khi đã build; nguồn/attribution, Tải/Cập nhật/Đã cài, progress bytes/Hủy, Gỡ. Khi chưa có asset phát hành hợp lệ, Full báo đang chuẩn bị, không có nút tải giả. Hiện pack đang dùng và lý do fallback khi Full lỗi; Basic không có nút gỡ.
Reader/Vocabulary dùng editor chọn nghĩa hiện có; thiếu optional field thì không giả nội dung. Không tab mới hoặc màn lookup mới.
Delta v0.3.3 theo yêu cầu 08/12/2026: sau một lần tra không có kết quả, nếu chưa cài Full, Reader và editor Từ vựng hiện một dòng caption hướng dẫn tải Full tại Cài đặt → Từ điển offline. Không hứa Full chắc chắn có từ đang tra; không tự tải hoặc điều hướng. Không hiện gợi ý khi chưa tra, đang tải kết quả, lỗi/unavailable, đã tìm được nghĩa, hoặc Full đã cài (kể cả đang fallback Basic). Thay term/profile/context hoặc đóng editor phải loại kết quả/gợi ý muộn.
### Thao tác
Xác nhận bytes trước tải/cập nhật Full; một job active. Hủy trước promote, sau bắt đầu commit thì hoàn tất. Gỡ Full có xác nhận, sau đó Basic tự hoạt động. Tra cứu giữ draft/selection; chọn nghĩa rồi xác nhận lưu. Retry đúng version, không tự update.
### Trạng thái
Basic ready/error; Full unavailable/missing/downloading/verifying/installing/ready/corrupt/updating/canceled/error/removing; active Basic/Full; no match/ambiguous và optional field thiếu. Dùng progress thật, semantic token, locale vi/en; wrap text/font lớn, vùng chạm ≥48 dp, a11y và focus theo rules. Nhập tay luôn hoạt động khi có lỗi.

## 4. Dữ liệu và tích hợp
- Nguồn thử nghiệm: [Skypedia](https://github.com/skypediacode/english-vietnamese-dictionary), commit `68a5594836e6df8a3fab6eae5efda870ec8044f1`, SHA-256 SQLite nguồn `0166ecc317694b8cc210b634689b42302a7a4b11188c8810df31f5b5a90cd791`. [LICENSE](https://github.com/skypediacode/english-vietnamese-dictionary/blob/68a5594836e6df8a3fab6eae5efda870ec8044f1/LICENSE) và [ATTRIBUTION](https://github.com/skypediacode/english-vietnamese-dictionary/blob/68a5594836e6df8a3fab6eae5efda870ec8044f1/ATTRIBUTION.md) pin hash trong source lock. Tuyên bố CC BY-SA không thay việc xác minh chuỗi nguồn MinhQND/Wiktionary/OVDP. Không tự kết luận tương thích quyền nguồn GPL/CC BY-SA; chỉ QA local khi chưa đủ quyền.
- Basic: 7.005 entry / 28.403 sense, SQLite 7.749.632 bytes, hash `0699642c80a7182ab0c2f4191b99bdd6e4debc96e8531431395caa38a3ad0dee`, schema 1. Dùng lại artifact hiện có; không thay nghĩa/IPA/ví dụ chỉ để đạt gate. Tập chọn từ Wikipedia/Leipzig có hash `76df8fe5ff3417c3630e8918bec4a25929ad43c4b042a6a26587d579b232d8a3`; ghi URL revision/attribution và provenance trong lock.
- Full: toàn bộ source en→vi hợp lệ theo bounds, không lọc danh sách tần suất. Bảo toàn source IDs và thứ tự sense; ID opaque có prefix theo tier, index/schema lookup không đổi. Nghĩa/IPA/POS/example không tự viết lại. Entry vượt runtime bounds bị loại nguyên entry, có ID/lý do trong report. Không cắt text hoặc bỏ bớt sense âm thầm.
- `scripts/dictionary/build-en-vi.py` chạy ngoài app bằng Python chuẩn; nguồn/selection/license pin hash, SQLite source mở read-only/query-only/trusted_schema=OFF, không execute SQL nguồn. Build deterministic ordering, journal_mode=DELETE, integrity/FK và gzip mtime=0; descriptor sinh version/schema/pair/hash nén/hash SQLite/byte counts/count thật. Rebuild cùng input/toolchain phải có cùng hash. Basic assets gồm SQLite + metadata + LICENSE/ATTRIBUTION; Full release assets gồm gzip + descriptor + LICENSE/ATTRIBUTION/CHANGES/reports. Descriptor chưa được duyệt phân phối luôn disabled.
- Full release URL cố định `https://github.com/<owner>/<repo>/releases/download/dictionary-full-v<version>/dictionary-full-v<version>.sqlite.gz`, không latest/raw/main/placeholder runtime. Stream tối đa 20 MiB nén và 50 MiB SQLite; gzip CRC/end-of-stream/output cap, xác minh size/hash trước promote. HTTPS exact host `github.com` → `release-assets.githubusercontent.com`, không user/pass/fragment/port khác 443; validate từng redirect, tối đa 5 hops, không mang auth/cookies. Timeout và abort native. Không tự publish.
- Giữ nguyên registry Full device-local và schema app; Basic metadata không ghi vào user DB. Query pack read-only/schema allowlist/failOnCreate; chỉ mở file đã xác minh. Backup loại cả hai pack, cache và registry như hiện có; chỉ giữ vocabulary snapshot/attribution theo F03/F08. Restore không tải Full ngầm hoặc thay asset Basic.

## 5. Thiết kế kỹ thuật
### Component và state
Mở rộng manager hiện có thêm bundled Basic source và lựa chọn Full→Basic; cùng `openDictionary`, validate pack và lookup repository. Native asset/FS adapter chỉ resolve/copy Basic đã pin; không tạo generic resource framework. Installer hiện tại tiếp tục chỉ quản lý Full. DI nối Basic source khi manager được dùng lần đầu. Settings VM giữ active pack/installed Full/job/progress; screen ghép card Basic + Full. Editor không biết schema/path.
### Lifecycle và chất lượng
Một handle, đợi lease trước close/replace; chặn kết quả thuộc generation cũ, release idle. Indexed exact query, ≤100 unique keys/call và ≤1.000 input batch, ≤50 sense/key; cache 512 keys/4 MiB. Basic mục tiêu cài ≤12 MiB; Full giữ cap 20 MiB tải/50 MiB cài, đo số thật. Mục tiêu Release warm p95 lookup ≤50 ms, cold ≤250 ms, batch 100 ≤500 ms, 1.000 ≤5 s; không suy từ host/Jest. Corpus tự viết 20 đoạn/1.000 từ, target exact-form hit ≥90%; field có dữ liệu không chứng minh nghĩa/IPA/ví dụ đúng. Kiểm định chất lượng và quyền phân phối của **cả Basic lẫn Full** trước phát hành; lỗi source được báo, không tự hạ gate hoặc giấu bằng format/coverage.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T18.08 | Build/metadata/schema shared, Basic assets và Full toàn nguồn; license/quality | none | AC-01 |
| T18.09 | Lazy Basic, manager Full→Basic, installer/recovery Full | T18.08 | AC-02, AC-03 |
| T18.10 | Settings Basic + Full, lookup/editor/import/backup integration | T18.09 | AC-04, AC-05 |
| T18.11 | QA native/security/quality/performance; assets local trước release approval | T18.10 | AC-06 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Basic đúng 7.005 mục hiện có; Full từ toàn bộ en→vi hợp lệ, build tái lập/schema chung. Kiểm tra source fidelity, version/hash/count/bytes/license/attribution, excluded IDs, gzip round-trip/rebuild và không có WAL/SHM. Chưa đủ quyền/chất lượng → không phát hành cả hai.
- AC-02 — Full tải/cài/update/cancel/gỡ/recovery an toàn. Kiểm tra HTTPS/redirect host/hop/port, actual stream caps/hash nén, gzip lỗi/bomb/truncated, SQLite hash/schema/count, no-space, crash/DB fail giữ bản cũ, retry/relaunch; real file/native khi phù hợp.
- AC-03 — Cài app mới, không có Full và không mạng: Basic tra được ngay, không cần vào Settings/tải. Full hợp lệ → chỉ Full mở; gỡ/thiếu/hỏng/query lỗi → đóng Full và Basic trả kết quả. Kiểm tra một handle, query cancellation/stale/idle/lease, cache bounded và indexed query. Android cache bị dọn dựng lại Basic; không mở DB ở boot.
- AC-04 — Reader/Vocabulary chọn nghĩa → draft → save → relaunch/ôn giữ snapshot khi đổi/gỡ pack. Basic/Full không tự overwrite field hoặc tạo occurrence giả. Native theme/font/a11y/error paths theo phạm vi.
- AC-05 — T17 lookup/batch/dedupe/order/ambiguous/missing/cancel dùng pack active; F03/F08 backup/restore không chứa pack/registry, snapshot/attribution không mất, restore không tự tải Full.
- AC-06 — Quality/licensing Basic + Full, 20 đoạn/1.000 từ và device performance/native gates được ghi đúng bằng chứng. iOS kiểm thử trước theo chỉ dẫn chủ dự án; Android code/config được tích hợp, native QA Android ghi NOT RUN đến khi thực hiện. Không dùng mock/host timing chứng minh mobile hoặc release PASS.

## 8. Quyết định và giới hạn
v0.3.3 bổ sung hướng dẫn no-match ở UI theo yêu cầu trực tiếp của chủ dự án; giữ scope Basic + Full, schema, artifact, downloader/installer và yêu cầu quyền phân phối của v0.3.2.
Sửa guard native Android trong cùng delta: chấp nhận alias của chính thư mục hệ thống do Context cung cấp (`/data/user/0` và đường canonical `/data/data`), nhưng dictionary root phải là con trực tiếp thật của thư mục app, file phải là con trực tiếp thật của root. Không chấp nhận symlink thay root/file, traversal hoặc thư mục/tệp ngoài root. Guard thống nhất cho tra cứu Basic, registry và staging tải/giải nén; giữ tên staging, HTTPS/redirect, caps, hash, schema và commit/cancel như cũ.
v0.3.2 kích hoạt Basic + Full thay v0.3.1; không chờ Full để hoàn thiện Basic. Chủ dự án đã cấp quyền code/local QA và bundle thử nghiệm, chưa cấp quyền public pack. Những phát hiện quality/license tại status vẫn còn hiệu lực cho cả hai tier nếu cùng source, không được biến thành approval. Không thay invariant Data Contract hoặc schema học liệu. Không rewrite manager/repository hoặc xây resource framework. Rollback tắt Full download nhưng giữ Basic đã xác minh và dữ liệu học; không xóa dữ liệu user. Tiến độ, kết quả và release blockers chỉ ghi ở IMPLEMENTATION_STATUS.
