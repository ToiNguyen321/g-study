# Đặc tả từng màn hình và wireframe

[Mục lục UI](README.md) · [Theme](01-theme.md) · [Components](02-components.md) · [States](03-patterns.md)

Wireframe dưới là bố cục logic từ trên xuống, không phải pixel-perfect design. H = header, B = vùng cuộn, F = footer cố định; mọi vùng dùng C01–C16 và theme chung. Các số ví dụ chỉ là minh họa, không hardcode vào production. Mọi màn hình kế thừa state chung; các ngoại lệ được ghi riêng. Route logic ánh xạ vào base, không tạo navigation thứ hai.

## S01 — Hôm nay (Today)
Task T12 · [F08](../features/F08-settings.md) · Không params.
```
H  GStudy                         [Cài đặt]
B  Tiếng Anh · Học hôm nay
   [Từ đến hạn] [Từ đang học] 
   Tiếp tục học
   [Tên bài | câu 4/10 | thanh tiến độ]
   [Tiếp tục]
   Luyện tập nhanh
   [Luyện dịch] [Luyện nghe]
   [Luyện nói ] [Ôn từ     ]
   Hoạt động gần đây >
F  5 tabs
```
- Card thống kê 2 cột khi đủ rộng, 1 cột khi chữ lớn; dữ liệu thật theo F08. Không streak/thời lượng giả. Tiếp tục mở Reader ở tiến độ đã lưu; bài archive không hiện. Quick action mở Practice đúng mode hoặc Review; chưa có bài mở chọn tài liệu.
- Empty: “Thêm tài liệu đầu tiên” mở S03, số liệu 0. Recent row mở S12 theo attemptId; không hiện row giả. Refresh khi focus sau mutation.

## S02 — Thư viện (Library)
Task T02 · [F01](../features/F01-library.md) · Không params.
```
H  Thư viện                       [+ Thêm]
B  [Tìm theo tên hoặc thẻ ...]
   [Đang học] [Lưu trữ]  [Lọc thẻ]
   [Tên tài liệu              ⋮]
   [Tag · 12 câu · 4/12        ]
   [Thanh tiến độ             ]
   [Tên tài liệu ...          ]
F  5 tabs
```
- Sắp xếp updatedAt mới nhất theo F01. C04 card press mở S04; menu riêng Sửa/Lưu trữ/Khôi phục theo trạng thái. Archive có xác nhận, không dùng chữ Xóa vĩnh viễn. Filter tag có reset.
- Empty: “Chưa có tài liệu” + Thêm tài liệu; filtered empty xóa bộ lọc; archived empty không hiện CTA tạo ở kho archive. Lỗi DB có retry.

## S03 — Thêm/Sửa tài liệu (MaterialEdit)
Task T02 · [F01](../features/F01-library.md) · materialId tùy chọn.
```
H  <  Thêm tài liệu
B  Ngôn ngữ học: English
   Tiêu đề *       [............]
   Nội dung *      [multiline   ]
                   [            ]
   0/30000
   Thẻ             [nhập thẻ + ]
   [tag ×] [tag ×]
F  [Lưu] → xem trước → [Mở Reader] hoặc [Về Thư viện]
```
- C03 label và lỗi ngay dưới field; title 120, source 30.000 UTF-16 theo F01; không AI tự sửa. Lưu trong transaction rồi hiện bản xem trước. Từ preview trong Thư viện, người dùng có thể mở S04. Khi sửa từ Reader, bấm xong để quay về Reader đang mở. Sửa nguồn hiện dialog cảnh báo version/tiến độ/audio/annotation cũ, cho hủy. Dirty back confirm; lỗi lưu giữ tất cả input. Bàn phím không che nút lưu.

