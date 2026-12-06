# Bàn giao phiên T17–T19 — 05/12/2026

## Yêu cầu và giới hạn

- Người dùng yêu cầu tiếp tục hoàn thiện T19, T17, T18; **bỏ qua nghiệm thu**, ưu tiên code và build. Không tự commit, push, phát hành, tải gói lên host hoặc xóa thay đổi sẵn có.
- Người dùng đang tự chạy Metro và iOS, từng phản ánh máy quá tải. Không khởi chạy thêm build Xcode/Metro nặng song song khi chưa cần; hai build Xcode do phiên này khởi chạy đã chủ động dừng. Metro bundle riêng đã hoàn tất ở snapshot cũ; không coi là build snapshot hiện tại.
- Tuân thủ `AGENTS.md`, đặc tả T17/T18/T19 và `app-docs/IMPLEMENTATION_STATUS.md`. Worktree ban đầu có nhiều thay đổi đã stage, gồm native audio, docs và playback; phải bảo toàn.

## Tình trạng code

- **T19 PARTIAL:** intro, skip/completion, migration, tạo/reuse bài mẫu trong transaction, gợi ý Reader, CTA Today, khôi phục hồ sơ Anh–Việt theo hành động người dùng và backup. Chưa xác minh toàn luồng hoặc native.
- **T17 PARTIAL:** paste/TXT/CSV/TSV/JSON, native picker tối đa 2 MiB và UTF-8, mapping cột, preview/sửa/chọn/lọc (giữ dòng lỗi để sửa), nhận diện từ trùng và tùy chọn khôi phục, commit transaction qua F03, receipt retry, custom deck, backup và lọc phiên Review theo deck; có quản lý deck cơ bản và thêm nghĩa đã lưu trực tiếp. Cần rà những nhánh spec còn thiếu, đặc biệt giới hạn và hiệu năng, các kết quả đếm, hành vi restore/duplicate và UI deck; không suy diễn đã đạt AC.
- **T18 PARTIAL:** schema fixture, reader SQLite read-only, registry device-local, staging/promotion, interface/transport HTTPS native giới hạn byte/không redirect/hủy, màn quản lý và lựa chọn nghĩa Vocabulary/Reader/Import, provenance lưu ở sense và backup. `src/domain/entities/dictionary/pack-descriptors.ts` **đang rỗng có chủ đích**: chưa có host, chưa đủ bằng chứng chất lượng/giấy phép để bật pack. Không giả pack khả dụng hoặc tự tải lên host.
- Migrations hiện có đến `024-bootstrap-state.ts`. `023` bao gồm xử lý tương thích receipt khi một phiên bản migration 20 sớm đã chạy trong worktree; `024` lưu nguồn bootstrap để phân biệt fresh/upgrade và giữ quyết định sau khởi động bị ngắt. Không sửa migration đã chạy; migration mới tiếp theo lấy số từ registry.
- Native module `GStudyMedia` có các phương thức chọn file và tải dictionary mới. Codegen và native iOS/Android cần build lại để nạp; người dùng đã chạy iOS trước một số thay đổi native nên app đang chạy có thể chưa có các phương thức này. Chưa xác nhận compile native sau các thay đổi cuối.

## Nguồn từ điển và artifact

- Người dùng chọn WikDict; danh mục WikDict không có en–vi. Người dùng sau đó đồng ý dùng Vietnamese Wiktionary qua kaikki.org/Wiktextract. Dump `/tmp/gstudy-viwiktionary.jsonl.gz` SHA-256 `1f0abd21982660b5fc2eff5eb3fbacbed2d9fe8f476af794dbed0d927ffb8187`.
- Gói nghiên cứu `/tmp/gstudy-kaikki-leipzig-en-vi.sqlite`: 14.286.848 byte, SHA-256 `413b09abc4a7018c2c2bbe14ad1f0061c0d1f3e2ef3794e57875c3c28c1d7295`, 10.723 entry theo từ loại, 28.862 nghĩa, 7.625 dạng từ. Script `scripts/build-kaikki-dictionary.mjs` tạo pack từ dump và danh sách tần suất Wikipedia/Leipzig, yêu cầu hash ghim của cả hai nguồn. Dạng từ khớp khoảng 76,7% trong 9.941 mục xếp hạng, dưới mục tiêu 90%; chất lượng nghĩa, attribution và quyền phân phối chưa được kiểm định. Không bật pack thật chỉ từ số liệu này.
- File `/tmp/gstudy-kaikki-common-en-vi.sqlite` dùng danh sách Google có điều khoản phân phối chưa rõ; **không dùng để phát hành**. Bản toàn bộ `/tmp/gstudy-kaikki-en-vi.sqlite` vượt giới hạn cứng 50 MiB. Các file `/tmp` có thể bị xóa theo vòng đời môi trường; script/dữ liệu nguồn cần được xử lý lại nếu mất.
- Người dùng xác nhận **chưa có host**, yêu cầu tiếp tục code phần còn lại. Cần URL HTTPS ổn định, descriptor kèm hash/bytes/version, nguồn hợp lệ và các điều kiện kích hoạt T18 trước khi bật tải; việc publish/deploy cần quyền riêng.

## Kiểm tra và build

- `yarn typecheck` PASS sau migration 24, recovery profile và sửa UI. Không chạy lại nghiệm thu/Jest theo yêu cầu người dùng. Kết quả test cũ trong status chỉ bao phủ snapshot cũ.
- Xcode Simulator build do agent khởi chạy đã dừng theo ngữ cảnh người dùng tự chạy iOS/Metro; không báo PASS/FAIL sản phẩm từ lần dừng. Metro bundle riêng hoàn tất trước các sửa tiếp theo, không bao phủ snapshot cuối.
- Cần tiếp tục code và xử lý lỗi compile thực tế từ build của người dùng nếu có. Kiểm tra lại typecheck/native build khi phù hợp với chỉ dẫn mới, tránh chạy nhiều tiến trình nặng đồng thời. Không đánh dấu DONE/release khi các gate bắt buộc chưa đạt hoặc chưa có waiver.

## Bước tiếp theo

Cập nhật cuối: migration mới nhất là `025-onboarding-target.ts`, lưu ý định bài mẫu qua restart; intro đã tách VM `hook.ts`. Typecheck PASS sau thay đổi. Chưa nghiệm thu hoặc xác nhận build native cuối.

1. Đọc `git status --short`, `git diff` và trạng thái hiện tại trước khi tiếp tục; giữ thay đổi đã stage và unstaged. Xem lại migration 20–23, đặc biệt tính tương thích khi app hiện tại đã chạy phiên bản đầu của migration 20, cũng như schema/provenance/restore.
2. Hoàn thiện các nhánh T17/T19 còn thiếu theo owner spec; sửa lỗi người dùng báo từ app đang chạy. Code import có batch preflight/membership nhưng F03 vẫn gọi transaction-level operations từng mục; budget hiệu năng chưa được đo.
3. T18: hoàn thiện/audit transport native, hash, schema, rollback, cancellation, provenance và lifecycle; kiểm chứng nguồn/xếp hạng/attribution, giải quyết độ phủ và host trước khi tạo descriptor thật. Không dùng source khác hoặc thay phạm vi sản phẩm khi chưa được duyệt.
4. Cập nhật `app-docs/IMPLEMENTATION_STATUS.md` theo đúng snapshot và kết quả thực. Người dùng đã yêu cầu bỏ qua nghiệm thu, nên không tự chạy bộ nghiệm thu trừ khi có chỉ dẫn mới; build native phải phối hợp để không chạy cạnh tranh với iOS/Metro của người dùng.
