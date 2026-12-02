# 01 — Phạm vi sản phẩm

[Mục lục](README.md) · [UX](04-ux.md) · [Backlog](07-backlog.md)

## Mục tiêu và giới hạn
Một người học, ban đầu học tiếng Anh với giải thích tiếng Việt. App mobile đã có base React Native CLI + TypeScript. Lấy nội dung làm trung tâm, local-first, AI hỗ trợ. Không có subscription, tài khoản, cloud sync, khóa học, mạng xã hội, import URL/PDF/video, hội thoại thời gian thực hoặc chấm từng âm vị. Ban đầu UI chỉ hỗ trợ học tiếng Anh nhưng lưu mã ngôn ngữ và tránh tên trường riêng cho tiếng Anh. Không kiếm tiền trong MVP1.

## Yêu cầu bắt buộc
| ID | Nội dung |
|---|---|
| F01 | Dán/tạo/sửa/lưu trữ ẩn tài liệu; chia câu và lưu vị trí đọc |
| F02 | Đọc bản gốc, chọn chính xác từ/cụm/câu, highlight, ghi chú, xem bản dịch đã lưu |
| F03 | Lưu từ thủ công hoặc bổ sung AI, liên kết ngữ cảnh và nghĩa; tìm/sửa/lưu trữ ẩn |
| F04 | Dịch câu hai chiều; nộp bản dịch cá nhân, nhận đánh giá AI có giải thích |
| F05 | Tạo/cache audio mẫu, phát từng câu, lặp/tốc độ nếu hỗ trợ, chép chính tả |
| F06 | Nghe-nhắc lại và shadowing, ghi âm/phát lại, tùy chọn nhận xét AI |
| F07 | Flashcard đến hạn, bốn mức đánh giá, lịch sử ôn và sổ lỗi sai |
| F08 | Cài đặt ngôn ngữ/AI, dashboard, backup/restore local |

## Luồng thành công xuyên suốt
Khởi động tạo hồ sơ local và hồ sơ học tiếng Anh không cần đăng nhập. Dán văn bản → đọc → chọn cụm từ → lưu từ kèm ngữ cảnh → nghe audio câu → chép chính tả → ghi âm nhắc lại/shadowing → tùy chọn nhận phản hồi → ôn từ → đóng/mở lại app vẫn còn dữ liệu. Backup và restore bảo toàn nội dung, lịch sử và media. AI lỗi hoặc offline không cản trở đọc, sửa, ôn và nghe audio đã cache.

## Quyết định mặc định
Locale en-US, giải thích vi; người dùng chọn voice/locale được hỗ trợ. UI tiếng Việt, định danh code tiếng Anh. ID hồ sơ local ổn định; chưa liên kết tài khoản. Luôn cho nhập thủ công từ và bản dịch. Kết quả luyện tập giữ snapshot lịch sử. Điểm chỉ tham khảo, không chứng nhận trình độ. Không gửi toàn văn bản cho AI nếu không có hành động rõ ràng. Xem [AI](05-ai-audio.md).

## Điều kiện phát hành
Tất cả task P0 trong [backlog](07-backlog.md) và [nghiệm thu](06-testing.md) đạt hoặc có blocker theo nền tảng được ghi nhận và chủ dự án chấp nhận. Luồng cốt lõi phải chạy trên nền tảng native được hỗ trợ; không tuyên bố đã kiểm tra iOS/Android nếu chưa chạy thực tế.
