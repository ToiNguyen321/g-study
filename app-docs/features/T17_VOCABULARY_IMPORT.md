# T17 — Nhập từ vựng tiếng Anh và bộ Flashcard

<!-- feature-meta:start -->
```json
{
  "featureId": "T17",
  "specVersion": "0.3.1",
  "ownerTasks": ["T17"],
  "dependsOn": ["F03_VOCABULARY.md", "F07_REVIEW_MISTAKES.md", "T15_FLASHCARDS.md", "F08_SETTINGS_BACKUP.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
Người học tiếng Anh muốn dán danh sách từ có sẵn và bắt đầu ôn ngay, không nhập từng từ. P0: dán hoặc chọn TXT/CSV/TSV/JSON, preview/sửa/chọn, lưu vào từ vựng hoặc bộ thẻ, ôn theo bộ. Giải nghĩa tiếng Việt; dùng profile tiếng Anh hiện tại, giữ scope và contract F03/T15. Import không phụ thuộc T18 hoặc T19. Không đợi AI, FSRS, từ điển hoặc đa ngôn ngữ. T18 bổ sung gợi ý nghĩa sau khi lookup thật sẵn sàng; AI extraction/freeform, XLSX, PDF, ảnh, Anki và tự tạo học liệu bằng AI để sau. Tái sử dụng AI giải nghĩa đơn lẻ đã có nếu người dùng chủ động yêu cầu; không thêm AI task/provider trong P0.

## 2. Nghiệp vụ
- Từ Vocabulary hoặc chi tiết Deck, mở Import; chụp owner/profile hiện tại (English, explanation vi), không ghi sang profile khác. Đích: bộ mới (mặc định), bộ đang có hoặc từ vựng chung. Tên bộ mặc định từ tên file hoặc nhập tay; không ghi đè bộ trùng tên.
- Paste/file local UTF-8, tối đa 2 MiB đầu vào và 1.000 mục, kiểm tra bytes trước decode, từ chối encoding sai và file không hỗ trợ; hủy picker giữ nội dung. Hỗ trợ mỗi dòng một từ/cụm, `term | meaning`, TSV và CSV có quote/escape/BOM/CRLF/multiline; JSON version 1 `items` có `term`, `meaning?`, `type?`, `phonetic?`, `partOfSpeech?`, `example?`, `exampleTranslation?`. Không bắt người dùng có header; tự nhận dạng khi rõ, cho chọn delimiter/cột khi mơ hồ. Không diễn giải cả đoạn văn thành từ vựng hoặc chạy công thức/script. Giới hạn đề xuất 32 cột, term 300 UTF-16, meaning/example/exampleTranslation 2.000 mỗi field, tên bộ 120, draft 8 MiB; báo lỗi thay vì truncate. Gợi ý mẫu format dễ copy.
- Preview hiện từ, nghĩa, loại, trùng, lỗi, thiếu nghĩa; sửa/chọn/bỏ chọn từng dòng, lọc và chọn mục hợp lệ. Từ điển T18 nếu có chỉ bổ sung field thiếu, chọn nghĩa khi mơ hồ; nếu không có pack thì nhập tay bình thường. Không tự gọi AI. Không cần lưu draft qua process death P0; báo rõ chưa lưu khi Back, giữ draft khi lỗi/retry trong phiên.
- Identity theo F03: owner/profile/normalizedForm/type; sense theo vocabulary/explanationLanguage/normalizedMeaning. Tái sử dụng từ/nghĩa/card đã có; thêm nghĩa khác chỉ khi user xác nhận; không tự merge theo lemma hoặc overwrite note/meaning. Trùng chính xác trong file collapse; archive yêu cầu restore rõ ràng, giữ lịch ôn. Thiếu nghĩa có thể lưu từ chung nếu user xác nhận, không tạo sense/card/membership giả. Không tạo occurrence ngoài Reader.
- Commit một transaction cho toàn bộ phần được chọn: word/sense/initial card/deck/membership. Validate lại revision, scope, tên deck/duplicate ở transaction boundary. Lỗi rollback, giữ preview; chống double submit và retry sau mất ack bằng action ID hoặc cơ chế idempotency hiện có. Không I/O mạng trong transaction. Kết quả đếm từ/nghĩa/thẻ/membership thật, phân biệt mục bỏ qua và chưa có nghĩa.
- Deck là membership của sense, không copy card/lịch ôn. Tên canonical unique theo owner/profile cho mọi bộ chưa soft-delete kể cả archived. Rename, archive/restore, thêm/gỡ sense; gỡ khỏi bộ không xóa từ hoặc lịch. Nguồn custom deck lọc trước cap/limit scheduler; học theo lịch hiện hành, free practice chỉ nếu T15 đang hỗ trợ thật. Không tự bật FSRS. Cùng thẻ ở nhiều bộ/Reader vẫn một card và lịch chung.

## 3. UI/UX
### Bố cục
Giữ 5 tab và design system hiện hành; không tạo tab mới. Reuse Vocabulary/Review setup, component/sheet và editor phù hợp.
```text
Vocabulary                      Import preview
H Từ vựng       [Import] [+]    H < Xem trước          [Cột]
B [Tất cả] [Theo bài] [Bộ thẻ]   B 20 mục · 17 hợp lệ · 3 cần sửa
  ...                             [Tất cả] [Thiếu nghĩa] [Trùng]
                                  [x] resilient | kiên cường
