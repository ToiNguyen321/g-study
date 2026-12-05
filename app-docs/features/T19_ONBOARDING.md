# T19 — Multi-language Foundation, Onboarding & Localization

<!-- feature-meta:start -->
```json
{
  "featureId": "T19",
  "specVersion": "0.2.1",
  "ownerTasks": ["T19"],
  "dependsOn": ["FOUNDATION.md", "F01_LIBRARY.md", "F03_VOCABULARY.md", "F07_REVIEW_MISTAKES.md", "F08_SETTINGS_BACKUP.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

GStudy cần cho một người học nhiều ngôn ngữ, thiết lập dễ dàng lần đầu và chuyển giữa các hồ sơ mà không lẫn dữ liệu hoặc làm chậm luồng học hiện tại. Local-first, một owner local, một OP-SQLite DB dữ liệu cá nhân, không đăng nhập, không sync, không monetization. Giữ React Native CLI, Clean Architecture/MVVM, theme, 5 tab, DI, scheduler và media engine hiện hành. Không rewrite, không thêm state manager/i18n engine chỉ vì feature này.

Required theo trao đổi 05/12/2026: introduction hai màn có bỏ qua; chọn ngôn ngữ chính, một hoặc nhiều ngôn ngữ học, mục đích/trình độ; tự đề xuất tài nguyên theo profile, tải tùy chọn; UI locale động; quản lý/chuyển nhiều profile; hiệu năng là gate. UI đã thống nhất về hướng, không phải source/UI đã chạy.

Observed từ FOUNDATION, F08, PROJECT và DATA_CONTRACT: có LanguageProfile (`targetLanguage`, `explanationLanguage`, `locale`, `dailyReviewGoal`), AppSettings (`activeLanguageProfileId`, `uiLocale`), UUID/owner/profile scope, `src/locales/vi.json`, `en.json`, English processor và seed en-US/vi. F01/F03 có `languageProfileId`; T16 có profileId/uiLocale trong projection, invalidate khi đổi profile. Chưa kiểm chứng source, schema thật, query, provider/native lifecycle, i18n coverage hay benchmark. Không rename `targetLanguage` thành `learningLanguage` theo prototype.

P0 chia A — nền tảng (T19.01–05), B — onboarding/đề xuất tài nguyên (T19.06–08). T18 và T17 đọc contract Foundation và chỉ tích hợp sau gate T19.05; T17 Core còn cần T18.07 Dictionary Contract Ready; T19.07 tích hợp T18 khi T18.06 sẵn sàng, T14 khi capability phù hợp, không phụ thuộc T17 để vào Today. Không tạo vòng dependency toàn feature: T19 chỉ khai báo dependency cứng baseline; T18/T17 đọc spec T19 nhưng không đợi B. T19.08 chạy regression các slice đã kích hoạt. F02/F04/F05/F06/AI_PROVIDER/PRACTICE/T14/T15/T16 là caller tích hợp cần khảo sát, không yêu cầu hoàn thành các capability P1 của chúng. T19 là delta của Foundation/F08 về profile/locale; mọi feature gốc giữ nghiệp vụ và data ownership; activation theo mục 8.

P1: tổng hợp Progress đa profile, gợi ý học liệu theo mục tiêu. P2: ôn nhiều ngôn ngữ trong một phiên, kiểm tra đầu vào. Không thêm khóa học, push, auto translate dữ liệu đã lưu, tính thời lượng học giả, tài khoản, native dependency mới hoặc LLM local.

## 2. Nghiệp vụ

### BR-01 — Ngôn ngữ và khả năng hỗ trợ

- `primaryLanguage`: mặc định giải nghĩa khi tạo profile; `uiLocale`: giao diện toàn app; `targetLanguage`: ngôn ngữ học của từng profile; `explanationLanguage`: ngôn ngữ nghĩa/dịch của profile; `locale`: locale học/voice theo contract F08, không đồng nhất với UI. `preferredVoice` giữ contract hiện tại. BCP-47 canonical tại boundary, không giảm zh-Hans/zh-Hant thành một script tùy tiện. UI locale và ngôn ngữ giải nghĩa độc lập; không đổi UI khi switch profile.
- Registry capability nhỏ, versioned/bundled, là nguồn lựa chọn ngôn ngữ học, processor, explanation/translation, TTS và practice capability; reuse source nếu có. Không hardcode danh sách ở mỗi screen, không dùng việc có dictionary để tuyên bố ngôn ngữ học hoàn chỉnh. Profile mới chỉ chọn target/explanation được hỗ trợ; locale UI chỉ chọn locale đã đủ QA. Ngôn ngữ ngoài tiếng Anh giữ disabled/ẩn cho đến gate thực tế. Một ngôn ngữ thứ hai cần được chọn sau audit, có fixture tách câu/chọn chữ/chuẩn hóa/đánh giá/voice theo DATA_CONTRACT; capability không có phải thể hiện rõ, không chạy English algorithm âm thầm. Test đa profile dùng fixture hai target khác nhau nhưng không publish capability giả.
- Cài mới: ưu tiên locale hệ thống nếu khớp locale hỗ trợ, fallback `en` (đề xuất); người dùng chọn ngôn ngữ chính thì cập nhật UI ngay nếu có locale tương thích và giải nghĩa mặc định, nếu thiếu locale giữ UI đang dùng + nhãn giới hạn. Có picker tên ngôn ngữ bằng autonym ngay từ intro/Settings để đổi UI độc lập. User cũ giữ `uiLocale` hợp lệ hiện có, không đổi tự động.

### BR-02 — Onboarding lần đầu

- Sau hydrate thành công, chỉ cài mới chưa hoàn tất hoặc có draft onboarding hợp lệ đi vào intro. Hai trang giới thiệu: đọc nội dung/lưu từ/Flashcard; nghe/nói/học offline. Bỏ qua chỉ bỏ intro, vẫn đến Learning Setup. Khi Phase B được kích hoạt, Learning Setup tối thiểu một profile hợp lệ là bắt buộc cho cài mới; không có CTA bỏ setup để vào Today bằng seed ngầm. User nâng cấp/restore giữ luồng BR-02 bên dưới, không bị bắt setup lại. Không permission/key/network bắt buộc.
- Một màn Learning Setup: ngôn ngữ chính, multi-select target (>=1, mỗi target khác explanationLanguage đã chọn cho profile đó), chọn mục đích (multi-select, enum giao tiếp/công việc/thi/du lịch/sở thích/đọc-xem/khác) và trình độ tự đánh giá theo từng target (mới bắt đầu/cơ bản/trung cấp/nâng cao/chưa xác định). Mặc định mục đích rỗng, trình độ chưa xác định; mục tiêu phút/ngày tùy chọn, preset 5/10/15/30, mặc định null nếu chưa chọn. Mục tiêu ôn F08 giữ 20 mặc định, 1–100. Không suy ra CEFR hoặc năng lực từ lựa chọn. Có cấu hình nhanh áp chung mục đích/trình độ mới cho lựa chọn chưa cấu hình, không overwrite đã chỉnh từng target. Scroll/expand từng profile, không biến mỗi target thành một trang bắt buộc. Mỗi section target có picker “Ngôn ngữ giải nghĩa”, mặc định primaryLanguage và chỉ liệt kê explanation được registry hỗ trợ cho target. Thay primary chỉ cập nhật explanation draft chưa được người dùng chọn riêng; giữ lựa chọn explicit và báo lỗi inline nếu cặp không hợp lệ, không tự bỏ target. Chọn explanation không đổi primary/uiLocale hoặc profile đã lưu. Setup chỉ có một draft/profile cho mỗi target đã chọn; thêm cùng target với explanation khác thực hiện qua Add sau setup. Draft lưu explanation và cờ đã chọn riêng để restart giữ đúng lựa chọn.
- Tiếp tục validate toàn bộ draft; chọn active đầu tiên theo thứ tự đã chọn, cho đổi trước xác nhận. Hiển thị bước tài nguyên T18 theo từng cặp target→explanation và voice locale (T14/system capability). Gói đã cài hiện sẵn, gói trùng chỉ tính một lần. Dung lượng lấy từ metadata thật; không có metadata thì ghi chưa xác định, không fake. Download phải có xác nhận rõ, mặc định không tải; “Bắt đầu học, tải sau” luôn có kể cả offline/no pack/no space/error. Không bắt chờ catalog hoặc download để vào Today. Tải tiếp qua installer đã có lifecycle; nếu không hỗ trợ background thì pause/recover khi foreground, không hứa nền.
- Xác nhận cuối lưu owner/profile/preferences/active ID và completion nguyên tử; retry không nhân đôi. Sau commit mới bắt đầu job tải đã chọn (lỗi tải không rollback profile). T19 không tự triển khai downloader. Nếu kill giữa setup, hydrate draft versioned nhỏ, validate registry và khôi phục bước; nếu kill sau commit nhưng trước job, hiển thị tài nguyên chưa tải ở Settings, không tự tải lại không rõ consent. Back giữ draft; exit app không xóa dữ liệu; discard draft có xác nhận nếu chỉnh sửa.
- Seed hiện tại có thể tạo sẵn profile en-US/vi: audit cơ chế phân biệt cài mới và nâng cấp trước migration. Chỉ reuse seed mới pristine khi đúng cặp, không xóa/đổi ID profile chứa dữ liệu. User cũ không bị ép onboarding, giữ active profile/locale/AI/goal hiện có, thêm entry “Thiết lập học tập” trong Settings để bổ sung tùy chọn. Không dùng DB rỗng làm bằng chứng duy nhất cài mới. Restore backup không trigger intro do thiếu trường mới; giữ data và chọn active hợp lệ theo BR-04.

### BR-03 — Quản lý nhiều hồ sơ

- Mỗi owner có N profile, chỉ một active tại một thời điểm. Đề xuất unique cặp canonical target (ngôn ngữ học theo registry, không coi đổi voice region là profile mới) + explanation; cùng cặp hiện có → chuyển/khôi phục, không tạo duplicate. Các trường goal/level/voice/locale học chỉnh được theo capability. Form Add chọn target và explanation riêng (explanation default primary); mọi cặp mới phải được registry hỗ trợ và target khác explanation; không cần đổi primary/uiLocale để tạo cặp khác cùng target. Form Edit hiển thị cặp hiện tại read-only và CTA “Thêm hồ sơ với cặp khác” mở Add với cặp điền sẵn; sửa goal/level/voice không đổi cặp. Đổi target hoặc explanation tạo/chuyển profile cặp khác; không đổi danh tính profile đã có học liệu, không dịch/gộp lại nghĩa hoặc reset SRS. Đổi ngôn ngữ chính chỉ đổi default tạo mới; profile cũ giữ giải nghĩa. Không hard delete hồ sơ P0. Archive giữ toàn bộ data/lịch; nếu active, chọn profile hợp lệ khác trước khi archive (cùng transaction); không archive profile hoạt động cuối nếu chưa có thay thế. Restore giữ ID và lịch; không tự chuyển active trừ thao tác rõ. Hồ sơ archive không hiện trong switcher mặc định hoặc scheduler active.
- Switch từ header Today và các tab cần thiết sau audit; Settings → Ngôn ngữ của tôi → thêm/chỉnh/khôi phục/chuyển. Chỉ gọi use case switch một lần khi tap khác active; nếu có dirty form/attempt chưa chốt/review session/recording thì dùng exit/confirm theo owner, không tự commit/rating hoặc mất nháp. Audio active dừng/release đúng T16 trước switch; capture cancel theo owner sau xác nhận, không tự resume. Session review giữ/chốt theo contract scheduler đang chạy. Failure pre-commit giữ active cũ và state học đã lưu; media đã stop không tự play lại.
- Sau guard và durable commit active ID, publish snapshot profile mới một lần; invalidate scoped queries/view models, close detail/route sai scope về tab root phù hợp, refresh tab đang thấy trước, lazy load tab còn lại; không reset toàn cây app/theme/locale trừ khi audit chứng minh cần. Chặn thao tác nhập/lưu/ôn mới trong transition, debounce hoặc serialize rapid switches; tap cùng profile là no-op. Nếu read/load mới lỗi, active ID vẫn là giá trị đã commit, hiện retry đúng profile, không render dữ liệu profile cũ như profile mới.

### BR-04 — Scope và bảo toàn

- Entry thao tác lấy `ownerId`, `languageProfileId` và target/explanation/locale tại thời điểm bắt đầu; truyền ID rõ vào use case/repo. Không đọc active ID lần nữa sau await để quyết định đích ghi. Repository kiểm scope/relations, kể cả query qua sense/occurrence/card/attempt/segment, không chỉ UI filter. Mọi mutation/callback dùng token/generation và contract revision; tác vụ foreground cũ bị cancel/invalidate khi switch. Nếu đã qua điểm commit nguyên tử, hoàn tất cho profile gốc đã capture, không navigate/publish vào profile mới; không tự retry cho profile mới. Resource download dùng pack identity độc lập profile; completion không tự lưu học liệu. UI cache/query key bao gồm scope; AI key theo input/locale/profile theo T05; no cross-profile cache nếu chứa user context.
- Today/Library/Vocabulary/Practice/Progress mặc định active profile; scheduler, due/new limit, logs, mistake, history, audio generation, Reader normalized forms/offset, import/deck đều scope tương ứng. Không yêu cầu denormalize profileId vào mọi bảng con nếu FK/join xác minh scope được. Backup chứa toàn bộ profile và học liệu, active ID hợp lệ; restore thay thế như F08, invalidate pending generations, media/Widget/privacy theo T16; không restore downloaded pack, model, AI cache hay secret. Active missing/archived: chọn deterministic non-archived compatible profile (thứ tự createdAt, ID), nếu không có thì màn thiết lập/recovery, không seed đè dữ liệu. Backup có profile target chưa hỗ trợ: giữ record và hiển thị không khả dụng, không migrate sang English hoặc xóa; cho export lại, không activate học khi capability thiếu.

### BR-05 — Localization

- Reuse i18n hiện tại và vi/en bundled; audit locale runtime, key/params/plural, fallback (canonical locale → language match phù hợp script → en) và hydration không flash sai đáng kể. Đổi UI locale sau xác nhận lưu thành công, cập nhật labels/navigation/accessibility/date/number/unit ngay, không remount mất draft hoặc thay target/explanation. Draft onboarding có preview locale trước commit, restore nếu discard.
- T16 projection `uiLocale` và native strings SwiftUI/Now Playing/Widget/Activity đồng bộ theo locale đã lưu, reload theo contract, không đổi privacy grant vì đổi UI. Permission/system-owned UI dùng localization native/OS phù hợp; không hứa ép OS đổi language tức thời. Không chuyển user/AI/dictionary text qua i18n; enum lưu ID ổn định. CI/check hiện có hoặc script nhỏ sau audit kiểm key/placeholder/plural theo engine, không ép đổi format.

## 3. UI/UX
### Bố cục

Giữ Minimal Learning Workspace, semantic theme/spacing/typography, C01/C02/C04/C05/C06/C07/C10/C15, icon family có sẵn. Không hardcode teal/hex. Mỗi intro một CTA chính, hình minh họa tĩnh nhẹ hoặc layout native, không video/animation nặng. Screen/route ID logic, map vào navigator thật.

```text
T19-S01 Introduction (2 page, một screen/pager)       T19-S02 Learning Setup
H  GStudy                      [Bỏ qua]             H  <  Thiết lập việc học
B  [Minh họa sách + Flashcard]                       B  Ngôn ngữ chính [Tiếng Việt v]
   Học từ điều bạn yêu thích                           Ngôn ngữ muốn học [Tìm kiếm]
   Đọc, lưu từ và ôn tập                               [✓ English] [✓ 中文] [ ... ]
   Trang 2: Học theo cách của bạn                      Tiếng Anh [Giải nghĩa: Tiếng Việt v]
                                                       [mục đích] [trình độ]
   Nghe, nói, tài nguyên offline                       Tiếng Trung [Giải nghĩa: Tiếng Việt v]
                                                       [mục đích] [trình độ]
