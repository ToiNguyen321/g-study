# T15 — Smart Flashcards & Spaced Repetition

> Dự án: GStudy | MVP 1 | React Native CLI + TypeScript  
> Trạng thái: Triển khai một phần, chờ nghiệm thu native | Ưu tiên: High / P0 cho luồng học chính
> Phiên bản: 1.1 — 03/12/2026 | Ngôn ngữ tài liệu: Tiếng Việt

## 0. Hướng dẫn đọc và nguyên tắc ưu tiên

Tài liệu hợp nhất toàn bộ thiết kế T15, thay thế các phương án Flashcard và animation trước đó. Dùng trực tiếp cho Codex trên base project GStudy đã có. Không khởi tạo dự án mới.

**Các quyết định bắt buộc:**

1. Quick Review mặc định: bốn nút Again / Hard / Good / Easy luôn xuất hiện và sử dụng được ngay trên mặt câu hỏi. Không bắt buộc Show Answer, nhập đáp án hoặc nghe audio mới được đánh giá.
2. Học riêng các từ đã đánh dấu trong từng Reader ngay từ Reader S04 (và preview/chi tiết nếu đã có). Không bắt buộc tạo Deck thủ công; tuyệt đối không trộn từ bài khác vào phiên Reader.
3. Có Daily Review theo FSRS và Free Practice theo nhu cầu; Free Practice không cập nhật FSRS. Phân biệt rõ trên UI.
4. Animation tạo cảm giác lật thẻ vật lý: lật 3D, thẻ cũ trượt ra, thẻ mới nổi lên, phản hồi khi nhấn, thanh tiến độ, hiệu ứng hoàn thành. **Không dùng tốc độ, lực, khoảng cách hoặc hướng vuốt của người dùng để suy luận rating. MVP không có gesture đánh giá bằng vuốt.** Bốn nút là nguồn duy nhất của rating.
5. Dùng Vocabulary, Reader, database, theme, navigation và Audio Player hiện tại. T14 cung cấp audio offline ở 1.0x; đổi playback rate không tổng hợp lại audio.
6. Không backend, đăng nhập, cloud TTS, API key, yêu cầu AI hoặc Internet để ôn tập. Model audio có thể cần tải lần đầu theo T14.

Trước khi sửa code, Codex đọc AGENTS.md (nếu có), tài liệu T00–T12, T14 và các task khác thực sự có trong repo, package.json/lockfile, navigation, theme, Reader, Vocabulary, audio service, database/migrations, learning history. Nếu tên module/entity/route ở đây khác với repo, ánh xạ vào conventions sẵn có; không tạo hệ thống song song. Đã đối chiếu bộ tài liệu 01–08, F01–F08 và IMPLEMENTATION_STATUS ngày 02/12/2026 do chủ dự án cung cấp; chưa kiểm tra source code thực tế và bộ ui/README.md, ui/01-theme.md đến ui/05-ui-qa.md. Các wireframe là đặc tả bố cục, không phải screenshot hoặc theme mới.


### 0.1. Baseline đã đối chiếu và phạm vi thay đổi được duyệt

T15 là **nâng cấp F07/T11**, không phải feature Flashcard xây mới. Tài liệu này là đặc tả bổ sung đặt tại `app-docs/features/T15_Smart_Flashcards.md` (cùng vị trí T14 trong backlog). Các tài liệu gốc vẫn là chuẩn cho phần không bị T15 thay đổi. Không đánh dấu task cũ hoàn thành chỉ vì có đặc tả mới.

| Nguồn nội bộ | Hiện trạng được ghi nhận | Quyết định T15 |
|---|---|---|
| [F07](F07-review.md), [03](../03-data.md), IMPLEMENTATION_STATUS §T11 | `ReviewCard`, `ReviewLog`, SRS đơn giản, S13, migration 13; nút rating khóa trước reveal | Mở rating ngay ở Quick; nâng cấp scheduler và session trên cùng card/log, bảo toàn ID và lịch sử |
| [F03](F03-vocabulary.md), [F02](F02-reader.md) | `Vocabulary`, `VocabularySense`, `VocabularyOccurrence` có range và contentVersion; tự lưu highlight đã có (migration 15) | Lọc theo occurrence hiện hành, không thêm bảng ReaderVocabularyLink hoặc hệ thống bookmark |
| [04](../04-ux.md), IMPLEMENTATION_STATUS §T12 | 5 tab Home/Library/Vocabulary/Practice/Progress, Settings trong stack | Giữ nguyên 5 tab, route Review/S13, mở từ Vocabulary, Home và Reader; không tạo tab Flashcard riêng |
| IMPLEMENTATION_STATUS §Unistyles, §T00, §T11 | RN 0.88.1, React 19.3, TS 6.0.3, Yarn 4.3.1, OP-SQLite 19.0.4, Reanimated 4.8.0, Worklets 0.14.1, Gesture Handler 3.5.1, Unistyles 3.9.0, CocoaPods | Xác minh lại manifest/lockfile; dùng dependency sẵn có và custom UI; không thêm bộ theme/UI khác |
| [03](../03-data.md), [F08](F08-settings.md) | UTC ISO, UUID, owner scope, revision, soft delete, log bất biến; backup đọc schema 14–16 theo 03 | Migration kế tiếp sau schema thực tế (dự kiến 17 nếu 16 là mới nhất); nâng backup/restore, không sửa migration cũ |
| [07](../07-backlog.md) | T14 đã có trong backlog; FSRS trước đây P1/tương lai | T15 đưa FSRS vào phạm vi P0 như thiết kế mới; phải có spike và báo blocker nếu không tương thích, không reset lịch hoặc giả thuật toán |

Quyết định mới cần ghi ADR: cách chuyển lịch SRS cũ sang FSRS (§9.3), giữ một mục tiêu ôn/ngày hiện có thay vì tự thêm hai giới hạn, và Undo bằng sự kiện bù bất biến. Đây là lựa chọn tích hợp của bản 1.1. T13 vẫn có nghiệm thu còn thiếu; theo báo cáo gần nhất 132/138 ca Jest đạt, sáu lỗi baseline đã tồn tại trước thay đổi auto-save. Không coi snapshot này là kết quả kiểm thử hiện tại.

## 1. Mục tiêu và phạm vi

### 1.1 User stories

- Là người học tiếng Anh, tôi muốn ôn từ bằng cách tự nhớ nghĩa và đánh giá ngay để không phải lật mỗi thẻ khi đã nhớ.
- Tôi muốn học toàn bộ những từ đã đánh dấu trong một bài Reader, sau đó quay lại đọc đúng vị trí cũ mà không mất tiến độ.
- Tôi muốn biết hôm nay có bao nhiêu thẻ đến hạn và được nhắc ôn theo lịch phù hợp với trí nhớ của mình.
- Tôi muốn nhớ cả nghĩa, cách viết, âm thanh và ngữ cảnh sử dụng từ; mỗi kỹ năng có tiến độ độc lập.
- Tôi muốn giao diện sinh động, dễ hiểu, thao tác bằng một tay, sử dụng hoàn toàn local kể cả khi không có Internet.

### 1.2 Phương pháp học

| Phương pháp | Áp dụng |
|---|---|
| Active Recall | Tự nhớ đáp án trước khi lật hoặc chọn rating. Không tự hiện nghĩa. |
| Spaced Repetition | Scheduler tính lịch ôn riêng cho từng thẻ từ các lượt review đã lưu. |
| FSRS | Adapter sử dụng thuật toán có sẵn, không tự chế công thức interval. |
| Bidirectional Recall | Nhìn tiếng Anh nhớ nghĩa và nhìn nghĩa nhớ từ tiếng Anh; lịch độc lập. |
| Listening Recall | Nghe từ, nhớ từ hoặc viết lại, không hiển thị chữ trước đáp án. |
| Contextual / Cloze | Khuyết từ trong câu ví dụ gốc; giữ đúng nghĩa và ngữ cảnh. |

### 1.3 Phạm vi theo ưu tiên

| Mức | Hạng mục |
|---|---|
| P0 — bắt buộc MVP | SRS adapter + persistence; tạo thẻ từ Vocabulary; học theo Reader; Daily Review; Free Practice; EN→VI, VI→EN; Quick/Verified; bốn rating; Undo; requeue; phiên học có thể tiếp tục; dashboard/deck nguồn; kết quả; 3D flip, card transition, press, progress, Reduce Motion; migration và QA. |
| P1 — mở rộng trong T15 sau khi P0 ổn định | Listening với T14, Cloze, custom deck, thống kê nâng cao, haptic, audio visualizer, celebration, Study Experience settings. |
| P2 — task sau / không triển khai mặc định | Local notification, tối ưu tham số FSRS theo lịch sử lớn, ngôn ngữ khác, gamification nâng cao. Gesture rating không thuộc MVP, chỉ xem xét nếu có yêu cầu riêng. |

Ngoài phạm vi: AI dịch/định nghĩa mới, tự suy đoán nghĩa, sinh ví dụ tự động bắt buộc, chấm phát âm, voice cloning, đồng bộ cloud, chia sẻ deck online, xây dựng một trình phát audio mới, ép tải model để học thẻ chữ. Không đổi công nghệ DB hoặc UI framework.

### 1.4 Liên kết module

| Module hiện có | Trách nhiệm T15 | Giữ nguyên |
|---|---|---|
| Reader / Reader Detail | Entry học riêng, đếm từ, quay lại đúng vị trí | Nội dung, bookmark, selection, tiến độ đọc |
| Vocabulary | Nguồn từ, nghĩa, IPA, từ loại, ví dụ, sense ID | CRUD, ghi chú, dữ liệu gốc |
| T14 TTSService / AudioCache | Audio từ/câu theo yêu cầu, tái sử dụng cache | Tốc độ tổng hợp 1.0x, model lifecycle |
| Audio Player | Phát/dừng, tốc độ, audio focus, callback | Không thêm player độc lập |
| Theme / Settings | Component, semantic rating tokens, motion tokens | Light/dark, typography, i18n, conventions |
| Local DB / Repository | Card, review log, session, deck links | Migration và công nghệ lưu trữ hiện có |

## 2. Kiến trúc và kiểm tra khả thi

```text
Reader / Vocabulary / Flashcards dashboard
                |  sourceId + session options
                v
        FlashcardSessionService
          |        |         |
     SourceQuery  Queue    ReviewService
          |        |         |
     Vocabulary   Session  SchedulerAdapter (FSRS)
     Reader links  Repo      Card + ReviewLog Repo
                \   |    /
                 Local DB
                     |
       FlashcardStudyScreen + Motion components
                     |
         T14 TTSService + Existing Audio Player
```

UI không gọi trực tiếp scheduler library hoặc DB; không ghi rating trong animation worklet/callback; domain service chịu trách nhiệm commit. Animation chỉ phản ánh kết quả đã commit.

### 2.1 Spike bắt buộc: Go/No-Go

- Kiểm kê quan hệ Reader → Vocabulary, sense/meaning identity, dữ liệu đánh dấu, soft delete, audio player và phiên học hiện có. Lập mapping thực tế trước khi migration.
- Thử `ts-fsrs` trong RN/TypeScript/Hermes/Metro với native debug và release build; offline tạo thẻ, preview bốn rating, review và đọc lại state từ DB sau restart.
- Tài liệu upstream hiện mô tả v6 yêu cầu Node.js >= 24 và API mới; không suy ra RN tương thích từ việc thư viện viết TypeScript. Kiểm tra exports, Date, Intl, Node-only dependencies, bundler và version thực tế. Không cài thêm optimizer/WASM chỉ để tính lịch cơ bản.
- Pin package version, FSRS model version và config version riêng; không tự nâng RN, Hermes, minSDK. Nếu v6 không chạy, khảo sát phiên bản tương thích đã kiểm thử, báo rõ lựa chọn; nếu chưa có adapter FSRS hoạt động thì báo blocker, không giả lập lịch với ngày hardcode.
- Kiểm tra animation engine đang có. Ưu tiên React Native Reanimated + Gesture Handler nếu đã cài/tương thích; với MVP chỉ cần tap và press, không bắt buộc thêm gesture library. Có thể dùng Animated native driver nếu đáp ứng 3D flip và transition. Không nâng dependencies ngoài phạm vi.
- Thử T14 playback local: play word, đổi tốc độ, stop khi chuyển card; nếu T14 chưa sẵn sàng, P0 thẻ chữ vẫn hoạt động, P1 audio hiển thị trạng thái không khả dụng.

## 3. Quy tắc dữ liệu nguồn và tạo thẻ

### BR-T15-001 — Vocabulary là nguồn duy nhất

