# T23 — Thông báo và nhắc nhở học tập local

<!-- feature-meta:start -->
```json
{
  "featureId": "T23",
  "specVersion": "0.8.7",
  "ownerTasks": ["T23"],
  "dependsOn": ["F04_TRANSLATION.md", "F05_LISTENING.md", "F06_SPEAKING.md", "F08_SETTINGS_BACKUP.md", "F07_REVIEW_MISTAKES.md", "T15_FLASHCARDS.md", "T20_LEARNING_ANALYTICS.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

P1 trước Store nếu còn thời gian; không chặn v1.0. T23 cung cấp **một nhóm nhắc học tập thống nhất**, bao gồm học hằng ngày, ôn từ đến hạn, mức độ siêng năng và nguy cơ đứt chuỗi streak. Không có công tắc hay giờ nhắc ôn riêng: mọi nội dung dùng chung một cấu hình nhắc nhở, được chọn theo trạng thái học thực tế và **ưu tiên một việc cụ thể có thể làm ngay** (dịch, nói, nghe chép chính tả, ôn từ). Bên cạnh đó có **cảnh báo quan trọng trong ứng dụng**, không thuộc nhóm nhắc học và không có công tắc tắt trong app.

Thông báo ngoài ứng dụng là local notification iOS/Android, không server, Gemini, account, quảng cáo hoặc remote push. Giữ Home/Progress và định nghĩa streak thuộc T20, due/review thuộc T15; T23 chỉ đọc, không tính lại các chỉ số. Không tạo notification feed/campaign, không làm streak reward mới. Thực hiện sau T21 theo roadmap; tận dụng implementation hiện có, không rewrite/audit toàn app.

## 2. Nghiệp vụ

### BR-01 — Một nhóm nhắc học và ôn tập, mặc định bật

- Preference `studyRemindersEnabled` **mặc định `true` trên cài đặt mới**; chỉ một công tắc **“Nhắc nhở học tập”** và **khung giờ nhắc học** mặc định **08–21 giờ local**. Hai select chọn giờ tròn trong 07–21, không nhập phút; giờ bắt đầu không lớn hơn giờ kết thúc. Hai đầu đều là giờ có thể nhắc; trùng giờ chỉ có một mốc/ngày, không có khung qua đêm. Người dùng có thể tắt/bật, đổi khung giờ; số lượt tự điều chỉnh theo tiến độ học. Không có `reviewEnabled`, `reviewLocalTime` hay switch streak độc lập trong UI mới.
- **Mặc định bật không đồng nghĩa đã được cấp quyền OS**: không tự bật quyền, không gửi khi chưa được OS cho phép. Tự động xin quyền **chỉ tại Home chính** sau khi Home thực sự focus, app foreground và hoàn tất onboarding/download/setup; không xin ở splash, onboarding, màn tải dữ liệu hay bất kỳ màn học nào. Không chặn học nếu từ chối. Preference vẫn `true` khi denied nhưng trạng thái hiển thị **“Chưa cấp quyền thông báo”**, không hiển thị “Đang hoạt động”. Không lặp prompt khi denied; có CTA mở OS Settings.
- Tắt công tắc phải hủy các lịch thuộc nhóm nhắc học ngay; không tác động cảnh báo quan trọng hoặc thông báo module khác. Bật lại kiểm tra quyền thật và reconcile. Với thiết bị nâng cấp từ schema cũ, migration rõ ràng: nếu đã có lựa chọn nhắc học cũ thì **giữ lựa chọn tắt/bật của người dùng**; chỉ áp dụng mặc định `true` khi chưa từng có preference. Không tự bật lại sau khi người dùng đã tắt. Restore/reinstall phải tuân thủ trạng thái permission thực tế và quy tắc an toàn owner/profile; không giả định quyền được khôi phục.

### BR-02 — Nhắc một việc cụ thể, đúng ngữ cảnh

**Một notification = một đề xuất hành động có thể thực hiện ngay**. Ưu tiên hoạt động có học liệu hợp lệ, route hiện hữu và capability khả dụng: **dịch (F04), luyện nói (F06), nghe chép chính tả (F05), ôn từ (T15)**. Không tạo bài tập giả, không tự sinh học liệu/voice bằng AI trong background, không đề xuất nói khi không có nguồn phù hợp hoặc capability cần thiết. Nếu không có hoạt động đủ điều kiện, fallback về Today với copy trung tính hoặc bỏ slot; không dùng câu rỗng “Đến giờ học” làm mặc định khi có việc cụ thể.

**Điều kiện chọn và loại trừ:**

1. Đọc snapshot theo owner/profile và thời điểm cập nhật từ module sở hữu; chọn trong danh sách ứng viên đã được xác nhận có thể mở. Ôn từ chỉ khả dụng nếu T15 có review phù hợp; dịch/nói/nghe chỉ khả dụng khi có nguồn bài/segment và route hợp lệ. Không tự coi mọi tài liệu là đã có audio, transcript hoặc quyền microphone.
2. Loại hoạt động **đã hoàn thành trong ngày** nếu module owner cung cấp tín hiệu hoàn thành đáng tin cậy. Với module chưa có contract hoàn thành theo ngày, **không suy diễn** từ việc đã mở màn, phát audio, bắt đầu nháp hay bấm notification; chỉ có thể luân phiên gợi ý mà không tuyên bố “chưa làm”. Không bổ sung bộ đếm bài dịch/nói/nghe mới trong T23.
3. Ưu tiên thẻ ôn đến hạn thật khi có; nếu sắp mất streak thì chọn **một hoạt động đủ điều kiện** để giữ chuỗi, gắn lời nhắc streak vào chính hành động đó. Nếu chưa học hôm nay, chọn một việc ngắn khả thi; nếu đã học nhưng chưa đạt mục tiêu phút, công nhận tiến độ và gợi ý thêm việc. Luân phiên kỹ năng để tránh lặp nhưng **độ khả dụng và tính đúng** cao hơn rotation. Khi không đủ dữ liệu, dùng lời mời làm một hoạt động sẵn có, không khẳng định tình trạng học.
4. Khi T20 xác nhận đã đạt mục tiêu ngày và T15 không còn due, bỏ các lời thúc giục còn lại khi có thể. Nếu vẫn còn due thật, có thể nhắc ôn trong giới hạn. Không gửi thông báo nói “chưa học”, “còn 1 bài”, “sắp mất streak” khi không có bằng chứng tương ứng.
5. Thông báo đã schedule khi app đóng có thể stale. Với lịch dài hạn, chỉ dùng copy không khẳng định số liệu/tình trạng chưa thể cập nhật; reconcile khi foreground hoặc có event phù hợp. Không hứa OS tự hủy ngay khi người dùng hoàn thành bài trong lúc app không chạy.

**Phân biệt gợi ý và mục tiêu:** Hiện T20 có mục tiêu **phút học**, T15 có **số thẻ ôn**; chưa mặc định có mục tiêu ngày theo **số bài dịch/nói/nghe**. “Hôm nay thử hoàn thành 1 bài dịch ngắn” là **gợi ý học**, không phải “còn 1 bài dịch để đạt mục tiêu”. Chỉ dùng “còn N bài nói/dịch/nghe để đạt mục tiêu” sau khi feature owner định nghĩa và cung cấp goal + progress + completion contract tương ứng, được kiểm thử riêng. T23 không tự thay đổi cách T20 tính streak/ngày hợp lệ.

**Điều hướng:** Thân notification và action (nếu OS hỗ trợ) mở đúng luồng chuẩn bị tương ứng theo route thực tế: dịch → F04; nói → F06; nghe chép chính tả → F05; ôn từ → T15. Guard owner, học liệu bị xóa, capability và route stale; fallback Today có giải thích phù hợp. Không tự phát audio, bật mic, bắt đầu session, nộp bài hay rating. Nút action ngoài OS là progressive enhancement; nếu không hỗ trợ, chạm thân vẫn mở đúng luồng. T29 sở hữu phần mở rộng action/category cụ thể, tránh tạo hai hệ thống action cạnh tranh.

### BR-02A — Tự điều chỉnh câu chữ theo tình huống (bắt buộc)

- **Không dùng một danh sách câu cố định rồi chọn ngẫu nhiên.** T23 phải xây dựng lời nhắc theo pipeline xác định: `snapshot thực tế → xác thực độ mới và độ tin cậy → chọn tình huống → chọn hoạt động khả dụng → chọn mức thúc đẩy theo ngữ cảnh → dựng title/body/action → kiểm tra nội dung → schedule`. Thư viện câu được khóa trong `T23_REMINDER_CONTENT.vi.json`; không được tự sáng tác câu.
- **Các tín hiệu được phép sử dụng:** thời điểm local (sáng/chiều/tối, gần hết ngày), hôm nay đã học hay chưa, số phút học và mục tiêu phút thực tế, due count thực tế, streak hiện tại và nguy cơ đứt streak do T20 xác nhận, lịch sử hoạt động gần đây **nếu owner có contract**, học liệu và khả năng mở luồng F04/F05/F06/T15, hoạt động đã hoàn thành **nếu có tín hiệu đáng tin**, lần nhắc gần nhất, tần suất và quiet hours. Không suy đoán người dùng đang rảnh, lướt điện thoại, cố tình trì hoãn hoặc “hôm qua cũng nói thế” nếu không có dữ liệu.
- **Nội dung thay đổi thực sự theo ngữ cảnh:** cùng hoạt động “ôn từ” có thể là lời mời nhẹ nhàng buổi sáng, lời thúc giục khi tối chưa học, lời bảo vệ streak nếu có nguy cơ, hoặc lời công nhận đã học rồi và gợi ý ôn thêm khi có due. Không gắn câu streak vào người không có streak cần bảo vệ; không dùng câu “chưa học” sau khi đã có phiên học hợp lệ.
- **Ưu tiên tín hiệu:** (1) quyền/quiet hours và khả năng mở luồng; (2) loại trừ việc đã hoàn thành có chứng cứ; (3) due thật và nguy cơ mất streak; (4) chưa học/gần hết ngày; (5) thiếu phút mục tiêu; (6) gợi ý hoạt động phù hợp/luân phiên. Khi nhiều tín hiệu cùng đúng, **gộp thành một lời nhắc có một CTA**, không gửi nhiều thông báo cạnh tranh. Nếu đã đạt mục tiêu và không còn due, ưu tiên không gửi lời thúc giục.
- **Thành phần copy:** title nêu rõ tình huống hoặc hành động; body nói **một việc cụ thể có thể làm ngay** và lý do ngắn; action trỏ đúng hoạt động đã chọn. Có thể biến đổi cấu trúc câu và mức độ mạnh mẽ, không chỉ thay số. Tên hoạt động, số phút, số thẻ, streak chỉ chèn khi được xác minh; fallback không số và không khẳng định tiến độ. Không dùng một câu áp dụng cho mọi khung giờ.
- **Giọng điệu tự động, không có setting tone:** sáng tích cực; trưa/chiều cà khịa vừa phải nếu chưa học; tối mạnh mẽ nếu xác nhận chưa học/nguy cơ mất streak; đang học đều thì công nhận; đã đạt mục tiêu thì ngừng thúc học; vừa đứt streak thì động viên. Tần suất không quyết định giọng điệu. Không cà khịa cảnh báo quan trọng.
- **Tránh nhàm chán:** lưu tối thiểu metadata của các thông báo T23 đã lên lịch/đã chọn (scenario, activity, template/variant ID, ngày local, revision) để tránh lặp liên tục; không lưu nội dung học riêng tư. Rotation là yếu tố phụ, không được lấn át độ chính xác. Nếu không có phương án an toàn, dùng fallback trung tính hoặc bỏ slot.
- **Local-first, offline:** ưu tiên `rule-based composer` + các cụm câu/biến thể được biên soạn bằng tiếng Việt; không yêu cầu Gemini, network hay mô hình AI chạy nền để “tự chỉnh câu”. Nếu sau này thêm AI copy generation thì phải có spec/consent/chi phí/kiểm soát nội dung riêng; không nằm trong T23. Việc “tự chỉnh” ở MVP là **biến đổi có điều kiện dựa trên dữ liệu**, không phải sinh văn bản tự do.
- **Giới hạn OS:** nội dung notification đã schedule không thể bảo đảm tự thay đổi khi app bị kill. Dùng snapshot mới nhất tại thời điểm reconcile; các lịch xa dùng câu không khẳng định trạng thái có thể đổi. Khi mở app, cập nhật/hủy lịch còn lại; không hứa cập nhật realtime khi app đóng.

**Ví dụ cùng một hoạt động, lời nhắc thay đổi theo ngữ cảnh** (chỉ phát khi điều kiện được xác nhận):

| Tình huống | Ví dụ title / body | Action |
|---|---|---|
| Sáng, có bài nói khả dụng | **Sáng nay luyện nói vài câu nhé!** / Nghe mẫu rồi thử nói theo một bài ngắn để khởi động ngày mới. | Luyện nói |
| Chiều, chưa học, có bài dịch | **Nửa ngày trôi qua rồi, làm một bài dịch đi nào!** / Chọn đoạn ngắn có sẵn và thử diễn đạt bằng tiếng Anh. | Làm bài dịch |
| Tối, chưa học, có bài nghe | **Sắp hết ngày rồi mà vẫn chưa học!** / Bạn nên chăm chỉ hơn đi. Hoàn thành một bài nghe chép chính tả ngắn nào. | Luyện nghe |
| Có due thật, đã học trong ngày | **Hôm nay học tốt rồi, ôn thêm chút nhé!** / Vẫn còn từ đến hạn ôn; củng cố một lượt để nhớ lâu hơn. | Ôn từ |
| Có nguy cơ mất streak, có bài nói | **Đừng để streak đứt hôm nay!** / Dành vài phút luyện nói theo bài có sẵn để duy trì chuỗi học. | Giữ streak → Luyện nói |
| Đã học 10/15 phút, có bài dịch | **Còn 5 phút nữa thôi, đừng bỏ ngang!** / Thử một đoạn dịch ngắn để tiến gần mục tiêu phút học. | Làm bài dịch |
| Streak đã đứt, có bài nghe | **Hôm nay bắt đầu lại nhé!** / Một bài nghe ngắn là bước đầu để xây lại thói quen. | Luyện nghe |

Các câu có số chỉ là **ví dụ minh họa**, không được hardcode. Không tuyên bố một bài ngắn chắc chắn đủ số phút còn thiếu hoặc chắc chắn giữ streak nếu T20 không bảo đảm điều đó.

### BR-03 — Tần suất thích ứng, thời điểm và mức độ thúc đẩy

- **Tự động, tối đa 3 thông báo nhắc học/ngày**; không có lựa chọn tần suất. Không cố gửi đủ khi đã học hoặc không có việc phù hợp. Migration giữ giới hạn thấp hơn đã chọn: `low` cũ → 1 lượt/ngày (số slot thực đã triển khai), `moderate`/`high` → 3; không tự tăng lựa chọn thấp cũ. Giới hạn nội bộ không chỉnh qua UI.
- **Giới hạn là trần, không phải lịch gửi cố định**. Ưu tiên ngữ cảnh thực tế, kết hợp các tín hiệu cùng lúc thành **một** thông báo có một hành động chính. Khoảng cách giữa các lời nhắc học tối thiểu **2 giờ**; tránh nhắc liên tục cùng kỹ năng, cùng câu, cùng tình huống. Không tự tăng vượt trần nội bộ. Thông báo quan trọng trong app không tính vào hạn mức này.
- **Theo buổi local:** sáng **07:00–11:29** (khởi động, gợi ý việc nhỏ), trưa/chiều **11:30–17:59** (ôn tập hoặc tiếp tục), tối **18:00–21:59** (mục tiêu còn thiếu, streak nếu có nguy cơ thật). Khung giờ chỉ dùng để phân loại câu và chọn slot, không có nghĩa tự động gửi đúng đầu mỗi buổi. Mọi slot nằm trong khung bắt đầu–kết thúc đã chọn, ở giờ tròn. Một lượt chọn giờ kết thúc; nhiều lượt phân bố tối đa 3 mốc đều trong khung, làm tròn theo giờ và giữ khoảng cách tối thiểu 2 giờ. Số mốc giảm theo độ rộng khung: không vượt `floor((endHour-startHour)/2)+1`. Không tự mở rộng khung để đủ số lượt.
- **Giờ yên tĩnh mặc định 22:00–07:00 local**: không lập lịch nhắc học trong khoảng này; hai select chỉ cho chọn 07–21 giờ; service/store từ chối cặp giờ ngoài giới hạn, sai kiểu hoặc đảo ngược. Tính giới hạn theo ngày local; xử lý timezone/DST, reschedule idempotent và giới hạn số lịch hữu hạn. Không dùng exact alarm hoặc background entitlement mới chỉ để giao đúng phút; thời điểm thực tế phụ thuộc OS.
- Copy do tình huống và thời điểm quyết định; số lượt không phải lựa chọn phong cách câu.
- **Giảm phiền:** nếu có tín hiệu đáng tin rằng nhiều lần nhắc liên tiếp không dẫn đến học, có thể giảm số slot thực gửi (không thay preference); không suy đoán “bị bỏ qua” chỉ vì thiếu notification-open tracking. Không tự tăng lại quá giới hạn cấu hình. Khi đã đạt mục tiêu, hủy/bỏ nhắc thúc học còn lại nếu có thể reconcile; lời khen nên hiển thị in-app khi hoàn thành, không gửi push chúc mừng muộn gây phiền.

### BR-03A — Thư viện content đã duyệt (nguồn duy nhất)

**Nguồn chân lý (đã chốt về mặt nội dung):** file `T23_REMINDER_CONTENT.vi.json` nằm cùng bộ docs này là **catalog gốc** để Codex sao chép nguyên văn thành asset bundled tại **`src/assets/study-reminders/reminder-content.vi.json`** theo thư mục `src/assets/` hiện có trong repository GStudy. Đây là **đích triển khai được chỉ định**, không khẳng định thư mục đã tồn tại trong source; Codex phải kiểm tra cây thư mục và cấu hình import JSON của repo trước khi tạo file. Codex phải dùng đường dẫn này, chỉ báo lại nếu cấu trúc thực tế đã thay đổi; không tự tạo `src/features/`, không tái cấu trúc hàng loạt và không tạo thư mục rỗng. Không lấy bảng ví dụ trong tài liệu hay câu do Codex tự viết làm nguồn runtime. Mọi `title`, `body`, `actionLabel` phải khớp catalog theo `id`; Codex **không sáng tác, paraphrase hoặc thêm câu**. Thêm nội dung sau này bằng cập nhật **asset JSON + tăng `catalogVersion` + test**, không cần thay thuật toán nếu schema không đổi. Không tải catalog động từ Internet, không remote config trong MVP; cập nhật nội dung qua bản phát hành app/OTA nếu cơ chế cập nhật tài nguyên đã được duyệt và hỗ trợ, không tự thêm hệ thống OTA.

**Quy tắc đặt file và trách nhiệm của Codex:** `T23_REMINDER_CONTENT.vi.json` trong docs là bản chuẩn để review; `src/assets/study-reminders/reminder-content.vi.json` là vị trí runtime bundled được chốt trong `src/assets/` hiện có, ngang hàng với `src/data/` và `src/presentation/`; không tạo `src/data/assets/` hoặc module feature-based mới. Codex chỉ sao chép nội dung nguyên văn, bảo toàn `id`, `catalogVersion`, `title`, `body`, `actionLabel` và schema; không tự đổi tên câu, không tạo catalog thứ hai trong `src/locales/` hoặc UI. Nếu cấu trúc repo thực tế khác thông tin đã chốt, Codex phải báo khác biệt trước khi tự ý đổi đường dẫn. Test phải xác nhận catalog bundled parse được và khớp nguồn gốc; khi thay catalog phải cập nhật bản gốc, đồng bộ runtime và golden tests.

**Chính sách cập nhật catalog (quyết định):** Catalog `T23_REMINDER_CONTENT.vi.json` là **asset bundled bắt buộc**, luôn dùng được offline và không phụ thuộc request mạng. Bản MVP **chỉ cập nhật nội dung bằng phiên bản app mới**; nếu repo đã có cơ chế cập nhật assets được phê duyệt thì có thể dùng cơ chế đó, nhưng **không tự xây OTA/remote config**. Về sau có thể thêm **remote content pack tùy chọn** mà không sửa decision engine, theo spec/QA riêng: tải HTTPS từ nguồn tin cậy, giới hạn kích thước, kiểm tra chữ ký hoặc hash qua manifest được xác thực, `schemaVersion` tương thích, `catalogVersion` tăng đơn điệu, locale đúng, validate toàn bộ template/placeholder/route và cấm thay logic/điều kiện/giới hạn gửi qua asset. Ghi vào cache theo kiểu atomic; bản lỗi, tải dở, không tương thích hoặc offline thì **fallback về bản bundled/last-known-good**. Không để remote asset tùy ý thay `requires`, `routeKey`, `delivery`, `priority` hay tăng tần suất: thay đổi nghiệp vụ phải phát hành app và review lại. Không tải nội dung riêng tư của người dùng. **Không triển khai updater riêng ở T23 MVP; xem BR-03C về integration có điều kiện với updater assets chung.**

### BR-03C — Tích hợp cập nhật content với manifest assets chung (hợp đồng cho Codex)

**Đã đối chiếu nguồn GitHub:** repository `ToiNguyen321/g-study-assets`, nhánh `main`, file `updates/manifest.json` (tại thời điểm review: `schemaVersion: 1`, `revision: 5`) đã có các section `app`, `learningContent`, `announcements`, `dailyContent`. **Chưa có `studyReminders`.** Đây là **manifest remote chung**, không phải file bundled `src/assets/.../manifest.json`. **Không tạo manifest thứ hai**. Đường dẫn file bundled vẫn là `src/assets/study-reminders/reminder-content.vi.json` và nguồn content duyệt vẫn là `T23_REMINDER_CONTENT.vi.json` cạnh tài liệu.

**Việc Codex phải làm trong app khi bật remote catalog (tái sử dụng hạ tầng hiện có, không tự dựng updater mới):**

1. **Khảo sát trước khi sửa:** tìm chính xác module tải/parse `updates/manifest.json`, cache/ETag/revision, SHA-256, atomic storage, event foreground và refresh `learningContent`/`dailyContent` trong repo app. Nếu chưa có API chung hoặc không truy cập được code, ghi blocker và giữ bundled-only; **không đoán tên service hoặc tạo polling riêng**.
2. **Mở rộng manifest parser theo hướng tương thích ngược:** `studyReminders?` là optional; không có trường này thì dùng bundled/last-known-good, không lỗi toàn bộ manifest. `revision` chỉ báo manifest thay đổi, không có nghĩa catalog T23 thay đổi. Giữ nguyên xử lý `learningContent`, `dailyContent`, `announcements`, `app`.
3. **Contract section remote đề xuất** (chỉ thêm vào `updates/manifest.json` khi file content đã publish):

```json
"studyReminders": {
  "schemaVersion": 1,
  "catalogVersion": "1.1.0",
  "locale": "vi-VN",
  "path": "study-reminders/vi/v1.1.0.json",
  "byteLength": 12345,
  "sha256": "<actual-sha256>",
  "templateCount": 32
}
```

`byteLength: 12345` và `<actual-sha256>` **chỉ là placeholder minh họa**, tuyệt đối không commit; build/publish script phải tính từ bytes thật. `path` phải là đường dẫn tương đối cùng origin đã được cấu hình, không chấp nhận URL ngoài domain hoặc path traversal. `schemaVersion` trong section là schema của **catalog**, không phải schema của manifest chung. `catalogVersion` và `templateCount` phải khớp nội dung tải về. Khi publish tăng `revision` manifest theo cơ chế hiện có, không tăng schema chung chỉ vì thêm field optional.

4. **Chọn bản đang dùng:** ưu tiên remote cached đã validate và **mới hơn bundled** (cùng schema/locale), kế đến bundled; không downgrade vì response mạng cũ. Không chỉ dựa vào revision để so sánh content: so `catalogVersion` và `sha256` với bản active. Remote cùng version nhưng hash khác là xung đột publish: không âm thầm thay bản đã duyệt; log và giữ last-known-good. Bản remote phải giữ **đúng tập `id` và metadata nghiệp vụ** (`scenario`, `dayparts`, `activities`, `requires`, `priority`, `delivery`, `routeKey`) so với bundled/contract app; chỉ cho đổi `title`, `body`, `actionLabel` và cụm văn bản trong `activityPhrases` khi đã qua review, bảo toàn placeholder và CTA/route compatibility. Thêm ID hoặc thay metadata cần app release/contract review, không coi là content-only update.
5. **Tải và kích hoạt:** dùng HTTPS và trust model của updater chung; kiểm tra response size giới hạn, `byteLength`, SHA-256, JSON schema, locale, version, `templateCount`, ID duy nhất, biến whitelist, metadata và route; hash **chỉ đảm bảo integrity nếu manifest lấy từ nguồn đáng tin** (không tự khẳng định chống giả mạo). Ghi cache atomic, không ghi đè bundled. Mọi lỗi mạng, dữ liệu hỏng, manifest không tương thích, thiếu section hoặc không có quyền truy cập đều **không cản lịch nhắc học offline**. Không thu thập/upload dữ liệu học riêng tư.
6. **Đồng bộ local notifications:** khi catalog active đổi, chỉ reconcile **những thông báo T23 tương lai** lúc app foreground/được lifecycle cho phép; không đụng lịch của feature khác. Lịch đã giao hoặc đang được OS quản lý có thể giữ nội dung cũ cho đến lần reconcile, không hứa cập nhật realtime khi app bị kill. Nếu quyền OS denied hoặc `studyRemindersEnabled=false`, chỉ cập nhật cache, **không schedule**. Nếu reconcile lỗi, giữ lịch hợp lệ hoặc fallback theo policy T23, không hủy bừa.
7. **Không tự động sửa GitHub:** phần app chỉ tiêu thụ manifest; publishing file remote và sửa `updates/manifest.json` thuộc quy trình phát hành assets riêng, phải có file thực, hash, kích thước và review trước khi commit. **Không tạo `src/assets/study-reminders/manifest.json`**. Giữ bounded check theo cadence updater chung, không request manifest mỗi lần Home focus hay mỗi lần render.

**Phạm vi triển khai:** T23 bundled/local reminders là bắt buộc. Tích hợp remote catalog là **nhánh công việc có điều kiện**, chỉ triển khai khi updater assets chung của app đã sẵn sàng và được phép mở rộng; không chặn MVP và không xây infrastructure mới riêng cho T23. Trước khi coding, Codex phải báo rõ đã xác minh được module updater nào, còn thiếu gì và remote được bật hay deferred.

**Kiểm thử bắt buộc cho integration:** manifest thiếu section T23; section hợp lệ; revision đổi nhưng T23 không đổi; version mới; version thấp hơn; cùng version/hash khác; sai hash/byteLength/templateCount/locale/schema; metadata nghiệp vụ bị sửa; URL ngoài origin/path traversal; tải dở/cache corrupt; offline; permission denied; preference off; reconcile không hủy notification feature khác; backward compatibility các section manifest cũ. Test pure parser/selector/cache đặt gần module tương ứng; screen tests ở `screens/<screen>/__test__/` theo convention dự án. Native delivery QA tách riêng, không giả định đã chạy.

**Chốt giao diện:** Settings **không có** mục chọn giọng điệu, **không có** màn/nút xem thử lời nhắc. Chỉ có bật/tắt nhóm nhắc học, giờ bắt đầu/kết thúc và trạng thái quyền; giọng văn do engine chọn theo thời điểm và dữ liệu học. Không lưu `tone` trong preference, không migration tone từ bản mockup.

**Contract catalog:** JSON UTF-8 có `schemaVersion`, `catalogVersion`, `locale`, `activityPhrases`, `templates`. Mỗi template bắt buộc có `id`, `scenario`, `dayparts`, `activities`, `title`, `body`, `actionLabel`, `routeKey`, `requires`, `priority`, `delivery` (`reminder` hoặc `in_app_only`). Chỉ chèn biến thuộc whitelist `{activityInvite}`, `{remainingMinutes}`, `{studiedMinutes}`, `{goalMinutes}`, `{dueCount}`, `{streakDays}`; validate type, freshness, owner và ngữ pháp trước render. `activityInvite` lấy **nguyên cụm** trong `activityPhrases`, không ghép động từ tùy tiện. Không đưa số chưa xác minh lên lock screen. Dữ liệu không đủ thì chọn template không yêu cầu biến hoặc bỏ slot.

**Giọng thương hiệu:** người bạn học hơi khó tính, mạnh mẽ/cà khịa có duyên. **Không có lựa chọn giọng điệu hoặc màn xem thử lời nhắc trong Settings**. Giọng tự thay đổi theo `scenario + daypart + progress`: sáng khích lệ; trưa/chiều gợi việc cụ thể và chọc nhẹ; tối mạnh hơn khi chưa học; học đều ghi nhận; thiếu phút thúc vừa đủ; hoàn thành mục tiêu không gửi thúc học; đứt streak động viên, không trách móc. Không gán nhãn người dùng lười, suy diễn họ đang lướt điện thoại hoặc hứa kết quả không có bằng chứng. Câu mạnh đặc trưng được giữ nguyên khi đúng điều kiện: “Sắp hết ngày rồi mà vẫn chưa học!”, “Đừng chỉ học tiếng Anh bằng mắt!”, “Định cho streak nghỉ hưu sớm à?”.

**Thuật toán chọn xác định:** (1) lọc `delivery`, quyền, quiet hours, budget; (2) xác thực snapshot và loại ứng viên không có học liệu/route; (3) xác định scenario theo thứ tự `streak_at_risk > due_and_studied > evening_not_studied > not_studied > minutes_remaining > regular_learning > activity_suggestion > safe_fallback`; (4) lọc `dayparts`, `activities`, `requires`; (5) chọn priority lớn nhất, hòa điểm theo ID ổn định rồi rotation tránh lặp ID gần nhất; (6) render biến đã kiểm chứng; (7) kiểm tra độ dài và route rồi schedule. `streak_at_risk` chỉ khi T20 xác nhận; không lấy thứ tự ưu tiên làm lý do bỏ qua due nếu streak không hợp lệ. Với snapshot có thể stale khi app đóng, chỉ schedule template `safe_fallback`/`activity_suggestion` không khẳng định trạng thái; reconcile khi app active. Không gửi lời khen hoàn thành mục tiêu như push thúc học.

**Nghiệm thu content:** parse JSON/schema; `id` duy nhất; routeKey/actionLabel khớp hoạt động; placeholder đúng whitelist; mỗi scenario có fallback hợp lệ; không có template khẳng định tiến độ mà thiếu `requires`; snapshot tests kiểm tra **exact title/body/CTA** theo `scenario × daypart × activity` và stale data. Thêm câu mới phải qua review content và golden tests; không thay đổi copy trong code UI.

### BR-04 — Cảnh báo quan trọng, không thể tắt trong app

- Cảnh báo thực sự ảnh hưởng dữ liệu hoặc thao tác quan trọng (ví dụ sao lưu thất bại, khôi phục dữ liệu lỗi, nhập dữ liệu thất bại có nguy cơ mất kết quả) **luôn hiển thị trong app khi phát sinh**. Không có switch tắt và **không phụ thuộc** `studyRemindersEnabled`.
- Cảnh báo quan trọng là **in-app alert/banner/inline status** thuộc feature phát sinh; T23 chỉ quy định nguyên tắc hiển thị thống nhất, không tự tạo notification feed, bảng lịch sử hay engine lỗi toàn app. Nếu cần xem lại, feature sở hữu dữ liệu phải giữ trạng thái lỗi/CTA thích hợp; không coi một toast thoáng qua là đủ cho lỗi cần xử lý.
- **Không thể bắt buộc thông báo ngoài app khi OS đã chặn quyền**. Nếu sau này feature muốn gửi local notification cho cảnh báo quan trọng, phải dùng channel/category riêng nếu OS hỗ trợ và tôn trọng quyền OS; không vượt quyền, không gắn nhãn “quan trọng” cho nhắc học để lách opt-out. Không phát cảnh báo quan trọng chỉ để thúc ép học.

### BR-05 — Điều hướng và an toàn

Tap nhắc học mở đúng hoạt động đã chọn (F04/F05/F06/T15) theo route/capability thực tế; nếu không có activity hợp lệ thì mở Today. Guard owner/profile, restore, route stale; fallback Today. Không autoplay, không tự bắt đầu session/rating. Tap/đọc thông báo **không tính là học, không tăng streak**, không tạo ReviewLog. T29 vẫn sở hữu action “Ôn tập” và các extension notification, dùng chung chính sách lịch/permission của T23.

## 3. UI/UX

### Bố cục

```text
H < Thông báo & nhắc nhở
B Nhắc nhở học tập                  [Bật]  (mặc định)
  Đã bật / Đã tắt / Chưa cấp quyền thông báo / Chưa hoạt động
  [Mở cài đặt hệ thống]            (chỉ khi bật và bị chặn)
  Khung giờ nhắc nhở học tập       (ẩn khi tắt)
  Giờ bắt đầu                      [08 giờ ▾]
  Giờ kết thúc                     [21 giờ ▾]
  Tự điều chỉnh theo tiến độ học, tối đa N lần/ngày.
  Các lượt nhắc cách nhau ít nhất 2 giờ. (N > 1)

  Cảnh báo dữ liệu vẫn được hiển thị trong ứng dụng.
  Thông báo có thể đến muộn do cài đặt thiết bị. (chỉ khi bật)
