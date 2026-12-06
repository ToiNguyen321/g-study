# T19 — Onboarding tiếng Anh và bài học đầu tiên

<!-- feature-meta:start -->
```json
{
  "featureId": "T19",
  "specVersion": "0.3.0",
  "ownerTasks": ["T19"],
  "dependsOn": ["FOUNDATION.md", "F01_LIBRARY.md", "F02_READER.md", "F03_VOCABULARY.md", "F08_SETTINGS_BACKUP.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
Mục tiêu MVP ra mắt: người mới mở app, hiểu cách học và lưu được từ đầu tiên trong khoảng một phút bằng nội dung có sẵn. Chỉ học tiếng Anh (en-US mặc định), giải nghĩa tiếng Việt, UI vi mặc định và en nếu locale hiện có hỗ trợ. Giữ local-first, 5 tab, không account/AI key bắt buộc, không ép tải dictionary/TTS. T19 chỉ onboarding, học thử, tùy chọn mục tiêu và empty state dễ bắt đầu; không làm multi-profile switcher, ngôn ngữ thứ hai, registry đa ngôn ngữ, localization mới toàn hệ thống hay lộ trình khóa học. Không phụ thuộc T17/T18 hoàn thành; CTA tính năng mới chỉ hiện khi thực sự khả dụng.

## 2. Nghiệp vụ
- Sau hydrate, cài mới chưa onboarding mở 1 screen intro nhẹ (tối đa 2 page): “Đọc điều bạn thích, lưu từ và nhớ lâu hơn”; “Luyện nghe, nói và ôn từ theo cách của bạn”. Có Bỏ qua đi đến Today, hoặc “Học thử ngay” mở bài mẫu. Không yêu cầu chọn ngôn ngữ học/giải nghĩa, mục tiêu, trình độ hay tải tài nguyên mới được vào app. Không permission/key/network khi onboarding.
- Tùy chọn ngắn trên intro hoặc Settings: mục tiêu ôn mỗi ngày theo F08 (1–100, mặc định 20); mục đích học giao tiếp/công việc/thi cử/sở thích nếu dễ reuse và có nơi lưu rõ, không bắt buộc. Không tạo recommendation engine hay metric phút học chưa đo. Tập trung vào trải nghiệm đọc/lưu/ôn thật.
- Bài mẫu offline do dự án tự viết, 1 bài 4–6 câu và vài gợi ý từ Anh–Việt (dữ liệu tĩnh bản quyền rõ, không AI/network). Ví dụ: “Every morning, I take a short walk before work. It helps me clear my mind and feel ready for the day. I try to notice one new thing along the way. A small habit can make a big difference.” Gợi ý chọn `habit` → thói quen; `clear my mind` → làm đầu óc thư thái; không tự lưu từ/thẻ. Nếu hỗ trợ nghĩa mẫu trực tiếp, vẫn chọn/sửa rồi commit bằng F03, không tạo đường save riêng. Nếu hint chưa tích hợp, hướng dẫn nhập nghĩa mẫu thủ công. Chọn Học thử mới tạo/reuse material mẫu theo stable seed key+profile; không seed toàn bộ Vocabulary hay ReviewLog. Retry/restart không nhân đôi bài, không overwrite bài đã sửa; xóa bài mẫu không tự tạo lại khi mở app.
- Today empty state có “Học thử”, “Thêm bài đọc” và “Nhập từ vựng” chỉ nếu T17 hoạt động. Sau lưu từ, user có thể ôn thẻ thật theo T11/T15. Gợi ý tài nguyên ở Settings/Today sau first success (từ điển T18, voice T14 nếu có), rõ dung lượng, tải do user xác nhận; không màn recommendation bắt buộc. Không hứa nghe offline nếu chưa có voice/audio.
- Người dùng nâng cấp giữ active/profile ID, bài, từ, lịch, theme/locale, AI key/settings; không bị ép intro. Phân biệt fresh install bằng bootstrap/migration state, không chỉ DB rỗng. Persist completion và target route hợp lệ; nếu tạo bài mẫu lỗi vẫn cho vào Today/retry, không đánh dấu sample success giả. Restore backup giữ hồ sơ/mã ngôn ngữ cũ, không reset, không ép onboarding. Nếu backup chứa profile chưa hỗ trợ thì bảo toàn và báo unavailable/recovery; dùng profile English phù hợp nếu có, không silently đổi target, xóa hoặc xử lý bằng English algorithm. Tận dụng resolver/repository đã viết khi có ích, không tiếp tục UI multi-profile trong MVP; không revert bừa code/worktree hoặc migration đã chạy.

## 3. UI/UX
### Bố cục
```text
Introduction                      Today (chưa có học liệu)
H GStudy             [Bỏ qua]     H GStudy              [Settings]
B [Minh họa nhẹ, dùng theme]       B Bắt đầu học tiếng Anh
  Đọc điều bạn thích                [Học thử với bài mẫu]
  Lưu từ, nghe và ôn tập             [Thêm bài đọc]
  (tối đa 2 page)                    [Nhập từ vựng] nếu T17 có
F [Học thử ngay]                   F 5 tab hiện có

Reader bài mẫu                    Settings
H < Bài đọc đầu tiên              B Học tập: English → Tiếng Việt
B đoạn văn ngắn                    Mục tiêu ôn [20]
  Gợi ý: chạm habit để lưu nghĩa   Ngôn ngữ giao diện [Vi/En] nếu có