- Flashcard tham chiếu Vocabulary ID/sense ID, không copy nghĩa, IPA, từ loại, audio sang bảng card để tránh lệch dữ liệu. Có thể lưu snapshot tối thiểu cho lịch sử phiên học nếu thực sự cần và đánh dấu rõ revision.
- Một từ có nhiều nghĩa khác nhau không tự gộp theo chữ viết. Ví dụ `bank` (ngân hàng) và `bank` (bờ sông) là hai sense độc lập.
- Nếu cùng sense xuất hiện ở nhiều Reader, dùng chung card của cùng loại; mỗi link Reader vẫn có occurrence/context riêng. Không merge dữ liệu cũ chỉ vì lower-case spelling giống nhau.
- Dùng identity vocabularyId + senseId (nếu schema có) + cardType; Cloze thêm contextId/revision identity vì kiểm tra một câu cụ thể. Unique constraint tương ứng; idempotent khi bookmark lại hoặc migration chạy lại.
- Nếu Reader đánh dấu cùng từ ba lần trong cùng nghĩa, đếm một từ trong Reader; giữ nhiều occurrence nếu Reader cần highlight.
- Không bắt buộc IPA, audio, POS, example để học EN→VI/VI→EN. Bắt buộc có từ và nghĩa hợp lệ. Thiếu nghĩa đưa vào nhóm “Cần bổ sung”, mở Vocabulary editor; không tự tạo answer giả. Cloze chỉ khi có câu và span xác định; Listening chỉ khi đủ điều kiện audio.

### BR-T15-002 — Đồng bộ bookmark và vòng đời

- Tạo/ensure card idempotent khi lưu Vocabulary hợp lệ, hoặc khi lần đầu mở T15/migration; không tạo một bản card riêng cho mỗi Reader/deck.
- Tô màu và lưu từ đã được triển khai qua F03/migration 15; tái sử dụng đúng use case, `autoSaveHighlightedVocabulary` và transaction hiện có. T15 không tự bật lại tùy chọn đã tắt.
- Bỏ annotation tô màu không mặc nhiên xóa Vocabulary hoặc VocabularyOccurrence đã lưu độc lập. Chỉ thao tác rõ ràng “Bỏ từ khỏi bài này” mới được gỡ occurrence theo quy ước soft delete của repository; nếu chưa có thao tác đó thì giữ nguyên hành vi cũ. Không xóa lịch chung. Archive Vocabulary tạm ngưng card; restore giữ nguyên lịch.
- Archive/xóa mềm Material không xóa lịch ôn toàn cục hoặc ngữ cảnh lịch sử; Reader đang hoạt động chỉ lấy occurrence đúng `materialId` + `contentVersion` hiện hành. Không tự remap offset hoặc đưa occurrence cũ vào Reader mới. Lịch sử vẫn xem được theo F01/F03/F07.
- Chỉnh IPA, ví dụ hoặc typo không tự reset lịch. Nếu đổi nghĩa thực sự, tạo sense mới hoặc dùng thao tác reset có xác nhận; giữ log cũ, không âm thầm trộn lịch giữa nghĩa khác.
- Với phiên đang mở, source membership và content revision được kiểm tra khi resume và trước commit; card/link không còn hợp lệ được loại khỏi lượt còn lại, hiện lý do, không tạo review log giả.

### BR-T15-003 — Deck nguồn tự động

Reader là virtual deck, lọc trực tiếp qua `VocabularyOccurrence.materialId`/`contentVersion` và `senseId`; không lưu bản sao danh sách nếu repo đã có link. Custom deck (P1) chỉ thêm membership; All Vocabulary lấy tất cả card hợp lệ, dedupe theo card ID. Daily Review toàn app cũng phải dedupe.

Ví dụ Reader A có 24 từ, Reader B có 16 từ; 5 sense chung. Recognition có 35 card duy nhất toàn app, không phải 40. Khi học A, card chung được cập nhật lịch (nếu SRS); B phản ánh lịch mới nhưng không mất câu ví dụ của B. Free Practice A không đổi lịch B.

**Quy tắc truy vấn bắt buộc:** scope theo ownerId và languageProfileId; material hoạt động, occurrence chưa xóa và đúng version; Vocabulary hoạt động, sense có nghĩa và thuộc đúng vocabulary. Nếu occurrence chưa có senseId và Vocabulary chỉ có một sense hợp lệ, cho phép dùng sense duy nhất; nếu có nhiều sense thì đưa vào nhóm cần chọn nghĩa, không tự gắn tất cả. Khi bổ sung nghĩa cho từ chưa có nghĩa, thẻ EN→VI hiện có hoặc mới tạo xuất hiện đúng bài theo F03-A6. Chọn context theo orderIndex, startOffset, occurrence ID; không lấy ví dụ Reader khác thay ngữ cảnh nguồn. Query theo source trước khi tính due/limit. Tách số từ (distinct vocabularyId), số nghĩa (distinct senseId) và số thẻ (distinct cardId); Reader ví dụ trong wireframe giả định mỗi từ một nghĩa.

## 4. Luồng học và cấu hình phiên

```text
Reader S04 / Luyện tập --> Study this reader --> Study setup
Flashcards dashboard --> Daily review / By Reader / Custom deck --> Study setup
                                |
                  Build eligible card queue
                                |
          Front (rating enabled in Quick Review)
                | tap / Show answer (optional)
                v
          Back (answer + context + audio)
                | explicit rating button
                v
         Commit review OR practice event
                | success
                v
        Exit animation -> New card front
                | queue exhausted / user finish
                v
         Session result -> Reader / Dashboard
```

### 4.1 Ba trục cấu hình độc lập

| Trục | Giá trị | Mặc định |
|---|---|---|
| Source | all / reader / deck | Theo entry point; Reader phải có materialId |
| Study mode | scheduled / practice | Daily = scheduled; Reader = practice |
| Reveal policy | quick / verified | Quick ở cả hai mode |
| Card type | recognition / production / listening / context | Recognition |
| Filter | all / due / new / difficult / due_and_new | Reader practice = all; Daily = due_and_new |
| Order | due order / source order / shuffled | Reader practice = source order; Daily = due order |
| Limit | 5 / 10 / 20 / All (số card duy nhất) | Reader practice = All; Daily theo budget |

**Scheduled vs Practice:** scheduled chỉ chọn thẻ đã đến hạn hoặc chưa từng học. Không đưa thẻ chưa đến hạn vào SRS chỉ vì người dùng chọn All. Trong scheduled, UI dùng filter “Due & new”, “Due”, “New”, “Difficult due” (khó và đến hạn), không có “All saved words” theo nghĩa ôn sớm. Muốn học toàn bộ Reader gồm thẻ chưa đến hạn, chuyển Free Practice. Free Practice cho phép mọi filter và mọi thẻ hợp lệ, không ghi đè dueAt, scheduler state hay số lượt review SRS.

### 4.2 Luồng vào nhanh và resume

- Reader S04: một CTA Study this reader mở sheet với source cố định, mặc định All saved words / Free Practice / EN→VI / Quick. Không yêu cầu tự tạo deck, đổi mode hoặc nhập cài đặt mỗi lần; một lần nhấn Start để bắt đầu.
- Daily Review: mở cấu hình rút gọn hoặc bắt đầu theo mặc định đã lưu, không ép chọn Reader; hiện rõ “Tất cả từ đến hạn”.
- Nếu có phiên đang dở, hiện Continue session với source, tiến độ và mode. Chỉ một session active/paused có thể ghi rating tại một thời điểm trong MVP. Người dùng có thể Resume hoặc End session rồi Start new (xác nhận nếu còn thẻ). Kết thúc giữ các lượt đã commit, không đánh dấu thẻ chưa học.
- Trước khi rời Reader lưu anchor/scroll position bằng cơ chế hiện có; khi học xong hoặc back trả về đúng route và anchor đó. Không reset Reader progress.

## 5. UI/UX chung và design system

Mọi màn hình dùng theme, component, icon, typography và i18n hiện có. Không copy giao diện Anki/Quizlet; thiết kế gọn, tập trung vào thẻ, dùng một tay. Wireframe sử dụng label tiếng Việt để xác định nghiệp vụ; bản build dùng ngôn ngữ giao diện hiện hành và bản dịch thống nhất.

### 5.1 Design tokens (đề xuất nếu chưa có token tương đương)

