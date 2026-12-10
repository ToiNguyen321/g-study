# T19 — Onboarding tiếng Anh và bài học đầu tiên

<!-- feature-meta:start -->
```json
{
  "featureId": "T19",
  "specVersion": "0.6.1",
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
- Sau hydrate, cài mới chưa onboarding mở 1 screen intro nhẹ gồm đúng 4 page theo mục 3. Có Bỏ qua đi đến Today, hoặc Tiếp tục ở slide cuối mở bước Chuẩn bị học ngoại tuyến tùy chọn trước bài mẫu. Không yêu cầu chọn ngôn ngữ học/giải nghĩa, mục tiêu, trình độ hay tải tài nguyên mới được vào app. Không permission/key hoặc network tự động trong intro; chỉ tải tài nguyên ở bước tùy chọn sau xác nhận rõ ràng.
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
  (4 page)                    [Nhập từ vựng] nếu T17 có
F [Tiếp tục]                   F 5 tab hiện có

Reader bài mẫu                    Settings
H < Bài đọc đầu tiên              B Học tập: English → Tiếng Việt
B đoạn văn ngắn                    Mục tiêu ôn [20]
  Gợi ý: Ghi chú từ → chọn từ → lưu   Ngôn ngữ giao diện [Vi/En] nếu có
F CTA theo Reader hiện có          Từ điển / Giọng đọc khi khả dụng
```
Minimal Learning Workspace, reuse native/shared UI; không video, hình nặng hoặc flow setup nhiều màn. Reader vẫn dùng route và editor thật, không tutorial overlay phức tạp. Settings giữ tính năng hiện tại, không có language switcher mới.
#### Đặc tả thêm — splash và onboarding 4 slide

**Splash và reference:** [T19_ONBOARDING_prototype](../templates/T19_ONBOARDING_prototype.html) là mẫu trực quan, không phải source production. Native launch screen dùng logo G + badge EN đã chốt (icon sách trong mẫu chỉ minh họa), nền background, logo khoảng 76 dp, wordmark 34 dp và slogan “Learn. Practice. Remember.” nếu nền tảng cho phép. Không ép delay; chuyển sang bootstrap loading/error hiện có khi cần. Native dùng appearance khả dụng, JS hydrate theme trước navigation; không flash trắng hoặc dựng theme engine mới.

**Onboarding:** Header wordmark GStudy. bên trái, Bỏ qua bên phải; safe area, padding ngang 24 dp. Vùng minh họa flex căn giữa, halo tròn khoảng 230 dp màu primarySoft, card surface radius 18 dp, padding 19 dp, border semantic; shadow nhẹ nếu token hiện có phù hợp. Slide 1 card Reader nghiêng -3°, slide 2 đoạn văn ghi chú, slide 3 audio card thẳng, slide 4 flashcard nghiêng 2°. Không dùng ảnh chụp màn hình làm UI. Tiêu đề display 28/36 bold, mô tả body 16/24, căn giữa; pagination 4 dot 6 dp, active pill 22×6 dp; footer CTA cao tối thiểu 48 dp, radius theo shared button. Back từ slide 2/3/4; slide cuối Tiếp tục mở bước tài nguyên, vào trang chủ qua Bỏ qua ở header. Header và footer cố định, phần minh họa/copy cuộn riêng khi font lớn; đổi slide trở về đầu vùng cuộn, footer không che nội dung. Delta 0.4.1 theo ảnh tham chiếu và phản hồi 08/12: minh họa/copy/pagination gom thành nhóm giữa màn, dots ngay dưới mô tả; footer một hàng Quay lại bằng chữ bên trái và Tiếp tục tròn chỉ icon bên phải. Trang cuối thay nút tròn bằng pill Tiếp tục; Bỏ qua ở header luôn vào trang chủ, bỏ nút Vào trang chủ riêng dưới footer. Slot CTA giữ chiều cao theo nhãn cuối ở mọi trang/font; phần ẩn không nhận chạm hoặc screen reader, không thêm hàng footer khi sang trang 3. Card bỏ nghiêng ở màn dưới 360 dp hoặc font scale trên 1,2 để tránh cắt cạnh; kích thước/padding ánh xạ token theme hiện có. Không gradient, không màu mới, không hardcode theo kích thước mockup.

