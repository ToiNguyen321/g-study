# T29 — Nhắc học có thao tác và Live Activity ôn từ

<!-- feature-meta:start -->
```json
{
  "featureId": "T29",
  "specVersion": "0.1.0",
  "ownerTasks": ["T29"],
  "dependsOn": ["T23_STUDY_REMINDERS.md", "T15_FLASHCARDS.md", "T16_IOS_BACKGROUND_AUDIO_WIDGETS.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

Required: yêu cầu ngày 08/12/2026 “Vậy làm thêm phần này đi, đánh dấu là T29” sau phương án thông báo đúng giờ có nút Ôn tập và Live Activity trong phiên ôn. Giữ nhận diện GStudy, offline, không thêm SDK/server. Observed: T23 dùng Notify Kit; T16 đã có ActivityKit, widget extension, deep link và công tắc Live Activity. T29 mở rộng các boundary này; không thay lịch SRS, thời lượng mục tiêu hay quyền thông báo mặc định.

Nguồn: owner T23/T15/T16, review ViewModel/repository, notification events/native adapter, GStudyWidgetBridge và widget extension. Ảnh tham chiếu chỉ là hướng bố cục; hộp thoại quyền do iOS quản lý.

## 2. Nghiệp vụ

- Nhắc giờ vẫn dùng hai slot local của T23, tắt mặc định, gộp cùng giờ và không hiển thị số từ được tính trước nhiều ngày. Nội dung notification giữ trung tính vì lịch lặp không biết số từ đúng lúc giao.
- Thêm action “Ôn tập”/“Review” vào cả hai slot. Bấm nội dung giữ đích Today/Review cũ. Bấm action mở Review setup sau kiểm owner/profile/revision/permission, slot còn bật và capability. Không tự bắt đầu phiên, chấm thẻ hoặc phát audio.
- Với iOS 16.2+, khi người dùng bắt đầu phiên ôn và Live Activity được bật ở app/OS, tạo thẻ tiến độ từ snapshot đã commit; rating/undo/refresh cập nhật số thẻ đã ôn/tổng. Không tăng tiến độ theo đồng hồ.
- Tạm đưa app ra nền giữ thẻ để mở lại cùng màn ôn. Rời màn, hết queue, kết thúc, đổi phiên, đổi workspace hoặc restore: kết thúc thẻ tương ứng. Cold launch dọn activity mồ côi; mở Review setup nếu phiên UI không còn.
- Người dùng đã vuốt bỏ thẻ thì không tự tạo lại trong cùng phiên. Undo có thể mở lại queue và tạo lại thẻ do app chủ động kết thúc khi hết queue; không áp dụng cho thẻ bị user/OS dismiss. Sau 15 phút không cập nhật, thẻ stale ẩn số đếm, chỉ mời mở app; giới hạn sống tối đa do ActivityKit quản lý.
- Không được hỗ trợ, bị tắt/thu hồi quyền hoặc ActivityKit lỗi: học/ôn vẫn hoạt động; không rollback rating. Android/iOS cũ giữ thông báo, không giả lập Live Activity.

## 3. UI/UX
### Bố cục

Lock Screen: icon bộ thẻ màu teal, “Ôn từ cùng GStudy”, “Đã ôn x/y thẻ”, thanh tiến độ, capsule “Tiếp tục ôn”. Dùng màu WidgetTheme hiện có, nền hệ thống sáng/tối, chữ SwiftUI theo Dynamic Type. Không hiển thị từ, nghĩa, tên tài liệu/deck trên màn khóa. Dynamic Island gồm icon, tỷ lệ và link tiếp tục ở trạng thái mở rộng.

### Thao tác

Notification có action Ôn tập; iOS thường phải mở rộng notification để thấy action. Link Live Activity dùng allowlisted `gstudy://review` hiện có, mở app và giữ phiên đang ở màn Review. Nếu app đã bị kết thúc, không tự khôi phục/chấm phiên từ URL. Settings > Live Activity dùng công tắc T16 hiện có, cập nhật mô tả gồm ôn từ và nghe bài.

### Trạng thái