## S04 — Reader
Task T03/T04/T06 · [F02](../features/F02-reader.md) · materialId.
```
H  < Tên bài                      [⋮]
   Câu 3/12   ━━━━━────────
   [Gốc] [Song ngữ]         [Aa]
B  Câu 1. Văn bản ...
   Câu 2. Văn bản ...
   ║ Câu 3. I have a [habit] ...
   ║ Bản dịch (chỉ khi song ngữ)
   [Ghi chú 1] [Từ đã lưu 2]
   Câu 4. ...
F  [Trước] [Luyện tập] [Sau]
```
- Reader maxWidth 640, reading 18/30, đoạn cách 12–16; không bọc từng câu trong card lớn. Câu hiện tại có chỉ báo cạnh + nhãn accessibility. Tap câu chọn current; trước/sau scroll đến câu, đầu/cuối disabled. Lưu ReadingProgress theo F02, không ghi mỗi frame. Menu Sửa bài, tùy chọn đọc; Tùy chọn chữ chọn cỡ 16/18/20/22 và giãn dòng Hẹp/Vừa/Rộng, lưu local. Ghi chú hiện dạng chữ nhỏ ở trên từ hoặc đầu cụm tương ứng, theo đúng offset của annotation. Nút Nghe câu mở player C08 cho câu hiện tại khi đã có T07.
- Chọn từ/cụm trong 1 segment mở O01 với range chính xác; không đoán từ lặp. Highlight trạng thái theo theme. Bản dịch thiếu hiện “Chưa có bản dịch” + thêm thủ công/AI khi T06 xong. Không khóa đọc nếu offline. CTA Luyện tập mở S08 kèm materialId, segmentId. Thiếu/archive/version đổi hiện banner, refresh/back an toàn.

## O01 — Sheet chọn chữ / ghi chú Reader
Task T03/T04/T06 · [F02](../features/F02-reader.md), [F03](../features/F03-vocabulary.md).
```
   ───
   Cụm đã chọn                 [×]
   habit
   Câu gốc: I have a habit ...
   [Lưu từ vựng] [Ghi chú]
   [Giải nghĩa AI] (T06)
   [Nội dung ghi chú ...]
   [Lưu ghi chú]
```
- Hiện chính xác selected text + context; action lưu từ mở S07 hoặc sheet form tương đương; chưa T04 thì không hiện CTA giả. Ghi chú thêm/sửa/xóa có xác nhận xóa; cancel không ghi dữ liệu. AI gợi ý editable, không tự lưu. T03 dùng chọn từ hoặc chọn hai đầu của cụm theo offset UTF-16. Có nút chọn cả câu. Sheet scroll/keyboard, đóng trả focus Reader.
- Mặc định ở chế độ Một từ và chưa có lựa chọn. Chế độ Cụm từ chỉ cho lưu sau khi chạm hai từ khác nhau. Đổi chế độ xóa lựa chọn cũ và giữ nội dung ghi chú đang nhập. Chọn cả câu xác nhận phạm vi cả câu ngay.

## S05 — Từ vựng (Vocabulary)
Task T04 · [F03](../features/F03-vocabulary.md).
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

## S06 — Chi tiết từ (WordDetail)
Task T04/T06 · [F03](../features/F03-vocabulary.md) · vocabularyId.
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

## S07 — Form từ / nghĩa (WordEdit logic)
Task T04/T06 · [F03](../features/F03-vocabulary.md) · vocabularyId?, selected range/context tùy chọn (ID + offset).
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
- Trùng term normalized: hiện entity hiện có, chọn gắn nghĩa cũ hoặc thêm nghĩa mới, không tạo duplicate. Term bắt buộc, nghĩa tùy chọn; chỉ tạo thẻ nếu nghĩa hợp lệ. AI loading inline, preview editable, xác nhận áp dụng riêng; lưu chính thức mới ghi DB. Offline thêm thủ công; hủy không tạo occurrence/card.

## S08 — Chọn luyện tập (Practice)
Task T12 (route tối thiểu T03 nếu cần) · [UX](../04-ux.md) · materialId?, segmentId?.
```
H  Luyện tập                     [Cài đặt nếu phù hợp]
B  [Tài liệu đang chọn v]
   [Câu đang chọn v] (nếu có)
   [Dịch       | Tự dịch và sửa lỗi >]
   [Nghe       | Nghe và chép chính tả >]
   [Luyện nói  | Nghe-nói / shadowing >]
   [Ôn từ      | Thẻ đến hạn >]
   [Sổ lỗi sai >]
F  Tabs nếu root; back nếu mở từ Reader
```
- Các mode có icon cùng style, không màu riêng; thiếu tài liệu hướng dẫn chọn/tạo. Tính năng chưa triển khai không có nút giả; route tạm chỉ dẫn mode đã sẵn sàng. Review không bắt buộc material.

