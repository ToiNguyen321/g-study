# T23 — Nhắc học và ôn tập local

<!-- feature-meta:start -->
```json
{
  "featureId": "T23",
  "specVersion": "0.1.1",
  "ownerTasks": ["T23"],
  "dependsOn": ["F08_SETTINGS_BACKUP.md", "F07_REVIEW_MISTAKES.md", "T20_LEARNING_ANALYTICS.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

P1 trước Store nếu còn thời gian; không chặn v1.0. Người dùng chọn giờ nhắc học hằng ngày và tùy chọn nhắc ôn từ. Local notification trên iOS/Android, không server, không Gemini, không account. Giữ Home/Progress T20, không tạo notification feed. Không quảng cáo, không nhắc theo thuật toán suy diễn, không push từ xa.

Thực hiện sau T21 theo roadmap; giữ T00-T20 và các module đã có. Nếu source đã có phần implementation tương ứng, tận dụng và chỉ bổ sung phần thiếu, không rewrite hay audit lại toàn app.

## 2. Nghiệp vụ

- Mặc định tắt, chỉ xin quyền khi người dùng bật nhắc. Mục tiêu một nhắc học/ngày, giờ local do user chọn (gợi ý 20:00), đổi giờ/tắt áp dụng ngay. Không tự xin lại khi denied; hướng dẫn mở OS Settings nếu phù hợp.
- Nhắc ôn dùng dữ liệu due thật khi app foreground/commit rating/restore/timezone đổi để cập nhật lịch nếu nền tảng hỗ trợ; không giả background JS chạy định kỳ. Nếu không thể biết due chính xác khi app đóng, dùng nội dung trung tính “Đến giờ ôn từ vựng”, không báo số thẻ lỗi thời. Không dùng alarm chính xác hoặc background entitlement mới chỉ để nhắc phút cố định; ghi hạn chế OS, không hứa giao đúng phút. Nếu hai reminder cùng giờ, gộp thành một thông báo. Không gửi quá 2 nhắc/ngày; chỉ tạo IDs cố định/số hữu hạn, tránh duplicate.
- Nhấn thông báo mở Today hoặc Review setup đúng owner/profile và capability, không autoplay, không tự bắt đầu session/rating. Nếu route/source stale, về Today an toàn; restore/reinstall không tự bật nhắc; bảo vệ nội dung lock screen, chỉ text chung, không hiển thị từ/bài riêng tư.
- Không tính notification tap là học/streak, không gửi guilt/shaming. Nếu user đã đạt mục tiêu khi app còn active có thể hủy reminder ngày đó theo T20 nếu đủ dữ liệu; không hứa hủy từ xa khi app đóng. Không phụ thuộc T21/T22. Không làm streak reward, remote push, campaign, AI reminder.

## 3. UI/UX

### Bố cục

```text
H < Nhắc học
B Nhắc học mỗi ngày          [Tắt/Bật]
  Giờ nhắc                   [20:00 >]
  Nhắc ôn từ                 [Tắt/Bật]
  Giờ ôn                     [19:30 >]
  Nhắc học được lưu trên thiết bị.
  [Mở cài đặt hệ thống] nếu quyền bị chặn
