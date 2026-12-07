# T20 — Learning Analytics & Study Insights

<!-- feature-meta:start -->
```json
{
  "featureId": "T20",
  "specVersion": "0.1.0",
  "ownerTasks": ["T20"],
  "dependsOn": ["F08_SETTINGS_BACKUP.md", "F02_READER.md", "PRACTICE.md", "F07_REVIEW_MISTAKES.md", "T15_FLASHCARDS.md", "AI_PROVIDER.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

Người học tiếng Anh muốn biết hôm nay nên học gì, đã dành bao nhiêu thời gian, kết quả từng kỹ năng và nên cải thiện gì. T20 nâng cấp Home (Today/S01), Progress (S16), Settings (S17) và navigation hiện có. Không tạo hệ thống thống kê thứ hai. P0: thời gian học local, tổng quan, mục tiêu, streak, biểu đồ, từ vựng/SRS, kỹ năng, lịch sử, nhận xét offline. P1: báo cáo Gemini chủ động theo kỳ, không bắt buộc key hoặc mạng để dùng P0. Không đổi scheduler, không chấm trình độ CEFR, không bắt đăng nhập, không đồng bộ cloud, không triển khai thanh toán trong T20. English-first; giữ scope owner/profile để mở rộng sau.

## 2. Nghiệp vụ

**BR-01 — Navigation và luồng chính.** Root tabs theo thứ tự Today, Library, Vocabulary, Practice, Settings. Progress chuyển thành stack detail độc lập (ẩn bottom bar, Back về Home; entry cũ từ Review/đường dẫn hợp lệ vẫn mở đúng màn). Settings root không có Back giả; các màn con giữ Back. Home có card mục tiêu/tóm tắt, CTA xem chi tiết; giữ tiếp tục đọc, thẻ đến hạn, luyện nhanh và hoạt động gần đây. Không đẩy chart/lịch sử dài lên Home. Không xóa các entry/dữ liệu Progress cũ. Tận dụng T19 onboarding và T16 widget/deep link nếu đã có, không tạo entry trùng hoặc autoplay.

**BR-02 — Đo thời gian có ý nghĩa.** Ghi thời gian thực sự tham gia học, không dùng tổng thời gian mở app, không dùng thời lượng audio source thay cho wall time học. Một owner/profile chỉ có một activity đang được tính tại mỗi thời điểm. Chọn nguồn theo trạng thái thật, không suy ra từ screen mount:

| Hoạt động | Tính | Không tính |
|---|---|---|
| Reader | Foreground, focus, tương tác đọc/chọn chữ/cuộn; tiếp tục tối đa 120 giây kể từ tương tác hợp lệ (kể cả khi đọc tĩnh) | Settings, sheet quản lý, mất focus, idle quá ngưỡng |
| Listening | Audio học thực sự phát; nghe nền chỉ tính khi native xác nhận các khoảng playback thực và có thể reconcile | Loading/TTS generation, pause, buffering, khoảng nghỉ giữa vòng, seek, interruption |
| Speaking / Shadowing | Ghi âm thực, nghe mẫu/nghe lại trong phiên luyện nói, thao tác luyện đang active | Chờ AI, mic chưa được cấp quyền, idle |
| Translation / Dictation | Đọc đề, nhập/sửa câu trả lời, nghe trong Dictation; idle timeout 120 giây | Chờ AI, màn kết quả không tương tác, bỏ máy |
| Flashcard | Phiên ôn/luyện tự do đang có thẻ và hoạt động (lật/chấm/hint); idle timeout 120 giây | Chờ đến hạn, tạm dừng, animation không kéo dài thời gian đo, mở kết quả rồi bỏ máy |

Ưu tiên mode bài tập đang thực hiện (speaking/dictation/translation/review) khi audio phục vụ mode đó; Reader có audio đang phát thì phân vào Listening, không cộng Reader lần nữa. Khi không có mode active mà audio nền hợp lệ đang phát, tính Listening; không chạy bộ đếm nền JS để giả thời lượng. Stop/pause/blur/background/lock/idle/restore/profile switch kết thúc hoặc chuyển đoạn đo, tùy audio thật. Re-enter cần tín hiệu học hợp lệ. Chạm ngoài vùng học, render, polling, animation không reset idle. 120 giây là heuristic P0 có thể tinh chỉnh sau QA, không khẳng định đo được sự tập trung; UI ghi "Thời gian học ước tính theo hoạt động".

Dùng monotonic clock đo elapsed; UTC ISO để đặt mốc lịch. Khi phát hiện đổi giờ hệ thống/zone, đóng đoạn đã xác minh và neo lại; không cộng khoảng mất dấu. Checkpoint gộp tối đa mỗi 30 giây và khi đổi trạng thái, ghi end/elapsed đã xác minh; crash chỉ khôi phục phần đã persist, không suy ra từ now. Không ghi mỗi giây. Nếu chưa có tín hiệu nền native đủ tin cậy ở T16, chỉ tính các khoảng xác minh được, ghi rõ giới hạn; không chặn P0 foreground. Không bịa thời gian học lịch sử trước T20.

**BR-03 — Chỉ số và cách tính.** Range 7/30/90 ngày (gồm hôm nay, từ 00:00 local) và Tất cả; mặc định 7 ngày. Một range dùng chung các tab trừ Heatmap cố định 12 tuần và KPI "hiện tại" ghi rõ. Dùng múi giờ thiết bị tại lúc truy vấn cho mọi dữ liệu, ranh giới UTC theo lịch local (DST/ngày dài ngắn), thời lượng giao với range/ngày; không nhân 24h để chia ngày. So với kỳ trước cùng số ngày, nếu hôm nay chưa hết thì ghi rõ "đến hiện tại" và so cùng mức thời gian trôi qua khi phù hợp. Mẫu số 0 → không hiện phần trăm tăng/giảm; không so thời lượng với kỳ chưa có tracking đầy đủ.

| Chỉ số | Nguồn và công thức |
|---|---|
| Thời lượng | Tổng activeDurationMs của các đoạn không tính trùng; phân theo activity; phần trăm = duration / total, tổng 100% sau làm tròn hiển thị |
| Ngày có học | Một ngày có >=60 giây đo được hoặc ít nhất một sự kiện học bền vững hợp lệ: review rating chưa Undo, attempt submitted, lưu từ qua thao tác học; dữ liệu trước T20 dùng event có thật |
| Streak | Đếm ngày local có học liên tiếp; hôm nay chưa học giữ chuỗi tới hôm qua, mất chuỗi khi bỏ trọn ngày; longest qua toàn bộ lịch sử quan sát được, không tạo ngày giả |
| Mục tiêu | Phút/ngày mặc định đề xuất 20, cho 5–180 phút hoặc tắt; mục tiêu ôn dùng dailyReviewGoal hiện có. Progress = min(1, actual/goal); số thực vẫn hiện khi vượt. Tỷ lệ đạt mục tiêu phút chỉ trên ngày tracking đầy đủ; lịch sử dùng mục tiêu hiện tại và ghi rõ, không giả mục tiêu cũ |
| Từ mới | Đếm UUID mục từ được tạo trong range; không đếm sense, occurrence, restore/archive lại hoặc import duplicate; số từ đang hoạt động là snapshot hiện tại, tách khỏi từ mới lịch sử |
| Ôn thẻ | ReviewLog và practice event thật của T15; tách scheduled/free; lọc Undo/skip, đếm lượt và unique card riêng. Budget hôm nay theo unique scheduled card hợp lệ T15, không lấy tổng lượt |
| Tỷ lệ Nhớ/Dễ | (Good+Easy)/tổng rating hợp lệ, hiển thị n/m và loại phiên; tự đánh giá, không gọi là retention khách quan. Không dùng tốc độ trả lời làm điểm |
| Đọc | Thời lượng Reader; bài hoàn thành theo trạng thái/completion event thật, nếu chỉ có cursor hiện tại thì ghi "Bài đã đọc" hoặc tiến độ hiện có, không suy ra số câu đã đọc từ cursor nhảy |
| Nghe | Thời lượng Listening, số attempt Dictation submitted, độ khớp văn bản local 0–100 riêng; không gộp điểm nghe và AI |
| Nói | Thời lượng Speaking, lượt nộp/luyện có dữ liệu thật, điểm ước lượng AI khi có; không suy ra âm vị hoặc CEFR |
| Dịch | Số attempt Translation submitted, thời lượng, điểm AI tham khảo, nhóm lỗi theo kết quả đánh giá |
| Lỗi | Tách lỗi assessment được phát hiện với Mistake người dùng lưu (open/resolved); chỉ đếm assessment hợp lệ mới nhất mỗi attempt theo timestamp+ID; không đếm lại lỗi khi retry/chấm lại. Nhóm lỗi theo enum source; không tự gán subtype nếu không có dữ liệu |

Attempt chưa chấm vẫn được tính là đã nộp; score null không phải 0, hiển thị số đã chấm/tổng. Điểm trung bình theo từng mode, loại metric, thang điểm và phương pháp tương thích; nếu model/prompt/schema thay đổi đáng kể thì tách series hoặc không so trend. Không cộng điểm các kỹ năng thành "điểm tiếng Anh". Đường cong lãng quên/biểu đồ SRS hiện tại được giữ, gọi là mô hình minh họa hoặc ước lượng theo scheduler thật, không tuyên bố xác suất nhớ cá nhân nếu chưa đo. Lịch sử trước T20 hiện kết quả có thật, cột thời gian thiếu = "Chưa đo", không đổi thành 0.

**BR-04 — Nhận xét offline.** Tạo tối đa 3 insight ưu tiên, kèm chỉ số, kỳ, lý do và CTA tới màn học hiện có. Ví dụ rule đề xuất, tập trung thông tin hữu ích thay vì phán xét:
- >=5 ngày có học trong 7 ngày: ghi nhận tính đều đặn; thời gian tăng/giảm >=15% chỉ so khi đủ hai kỳ tracking, kỳ trước >=30 phút.
- Due hiện tại >0: gợi ý ôn theo lịch; nếu đã hết daily budget nhưng còn due, gợi ý luyện tự do phù hợp, không đổi scheduler.
- >=20 rating hợp lệ và Nhớ/Dễ dưới 60%: gợi ý củng cố nhóm thẻ có Again/Hard, ghi rõ tự đánh giá và số mẫu.
- >=5 bài đã chấm cùng loại, một nhóm lỗi xuất hiện ở >=3 attempt: nêu nhóm lỗi và mở sổ lỗi/luyện lại nếu có route hợp lệ.
- Kỹ năng ít thời gian: chỉ gợi ý khi tổng thời gian >=60 phút trong kỳ và mục tiêu học liên quan đã được người dùng chọn; không suy ra yếu kỹ năng từ thời lượng ít. Không có mục tiêu thì gợi ý đa dạng hóa mang tính tùy chọn.
- Thiếu dữ liệu: "Học thêm vài phiên để GStudy nhận xét chính xác hơn", CTA phù hợp. Không bịa lời khen, không dự đoán trình độ, không gọi AI ngầm.

**BR-05 — Gemini Study Insights (P1, tùy chọn).** Trong Progress có CTA "Phân tích bằng Gemini" cho kỳ đang xem (ưu tiên 7/30 ngày; 90 ngày/Tất cả tổng hợp, không gửi raw log). Hiện preview loại số liệu gửi, ghi rõ key cá nhân và khả năng tốn quota; xác nhận trước gửi theo T05. Không gửi ID, tên, email, API key trong body, nội dung bài, từ/câu trả lời, transcript, audio, ngày giờ chi tiết hay từng sự kiện. AI chỉ diễn giải số liệu và đề xuất kế hoạch, không tự tạo score. Không có key → mở cấu hình nếu người dùng chọn; offline/quota/lỗi → giữ nhận xét offline. Báo cáo có mốc dữ liệu, provider/model/prompt/schema; không tự làm mới; stale hiển thị khi range/dữ liệu đổi. Không thay kết quả đo, không lưu kết quả chấm giả, không tự khởi động bài luyện.

## 3. UI/UX

### Bố cục

Dùng Minimal Learning Workspace, semantic tokens light/dark hiện có, nền neutral, teal chính; số lớn dễ đọc, card border nhẹ, không gradient/shadow nặng. Padding 16, tablet 24/maxWidth theo base, gap 12/16/24, touch >=48 dp, header >=56 dp. Một CTA chính mỗi card, chart dùng semantic palette/legend/nhãn, không chỉ dựa vào màu. Ưu tiên reusable `Screen`, `Card`, `SegmentedControl`, `SectionHeader`, `Progress`, icon/chart primitive hiện có; không thêm UI kit. Các số dưới đây chỉ là wireframe minh họa.

**S01 — Home/Today**

```text
H  GStudy                              [flame] 7 ngày
B  Hôm nay học gì?
   ╭ Mục tiêu hôm nay                         › ╮
   │ 18 / 30 phút                 60%           │
   │ ━━━━━━━━━━━━━░░░░░                         │
   │ T2  T3  T4  T5  T6  T7  CN                 │
   │ ✓   ✓   ✓   ✓   ●   ·   ·                  │
   │ 12 thẻ đã ôn   8 từ mới   3 bài đã nộp     │
   │        Xem tiến độ chi tiết ›              │
   ╰────────────────────────────────────────────╯
   Tiếp tục học                                 ›
   [Bài đang đọc · câu 12/25 · progress]
   [Ôn tập từ vựng · 24 thẻ đến hạn]          ›
   Luyện tập nhanh
   [Nghe] [Shadowing] [Dịch] [Flashcard]
   Hoạt động gần đây                            ›