## S09 — Luyện dịch (Translation)
Task T06 · [F04](../features/F04-translation.md) · materialId, segmentId.
```
H  < Luyện dịch                Câu 3/12
B  [Anh → Việt] [Việt → Anh]
   Đề bài
   [I look forward to ...]
   Bản dịch của bạn
   [multiline ...]
   [Lưu nháp / trạng thái đã lưu]
   [Lưu ý AI cần mạng nếu offline]
F  [Nộp bài]
```
- Đổi chiều/câu khi draft dirty phải confirm. Chiều VI→EN thiếu bản dịch Việt thì hiện CTA tạo bản dịch Reader, không bịa đề. Nộp local trước, assessment sau; mở S12 khi attempt đã lưu; retry không tạo attempt mới. AI fail vẫn xem bài. Không hiện đáp án trước khi nộp trừ hành động chủ động được phân biệt với bài luyện. 

## S10 — Luyện nghe / Chính tả (Listening)
Task T07/T08 · [F05](../features/F05-listening.md) · materialId, segmentId.
```
H  < Luyện nghe                Câu 3/12
B  [Nghe] [Chép chính tả]
   [Audio chưa tạo / Đang tạo / Sẵn sàng]
   00:12 ━━━━━────── 00:32
   [Trước] [Phát/Dừng] [Sau]
   [Lặp] [Nghe lại] [Tốc độ v]
   [Hiện transcript]
   [Transcript hoặc input chính tả]
F  [Nộp bài] (chỉ chính tả)
```
- C08; audio cache miss nút Tạo audio, online yêu cầu rõ; offline cache phát bình thường. Duration thật, seek chỉ nếu native hỗ trợ; không fake waveform. Đổi câu dừng audio trước. Dictation ẩn transcript mặc định; bật hiện rõ ràng, đánh dấu trợ giúp nếu hỗ trợ theo F05; nộp local mở S12 với token diff. Lỗi file thiếu nút tạo lại; tốc độ disabled có giải thích nếu không hỗ trợ. Khi T08, mở S10 trực tiếp từ Reader. Lưu nháp trước khi đổi câu hoặc quay lại nếu cần. Câu gốc được ẩn khi mở hoặc đổi chế độ; người học có thể hiện lại bằng nút rõ ràng.

## S11 — Luyện nói / Shadowing
Task T09/T10 · [F06](../features/F06-shadowing.md) · materialId, segmentId. T09 dùng màn Ghi âm từ Reader cho câu hiện tại, có chỉ báo thời lượng, Dừng và lưu, Hủy lượt ghi và Phát bản ghi. Ba chế độ dưới thuộc T10.
```
H  < Luyện nói                 Câu 3/12
B  [Nghe-nói] [Đọc to] [Shadowing]
   Câu mẫu: I would like ...
   Audio mẫu [C08 rút gọn]
   Gợi ý: Dùng tai nghe khi shadowing
   Bản ghi của bạn
   [● Ghi âm]    00:00
   [Dừng] [Hủy] (khi ghi)
   [Phát bản ghi] [Ghi lại] (khi có file)
F  [Lưu bài] / [Lưu và nhận xét AI]
```
- Listen-repeat nghe xong ghi; Read aloud không bắt buộc audio mẫu; shadowing đồng thời chỉ enable khi capability native đã xác nhận. Nếu không hỗ trợ hiện lý do, cho chọn nghe-nói, không đổi tên giả. C09 timer thật, limit theo 05-ai-audio, mic denied O04. Ghi lại trước submit thay draft; sau submit attempt mới. Không upload tự động; O03 xác nhận gửi audio. Gián đoạn/background dừng an toàn, thông báo. Hai audio phát riêng khi so sánh, không phát chồng ngoài shadowing.