| Slide | Tiêu đề | Mô tả | Minh họa |
|---|---|---|---|
| 1 | Đọc điều bạn thích. | Biến mỗi bài đọc tiếng Anh thành cơ hội khám phá và ghi nhớ từ vựng mới. | Small habits, big changes; highlight habit, IPA, Thói quen, nhãn Lưu từ |
| 2 | Ghi chú ngay trên bài đọc. | Lưu nghĩa từ và cụm từ ngay trong đoạn văn. Đọc lại là nhớ cả nghĩa lẫn ngữ cảnh. | Đoạn văn với nghĩa thói quen trên habit và làm đầu óc thư thái trên clear my mind, không popup hoặc nút lưu giả. |
| 3 | Học bằng trải nghiệm. | Nghe, luyện nói, chép chính tả và luyện dịch ngay từ những câu bạn đang học. | Practice makes progress.; player tĩnh, tốc độ, lặp câu |
| 4 | Học sâu. Nhớ lâu. | Ôn tập thông minh với Flashcard, xem lại lỗi sai và xây dựng thói quen học mỗi ngày. | resilient, IPA, Kiên cường, bốn rating minh họa |

Các preview là dữ liệu minh họa, không phát audio, không tạo rating/log, không giả capability đã sẵn sàng. Today và Reader trong prototype chỉ minh họa luồng, giữ UI production và CTA T21 hiện có.
#### Chuẩn bị học ngoại tuyến — bước tùy chọn sau 4 slide
- Tiếp tục ở slide cuối mở màn chuẩn bị; Bỏ qua ở header intro vẫn vào Today trực tiếp. Không đổi số slide hoặc tính chuẩn bị thành slide thứ 5. Quay lại trở về slide cuối, không tạo bài hay ghi completion.
- Header GStudy/Quay lại; tiêu đề “Chuẩn bị học ngoại tuyến”, mô tả tải một lần. Danh sách card checkbox cho AI dịch ngoại tuyến, chấm phát âm và giọng đọc chỉ theo capability thật. Gói đã cài có nhãn Đã tải và không chọn lại; mặc định không chọn gói. Runtime phát âm đóng quality gate thì không đề xuất; debug preview có nhãn thử nghiệm, không tự mở gate Release.
- SDK dịch ghi khoảng 30 MB là ước tính, không suy ra bytes thực; TTS NanoInt8 ghi xấp xỉ theo catalog SDK, phát âm lấy bytes descriptor. Tiến độ tải chỉ dùng số liệu provider thật; SDK không có bytes thì hiện trạng thái/thời gian chờ, không giả phần trăm.
- Trạng thái đã đủ gói: chỉ khi metadata đã đọc và mọi gói hiển thị sẵn sàng, không có lỗi/phase/queue, đổi heading thành Đã sẵn sàng học và mô tả đã cài; bỏ CTA tải disabled và lời Để sau, chỉ giữ Học thử ngay làm nút chính. Áp dụng ngay khi vào màn với gói đã cài hoặc khi tải gói cuối xong. Gói đã cài dùng dấu trạng thái, không là checkbox có thể chọn. Còn gói thiếu vẫn có thể chọn tải; đã có ít nhất một gói thì CTA học không gọi là Để sau. Nếu không còn gói thiếu nào đang được chọn, bỏ nút tải disabled và đưa Học thử ngay thành CTA chính; chọn thêm gói thiếu thì hiện lại nút Tải gói đã chọn.
- Footer cố định: Tải gói đã chọn và Để sau, học thử ngay. Khi đang tải vẫn có Vào học trong lúc tải. Chưa chọn hoặc lỗi metadata không chặn học. Nhấn tải mở xác nhận cho phép Wi-Fi/dữ liệu di động; cancel không tải. Tải tuần tự qua downloader/installer T25/T26/T14, recheck installed trước từng gói, lỗi một gói vẫn thử gói khác, có retry. Không xóa model, không inference hay tự tải khi vào màn.
- Vào học gọi finish/sample hiện có; downloads đã xác nhận tiếp tục trong tiến trình khi UI rời màn, UI chỉ tháo listener, không giả đã hủy SDK. Không hứa tải nền khi OS đóng app. Quay lại bị khóa trong lúc queue chạy, vào học luôn khả dụng. Lựa chọn tạm không lưu DB; completion chỉ ghi khi vào học/skip, restart trước đó vẫn có thể intro, model đã cài không tải lại.
- Giọng đọc tải model nhỏ NanoInt8 nếu chưa có model nào; giữ lựa chọn giọng/model hiện có, hướng dẫn chọn giọng đã tải ở Cài đặt. Không thay preference học ngầm. Bài mẫu vẫn dùng Reader/F03 thật, không yêu cầu bất cứ gói nào.