```

Entry tại Settings > Học tập (hoặc nhóm Thông báo nếu Settings đã có), không tạo entry trùng. Một switch chính; khi tắt ẩn/disable các trường khung giờ, không hiển thị switch ôn hay streak riêng. Không có hero/badge, card cảnh báo tĩnh lớn hay footer “Cài đặt lưu riêng trên thiết bị”. Giới hạn N dùng chung hàm domain với scheduler: min(trần nội bộ, floor((end-start)/2)+1). Khi trùng giờ nêu tối đa một lượt/ngày. CTA xin quyền/mở OS Settings chỉ hiện khi đang bật nhóm nhắc. Reuse row/switch/bottom sheet/native permission flow, semantic tokens light/dark, cỡ chữ lớn, touch target theo design system, label cho screen reader. Không thêm badge giả hoặc màn onboarding chặn học.

### Thao tác

- Lần cài mới: switch hiển thị bật theo preference, nhưng trạng thái quyền phải phản ánh OS. Quyền được tự động xin **khi Home chính đã sẵn sàng**, không xin trong onboarding; nếu chưa được cấp, không schedule và không nói đã hoạt động.
- Bật/đổi khung giờ: persist intent, kiểm tra quyền, reconcile lịch idempotent. Tắt: hủy toàn bộ ID của **nhóm nhắc học**; không hủy cảnh báo feature khác.
- Select Giờ bắt đầu chỉ liệt kê giờ ≤ kết thúc; select Giờ kết thúc chỉ liệt kê giờ ≥ bắt đầu. Chạm mở bottom sheet gọn với con lăn một cột giờ tròn (5 dòng hiển thị, dòng giữa được đánh dấu nền neutral), nút Hủy dạng outline và Xong dạng primary. Hai ô chọn giờ có viền control rõ theo theme. Cuộn hoặc chạm giờ chỉ đổi draft trong sheet; Xong lưu nguyên cặp giờ và reconcile. Hủy/Back/backdrop/kéo handle đóng không thay preference; mở lại lấy giờ đã lưu. Không có phút/AM-PM/bàn phím. Không lưu khi con lăn chưa dừng; lỗi lưu có trạng thái retry. Con lăn hỗ trợ screen-reader adjustable với increment/decrement trong giới hạn; chiều cao dòng theo font scale. Giờ tính theo local wall clock. Khi permission denied/revoked: CTA mở Settings hệ thống, không spam popup. Back giữ preference đã persist; quay lại app đọc lại quyền thực.
- Tapping notification theo BR-02/BR-05; không dùng tap làm tín hiệu học. Không có lựa chọn giọng điệu hoặc màn xem thử câu nhắc trong Settings.

### BR-UI-01 — Tự động xin quyền đúng lúc tại Home chính (bắt buộc)

- **Điểm kích hoạt duy nhất cho auto-request:** Home/Today **chính thức** của ứng dụng đang focus (`isHomeFocused`), navigation đã ready, app ở `active`/foreground, onboarding đã hoàn thành, **không còn download/setup/restore/loading blocking**, và Home đã hiển thị ổn định sau chuyển màn. Không được hiểu “app boot xong” hoặc “có component Home mount” là đủ điều kiện.
- **Cấm auto-request** ở splash, onboarding (kể cả bước download), download/setup, màn học bài/reader, dịch, nghe, nói, ôn từ, hoặc khi đang mở modal/overlay chặn tương tác. Nếu người dùng đi thẳng vào màn học từ deep link, **đợi tới lần Home được focus hợp lệ**; không request trong màn học.
- Chỉ auto-request khi `studyRemindersEnabled === true`, OS permission thật là `notDetermined`/`requestable` theo adapter và cờ `hasAutoRequestedStudyNotificationPermission` chưa ghi nhận. Chỉ đánh dấu cờ **ngay khi thực sự bắt đầu gọi native request**, không đánh dấu khi Home chưa đủ điều kiện. Dùng in-flight guard để tránh double prompt do re-render/focus/race. Sau khi gọi, đọc lại trạng thái OS rồi reconcile; không mặc định kết quả là granted.
- Với `denied`/`blocked`/`revoked`, **không tự bật lại popup** mỗi lần mở app hay quay về Home. Settings cho CTA mở OS Settings; khi app trở lại foreground, refresh permission và reconcile nếu đã granted. Nếu OS báo không hỗ trợ runtime prompt (ví dụ Android cũ), xử lý theo capability thật và trạng thái thông báo của thiết bị; không giả lập request.
- Nếu người dùng tắt nhắc học trước thời điểm Home hợp lệ, không auto-request. Nếu người dùng chủ động thao tác nút cấp quyền trong Settings thì cho phép flow chủ động theo OS, nhưng **không thay thế/vi phạm** quy tắc auto-request chỉ ở Home. Không bật popup khi đang có modal khác; hoãn đến khi Home ổn định, không dùng delay cố định như điều kiện duy nhất.
- Cờ auto-request lưu **device-local, không backup**, tách khỏi `studyRemindersEnabled` và quyền OS. Nếu native request không thực sự được gọi do guard/adapter lỗi trước invocation, không tiêu thụ cơ hội auto-request. Không reset cờ khi app resume, đổi profile hoặc denied; chỉ reset theo quy trình được định nghĩa rõ cho reinstall/clear data. Không dùng cờ để suy đoán OS permission.

**Điều kiện tham chiếu (pseudocode, không bắt buộc tên hook):**

```ts
const shouldAutoRequest =
  studyRemindersEnabled &&
  isHomeFocused &&
  isNavigationReady &&
  appState === 'active' &&
  isOnboardingCompleted &&
  !isDownloadOrSetupInProgress &&
  !hasBlockingOverlay &&
  isHomeVisuallyStable &&
  notificationPermission === 'notDetermined' &&
  !hasAutoRequestedStudyNotificationPermission &&
  !isPermissionRequestInFlight;
