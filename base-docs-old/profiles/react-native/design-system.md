# RN Design System, theme, i18n, accessibility

- CẤM inline style object trong JSX, kể cả style array chứa object tự tạo. styles.ts là nơi khai báo stylesheet; layout động dùng props wrapper, variants hoặc API dynamic style/animated style được hỗ trợ. Không giả định API Unistyles v2/v3 giống nhau.
- CẤM HEX/RGB, font, spacing, radius và kích thước tùy tiện trong feature UI. Dùng theme.colors.bg/text/action/status/border, theme.spacing, radius, typography, dimensions, shadows. Token chính xác phải tra contract.
- Kích thước chưa có token: dùng getSize nếu repo hỗ trợ, hoặc cơ chế responsive đã được duyệt; không scale mù touch target hay font accessibility.
- Tách primitive palette → semantic theme contract → theme instances. Mọi theme cùng shape, bố cục ổn định. Màu nhận diện nghiệp vụ nhất quán nhưng đủ tương phản. Không bắt buộc màu thương hiệu từ dự án cũ.
- Theme mặc định Light/Dark/System; Sepia/Pastel tùy sản phẩm. Kiểm tra toàn bộ theme đã hỗ trợ, không hardcode theo theme name trong screen.
- Touch target tối thiểu 48dp theo base, CTA chính khoảng 52dp; ưu tiên tác vụ chính ở 1/3 dưới màn hình khi phù hợp. Không ép chiều rộng cố định cho CTA có text dịch.
- Contrast WCAG AA: 4.5:1 text thường, 3:1 text lớn và thành phần phi văn bản cần thiết. Không dùng màu đơn độc để báo trạng thái. Hỗ trợ screen reader, font scale, reduced motion.
- Micro-interaction tham khảo: 150–200ms cho thao tác nhỏ, 280–320ms cho sheet; haptic phù hợp, không lạm dụng. Animation không chặn thao tác, không layout shift; cleanup timer/animation.
- Kiểm tra safe area, bàn phím, màn hình nhỏ/lớn, text dài, RTL nếu hỗ trợ, iOS/Android. Dùng list virtualization cho dữ liệu lớn.

## Localization & automation
- Zero-hardcode text: mọi label, placeholder, error, toast, accessibility label, notification và empty state do app cung cấp phải qua t18n/translate. Nội dung người dùng và dữ liệu động không phải translation key.
- Cập nhật đồng thời tất cả locale được hỗ trợ (base vi/en); dùng interpolation/pluralization, không ghép câu thủ công. Format số, tiền, ngày theo locale.
- Key theo feature, ví dụ `profile.form.nameRequired`. Không đổi key đang dùng nếu không cập nhật mọi usage.
- testID ổn định cho screen root và phần tử tương tác; chuẩn base `<feature>.<element>.<action_or_name>`, ví dụ `profile.button.save`, `orders.list.item.${id}`. Nếu repo có prefix thì giữ prefix. Không dùng index, text dịch hay PII làm ID.
- Shared component forward testID đến native element thực. Test ưu tiên role/label khi phù hợp; khi query text dịch dùng translate(key) thật với locale cố định (không mock khi xác minh nội dung dịch), không tự chế tiền tố i18n.

## Foundation token contract (đề xuất, kiểm tra tên chính xác trước code)
| Group | Semantic names đề xuất | Dùng cho |
|---|---|---|
| colors.bg | screen, surface, surfaceSubtle, overlay | nền, card, sheet |
| colors.text | primary, secondary, disabled, inverse | text hierarchy |
| colors.action | primary, onPrimary, secondary, destructive | CTA |
| colors.status | success, warning, error, info | feedback |
| colors.border | default, focus, error | divider/input |
| spacing | none, xs, sm, md, lg, xl, 2xl | layout |
| radius | xs, sm, md, lg, xl, full | shape |
| typography | display, heading, body, caption | size/weight/line height |
| dimensions | minTouchTarget, primaryButtonHeight, headerHeight, bottomBarHeight, fabSize | ergonomic size |
| shadows | card, modal, fab | elevation |

Palette chỉ ở foundation; semantic colors mapping theo brand; activity tokens chỉ khi sản phẩm cần. Định nghĩa typed Theme contract, light/dark cùng shape, system mode; tên theme và registry theo version Unistyles đã cài. `createStyleSheet/useStyles` trong source cũ là API phiên bản cụ thể, không copy mù. Styles ở styles.ts; prop token dynamic hoặc stylesheet variant theo API hiện hữu; không truyền style object inline từ feature. `getSize` theo repo cũ; không scale mù font/touch target, ưu tiên tokens.

## UI showcase acceptance
Mỗi primitive demo có variants, disabled/loading/error, long translated text, font scale, focus/press states, dark/light; test accessibility role/state/label. Internal gallery không expose production route nếu chưa duyệt. Không coi screenshot là bằng chứng component test pass.
