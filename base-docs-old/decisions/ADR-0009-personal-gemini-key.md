# ADR-0009 — Gemini API key cá nhân

**Trạng thái** · Đã duyệt phạm vi T05 theo yêu cầu chủ dự án. Nghiệm thu trên thiết bị đang chờ.

## Quyết định

- Người dùng nhập key cá nhân trong Cài đặt. App gọi Gemini Developer API trực tiếp bằng key của dự án Google của họ. Tính năng chỉ hoạt động khi có key hợp lệ được lưu trên thiết bị.
- Kho native lưu chung key và ID cấu hình ngẫu nhiên. iOS dùng Keychain với phạm vi thiết bị khi mở khóa. Android mã hóa AES-GCM bằng Android Keystore và lưu nguyên tử trong thư mục loại khỏi backup. JavaScript chuyển giá trị đang nhập sang native khi kiểm tra và lưu. Sau khi lưu, native chỉ trả ID cấu hình khi tra trạng thái. SQLite lưu cache văn bản theo ID cấu hình. Key nằm ngoài SQLite và backup.
- Transport native khóa origin Google, dùng header `x-goog-api-key`, chặn redirect và giới hạn kích thước response khi đọc. Giữ cổng `AiProvider`, yêu cầu đồng ý và bộ kiểm tra kết quả hiện có. Mỗi lần thay key tạo ID riêng cho cache.
- Mặc định dùng `gemini-3.5-flash-lite` cho ba tác vụ văn bản. Cài đặt xác minh bằng câu mẫu tiếng Anh được hiển thị trong UI. Tích hợp tác vụ vào các màn hình học thuộc những mốc đã có. Model và luồng audio cần xác minh riêng. [Model Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite).

## Hệ quả

- Key cá nhân có thể bị trích xuất từ thiết bị đã bị kiểm soát khi app đang chạy. Google áp dụng quota theo dự án. Cần xác nhận điều khoản áp dụng cho nhóm người dùng, mục đích và vùng trước khi đưa Gemini vào bản phát hành. [Bảo mật key](https://ai.google.dev/gemini-api/docs/api-key#security) · [Điều khoản Gemini](https://ai.google.dev/gemini-api/terms).
- Mỗi nền tảng cần đăng ký TurboModule theo quy trình React Native CLI hiện có. Xem các gate đã chạy và phần nghiệm thu còn thiếu trong [báo cáo triển khai](../../app-docs/IMPLEMENTATION_STATUS.md).