```

**Unit/integration tests bắt buộc:** (1) splash/onboarding/download/restore/loading/màn học/deep link → không gọi request; (2) Home mount nhưng chưa focus/transition chưa xong/background/overlay → không gọi; (3) Home focus hợp lệ, `notDetermined`, enabled → gọi đúng **một lần**; (4) Home rời focus trước lúc đủ điều kiện → hoãn; (5) denied/revoked → không auto-prompt lại, có CTA Settings; (6) Settings cấp quyền rồi quay lại app → refresh và schedule; (7) disabled → không xin; (8) lỗi trước native invocation → không đánh dấu cờ; (9) re-render, focus lặp, foreground/background race → không double prompt; (10) OS không cần runtime permission → không hiển thị popup giả.

### Trạng thái

Preference on/off tách khỏi permission not determined/denied/granted/revoked và scheduling idle/scheduling/active/error/unsupported. Empty/no due/insufficient data chọn nội dung phù hợp hoặc không nhắc. Nếu schedule lỗi, giữ preference nhưng hiển thị **“Chưa lên lịch được”** và cho retry. Nếu OS không hỗ trợ, giải thích/ẩn entry phù hợp, không giả active. Cảnh báo quan trọng trong app hoạt động độc lập kể cả khi reminder off/permission denied.

## 4. Dữ liệu và tích hợp

- Device-local preference: `studyRemindersEnabled: boolean = true` (chỉ khi chưa từng có lựa chọn), `studyReminderStartHour: integer = 8`, `studyReminderEndHour: integer = 21` (07–21, start ≤ end), `studyReminderDailyLimit: 1 | 2 | 3 = 3` (trần nội bộ, giữ lựa chọn thấp cũ khi migration; không có UI tần suất); revision/schedule ID hữu hạn nếu cần. Dùng settings/store hiện có, không cần bảng mới cho T23.
- Migration từ `dailyStudyEnabled`, `dailyStudyLocalTime`, `reviewEnabled`, `reviewLocalTime`: nếu người dùng từng tắt daily và/hoặc review thì **không tự nâng quyền nhắc ngoài ý muốn**. Ưu tiên bảo toàn lựa chọn tắt: khi cả hai flag cũ tồn tại, `studyRemindersEnabled = dailyStudyEnabled || reviewEnabled`; nếu chỉ có một flag, dùng flag đó; nếu không có flag, mặc định true. Khung mới có sẵn hợp lệ thì giữ nguyên. Nếu còn `studyReminderLocalTime` hoặc hai slot legacy, ưu tiên giờ unified rồi daily hợp lệ, nếu chỉ review bật thì lấy giờ review; bỏ phút bằng cách lấy phần giờ để làm giờ kết thúc, bắt đầu `min(8,endHour)`. Giờ legacy trong quiet hours dùng fallback 20 như policy cũ; không có giờ cũ thì mặc định 08–21. Cặp giờ mới sai kiểu/đảo ngược/ngoài 07–21 bị từ chối, không tự mở rộng hoặc tự bật nhắc. Xóa/không dùng lịch cũ sau reconcile; không giữ hai lịch riêng. Migration idempotent, test đầy đủ.
- T20 là nguồn duy nhất cho ngày có học, mục tiêu phút và streak; T15 là nguồn duy nhất cho due/review. F04/F05/F06 là owner học liệu, capability và completion (nếu đã có contract) của dịch/nghe/nói. Đọc snapshot có timestamp/owner; thiếu hoặc stale thì fallback copy chung, không suy đoán. Không tạo analytics mới hay thay cách tính streak.
- Permission và scheduled state đọc OS; không dùng persisted flag làm bằng chứng đã được cấp. Không đưa OS notification IDs, permission hay schedule cache vào backup. Sau restore/profile switch/reinstall phải hủy/reconcile lịch của owner cũ, không gửi thông báo từ dữ liệu không còn thuộc profile hiện tại; không tự xin lại khi denied.
- Tách `study reminder` và `critical in-app alert` bằng type/owner rõ ràng; cảnh báo quan trọng sử dụng state/error của feature phát sinh, không phụ thuộc preference nhắc học. Không lưu secret/PII trong payload; timezone/DST theo local wall clock, không neo UTC cố định.

## 5. Thiết kế kỹ thuật

### Component và state

Một adapter local notification nhỏ, reuse native/module/library đang có nếu phù hợp; dependency mới phải đánh giá license, compatibility, permission và đề xuất tối thiểu. Use case `reconcileStudyReminders` idempotent quyết định **slot + một hoạt động + nội dung + route/action** từ preference, permission và snapshot T20/T15/F04/F05/F06; pure function lọc ứng viên khả dụng, loại hoạt động đã hoàn thành có chứng cứ, phân loại scenario và `composeReminderCopy` theo BR-02A/BR-03A và catalog asset đã duyệt để unit test; dùng variant IDs và metadata chống lặp, không sinh text tự do bằng AI. Không để adapter tự suy diễn completion. Settings screen-local hook và row/select gọn; `ReminderOption` compose hai `ReminderHourSelect` cùng owner màn hình, reuse Button + bottom sheet dùng chung và `@quidone/react-native-wheel-picker` 1.7.3 (chủ dự án cho phép dependency ngoài). `ReminderHourPicker` giữ draft/scrolling state, hủy không commit; service sở hữu cặp giờ đã lưu, select chỉ sở hữu handle sheet. Sheet tắt content panning để gesture con lăn không kéo sheet, vẫn đóng qua handle; logic nghiệp vụ không dồn vào component. Cảnh báo quan trọng thuộc UI/state của feature owner, chỉ reuse component alert hiện có khi hợp lý; không tạo global notification center mới.

### Lifecycle và chất lượng

Reconcile khi thay đổi preference, foreground, commit rating, thay đổi tiến độ T20 có sẵn event phù hợp, restore/profile switch và timezone/time change nếu native cung cấp. Chỉ hủy/ghi đè ID thuộc T23; cleanup ID legacy của chính T23. Không poll, worker nền, cloud, background JS giả hoặc exact alarm quá mức. Schedule giới hạn số hữu hạn, debounce, dedupe. OS có thể giao thông báo trễ hoặc giao notification đã lên lịch trước khi app biết người dùng vừa học; giảm sai lệch bằng copy chung cho lịch dài hạn, cập nhật khi app active, không cam kết trạng thái realtime khi app đóng.

Test colocated trong `screens/<screen>/__test__/` cho UI màn đó; pure use case/adapter/utils test đặt gần module tương ứng, không ép vào screen. Dùng conventions/test utilities repo hiện có. Test timezone/DST, denied/revoked, permission chỉ tại Home hợp lệ, stale data, duplicate, migration, cold/warm route, kill/reboot và thiết bị iOS/Android thật; không claim native QA nếu chưa chạy. Nếu native capability không ổn định trước release, disable entry đúng trạng thái và không chặn v1.0.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T23.01 | Migration preference, UI một switch, permission và adapter local | none | AC-01, AC-02 |
| T23.02 | Chọn hoạt động F04/F05/F06/T15, copy theo T20, tần suất, catalog content JSON, dedupe và lifecycle | T23.01 | AC-03, AC-04, AC-07 |
| T23.03 | Deep link, cảnh báo quan trọng in-app contract, native QA | T23.02 | AC-05, AC-06 |
| T23.04 (conditional) | Tích hợp optional `studyReminders` vào updater assets chung, validate/cache/reconcile; chỉ khi hạ tầng có sẵn | T23.02 + updater chung | AC-08 |

## 7. Nghiệm thu và kiểm thử

- **AC-01 — Một nhóm nhắc duy nhất, mặc định bật.** Fresh install preference true, một switch, khung 08–21 giờ, moderate; không có chọn giọng điệu/xem trước; không có switch/giờ ôn riêng. Không có permission thì trạng thái không được báo active; auto-request chỉ ở Home chính đủ điều kiện, không chen onboarding/download/màn học; denied không loop prompt. Tắt hủy đúng T23 IDs, không hủy cảnh báo khác.
- **AC-02 — Migration và quyền người dùng.** Preference cũ được bảo toàn theo mapping ở mục 4 (Dữ liệu và tích hợp); người từng tắt không bị tự bật lại. Restore/profile switch/reinstall không tạo lịch trái permission hoặc owner; permission revoked có CTA OS Settings.
- **AC-03 — Thông báo có ngữ cảnh đúng.** Streak chỉ nhắc khi thực sự có nguy cơ; chưa học/đã học chưa đạt/đã đạt/due/no due/stale/goal off chọn copy đúng, không bịa số. Copy tự thích ứng theo thời điểm, tiến độ và hoạt động, lấy nguyên văn từ `T23_REMINDER_CONTENT.vi.json`; rotation không lặp quá mức. Test composer theo ma trận sáng/trưa-chiều/tối × chưa học/đang học đều/đã học chưa đạt/đạt mục tiêu × due/streak × activity, snapshot exact title/body/CTA và fallback; bảo đảm không phát biểu sai sự thật. Tap không thay đổi streak/ReviewLog.
- **AC-04 — Tần suất, khung giờ và lịch.** Hai select giờ tròn 07–21; bắt đầu ≤ kết thúc ở cả UI/service/store, trùng giờ chỉ một mốc. Không có phút/bàn phím hoặc mốc ngoài khung. Kiểm thử chọn hai chiều, cặp đảo ngược/sai kiểu, khung ngắn/khung trùng, đổi khung/reopen và migration giờ cũ bỏ phút. Mặc định tối đa 3; giữ trần thấp cũ khi migration; không có lựa chọn tần suất. Tối thiểu 2 giờ giữa hai nhắc; không cố lấp đầy quota. Số thông báo nhắc/ngày không vượt trần nội bộ; không trùng slot, không gửi trong quiet hours; reschedule idempotent, timezone/DST, kill/reboot theo capability, không polling/background JS/network.
- **AC-05 — Điều hướng và privacy.** Cold/warm start, route stale/owner mismatch fallback Today; dịch/nói/nghe/ôn mở đúng màn chuẩn bị an toàn; action OS unsupported vẫn có body tap; không autoplay/mic/session. Lock screen chỉ nội dung chung, không tiết lộ dữ liệu riêng tư. Test theme/font/a11y.
- **AC-07 — Một việc học cụ thể, không mục tiêu giả.** Có học liệu và route hợp lệ thì thông báo nêu việc rõ ràng và action tương ứng; không có thì fallback Today/skip. Có completion theo ngày đáng tin thì bỏ ứng viên đã làm; thiếu completion contract không tuyên bố chưa làm. Không nói “còn N bài dịch/nói/nghe để đạt mục tiêu” khi chưa có goal/progress tương ứng. Test từng kỹ năng: available/unavailable, audio thiếu, mic denied, bài bị xóa, đã hoàn thành, stale, ưu tiên due, rotation, owner mismatch và fallback.
- **AC-06 — Cảnh báo quan trọng độc lập.** Khi nhắc học tắt hoặc OS denied, lỗi dữ liệu quan trọng vẫn hiển thị trong app với CTA xử lý; không có switch tắt. Không hứa notification ngoài app khi OS chặn. Native QA iOS/Android đánh dấu NOT RUN nếu chưa thực thi; không claim delivery SLA.

- **AC-08 — Remote catalog qua manifest chung (chỉ khi T23.04 được bật).** Optional section `studyReminders` tương thích ngược; remote mới hợp lệ mới kích hoạt; checksum/schema/metadata/locale/route validate; offline/cache fallback; không tạo manifest thứ hai; không làm mất lịch của feature khác; không request/poll riêng. Nếu chưa có updater chung, đánh dấu DEFERRED, bundled-only vẫn đạt MVP.

## 8. Quyết định và giới hạn

- **Delta v0.8.5 theo chỉ đạo chủ dự án 10/12/2026:** thay một giờ chính bằng select giờ bắt đầu/kết thúc, giờ tròn; kiểm tra hai chiều, cho phép trùng giờ (một mốc). Không yêu cầu build/QA iOS cho delta này; verify Android theo chỉ đạo trong phiên.
- **Quyết định:** Gộp nhắc học + ôn tập + siêng năng + streak thành **một nhóm nhắc học**, mặc định bật về mặt preference; có một công tắc tổng. Nội dung ưu tiên **một hành động cụ thể có học liệu sẵn**, thay đổi theo dữ liệu thật; mục tiêu theo số bài dịch/nói/nghe chưa thuộc scope T23. Giọng mạnh mẽ mặc định, ưu tiên cá tính thẳng thắn/cà khịa có duyên theo BR-03A nhưng không công kích người dùng; câu theo buổi và trạng thái học, người học đều được động viên thay vì bị trách móc. Cảnh báo quan trọng luôn hiển thị **trong app** và không có công tắc tắt; OS vẫn kiểm soát notification ngoài app.
- **T29 extension:** [T29](T29_STUDY_REMINDER_ACTIVITIES.md) sở hữu action “Ôn tập” trên notification, delta category/mailbox và Live Activity; body tap và action dùng cùng route guards. T29 không tự tạo switch ôn riêng hoặc thay policy schedule/permission T23.
- T23 P1, không chặn release. Không Gemini, backend, remote push, notification feed, notification spam không kiểm soát, streak reward, quyền nền quá mức hoặc hứa giao đúng phút. T13 vẫn sở hữu release. Không đổi signing/publish hoặc thêm package chưa được phép. Tài liệu là thiết kế, **không xác nhận đã triển khai hay QA native**.

- **Delta v0.8.6 theo chỉ đạo chủ dự án 10/12/2026:** bỏ tần suất, tự động tối đa 3 lượt/ngày (giữ lựa chọn thấp cũ); thu gọn UI và bỏ câu lưu riêng trên thiết bị. Chỉ verify Android theo chỉ đạo trong phiên.

- **Delta v0.8.7 theo chỉ đạo chủ dự án 10/12/2026:** thay popup danh sách dài bằng wheel picker kiểu ảnh tham chiếu trong bottom sheet, chỉ giờ tròn; Hủy/Xong và draft rõ ràng. Được phép thư viện ngoài. Chỉ verify Android theo chỉ đạo trong phiên.