## S12 — Kết quả luyện tập (PracticeResult)
Task T06/T08/T10/T11 · F04–F07 · attemptId.
```
H  < Kết quả luyện tập
B  Loại bài · ngày
   [Đã lưu] [Đang đánh giá / Chưa đánh giá]
   [Điểm nếu có + nhãn loại điểm]
   Đề gốc / Câu trả lời / Bản ghi
   Gợi ý sửa / Transcript (nếu có)
   Các lỗi cần chú ý
   [Lỗi | cách sửa | giải thích | Lưu lỗi]
F  [Luyện lại] [Câu tiếp theo] (nếu hợp lệ)
```
- Load snapshot theo attempt, không lấy câu mới thay thế. Điểm dictation ghi “Độ khớp văn bản”, AI ghi “Ước lượng AI”; không hiện score/metric thiếu. Lỗi AI inline retry cùng attempt, không khóa kết quả local. Token diff có nhãn thiếu/thừa/thay; audio playback nếu file còn, thiếu báo. C12 lưu lỗi từng mục idempotent sau T11; chưa T11 không hiện lưu giả. Luyện lại tạo attempt mới; câu tiếp theo chỉ từ material version hợp lệ; nếu nguồn cũ/archived hiển thị lịch sử và không tự nhảy.

## S13 — Ôn tập (Review)
Task T11 · [F07](../features/F07-review.md).
```
H  < Bộ thẻ             [Thống kê] [Đổi bộ]
B  3/20  ━━━━━━━━━────
   [Đang học] [Cần ôn] [Thành thạo]
   ╭──────────────────────────╮
   │       reluctant          │
   │       /rɪˈlʌktənt/       │
   ╰──────────────────────────╯
F  [Gợi ý] [Hiện đáp án] (trước reveal)
   [Quên] [Khó] [Nhớ] [Dễ] (luôn cùng màn; khóa trước reveal)
```
- Trong phiên học, bỏ thanh chọn mode/phạm vi để nhường chiều cao; header giữ Đổi bộ và Thống kê. Tiến độ và ba số liệu nằm gọn phía trên thẻ. Thẻ co theo chiều cao khả dụng, mặt đáp án cuộn bên trong khi nghĩa/ví dụ dài. Thanh thao tác và rating luôn nằm dưới, không cuộn theo nội dung. Trước reveal, bốn rating vẫn hiện nhưng khóa; không lộ đáp án qua accessibility tree. Chặn double tap, chỉ tiến sau atomic save. Hàng cố định theo F07, không chèn lại ngay. Empty “Không có thẻ đến hạn”, CTA về từ vựng; hoàn tất hiện số đã ôn thật, về Today. Lỗi lưu giữ thẻ/rating retry.

## S14 — Sổ lỗi sai (Mistakes)
Task T11 · [F07](../features/F07-review.md).
```
H  < Sổ lỗi sai
B  [Chưa xử lý] [Đã xử lý]
   [Loại lỗi v] [Nguồn v]
   [Grammar | since two years]
   [Sửa: for two years        >]
   [Dịch · ngày ...]
```
- C04, C05; row mở S15, filter clear. Empty theo trạng thái, hướng dẫn lưu lỗi từ kết quả. Không tự tạo lỗi từ điểm thấp.

## S15 — Chi tiết lỗi (MistakeDetail logic)
Task T11 · [F07](../features/F07-review.md) · mistakeId.
```
H  < Chi tiết lỗi
B  [Loại] [Chưa xử lý]
   Đề gốc
   Câu trả lời / đoạn sai
   Cách sửa
   Giải thích
   [Xem kết quả gốc >]
F  [Đánh dấu đã xử lý] [Luyện lại nếu hợp lệ]
```
- Resolve/reopen thủ công, lưu trước đổi state. Xem snapshot còn sau archive; luyện lại chỉ khi ngữ cảnh hợp lệ hoặc snapshot được hỗ trợ, nếu không nêu lý do. Không đổi sang source mới âm thầm.

## S16 — Tiến độ (Progress)
Task T12 · [F08](../features/F08-settings.md).
```
H  Tiến độ                       [Cài đặt]
B  Tiếng Anh
   [Từ đang hoạt động] [Lượt ôn]
   [Bài đã nộp] [Ngày có học]
   Lịch sử luyện tập
   [Loại bài | ngày | kết quả >]
   [Sổ lỗi sai >]
F  5 tabs
```
- Grid 2 cột responsive, số liệu theo F08, ngày local riêng biệt; không chart giả hoặc time/streak chưa đo. Lịch sử mở S12. Rỗng 0 + CTA học, không placeholder số giả. Lọc/pagination nếu dataset lớn theo base; không yêu cầu chart mới trong MVP.

