# Component contract

[Mục lục](README.md) · [Theme](01-theme.md) · [Pattern](03-patterns.md)

Tên dưới là tên logic, không bắt buộc rename component hiện có. Ưu tiên adapter/reuse; không tạo thư viện UI thứ hai. Component trình bày nhận props/callback, không tự gọi repository/Gemini; screen/use case điều phối. Dùng một icon family hiện có.

| ID / Component | Props logic | Bố cục và hành vi |
|---|---|---|
| C01 Screen | title, back, actions, scroll, footer | Safe area; header 56 min; title wrap; content padding 16; footer không che nội dung; keyboard aware |
| C02 Button | label, variant(primary/secondary/outline/text/destructive), loading, disabled, onPress | 48 min, radius 12, padding 16; primary 1 mỗi vùng; loading giữ kích thước, chặn double tap; pressed theme |
| C03 Input | label, value, error, helper, multiline, onChange | Label trên; viền controlBorder; focus ring; lỗi dưới field; multiline min 120; không dùng placeholder làm label |
| C04 Card / ListRow | title, subtitle, leading, trailing, onPress | surface + border; card 16 padding; row min 64, gap 12; trailing menu không kích hoạt row; nội dung wrap |
| C05 Chip / Segmented | selected, label, disabled, onChange | Selected primarySoft/onPrimarySoft + dấu chọn; wrap hoặc scroll ngang; accessibility selected |
| C06 Empty/Error/Banner | title, description, action, severity | Icon + text + CTA; error inline nếu chỉ một vùng lỗi; offline banner chỉ khi tác vụ bị ảnh hưởng |
| C07 Progress / Status | value, total, label | Progress 6–8 dp; nhãn số và trạng thái; 0/0 hiện chưa có dữ liệu, không NaN |
| C08 AudioPlayer | state, position, duration, speed, loop, capability, callbacks | Timeline, thời gian, trước/phát-dừng/sau, replay, speed, repeat; nút unavailable có lý do; không fake waveform/timestamp |
| C09 RecorderPanel | permission, state, elapsed, limit, callbacks | Nút ghi 64 min, timer, nhãn Đang ghi, Dừng/Hủy; xử lý interruption; recording không chỉ dựa vào màu |
| C10 BottomSheet/Dialog | title, content, actions, onDismiss | Safe area, max 85% chiều cao đề xuất, scroll, keyboard; focus restore; xác nhận destructive; fallback full-screen khi font lớn |
| C11 WordStatus | status, onChange? | Nhãn tiếng Việt + marker; status độc lập lịch SRS; không tự đổi khi review |
| C12 FeedbackCard | errorType, original, correction, explanation, saved, onSave | Văn bản gốc và sửa tách dòng; token diff có nhãn; nút lưu idempotent |
| C13 Skeleton | variant | Giữ hình dạng layout; không hiển thị số/điểm giả; giảm chuyển động theo hệ thống |
| C14 Toast | message, severity | Phản hồi ngắn không che CTA; lỗi cần thao tác dùng banner/dialog; screen reader announce |
| C15 SearchBar | query, onChange, onClear | Search icon, input label, clear có touch 48; debounce nếu cần; empty do filter khác empty dữ liệu |
| C16 SectionHeader | title, action? | 18/26 semibold; action chữ primary; wrap |

Accessibility: accessibilityRole/Label/State cho control, không gắn label trùng khi parent đọc children; hit target 48, focus order theo thứ tự nhìn; không yêu cầu swipe/long press là cách duy nhất; mọi icon action có nhãn. VoiceOver/TalkBack đọc trạng thái loading, lỗi, ghi âm và kết quả ở thời điểm hợp lý, không announce timer mỗi giây. Hỗ trợ font lớn, giảm motion, không phụ thuộc màu. Dùng native controls nếu phù hợp.

## T10 — Điều phối C08

`SampleAudioPlayer` giữ props `source` và `cacheOnly`, thêm callback tùy chọn `onActivityChange(active)` cho trạng thái đang tạo/phát. S11/S12 dùng callback để khóa thao tác ghi hoặc phát bản ghi trong lúc audio mẫu đang hoạt động. Callback trả `false` khi player dừng hoặc unmount; player vẫn sở hữu session và cleanup native.

## T15 — Rating và mặt thẻ

Mỗi nút rating có tên và trạng thái khả dụng rõ ràng, dùng cùng bố cục 2×2 ở font lớn và thiết bị hẹp. Mặt thẻ cuộn độc lập. Chỉ mặt hiển thị có text tương tác, và nút Reveal nằm ngoài vùng cuộn để luôn có thể đọc và thao tác.