```

Settings > Học tập, reuse switch/time picker native hoặc component hiện có, shared row, semantic tokens, theme light/dark, a11y, chữ lớn. Không thêm badge giả hoặc màn chặn onboarding.

### Thao tác

Bật → giải thích → xin quyền → lưu/schedule khi được cấp. Đổi giờ dùng local wall clock, lưu và reschedule cùng ID; tắt hủy lịch. Nếu schedule lỗi, giữ preference intent nhưng hiển thị trạng thái chưa hoạt động và retry; không báo đã bật nếu OS không cho phép. Back giữ setting đã persist, mở lại đọc permission thật. Notification tap route theo contract có thật.

### Trạng thái

Off, permission not determined/denied/granted, scheduling, active, error, system revoked. Khi revoked hiển thị cần bật quyền hệ thống; không loop prompt. No due: nội dung nhắc chung hoặc không schedule theo khả năng thật. OS không hỗ trợ thì ẩn entry hoặc giải thích, không giả active. Không ảnh hưởng chức năng học.

## 4. Dữ liệu và tích hợp

Device-local preference: dailyStudyEnabled, dailyStudyLocalTime (HH:mm), reviewEnabled, reviewLocalTime, schedule revision/ID nếu cần; không ghi secret. Map vào settings hiện có hoặc store device-local phù hợp, không cần bảng lớn. Permission/scheduled state đọc OS, không tin flag cũ. Không đưa scheduled OS IDs hoặc permission vào backup; restore hủy/reconcile lịch gắn owner cũ, giữ nhắc tắt nếu chưa được xác nhận lại theo chính sách thiết bị. Không tạo ReviewLog khi tap. Timezone/DST xử lý theo local wall clock và khả năng native, không dựa trên UTC cố định cho nhắc hàng ngày.

## 5. Thiết kế kỹ thuật

### Component và state

Một local reminder adapter nhỏ, reuse native/module/library đã có nếu thực tế hỗ trợ; nếu cần dependency mới phải đánh giá license, compatibility, permissions và đề xuất tối thiểu. Settings screen-local hook + time picker/rows; scheduling use case idempotent, permission và route parser tại boundary; fake adapter trong unit/flow test. Không tạo worker nền, scheduler framework hay service cloud. Không đổi T20 analytics.

### Lifecycle và chất lượng

Schedule/reconcile khi user đổi preference, foreground, restore, timezone/time change nếu OS/API cho biết; hủy IDs thuộc module trước thay thế, không hủy notification feature khác. Giới hạn schedule, debounce, no polling, không network, không chạy background JS để giả due. Test DST/timezone, permission denied/revoked, cold start/deep link, kill/reboot và cả hai nền tảng thực được công bố. Nếu module chưa ổn định trước release, disable entry và không công bố tính năng; không giữ v1.0 vì T23.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T23.01 | Adapter/settings/scheduling local và quyền | none | AC-01, AC-02 |
| T23.02 | Deep link, reconcile và native QA | T23.01 | AC-03, AC-04 |

## 7. Nghiệm thu và kiểm thử

- AC-01 — Tắt mặc định; bật với consent/permission, đổi giờ và tắt đúng. Kiểm thử: denied/granted/revoked, retry, reopen, tắt hủy đúng ID; không prompt khi mở app lần đầu.
- AC-02 — Không trùng lịch, không số due giả, tối đa hai nhắc/ngày; cùng giờ gộp. Kiểm thử: reschedule nhiều lần, timezone/DST, no due/stale, restore và OS lỗi, không poll hoặc network.
- AC-03 — Tap mở đúng màn hoặc fallback Today, không tự học/audio. Kiểm thử: cold/warm start, owner/route stale, offline, restore, no permission; không thay ReviewLog/streak.
- AC-04 — Native functional và privacy. Kiểm thử: iOS/Android thật, kill/reboot theo capability, lock screen text chung, a11y/theme/font, bật/tắt/reconcile; NOT RUN nếu chưa kiểm chứng, không claim delivery SLA.

## 8. Quyết định và giới hạn

Extension: [T29](T29_STUDY_REMINDER_ACTIVITIES.md) bổ sung action “Ôn tập” trên notification. Body tap vẫn dùng đích gốc; action mở Review sau cùng các guard. T29 sở hữu delta category/mailbox và Live Activity ôn từ, không đổi policy lịch/consent T23.

T23 P1, chỉ làm khi không kéo dài release. Không dùng Gemini, không backend, không quyền nền quá mức, không hứa lịch đúng phút. T13 vẫn là owner release; nếu thiếu native capability thì tắt T23, không ảnh hưởng T21/T22. Không đổi signing, publish hoặc thêm package chưa được phép. Không giả kết quả; source/OS capability chưa xác minh trong lượt docs.