F  ● ○     [Tiếp tục / Bắt đầu]                        Mục tiêu phút/ngày (tùy chọn)
                                                     F  [Tiếp tục · 2 ngôn ngữ]

T19-S03 Recommended Resources                        T19-S04 My Languages (Settings)
H  <  Chuẩn bị cho việc học                           H  <  Ngôn ngữ của tôi         [+]
B  Tiếng Anh                                         B  English · Đang học         [⋮]
   [ ] Từ điển Anh–Việt · dung lượng thật               Công việc · Trung cấp
   [ ] Giọng đọc tương thích                           中文 · Giao tiếp             [⋮]
   Tiếng Trung                                         [Thêm ngôn ngữ học]
   [ ] Từ điển ... / Chưa có gói                       [Hồ sơ đã lưu trữ]
   Tổng tải / dung lượng cài nếu biết                 F  (không bắt buộc CTA cố định)
F  [Tải đã chọn & bắt đầu]
   [Bắt đầu học, tải sau]

S01 Today / các tab chính cần switcher               T19-O01 Profile switcher (C10)
H  GStudy          [English v] [Settings]             H  Hồ sơ học tập                 [X]
B  dữ liệu thật của active profile                   B  [✓ English]   [中文]   ...
F  5 tab hiện có                                     F  [Quản lý / Thêm ngôn ngữ]
```

T19-S02 dùng lại section form cho add/edit nhưng chỉ hiển thị field phù hợp mode: Add có target + explanation, không có primary/UI picker; Edit có cặp read-only + CTA thêm cặp khác và preferences chỉnh được. Primary và UI locale có control riêng trong Settings; entry add từ S04/switcher, edit bằng profileId, back về caller, không chạy intro lại. My Languages/switcher và nhóm recommendation luôn hiện target → explanation để phân biệt hai profile cùng target khác explanation; selected/key theo profileId, không chỉ target. T19-S03 chỉ là resource recommendation, Settings mở T18/T14 thật, không màn tải thứ hai. S17 thêm nhóm Ngôn ngữ giao diện, Ngôn ngữ của tôi, Tài nguyên offline. S01 giữ dashboard F08 và 5 tab; chỉ thêm switcher/empty CTA hợp lý. Không hiện progress phút khi chưa đo được theo F08. Không dùng quốc kỳ làm định danh ngôn ngữ; autonym + tên bản địa hóa, font fallback kiểm tra trên thiết bị.

### Thao tác

| Control | Guard và kết quả |
|---|---|
| Bỏ qua / Tiếp tục intro | Đến S02 hoặc page kế; back không mất draft, swipe tùy chọn không là cách duy nhất |
| Chọn primary / locale | Validate registry, preview UI nếu hỗ trợ; cảnh báo target xung đột và yêu cầu sửa, không tự xóa profile đã cấu hình |
| Multi-select target / profile form | Setup giữ draft theo target gồm explanation explicit/default; Add kiểm cặp canonical, chọn cặp có sẵn mở lựa chọn chuyển/khôi phục theo BR-03; Edit không mutate cặp; không submit khi không có profile hợp lệ |
| Ngôn ngữ giải nghĩa | Chọn theo capability của target, cập nhật cặp/recommendation draft, bỏ lựa chọn resource cũ không còn phù hợp; không đổi primary/UI hoặc dữ liệu đã lưu; cặp sai báo inline, chặn tiếp tục |
| Tải đã chọn & bắt đầu | Chỉ gói thật/đã xác minh metadata, có xác nhận dung lượng; lưu hồ sơ trước, enqueue job sau; disable submit trùng |
| Bắt đầu học, tải sau | Luôn khả dụng khi form hợp lệ; không gọi network/AI/TTS |
| Switcher / Add / Edit / Archive / Restore | Scope guard, confirm dirty/destructive, lỗi retry, cập nhật UI sau commit; archive cuối có lý do disabled |
| Đổi UI locale | Persist rồi publish locale, giữ nội dung/form/profile; fallback locale hợp lệ |

### Trạng thái

Hydrate skeleton có nhãn, error/retry không mở DB rỗng giả. Setup validation inline, save pending giữ draft, restart khôi phục; catalog loading độc lập CTA bỏ qua; offline/cache stale/no match/no space/failed/download progress theo T18/T14, không fake phần trăm. Switcher chỉ show profile hoạt động, archive empty CTA; chuyển pending không lẫn list cũ; active profile data empty vẫn show zero thật, lỗi không show zero. Back/native gesture tuân dirty/session guard. Accessibility roles/selected/label, hit target theo profile, scroll/font lớn, reduced motion, keyboard không che CTA; UI-A01–10 áp dụng. TestID logic `onboarding.setup`, `profile.switch`, `profile.add`, `settings.uiLocale`, map theo conventions thật.

## 4. Dữ liệu và tích hợp

Reuse F08 LanguageProfile, AppSettings, ID/owner/revision/time/FK theo DATA_CONTRACT. Delta logic (tên source/migration chưa kiểm chứng):

| Owner | Field bổ sung/điều chỉnh |
|---|---|
| AppSettings | `primaryLanguage` BCP-47, `onboardingCompleted` bool, `onboardingDraft` nullable versioned bounded JSON hoặc store app-private hiện có; `activeLanguageProfileId` và `uiLocale` giữ nguyên contract |
| LanguageProfile | `goals` enum array không trùng, `level` enum default unknown, `dailyStudyMinutes` nullable preset, `archived` bool default false; giữ targetLanguage/explanationLanguage/locale/dailyReviewGoal/preferredVoice và ID |

Unique cặp như BR-03, index theo owner/active/list và query thật, không thêm index vô tội vạ; profile link cùng owner, relations qua FK/join, parameterized. Audit constraint single-row/seed/repository DI trước schema delta; migration additive tiếp theo registry, nếu rebuild constraint phải giữ ID/index/trigger và FK check. Backfill existing `primaryLanguage` từ active explanation (nếu hợp lệ), goals [], level unknown, minutes null, archive false, completion true cho nâng cấp. Cài mới default completion false với seed strategy BR-02. Backup export thêm durable preferences/profile collection, không draft/resource files, migrate backup cũ giữ ID/locale/goal, validate active reference và canonical pairs; restore rollback giữ byte media/DB. Không thay policy presentation privacy T16. Draft nhỏ giới hạn đề xuất 16 KiB, không chứa nội dung học/API key.

Use case logic: `ListLanguageProfiles`, `CreateOrRestoreProfile`, `CompleteOnboarding`, `SwitchLanguageProfile`, `UpdateLearningPreferences`, `ArchiveProfile`, `SetUiLocale`; reuse existing settings/repo, không tạo CRUD layer dư thừa. Profile session scope immutable per action; query theo ID/join, resource recommendation đọc pair + capability không đọc toàn học liệu. T18 sở hữu pack/catalog và download; T17 sở hữu import/deck; F01–F08/T14–T16 sở hữu học liệu/media/SRS/projection; delta chỉ đổi routing/scope/capability. Không network trong transaction.

## 5. Thiết kế kỹ thuật
### Component và state

Root composition hydrate một lần, active profile state owner hiện có; selector nhỏ chỉ subscribe ID/locale/capability cần thiết. Screen-local VM/hook điều phối setup draft (mỗi target giữ explanation + cờ explicit/default), per-profile preference section, resource section; tách component theo responsibility, không ép shared khi chỉ giống layout. Switcher dùng C10/C04 + shared active selector; MyLanguages VM chỉ gọi use case, không trực tiếp SQL. Repository/processor resolver và pure locale/capability mapping có test riêng. Native projection/locale bridge dùng T16 owner, không duplicate scheduler hoặc business rules Swift. Stable route params ID, scope guard ở destination; không tạo navigator/DI container mới cho mỗi hồ sơ. Nếu root hiện phụ thuộc seed singleton, thay wiring tối thiểu, không mass rewrite screen không liên quan.

### Lifecycle và chất lượng

**Performance-first gate P0.** Trước code đo baseline release (không Metro/debug/remote debugger), cùng fixture, cùng device/OS/build config và điều kiện thermal/network; ít nhất một Android tầm thấp/trung và một iPhone thật thuộc support matrix (khả dụng nào ghi rõ, thiếu thiết bị NOT RUN). Đo cold start process terminated, warm start, tab switch, Reader open + selection, list search/scroll, SRS rating, switch profile, DB query count/duration, peak/steady RSS/native heap, dropped frames/frame-time, JS stalls và installed storage. Dùng profiler/công cụ native có sẵn; không thêm telemetry gửi dữ liệu học. 20 lần cho latency, warm-up riêng, báo median/p95, frame count, baseline/after/raw sanitized traces; memory sample sau ổn định và sau 20 switches, 3 vòng; không so Debug vs Release.

Fixture đề xuất để chốt sau T19.01: một profile 10k vocabulary/20k senses/cards/50k logs/100 bài, Reader 30k UTF-16; đa profile 3 hồ sơ cùng tải, 1 hồ sơ rỗng; có cache audio fixture nhưng không inference khi đo switch/boot. Index và query plan `EXPLAIN QUERY PLAN` trên workload thật, ưu tiên profile prefix, pagination/virtualized lists, query aggregate thay fetch all, tránh N+1. Không eagerly load toàn bộ profile, dictionary, audio, histories, model hay catalog trong boot; chỉ hydrate settings + active profile + registry/locale nhỏ; lazy tab, resource fetch sau interactive. Không remount 5 tabs theo mỗi state minor; không lưu toàn dataset trong global store; release listener/cache/handle theo lifecycle, bounded cache. No AI/HTTP/TTS inference khi switch/locale/onboarding skip. Profile switch không quét dữ liệu inactive. Đo restore riêng, không nới giới hạn để pass.

Ngưỡng đề xuất để chủ dự án duyệt sau baseline: p95 cold/warm start, tab/Reader/search/rating single-profile không tăng >10% so baseline trên cùng device; nếu baseline quá nhỏ/noisy báo absolute delta và lặp, không kết luận bằng một run. p95 switch profile đến UI tương tác với query đầu tiên ≤300 ms ở warm DB (đo riêng cold, không fake ready); peak RSS luồng học single-profile tăng ≤10% so baseline, steady RSS sau 20 switches không tăng liên tục và trong +10% so first stabilized run; dropped-frame ratio không tăng >2 điểm phần trăm ở cùng scroll/flip fixture, không có JS long task >100 ms mới do hydrate/switch trên trace. Đây là **ngân sách đề xuất, chưa benchmark**, không claim SLA; T19.01 chốt workload/threshold với owner trước nghiệm thu và ghi status, không tự hạ gate để pass. Thiếu native gate không DONE; regression vượt budget → profile trace, fix hoặc giữ capability off/waiver rõ. Performance T18/T17 có gate riêng không buộc tải khi khởi động.

Audit và baseline tiếp tục song song implementation an toàn: thiếu thiết bị hoặc benchmark không chặn code; dependency nghiệm thu/release và native QA vẫn giữ. Thứ tự subtask có thể điều chỉnh khi nhánh độc lập, ghi lý do và không đánh dấu gate đạt khi thiếu bằng chứng.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T19.01 | Audit read-only source/schema/seed/DI/locale/caller/scheduler/media/backup, capability matrix, baseline và đề xuất rollout | none | AC-01, AC-18 |
| T19.02 | Profile delta, migration/backfill/backup scope, registry và use cases; chưa đổi UI flow mặc định | T19.01 | AC-02, AC-03, AC-04, AC-05 |
| T19.03 | Active scope wiring, caller guard/queries/session/Widget/deep link, regression owner | T19.02 | AC-06, AC-07, AC-08, AC-09, AC-10 |
| T19.04 | Switcher/My Languages/Settings + locale vi/en toàn app/native | T19.02,T19.03 | AC-04, AC-05, AC-06, AC-11, AC-12 |
| T19.05 | Multi-profile Foundation Ready: scoped profile, offline, native performance và contract cho T18/T17; target thứ hai chưa bật | T19.04 | AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-12, AC-16 |
| T19.06 | Intro và Learning Setup draft/commit, fresh install vs upgrade, resource recommendation stub typed unavailable | T19.05 | AC-02, AC-03, AC-11, AC-13, AC-14 |
| T19.07 | Recommended Resources wiring T18.06 và T14 capability nếu có, CTA skip và job boundary; không đợi import | T19.06 | AC-14, AC-17 |
| T19.08 | Gate B onboarding full flow, regression T17/T18 nếu active, backup/native UI/perf | T19.07 | AC-02, AC-08, AC-09, AC-10, AC-11, AC-12, AC-13, AC-14, AC-16, AC-17 |
| T19.09 | Activation ngôn ngữ thứ hai sau capability và native QA riêng | T19.05 | AC-15 |

Foundation Ready xác minh scope với fixture hai profile/target giả lập, kể cả target disabled, không expose capability giả; AC-10 tại T19.03/.05 kiểm English và capability-unavailable bằng fixture, native target thứ hai thuộc AC-15/T19.09. Chỉ bật target thứ hai sau T19.09; khi chưa đạt không claim hỗ trợ, onboarding chỉ cho chọn target thật. AC-13/17 kiểm multi-target bằng fixture disabled/giả lập, production onboarding dùng các target đã đạt gate. Cross-slice: T18/T17 bắt đầu integration sau T19.05, T19.06 có thể làm song song; T19.07 đợi T18.06 hoặc capability unavailable được owner duyệt (không nút giả). Không đợi T19 parent DONE để làm T18; không gọi T19.05 hoàn tất toàn onboarding.

## 7. Nghiệm thu và kiểm thử

Theo Engineering 2.3/6.2 và UI-A. Screen tests trong `src/presentation/screens/<screen-name>/__test__/` (map source thật), test Today/Library/Vocabulary/Reader/Review/Settings riêng tại owner; shared selector/registry/i18n/repo tests cạnh owner, integration DB/file fixture temp, E2E app-wide theo harness hiện có. Kiểm tra discovery, mock boundary native/AI/storage/clock, không mock logic đang test. Lint/typecheck/Jest/format/diff/checker theo manifest; native release trên thiết bị, ghi status thực. Không sử dụng dữ liệu người dùng/key thật.

- AC-01 — Audit nêu vị trí single-profile/hardcode language, schema/seed/restore/locale/caller, source evidence, capability matrix và baseline/perf plan trong quá trình implementation. Kiểm thử: review report đối chiếu file/lệnh thật, chưa có source ghi NOT RUN, không tự chốt API.
- AC-02 — Fresh setup/upgrade giữ đúng ID, không bắt user cũ onboard lại, retry không duplicate. Kiểm thử: fixture seed mới → chọn 2 target → commit/restart; fixture cũ có material/card/log → migrate → assert ID/số liệu/settings; inject failure rollback và FK check.
- AC-03 — Backup round-trip nhiều profile, backup cũ upgrade, active invalid fallback, unsupported target giữ dữ liệu, không export draft/resource/secret. Kiểm thử: F08 backup with media, corruption/rollback/cancel, restore success/failure, compare IDs/bytes, T16 privacy gate.
- AC-04 — Thêm/chỉnh/archive/restore hồ sơ, cặp duplicate reuse và last active guard. Kiểm thử: S04 thêm → chọn cặp cũ → hiện reuse; edit goal; archive active có profile khác → restart; archive cuối disabled, restore giữ lịch.
- AC-05 — Primary/UI/explanation/target không coupling; đổi target/explanation cặp mới không sửa dữ liệu cũ. Kiểm thử: đổi primary/UI trong Settings không đổi explanation của profile đã lưu; giữ primary=vi/UI=vi, từ S04 Add chọn target en + explanation khác vi được registry fixture hỗ trợ → lưu profile mới → restart → hai profile en hiện rõ cặp và giữ ID riêng; primary/UI và sense/card/locale của profile en→vi không đổi. Edit chỉ đổi preferences; CTA thêm cặp khác không mutate profile gốc; cặp đã có reuse/restore, cặp unsupported hoặc target=explanation bị chặn.
- AC-06 — Switch nhanh và restart hiển thị đúng Today/Library/Vocabulary/Practice/Progress active. Kiểm thử: 2 fixture profile cùng chữ khác nghĩa/bài/card/due → tap switcher → assert list/count từng tab, rapid tap A/B/A, load fail retry, restart giữ active; không flash data sai profile.
- AC-07 — Scoped query/mutation/identity chống cross-profile ID và join. Kiểm thử: repo temp DB với cùng term/card types, attempt/occurrence khác profile, try relation sai scope → reject không mutation; source/card/due cap độc lập, EXPLAIN query plans.
- AC-08 — Switch khi draft/AI/inference/review/record/media cũ đang chạy không ghi vào profile mới hoặc auto play/rate. Kiểm thử: entry Reader/Review/record thật + fake delayed callback; cancel confirm giữ profile, confirm → stop/guard → switch; callback late chỉ drop hoặc commit gốc đã capture theo owner, không navigate; native T16 lock playback regression.
- AC-09 — Widget/deep link/projection cập nhật đúng profile/locale, stale link safe fallback, privacy không mở lại. Kiểm thử: fixture A → switch B → late publisher A → reject; tap old link → fallback theo T16, no autoplay; iPhone widget/Activity reload best effort, safe default.
- AC-10 — Reader/AI/voice/practice chọn đúng language capability; unsupported không fallback English giả; dữ liệu en hiện tại không đổi. Kiểm thử: processor fixture Unicode/offset, repeated word, non-space language theo target được duyệt, T05 input/cache keys, T14 unavailable voice/old cache playback, F05/F06 scoring; native gate mỗi target bật.
- AC-11 — UI locale vi/en đổi live, restart giữ, key/params/plural và error/a11y đầy đủ; nội dung học không đổi. Kiểm thử: locale switch trong form có draft → assert labels/tab/date/error/native strings phù hợp, draft/target/sense không đổi; checker missing key/placeholder fixture; font lớn/RTL nếu locale RTL được bật (P0 không RTL).
- AC-12 — Quản lý/switcher UI đầy đủ loading/empty/error/archive, theme, back, touch targets, reduced motion. Kiểm thử: screen flow từ Today/Settings, đổi theme, font 1.5–2.0, native light/dark và keyboard, UI-A áp dụng.
- AC-13 — Intro skip/next/back, chọn nhiều target cùng mục đích riêng, validation, resume draft, submit once. Kiểm thử: fresh install → bỏ intro → vẫn ở Setup, chưa chọn target thì không thể vào Today → chọn A/B, chỉnh explanation/goal riêng → kill/relaunch giữ cặp và cờ explicit/default → tiếp tục → bỏ tải → commit một lần vào Today. Đổi primary cập nhật explanation chưa chọn riêng, giữ explanation explicit; cặp conflict báo lỗi và chặn tiếp tục, không tự xóa target; cancel/save fail giữ draft. Fixture nâng cấp/restore vào luồng cũ, không ép setup lại.
- AC-14 — Offline/no pack/no space/catalog lỗi không chặn setup; resource recommendation không tải tự động. Kiểm thử: first launch offline → skip resource → Today → manual học; fake catalog delay/error/empty, click skip ngay, không network/inference khi vào Today; retry đúng scope.
- AC-15 — Capability gate từng ngôn ngữ, không enable giả và 2 hồ sơ có thể học song song khi 2 target đủ support. Kiểm thử: registry fixture unsupported disabled; native flow hai target đã duyệt đọc/lưu/ôn/switch/restore, thiếu capability ghi rõ và không release claim full support.
- AC-16 — Đo baseline/after theo mục 5, đạt budget đã duyệt hoặc giữ rollout off. Kiểm thử: release device fixture 1/3 profile, p95/median/memory/frames/storage/query counts, 20 switches + Reader/list/Review regression; report raw aggregate và trace không chứa data, không dùng mock để kết luận native.
- AC-17 — Tài nguyên đề xuất đúng hướng, dedupe pack, size thật, xác nhận download sau commit, retry không nhân đôi. Kiểm thử: chọn primary vi + 2 target → catalog fixture direct/no match → size sum unique → confirm/skip → profile lưu → installer fake job đúng ID; kill/restart no silent download, T14 locale unsupported ẩn CTA.

- AC-18 — Audit và baseline trước implementation: source/capability matrix, workload, release devices và baseline của luồng hiện hành, đề xuất budget cho owner; không yêu cầu after. Kiểm thử: review aggregate/trace đã khử dữ liệu và điều kiện đo; thiếu thiết bị ghi NOT RUN.

## 8. Quyết định và giới hạn

Delta v0.2.1: cho phép implementation an toàn song song audit/baseline; giữ nghiệm thu và gate release, không tự cấp PASS.


Delta v0.2.0: tách AC-18 baseline trước code khỏi AC-16 after; T19.05 là Foundation Ready, T19.09/AC-15 là activation ngôn ngữ thứ hai độc lập, không bật trước capability/native QA. Giữ identity, explanation và onboarding v0.1.1.

Delta v0.1.1 sau review: giữ luồng chi tiết BR-02 — intro và tải tài nguyên có thể bỏ qua, Learning Setup tối thiểu bắt buộc cho cài mới khi Phase B kích hoạt; nâng cấp/restore không bị ép setup lại. Bổ sung picker explanation cho từng draft/Add, Edit giữ cặp read-only và mở Add khi cần cặp khác; đồng bộ UI/state/AC-05/AC-13. Đây là sửa đặc tả, chưa phê duyệt implementation.

Đã thống nhất hướng đa profile P0, UI locale ăn theo primary mặc định, local-first và hiệu năng. Chi tiết đề xuất cần review trước code: canonical identity cặp target/explanation, đổi explanation qua profile mới, locale fallback en, goal presets/null, migration seed phân biệt cài mới/nâng cấp, active fallback deterministic, ngân sách perf/fixture. Không tự đổi contract F08 nếu owner chưa duyệt. Khi Phase A qua gate, delta multi-profile/scope thay giả định một hồ sơ và locale mặc định F08/FOUNDATION/PROJECT cho slice đã kích hoạt; Phase B mới thay flow khởi động cài mới; user cũ giữ legacy. Project ban đầu English-first, chưa chốt ngôn ngữ thứ hai hoặc chất lượng processor; activation riêng theo capability/QA. Không cấp số migration, không thêm package, không sửa native signing. Audit snapshot d80d0ae ghi ở status đã quan sát English processor và schema/source liên quan; locale runtime đầy đủ, khả năng đa target và benchmark vẫn UNVERIFIED; T19.01 read-only là bước đầu, không coi hồ sơ logic là code đã có đầy đủ. Rollback: disable feature gate theo slice, không drop profile đã phát sinh hoặc rewrite data; nếu app cũ không hiểu multi-profile, giữ version mới ở safe read/switch mode và không downgrade DB phá hủy, rollback strategy xác minh trước rollout. Status/approval ở IMPLEMENTATION_STATUS.