| Token | Giá trị tham chiếu | Quy tắc |
|---|---:|---|
| screen.padding | 16 dp | Ánh xạ spacing token hiện có |
| space.section | 24 dp | Giữa nhóm nội dung |
| space.component | 8–16 dp | Giữa control, card |
| card.radius | 24 dp | Flashcard chính; thẻ thường dùng radius hiện có |
| button.minHeight | 52 dp | Rating tối thiểu 48 dp; vùng chạm >=48 dp |
| word.display | 32–40 sp | Dynamic type, wrap từ/cụm dài, không ellipsis answer |
| meaning.title | 20–24 sp | Dễ đọc |
| ipa / example | 16 sp | Theo typography hiện có |
| text.secondary | theme token | Không giảm contrast dưới ngưỡng |
| rating.again | error semantic (ví dụ #DC2626) | Có chữ + icon; không phụ thuộc màu |
| rating.hard | warning semantic (ví dụ #B45309) | Nhớ đúng nhưng khó |
| rating.good | success semantic (ví dụ #059669) | Nhớ đúng |
| rating.easy | info semantic (ví dụ #2563EB) | Nhớ ngay |

Mã màu chỉ là ví dụ; phải chọn foreground/background phù hợp light/dark và contrast tối thiểu 4.5:1 với chữ thường. Không hardcode màu tại màn hình. Nếu font scaling lớn hoặc màn hình hẹp, nhóm rating dùng 2x2, giữ đủ nhãn và thời gian ôn; không ép bốn nút quá nhỏ. Safe area, keyboard avoiding, Android back, screen reader, Reduce Motion đều bắt buộc.

### 5.2 Danh sách màn hình / component

| ID | Screen | Mục đích |
|---|---|---|
| T15-S01 | Flashcard Dashboard | Daily Review và danh sách By Reader/Deck |
| T15-S02 | Flashcard Study | Thẻ chữ, rating, tiến độ, undo; component dùng chung |
| T15-S03 | Listening Recall | Biến thể S02 (P1), không tạo flow độc lập |
| T15-S04 | Deck / Reader vocabulary list | Xem từ, filter, start study |
| T15-S05 | Vocabulary Detail extension | Lịch ôn và audio trong màn hình sẵn có |
| T15-S06 | Session Result | Kết quả, học lại từ quên, quay lại nguồn |
| T15-S07 | Learning Progress | Thống kê cơ bản / mở rộng P1 |
| T15-S08 | Reader integration | Entry trong Reader S04; preview nếu đã có |
| T15-S09 | Study Setup Sheet | Cấu hình source/mode/filter/direction |
| T15-S10 | Study Settings | Limits, review policy, motion, audio (P1 mở rộng) |

Không tự thêm bottom tab nếu navigation hiện tại đã có vị trí cho Vocabulary/Learning. T15-S02 ánh xạ S13 Review hiện có; T15-S05 mở rộng WordDetail (xác minh mã S05–S07 theo ui/04-screens.md), T15-S07 mở rộng S16 Progress, T15-S08 mở rộng S04 Reader, T15-S10 mở rộng S17 Settings. ID T15-Sxx là mã tham chiếu đặc tả, không phải route mới bắt buộc. Study là màn hình focus, không hiển thị tab bar nếu làm ảnh hưởng không gian học; back/close vẫn rõ ràng.

## 6. Đặc tả từng màn hình

### T15-S01 — Flashcard Dashboard

Entry từ tab Vocabulary (Từ vựng), nút ôn trên Home/Hôm nay và tab Practice theo pattern hiện tại. Đây là màn chọn nguồn của Review, không thay Home/S01. Mục tiêu: biết cần ôn gì và tìm bài Reader trong tối đa 1–2 thao tác.

```text
┌──────────────────────────────────┐
│ Flashcards                 [⚙]  │
│ ┌──────────────────────────────┐ │
│ │ ÔN TẬP HÔM NAY               │ │
│ │ 28 thẻ đến hạn · 10 thẻ mới │ │
│ │ 8/36 thẻ đã xử lý hôm nay    │ │
│ │ [ Bắt đầu ôn tập ]           │ │
│ └──────────────────────────────┘ │
│ [ Tiếp tục phiên đang dở ]       │  chỉ khi có
│ [Theo Reader] [Deck] [Tất cả]   │
│ [ Tìm tên bài...             ]  │
│ Daily Habits                    │
│ 24 từ · 8 đến hạn · 10 mới      │
│ [Xem từ]              [Học ngay]│
│ Travel English                  │
│ 16 từ · 5 đến hạn · 4 mới       │
│ [Xem từ]              [Học ngay]│
│ [ Tiến độ học ]                 │
└──────────────────────────────────┘
```

- Daily Review đếm card của các card type bật cho daily, dedupe ID. Due không gồm new, suspended, thiếu dữ liệu; New đếm riêng; label “thẻ” khác “từ”. Nếu một từ có 2 card type, 24 từ có thể có 48 card.
- Reader rows đếm số Vocabulary ID duy nhất đã đánh dấu; số nghĩa và số thẻ hiển thị riêng khi khác; due/new counts theo direction được hiển thị (mặc định EN→VI, label phụ nêu rõ). Search chỉ lọc danh sách Reader/Deck, không thay đổi Daily Review.
- “Học ngay” mở S09 với đúng sourceId. “Xem từ” mở S04. Continue mở đúng session. Progress có thể truy cập từ đây.
- Empty chưa lưu từ: icon + “Đánh dấu từ khi đọc để bắt đầu học”, CTA mở Reader/Vocabulary hiện có. Không có due: “Đã ôn hết thẻ đến hạn”, CTA học thẻ mới nếu có hoặc học tự do. Không giả số 0 nếu DB chưa load.
- Loading skeleton; lỗi DB: message + Retry; offline bình thường, không có banner mất mạng khi không cần mạng. Pull-to-refresh chỉ đọc lại local nếu pattern hiện tại có.

### T15-S08 — Reader Detail và Reader đang đọc

**Reader S04:** thêm action `Học từ của bài này` vào nhóm Luyện tập hoặc sheet từ đã lưu hiện có, ngoài ba lựa chọn Dịch/Nghe/Nói. Nếu thực tế có màn preview/chi tiết phù hợp thì thêm card tại đó; không tạo Reader Detail mới chỉ để khớp wireframe. Bố cục dưới minh họa card có thể đặt trong sheet chọn bài/từ.

```text
┌──────────────────────────────────┐
│ < Reader details                 │
│ The Power of Daily Habits        │
│ [Reading] [Listening] [Shadowing]│
│ ┌──────────────────────────────┐ │
│ │ Từ vựng của bài này          │ │
│ │ 24 từ đã đánh dấu             │ │
│ │ 8 đến hạn · 10 mới (EN→VI)    │ │
│ │ [ Học từ vựng bài này ]       │ │
│ │          Xem danh sách từ >   │ │
│ └──────────────────────────────┘ │
│ Nội dung bài...                 │
└──────────────────────────────────┘
```

**Reader đang đọc:** tận dụng lối vào từ đã lưu/overlay hoặc nút Luyện tập hiện có (kiểm tra source, không giả định có nút Words/Bookmark); trong sheet danh sách từ thêm CTA `Học thẻ của bài này (24 từ)`. Không thêm floating button che văn bản, không đổi thanh điều hướng Reader nếu không cần. Lưu scroll anchor trước navigate; sau back restore đúng anchor và highlight. Nếu Reader không có từ, card/CTA disabled kèm hướng dẫn chọn từ để lưu; không mở session rỗng. Nếu có từ nhưng thiếu nghĩa, hiện `N từ cần bổ sung nghĩa` và CTA mở danh sách để sửa; chỉ đếm thẻ có dữ liệu trong Study Setup.

**Tiêu chí:** A có 24 từ, B có 16; bắt đầu từ A chỉ trả card có link A. Nếu A và B có từ chung, dùng lịch chung nhưng mặt sau trong A lấy context A. Đổi filter/direction không làm thay đổi sourceId. Back từ study về đúng Reader, vị trí và dữ liệu đánh dấu cũ.

### T15-S09 — Study Setup Bottom Sheet

```text
┌──────────────────────────────────┐
│                ───               │
│ Học từ vựng                      │
│ Daily Habits · 24 từ đã đánh dấu │
│ Chế độ                           │
│ (●) Học tự do                    │
│     Không thay đổi lịch ôn       │
│ ( ) Ôn cách quãng                │
│     Cập nhật lịch FSRS            │
│ Phạm vi                          │
│ (●) Tất cả từ của bài     24 thẻ │
│ ( ) Đến hạn               8 thẻ │
│ ( ) Chưa học             10 thẻ │
│ ( ) Từ khó                6 thẻ │
│ Chiều học      [Anh → Việt   ▾] │
│ Số thẻ         [Tất cả       ▾] │
│ [ ] Xáo trộn                    │
│ Tuỳ chọn thêm ▸ (Quick/Verified)│
│ 24 thẻ · Chỉ thuộc Reader này   │
│ [ Bắt đầu học ]                  │
└──────────────────────────────────┘
```

- Source header không thay đổi khi mở từ Reader; Daily source là tất cả. Default đã nêu ở §4.1. Advanced options collapsed để không cản học nhanh.
- Switch mode cập nhật danh sách filter hợp lệ; nếu chuyển practice All sang scheduled, đổi filter thành due_and_new và hiển thị giải thích. Đổi direction, limit, filter phải tính lại count từ DB/service, không hardcode. Count phải đúng với số card thực tế sẽ đưa vào session, tính cả suspended, thiếu nghĩa, audio/câu không khả dụng và daily limit.
- Practice cho phép All/5/10/20; scheduled áp budget còn lại. Nếu giới hạn 10 và chỉ có 6 thẻ, hiển thị 6. “Từ khó” đề xuất: card từng Again trong một trong 3 lượt SRS gần nhất hoặc đã có >=2 lapses (không tính practice log); có chú giải. Không tự tạo nhãn mastery.
- Listening chỉ chọn khi đủ audio hoặc T14 có khả năng tạo; Cloze chỉ chọn khi có context hợp lệ. Thông báo số thẻ bị loại, không tự gen hàng loạt trước khi Start. Nếu audio chưa sẵn sàng, đưa CTA quản lý model hoặc đổi chiều học.
- Empty filter: disabled Start + lý do + chọn phạm vi khác; loading Start disabled; lỗi query Retry. Start idempotent, tạo session và queue snapshot trước navigate; chống double tap. Sheet dùng scroll + sticky CTA, safe area.

### T15-S02 — Flashcard Study (màn hình quan trọng nhất)

Cấu trúc: header cố định, tiến độ, card stack chiếm phần linh hoạt, bottom action area cố định trong safe area. Rating luôn trong tầm ngón tay. Card nội dung dài được cuộn nội bộ, không đẩy rating khỏi màn hình. Có hai lớp card nền tạo chiều sâu nhưng không chứa nội dung câu hỏi tiếp theo (không lộ đáp án).

**Mặt trước (Recognition / Quick):**

```text
┌──────────────────────────────────┐
│ < Flashcards          [⋯]        │
│ Daily Habits · Học tự do         │
│ 5/24 thẻ đã học    19 còn lại    │
│ ██████░░░░░░░░░░░░░░░░░░░░░      │
│ ┌──────────────────────────────┐ │
│ │       NHỚ NGHĨA CỦA TỪ       │ │
│ │                              │ │
│ │          resilient           │ │
│ │      /rɪˈzɪl.i.ənt/          │ │
│ │        adjective   [🔊]      │ │
│ │                              │ │
│ │       ↻ Chạm để xem nghĩa    │ │
│ └──────────────────────────────┘ │
│  ╰────────────────────────────╯  │
│ Bạn nhớ từ này đến mức nào?      │
│ [Again] [Hard] [Good] [Easy]      │
│  Quên    Khó    Nhớ    Rất dễ    │
│ [↶ Undo]          [Xem đáp án]  │
└──────────────────────────────────┘
```

**Mặt sau:**

```text
┌──────────────────────────────────┐
│ < Flashcards          [⋯]        │
│ Daily Habits · Học tự do         │
│ 5/24 thẻ đã học    19 còn lại    │
│ ┌──────────────────────────────┐ │
│ │          ĐÁP ÁN              │ │
│ │ resilient      [🔊]          │ │
│ │ /rɪˈzɪl.i.ənt/ · adjective  │ │
│ │ Kiên cường, có khả năng      │ │
│ │ phục hồi                     │ │
│ │ ──────────────────────────── │ │
│ │ NGỮ CẢNH TRONG BÀI  [🔊]     │ │
│ │ She remained resilient       │ │
│ │ despite many challenges.      │ │
│ │ Cô ấy vẫn kiên cường...      │ │
│ │ Cụm từ: a resilient person    │ │
│ │ [Xem đoạn gốc]     [↻ Lật]   │ │
│ └──────────────────────────────┘ │
│ Bạn nhớ từ này đến mức nào?      │
│ [Again] [Hard] [Good] [Easy]      │
│ [↶ Undo]          [Ẩn đáp án]   │
└──────────────────────────────────┘
```

#### Component contracts

| Component | Hành vi |
|---|---|
| StudyHeader | Back/close, source title (truncate có a11y label), mode badge, menu: tạm dừng/kết thúc/cài đặt. Không đổi source giữa phiên. |
| StudyProgress | Hiện số thẻ duy nhất đã xử lý / số thẻ đã nhận vào phiên, số lượt ôn còn sẵn sàng; nếu SRS có lượt chờ, hiện riêng. Không đánh đồng số lượt với số từ. |
| FlashcardStack | Thẻ chính, tối đa 2 lớp nền decorative; nếu thẻ cuối không vẽ stack giả. Không render cả deck. |
| FlashcardFront / Back | Hiển thị đúng card type, phần thiếu bỏ qua; tap vùng card lật. Controls bên trong không bubble event lật. Text dài wrap/scroll. |
| RatingBar | 4 nút cố định; không đổi vị trí theo rating. Trong scheduled hiển thị interval preview dưới nhãn nếu tính được; practice chỉ nhãn, không hiển thị lịch giả. |
| Undo / Reveal | Undo lượt mới nhất đã commit; Reveal/Hide làm đúng chức năng, không ghi rating. Nút Undo disabled khi chưa có lượt hoặc đang commit. |
| AudioButton | T14 + player; loading/error chỉ tại icon, không block học chữ. |

#### BR-T15-004 — Reveal và rating

- Quick mặc định: Again/Hard/Good/Easy enabled trên cả hai mặt. Không bắt buộc Show Answer, không bắt nhập hoặc click thêm xác nhận khi người dùng chọn rating. Nếu chọn Again mà chưa lật, vẫn ghi nhận ngay; có thể nhắc nhẹ trong phiên đầu “Chạm thẻ để xem nghĩa nếu quên”, không ép lật hoặc popup từng lượt.
- Verified là tùy chọn rõ ràng: bốn nút vẫn nhìn thấy nhưng disabled trước khi đã reveal ít nhất một lần trong lượt; lật lại không mất quyền đánh giá. Khi sang thẻ reset hasRevealed. Nếu chọn Verified phải áp cho cả phiên; không đổi policy giữa lượt để tránh trạng thái mâu thuẫn.
- Rating là tự đánh giá, không phải điểm chấm khách quan. Không dùng thời gian phản hồi, số lần nghe, hint, tốc độ vuốt, audio rate để tự suy luận hoặc đổi rating. Log có thể lưu các thông tin này (trừ gesture rating) để thống kê.
- Chỉ nút explicit tạo rating. Tap card = flip; tap audio = play; tap hint = reveal hint; scroll = scroll. Không swipe để rating trong MVP; không gán vuốt nhanh/chậm, lực chạm, long press hoặc double tap cho mức nhớ.
- Nếu user nhập câu trả lời (optional ở production/listening/context), nút Check/Show Answer chỉ so sánh và reveal, không auto-rate. Khác biệt chính tả hiển thị tham khảo; sai/không nhớ hướng dẫn chọn Again, không buộc đánh giá khác lựa chọn. Không tự sửa dữ liệu từ vựng.

| Rating | Giá trị adapter | Ý nghĩa user-facing | Animation phản hồi |
|---|---:|---|---|
| Again | 1 | Quên hoặc nhớ sai | Trượt trái, nhãn “Cần ôn lại” |
| Hard | 2 | Nhớ đúng nhưng khó khăn | Trượt trái, nhãn “Nhớ khó” |
| Good | 3 | Nhớ đúng | Trượt phải, nhãn “Đã ghi nhận” |
| Easy | 4 | Nhớ đúng ngay lập tức | Trượt phải, nhãn “Nhớ rất dễ” |

Không diễn giải Hard là nhớ sai. Không gắn nhãn “Đã thuộc vĩnh viễn”. Màu và direction chỉ phản hồi sau quyết định, cùng duration cho bốn mức. Preview interval được scheduler tính; không cố định 1 phút/1 ngày/3 ngày. Nếu preview lỗi trong scheduled, hiện Retry và không commit lịch giả; practice vẫn có thể dùng khi scheduler không khả dụng.

### 6.1 Nội dung theo card type

| Type | Front | Back | Điều kiện |
|---|---|---|---|
| Recognition (P0) | English word/cụm, IPA/POS optional, audio từ optional | Nghĩa, từ, IPA, context, audio | Từ + nghĩa |
| Production (P0) | Nghĩa tiếng Việt, POS optional; ô nhập optional | Từ tiếng Anh, IPA, nghĩa, ví dụ/audio | Từ + nghĩa; nếu nhiều nghĩa giữ sense |
| Listening (P1) | Audio và Replay, tốc độ player; ô nhập optional; không chữ Anh/IPA/nghĩa | Từ, nghĩa, IPA, audio, context | T14 playable hoặc có khả năng tạo |
| Context (P1) | Câu có blank đúng span, không reveal target; nhập optional | Câu đầy đủ highlight target, nghĩa, dịch nếu có, audio | Câu nguồn + span đáng tin cậy |

Mỗi type có lịch FSRS riêng. Mặt sau ưu tiên câu của Reader hiện tại (nếu có); Daily dùng context primary đã lưu và có thể xem nguồn. Không lộ đáp án qua audio, accessibility label, tên file hoặc hint trong Production/Listening/Cloze. Recognition có thể show IPA vì mục tiêu nhớ nghĩa. Hint optional, dùng context không lộ nghĩa ở Recognition; Production/Cloze có thể gợi ý chữ đầu; Listening không hiển thị chữ trừ khi đã reveal. Hint không tự đổi rating.

### T15-S03 — Listening Recall (P1)

```text
┌──────────────────────────────────┐
│ < Listening recall   4/15       │
│ ┌──────────────────────────────┐ │
│ │           NGHE TỪ             │ │
│ │             [🔊]              │ │
│ │           ▁▃▆▂▅▇▃            │ │
│ │      [Nghe lại]  [0.75x ▾]    │ │
│ │ Bạn nghe được từ gì?         │ │
│ │ [ Nhập nếu muốn ...       ]  │ │
│ └──────────────────────────────┘ │
│ [Again] [Hard] [Good] [Easy]      │
│ [Bỏ qua]          [Xem đáp án]  │
└──────────────────────────────────┘
```

- Tái sử dụng S02 queue/rating/progress/motion; không thêm scheduler hoặc audio player riêng.
- Audio state: idle / generating / playing / paused (nếu player hỗ trợ) / unavailable / failed. Icon spinner, waveform biểu thị trạng thái (không giả waveform đo được). Không tự phát nếu user chưa nhấn, trừ autoplay hợp lệ.
- Quick vẫn không cần reveal, nhưng nếu audio chưa từng phát thành công trong lượt Listening thì rating disabled (không thể đánh giá nghe khi chưa nghe); hiển thị nút play và lý do. Skip không tạo rating; có Retry, đổi mode hoặc bỏ qua thẻ lỗi. Đây là điều kiện riêng của Listening, không áp cho thẻ chữ.
- Audio trả về muộn phải kiểm tra sessionId/cardId/attemptId và request token; nếu đã sang thẻ khác hoặc rời screen không được phát, cache hợp lệ vẫn có thể giữ. Khi flip nếu đang phát audio mặt trước phù hợp thì giữ; khi rating/skip/exit/undo phải stop/cancel request playback, tránh đọc từ cũ.
- T14 tổng hợp cố định 1.0x. Tốc độ nghe dùng player hiện tại; không đổi cache key, không tạo inference job mới khi thay playback rate. Autoplay mặc định off, không autoplay từ tiếng Anh trước đáp án Production hoặc câu đầy đủ trước Cloze.
- Thiếu model: không buộc tải để học Flashcard chữ; mở T14 Settings theo yêu cầu, hoặc Skip/đổi direction. Không đánh Again tự động vì lỗi kỹ thuật.

### T15-S04 — Reader / Deck vocabulary list

```text
┌──────────────────────────────────┐
│ < Daily Habits                   │
│ 24 từ đã đánh dấu                │
│ [ Học từ vựng bài này ]          │
│ [Tất cả] [Đến hạn] [Mới] [Khó]  │
│ [ Tìm từ...                  ]  │
│ resilient       [🔊]     2 ngày │
│ Kiên cường · adjective       >  │
│ consistent              Đến hạn │
│ Nhất quán, đều đặn            >  │
│ unknown-term         Thiếu nghĩa │
│ [Bổ sung nghĩa]                 │
└──────────────────────────────────┘
```

- Search word/meaning (không phụ thuộc network), filter dựa card type đang chọn, status `Mới / Học / Ôn / Học lại / Tạm ngưng / Thiếu nghĩa`. Due date hiển thị theo local timezone. Nếu nhiều type, label direction hoặc hiện trạng thái trong detail; không gom một lịch chung cho bốn kỹ năng.
- Row tap mở Vocabulary Detail (S05); speaker gọi T14. Gỡ từ khỏi Reader/Deck là gỡ link; không xóa Vocabulary toàn cục nếu còn tham chiếu. Custom deck P1: create/rename/delete deck, add/remove Vocabulary links, duplicate name validation theo conventions hiện tại.
- Empty, no results, thiếu nghĩa, loading và lỗi như S01. Không tự mở session khi user chỉ xem danh sách.

### T15-S05 — Vocabulary Detail extension

Mở rộng màn hình hiện tại thay vì tạo Word Detail song song. Sau word, IPA, nghĩa, POS, ví dụ và ghi chú hiện có, thêm nhóm “Ôn tập”.

```text
Ôn tập
Anh → Việt      Ôn lại ngày mai  >
Việt → Anh      Chưa học          >
Nghe            Cần audio         >
Ngữ cảnh        Chưa có câu       >
[ Học từ này ]   [Tạm ngưng ôn]
Nguồn: Daily Habits, Travel English
```

- “Học từ này” mở session practice một sense (chọn type) hoặc scheduled nếu eligible. “Tạm ngưng ôn” theo card type có xác nhận nếu ảnh hưởng Daily; resume giữ state trước đó. Không gọi reset chỉ vì mở detail.
- Nếu user cần reset lịch (optional P1), xác nhận rõ loại card và hậu quả, lưu event riêng; không xóa log lịch sử vô điều kiện. P0 không cần reset UI nếu chưa có yêu cầu.
- Link nguồn về Reader đúng occurrence; trong active study nếu mở context, pause session hoặc dùng sheet, không làm lộ answer trước khi user chủ động mở; quay lại giữ thẻ đang học.

### T15-S06 — Session Result

```text
┌──────────────────────────────────┐
│                         [Đóng]   │
│             ✓                    │
│       Hoàn thành phiên học       │
│ Daily Habits · Học tự do         │
│ 24/24 thẻ đã học · 8 phút        │
│ Again 4   Hard 5   Good 11 Easy 4│
│ ████░░███████████░░░             │
│ 4 thẻ cần học lại                │
│ [ Học lại 4 thẻ quên ]           │
│ [ Quay lại bài đọc ]             │
│ Lịch FSRS không thay đổi.        │
└──────────────────────────────────┘
```

- Scheduled: hiện số thẻ đã review, tổng lượt đánh giá, số đến hạn tiếp theo/thẻ đang chờ theo lịch thực; không hiển thị lịch minh họa như dữ liệu thật. Practice: ghi rõ lịch ôn không đổi. Nếu kết thúc sớm, title “Đã kết thúc phiên học”, hiện số thẻ chưa xử lý; không confetti như hoàn thành hết.
- Phân biệt unique cards reviewed và attempts. Rating chart dựa số log hợp lệ đã commit, không tính undone/skip. Nếu một thẻ Again rồi Good, có 2 lượt nhưng chỉ 1 unique card.
- “Học lại từ quên” mở phiên Free Practice mới với tập thẻ có rating cuối cùng Again trong phiên vừa kết thúc (dedupe, source giữ nguyên), không tự ghi FSRS. SRS learning đến hạn vẫn được ôn theo scheduler, không thay thế bằng practice log.
- Nếu queue hết thẻ sẵn sàng nhưng còn learning chờ, hiện “Đã xong các thẻ sẵn sàng”, giờ đến hạn sớm nhất, CTA Finish hoặc Resume khi due. Không bắt đợi trước màn hình; không tự tính review sớm.
- Reader entry: CTA chính quay về đúng bài và anchor; Dashboard entry: về Flashcards. Celebration chỉ một lần cho session hoàn thành thực sự, không replay mỗi lần mở kết quả.

### T15-S07 — Learning Progress (P1 mở rộng)

```text
< Tiến độ học          [7 ngày ▾]
Lượt nhớ đúng tự đánh giá: 86% (n=120)
[Biểu đồ lượt review theo ngày]
Thẻ mới / Học / Ôn / Học lại
[7 ngày tới — số thẻ đã có dueAt]
[Theo Reader] [Theo kỹ năng]
```

- Metric recall rate = (Hard + Good + Easy) / tất cả rating hợp lệ, tách SRS và practice; mặc định SRS. Ghi rõ “tự đánh giá”, không phải độ chính xác đã kiểm chứng hay FSRS retrievability. Mẫu 0 hiện “Chưa có dữ liệu” không hiển thị 0% nhớ.
- Unique cards, attempts, lapses từ scheduler, study time foreground, due forecast từ dueAt hiện tại (không dự đoán lượt chưa phát sinh). Không dùng số từ thuộc vĩnh viễn hay % mastery giả. Reader statistics lọc card/log theo định nghĩa rõ: lịch hiện tại theo membership, lịch sử phiên theo sourceId đã lưu; không cộng các Reader để ra tổng vì có shared card.
- P0 chỉ cần due/new dashboard và Session Result; không block luồng học vì chart.

### T15-S10 — Study Settings / Study Experience

| Nhóm | Option | Default đề xuất |
|---|---|---|
| Daily learning | Mục tiêu ôn/ngày | Dùng `LanguageProfile.dailyReviewGoal` hiện có (1–100, mặc định 20); không thêm hai cap mới |
| Scheduler | Desired retention | 0.90, advanced option nếu adapter hỗ trợ |
| Daily modes | Enabled directions | Recognition mặc định để không tăng đột ngột số thẻ đến hạn; Production bật riêng; listening/context opt-in P1 |
| Recall | Quick / Verified | Quick |
| Motion | Card animations | On nếu hệ thống không Reduce Motion |
| Motion | Haptic feedback | On nếu thiết bị hỗ trợ; có thể tắt |
| Motion | Celebration | On; không khi Reduce Motion |
| Audio | Auto-play pronunciation | Off |

- Lưu local; setting ảnh hưởng phiên mới, không đổi source, queue hoặc scheduler config đang chạy. Reduce Motion áp ngay, có ưu tiên hơn setting app. Không có setting swipe rating trong MVP.
- Desired retention không phải lời hứa nhớ 90%; thay đổi chỉ áp review kế tiếp, không âm thầm reschedule toàn bộ kho. Hiện giải thích mức cao tăng khối lượng ôn. Nếu scheduler chưa hỗ trợ setting thì ẩn, không tạo toggle giả.
- Không thêm phần speed TTS: dùng Audio Player hiện tại. Không bật sound effect mặc định gây chồng audio phát âm.

## 7. FSRS Scheduler và nghiệp vụ phiên học

### BR-T15-005 — Trạng thái thẻ

FSRS adapter ánh xạ trạng thái thật của package thành bốn trạng thái UI: New → Learning → Review → Relearning. Không tự điều khiển chuyển trạng thái bằng số lần lật, số lần nhấn Good hoặc số ngày cố định. `suspended`/`archived` là cờ riêng, không ghi đè trạng thái scheduler. Thẻ chưa được học có `lastReviewedAt = null`, dueAt bắt buộc, đến hạn ngay khi tạo; không tính là overdue trong nhóm Review.

| Status | Ý nghĩa | Điều kiện chọn |
|---|---|---|
| New | Chưa có review SRS | Đến hạn ngay khi tạo, trong mục tiêu ngày còn lại |
| Learning | Đang học theo learning steps | dueAt <= now |
| Review | Đang ôn theo khoảng cách | dueAt <= now |
| Relearning | Đã quên và cần học lại | dueAt <= now |
| Suspended/Archived | Không tham gia ôn | Loại khỏi queue, không reset lịch |

Scheduler phải hỗ trợ preview bốn kết quả, commit một rating, serialize/deserialize toàn bộ state và rollback qua snapshot. Lưu state theo schema version, không tự chuyển field giữa các FSRS model. Xử lý Date thật khi gọi adapter; timestamps DB dùng ISO 8601 UTC. Không tự áp SM-2 dưới tên FSRS. Default desired retention 0.9 nếu được adapter hỗ trợ. Learning steps/relearning steps dùng cấu hình đã pin và kiểm thử; có thể thử 1m, 10m / 10m ở spike, không bắt buộc dùng nếu model đã có short-term scheduling khác phù hợp. Không cộng thêm interval phía UI.

### BR-T15-006 — Chọn queue

1. Xác định source (Material ID / deck ID / all / single vocabulary / forgotten set) và lấy eligible vocabulary links.
2. Lọc ngôn ngữ, sense, direction, trạng thái không suspend/archive, dữ liệu answer hợp lệ, media/context capability theo card type.
3. Dedupe theo card ID. Nếu daily cho nhiều type, sibling cards của cùng sense có thể cùng được chọn nhưng nên xen kẽ để không hỏi ngay hai chiều của một từ; không bỏ hẳn sibling đang đến hạn. Reader study chọn một type mặc định để count dễ hiểu.
4. Scheduled: chỉ lấy Learning/Relearning/Review có dueAt <= now, New nếu còn budget. Ưu tiên Learning/Relearning đến hạn, rồi Review quá hạn (dueAt tăng dần), rồi New (createdAt tăng dần). Stable tie-break ID. “Difficult due” lọc theo BR trước đó. Không đưa thẻ ngoài Reader vào lấp đủ limit.
5. Practice: lấy toàn bộ card hợp lệ theo filter; default theo thứ tự occurrence đầu tiên trong Reader. Có shuffle seeded/persisted; không reshuffle khi resume. Nếu chọn limit, áp sau lọc/order; scheduled shuffle nếu bật chỉ trong cùng nhóm ưu tiên, không trộn thẻ future due.
6. Daily budget: dùng `LanguageProfile.dailyReviewGoal` (mặc định 20, 1–100), tính unique card đã có scheduled rating hợp lệ trong ngày local toàn app, kể cả log T11 cũ; không tính practice hoặc sự kiện đã Undo. Card đã tiêu budget hôm nay có thể học lại khi thực sự đến hạn mà không tiêu lần nữa. Card Learning/Relearning đến hạn được ưu tiên trong phần budget còn lại, không tự vượt mục tiêu cho card chưa tính. Due tổng gồm New đến hạn; UI tách nhóm “Chưa học” và “Đến hạn ôn” để không đếm đôi. Eligible count sau cap ghi riêng. Đây là cách áp mục tiêu ngày ở T15; không thêm setting 10/50.
7. Persist session config, candidate card IDs và queue order; các thẻ mới được bookmark sau khi bắt đầu không tự chen vào phiên. Nếu count thay đổi trước Start, cập nhật theo DB thật; nếu khác nhiều thì thông báo nhẹ. Queue không rỗng mới mở study.

### BR-T15-007 — Requeue và kết thúc phiên

**Scheduled:** sau commit, nếu scheduler trả thẻ Learning/Relearning có dueAt trong tương lai, giữ item waitingUntil. Không nhét ngay thẻ Again lên đầu queue trước thời hạn. Khi dueAt <= now, đưa lại vào queue ưu tiên. Không học trước lịch (learn-ahead mặc định 0). Review đã lên lịch ngày khác rời phiên. Nếu queue hiện không có item ready nhưng còn waiting, có thể Finish (lịch vẫn lưu toàn cục) hoặc Pause và Resume khi đến hạn. Không tạo timer background bắt buộc, kiểm tra lại khi focus/resume, cập nhật trong foreground. Cùng một card có thể có nhiều attempt hợp lệ; không tính thành nhiều unique card. Nếu scheduler trả kết quả due ngắn bất thường, không lặp vô hạn do bug; validate state và expose lỗi.

**Practice:** một lượt cho mỗi card duy nhất trong phiên; Again lưu kết quả quên nhưng không tự lặp vô hạn, không dùng FSRS. Kết thúc có CTA học lại nhóm quên (rating cuối cùng Again). Có thể học bao nhiêu lần tùy nhu cầu bằng phiên mới. Không tiêu daily budget và không thay đổi next due.

Ví dụ: Reader A có 24 từ, 8 Review đến hạn + 10 New + 6 Review chưa đến hạn. Practice All chọn 24 thẻ Recognition. Scheduled Due & New tối đa 18 nếu budget còn đủ; nếu mục tiêu ngày còn 11, queue chỉ 11 (8 review và 3 new, giả sử không có thẻ học lại đến hạn). Không lấy 6 future due, cũng không lấy từ Reader B để đủ 24. Nếu một thẻ Again có due sau 1 phút do scheduler, nó chỉ xuất hiện lại khi thực sự đến hạn; nếu người dùng đã thoát, Daily Review sau đó vẫn thấy.

### BR-T15-008 — Ghi rating nguyên tử, chống double action

```text
User presses explicit rating (cardId + attemptId)
  -> Lock action for current session/card
  -> Check eligibility / source / card revision / reveal policy
  -> Stop audio of old card; cancel stale playback intent
  -> Scheduled: scheduler.review(snapshot, rating, now)
     Practice: create practice event only
  -> DB transaction:
       validate state revision and idempotency key
       save review/practice log
       save card state (scheduled only)
       update queue item, counters, cursor, undo metadata
  -> Commit success
  -> Run exit/enter animation; show next card FRONT
  -> Unlock after render of next card
```

- `attemptId` stable unique cho một lần xuất hiện, khác cardId. Unique constraint `sessionId + attemptId` trên log giúp retry/double tap không ghi hai lần. Request cũ sau khi card chuyển không thể ghi rating mới. Preview không mutate state/log. Dùng một timestamp/config snapshot cho preview; tại commit nếu clock/state thay đổi, tính theo thời điểm thật và cùng config, không giả due preview cũ.
- Rating chỉ ghi một lần sau khi người dùng chủ động chọn. Trong COMMITTING/TRANSITIONING disable bốn nút và Undo; giữ layout (không làm nút nhảy), busy feedback nếu lưu lâu. Không lock chỉ dựa timeout animation.
- Nếu DB transaction fail: giữ card, mặt trước/sau, input, hint, progress và queue cũ; báo “Chưa lưu được đánh giá. Thử lại”, unlock. Không chạy animation thành công, không tự bỏ card. Nếu commit thành công nhưng app bị kill trước animation, resume lấy cursor/log đã commit, không ghi lần hai.
- Animation callback canceled, app background hoặc Reduce Motion bật giữa transition không được làm mất lượt đã lưu. Render state committed, reset transforms, unlock khi màn hình ổn định. Không cần animation để domain hoàn thành.

### BR-T15-009 — Undo

- Cho phép hoàn tác đúng lượt đánh giá hợp lệ mới nhất trong phiên (kể cả đang xem thẻ tiếp theo). MVP chỉ Undo trong phiên còn active/paused/waiting, trước khi kết thúc; màn kết quả không có Undo. Thẻ cuối cùng hiển thị trạng thái đã đánh giá cùng nút Undo và CTA Xem kết quả để người dùng có cơ hội sửa trước khi chốt.
- Scheduled undo khôi phục snapshot nghiệp vụ trước review (dueAt, memory state, learning step, reps, lapses; revision vẫn tăng đơn điệu, không quay ngược), ghi sự kiện Undo bất biến tham chiếu log gốc (không update/xóa ReviewLog), khôi phục queue/attempt cursor và daily budget; Practice undo chỉ hoàn tác practice event, không đụng scheduler.
- Validate log là newest eligible event và card state revision khớp; không ghi đè review mới từ phiên khác. Nếu conflict, thông báo không thể undo, giữ dữ liệu. Transaction nguyên tử. Không dùng rating ngược để giả undo.
- Khôi phục thẻ trước với front, input rỗng, không autoplay bất ngờ; giữ source context và lượt chưa học. Nếu lượt trước đã reveal, có thể khôi phục `hasRevealed` để Verified không bắt user nhớ lại trạng thái, nhưng front mặc định. Sau undo, lần rate tiếp theo dùng queue item ID và actionId mới; không tái dùng key đã undone.
- Progress/statistics loại log undone; không tăng số lượt khi lật hoặc undo. Undo animation chỉ sau DB success.

### BR-T15-010 — Pause, Resume, interruption và back

| Tình huống | Hành vi |
|---|---|
| Back / Close khi đang học | Sheet: Tiếp tục học / Tạm dừng và thoát / Kết thúc phiên. Không mất lượt đã commit. |
| Background / app kill | Persist session snapshot sau từng action; resume nhận last committed cursor. Không tự tạo log cho card chưa rate. |
| App mở lại | Continue session ở dashboard hoặc entry Reader tương ứng; kiểm tra source và DB revision. |
| Card bị sửa/gỡ trong lúc pause | Revalidate, skip/refresh card chưa đánh giá, không tự rating. Context cũ không còn thì dùng context hợp lệ hoặc loại Cloze. |
| Đổi giờ / timezone | Timestamps UTC ISO; giữ quy tắc ngày lịch local hiện hành của T12 (truy vấn khoảng UTC tương ứng với ngày local hiện tại, không dùng dayKey cố định để thay đổi kết quả cũ). Nếu clock lùi trước last review, chặn scheduled rating và hướng dẫn kiểm tra giờ; practice vẫn hoạt động. |
| Audio/TTS đang chạy | Stop player khi rời study; callback muộn không auto-play. Không mất cache hợp lệ T14. |

Một session `active` duy nhất; lưu config và queue, số card đã xử lý từ logs, waiting items. Nếu đang commit không thể End làm race; chờ transaction hoàn tất rồi dùng committed state. Nếu DB khôi phục lỗi thì cho Retry, không xoá lịch. Session paused không tiếp tục ngầm trong background.

### 7.1 State machine

```text
SETUP -> LOADING_QUEUE -> FRONT <-> BACK
                           |       |
                           +-------+  explicit rating (policy satisfied)
                               v
                           COMMITTING -- failure --> same face + retry
                               | commit OK
                               v
                         TRANSITIONING
                               |
                 FRONT(next) / WAITING / REVIEW_FINISH -> RESULT
                               |
                  PAUSED -> RESUME -> revalidate

Undo: READY/WAITING/REVIEW_FINISH (before finalization) -> UNDO_COMMIT -> FRONT(previous)
Skip (audio/source invalid): explicit, no rating -> next eligible item
```

`FRONT`/`BACK` là presentation state. Domain session state độc lập: active/paused/waiting/completed/ended. Reduce Motion chỉ làm transition nhanh hoặc tức thì, không thay đổi domain.

## 8. Motion Design & Micro-interactions (bắt buộc với UI chính)

### 8.1 Nguyên tắc

Thiết kế cảm giác bộ thẻ thật, không làm người dùng phải học gesture. **Tap để lật; nhấn nút để đánh giá; app tự chọn animation. Không suy luận rating từ thao tác vuốt.** Không có swiping left/right/up/down để rate trong MVP. Việc Again/Hard trượt trái, Good/Easy trượt phải là hiệu ứng phản hồi sau nút, không phải gesture cần ghi nhớ. Không có thông báo “vuốt nhanh/chậm”.

### 8.2 Motion tokens

| Token | Giá trị tham chiếu | Ghi chú |
|---|---:|---|
| motion.press | 100 ms | Scale 1 → 0.96 → 1, phản hồi ngay |
| motion.flip | 300 ms | RotateY 0→180 hoặc 180→0; ease in-out |
| motion.perspective | 1200 | RN perspective, thử trên Android/iOS |
| motion.cardExit | 210 ms | Translate theo chiều rộng card/container, rotate ±12°, fade |
| motion.cardEnter | 240 ms | Scale 0.94→1, translateY 16→0 dp, opacity 0.5→1 |
| motion.progress | 250 ms | Smooth, chỉ sau commit |
| motion.undo | 180 ms | Slide in nhẹ + fade |
| motion.celebration | 500 ms | One-shot, không chặn CTA |
| motion.stackOffset | 8 dp | Tối đa 2 lớp nền |
| motion.reduced | 0–120 ms | Instant hoặc fade tối thiểu, không 3D/translate lớn |

Thông số là baseline đề xuất, chưa benchmark. Dùng token chung, không hardcode từng component. Exit và enter có thể overlap sau khi đảm bảo thẻ cũ đã khuất; mục tiêu transition tổng <=450 ms trên thiết bị mục tiêu, không cố tình thêm delay trước khi cho học. Cùng duration/easing cho bốn rating, không có phân biệt trượt nhanh/nhẹ theo người dùng. Animation feedback không cần popup hoặc toast che thẻ mới.

### 8.3 3D Card Flip

```text
[ Mặt trước 0° ] --> [ 90°: cạnh thẻ ] --> [ Mặt sau 180° ]
[ Mặt sau 180° ] <-- [ 90°: cạnh thẻ ] <-- [ Mặt trước 0° ]
```

- Dùng perspective + rotateY và hai mặt backfaceVisibility hidden; back có transform phù hợp để chữ không bị soi gương. Tại midpoint chuyển accessibility exposure/focus sang mặt đang hiện. Không đọc cả hai mặt bằng screen reader; answer phải ẩn trước reveal.
- Card giữ kích thước khi flip, có scroll nội bộ cho nội dung dài; không giật layout. Tap vùng card hoặc nút Reveal/Hide đều gọi cùng handler. Tap icon loa, source link, input, scroll hoặc text selection không trigger flip.
- Nếu tap lặp trong lúc flip, bỏ qua hoặc điều phối một transition tại một thời điểm. Trong thời gian flip ngắn, rating buttons vẫn nhìn thấy; nếu người dùng nhấn rating, ưu tiên action rating và chốt presentation state nhất quán, không tạo hai action. Verified chỉ được rate khi reveal đã có hiệu lực.
- Nếu 3D bị lỗi native (flicker, chữ ngược), fallback crossfade cùng nghiệp vụ, ghi rõ kết quả kiểm thử. Không dùng WebView chỉ để flip.

### 8.4 Chuyển thẻ sau rating

| Rating | Direction do app chọn | Nhãn phản hồi |
|---|---|---|
| Again | Left | Cần ôn lại |
| Hard | Left | Nhớ khó |
| Good | Right | Đã ghi nhận |
| Easy | Right | Nhớ rất dễ |

- Ngay khi nhấn: press scale/ripple theo platform; có loading nhỏ nếu DB commit chậm. Commit success mới hiện feedback semantic, thẻ cũ trượt ra, rotate nhẹ, fade. Translate theo kích thước thực tế để thẻ ra ngoài vùng clip; không để phần ngoài màn hình nhận touch.
- Thẻ mới hiển thị từ stack nền với spring nhẹ không bounce quá mức, luôn front. Reset flip transform/scroll/input/hint/audio state trước enter; không flash mặt sau của card trước. Không đưa đáp án của card mới vào layer nền trước khi tới lượt.
- Progress animate từ số cũ đến số đã commit; nếu Again requeue, unique progress có thể không tăng ở lần review sau, remaining ready/waiting hiển thị riêng. Undo có thể giảm progress, không giả tăng.
- Feedback label đi cùng màu, không âm báo sai. Haptic light cho các rating nếu bật; Easy/hoàn thành có success nhẹ, không rung mạnh Again. Không sử dụng haptic làm điều kiện thành công.
- Khi queue hết, hiển thị trạng thái REVIEW_FINISH có Undo và Xem kết quả; sau khi bấm Xem kết quả, result xuất hiện bằng fade/spring; optional confetti nhỏ 400–600 ms, một lần, không che CTA, không remote resource. Với session kết thúc sớm không celebration như đã học hết. Audio pronunciation không bị sound effect lấn.

### 8.5 Audio micro-interaction

Icon speaker idle → spinner khi generation → playing (wave bars nhẹ) → idle. Failed hiện Retry hoặc tooltip ngắn. Chuyển card, undo, pause hoặc exit stop playback intent; visualizer dừng ngay. Waveform chỉ là biểu tượng animated, không tuyên bố phản ánh phổ âm thực. Không chạy animation khi offscreen.

### 8.6 Accessibility, hiệu năng và lifecycle

- Tôn trọng Reduce Motion hệ điều hành và app setting. Không 3D, confetti hoặc chuyển động mạnh khi Reduce Motion; dùng instant/fade. Bốn nút, Undo, reveal và state machine hoạt động giống hệt.
- Dùng platform accessibility roles, labels, hints, disabled states; rating có nhãn chữ và interval, không chỉ màu. Sau chuyển thẻ focus vào prompt, announce progress ở mức vừa phải, không đọc đáp án ẩn. Khi lật, screen reader đọc mặt sau theo hành động người dùng.
- Render card hiện tại + tối đa hai layer nền, không mount toàn bộ deck. Animation transform/opacity trên native/UI thread nếu engine hỗ trợ. DB, FSRS, TTS, cache ngoài worklet và không block UI. Giải phóng listener, shared value/animation khi unmount; không setState stale.
- Test 60Hz và thiết bị cấu hình thấp, dark/light, font scale 200% nếu hỗ trợ, orientation/layout hiện có; ghi FPS/frame drops, không tuyên bố 60 FPS nếu chưa đo. Không block thao tác lâu chỉ để chờ hiệu ứng.
- MVP có thể dùng Animated sẵn có hoặc Reanimated tương thích; không thêm Lottie bắt buộc. Haptic optional theo capability, fallback no-op. Không thêm thư viện gesture để phân biệt vận tốc rating.

## 9. Hợp đồng dữ liệu và repository — mở rộng schema hiện có

### 9.1. Ánh xạ bắt buộc

Tái sử dụng các entity/tables đã có. Tên domain theo 03, mapper SQLite snake_case. ID UUID local; UTC ISO; ownerId, scope hồ sơ, revision tăng mỗi mutation; soft delete, nullable rõ ràng; không lưu epoch ms, không tạo bảng Vocabulary/Flashcard/Reader link song song.

| Entity hiện có | Giữ nguyên | Bổ sung / sử dụng |
|---|---|---|
| Material, Segment, ReadingProgress | ID, contentVersion, offsets, vị trí đọc | Nguồn phiên là materialId, source version; restore vị trí qua Reader hiện tại |
| Vocabulary, VocabularySense | ID, status thủ công, archived, nghĩa | Không copy nghĩa vào card; không tự đổi status sau rating |
| VocabularyOccurrence | vocabularyId, materialId, segmentId, contentVersion, range, contextSnapshot, senseId nullable | Nguồn virtual deck; chọn context chính xác theo §3 |
| ReviewCard (`review_cards`) | ID, vocabularyId, senseId, direction, dueAt, intervalDays, repetitions, lapses, lastReviewedAt, revision | Mở rộng direction/card kind cho loại mới; thêm scheduler engine/version/state và suspension riêng nếu cần; không đổi định danh card cũ |
| ReviewLog (`review_logs`) | ID, ownerId, actionId, rating, reviewedAt, previousDueAt, nextDueAt, intervalDays; log bất biến | Log mới bổ sung session/queue item, reveal flag, snapshot trước/sau, engine/version và source; log cũ giữ nguyên và nullable ở field mới |
| AppSettings/LanguageProfile | themeMode, uiLocale, active profile, dailyReviewGoal, autoSaveHighlightedVocabulary | Thêm reveal/motion/audio setting vào kho hiện có; không đổi mục tiêu ôn mặc định |
| AudioAsset / T14 assets | File/metadata/cache do T07/T14 sở hữu | Tham chiếu asset có sẵn, không lưu WAV hoặc Base64 trong ReviewCard |

`ReviewCard.senseId` bắt buộc, không có sense thì không tạo thẻ. Unique active card theo owner + sense + direction (EN→VI, VI→EN); với Listening/Cloze P1 mở rộng identity có kind, context occurrence/version bắt buộc cho Cloze; kiểm tra unique index thực tế trước migration. Giữ tên giá trị direction cũ trên dữ liệu. Không tạo đồng loạt Production card làm phình due; tạo khi người dùng bật chiều tương ứng hoặc chọn học chiều này, idempotent. Recognition cũ giữ nguyên ID.

### 9.2. Dữ liệu mới tối thiểu cần cho session/resume/undo

Các cấu trúc sau là hợp đồng logic, không ép tên bảng vật lý. Có thể mở rộng `PracticeSession` nếu không phá hợp đồng type hiện tại; nếu không phù hợp dùng bảng review session chuyên biệt, không tạo thêm hệ thống card/log. Tất cả cùng owner scope, khóa ngoại và UTC ISO. Dùng revision cho row thay đổi được.

```ts
type Rating = 'again' | 'hard' | 'good' | 'easy';
type CardKind = 'recognition' | 'production' | 'listening' | 'context';
type IsoUtc = string;
interface SchedulerEnvelope {
  engine: 'legacy-srs' | 'fsrs';
  packageVersion: string | null;
  modelVersion: string | null;
  configVersion: string;
  stateSchemaVersion: number;
  payload: unknown; // validate và serialize theo adapter
}
interface ReviewSessionConfig {
  sourceType: 'all' | 'reader' | 'deck' | 'vocabulary' | 'forgotten';
  sourceId: string | null; // materialId nếu reader
  contentVersion: number | null;
  parentSessionId: string | null;
  mode: 'scheduled' | 'practice';
  revealPolicy: 'quick' | 'verified';
  cardKind: CardKind;
  filter: 'all' | 'due' | 'new' | 'difficult' | 'due_and_new';
  shuffleSeed: string | null;
  limit: number | null;
  schedulerConfigVersion: string | null;
}
interface ReviewSession {
  id: string; ownerId: string; languageProfileId: string;
  config: ReviewSessionConfig;
  status: 'active' | 'paused' | 'waiting' | 'completed' | 'ended';
  currentItemId: string | null;
  startedAt: IsoUtc; endedAt: IsoUtc | null;
  activeDurationMs: number;
  // thêm trường chung/revision theo 03
}
interface ReviewQueueItem {
  id: string; ownerId: string; sessionId: string; cardId: string;
  occurrenceId: string | null; orderIndex: number;
  status: 'ready' | 'current' | 'waiting' | 'rated' | 'skipped';
  availableAt: IsoUtc | null; cardRevision: number;
  skipReason: string | null;
}
interface ReviewUndoEvent {
  id: string; ownerId: string; sessionId: string;
  targetLogId: string; actionId: string; createdAt: IsoUtc;
  // bất biến; target phải cùng owner/session; mỗi target chỉ Undo một lần
}
```

Practice log riêng chứa sessionId/itemId/cardId/rating/hasRevealed/createdAt/source và actionId; không ghi vào `review_logs` SRS. Undo practice dùng sự kiện bù cùng cơ chế, khóa ngoại đúng loại log. Không sửa log gốc. Effective logs là log chưa bị sự kiện Undo tham chiếu, dùng ở dashboard, lịch sử, budget và thống kê. Lịch sử audit có thể hiện nhãn Đã hoàn tác. Snapshot trước review đủ phục hồi toàn bộ field nghiệp vụ và queue/counter; revision luôn tăng, log mới giữ previousRevision/nextRevision để chống xung đột. Undo trả card về lượt mới có item ID/action ID mới.

Unique `(ownerId, actionId)` của T11 tiếp tục là khóa idempotency; log mới thêm unique theo session + queue item cho mỗi lượt, không tái sử dụng lượt đã Undo. Index owner/profile/due, occurrence material/version, session/order/state, log card/reviewedAt, undo target. Kiểm tra transaction và FK owner. Một phiên chưa kết thúc mỗi hồ sơ hoạt động, chặn concurrent mutation. Không lưu route object hoặc đường dẫn audio tuyệt đối; Reader restore qua materialId/segmentId và anchor theo cơ chế hiện tại.

### 9.3. Nâng cấp SRS T11 sang FSRS và backup — bắt buộc trước kích hoạt

- T11 hiện có scheduler `src/domain/use-cases/review/schedule.ts`, use case `review.ts`, repository SQLite `src/data/repositories/review/sqlite-review-repository.ts`. Bọc scheduler cũ thành adapter `legacy-srs` trước, giữ nguyên regression và các rating cũ. Không xóa implementation cũ trước khi migration/restore được kiểm thử.
- Đọc schema runtime; 03 ghi migration 16 cho T14, vì vậy chỉ dùng 17 nếu 16 thực sự là mới nhất. Migration additive, không sửa 005/013/015/016. Giữ ID, `dueAt`, `intervalDays`, repetitions, lapses, lastReviewedAt, status, revision và mọi log gốc; không reset thẻ đã học về New. Nếu cần rebuild table để mở CHECK/unique, copy đầy đủ và kiểm tra FK trong transaction.
- FSRS không suy ra chính xác difficulty/stability từ interval T11. Với thẻ có lịch sử đầy đủ, replay các rating hợp lệ theo reviewedAt + ID ổn định bằng adapter FSRS đã pin, sử dụng đúng thời điểm thật, không tạo ReviewLog mới. Lưu trạng thái FSRS kết quả và metadata migration; **giữ dueAt thực tế cũ làm lịch hiển thị/eligibility cho đến lượt scheduled rating tiếp theo**. Adapter phân biệt due legacy được giữ với state nội bộ và tính bằng thời gian review thực, test invariants. Không reschedule cả kho ngay khi nâng cấp. Sau lượt mới, cập nhật due từ FSRS và các field tương thích cùng transaction.
- Thẻ chưa từng review và có lịch sử phù hợp được khởi tạo New, giữ dueAt đã có. Với card có reps/lastReviewedAt nhưng thiếu log hoặc lịch sử không hợp lệ, giữ `legacy-srs`, không bịa lịch sử; ghi báo cáo số card không thể chuyển, yêu cầu quyết định migration riêng. Không tự reset hay coi FSRS đã hoàn thành; T15 P0 FSRS chưa đạt nếu spike hoặc migration còn blocker. Luồng Quick/Reader/Free Practice có thể triển khai độc lập với scheduler legacy được ghi nhãn rõ.
- Nếu adapter FSRS cần khác phiên bản thư viện/Node, kiểm tra Hermes/Metro thực, pin dependency; không tự nâng Node, RN hoặc native toolchain. Dùng clock inject, preview không mutation; preview và commit cùng config, dùng actual reviewedAt. Không ép trần 365 ngày của legacy lên FSRS bằng UI; max interval FSRS nếu cần chỉ cấu hình chính thức có test và ghi ADR.
- Backup F08: tăng schemaVersion theo migration thực tế; export đầy đủ review_cards, review_logs, state/version scheduler, session/queue, practice log và undo event được giữ; không export secret hoặc model/cache tái tạo được T14. Restore schema cũ 14–16 (và các schema cũ thực sự đang được hỗ trợ) qua mapping mặc định/lazy migration, giữ lịch cũ và ID, không buộc cài model để mở backup. Kiểm thử restore schema mới và cũ, gói có log Undo, lỗi validation/rollback giữ DB và media live nguyên vẹn. Không sửa fixture cũ để che regression.
- Cập nhật 03, 06, F07, F08 và IMPLEMENTATION_STATUS sau khi có code/test thật. Đọc lại hợp đồng backup, tránh hồi quy hai lỗi media đã sửa sau T12.

### 9.4. Adapter và use case

```ts
interface ReviewSchedulerAdapter {
  preview(card: ReviewCard, now: IsoUtc): RatingPreview[];
  review(card: ReviewCard, rating: Rating, now: IsoUtc): ReviewResult;
  validate(envelope: SchedulerEnvelope): boolean;
}
```

Tên type minh họa, ánh xạ entity thực tế. Application `rateCard`/`undoRating` điều phối repository transaction và session, không gọi trực tiếp SQL từ screen; scheduler thuần domain. Adapter phải test deterministic hoặc fuzz có seed ổn định. Legacy fallback chỉ là trạng thái chuyển tiếp có ghi nhận, không quảng cáo là FSRS.

## 10. Cấu trúc code — theo base hiện tại

```text
src/
  domain/use-cases/review/
    schedule.ts                     # scheduler T11, giữ regression
    review.ts                       # mở rộng rateCard
    ... adapter / source / queue / undo / session
  data/repositories/review/
    sqlite-review-repository.ts     # mở rộng, không nhân bản
  data/datasources/local/sqlite/migrations/
    ... migration kế tiếp          # audit version thật
  presentation/screens/review/
    index.tsx                       # S13 hiện tại
    hook.ts                         # nếu convention hiện tại tương ứng
    components/                     # AnimatedFlashcard, RatingBar, Progress
  presentation/screens/reader/      # S04, action nguồn Material
  presentation/screens/vocabulary/  # entry Review
  presentation/screens/word-detail/ # sense + lịch ôn
  presentation/screens/home/        # số đến hạn
  presentation/screens/progress/    # effective logs
  presentation/screens/settings/    # S17, experience settings
  presentation/navigation/          # mở rộng route Review bằng ID
  styles/                           # Unistyles và motion tokens chung
  locales/vi.json, en.json           # khóa dịch đồng bộ
```

Tên các file đã được ghi trong IMPLEMENTATION_STATUS; xác minh source trước sửa. Use case/DI theo 02; tái sử dụng ScreenWrapper, Header, Button, overlay host, trạng thái tải/rỗng/lỗi và C08 player. Reanimated/Worklets đã có, không cài thêm animation SDK nếu đủ. Dùng 5 tab hiện tại. Header, vùng nội dung max width 720 dp và padding 16/24 dp theo breakpoint hiện tại, Reader giữ 640 dp nếu đúng token đã triển khai. S13 giữ card co theo vùng nhìn thấy, footer/rating cố định, đáp án dài scroll bên trong; không ép chiều cao wireframe làm mất chức năng hiện có. Theme dùng `StyleSheet.create` của Unistyles, không tạo palette khác.

## 11. Xử lý lỗi và edge cases

| Error / tình huống | UI và xử lý |
|---|---|
| EMPTY_SOURCE | Chưa đánh dấu từ; CTA về Reader, không tạo session |
| MISSING_MEANING | Hiện nhóm cần bổ sung nghĩa; không gen answer giả |
| NO_ELIGIBLE_CARDS | Không còn thẻ theo filter/cap; đổi mode hoặc filter |
| SCHEDULER_UNAVAILABLE | Scheduled báo lỗi + Retry; practice vẫn học được nếu DB hoạt động |
| INVALID_SCHEDULER_STATE | Không reset ngầm; báo lỗi thẻ, ghi diagnostics, cho skip an toàn |
| COMMIT_FAILED | Giữ thẻ/face/input/progress, Retry, không animation success |
| DUPLICATE_ATTEMPT | Dedupe bằng idempotency key; không log thêm |
| REVISION_CONFLICT | Refresh card/queue; không ghi đè lịch mới |
| SOURCE_REMOVED | Không học từ source khác; skip/finish có thông báo |
| AUDIO_NOT_AVAILABLE | Thẻ chữ vẫn học; Listening Retry/Skip/đổi mode |
| AUDIO_GENERATION_FAILED | Giữ đúng thẻ, không tự Again; không phát audio muộn |
| CLOCK_INVALID | Chặn scheduled commit nếu thời gian trước last review; không thay due |
| SESSION_INTERRUPTED | Continue từ committed snapshot; không review thừa |
| REDUCE_MOTION | Render instant/fade; không thay nghiệp vụ |
| LONG_WORD / LARGE_FONT | Wrap/scroll, rating area không bị che |
| NO_STATS | Chưa có dữ liệu, không 0% giả |

## 12. Subtasks — thứ tự triển khai

| ID | Nội dung | Priority | Phụ thuộc / nghiệm thu |
|---|---|---|---|
| T15.01 | Audit repo + FSRS/animation spike | P0 | Xác nhận adapter offline, build, mapping dữ liệu |
| T15.02 | Data model, migrations, repositories | P0 | Preserve data, unique constraints, rollback tests |
| T15.03 | Source service + auto card generation | P0 | Reader link, dedupe, missing meaning, sense identity |
| T15.04 | Scheduler adapter + queue service | P0 | Due/new, cap, priority, preview, requeue |
| T15.05 | Review transaction, undo, session resume | P0 | Idempotency, practice isolation, interruption |
| T15.06 | Dashboard + Reader virtual deck list | P0 | Entry points, count đúng, empty/error |
| T15.07 | Reader Detail/toolbar + setup sheet | P0 | Source fixed, filter, mode, restore anchor |
| T15.08 | Shared Flashcard Study screen | P0 | EN→VI, VI→EN, quick/verified, rating front/back |
| T15.09 | Motion tokens, 3D flip, transitions, press, progress, undo | P0 | No gesture rating, animation independent of domain |
| T15.10 | Result screen + forgotten practice + basic stats | P0 | Distinguish unique/attempt, next due, return source |
| T15.11 | Vocabulary detail integration + basic settings | P0 | Review status, daily cap, reveal policy, suspend |
| T15.12 | Listening recall + T14 | P1 | Offline audio, cache, rate playback, skip failure |
| T15.13 | Context/cloze + custom decks | P1 | Span correctness, separate context schedule, membership |
| T15.14 | Advanced statistics | P1 | SRS/practice separated, due forecast, Reader filter |
| T15.15 | Haptic, audio animation, celebration + experience settings | P1 | Accessibility, local settings, one-shot celebration |
| T15.16 | QA native, performance, accessibility | P0 gate | Tests after each phase and end-to-end release |

P0 là điều kiện hoàn thành MVP. P1 triển khai sau P0, báo rõ hạng mục chưa xong, không đánh dấu đã pass. Không thêm swipe rating hoặc tự suy luận độ nhớ. Không trì hoãn core vì T14 chưa sẵn sàng; Listening là P1 và cần T14 hoạt động thật.

## 13. Acceptance criteria / QA checklist

### A. Data và Reader scope

- [ ] AC01: Migration trên DB cũ giữ nguyên Reader, bookmark, Vocabulary, tiến độ và dữ liệu audio; chạy lại không tạo bản sao.
- [ ] AC02: Reader A có 24 từ, B 16, 5 sense chung; Recognition toàn app 35 card hợp lệ (giả sử đủ nghĩa); A practice All chỉ 24, B chỉ 16.
- [ ] AC03: Bookmark cùng sense lặp lại trong Reader không nhân card; khác nghĩa không bị gộp theo spelling.
- [ ] AC04: SRS review shared card ở A cập nhật lịch thấy ở B, mặt sau vẫn hiển thị đúng context của Reader được chọn.
- [ ] AC05: Gỡ link A không xóa card còn link B; xóa deck không xóa Vocabulary; archived/suspended không vào queue.
- [ ] AC06: Thiếu nghĩa không tạo card answer giả; người dùng có thể bổ sung từ Vocabulary editor và học sau khi hợp lệ.
- [ ] AC07: Reader S04 vào được học riêng (preview nếu đã có), thoát về đúng vị trí đọc.
- [ ] AC08: SourceId không đổi khi chọn direction, scope, limit hoặc resume; không lấy từ ngoài source để bù số lượng.

### B. FSRS và hàng đợi

- [ ] AC09: Adapter hoạt động trong native release build offline; persist/restore đủ scheduler state sau restart.
- [ ] AC10: Preview bốn rating không mutate card/log; dueAt được tính bằng library, không hardcode.
- [ ] AC11: Scheduled chỉ chọn due/new, ưu tiên learning/relearning rồi review overdue rồi new; future due không tự vào queue.
- [ ] AC12: Mục tiêu ngày hiện có (20 mặc định) tính unique card theo effective scheduled logs, kể cả log T11; practice không tiêu, learning due ưu tiên; undo hoàn lại budget.
- [ ] AC13: Practice All học cả future due và new nhưng không thay FSRS state, dueAt, lapses hoặc scheduled history.
- [ ] AC14: Again trong scheduled chỉ requeue khi dueAt thực sự đến; không lặp ngay ngoài lịch. Waiting UI hiển thị thời điểm đúng.
- [ ] AC15: Practice một lượt/card; học lại nhóm rating cuối Again tạo phiên practice mới đúng subset.
- [ ] AC16: Recognition/Production có lịch độc lập; P1 Listening/Cloze cũng độc lập, Cloze context-specific.
- [ ] AC17: Count UI đúng khi đổi mode/filter/type, thiếu dữ liệu, cap hoặc limit; empty Start disabled.

### C. Flashcard interaction và motion

- [ ] AC18: Trong Quick, cả bốn nút nhấn được ngay khi FRONT, không yêu cầu Show Answer, input hoặc popup xác nhận. Again trực tiếp hoạt động.
- [ ] AC19: Verified nhìn thấy bốn nút nhưng disabled cho đến khi reveal; lật lại vẫn nhớ hasRevealed, thẻ mới reset.
- [ ] AC20: Tap card/nút Reveal lật 3D hai chiều, chữ không ngược/flicker; icon loa/link/input/scroll không lật ngoài ý muốn.
- [ ] AC21: Nhấn Again/Hard trượt trái; Good/Easy trượt phải; cùng duration, không có gesture rating hay phân loại tốc độ/lực vuốt.
- [ ] AC22: Thẻ mới luôn front, có enter animation từ stack, không flash đáp án cũ; rating bar giữ vị trí.
- [ ] AC23: Double tap hoặc hai nút nhấn liên tiếp trong commit/transition chỉ tạo một rating cho attempt; UI không bỏ qua thẻ.
- [ ] AC24: DB fail giữ nguyên thẻ và progress, không success animation; retry không duplicate log.
- [ ] AC25: Kill sau commit nhưng trước animation resume đúng card tiếp theo, không ghi lại lượt cũ.
- [ ] AC26: Undo khôi phục state/queue/log/budget nguyên tử, có animation; practice undo không mutate FSRS.
- [ ] AC27: Reduce Motion/off animation vẫn đủ nghiệp vụ; canceled transition không kẹt UI.
- [ ] AC28: Font lớn, long phrase, screen reader, safe area, dark/light: đọc được nội dung, nút chạm đủ lớn, hidden answer không bị đọc.
- [ ] AC29: Progress unique/attempt/waiting chính xác khi Again lặp, skip hoặc undo; result không dùng % mastery giả.
- [ ] AC30: P1 haptic/celebration có thể tắt, chỉ chạy đúng thời điểm, không chặn CTA hoặc chồng tiếng TTS.

### D. Persistence, audio và kết quả

- [ ] AC31: Pause/restart/resume giữ source, queue order, mode, cursor; thẻ chưa rate không có log.
- [ ] AC32: Gỡ bookmark/chỉnh dữ liệu khi pause được revalidate; không review card ngoài source hoặc ghi đè state mới.
- [ ] AC33: End sớm lưu lượt đã commit, không đánh dấu học hết; back về đúng nơi.
- [ ] AC34: P1 Listening không hiện từ/IPA trước đáp án; Quick rating sau khi audio phát được; lỗi audio Skip không tạo Again.
- [ ] AC35: T14 cache dùng chung, đổi playback speed không gen file mới; callback audio cũ không phát sau khi chuyển thẻ.
- [ ] AC36: Thẻ chữ vẫn học offline khi model chưa tải; không yêu cầu API key, backend hoặc mạng.
- [ ] AC37: Result và stats loại undone/skip, phân biệt practice/SRS và unique/attempt; không dùng số minh họa giả.
- [ ] AC38: Không tự đổi theme/DB/player/navigation không liên quan, không thêm dependency thừa; build/test theo conventions.

### 13.1 Kịch bản kiểm thử bắt buộc

| Scenario | Given | When | Then |
|---|---|---|---|
| Quick recall | Card Recognition FRONT | Nhấn Good, chưa reveal | 1 rating; đúng mode commit; animate phải; sang front mới |
| Verified recall | FRONT, verified | Nhấn rating rồi reveal | Trước reveal disabled; sau reveal rating được commit một lần |
| Reader scope | A 24, B 16, 5 chung | Practice All từ A | 24 thẻ A, không B-only; FSRS không đổi |
| Shared schedule | Shared sense due ở A/B | SRS Good trong A | Due mới phản ánh ở B; context B không đổi |
| Review limits | A có 8 due, 10 new, 6 future; budget còn 11 | Scheduled Due & New | 11 card nếu không có learning due khác; không lấy future |
| Failure | DB commit throws | Nhấn Easy | Thẻ cũ, input và cursor không đổi, retry được |
| Double tap | Same attempt | Nhấn Good hai lần nhanh | 1 log, 1 queue advance |
| Interrupt | Commit xong, animation chưa xong | Kill/relaunch | Resume next committed attempt, không duplicate |
| Learning retry | Again trả due sau 1 phút | Queue còn thẻ rồi hết | Không lặp trước due; waiting/finish đúng |
| Audio race | TTS word A đang gen | Rate A sang B, callback A về | Không autoplay A, B không bị thay đổi |
| Undo | SRS review đã commit | Undo | Khôi phục snapshot nghiệp vụ (revision tăng), append Undo event, budget/cursor đúng |
| Accessibility | Reduce Motion + font scale lớn | Flip/rate/undo | Không chuyển động mạnh; mọi action dùng được |

### 13.2 Benchmark native

Đo trên thiết bị Android/iOS có thể kiểm thử (ghi model máy, OS, RN build mode, số card), gồm: cold/open dashboard với 1.000 và 10.000 card; query source/due; latency commit/rating; thời gian flip/next transition, frame drops/FPS; RAM trong phiên 200 lượt; resume sau kill; T14 audio generation/playback race. Mục tiêu UI responsive, không ANR/crash, không chặn luồng học vì animation. Không đặt báo cáo pass hoặc số FPS giả trước khi đo. Nếu chỉ test emulator hoặc một nền tảng, ghi rõ chưa test thiết bị/nền tảng còn lại.

## 14. Prompt triển khai dành cho Codex

```text
# T15 — Smart Flashcards & Spaced Repetition

Bạn là Senior React Native Engineer triển khai T15 cho GStudy hiện có.
Đọc toàn bộ app-docs/features/T15_Smart_Flashcards.md, app-docs/features/T14_Offline_KittenTTS.md,
app-docs/01–08, features/F01–F08, IMPLEMENTATION_STATUS.md, ui/ và base-docs/, AGENTS.md và source code liên quan.
Không khởi tạo dự án mới, không tự thay kiến trúc, database, theme, player.

Bắt đầu T15.01: audit Reader/Vocabulary relation, sense identity, DB,
navigation, Audio Player, theme và dependencies; spike FSRS/Hermes/Metro
trên native build. Pin version thực tế, báo blocker nếu không tương thích.
Tái sử dụng ReviewCard/ReviewLog/Review route S13, VocabularyOccurrence và Unistyles/Reanimated. Giữ lịch T11, migrate theo §9.3, cập nhật backup. Không giả lập FSRS bằng interval hardcode. Sau spike, triển khai từng
subtask theo §12, test và báo kết quả từng bước.

Yêu cầu bắt buộc:
- Quick Review mặc định: 4 rating luôn dùng được trên FRONT và BACK
  đối với thẻ chữ; không bắt Show Answer hoặc nhập đáp án trước rating.
  Verified là tùy chọn, Listening cần audio thực sự phát được.
- Mỗi Reader là nguồn thẻ tự động từ các từ đã đánh dấu. Từ cùng sense
  và card type dùng chung lịch, không nhân bản dữ liệu. Reader session
  tuyệt đối không lấy card ngoài source. Quay lại đúng vị trí đọc.
- Daily/Scheduled chỉ due/new và cập nhật FSRS; Free Practice mặc định
  của Reader All không cập nhật FSRS, không tiêu daily budget.
- Rating do nút Again/Hard/Good/Easy quyết định; không swipe rating,
  không suy đoán theo tốc độ, lực hoặc hướng vuốt.
- 3D flip, press feedback, exit/enter, progress, undo phải mượt, dùng
  motion tokens, hỗ trợ Reduce Motion. Commit DB thành công trước
  animation chuyển thẻ; không ghi rating trong animation callback.
- Idempotency, atomic commit/undo, queue persistence, resume, source
  revalidation, error handling theo Business Rules và QA trong tài liệu.
- T14: synthesize cố định 1.0x; dùng Audio Player hiện tại để đổi speed,
  không gen audio lại; thẻ chữ vẫn học khi model chưa có.
- UI theo wireframe và component contracts, dùng theme token, shared
  components, i18n, dark mode và accessibility hiện có. Không hardcode
  màu/theme mới, không thêm gesture để rate.

Thực hiện P0 trước, chỉ triển khai P1 khi P0 ổn định. Không mở rộng P2.
Nếu gặp mâu thuẫn với code/tài liệu cũ, báo rõ mapping và lý do, ưu tiên
các quyết định bắt buộc ở §0 cho nghiệp vụ T15, không refactor ngoài scope.

Deliverables: working code; migration; unit/integration/native tests;
UI screens theo state; danh sách file thay đổi; test/benchmark report;
known limitations; acceptance checklist (pass/fail/pending có bằng chứng).
Không đánh dấu T15 complete nếu các AC P0 chưa được xác minh.
```

## 15. Tài liệu tham khảo kỹ thuật và giới hạn

- FSRS TypeScript implementation: https://github.com/open-spaced-repetition/ts-fsrs
- Scheduler API/config reference: https://github.com/open-spaced-repetition/ts-fsrs/blob/main/packages/fsrs/README.md
- Anki Manual — review preferences, giảm chuyển động, thời điểm ôn: https://docs.ankiweb.net/preferences.html
- Anki Manual — thống kê và ý nghĩa các rating: https://docs.ankiweb.net/stats.html
- Anki Manual — checking typed answers (tham khảo, không bắt buộc nhập): https://docs.ankiweb.net/templates/fields.html
- Nội bộ: T14_Offline_KittenTTS.md (tốc độ tổng hợp cố định 1.0x, cache, existing player).

Đã tham chiếu tài liệu upstream để xác định hướng adapter và rủi ro tương thích; chưa chọn/pin phiên bản chạy được trên chính GStudy. Đã đối chiếu bộ 17 tài liệu cũ; chưa có source code và bộ đặc tả UI chi tiết để xác nhận token, route và implementation thực tế. Các số lượng từ, interval trong wireframe, màu, duration, giới hạn ngày và retention là dữ liệu minh họa hoặc default đề xuất được nêu rõ, không phải số đo hay kết quả thuật toán thực tế. T15 là đặc tả triển khai, không phải code đã build hoặc đã QA. Codex phải xác minh spike, mapping và acceptance criteria trước khi đánh dấu hoàn thành.

## 16. Đồng bộ bộ tài liệu hiện có khi triển khai (không tự ghi đè bản gốc)

| File trong repo | Nội dung Codex phải cập nhật |
|---|---|
| `app-docs/07-backlog.md` | Thêm T15 sau T14, phụ thuộc T11/T12 và T14 cho audio P1; thay ghi chú FSRS tương lai bằng phạm vi T15; giữ T13 chưa nghiệm thu nếu chưa có bằng chứng |
| `app-docs/features/F07-review.md` | Quick mặc định cho rate trước reveal, Verified tùy chọn; Reader scope; Practice/SRS; scheduler version và chuyển đổi §9.3; Undo bất biến; giữ nguyên Sổ lỗi sai |
| `app-docs/features/F02-reader.md`, `F03-vocabulary.md` | Lối vào học từ của Material, scope occurrence/version, xử lý thiếu nghĩa và giữ vị trí; giữ auto-save và annotation hiện có |
| `app-docs/03-data.md` | Schema thực tế bổ sung, UTC ISO, owner, migration, card/log/session/undo và backup tương thích |
| `app-docs/04-ux.md`, `ui/04-screens.md`, `ui/02-components.md`, `ui/01-theme.md` | S13 và các điểm tích hợp S04/WordDetail/S16/S17; tokens motion, trạng thái, Reduce Motion, footer cố định, 5 tab không đổi |
| `app-docs/06-testing.md`, `ui/05-ui-qa.md` | Thêm AC T15 và regression T11, restore, F03-A6, cả hai theme, native animation |
| `app-docs/features/F08-settings.md` | Cài đặt ôn, mục tiêu 1–100 giữ nguyên; backup phiên/log/undo; không đổi bảo mật |
| `app-docs/README.md`, `IMPLEMENTATION_STATUS.md` | Link T15, ghi lệnh thực chạy, PASS/FAIL/NOT RUN, blocker native/FSRS và task tiếp |

### Acceptance bổ sung sau đối chiếu (P0)
- [ ] AC39: fixture schema trước T15 có ReviewCard/ReviewLog T11, cả card đã archive; giữ ID, due, lịch sử, vocabulary.status; không tạo Recognition trùng, lịch cũ chỉ đổi sau review mới.
- [ ] AC40: test chuyển lịch theo §9.3 với log đủ/thiếu, restore schema cũ; không fake memory state hoặc reset thẻ đã học.
- [ ] AC41: Undo append event, log gốc bất biến; revision tăng; Home/Progress/budget và history query loại rating đã hoàn tác; restore vẫn đúng.
- [ ] AC42: F03-A6 auto-save bật/tắt, occurrence chưa có nghĩa, nhiều nghĩa, lặp offset, source version mới/cũ, archive, owner/profile khác; không lẫn từ.
- [ ] AC43: backup schema mới và 14–16 theo hợp đồng, giữ card/log/session/undo, rollback khi DB lỗi và giữ media live.
- [ ] AC44: S13 dùng footer cố định và scroll mặt sau hiện có, 5 tab/route không đổi, màu/chữ/token Unistyles, Reanimated có sẵn; test accessibility và chữ lớn.
- [ ] AC45: baseline T11/Sổ lỗi sai vẫn hoạt động; mục tiêu ngày 1–100, mặc định 20, không thay đổi cài đặt cũ.

Không có code nào được sửa bởi bản tài liệu 1.1 này; các file 01–08/F01–F08 người dùng gửi được giữ nguyên. Các thay đổi tài liệu liên kết ở bảng trên là công việc bàn giao của Codex sau khi kiểm chứng implementation.

## 17. Kết quả triển khai trong repo

**PARTIAL.** S13 vẫn là route Review. Reader, preview bài, Chi tiết từ và các lối vào hiện có dùng chung phiên Flashcard. Quick bật đánh giá ngay, Verified chờ lật, Recognition/Production dùng lịch riêng, phiên có tiếp tục, chờ đến hạn, kết quả và học lại nhóm Again. Luyện tự do và Undo bảo toàn lịch SRS theo từng ngữ cảnh. [Migration 17](../../src/data/datasources/local/sqlite/migrations/017-smart-flashcards.ts) và [ADR-0013](../../base-docs/decisions/ADR-0013-smart-flashcard-sessions.md).

| Nhóm | Trạng thái | Bằng chứng hoặc phần chờ |
|---|---|---|
| Reader scope, Quick, Verified, Free Practice, Undo và resume | PASS ở Jest/SQLite | Ca hành vi xử lý đúng phạm vi, đánh giá trước khi reveal, giữ lịch khi luyện tự do, chờ hết hạn mới requeue và append Undo. |
| Backup schema 17 và đọc gói cũ | PASS ở Jest/SQLite | Export/import phiên dở, lịch sử và sự kiện bù; log gốc được giữ, lượt hoàn tác được loại khỏi số liệu hiệu lực. |
| FSRS | PARTIAL | `ts-fsrs@5.2.3` với model FSRS-6 chạy trong Jest. Metro bundle và biên dịch bytecode Hermes thành công. Chưa chạy native release/offline restart nên app vẫn dùng Ebbinghaus T11. Adapter chuyển đổi sẵn sàng ở boundary, chưa kích hoạt hay ghi lại ngày ôn của kho. |
| Motion, safe area, theme và font scale | NOT RUN trên thiết bị | Có lật 3D, hiệu ứng theo rating sau commit, tiến độ và Reduce Motion. Chưa đo fps/latency hoặc nghiệm thu VoiceOver/TalkBack trên thiết bị. |
| Kết quả phiên và phần mở rộng | PARTIAL | Có số thẻ, số lượt, thẻ bỏ qua, số lần theo rating và tập ôn lại. Chưa ghi thời lượng học chủ động. Listening Recall, Cloze, custom deck và trải nghiệm P1 còn chờ. |

T15 hiển thị cấu hình ngay trên route Review và thu gọn tùy chọn nâng cao để có thể bắt đầu với mặc định. Trên nguồn Reader, từ thiếu nghĩa hoặc occurrence chưa xác định được nghĩa có thể mở Chi tiết từ. Chọn lại nghĩa gắn với một lần xuất hiện vẫn dùng luồng lưu từ của Reader.
