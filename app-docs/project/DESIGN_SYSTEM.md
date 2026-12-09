# Design system — GStudy

## Phong cách
Minimal Learning Workspace; nền trung tính, teal cho hành động chính, ít shadow, không gradient, không dùng màu feature làm nền toàn màn hình. Giao diện tiếng Việt; nội dung học giữ ngôn ngữ gốc. Dùng system font hỗ trợ tiếng Việt; không cài font mới nếu base chưa có. Đơn vị React Native dp (fontSize theo cơ chế scaling RN). Mọi màu, spacing, radius, typography lấy từ theme; không hardcode trong screen. Màu từ nội dung bên ngoài không được trở thành style UI.

## Semantic color tokens

| Token | Light | Dark | Dùng cho |
|---|---|---|---|
| background | #F8FAFC | #0F172A | Nền màn hình |
| surface | #FFFFFF | #1E293B | Card, sheet |
| surfaceMuted | #F1F5F9 | #273449 | Nền input phụ, skeleton |
| text | #0F172A | #F1F5F9 | Chữ chính |
| textSecondary | #475569 | #CBD5E1 | Mô tả, nhãn phụ |
| textMuted | #64748B | #94A3B8 | Metadata |
| border | #E2E8F0 | #334155 | Divider/card |
| controlBorder | #64748B | #94A3B8 | Viền input cần nhận diện |
| primary | #0F766E | #5EEAD4 | CTA, link, active |
| onPrimary | #FFFFFF | #0F172A | Chữ trên CTA |
| primaryPressed | #115E59 | #2DD4BF | Pressed |
| primarySoft | #CCFBF1 | #134E4A | Selected surface |
| onPrimarySoft | #115E59 | #99F6E4 | Chữ trên selected |
| success | #15803D | #86EFAC | Đúng/hoàn tất |
| successSoft | #DCFCE7 | #14532D | Nền đúng |
| warning | #92400E | #FCD34D | Cảnh báo |
| warningSoft | #FEF3C7 | #78350F | Nền cảnh báo |
| error | #B91C1C | #FCA5A5 | Lỗi/xóa |
| errorSoft | #FEE2E2 | #7F1D1D | Nền lỗi |
| info | #1D4ED8 | #93C5FD | Thông tin |
| infoSoft | #DBEAFE | #1E3A8A | Nền thông tin |
| disabledBg | #E2E8F0 | #334155 | Nút vô hiệu |
| disabledText | #64748B | #94A3B8 | Nhãn vô hiệu |
| overlay | #00000066 | #00000099 | Scrim |
| focus | #0F766E | #5EEAD4 | Focus ring |

Text semantic trên nền soft cùng nhóm; không dùng màu error làm nền nút với chữ trắng ở dark. Destructive button dùng outline/error text hoặc cặp màu errorSoft/error. Không dùng opacity toàn component làm cách duy nhất báo disabled. Kiểm tra contrast thực tế, mục tiêu 4.5:1 chữ thường, 3:1 chữ lớn và control quan trọng; điều chỉnh token tập trung nếu fail.

## Semantic highlight (dùng chung cho nội dung học)
| Trạng thái | Light bg / fg | Dark bg / fg | Ký hiệu bổ sung |
|---|---|---|---|
| Chưa lưu | transparent / text | transparent / text | Không marker |
| new | #FEE2E2 / #991B1B | #7F1D1D / #FECACA | Gạch chân chấm |
| learning | #FEF3C7 / #92400E | #78350F / #FDE68A | Gạch chân đơn |
| familiar | #DBEAFE / #1E40AF | #1E3A8A / #BFDBFE | Gạch chân kép nếu native hỗ trợ; nếu không dùng ký hiệu trong sheet |
| mastered | #DCFCE7 / #166534 | #14532D / #BBF7D0 | Nhãn Đã nhớ trong sheet |

Annotation dùng marker/underline riêng; khi chồng với vocabulary giữ background trạng thái từ và marker ghi chú; không làm sai offset. Selection tạm thời ưu tiên hiển thị selection, sau đóng phục hồi highlight. Không suy luận trạng thái từ từ màu.

## Typography
| Token | Size / lineHeight / weight |
|---|---|
| display | 28 / 36 / 700 |
| screenTitle | 24 / 32 / 700 |
| sectionTitle | 18 / 26 / 600 |
| cardTitle | 16 / 24 / 600 |
| body | 16 / 24 / 400 |
| bodySmall | 14 / 20 / 400 |
| label | 14 / 20 / 600 |
| caption | 12 / 18 / 400 |
| reading | 18 / 30 / 400 |

