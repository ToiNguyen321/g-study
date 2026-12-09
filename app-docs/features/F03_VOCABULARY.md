<!-- legacy-spec: {"featureId":"F03","ownerTasks":["T04"]} -->
# F03 — Từ vựng

**Task:** T04; AI T06 · **Phụ thuộc:** T03; AI_PROVIDER cho AI · **UI:** S05–S07 · **Sở hữu:** Vocabulary, VocabularySense, VocabularyOccurrence

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Nhu cầu: lưu từ/cụm có ngữ cảnh và ôn sau. Thêm thủ công hoặc chọn Reader; bắt buộc term, type word/phrase/idiom, ghi chú tùy chọn. Form thêm trực tiếp vào Từ vựng yêu cầu nghĩa. Khi đánh dấu một vùng chữ trong Reader, nghĩa có thể bổ sung sau. Chỉ tạo thẻ khi sense có nghĩa không rỗng. Chuẩn hóa tiếng Anh: Unicode NFC, trim, gộp khoảng trắng, case-fold theo locale nhất quán; giữ cách viết gốc; không tự stemming. Từ trùng hiện nghĩa hiện có, thêm nghĩa mới hoặc gắn nghĩa cũ; occurrence tham chiếu range chính xác. AI giải thích khi yêu cầu rõ ràng, trả gợi ý sửa được; chỉ lưu khi xác nhận. Danh sách tìm từ/nghĩa, lọc trạng thái; chi tiết nhiều nghĩa và ngữ cảnh nguồn. Người dùng sửa trạng thái học độc lập với lịch ôn. Cờ lưu trữ giữ nguyên trạng thái học, tạm ngưng thẻ và giữ lịch để dùng lại khi khôi phục. Lưu lại một từ đã lưu trữ cần khôi phục mục cũ.

T04 bổ sung tab Từ vựng, chi tiết và form dùng chung với Reader. Form chỉ thêm nghĩa mới hoặc gắn nghĩa cũ sau khi người dùng chọn. Theo yêu cầu chủ dự án 06/12/2026, Reader chỉ đánh dấu occurrence đã lưu đúng bài/version/segment/khoảng chọn; từ thủ công hoặc chuỗi chữ giống nhau ở vị trí khác không tự được đánh dấu. Chuẩn hóa từ tiếp tục dùng để tránh trùng mục từ khi lưu, không tạo highlight. T06 bổ sung gợi ý AI. T11 dùng thẻ đã tạo để chạy phiên ôn.

Reader mặc định lưu từ hoặc cụm từ khi người dùng bấm **Tô màu và lưu từ**. Từ có nghĩa được liên kết với Flashcard của bài qua ngữ cảnh đã chọn. Nếu đã mở gợi ý nghĩa, nút này xác nhận luôn việc lưu nghĩa đang hiển thị. Từ chưa có nghĩa được lưu kèm ngữ cảnh và có thẻ khi bổ sung nghĩa. Gắn lại cùng đoạn chọn dùng lại ngữ cảnh và thẻ hiện có. Từ đã lưu trữ cần được khôi phục thủ công.

Với ghi chú một từ trong Reader, ô **Lưu ghi chú này vào Từ vựng** mặc định bật. Lưu hoặc sửa khi ô được tick cập nhật ghi chú cá nhân của mục từ và nghĩa ôn tương ứng, giữ các nghĩa khác, lịch ôn và liên kết nghĩa đang có. Reader lưu chú thích và cập nhật Từ vựng trong cùng transaction. Sửa ghi chú từ vựng trực tiếp trong trình chỉnh sửa của mục từ chỉ cập nhật ghi chú cá nhân của mục đó.

