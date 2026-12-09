<!-- legacy-spec: {"featureId":"F02","ownerTasks":["T03"]} -->
# F02 — Đọc và ghi chú

**Task:** T03; phần song ngữ T06; giãn dòng T07 · **Phụ thuộc:** T02; F03/F04 khi tích hợp · **UI:** S04, O01 · **Sở hữu:** ReadingProgress, Annotation

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Nhu cầu: đọc, chọn chữ, lưu nghĩa/ghi chú không rời ngữ cảnh. Đầu vào materialId, segment hiện tại, khoảng chọn chính xác. Đầu ra Annotation, ReadingProgress, occurrence tùy chọn qua F03. Reader chỉ hiện version hiện tại; bật/tắt gốc/song ngữ, placeholder thiếu bản dịch, chuyển câu, tiếp tục vị trí. Chọn từ/cụm/cả câu trong một segment. Dùng native selection nếu trả đúng range; nếu không dùng chọn token/cụm với start/end chính xác hoặc thao tác chọn cả câu. Không đoán indexOf khi từ lặp. Highlight chồng lấn render xác định (chỉ báo ghi chú + trạng thái từ); không chỉ dùng màu. Trạng thái từ theo F03 chỉ hiện qua occurrence đã lưu đúng bài/version/câu/khoảng chọn, không nhận diện từ toàn kho theo chữ trùng. Cho sửa/xóa ghi chú thủ công.

Ở T03, Thư viện mở Reader bằng ID từ tài liệu đang hoạt động hoặc từ nút trong bản xem trước. Chọn một từ, các từ liền nhau hoặc cả câu. Ghi chú, đánh dấu, vị trí và cỡ chữ được lưu local. Lưu từ vựng thuộc T04. Hiển thị song ngữ và nhập bản dịch thuộc T06. Phần Reader bổ sung theo yêu cầu chủ dự án lưu ba mức giãn dòng Hẹp/Vừa/Rộng. Ghi chú của đoạn được tô màu hiện chữ nhỏ bên trên từ hoặc đầu cụm đã chọn. Có thể mở mục ghi chú để đọc nội dung đầy đủ.

### Nghiệm thu
- F02-A1: chọn từ lặp thứ hai lưu đúng range; test emoji/Unicode giữ slice. Chạm lại một từ để bỏ chọn. Chỉ bật nút lưu khi đã chọn một từ, một dãy từ liền nhau hoặc cả câu.
- F02-A2: thêm/sửa/xóa annotation và vị trí đọc còn sau mở lại.
- F02-A3: lưu từ mở F03 kèm từ, context, range; hủy không tạo bản ghi.
- F02-A4: song ngữ hiện bản dịch hiện tại đã lưu; offline/thiếu AI có phương án thủ công.
- F02-A5: version cũ chặn mutation và refresh reader; xử lý item archive/thiếu.

### Chọn chữ để ghi chú

Nút **Ghi chú từ** mở bảng chọn chữ trực tiếp từ thanh Reader hoặc Công cụ câu. Khi mở bảng, chưa có chữ nào được chọn. Chạm để chọn từng từ và chạm lại để bỏ chọn. Một từ hoặc một dãy từ liền nhau tạo thành khoảng hợp lệ theo offset của câu gốc. Nếu có từ chưa chọn nằm giữa hai từ đã chọn, bảng giữ trạng thái từng từ và khóa lưu ghi chú, tô màu, giải nghĩa và thêm từ vựng cho đến khi khoảng chọn hợp lệ. Chọn cả câu là một thao tác riêng. Chọn lại đúng khoảng đã ghi chú trong câu sẽ điền sẵn nội dung và màu. Lưu cập nhật ghi chú đó theo revision hiện tại. Hai lần xuất hiện của cùng một từ có bản nháp và ghi chú riêng.

### Chế độ đọc

Reader mặc định chỉ hiện bản gốc. Có thể hiện bản dịch đã lưu cho câu đang đọc, cho câu có ghi chú cá nhân hoặc cho tất cả câu trong phiên bản hiện tại. Với câu có ghi chú một từ, Reader mặc định ẩn bản dịch AI cả câu và ưu tiên nghĩa người dùng ghi ngay trên từ. Nút hiện/ẩn bản dịch cho phép mở lại bản dịch của câu khi cần. Mở tùy chọn đọc để bật Đọc tập trung, ẩn thanh công cụ và nút chuyển câu trong khi giữ bản dịch, chú thích và thao tác chạm vào câu. Nút hình mắt trên tiêu đề khôi phục công cụ. Chế độ hiện bản dịch và Đọc tập trung áp dụng trong phiên mở Reader.


## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| ReadingProgress | materialId, contentVersion, segmentId | unique(materialId); reset nếu phiên bản cũ |
| Annotation | materialId, segmentId, contentVersion, startOffset, endOffset, selectedText, kind | note; offset theo segment; kind highlight/note |

Offset theo segment, validate slice/Unicode; vòng đời version theo [F01](F01_LIBRARY.md). Index annotation theo source/version; giãn dòng migration 8 thuộc thiết lập Reader.

## UI/UX riêng
### S04 — Reader
Task T03/T04/T06 · [F02](F02_READER.md) · materialId.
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
- Reader maxWidth 640, reading 18/30, đoạn cách 12–16; không bọc từng câu trong card lớn. Câu hiện tại có chỉ báo cạnh + nhãn accessibility. Khi chạm câu hoặc bấm Trước/Sau, Reader cuộn một lần sau khi bố cục cập nhật và làm hiện nhẹ nền câu mới. Khi bật Giảm chuyển động, cuộn và hiện chỉ báo ngay. Đầu/cuối vô hiệu thao tác tương ứng. Lưu ReadingProgress theo F02, không ghi mỗi frame. Menu Sửa bài, tùy chọn đọc; Tùy chọn chữ chọn cỡ 16/18/20/22 và giãn dòng Hẹp/Vừa/Rộng, lưu local. Ghi chú hiện dạng chữ nhỏ ở trên từ hoặc đầu cụm tương ứng, theo đúng offset của annotation. Nút Nghe câu mở player C08 cho câu hiện tại khi đã có T07.
- Chọn từ/cụm trong 1 segment mở O01 với range chính xác; không đoán từ lặp. Highlight trạng thái theo theme. Bản dịch thiếu hiện “Chưa có bản dịch” + thêm thủ công/AI khi T06 xong. Không khóa đọc nếu offline. CTA Luyện tập mở luồng chọn mode hiện có kèm materialId, segmentId. T15 thêm “Học từ của bài” trực tiếp tại S04, chỉ occurrence đúng material/version, giữ vị trí đọc. Thiếu/archive/version đổi hiện banner, refresh/back an toàn.
- Hàng thao tác câu hiện tại gồm hành động dịch co giãn bên trái, loa và menu câu ở nhóm icon bên phải, cùng một hàng. Bỏ “Chọn cách nghe” vì chỉ dùng engine offline hiện hành. Chạm loa phát câu trực tiếp từ cache, hoặc tạo audio thiếu bằng cấu hình giọng đã cài rồi phát ngay; không mở player/timeline/chọn provider. Đang chuẩn bị hiện spinner trên loa, đang phát đổi sang nút Dừng nghe; bấm lại để dừng. Thiếu model mới mở hướng dẫn đến quản lý giọng đọc; không tự tải model. Lỗi khác báo toast, có thể bấm lại để thử. Đổi câu/phiên bản, rời Reader hoặc chuyển nền dừng/hủy audio câu và bỏ kết quả trễ; không tự phát lại khi quay về. Header tai nghe vẫn mở player cả bài riêng. Xem [hợp đồng audio](F05_LISTENING.md) và capability offline T24/T14.
- Khi chưa chọn nguồn trong phiên, Reader ưu tiên KittenTTS nếu câu hiện tại có audio đã lưu đúng cấu hình. Trình phát cả bài nằm ở chân Reader, có Chọn chữ và Công cụ câu. Khi dock mở, chừa khoảng cách dưới tiến độ Câu X/Y. Giữ hàng trạng thái ở cùng vị trí khi chuyển giữa chuẩn bị và phát, cập nhật số câu ngay trong hàng. Giữ thanh tua và vị trí gần nhất khi chuyển file audio, tạm khóa tua cho đến khi file mới sẵn sàng.
- Nghĩa và trạng thái từ vựng chỉ hiện tại occurrence đã lưu: đúng bài, contentVersion, câu/segment và khoảng UTF-16 đã chọn. Nếu cùng vị trí có ghi chú cá nhân, chỉ hiển thị ghi chú cá nhân ở đó. Theo yêu cầu chủ dự án 06/12/2026, thay quy tắc nhận diện từ toàn kho: từ thêm thủ công, từ trong bài khác, câu khác hoặc vị trí khác cùng câu đều chưa được đánh dấu cho đến khi người dùng lưu riêng vị trí đó. Không suy đánh dấu hoặc nghĩa từ chuỗi chữ giống nhau.