Reader font tùy chọn 16/18/20/22, line height khoảng 1.65 lần; tôn trọng font scale, không cắt chữ. Số thời gian dùng tabular nếu font hỗ trợ. Không dùng chữ uppercase cho đoạn dài.

## Layout
spacing: xs=4, sm=8, md=12, lg=16, xl=24, xxl=32, xxxl=40. Radius: sm=8, md=12, lg=16, xl=24, pill=999. Border 1 dp; focus 2 dp. Screen padding ngang 16, tablet 24; content maxWidth 720 căn giữa (Reader 640); khoảng cách section 24; card padding 16, gap 12. Header minHeight 56, bottom tabs minHeight 56 + safe inset. Button/input minHeight 48; icon 20/24, touch target tối thiểu 48×48. Card border thay shadow; sheet có shadow nhẹ theo base. Không dùng width/height tuyệt đối cho text/card; minHeight và wrap.

Popup và bottom sheet chừa vùng header của màn hình bên dưới. Tiêu đề và nút đóng của overlay nằm cố định phía trên phần nội dung cuộn. Popup tự cuộn phần nội dung, hoặc giao việc cuộn cho danh sách bên trong nếu màn hình đã có danh sách cuộn riêng. Popup hoặc sheet có nội dung thay đổi trong lúc thao tác có thể dùng chiều cao cố định trong vùng này. Overlay tác vụ ngắn có thể vừa với nội dung.

## Theme runtime
ThemeMode = 'system' | 'light' | 'dark', mặc định system; lưu preference local qua settings hiện tại. React Native useColorScheme hoặc cơ chế base; update khi hệ thống đổi, kể cả navigation, StatusBar, native modal và splash nếu base hỗ trợ. Không flash sai theme khi khởi động: hydrate preference trước render navigation hoặc dùng loading surface đồng nhất. Token object typed, light/dark có cùng shape. Đăng ký theme qua Unistyles, dùng `StyleSheet.create` để đọc semantic token và `UnistylesRuntime` để áp dụng chế độ đã lưu. React Context cung cấp trạng thái của form cài đặt. Không lưu theme resolved vào database; chỉ mode preference. Theme không phụ thuộc AI, network. Đối chiếu token thật với source; không tự đổi brand đã được chủ dự án duyệt.

## Motion chung
Dùng token semantic, Reanimated/Worklets theo base, không hardcode duration rải rác. Tôn trọng Reduce Motion, tránh animation điều khiển nghiệp vụ; timing riêng từng tính năng nằm ở spec sở hữu. Nếu token thực sự được tái sử dụng ở nhiều tính năng thì mới bổ sung vào design system chung. Không thay palette chỉ để thêm màn hình.

## Navigation riêng của GStudy
5 tab theo T20: Hôm nay (Today), Thư viện (Library), Từ vựng (Vocabulary), Luyện tập (Practice), Cài đặt (Settings). Tab có icon + label theo bộ icon base; active chỉ đổi màu icon và label sang primary, không vẽ nền/pill/indicator cho tab được chọn; giữ trạng thái accessibility selected. Progress là stack detail mở từ card mục tiêu Home, ẩn bottom bar; Settings root không có Back giả. Detail, form, luyện tập và kết quả dùng stack; ẩn tab bar để tập trung, giữ back; nếu base có pattern khác, T00 ghi mapping và không phá navigation. Truyền ID, không truyền bản ghi mutable. Không có onboarding/login bắt buộc. Luồng đầu tiên: Today rỗng → thêm tài liệu → Reader → chọn cụm → lưu từ → luyện nghe/dịch → kết quả → ôn.

## Shared components thuộc domain học tập
| ID / Component | Props logic | Bố cục và hành vi |
|---|---|---|
| C11 WordStatus | status, onChange? | Nhãn tiếng Việt + marker; status độc lập lịch SRS; không tự đổi khi review |
| C12 FeedbackCard | errorType, original, correction, explanation, saved, onSave | Văn bản gốc và sửa tách dòng; token diff có nhãn; nút lưu idempotent |

Áp dụng [Theme rules](../rules/THEME.md) và [UI/UX rules](../rules/UI_UX.md). Các kích thước ở contract component dùng chung là mặc định tham chiếu; giá trị profile này và token thực tế được ưu tiên sau khi đối chiếu.