Delta theo yêu cầu chủ dự án 03/12/2026: ghi chú một từ có nội dung được lưu đồng thời thành một nghĩa có thể ôn; câu nguồn được dùng làm ví dụ. Sửa ghi chú cập nhật đúng nghĩa đã liên kết với vị trí từ trong câu. Nếu nghĩa cũ đang được dùng ở vị trí khác, giữ nghĩa cũ và gắn vị trí đang sửa với nghĩa phù hợp. Từ vựng có thể lọc danh sách theo toàn bộ từ hoặc theo bài có occurrence, và có CTA học phạm vi đang chọn.

### Nghiệm thu
- F03-A1: lưu thủ công offline; thêm nghĩa sau tạo đúng một thẻ.
- F03-A2: cùng từ hai ngữ cảnh dùng lại vocabulary, occurrence riêng; nghĩa thứ hai giữ riêng.
- F03-A3: AI lỗi giữ nháp; xác nhận không âm thầm ghi đè nghĩa cũ.
- F03-A4: archive/restore ảnh hưởng hàng ôn, giữ lịch sử.
- F03-A5: tìm và thay trạng thái tồn tại sau mở lại; Reader phản ánh trạng thái không trùng entity.
- F03-A6: tô màu từ hoặc cụm từ lưu ngữ cảnh cùng một thao tác khi tùy chọn bật. Từ có nghĩa xuất hiện trong hàng ôn của bài. Từ chưa có nghĩa vào hàng ôn sau khi bổ sung nghĩa.
- F03-A7: từ thêm thủ công không tạo dấu trong Reader. Lưu một lần xuất hiện của `hello` tại câu A chỉ tạo dấu/nghĩa ở đúng khoảng đã chọn; lần lặp khác trong câu A, câu B, bài khác và version khác vẫn chưa có dấu. Kiểm thử bằng repository/lookup occurrence thật, giữ Unicode/range và không sửa dữ liệu học khi đọc.


## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| Vocabulary | languageProfileId, surfaceForm, normalizedForm, type, status, archived | status nhận new, learning, familiar, mastered. archived mặc định false và độc lập với status. Từ đã lưu trữ giữ ID, trạng thái học và khóa (profile,normalizedForm,type) để khôi phục. lemma, phonetic, partOfSpeech, personalNote tùy chọn. |
| VocabularySense | vocabularyId, explanationLanguage, meaning | definition, example, exampleTranslation |
| VocabularyOccurrence | vocabularyId, materialId, segmentId, contentVersion, startOffset, endOffset, selectedText, contextSnapshot | senseId nullable; unique từ+segment+khoảng chọn |

- Lưu từ, nghĩa, occurrence và thẻ đầu tiên trong cùng transaction khi phù hợp. Thẻ chiều ngôn ngữ học sang ngôn ngữ giải thích đến hạn ngay khi nghĩa được tạo. Từ chuẩn hóa trùng dùng lại Vocabulary; nghĩa khác tách sense, người dùng xác nhận gộp/thêm. Không tạo occurrence/thẻ trùng khi retry. Gợi ý AI/bản dịch chưa lưu không ghi đè dữ liệu thủ công.

Index vocabulary(profile,normalizedForm), occurrence(segment,version). Tự lưu highlight và migration 15: xem F08; thẻ theo F07/T15. Migration 18 chuyển note Reader cũ chưa có sense (có occurrence chưa liên kết) thành sense và thẻ đầu; note nhập tay không có occurrence không bị chuyển.

## UI/UX riêng
### S05 — Từ vựng (Vocabulary)
Task T04 · [F03](F03_VOCABULARY.md).
```
H  Từ vựng                       [+ Thêm]
B  [Tìm từ hoặc nghĩa ...]
   [Tất cả] [Mới] [Đang học] [Đã quen] [Đã nhớ]
   [Đang hoạt động / Lưu trữ]
   reluctant       [Đang học]
   Miễn cưỡng · 2 nghĩa
   sustainable     [Mới]
   Chưa có nghĩa / nghĩa đầu tiên
F  5 tabs
```
- C15, C05, C04; status label không chỉ màu. Tap mở S06, add S07. Lọc tìm cả nghĩa/từ; archive toggle. Empty “Lưu từ khi đọc hoặc thêm thủ công”; filtered empty clear. Refresh sau lưu.