Ready/active hiển thị số thực của phiên, hoàn tất/thoát thì gỡ thẻ. Stale chỉ giữ CTA. Không giả loading/progress khi OS không hỗ trợ; không sao chép popup xin quyền từ ảnh. VoiceOver đọc tiêu đề, tiến độ và CTA; icon trang trí ẩn accessibility. Không thêm animation riêng, không có timer đếm như tiến độ học.

## 4. Dữ liệu và tích hợp

Không migration DB, không thêm dependency/signing/capability. Snapshot input gồm session UUID, số reviewed/totals nguyên không âm, locale và active. Native validate trước mutation. ActivityKit không lưu học liệu. Bridge additive `reviewActivitySync(payloadJson)` trả trạng thái; Android trả unsupported.

T23 mailbox thêm optional `openReview` boolean, vẫn giữ target gốc để kiểm slot hợp lệ; tap cũ không có trường hoạt động như trước. Notification data thêm `actionVersion=1` để reconcile lịch cũ sang action mới. iOS category namespace riêng; giữ category của feature khác. Restore tiếp tục dùng fence T23/T16, không export intent/Live Activity vào backup.

## 5. Thiết kế kỹ thuật
### Component và state

Review ViewModel sở hữu StudyState; hook `useReviewActivity` chỉ project snapshot và cleanup theo session/focus. Adapter `review-activity` serialize mọi update/end; không copy state học sang global store. TurboModule hiện có gọi GStudyWidgetBridge; ActivityAttributes riêng tránh đụng lifecycle audio. Widget compose SwiftUI cùng extension, dùng token sẵn có. Notification adapter tạo category/actions; dispatcher allowlist action ID trước khi mailbox/service kiểm scope.

### Lifecycle và chất lượng

Hàng đợi Promise bảo đảm end sau start/update đang chờ; bridge completion sau mutation. Không resurrect activity đã dismiss/expire. Preference tắt/restore/cold launch gỡ cả audio và review activity. Chỉ aggregate counts trên màn khóa, không log payload. OS có thể ngăn hiển thị hoặc suspend app; không hứa Live Activity được tạo đúng giờ khi app đã đóng. Hẹn giờ thuộc local notifications T23.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T29.01 | Action nhắc học và routing an toàn | none | AC-01, AC-02 |
| T29.02 | Native review activity và lifecycle | T29.01 | AC-03, AC-04 |
| T29.03 | Gate và QA simulator, cập nhật evidence | T29.02 | AC-01, AC-02, AC-03, AC-04 |

## 7. Nghiệm thu và kiểm thử

- AC-01 — Bật nhắc học/ôn tạo notification có action đúng locale, giữ categories ngoài T29. Kiểm thử boundary adapter với SDK mock; không làm mất lịch/category feature khác.
- AC-02 — Bấm action của slot daily hợp lệ mở Review; bấm body daily mở Today; tap stale/khác owner/tắt slot quay Today. Kiểm thử native event → mailbox → service và regression T23 App flow. Không bắt đầu phiên/chấm ngầm.
- AC-03 — Bắt đầu phiên → cập nhật rating/undo → rời màn/hết queue thì activity end sau mọi update đang chờ. Test hook/adapter lifecycle, thêm regression review setup; build cả hai nền tảng sau codegen.
- AC-04 — Simulator iOS kiểm tra thẻ/CTA sáng tối, background/foreground, disable/dismiss, completion và cold launch; Android kiểm notification action. Ghi rõ chưa chạy hoặc giới hạn của simulator; không dùng mock UI làm bằng chứng delivery native. Unsupported/native lỗi không cản thao tác ôn.

## 8. Quyết định và giới hạn

Người dùng đã yêu cầu triển khai kết hợp spec/code T29; không suy ra quyền publish. Giữ iOS app tối thiểu 15.5; ActivityKit chỉ từ 16.2. Không thêm push server, không thêm exact alarm hay foreground service Android. Chỉ hiển thị dữ liệu aggregate của phiên trên màn khóa; full content opt-in T16 không bị mở rộng. OS quyết định quyền và delivery. QA máy thật cho hành vi khóa màn hình/OS vẫn là bằng chứng riêng, không giả đã chạy từ unit test.
