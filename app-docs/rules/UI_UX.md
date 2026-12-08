# UI/UX — quy chuẩn dùng chung cho React Native

[Theme](THEME.md) · [Engineering](ENGINEERING.md). [Design system dự án](../project/DESIGN_SYSTEM.md). Không chứa danh sách screen/task hay wireframe feature. Kích thước trong bảng là mặc định tham chiếu; token profile quyết định giá trị thật. ID là contract logic, không mặc định component đã tồn tại. Screen/route params, states riêng, motion riêng nằm trong spec sở hữu màn hình hoặc phần mở rộng.

## Shared component contracts
Tên dưới là tên logic, không bắt buộc rename component hiện có. Ưu tiên adapter/reuse; không tạo thư viện UI thứ hai. Component trình bày nhận props/callback, không tự gọi repository/provider; screen/use case điều phối. Dùng một icon family hiện có.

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
| C13 Skeleton | variant | Giữ hình dạng layout; không hiển thị số/điểm giả; giảm chuyển động theo hệ thống |
| C14 Toast | message, severity | Phản hồi ngắn không che CTA; mặc định tự ẩn sau 5 giây cho info/success/error, vẫn cho đóng sớm; thay toast khởi tạo lại timer và timer cũ không đóng toast mới; lỗi cần thao tác dùng banner/dialog; screen reader announce |
| C15 SearchBar | query, onChange, onClear | Search icon, input label, clear có touch 48; debounce nếu cần; empty do filter khác empty dữ liệu |
| C16 SectionHeader | title, action? | 18/26 semibold; action chữ primary; wrap |

Accessibility: accessibilityRole/Label/State cho control, không gắn label trùng khi parent đọc children; hit target theo profile (mặc định 48 dp), focus order theo thứ tự nhìn; không yêu cầu swipe/long press là cách duy nhất; mọi icon action có nhãn. VoiceOver/TalkBack đọc trạng thái loading, lỗi, ghi âm và kết quả ở thời điểm hợp lý, không announce timer mỗi giây. Hỗ trợ font lớn, giảm motion, không phụ thuộc màu. Dùng native controls nếu phù hợp.

ID component domain được khai báo trong project/feature, không tái sử dụng ID đã cấp.

## Navigation, layout và state
Navigation theo project profile: dùng navigator hiện có, không tự thêm tab/login/onboarding. Root, detail, form và modal giữ back/exit rõ; route params typed và truyền ID thay object mutable. Tab có icon + label, active state có accessibility. Không ép cấu trúc navigation từ app khác.

Screen layout: header cố định, scroll content, CTA footer nếu cần; footer nằm trên safe area và bàn phím; không lồng ScrollView/FlatList cùng chiều nếu gây mất virtualization. Danh sách lớn dùng list ảo hóa. Form dài scroll đến lỗi đầu tiên; giữ draft khi request fail, confirm khi thoát nếu dirty. Không tự điều hướng khi async callback thuộc màn hình hoặc đối tượng cũ. Back native và gesture tuân thủ dirty guard, ghi âm đang chạy phải xác nhận và dừng an toàn.

Nút Lưu áp dụng cho toàn màn hình/form, gồm lưu nháp/nộp bài, nằm trong footer cố định ngoài vùng cuộn để luôn thao tác được. Footer thuộc cùng owner keyboard avoidance/safe area, không absolute đè nội dung; khi chuyển sang xác nhận bỏ thay đổi, hành động xác nhận cũng ở footer. Nút chỉ lưu một mục nhỏ trong danh sách, gợi ý hoặc nhóm cài đặt giữ gần mục đó để không nhầm phạm vi. Tái sử dụng layout/slot ổn định hiện có, không đổi validation hoặc mutation khi di chuyển nút. Với bottom sheet, chỉ một owner cuộn chính và giữ footer trong chiều cao sheet.

Thanh cuộn chính của màn/form nằm sát mép ngoài của viewport trong safe area. Padding dành cho chữ và field đặt ở contentContainer bên trong vùng cuộn; không đặt padding ở wrapper ngoài làm scrollbar thụt vào nội dung. Footer có padding riêng để nút vẫn có lề. Scroll nội bộ của một field/card nhỏ giữ theo phạm vi của field/card đó.