### S06 — Chi tiết từ (WordDetail)
Task T04/T06 · [F03](F03_VOCABULARY.md) · vocabularyId.
```
H  < Chi tiết từ                 [⋮]
B  reluctant                [Sửa]
   Loại từ · phiên âm (nếu có)
   Trạng thái [Đang học v]
   Nghĩa 1: miễn cưỡng       [Sửa]
   Ví dụ / ghi chú (nếu có)
   Nghĩa 2 ...
   [+ Thêm nghĩa]
   Ngữ cảnh đã gặp
   [Câu gốc + tên tài liệu >]
   Ôn tập: ngày đến hạn (nếu có)
F  [Chỉnh sửa]
```
- Nhiều nghĩa tách card; status thủ công; occurrence mở đúng Reader version hiện tại hoặc snapshot lịch sử nếu có, không nhảy sai range. Archive/restore ở menu, confirm. Chưa có nghĩa hiện nhắc thêm để tạo thẻ, không bịa IPA/audio; thiếu field tùy chọn thì ẩn. AI giải nghĩa ở form S07 khi T06.

### S07 — Form từ / nghĩa (WordEdit logic)
Task T04/T06 · [F03](F03_VOCABULARY.md) · vocabularyId?, selected range/context tùy chọn (ID + offset).
```
H  < Lưu từ vựng
B  Từ / cụm từ * [habit]
   Loại [Từ] [Cụm] [Thành ngữ]
   Ngữ cảnh (read-only nếu từ Reader)
   Nghĩa [........]
   Ghi chú [........]
   [Gợi ý AI] (T06)
   [Các nghĩa đã có nếu trùng]
F  [Lưu]
```
- Trùng term normalized: hiện entity hiện có, chọn gắn nghĩa cũ hoặc thêm nghĩa mới, không tạo duplicate. Tạo mục trực tiếp trong sổ Từ vựng yêu cầu từ/cụm từ và nghĩa có nội dung, hoặc chọn một nghĩa hợp lệ đã lưu. Khi lưu từ một vùng chữ đã chọn trong Reader, nghĩa có thể bổ sung sau. Chỉ tạo thẻ với nghĩa hợp lệ. AI loading inline, preview editable, xác nhận áp dụng riêng; lưu chính thức mới ghi DB. Offline thêm thủ công; hủy không tạo occurrence/card.
- Với gợi ý đã điền sẵn từ Catalog, form dùng tiêu đề **Lưu vào Từ vựng**, đặt từ và nghĩa ở đầu, IPA/từ loại và câu gốc để tham khảo. **Chỉnh chi tiết** mở các trường còn lại và công cụ tra nghĩa. Nếu nghĩa đã có, thông báo và cho đóng; nếu mục từ trùng nhưng nghĩa khác, nút **Thêm nghĩa này** xác nhận bổ sung nghĩa. Footer cố định và bảo toàn bản nháp khi thu gọn.


### Bàn phím và xác nhận thoát form
- Khi focus ô Nghĩa hoặc field cuối, viewport modal phải co theo bàn phím và cuộn field lên vùng nhìn thấy; footer Lưu luôn ở trên bàn phím. Cuộn field không tự tắt bàn phím. Form và state owner giữ nguyên cho entry Vocabulary/Reader/Catalog.
- Loại Từ/Cụm từ/Thành ngữ dùng lựa chọn có border ổn định, nhãn đầy đủ cả selected/disabled và font lớn; không đổi enum/business contract.
- Đóng khi có thay đổi mở popup xác nhận trên form, không thay footer thành vùng xác nhận. Tiếp tục chỉnh sửa, Back hoặc backdrop giữ nguyên draft; chỉ Bỏ thay đổi mới đóng editor. Không thay dialog của host làm unmount/reset form; popup có cuộn khi font lớn. Không lưu DB khi chỉ mở/đóng xác nhận.

## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