Import                            [ ] make progress | Chọn nghĩa
H < Nhập từ vựng                  [x] habit | thói quen     [Sửa]
B [Bộ mới / Bộ cũ / Từ chung]   F [Lưu 17 mục]
  Tên bộ [...]                  Result: số từ/nghĩa/thẻ đã lưu
  [Dán] [Chọn file]             [Học ngay] [Xem bộ] [Từ vựng]
  [Nội dung] [Ví dụ format]
F [Xem trước]
```
Deck detail: tên bộ, số từ/nghĩa/thẻ đến hạn, search, thêm từ/import, menu rename/archive/restore/gỡ link, CTA Học bộ này. Review setup thêm custom deck source, không đổi flow Reader/All.
### Thao tác
Xem trước parse local; mapping sheet nếu mơ hồ; sửa row mở editor; Lưu chỉ khi có mục hợp lệ đã giải quyết conflict. Disable submit trong commit. Học ngay mở Review setup đúng deck; thiếu nghĩa hoặc no due thì CTA phù hợp, không mở phiên giả. Back dirty confirm; keyboard không che CTA; cuộn input/preview/editor không tự ẩn bàn phím; list ảo hóa theo row ID ổn định.
### Trạng thái
Empty, file cancel/invalid/oversize, parsing, mapping, preview có lỗi/trùng/thiếu nghĩa, saving/rollback/retry, result, deck empty/archive/no due. Error localized vi/en, focus và accessibility theo shared UI, không progress giả.

## 4. Dữ liệu và tích hợp
Giữ schema F03/F07. Nếu source chưa có custom deck thật, thêm VocabularyDeck (common fields, languageProfileId, name, normalizedName, description?, archived) và VocabularyDeckItem (common fields, deckId, senseId); unique tên non-deleted và link active deck+sense; FK cùng owner/profile. Dùng index theo query thực, không material/occurrence giả. Migration tiếp theo registry, không sửa migration phát hành; reuse logic save word/sense/card trong transaction chung thay vì gọi lặp repository tự mở transaction. Receipt bounded nếu cần retry sau mất ack, không lưu raw import. Backup F08 thêm deck/link (và provenance user data nếu tích hợp T18), backup cũ mặc định rỗng, validate cross-profile/dangling refs, giữ media/IDs/log và rollback; loại draft/receipt/cache. Không thay backup schema chỉ vì DB version khác; kiểm tra round-trip thực tế.

## 5. Thiết kế kỹ thuật
### Component và state
Parser thuần hiện có tiếp tục dùng nếu đúng contract; bổ sung boundary file bytes/encoding và mapping. ViewModel giữ draft, row edit local; pure resolver duplicate, use case batch commit và adapter source Deck; không nhân bản business rules F03/T15. Screen test ở `__test__/` của screen. Picker hiện có chỉ reuse nếu hỗ trợ đúng loại file/bounded read; mở rộng adapter tối thiểu, không dùng ZIP picker như bằng chứng TXT/CSV chạy được.
### Lifecycle và chất lượng
Parse theo chunk/yield nếu cần, batch lookup/duplicate SQL, không N+1, không load toàn DB, không reparse toàn file khi sửa một row, release buffers khi thoát. Test 100/1.000 rows, 30% duplicate, 10% thiếu nghĩa, quotes/Unicode. Mục tiêu release đề xuất p95 từ input hợp lệ tới preview tương tác gồm parse + duplicate resolution ≤2 s/1.000 mục (không gồm optional dictionary/AI), commit ≤3 s, không regress luồng cũ >10% cùng thiết bị/workload. Đo thực tế, giữ atomicity và UI responsive; thiếu thiết bị ghi NOT RUN và tiếp tục code, không claim đạt benchmark. Native picker và import/scroll/switch/restart cần QA trước release.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T17.11 | Paste/parser/file validation + preview UI, tái sử dụng code đang có | none | AC-01, AC-02 |
| T17.12 | Deck, batch save, result và backup/migration | T17.11 | AC-03, AC-04 |
| T17.13 | Deck detail + Review source, regression và hiệu năng | T17.12 | AC-05, AC-06 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Paste và chọn TXT/CSV/TSV/JSON đúng, mapping được cột mơ hồ, giới hạn trước decode/parse. Kiểm thử: paste phrase, BOM/quoted multiline, malformed/oversize/invalid UTF-8, file cancel; preview đúng, chưa ghi DB.
- AC-02 — Preview sửa/chọn/lọc và xử lý trùng, thiếu nghĩa, không overwrite hoặc gửi AI ngầm. Kiểm thử: cùng từ nhiều nghĩa, từ archive, edit/filter/dirty back, từ điển unavailable, confirm lựa chọn và retry.
- AC-03 — Commit atomically, retry không nhân đôi, đúng profile và identity. Kiểm thử: real temp DB, inject fail giữa graph, stale revisions, duplicate tap/reopen sau commit; verify IDs, sense/card, no fake occurrence.
- AC-04 — Deck name unique kể cả archive; backup/restore giữ membership/lịch và media. Kiểm thử: tạo trùng tên, archive/restore, remove link, cross-profile reject; nâng cấp và backup cũ/mới, rollback.
- AC-05 — Từ import đến học theo bộ thực tế. Kiểm thử: vào Vocabulary → paste → preview → save → Deck → Review/rating → All cập nhật lịch chung; back/restart không replay. Empty/no due đúng, regression Reader/manual save/T15.
- AC-06 — UI vi/en, theme/a11y, native picker và performance theo mục 5. Kiểm thử: 100/1.000 fixture, p50/p95, memory/frame/query count, release smoke và regression; báo NOT RUN đúng phạm vi.

## 8. Quyết định và giới hạn
Delta 0.3.1 (yêu cầu chủ dự án 09/12/2026): giữ bàn phím khi cuộn input/preview, sửa viewport Android để CTA Xem trước/Lưu luôn ở trên IME; popup sửa từng mục dùng viewport modal tránh bàn phím. Không đổi parser/identity/commit hoặc persistence bản nháp.
English-first thay phạm vi đa ngôn ngữ v0.2.0 đã báo cáo; custom text deck chuyển T15 P1 sang T17 P0, giữ scheduler. Không cần T19.05/T18.07/T18.06 để làm import core. T18 lookup tùy chọn khi sẵn sàng, không giả kết quả. Giữ parser/test đã viết, không đánh dấu AC hoàn thành từ test thuần. Subtask .11–.13 mới thay kế hoạch cũ, không tái sử dụng ID cũ cho nội dung khác. Không thêm dependency chưa được duyệt; nếu picker bị chặn vẫn hoàn thành paste flow trước. Source và benchmark chưa kiểm chứng tại đây.
