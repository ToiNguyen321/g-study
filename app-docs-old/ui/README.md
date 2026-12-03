# UI Specification — GStudy MVP1

Đọc [theme](01-theme.md), [component](02-components.md), [navigation và trạng thái](03-patterns.md), [màn hình](04-screens.md), [nghiệm thu UI](05-ui-qa.md). Các đặc tả này bổ sung [UX](../04-ux.md), không đổi phạm vi [product](../01-product.md), dữ liệu hay nghiệp vụ feature. Chủ dự án đã duyệt bộ theme này làm chuẩn UI và duyệt triển khai phần Giao diện của S17 cùng theme. Xem [quyết định lưu chế độ giao diện](../../base-docs/decisions/ADR-0004-theme-preference.md). T00 audit theme/base, T01 tích hợp token và primitive trước khi dựng màn hình; không tạo ThemeProvider thứ hai nếu đã có. Mỗi task đọc màn hình có ID tương ứng; không tạo lại màn hình ngoài task.

| Task | Màn hình/component |
|---|---|
| T00–T01 | Theme, component, navigation contract, audit và phần Giao diện của S17 |
| T02 | S02–S03 |
| T03 | S04, O01 |
| T04 | S05–S07, O01 |
| T05 | AI state, O03; không dựng feature mới |
| T06 | S04, S07, S09, S12 |
| T07–T08 | C08 player, S10, S12 |
| T09–T10 | S11–S12, O03 |
| T11 | S12–S15 |
| T12 | S01, S08, S16–S19 |
| T13 | Toàn bộ UI QA |