### O01 — Sheet chọn chữ / ghi chú Reader
Task T03/T04/T06 · [F02](F02_READER.md), [F03](F03_VOCABULARY.md).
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
- Hiện chính xác khoảng chọn và câu gốc theo offset UTF-16. Thao tác lưu từ mở S07 hoặc sheet form tương đương. Ghi chú thêm/sửa/xóa có xác nhận xóa; hủy không ghi dữ liệu. Gợi ý AI có thể sửa và cần xác nhận lưu. Sheet hỗ trợ cuộn và bàn phím, đóng trả focus về Reader.
- Dùng cùng một hàng chọn cho từ đơn và cụm từ. Từ rời vẫn hiện trạng thái đã chọn để người dùng có thể chọn thêm từ ở giữa hoặc bỏ chọn. **Chọn cả câu** chọn ngay toàn bộ câu; bấm lại để xóa lựa chọn. Bản nháp được giữ theo khoảng và khôi phục khi chọn lại đúng khoảng.
- Sheet Ghi chú từ mở tới mép dưới của header Reader và giữ chiều cao khi khoảng chọn hoặc trạng thái lưu thay đổi. Tiêu đề và nút đóng đứng yên khi cuộn phần nội dung. Đóng sheet vẫn kiểm tra bản nháp chưa lưu.
- Từ/cụm đang chọn có nút tra từ điển offline tùy chọn, dùng Basic/Full đang active qua repository chung. Chỉ tra sau thao tác rõ ràng, không tự điền hoặc lưu. Ghi chú nhập tay được ưu tiên; chọn một nghĩa thì thêm sau nội dung đã nhập (hoặc điền khi ô trống), không lặp lại cùng một dòng nghĩa. Người dùng có thể sửa trước khi bấm Lưu ghi chú. Đổi bài/version/câu/khoảng chọn hủy kết quả cũ, kể cả chữ trùng nhau; không đem nghĩa từ câu/vị trí trước sang vị trí mới. Thiếu từ điển/kết quả hoặc tra lỗi vẫn nhập/lưu ghi chú thủ công được. Giữ checkbox lưu vào Từ vựng và transaction hiện có; chọn gợi ý chưa ghi dữ liệu.
- Khi bật tự lưu và đang chọn từ hoặc cụm, nút **Tô màu và lưu từ** xác nhận lưu từ cùng ngữ cảnh và nghĩa gợi ý đang hiển thị, nếu có. Nút **Tô màu đánh dấu** dùng cho cả câu và khi tắt tùy chọn.
- Khi ghi chú một từ, **Lưu ghi chú này vào Từ vựng** bật mặc định. Lưu mới hoặc sửa ghi chú khi ô được tick cũng lưu nội dung vào ghi chú cá nhân của mục từ và gắn đúng ngữ cảnh. Bỏ tick chỉ lưu ghi chú trong bài. Trong Công cụ câu, **Sửa ghi chú từ vựng** mở trình chỉnh sửa mục từ đã lưu.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.

Delta Reader bài mẫu 08/12/2026: hướng dẫn ở khung có padding cùng cột nội dung và ẩn khi đọc tập trung; mô tả đúng chọn câu → Ghi chú từ → chọn token/cụm → nhập nghĩa → Lưu ghi chú, không bảo chạm một từ trực tiếp để lưu hoặc nhắc từ không nằm trong câu đang xem. Hàng dịch giữ nguyên nhãn/attribution đã duyệt; delta gọn tác vụ bên trên thay bố cục hàng riêng và bỏ nút tùy chọn audio. Status từ vựng ở vùng riêng. ReaderSampleGuide và ReaderSentenceActions chỉ presentation; screen/ViewModel vẫn sở hữu selection, dịch, playback và mutation F03.


Delta công cụ Reader 08/12/2026: popup Công cụ bài đọc dùng hai vùng: 4 lựa chọn chế độ bản dịch dạng radio chia 2 cột, rồi danh sách tác vụ có icon/nhãn/chevron và separator chung (dịch, nghe cả bài, audio offline, Flashcard, sửa bài). Không bao mỗi tác vụ bằng button viền lớn. Giữ route/disabled/dismiss và nhãn hiện hành; tác vụ dịch lại phụ chỉ hiện khi có bản dịch để làm mới. Nhãn dài wrap, giữ touch target và scroll popup. Popup tốc độ cho player cả bài/các màn khác: chỉ một viewport do picker sở hữu; khóa cuộn từ touch-down trên slider đến release/cancel/terminate, vẫn cuộn được ngoài slider và ở cỡ chữ lớn. Bước/giới hạn tốc độ và playback contract không đổi.