| State | UI chuẩn |
|---|---|
| initial loading | Skeleton layout hoặc spinner có label; không màn hình trắng |
| refreshing | Giữ dữ liệu đang hiển thị, chỉ báo nhỏ |
| empty | Tiêu đề rõ, hướng dẫn và CTA phù hợp; zero là số thật |
| filtered empty | Không tìm thấy + Xóa bộ lọc |
| mutation | Loading trên CTA, chặn thao tác trùng; giữ input |
| offline | Local vẫn dùng nếu capability hỗ trợ; tác vụ cần mạng báo rõ hoặc cho retry; cache nếu có vẫn dùng |
| error | Nội dung dễ hiểu, retry đúng action, không log/stack trace/secret |
| missing/archive | Giải thích đối tượng không còn hoạt động, back hoặc xem snapshot nếu hợp đồng cho phép |
| permission denied | Giải thích, thử lại nếu có thể, mở cài đặt hệ thống khi blocked |
| success | Toast hoặc trạng thái inline; chỉ điều hướng sau lưu thành công |

Nếu feature dùng AI: phân biệt gợi ý/ước lượng với dữ liệu xác thực; không tạo điểm giả; lỗi giữ dữ liệu nháp; retry cùng thao tác nếu hợp đồng yêu cầu. Consent theo policy trước gửi dữ liệu nhạy cảm. Native recording/playback state lấy từ service, không giả lập bằng timer UI. Không ghi âm ngầm. Audio không có duration thì hiện --:--; không tự vẽ waveform giả.

Dùng route thật; truyền ID typed, validate scope/version/missing/archive nếu áp dụng. Mọi feature tự đặc tả route, entry, exit, empty/loading/error/disabled, accessibility; wireframe H=header, B=body, F=footer; dữ liệu minh họa không đưa vào production.

## Overlay chung
### O02 — Xác nhận destructive / bỏ bản nháp
C10: title nói hành động, mô tả ảnh hưởng cụ thể, nút “Hủy” và “Lưu trữ”/“Bỏ thay đổi”/“Phục hồi”. Không dùng “OK” chung chung. Restore khác archive, không dùng chung nội dung. Focus mặc định an toàn, chỉ mutation sau xác nhận.

## QA UI (mọi feature)
UI-A01: mọi màn hình và overlay trong phạm vi task dùng semantic tokens, không hardcode hex/font/spacing mới; kiểm tra code diff và theme mapping. UI-A02: theme mode được hỗ trợ đổi đúng theo profile, persist restart nếu có preference, cập nhật navigation/status bar; không flash nền sai đáng kể. UI-A03: không clipping/overflow tại viewport khoảng 320, 390, 430 dp và tablet; font scale 1.0 và 1.5–2.0 nếu OS hỗ trợ; keyboard không che CTA. UI-A04: screen reader đọc tên, role, selected/disabled; touch target theo profile (mặc định 48 dp); không chỉ dùng màu, contrast đạt mục tiêu trong [Theme](THEME.md). UI-A05: loading/empty/filtered-empty/error/offline/missing/permission theo màn hình, không dummy data; retry không tạo bản ghi trùng. UI-A06: back/gesture/dirty guard, safe area, focus modal và scroll; không có route chết. UI-A07: audio/recording state thật, không giả timestamp/waveform/điểm; AI labels và consent đúng. UI-A08: list dài không lag do render toàn bộ, không nested virtualized list sai, không mất draft khi lỗi. UI-A09: chụp màn hình các theme mode được hỗ trợ trên ít nhất một thiết bị/emulator có sẵn, ghi đường dẫn ảnh hoặc ghi rõ chưa chạy native; không tuyên bố đã kiểm chứng nếu chỉ xem code. UI-A10: chạy lint/typecheck/test hiện có, regression feature trước đó; không đổi UX ngoài task.

Báo screen ID, acceptance ID, thiết bị/OS, kết quả thật, ảnh nếu có và blocker tại [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md). UI-A07 chỉ áp dụng khi có media/AI; UI-A02 theo theme mode được profile hỗ trợ. Các gate không áp dụng ghi N/A có lý do.

## Contract của màn hình mới
Mỗi screen/vùng mới theo mục 3 và 5 của [FEATURE_SPECIFICATION](FEATURE_SPECIFICATION.md): route, entry/exit, H/B/F, CTA và state matrix, component/state ownership, accessibility và motion. Không copy token hoặc số đo trong rules để thay design system đã duyệt. SHOULD có cách xem các state của component shared trong dev/test khi project có công cụ tương ứng; không tự cài catalog framework.