F  Hôm nay | Thư viện | Từ vựng | Luyện tập | Cài đặt
```

Card goal cả vùng hoặc CTA rõ ràng vào Progress; không đặt button lồng trong vùng bấm. Tuần mini dùng ngày có học (check), hôm nay có ring, ngày tương lai nhạt; phân biệt ngày đạt mục tiêu qua nhãn nếu có. Nếu chưa đo, hiện "Bắt đầu học để ghi thời gian"; nếu mục tiêu tắt, hiện phút hôm nay không có tỷ lệ. Dữ liệu hôm nay tối giản, không biểu đồ nặng. CTA tiếp tục, ôn, luyện giữ contract route hiện có.

**S16 — Progress detail** (root stack detail, ẩn bottom nav)

```text
H  < Tiến độ học tập                 [ngày / bộ lọc]
B  [7 ngày] [30 ngày] [90 ngày] [Tất cả]
   [Tổng quan] [Từ vựng] [Kỹ năng] [Lịch sử]
   ─────────────────────────────────────────────
   Nội dung tab đang chọn (cuộn độc lập phù hợp base)
```

Range và tab giữ state khi mở detail rồi Back; chuyển tab không reset range, chỉ load tab đang chọn. Trên màn hẹp/font lớn dùng control cuộn ngang có selected/accessibility rõ, không ép label bị cắt. Header sticky vừa đủ; không chồng hai toolbar cứng làm mất không gian. Các tab có nhiệm vụ:

| Tab | Thứ tự nội dung và tương tác |
|---|---|
| Tổng quan | KPI 2x2 thời gian/ngày học/từ mới/bài nộp; bar chart phút mỗi ngày + goal line có nhãn; phân bổ thời gian dạng thanh/donut đơn giản có legend và số phút; heatmap 12 tuần, current/longest streak; nhận xét offline và CTA; P1 Gemini dưới insight. 7/30 ngày dùng cột ngày, 90/tất cả gộp tuần/tháng và ghi đơn vị, không render hàng nghìn điểm |
| Từ vựng | Tổng active vocabulary, due hiện tại, từ mới trong kỳ, scheduled/free lượt ôn, unique card, Nhớ/Dễ kèm n; breakdown trạng thái new/learning/familiar/mastered theo status thực (tự đánh dấu); rating distribution; giữ đường cong lãng quên/biểu đồ và entry hiện có; nhóm thẻ cần ôn (bounded, CTA Review/WordDetail) |
| Kỹ năng | Card Đọc/Nghe/Nói/Dịch: phút, số attempt/bài hợp lệ, score/metric riêng nếu có, n mẫu; mở detail kỹ năng hoặc section mở rộng để xem trend/lịch sử đúng mode. Nhóm lỗi có số lượng + denominator và CTA Sổ lỗi sai; không dùng biểu đồ radar giả điểm tổng |
| Lịch sử | Filter tất cả/đọc/nghe/nói/dịch/ôn; group ngày, list phân trang, row icon loại, tên bài nếu có, thời lượng hoặc chưa đo, kết quả đúng nguồn; mở PracticeResult bằng attemptId, Review result nếu có route, Reader nếu material/version hợp lệ; snapshot cũ không mở nhầm bài mới |

Chart tương tác chạm điểm/ngày hiển thị tooltip gọn với ngày, phút/số mẫu; Heatmap tap mở lịch sử lọc ngày, không tạo calendar màn riêng. Không gesture bắt buộc để xem số; có accessible summary và danh sách ngày khi cần. 320/390/430dp và tablet/font 1.5–2: cards 2 cột khi đủ, 1 cột nếu chữ lớn, chart không cắt trục; animation đơn giản, Reduce Motion. Không dùng màu đỏ cho ngày không học để tránh tạo áp lực.

**S17 — Settings root tab.** Giữ các route và chức năng thật. Nhóm Học tập (mục tiêu phút/ôn), Tài nguyên offline (Dictionary Basic/Full, TTS nếu đã có), AI (Gemini), Giao diện, Tiện ích (Widget/Live Activity), Dữ liệu (backup/restore), Ứng dụng (phiên bản/giấy phép nếu có). Không tạo link giả cho chức năng chưa sẵn sàng. Không thêm paywall trong T20. Các màn form vẫn là stack detail; dùng preference hiện có, không ép save chung nếu hiện tại lưu từng field.

### Thao tác

Home → card Progress → chọn range/tab → tap bar/heatmap/skill/history → drill-down đúng scope → Back giữ filter. Insight CTA mở Review, Practice hoặc Mistakes theo dữ liệu thật; nếu chưa có entry phù hợp thì mở màn danh sách, không tự gửi/chấm. Đổi mục tiêu trong Settings validate, commit trước refresh Home; đổi range hủy/ignore request cũ. P1: chọn phân tích Gemini → preview dữ liệu → consent → loading/cancel → report ngắn gồm điểm tốt, điểm cần chú ý, kế hoạch 1–3 việc; xem nguồn chỉ số và thời điểm; "Phân tích lại" rõ ràng, không chạy tự động khi focus. Không bắt buộc người dùng chờ AI.

### Trạng thái

Initial skeleton đúng bố cục; loaded-zero thật (0 phút, 0 bài nếu DB trả 0), historical-unmeasured riêng, partial/missing metric với nhãn, no-data CTA, filtered-empty + đổi filter, loading range giữ dữ liệu cũ nhưng ghi đang cập nhật, lỗi DB inline retry, không thay lỗi bằng 0. Chart thiếu dữ liệu không vẽ giả. AI unavailable/config/offline/loading/canceled/error/stale/success độc lập với local summary. Back/restore/profile change fence callback, không hiển thị dữ liệu profile cũ. Accessibility labels có ngày/số/đơn vị, tab selected, chart summary, focus sau sheet; không clipping dark/light/font lớn.

## 4. Dữ liệu và tích hợp

**Reuse** F08 owner/profile/settings, ReadingProgress/material, Vocabulary/Sense, ReviewLog/Undo và free-practice events thật T15, PracticeAttempt/Assessment/Mistake. Source là bằng chứng schema; map adapter theo contract thật, không tạo bản sao score/log hay đếm từ UI. T20 sở hữu tracking và read model analytics. `study_sessions` là tên logic đề xuất (reuse entity tương đương nếu có), mỗi row là đoạn active liên tục, cùng owner/profile/activity, có thể có `sessionId` logic để gom UI:

| Field | Contract |
|---|---|
| id, ownerId, languageProfileId | UUID theo Data Contract; scoped relation; id ổn định cho checkpoint/reconcile |
| activityType | reading/listening/speaking/translation/dictation/review; enum nhỏ, thêm mode khi có nghiệp vụ |
| materialId, practiceSessionId, sourceSessionId | nullable, link nếu có thật; không FK bắt buộc tới tài nguyên bị gỡ; giữ lịch sử an toàn |
| startedAt, endedAt | UTC ISO; endedAt là mốc active cuối đã xác minh, không phải thời điểm restore; không có đoạn mở vô hạn |
| activeDurationMs | int không âm, đo monotonic; cùng đoạn active liên tục nên có thể clip theo thời điểm lịch; không dùng now-start khi recovery |
| lastCheckpointAt, revision, createdAt, updatedAt | theo base; idempotent ghi cumulative, cập nhật đúng revision, không cộng lại delta đã persist |

Chia đoạn khi đổi loại, pause, idle, focus, profile, thay đổi đồng hồ và ngày nếu phù hợp; chỉ persist positive duration. Native audio nếu có interval/checkpoint đáng tin cậy: receipt idempotent `(owner, profile, nativeSessionId, sequence)` hoặc reuse mechanism hiện có, reconcile chỉ phần chưa tính, không double count JS. Không bridge SQLite từ extension. Không thêm native event stream phức tạp khi không cần; ghi rõ giới hạn nếu chưa có background truth. Một checkpoint đang ghi và queue bounded, flush trước snapshot/restore theo lifecycle. Migration next registry thực tế, không đặt số trước; fixture DB cũ, rollback/FK check, không backfill duration ảo. Tracking bắt đầu tại `trackingStartedAt` local per owner/profile (UTC, có thể lấy metadata/migration actual); backup giữ mốc và các đoạn đã persist, không tính khoảng thiếu hoặc nhập ngày tương lai bất hợp lệ.

Settings additive `dailyStudyGoalMinutes` nullable (null=tắt, mặc định mới/cũ 20 nếu chưa có goal T19 tương đương), range 5–180 int; reuse trường có contract tương đương nếu có. Không đổi `dailyReviewGoal`. Backup thêm study sessions và goal/mốc tracking, nâng version theo contract F08; restore cũ không session vẫn đọc được, dùng mặc định; flush/cancel tracking và AI trước restore, fence thế hệ sau restore. Không nhập quyền trả phí, credential, cache hoặc native checkpoint vào backup. Không xóa dữ liệu gốc để tái tính thống kê.

**Analytics read model** (`getTodaySummary`, `getProgressSummary(range)`, `getVocabularyStats`, `getSkillStats`, `getHistoryPage`, `getDayDetail`, `getInsights`) chỉ là tên logic; dùng query SQL parameterized/index theo owner/profile/date/activity, aggregate trước khi map; range và time zone chuẩn hóa một lần, snapshot thống nhất hoặc generation invalidate khi mutation. Home/Progress dùng chung định nghĩa KPI, không copy công thức vào UI. Index gợi ý `(owner_id, language_profile_id, started_at)`, index activity nếu query plan cần; không thêm index dư. Lịch sử keyset `(timestamp,id)` hoặc cơ chế hiện có, page 20–50, gộp nhiều nguồn bằng key ổn định, không hiển thị cùng attempt hai lần chỉ vì có session duration. Đọc/từ archive không làm mất lịch sử đã ghi. Ngày chưa track chỉ tính event có thật; thời gian phần cũ null.

**Gemini P1: payload tối thiểu (ví dụ schema logic, không phải dữ liệu thật).** Đầu vào do aggregate local sinh, không gửi raw rows. `comparison` null khi thiếu kỳ, `meanScore` null khi thiếu đánh giá; map locale bản địa hóa. Giới hạn request JSON đề xuất 16 KiB, response theo T05 max 64 KiB, tối đa 3 nhận xét/3 đề xuất; không thêm model/dependency nếu provider đang có đủ khả năng.

```json
{
  "schemaVersion": 1,
  "periodDays": 7,
  "targetLanguage": "en",
  "responseLocale": "vi",
  "dataQuality": {"trackedDays": 7, "comparablePreviousPeriod": true},
  "goal": {"dailyMinutes": 30, "dailyReviewCards": 20, "focus": "communication"},
  "activity": {"totalMinutes": 222, "activeDays": 7, "goalDays": 4,
    "minutesByType": {"reading": 78, "listening": 35, "speaking": 33, "translation": 22, "dictation": 12, "review": 42}},
  "vocabulary": {"newWords": 86, "dueNow": 24, "scheduledRatings": 215,
    "freeRatings": 0, "uniqueScheduledCards": 180,
    "ratingCounts": {"again": 20, "hard": 19, "good": 142, "easy": 34}},
  "skills": [{"mode": "dictation", "submitted": 8, "scored": 8,
    "metric": "textMatch", "meanScore": 82},
    {"mode": "translation", "submitted": 15, "scored": 10,
    "metric": "aiEstimate", "meanScore": 76}],
  "errorGroups": [{"type": "grammar", "distinctAttempts": 5, "count": 7}],
  "comparison": {"previousMinutes": 188, "previousActiveDays": 5}
}
```

Không gửi goal.focus nếu chưa chọn. Không cung cấp thời điểm tuyệt đối, ID/PII. Validation: count nonnegative int; score finite 0–100 hoặc null, sample denominator rõ; minutes nonnegative, kiểm đối chiếu tổng, không gửi metric incompatible hoặc kỳ thiếu tracking như 0. Dùng enum thật, không tự invent subtype. Response đề xuất `{summary, observations:[{kind, text, metricRefs}], actions:[{activityType, minutes, reason, metricRefs}], limitations:[]}`. `metricRefs` allowlist tới chỉ số đầu vào; `minutes` integer 1–60; action tối đa 3, tổng trong goal hợp lý nếu có, không gắn ID/route tùy ý từ model. Validate bounds, text length, enum, refs tồn tại; render plain text, không thực thi chỉ dẫn/HTML/link. Prompt: chỉ dựa vào số liệu, nêu thiếu mẫu, phân biệt self-rating/textMatch/AI estimate, không suy ra CEFR, không hứa kết quả, trả JSON schema và ngôn ngữ UI. Nếu thiếu dữ liệu, nói chưa đủ, không tự điền. UI hiển thị số thật từ read model, không lấy KPI do AI sinh. Tận dụng T05 transport/BYOK, consent, timeout/cancel, no silent retry; report ephemeral hoặc lưu snapshot nhỏ theo scope/prompt/schema/input hash nếu có nhu cầu thật, không dùng AICache đánh giá sai contract; không cần lưu thêm nếu P1 chưa triển khai. Dữ liệu đổi → report stale; không tự gửi lại.

## 5. Thiết kế kỹ thuật

### Component và state

Tận dụng Home, Progress, Settings hiện có; giữ 5 tabs, route typed và IDs. Screen Progress sở hữu selected range/tab, drill-down; tách component theo vùng có trách nhiệm: `overview`, `vocabulary-stats`, `skill-stats`, `history-list`, `insight-card`, `activity-heatmap`, `study-time-chart` (tên minh họa, map source). Home goal card riêng, Settings study-goal row. Không tạo shared chart framework nếu base đủ; reuse chart/forgetting curve và shared primitives, không nhồi mọi query/hook vào một ViewModel. Tracking một owner service theo lifecycle, inject clock/activity signal/DB ports, không timer theo từng screen. State đọc analytics và state đo độc lập; không publish tick global mỗi giây, UI cập nhật local khi cần; mutation invalidate theo generation. Logic công thức/insight pure testable, không SQL/UI trong domain, không gọi Gemini trực tiếp từ component. Test riêng tại `screens/<screen>/__test__/`, test domain/repo theo owner, reuse harness và mock boundary.

### Lifecycle và chất lượng

Không query toàn lịch sử ở boot; Home chỉ summary hôm nay/tuần mini + entry hiện có; Progress load active tab, chart buckets bounded (ngày/tuần/tháng), heatmap 84 ô, lịch sử virtualized, page 20–50. Không N+1 attempt/review, không load audio/text cho chart, không scan mọi từ để tính due nếu query có index. Checkpoint gộp, serialize writes; nếu thất bại giữ UI không chặn học, retry bounded theo lifecycle và ghi rõ phần chưa lưu; không chế ra thời gian từ khoảng lỗi. Restore/owner switch/route reset đóng đúng owner và hủy callback cũ. Không auto-refresh Gemini, không tải thêm dữ liệu mạng khi Home mở.

Mục tiêu kỹ thuật đề xuất: Home summary p95 <=100ms warm; Progress active tab <=300ms warm trên release fixture 10k vocab, 20k senses/cards, 50k review events, 10k attempts, 10k đoạn học; chart first render không block tương tác, không phát sinh JS long task >100ms; Reader/audio/Review regression và RAM không tăng đáng kể (mục tiêu <=10% so cùng workload). Đo bằng môi trường thực tế khi khả thi, không khẳng định SLA nếu chưa đo; thiếu thiết bị ghi NOT RUN và tiếp tục code. Không bỏ safety, migration hoặc kiểm thử để đạt số. Không thêm SDK analytics/telemetry; mọi thống kê mặc định local.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T20.01 | Tracking activity/clock, migration, checkpoint và backup | none | AC-01, AC-02 |
| T20.02 | Aggregate và read models, công thức KPI/streak/history | T20.01 | AC-03, AC-04 |
| T20.03 | Navigation đổi Settings thành root, Progress stack, giữ route cũ | none | AC-05 |
| T20.04 | Home goal summary, mục tiêu Settings, empty state | T20.02, T20.03 | AC-06 |
| T20.05 | Progress 4 tab, chart/heatmap/skill/history, giữ nội dung cũ | T20.02, T20.03 | AC-07, AC-08 |
| T20.06 | Insights offline, CTA và regression toàn luồng | T20.04, T20.05 | AC-09, AC-10 |
| T20.07 | P1 Gemini Study Insights, preview/consent/report | T20.06 | AC-11 |

## 7. Nghiệm thu và kiểm thử

- AC-01 — Thời gian chỉ tính hoạt động thật, không trùng và không dựa vào wall-clock chênh lệch. Kiểm thử: fake monotonic, Reader idle, vừa nghe vừa đọc, dictation/speaking audio, pause, seek, buffer, chờ AI, background, đổi giờ, midnight/DST, crash/reopen; nếu native chưa chứng minh interval thì không cộng nền.
- AC-02 — Tracking bền vững, không mất dữ liệu cũ. Kiểm thử: duplicate checkpoint/reconcile, storage fail, retry, restore cũ/mới, rollback, profile scope, không fake duration trước migration, đóng phiên khi restore, FK fixture thật nếu có.
- AC-03 — KPI chính xác theo kỳ/scope. Kiểm thử: fixture có duplicate từ, nhiều sense, archived từ, Undo, free/scheduled, score null, retry assessment, kỳ trước zero, partial tracking, range boundary; Home và Progress khớp.
- AC-04 — Mục tiêu, streak và Heatmap không thổi phồng. Kiểm thử: 59/60 giây và event hợp lệ, hôm nay chưa học, bỏ trọn ngày, longest, giờ local, tắt/đổi goal, ngày cũ chưa track, data empty.
- AC-05 — Navigation giữ đủ tính năng cũ. Kiểm thử: 5 tabs thứ tự mới, Home mở Progress không bottom bar, Back về đúng Home, Review/entry cũ hợp lệ, Settings root và detail, Widget/deep link T16 đang có không hỏng; không route trùng.
- AC-06 — Home nhanh và actionable. Kiểm thử: goal progress/tuần/đã ôn/từ mới/bài nộp dùng dữ liệu thật, empty/partial/error, CTA đọc tiếp/ôn/luyện, chỉnh goal và restart; không mount chart nặng ở boot.
- AC-07 — Progress đủ 4 tab và giữ chart/SRS/lịch sử hiện có. Kiểm thử: chuyển range/tab, stale result, chart tooltip/heatmap, due và Nhớ/Dễ đúng denominator, đường cong lãng quên giữ nhãn đúng, skill metric tách, theme/font/a11y.
- AC-08 — Lịch sử đúng entry và không mất snapshot. Kiểm thử: phân trang, filter ngày/loại, mở attempt/result, bài nguồn sửa/archive, session/attempt không nhân đôi, không lỗi nếu source thiếu.
- AC-09 — Nhận xét offline có dữ liệu và hành động hữu ích. Kiểm thử: từng ngưỡng BR-04, sample nhỏ/no data/no goal, rating tự đánh giá, lỗi nhóm lặp, due budget, CTA hợp lệ; không bịa trình độ/điểm.
- AC-10 — Không làm chậm luồng học và không thêm network mặc định. Kiểm thử: fixture mục 5, query plan, boot/Reader/Review/audio regression, theme và native smoke khi có thiết bị, không gửi dữ liệu/AI ở Home; ghi PASS/FAIL/NOT RUN thực tế.
- AC-11 — P1 Gemini dùng aggregate và consent, kết quả có giới hạn. Kiểm thử: inspect payload không raw text/audio/ID/secret, preview/cancel, provider fake, quota/offline/schema sai, stale range, response refs/enum/bounds, report không thay KPI, local insights vẫn chạy; Gemini thật/native khi có quyền và môi trường.

## 8. Quyết định và giới hạn

Chủ dự án đã chọn hướng đổi tab Progress thành Settings, Home summary → Progress detail và 4 tab nội bộ; T20 thay đúng delta S01/S16/S17 của F08 và navigation trong DESIGN_SYSTEM/UI_UX khi triển khai. Đồng bộ các dòng mô tả 5 tabs/header/entry cũ liên quan trong source docs hiện tại, giữ hợp đồng backup, PracticeResult, Review và widget. Không rewrite docs ngoài phần bị ảnh hưởng. T20 độc lập T17/T18/T19/T21; chỉ tích hợp các entry đã có. P1 Gemini được yêu cầu thiết kế, không chặn P0; giữ BYOK T05, không thêm paywall. Ngưỡng idle/goal/insight/perf là mặc định đề xuất để triển khai, có thể tinh chỉnh theo test thực; chưa có source app hiện tại, chưa xác minh tên API, chart/undo event schema, playback background signal hoặc benchmark. Không tạo số giả. Rollback có thể disable analytics/AI và giữ toàn bộ dữ liệu học/session, không downgrade DB hoặc xóa lịch sử. Triển khai theo Rules Lite: đọc phần liên quan, code/test trực tiếp, không dừng chỉ vì thiếu native QA. Status duy nhất tại IMPLEMENTATION_STATUS.
