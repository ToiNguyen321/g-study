# ADR-0004 — Chế độ giao diện lưu trên thiết bị

**Ngày** · 02/12/2026  
**Trạng thái** · Accepted, theo xác nhận của chủ dự án.

## Bối cảnh và lựa chọn

[Đặc tả theme GStudy](../../app-docs/ui/01-theme.md) yêu cầu hệ màu sáng/tối chung và ba chế độ giao diện. Base đã có `ThemeProvider`, `StyleSheet` và SQLite local. Ghi trong `AppSettings` tận dụng đường khởi động đã chờ dữ liệu. Kho lưu cấu hình độc lập sẽ cần thêm một bước đọc và đồng bộ vòng đời.

## Quyết định

- Dùng palette, kiểu chữ hệ thống và token bố cục theo đặc tả. Giữ một theme context cho component tự viết, React Navigation và overlay.
- Lưu lựa chọn `system`, `light` hoặc `dark` trong `AppSettings.themeMode`. Chế độ `system` mặc định dùng giá trị hiện hành của React Native. Màn hình Cài đặt cập nhật giao diện ngay, khóa thao tác trong khi lưu và quay về chế độ trước nếu SQLite trả lỗi.
- Chờ giá trị từ kho local trước khi mở navigator. Màn tải và màn lỗi khởi động dùng theme hệ thống vì chưa có lựa chọn đã đọc được.
- Mốc đáp ứng bố cục tablet trong base là chiều rộng cửa sổ từ 768 dp. Phần Reader dùng token 640 dp khi đến T03. Phần Giao diện của S17 được thực hiện trong lượt theme theo phê duyệt.

## Migration và xác minh

[Migration 3](../../src/data/datasources/local/sqlite/migrations/003-theme-mode.ts) thêm cột `theme_mode` với mặc định và ràng buộc giá trị. Dữ liệu cũ nhận `system`. Runner đặt phiên bản trong cùng transaction và bản app cũ sẽ từ chối DB có schema mới hơn. Test SQLite Node bao phủ nâng cấp và đọc lại sau khi đóng/mở DB. Kiểm tra native tiếp tục hoãn. Xem [báo cáo triển khai](../../app-docs/IMPLEMENTATION_STATUS.md).
