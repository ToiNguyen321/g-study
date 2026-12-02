# ADR-0005 — Reader trên Native Stack

**Ngày** · 02/12/2026  
**Trạng thái** · Accepted. Chủ dự án duyệt và đã cài `@react-navigation/native-stack@^7` bằng Yarn. Lockfile ghi 7.21.1, giấy phép MIT.

## Bối cảnh và quyết định

Reader cần mở riêng khỏi các tab và quay về đúng màn Thư viện. Dùng Native Stack trong React Navigation với nhánh `Tabs` và route `Reader` nhận `materialId`. Peer dependencies của bản khóa phù hợp với các bản React Navigation, Screens và Safe Area hiện có. Header và tab bar tiếp tục do GStudy render. Nguồn API: [Native Stack Navigator](https://reactnavigation.org/docs/native-stack-navigator/).

Giữ bước xem trước đã duyệt ở T02. Từ preview, người dùng có thể bấm Mở Reader hoặc về Thư viện. Provider overlay chung tiếp tục quản lý sheet chọn chữ và modal chỉnh sửa. Khi mở Reader, SQLite đọc dữ liệu mới theo ID trong scope hồ sơ hiện tại.

## Xác minh

Test local dùng navigator thật với Jest và SQLite Node. Build/smoke iOS và Android tiếp tục hoãn theo yêu cầu của chủ dự án. Xem [báo cáo T03](../../app-docs/IMPLEMENTATION_STATUS.md#t03--reader-và-ghi-chú).
