<!-- legacy-spec: {"featureId":"F01","ownerTasks":["T02"]} -->
# F01 — Thư viện

**Task:** T02 · **Phụ thuộc:** T01 · **UI:** S02, S03 · **Sở hữu:** Material, Segment

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Nhu cầu: dán nội dung tiếng Anh của mình và quay lại học. Đầu vào title, sourceText, tags tùy chọn. Đầu ra Material, Segment, ReadingProgress. Dùng hồ sơ ngôn ngữ hiện tại. Giới hạn đã duyệt là 120 đơn vị UTF-16 cho tiêu đề đã bỏ khoảng trắng đầu/cuối và 30.000 đơn vị UTF-16 cho văn bản gốc nguyên trạng. Từ chối đầu vào toàn khoảng trắng. MVP không import ngoài.

Luồng: Library → thêm → validate → chia câu → lưu material+segments trong transaction → Reader. Chia câu tiếng Anh bằng processor xác định, test viết tắt, số thập phân, dấu câu, xuống dòng; giữ offset chính xác, không phụ thuộc AI. Tìm theo title/tags không phân biệt hoa thường; mới cập nhật trước, lọc archive. Sửa metadata không vô hiệu nội dung; sửa văn bản theo vòng đời version trong mục Hợp đồng dữ liệu của F01, cảnh báo annotation/audio cũ trở thành lịch sử. Archive đảo ngược được. Xóa bài cần xác nhận và ẩn khỏi cả Đang học lẫn Lưu trữ. Xóa mềm giữ lịch sử luyện tập đã nộp và các tham chiếu liên quan.

Ở T02, sau khi lưu, editor hiển thị bản xem trước của tài liệu đã lưu và có nút về Thư viện. Reader và điều hướng đọc đầy đủ thuộc T03. Khi sửa nguồn, giữ câu của các phiên bản cũ và snapshot đã được tính năng khác lưu. Phần văn bản gốc đầy đủ thuộc phiên bản hiện hành. Tiến độ đặt về câu đầu của phiên bản mới.

### Nghiệm thu
- F01-A1: tạo material hợp lệ, segment đúng thứ tự và khớp slice nguồn; mở lại app vẫn còn.
- F01-A2: từ chối rỗng/quá dài, không ghi dở; transaction lỗi không để segment mồ côi.
- F01-A3: sửa metadata giữ version; sửa nguồn tăng version, giữ tham chiếu cũ, reset tiến độ.
- F01-A4: archive ẩn khỏi danh sách hoạt động; restore hiện lại; lịch sử luyện còn xem được.
- F01-A5: tìm/lọc, empty và lỗi storage hoạt động offline.
- F01-A6: hủy xác nhận giữ nguyên bài; xác nhận xóa ẩn bài khỏi cả hai danh sách và giữ lịch sử đã nộp.

## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| Material | languageProfileId, title, sourceText, contentVersion, archived | tags[], sourceUrl; contentVersion bắt đầu 1 |
| Segment | materialId, contentVersion, orderIndex, text, startOffset, endOffset | unique(materialId,contentVersion,orderIndex) |

- Giữ nguyên sourceText; chia câu không đổi ký tự. Slice của mỗi segment khớp text, không rỗng, đúng thứ tự, không chồng lấn; cho phép khoảng trắng giữa các segment. Offset segment theo material; offset annotation/occurrence theo segment. Validate selectedText khớp slice trước ghi. MVP không chọn xuyên segment; cung cấp chọn từng segment. Không đoán vị trí từ lặp. Không cắt đôi surrogate pair; xử lý combining mark theo khả năng API chọn.
- Sửa title/tags không tăng contentVersion. Sửa văn bản tạo bộ segment bất biến mới trong một transaction, tăng version, reset tiến độ đọc. Segment, ghi chú, bản dịch, audio, occurrence và attempt cũ giữ làm lịch sử, không xuất hiện trong reader hiện tại. Cảnh báo trước sửa, cho hủy. Không tự remap offset. Từ đã lưu độc lập, giữ contextSnapshot.
- Archive ẩn material khỏi danh sách mặc định nhưng không ẩn lịch sử ôn; cho restore. MVP không hard delete nội dung/lịch sử. Archive từ tạm ngưng thẻ, restore kích hoạt lại. Không xóa liên đới khi archive. Xóa tài liệu theo thao tác xác nhận chỉ cập nhật deletedAt và revision, giữ segment, dữ liệu liên quan và lịch sử. Annotation cũng dùng soft delete. Chỉ dọn rõ ràng file tạm/mồ côi không được lịch sử hoặc cache tham chiếu.

Index material(profile,archived,updatedAt), segment(material,version,order).

## UI/UX riêng
### S02 — Thư viện (Library)
Task T02 · [F01](F01_LIBRARY.md) · Không params.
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

### S03 — Thêm/Sửa tài liệu (MaterialEdit)
Task T02 · [F01](F01_LIBRARY.md) · materialId tùy chọn.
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


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.
