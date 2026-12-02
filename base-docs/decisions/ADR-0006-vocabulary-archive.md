# ADR-0006 — Vòng đời từ vựng và thẻ ôn

**Ngày** · 02/12/2026  
**Trạng thái** · Accepted. Chủ dự án chọn cờ lưu trữ riêng và giữ trạng thái học.

## Quyết định

- `Vocabulary.status` giữ các giá trị học `new`, `learning`, `familiar`, `mastered`. Cờ `archived` điều khiển danh sách, highlight trong Reader và việc đưa thẻ vào hàng ôn. Quyết định này thay thế cách biểu diễn `status = 'archived'` ghi trong báo cáo T01.
- Từ đã lưu trữ giữ ID và khóa theo chủ sở hữu, hồ sơ học, từ chuẩn hóa và loại. Nếu chọn trùng từ đã lưu trữ, form hướng dẫn khôi phục mục cũ. Bản ghi đã soft delete được tách khỏi ràng buộc khóa.
- Từ, nghĩa, ngữ cảnh có offset đã xác minh và thẻ đầu tiên được ghi trong cùng transaction khi cần. Thẻ bắt đầu đến hạn ngay theo F07. View `active_review_cards` cung cấp thẻ có từ và nghĩa còn hoạt động. Khi khôi phục hữu hiệu, thẻ giữ lịch hiện tại và xuất hiện lại.
- Migration 5 bổ sung bảng và view. Giữ nguyên các migration 1–4, đọc lịch sử ngữ cảnh từ câu tại thời điểm lưu trong `contextSnapshot`.

Xem [hợp đồng dữ liệu](../../app-docs/03-data.md), [F03](../../app-docs/features/F03-vocabulary.md) và [trạng thái triển khai](../../app-docs/IMPLEMENTATION_STATUS.md).