### Thao tác
Swipe ngang hoặc Tiếp tục, Back về slide trước; slide cuối Tiếp tục mở bước tài nguyên hoặc Bỏ qua để vào trang chủ. Bỏ qua ở mọi slide. Delta 0.4.2: nội dung kéo ngang theo ngón tay; vuốt đủ ngưỡng chuyển slide với trượt/fade theo hướng khoảng 280 ms; vuốt ngắn hoặc bị hủy trở về vị trí, kháng nhẹ ở hai biên. Reduce Motion bỏ chuyển động, không chặn CTA. Bỏ nhãn chữ Minh họa khỏi các preview, vẫn là dữ liệu tĩnh không phát/lưu. Không tự chạy slide. Android Back từ slide đầu về Today theo skip; không quay lại intro bằng back sau completion.
Bỏ qua luôn vào Today; Học thử tạo/reuse bài mẫu và mở Reader; loading chỉ khi đang ghi, chống double tap. Back về Today không replay seed; sample lỗi hiện retry. Mục tiêu ôn persist như F08; đổi UI locale qua cơ chế hiện có (nếu có) không đổi nội dung học. Gợi ý tài nguyên mở installer owner T14/T18, không tự tải.
### Trạng thái
Hydrate/error/retry, fresh/upgrade/restore, intro skip, sample create/exists/deleted/error, empty Today và có học liệu, offline, resource unavailable. Localized vi/en theo key hiện có, no fake count/streak, a11y, font lớn, keyboard và theme. Không CTA chết hoặc bắt người dùng cấu hình AI để học mẫu.

## 4. Dữ liệu và tích hợp
Reuse LocalProfile, LanguageProfile (`targetLanguage`, `explanationLanguage`, `locale`, `dailyReviewGoal`) và AppSettings (`activeLanguageProfileId`, `uiLocale`) theo F08; không rename hoặc thêm bảng profile mới. Chỉ thêm completion flag (và mục đích nullable nếu thực sự dùng) khi chưa có, migration additive next registry; backfill upgrade true, fresh false theo bootstrap thật. Stable sample identity per owner/profile, reuse material creation; không log dữ liệu học. Ghi completion/sample creation idempotent theo boundary hiện có; không cần general draft/event framework. Backup giữ durable settings và sample material như học liệu thường, không pack/cache/secret; backup cũ restore giữ completion phù hợp, không xóa profile chưa hỗ trợ. Scope rõ cho mọi mutation; recovery không phá dữ liệu. Không đổi scheduler hoặc native media contract.

## 5. Thiết kế kỹ thuật
### Component và state
Intro screen nhỏ với 4 page; Today empty CTA và hint Reader tối thiểu. Reuse VM/use case tạo material và F03 save; không thêm navigator/store/DI container lớn. Audit vừa đủ trong lúc code; giữ resolver nếu tương thích, capability chỉ check tại nghiệp vụ cần processor, không ném unsupported ở bootstrap. Tách header, preview Reader/Practice/Flashcard, pagination và footer theo trách nhiệm khi có ích; preview thuần presentation, không import screen nghiệp vụ. Screen tests cạnh screen `__test__/`, domain/DB fixture tại owner. Không dịch lại nội dung người dùng khi đổi locale.
### Lifecycle và chất lượng
Boot chỉ hydrate settings/profile như hiện tại, không eagerly load sample/list, dictionary/model/AI. Intro assets nhẹ, không thêm dependency. Tạo bài mẫu chỉ khi tap và có scope hợp lệ, no async stale navigation. Đo release cold/warm start, Today/Reader open và first-success flow; mục tiêu p95 luồng hiện có không regress >10% cùng thiết bị/fixture, không thêm JS long task >100 ms do intro/hydrate; không yêu cầu benchmark trước code. Thiếu thiết bị ghi NOT RUN, test trên khả dụng và đo trước release. Mục tiêu sản phẩm vào Reader/lưu từ trong khoảng 1 phút là mục tiêu usability, không tuyên bố số liệu người dùng thật.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T19.10 | Intro, completion, fresh/upgrade/restore routing | none | AC-01, AC-02, AC-07 |
| T19.11 | Bài mẫu/Today CTA và flow lưu từ, ôn thật | T19.10 | AC-03, AC-04 |
| T19.12 | Settings/tài nguyên tùy chọn, UI và regression/performance | T19.11 | AC-05, AC-06, AC-08 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Cài mới mở intro, bỏ qua được, offline vào Today không login/download/AI. Kiểm thử: fresh fixture → intro → skip/restart; no network/permission, completion persist, lỗi hydrate retry.
- AC-02 — Upgrade/restore giữ IDs, media, nghĩa/thẻ/lịch và locale; unsupported profile được bảo toàn. Kiểm thử: fixture cũ có dữ liệu, restore fail/success, active invalid/unavailable, không reset hoặc ép intro.
- AC-03 — Học thử mở bài mẫu thật, không duplicate. Kiểm thử: tap twice → Reader → back/restart → reuse; sửa/xóa bài không bị overwrite/auto reseed, inject fail → retry/Today.
- AC-04 — Người mới lưu từ và ôn thật không AI/dictionary. Kiểm thử: sample → chọn từ/cụm → nhập/chọn nghĩa Việt → save F03 → Review → rating → restart giữ dữ liệu; chưa save không card/log giả.
- AC-05 — Today/Settings dễ bắt đầu, goal/locale lưu được theo capability; resource CTA chỉ khi có thật. Kiểm thử: empty/add material/import available vs absent, T14/T18 missing, đổi locale không đổi data, a11y/theme/font lớn.
- AC-06 — UI flow và native release smoke, cold/warm boot/Reader regression theo mục 5. Kiểm thử: fresh/upgrade trên thiết bị khả dụng, p50/p95, memory/frame trace, report NOT RUN nếu thiếu; không claim đủ release khi gate chưa đạt.