## S17 — Cài đặt (Settings)
Phần Giao diện thuộc lượt theme đã duyệt. Các phần Học tập, AI và Dữ liệu thuộc T12 · [F08](../features/F08-settings.md).
```
H  < Cài đặt
B  Giao diện
   (◉) Theo hệ thống  (○) Sáng  (○) Tối
   Học tập
   Ngôn ngữ: English / Giải thích: Việt
   Mục tiêu ôn [20]
   Giọng đọc / locale [v]
   AI [Cấu hình >]
   Dữ liệu [Sao lưu và phục hồi >]
F  [Lưu] (nếu dùng form thay vì lưu từng field)
```
- Theme đổi ngay khi chọn và persist; lựa chọn có radio/check. Ngôn ngữ khác chưa hỗ trợ thì không cho tạo profile giả. Mục tiêu 1–100, lỗi field; voice chỉ danh sách cấu hình có thật. Không hiển thị secret. Dùng cùng theme cho native status bar/dialog.

## S18 — Cấu hình AI (AISettings logic)
Task T12 · [F08](../features/F08-settings.md), [AI](../05-ai-audio.md).
```
H  < Cấu hình AI
B  [Bật AI       switch]
   Gateway URL [........]
   Credential (nếu cần) [••••••]
   Model / voice được hỗ trợ
   [Kiểm tra kết nối]
   Trạng thái kiểm tra (thực tế)
F  [Lưu cấu hình]
```
- Credential masked, secure storage theo 05, không log/backup; không ép nhập key Gemini trực tiếp nếu gateway dùng auth khác. Validate URL theo contract, test chỉ khi người dùng bấm, trạng thái đang kiểm tra/thành công/lỗi/offline. Không báo online từ cache cũ. Disable AI không xóa dữ liệu. Không triển khai gateway mới trong task UI.

## S19 — Sao lưu và phục hồi (BackupRestore logic)
Task T12 · [F08](../features/F08-settings.md).
```
H  < Sao lưu và phục hồi
B  Dữ liệu của bạn được lưu trên thiết bị.
   [Sao lưu]  Mô tả dữ liệu riêng tư
   [Xuất bản sao lưu]
   [Phục hồi] Thay thế dữ liệu hiện tại
   [Chọn file sao lưu]
   [Kết quả kiểm tra manifest / phiên bản]
   [Tiến trình thực tế / lỗi]
F  [Phục hồi dữ liệu] (chỉ khi validate xong)
```
- Export cảnh báo text/audio riêng tư; chỉ share/picker sau archive hoàn tất. Restore validate trước, preview thông tin manifest có thật, cảnh báo thay thế và confirm destructive O02. Không merge, không khôi phục credential. Chặn thao tác trùng trong commit; lỗi giữ dữ liệu gốc, báo recovery theo F08. Cancel picker không báo lỗi. Không show phần trăm nếu service chưa cung cấp tiến trình thật.

## O02 — Xác nhận destructive / bỏ bản nháp
C10: title nói hành động, mô tả ảnh hưởng cụ thể, nút “Hủy” và “Lưu trữ”/“Bỏ thay đổi”/“Phục hồi”. Không dùng “OK” chung chung. Restore khác archive, không dùng chung nội dung. Focus mặc định an toàn, chỉ mutation sau xác nhận.

## O03 — Xác nhận gửi audio AI
C10: “Gửi bản ghi để AI nhận xét?”; giải thích audio và văn bản tham chiếu gửi qua gateway/provider, lựa chọn “Chỉ lưu bài” và “Gửi nhận xét AI”. Không auto gửi khi bật AI. Offline giữ file và attempt; retry rõ ràng. Không nói audio không được lưu bởi provider nếu chưa xác minh.

## O04 — Quyền microphone
C06/C10: giải thích chỉ dùng khi người học ghi âm, “Cho phép microphone” nếu có thể request, “Mở cài đặt” nếu blocked, “Hủy”. Không tự mở Settings; khi quay lại kiểm tra quyền lại. Không yêu cầu quyền ở màn hình không ghi âm.
