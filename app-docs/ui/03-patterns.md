# Điều hướng, bố cục và state

[Mục lục](README.md) · [UX gốc](../04-ux.md) · [Màn hình](04-screens.md)

5 tab: Hôm nay (Today), Thư viện (Library), Từ vựng (Vocabulary), Luyện tập (Practice), Tiến độ (Progress). Icon house/book/layers/headphones/chart theo bộ icon base. Tab có icon + label; active dùng primary và trạng thái accessibility. Settings từ header Today/Progress. Detail, form, luyện tập và kết quả dùng stack; ẩn tab bar để tập trung, giữ back; nếu base có pattern khác, T00 ghi mapping và không phá navigation. Truyền ID, không truyền bản ghi mutable. Không có onboarding/login bắt buộc. Luồng đầu tiên: Today rỗng → thêm tài liệu → Reader → chọn cụm → lưu từ → luyện nghe/dịch → kết quả → ôn.

Screen layout: header cố định, scroll content, CTA footer nếu cần; footer nằm trên safe area và bàn phím; không lồng ScrollView/FlatList cùng chiều nếu gây mất virtualization. Danh sách lớn dùng list ảo hóa. Form dài scroll đến lỗi đầu tiên; giữ draft khi AI fail, confirm khi thoát nếu dirty. Không tự điều hướng khi AI callback thuộc màn hình/câu cũ. Back native và gesture tuân thủ dirty guard, ghi âm đang chạy phải xác nhận và dừng an toàn.

| State | UI chuẩn |
|---|---|
| initial loading | Skeleton layout hoặc spinner có label; không màn hình trắng |
| refreshing | Giữ dữ liệu đang hiển thị, chỉ báo nhỏ |
| empty | Tiêu đề rõ, hướng dẫn và CTA phù hợp; zero là số thật |
| filtered empty | Không tìm thấy + Xóa bộ lọc |
| mutation | Loading trên CTA, chặn thao tác trùng; giữ input |
| offline | Local vẫn dùng; AI CTA báo cần mạng hoặc cho retry; cache vẫn dùng |
| error | Nội dung dễ hiểu, retry đúng action, không log/stack trace/secret |
| missing/archive | Giải thích đối tượng không còn hoạt động, back hoặc xem snapshot nếu hợp đồng cho phép |
| permission denied | Giải thích, thử lại nếu có thể, mở cài đặt hệ thống khi blocked |
| success | Toast hoặc trạng thái inline; chỉ điều hướng sau lưu thành công |

AI: nhãn “Gợi ý AI”/“Nhận xét AI (ước lượng)”; không tạo điểm giả; AI lỗi giữ draft/attempt; retry đánh giá cùng attempt. Xác nhận trước gửi audio. Native recording/playback state lấy từ service, không giả lập bằng timer UI. Không ghi âm ngầm. Audio không có duration thì hiện --:--; không tự vẽ waveform giả.