- AC-08 — Bước chuẩn bị không tự tải, chỉ gói chọn sau xác nhận; gói đã cài không tải lại, capability/quality gate được giữ. Bỏ qua/đang tải/lỗi vẫn vào bài mẫu, queue tiếp tục khi rời UI trong cùng tiến trình; retry và progression/persistence thật. Kiểm thử: màn chuẩn bị với boundary mock SDK/installers, deferred download khi unmount, integration completion → Reader/restart và native screenshot, không dùng production download làm test.

- AC-07 — Splash không ép delay; 4 slide đúng thứ tự/copy, swipe và nút đều hoạt động, skip mọi slide, back, CTA cuối, theme và Reduce Motion. Kiểm thử: flow screen test và screenshot native Light/Dark từng slide, màn nhỏ/font lớn; đối chiếu prototype, ghi sai lệch và sửa hoặc xin duyệt. Không coi Jest là Visual QA; thiếu simulator ghi NOT RUN.

## 8. Quyết định và giới hạn
Delta 0.6.0 theo yêu cầu thiết kế sau onboarding: bước tài nguyên tùy chọn, reuse installers hiện có; không thêm dependency/schema hoặc thay quality gate T26. Preview prototype cũ tiếp tục tham chiếu cho 4 slide, bước mới theo mô tả ở mục 3.

Delta 0.5.0 theo yêu cầu 08/12/2026: thêm slide ghi chú từ/cụm từ trực tiếp trong đoạn văn sau slide đọc; thứ tự đọc → ghi chú → luyện kỹ năng → ôn từ. Số slide/pagination/biên gesture dùng một danh sách duy nhất; giữ footer, swipe, skip và completion hiện có. Không tự lưu note hoặc tạo từ vựng khi xem preview.

Delta 0.4.0: hợp nhất T19_ONBOARDING_2 vào tài liệu này theo yêu cầu chủ dự án ngày 08/12/2026; triển khai phần Đặc tả thêm và prototype 3 slide. Prototype chỉ sở hữu tham chiếu trực quan, không thay nghiệp vụ Today/Reader. Không đổi nghiệp vụ T21, không phục hồi Gemini đã bị loại theo T24. Dùng logo GStudy hiện có và slogan trong prototype; không thêm delay cho splash. Android dùng splash hệ thống trên API 31+; wordmark/slogan ở launch screen chỉ ở nền tảng hỗ trợ, không dựng Activity hoặc theme engine mới.

English-first thay T19 đa ngôn ngữ v0.2.0 đã báo cáo. Hoãn multi-profile UI/canonical pair management, thêm tiếng Trung/Nhật/Hàn, mở rộng locale, language packs catalog và progress đa ngôn ngữ; không xóa phần nền đã làm hoặc contract profile scope. T19.10–.12 là kế hoạch mới, không kế thừa trạng thái DONE của .01–.09. Bốn intro page thay giới hạn hai page; không bắt setup. P0 không account/subscription/analytics mới; thu hút người dùng bằng luồng học thử, giá trị offline và import thực tế, chưa có bằng chứng retention. Không tự phát hành app hoặc thêm package. Bằng chứng source/native và các gate benchmark còn mở được quản lý tại IMPLEMENTATION_STATUS.
