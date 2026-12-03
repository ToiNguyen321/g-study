# ADR-0013 — Phiên Flashcard, lịch ôn và Undo

Trạng thái: Áp dụng cho phiên học T15. FSRS chờ nghiệm thu native trước khi bật.

## Quyết định

- Giữ `review_cards` và `review_logs` làm dữ liệu lịch T11. Migration 17 thêm cờ tạm ngưng, dữ liệu scheduler có version, snapshot phiên, hàng đợi và lịch sử hành động. Luyện tự do ghi riêng vào lịch sử phiên. Undo ghi một sự kiện bù bất biến, khôi phục dữ liệu thẻ trong cùng giao dịch và tăng revision. View `effective_review_logs` gỡ lượt đã hoàn tác khỏi màn ôn, thống kê và ngân sách ngày.
- Giữ mục tiêu ngày của hồ sơ học. Ngân sách tính thẻ duy nhất trong khoảng UTC tương ứng ngày lịch local. Phiên Reader cố định material ID, phiên bản và nghĩa được xác định qua occurrence. Production chỉ được tạo khi người dùng bắt đầu học chiều đó.
- Ghim `ts-fsrs@5.2.3` với FSRS-6, retention 0.9 và tắt fuzz. Bản 6 yêu cầu Node 24, còn GStudy chạy được từ Node 22. Đường ghi đã chuẩn bị để phát lại log hiệu lực nếu lịch sử đầy đủ, giữ due thật cho tới lượt mới, và dùng legacy nếu thiếu log. App hiện vẫn dùng legacy vì cần kiểm tra native và preview đồng bộ trước khi bật FSRS.
- Backup schema 17 chứa cả log gốc, sự kiện bù và trạng thái phiên. Các gói 14–16 phục hồi thẻ/lịch sử cũ với phiên T15 trống và scheduler legacy.

## Hệ quả

Học một thẻ chung ở nhiều bài dùng chung lịch. Chỉnh nguồn bài làm lượt cũ được kiểm tra lại thay vì remap ngữ cảnh. Khi phiên kết thúc, có thể tạo một phiên luyện mới cho các thẻ có rating cuối là Again. Sổ lỗi sai giữ nguyên dữ liệu và luồng hiện tại.