F CTA theo Reader hiện có          Từ điển / Giọng đọc khi khả dụng
```
Minimal Learning Workspace, reuse native/shared UI; không video, hình nặng hoặc flow setup nhiều màn. Reader vẫn dùng route và editor thật, không tutorial overlay phức tạp. Settings giữ tính năng hiện tại, không có language switcher mới.
### Thao tác
Bỏ qua luôn vào Today; Học thử tạo/reuse bài mẫu và mở Reader; loading chỉ khi đang ghi, chống double tap. Back về Today không replay seed; sample lỗi hiện retry. Mục tiêu ôn persist như F08; đổi UI locale qua cơ chế hiện có (nếu có) không đổi nội dung học. Gợi ý tài nguyên mở installer owner T14/T18, không tự tải.
### Trạng thái
Hydrate/error/retry, fresh/upgrade/restore, intro skip, sample create/exists/deleted/error, empty Today và có học liệu, offline, resource unavailable. Localized vi/en theo key hiện có, no fake count/streak, a11y, font lớn, keyboard và theme. Không CTA chết hoặc bắt người dùng cấu hình AI để học mẫu.

## 4. Dữ liệu và tích hợp
Reuse LocalProfile, LanguageProfile (`targetLanguage`, `explanationLanguage`, `locale`, `dailyReviewGoal`) và AppSettings (`activeLanguageProfileId`, `uiLocale`) theo F08; không rename hoặc thêm bảng profile mới. Chỉ thêm completion flag (và mục đích nullable nếu thực sự dùng) khi chưa có, migration additive next registry; backfill upgrade true, fresh false theo bootstrap thật. Stable sample identity per owner/profile, reuse material creation; không log dữ liệu học. Ghi completion/sample creation idempotent theo boundary hiện có; không cần general draft/event framework. Backup giữ durable settings và sample material như học liệu thường, không pack/cache/secret; backup cũ restore giữ completion phù hợp, không xóa profile chưa hỗ trợ. Scope rõ cho mọi mutation; recovery không phá dữ liệu. Không đổi scheduler hoặc native media contract.

## 5. Thiết kế kỹ thuật
### Component và state
Intro screen nhỏ với 1–2 page; Today empty CTA và hint Reader tối thiểu. Reuse VM/use case tạo material và F03 save; không thêm navigator/store/DI container lớn. Audit vừa đủ trong lúc code; giữ resolver nếu tương thích, capability chỉ check tại nghiệp vụ cần processor, không ném unsupported ở bootstrap. Screen tests cạnh screen `__test__/`, domain/DB fixture tại owner. Không dịch lại nội dung người dùng khi đổi locale.
### Lifecycle và chất lượng
Boot chỉ hydrate settings/profile như hiện tại, không eagerly load sample/list, dictionary/model/AI. Intro assets nhẹ, không thêm dependency. Tạo bài mẫu chỉ khi tap và có scope hợp lệ, no async stale navigation. Đo release cold/warm start, Today/Reader open và first-success flow; mục tiêu p95 luồng hiện có không regress >10% cùng thiết bị/fixture, không thêm JS long task >100 ms do intro/hydrate; không yêu cầu benchmark trước code. Thiếu thiết bị ghi NOT RUN, test trên khả dụng và đo trước release. Mục tiêu sản phẩm vào Reader/lưu từ trong khoảng 1 phút là mục tiêu usability, không tuyên bố số liệu người dùng thật.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T19.10 | Intro, completion, fresh/upgrade/restore routing | none | AC-01, AC-02 |
| T19.11 | Bài mẫu/Today CTA và flow lưu từ, ôn thật | T19.10 | AC-03, AC-04 |
| T19.12 | Settings/tài nguyên tùy chọn, UI và regression/performance | T19.11 | AC-05, AC-06 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Cài mới mở intro, bỏ qua được, offline vào Today không login/download/AI. Kiểm thử: fresh fixture → intro → skip/restart; no network/permission, completion persist, lỗi hydrate retry.
- AC-02 — Upgrade/restore giữ IDs, media, nghĩa/thẻ/lịch và locale; unsupported profile được bảo toàn. Kiểm thử: fixture cũ có dữ liệu, restore fail/success, active invalid/unavailable, không reset hoặc ép intro.
- AC-03 — Học thử mở bài mẫu thật, không duplicate. Kiểm thử: tap twice → Reader → back/restart → reuse; sửa/xóa bài không bị overwrite/auto reseed, inject fail → retry/Today.
- AC-04 — Người mới lưu từ và ôn thật không AI/dictionary. Kiểm thử: sample → chọn từ/cụm → nhập/chọn nghĩa Việt → save F03 → Review → rating → restart giữ dữ liệu; chưa save không card/log giả.
- AC-05 — Today/Settings dễ bắt đầu, goal/locale lưu được theo capability; resource CTA chỉ khi có thật. Kiểm thử: empty/add material/import available vs absent, T14/T18 missing, đổi locale không đổi data, a11y/theme/font lớn.
- AC-06 — UI flow và native release smoke, cold/warm boot/Reader regression theo mục 5. Kiểm thử: fresh/upgrade trên thiết bị khả dụng, p50/p95, memory/frame trace, report NOT RUN nếu thiếu; không claim đủ release khi gate chưa đạt.

## 8. Quyết định và giới hạn
English-first thay T19 đa ngôn ngữ v0.2.0 đã báo cáo. Hoãn multi-profile UI/canonical pair management, thêm tiếng Trung/Nhật/Hàn, mở rộng locale, language packs catalog và progress đa ngôn ngữ; không xóa phần nền đã làm hoặc contract profile scope. T19.10–.12 là kế hoạch mới, không kế thừa trạng thái DONE của .01–.09. Hai intro page là tối đa, không bắt setup. P0 không account/subscription/analytics mới; thu hút người dùng bằng luồng học thử, giá trị offline và import thực tế, chưa có bằng chứng retention. Không tự phát hành app hoặc thêm package. Native/benchmark/source hiện chưa được xác minh tại đây.
