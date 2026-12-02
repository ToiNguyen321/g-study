# Architecture & dependency boundaries

Universal: phân tách business rules, I/O, delivery/UI và composition. Dự án đơn giản có thể gộp module nếu không phá boundary; không ép Clean Architecture vào mọi stack. Profile RN sử dụng mô hình dưới đây.

```text
Presentation ----> Domain <---- Data
      |                           |
      +---- composition / DI -----+
Domain ----> pure Core (Result / Error / ports nếu cần)
Data ----> infrastructure adapters (HTTP, DB, SDK)
```

Mũi tên là chiều phụ thuộc source, không phải thứ tự runtime. Composition root được phép import concrete implementations; màn hình nhận UseCase qua provider/factory/DI adapter, không import concrete Data. Repo cũ dùng `DIContainer.getInstance()` tại ViewModel là pattern được hỗ trợ; ưu tiên injectable dependencies trong code mới để test dễ.

- Domain: entity, value object, business invariants, repository/service port, use case. Không import SDK, React, DB, navigation.
- Data: DTO/row, mapper, datasource, repository implementation. Map null/error/units; không trả DTO thẳng ra UI nếu khác contract.
- Infrastructure: transport, storage, clock, logger, analytics, SDK adapter. Shared pure utility không chứa I/O. Giữ location thực tế hoặc ADR nếu chuyển từ `utils/` cũ.
- UI: render/view model/state; business decisions nằm trong UseCase. Route/params typed; kiểm soát public contracts.
- DI: nơi wire graph; tránh service locator sâu trong Domain/Data; dùng instance theo lifecycle; test inject fake.

## Result / errors (RN default)
Repository và UseCase async trả `Promise<ResultState<T>>` với Right/Left theo contract dự án. `CustomError` mang stable code, safe message key và cause nội bộ; không leak raw error. `isRight/isLeft` để narrow. Pure validation có thể dùng kiểu kết quả nhẹ; programmer errors không bị che bằng success giả.

## Vertical slice
1. Xác định acceptance criteria và ownership. 2. Define domain contracts. 3. Implement data/mapper/adapter khi cần. 4. Wire DI. 5. ViewModel + UI. 6. Test xuyên boundary. Đây là thứ tự triển khai tham khảo; dependency rule vẫn giữ nguyên.

## Cross-feature
Không import screen nội bộ giữa feature. Dùng route, public use case, reusable feature component hoặc shared contract đã duyệt. Promote shared khi có consumer rõ ràng và không còn phụ thuộc screen. ADR bắt buộc với đổi architecture, persistence, API contract hoặc security model có ảnh hưởng lớn.
