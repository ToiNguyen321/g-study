# T30 — Remote Updates & Learning Content

<!-- feature-meta:start -->
```json
{"featureId":"T30","specVersion":"0.4.12","ownerTasks":["T30"],"dependsOn":["T21_LEARNING_CONTENT.md","T17_VOCABULARY_IMPORT.md","F08_SETTINGS_BACKUP.md"],"ui":true,"format":3}
```
<!-- feature-meta:end -->

## 1. Tổng quan
Người học mở app có mạng biết bản app, bài đọc, bộ từ mới; tải theo nhu cầu và học offline. Giữ T21 bundled, T17 membership, F01–F08, T23 local reminder; không push, backend, login, polling nền, remote code hoặc đổi model/dictionary T18/T24. Nguồn contract: ToiNguyen321/g-study-assets, updates/manifest.json và docs/CONTENT_WORKFLOW.md tại commit 32449928252f862ddf62ef7e75e8a563e9e8c3c1. Chưa audit source app; tên module logic là đề xuất. Delta 0.2.0: tải hàng loạt theo level/chủ đề/toàn kho; thay giới hạn tải từng mục của T30 và mở rộng catalog bundled-only của T21, giữ starter offline. Pack là contract đề xuất cần triển khai ở Assets trước khi bật đường tải pack.

Delta 0.4.0: Daily English trên Home T20, nội dung biên tập từ Assets và fallback bundled; không tính vào mục tiêu học hoặc streak.

## 2. Nghiệp vụ
- Sau hydrate local, vào Home ngay; cold start có mạng kiểm tra metadata bất đồng bộ một lần trong mỗi process, bỏ TTL; quay lại từ background không kiểm tra metadata lần nữa. Nếu đã biết offline khi khởi động thì chờ mạng trong phiên để kiểm tra lần đầu. Manual refresh bỏ TTL nhưng join request đang chạy. Offline/timeout giữ cache, không chặn học; không xin quyền notification. Không chạy timer nền.
- GET manifest; validate trước dùng; revision thấp hơn cache bỏ qua, cùng revision khác payload từ chối. So sánh latestBuild theo platform nếu app version hợp lệ; null không báo. Store link cố định từ config app đã xác minh; không nhận URL tùy ý, không ép update.
- Catalog hash thay đổi: tải catalog, kiểm bytes/hash/schema; so ID/version từng lesson/deck với catalog cache trước và registry local. Phân biệt mới, cập nhật, đã tải, chưa tải; lần đầu hiển thị số học liệu khả dụng, không giả số tăng. Không dùng hiệu tổng làm số mục mới. Cache manifest/catalog cùng transaction sau khi cả hai hợp lệ; khi deploy lệch giữ bản cũ và retry. Không tải lesson/deck tự động.
- Notification nội bộ: news/app/learning-content từ manifest; tự sinh thông báo học liệu theo diff, ID ổn định theo revision và loại, dedupe; trạng thái đọc lưu local. Không có action xóa/đóng thông báo trong inbox; trạng thái dismissed legacy giữ để tương thích, không reset lựa chọn cũ. Không báo lại mỗi lần mở; không xóa dữ liệu nếu catalog bỏ mục. Chọn thông báo mở kho hoặc Store tương ứng.
- Tải từng lesson/deck theo descriptor T21 hiện có, xác nhận dung lượng; stage, verify, import transaction, idempotent theo source ID/version/profile. Giữ bản đã tải, ghi chú, lịch ôn, bản dịch cá nhân, snapshot; không tự ghi đè bài đã sửa. Với bản nguồn đổi version, dùng lifecycle F01, cảnh báo và giữ lịch sử; nếu chưa hỗ trợ merge an toàn thì chỉ cho xem bản mới riêng sau xác nhận. Deck dùng sense membership T17, không nhân đôi card; nghĩa thay đổi cần quyết định người dùng, không overwrite. Hủy/lỗi giữ bản cũ; retry không trùng.

- Tải hàng loạt: khi mở màn tải từ kho chung, tự tick level đã xác nhận theo T21 và cả hai loại bài đọc/bộ từ; nếu unknown, gợi ý A2 (hoặc A1 nếu A2 không có nội dung), không ghi level người học. Nếu vào từ filter level/chủ đề, dùng filter đó làm lựa chọn ban đầu. Level không có mục tải được thì hiện 0 và không tự chọn level khác. Cho bỏ chọn, chọn nhiều level, tất cả level, chủ đề và loại học liệu; không bắt tick từng bài. Không tự tải khi mở app hoặc đổi level. Chỉ tải sau CTA xác nhận.
- Selection là hợp các mục theo level đã chọn, giao với bộ lọc chủ đề nếu có và loại học liệu đã chọn; dedupe theo kind+source ID, lấy version hiện hành. Chỉ tính mục chưa có hoặc có version mới; bỏ mục bundled/đã tải đúng version. Hiển thị số bài, bộ, mục từ (không gọi là số từ unique) và dung lượng tải thực theo download plan. Chọn tất cả chỉ áp dụng học liệu text, không gồm audio/model/dictionary.
- Ưu tiên pack nén theo level/loại hoặc toàn kho khi phù hợp selection; nếu pack không có, không tương thích hoặc tải từng mục còn thiếu nhẹ hơn, dùng queue từng mục. Chủ đề dùng queue, không sinh pack mọi tổ hợp. Không tải pack chứa mục ngoài selection nếu chưa giải thích và xác nhận; không import mục ngoài selection. Full pack có thể chứa mục đã tải, chỉ cài mục thiếu/mới. Không cần delta pack. Không tự fallback sang tải lớn hơn khi lỗi; hiện lựa chọn và bytes mới.
- Queue tối đa 2 request đồng thời (đề xuất), một batch active; chụp catalog revision và selection tại xác nhận. Progress bytes thật và số mục đã cài, pause ngừng khởi chạy mục mới, cancel dừng network nếu hỗ trợ; commit đang chạy hoàn tất nguyên tử. Mỗi mục commit riêng, lỗi mục không rollback mục thành công; retry chỉ mục thiếu/lỗi, restart reconcile registry rồi cho tiếp tục chủ động. Không tự import toàn bộ từ vào Vocabulary/FSRS chỉ vì tải pack: cache học liệu offline, hành động Bắt đầu/Import theo T21/T17 mới tạo dữ liệu học. Giữ bản cũ khi cập nhật lỗi.

### Vòng đời tải và cập nhật (BR-08)
- Download plan là snapshot bất biến gồm catalog hash/revision, scope, danh sách kind/id/version/hash, bytes mạng và bytes staging. So sánh registry đã xác minh; mục bundled cùng version không tải. Nếu registry/file hỏng, đánh dấu cần sửa, không báo ready. Tính dung lượng đỉnh gồm bản cũ còn giữ, file nén, output staging và headroom; không tính hai lần cùng file rename. Thiếu chỗ báo cần bao nhiêu, mở quản lý dung lượng; không tự xóa.
- Tải stream vào staging sandbox theo job ID; giới hạn bytes thực đọc, timeout, cancel, kiểm SHA-256 trước decode. Pack phải xác minh toàn bộ envelope và membership trước mutation; stage từng payload, kiểm hash/bytes/schema/ID/version/offset/quiz theo T21. Không import trực tiếp từ network. Nếu lỗi pack, không cài bất kỳ mục nào từ pack đó. Queue từng mục có thể partial success. Không tự fallback sang plan tốn thêm mạng.
- Install từng mục đã validate: kiểm lại job generation, owner/profile và version hiện hành; ghi payload bất biến và registry trong transaction nếu dùng SQLite, hoặc promote file mới không ghi đè rồi commit registry nếu dùng file. Chỉ đánh dấu ready sau commit. Cùng ID/version/hash là no-op; cùng ID/version khác hash từ chối; version thấp hơn bỏ qua. Version cao hơn cập nhật con trỏ official, giữ bản cũ nếu còn được tham chiếu. Không đổi Material/Deck cá nhân trong install. Mở bài đã học ưu tiên bản cá nhân hiện có; cho xem bản official mới và chủ động tạo bản mới theo T21/F01, không remap offset hoặc reset lịch. Deck mới chỉ preview/import khi user yêu cầu, reuse T17, giữ nghĩa đã sửa và lịch ôn. Mục bị rút khỏi catalog giữ bản offline và nhãn không còn phân phối.
- Sau commit cập nhật số mục đã cài, phát event refresh query; xóa staging/file nén khi không còn cần. Lỗi commit giữ bản cũ; cancel chỉ dừng phần chưa commit. Pause ngừng dispatch mục mới; pack đang tải chỉ resume byte range khi adapter hỗ trợ và ETag mạnh khớp, nếu không tải lại pack sau xác nhận. Restart reconcile job/registry/file; dọn orphan do module sở hữu, không tự resume network; cho tiếp tục phần còn thiếu. Restore/profile switch invalidate job generation, không ghi vào scope cũ. Gỡ học liệu chỉ bỏ payload tái tạo được không còn tham chiếu; bundled không gỡ, dữ liệu cá nhân không xóa.

### Daily English (BR-09)
- P0: mỗi ngày lịch local một câu EN/VI ngắn, loại motivation/humor/life/expression/learning-tip, ưu tiên level T21 đã xác nhận; unknown dùng mọi level. Nội dung nguyên bản hoặc có quyền phân phối rõ, review song ngữ, phù hợp trẻ em; không trích dẫn tác giả khi chưa xác minh, không guilt/shaming, không quảng cáo. Bundle mục tiêu 100 câu đã duyệt; nếu chưa đủ ghi số thật, không tạo placeholder. Không AI/network khi chọn câu.
- Chọn theo thứ tự: assignment đúng ngày YYYY-MM-DD và enabled; nếu không, tập enabled không có displayDate, ưu tiên level phù hợp rồi fallback mọi level. Chọn xác định theo local date và ID ổn định, tránh lặp trong chu kỳ bằng lịch sử ID local; khi hết tập mới bắt đầu chu kỳ khác. Persist snapshot câu đã chọn theo owner/profile + ngày local; mở lại, đổi level hoặc refresh pack trong ngày không đổi câu. Ngày mới khi foreground hoặc Home active qua nửa đêm thì chọn lại; không chạy nền. Nếu đổi timezone/ngày hệ thống, dùng ngày local hiện tại, reuse snapshot ngày đã có. Nếu không có câu hợp lệ, ẩn card. Không hứa 365 ngày không lặp nếu tập phù hợp không đủ.
- Daily English luôn hiện trên Home khi có câu hợp lệ ở cả Debug và Release, độc lập cờ rollout remote updates, luôn đủ EN/VI; không có màn Settings, công tắc ẩn/hiện, phiên bản bộ câu hoặc nút kiểm tra cập nhật; theo quyết định chủ dự án ngày 09/12/2026: luôn tự cập nhật ngầm pack Daily English khi app active có mạng, kể cả 4G/5G; không có công tắc tắt cập nhật, không tải lesson/deck. Các trigger đồng thời join request đang chạy. Không xin quyền push. Tải lỗi giữ pack cũ hoặc bundled; không đổi snapshot hôm nay. P1 TTS offline và lưu yêu thích, P2 chia sẻ/lịch sử UI; không chặn P0, không tự tạo Vocabulary/FSRS hoặc ghi activity analytics.

## 3. UI/UX
### Bố cục
Giữ 5 tab và Thư viện > Của tôi | Khám phá của T21. Của tôi giữ CRUD, archive và progress; Khám phá là entry chính của học liệu chính thức, không thêm tab root hoặc catalog screen thứ hai. Home recommendation và notification mở đúng Khám phá/detail với filter typed; Settings > Học liệu offline mở cùng download manager. Header gọn, không banner marketing, không ảnh remote bắt buộc. Dùng C04/C05/C06/C07/C10/C15, semantic tokens hiện có.

```text
Thư viện > Khám phá                  [Tải xuống ↓]
[Bài đọc | Bộ từ]                    [Tìm kiếm]
Chọn trình độ
  A1   8 bài · 8 đã tải            >
  A2  11 bài · 11 đã tải           >
  B1  11 bài · 11 đã tải           >
  B2   8 bài · 8 đã tải            >
  C1  12 bài · 12 đã tải           >

Màn Danh sách (mở ngay khi chọn B1): < B1 · Bài đọc
  [Tìm theo tên hoặc chủ đề] [Bộ lọc]
  25 bài · 10 đã tải
  Danh sách ảo hóa, tối đa 20 mục/trang
  [Trước]          [1/2 ▾]          [Sau]

Popup Bộ lọc:
  Chủ đề: Tất cả chủ đề ▾
  Trạng thái: Tất cả / Đã tải / Chưa tải / Có cập nhật
  Sắp xếp: Thứ tự biên tập / Tên A–Z
  [Áp dụng]
```
Số liệu trên là fixture minh họa. Khám phá chỉ hiển thị thư mục 5 level và bộ chọn loại; level đã xác nhận có nhãn gợi ý. Chọn level mở thẳng màn Danh sách riêng với route typed kind/level; không có màn chọn Chủ đề trung gian. Back thật về thư mục level, giữ loại đã chọn. Tìm kiếm tại thư mục mở Danh sách toàn loại.

Danh sách dùng row compact, title wrap 1–2 dòng + metadata, trailing action 48dp độc lập với row press. Chỉ màn Danh sách có search gọn và một nút mở popup Bộ lọc. Popup chứa chủ đề tùy chọn, trạng thái và sắp xếp với draft riêng; chỉ commit khi Áp dụng, đóng popup bỏ draft. Chủ đề mở subview tìm kiếm/list ảo hóa bên trong popup, chọn xong về form giữ draft; mỗi subview có duy nhất một scroll owner, không lồng FlatList trong ScrollView. Level thuộc route, không lặp control inline. List phân trang 20 mục, trước/sau và popup nhập số trang hợp lệ; đổi query/topic/status/sort về trang 1. Ô nhập phản hồi ngay, debounce 300 ms sau lần gõ cuối mới tìm; hủy timer cũ khi gõ tiếp/unmount. Tìm trên toàn metadata rồi phân trang, không tải payload hoặc gọi mạng theo phím gõ. Thư viện Của tôi dùng cùng debounce trước truy vấn local. Bộ từ dùng cùng luồng. Chủ đề có nhãn locale/fallback ID đọc được; sort mặc định biên tập, tùy chọn Tên A–Z. Chỉ hiện CTA tải khi còn remote missing/update, không có nút Kiểm tra ngay rời.

```text
H < Tải học liệu offline
B [x] B1 · Level của bạn    35/120 bài
  [ ] A1   [ ] A2   [ ] B2   [ ] C1
  [Chọn tất cả level]   [Bỏ chọn]
  [x] Bài đọc  [x] Bộ từ vựng
  Chủ đề [Tất cả ▾]
  85 bài mới · 12 bộ mới · 3 cập nhật
  Dung lượng tải: ... (bytes plan thật)
  [Chỉ Wi-Fi] nếu capability hỗ trợ
F [Tải học liệu đã chọn]

H < Quản lý học liệu offline
B Đã lưu ... MB · Đang tải ...
  B1 35/120 bài · 10/20 bộ     [Cập nhật]
  A2 20/80 bài                 [Gỡ]
  [Tải thêm]   [Tải toàn bộ]
  Tiến độ job: bytes + mục đã cài
  [Tạm dừng] [Hủy] hoặc [Tiếp tục]
F [Thử lại mục lỗi] nếu có
```
Detail T21 giữ title/level/topic/source/license/progress. Chưa tải: metadata preview và CTA Tải bài/bộ (bytes); đã tải: Bắt đầu/Tiếp tục hoặc Xem bộ từ, giữ CTA Thêm bộ từ riêng; update: banner nhỏ và action Cập nhật, CTA học bản cũ vẫn hoạt động. Không hiển thị nội dung chưa tải giả. Home bell + unread, Notification stack, Settings > Thông tin ứng dụng > Cập nhật nằm ngay sau mục Giới thiệu/phiên bản, dùng cùng row/divider trong nhóm; không để link rời dưới nhóm. Màn Cập nhật giữ thiết kế 0.2.1.

#### Home — Lời chào, slogan và Daily English
Header Home dùng tên GStudy và bell thông báo; entry Cài đặt qua tab sẵn có. Dưới header là ngày lịch local (thứ/ngày/tháng) và lời chào có 👋, độc lập dashboard/network. Giờ local: sáng 05:00–11:59, chiều 12:00–17:59, tối 18:00–21:59, khuya 22:00–04:59; cập nhật focus/foreground và theo phút khi active, cleanup blur/background. Không thêm setting hoặc network cho lời chào.
```text
H GStudy                         [Thông báo]
B Thứ tư, 9 tháng 12
  Chào buổi chiều! 👋
  [Mục tiêu hôm nay — số liệu thực]
  ❝ English of the day               A2
  Small progress is still progress.
  Tiến bộ dù nhỏ vẫn là tiến bộ.
  Tiếp tục học ...
F 5 tabs hiện có
```
Câu mỗi ngày là slogan động theo BR-09, nằm dưới mục tiêu, dạng section thoáng không nền card riêng; nhãn/icon quote bên trái, level bên phải, EN đậm và VI secondary. Không thêm dòng slogan thương hiệu tĩnh vào Home. Luôn hiện đủ EN/VI, không có nút Ẩn nghĩa, menu hoặc icon lưu. Không ảnh remote, carousel hoặc animation bắt buộc; wrap theo font scale, locale EN/VI phù hợp. Không có entry/màn cài đặt Tiếng Anh mỗi ngày hoặc nút kiểm tra cập nhật thủ công; app tự cập nhật ngầm. Hai preference enabled/showTranslation legacy được giữ nguyên để tương thích backup nhưng không điều khiển hiển thị Home, không reset dữ liệu.

### Thao tác
- Row tap mở detail, trailing download/update chỉ thực hiện action đó, không điều hướng; downloaded trailing icon là trạng thái, không tạo nút vô nghĩa. CTA tải chỉ hiện khi tập đang xem có mục remote chưa tải hoặc version mới; không có mục cần tải thì ẩn CTA, vẫn có entry quản lý qua icon header/Settings. CTA Tải học liệu B1 mở planner auto tick B1 và hai loại; nếu entry từ topic dùng topic hiện tại; CTA Tải toàn bộ chọn tất cả level và hai loại, vẫn xác nhận bytes. Không cần long press hoặc tick từng row. Chọn nhiều tùy chọn qua sheet; đóng sheet giữ list scroll/filter/search. Ngoài manager, chỉ job running hiện dòng tiến độ gọn; không hiện lỗi/Quản lý tải xuống kéo dài cho paused/partial. Manager giữ progress running/paused; partial dùng thông báo gọn và footer Thử lại/Đóng. Đóng kết thúc lượt tải chưa hoàn tất, giữ mọi mục đã commit; mở lại không hiện lỗi cũ. Không tự retry khi điều hướng/đóng. ready/canceled ẩn banner ngay, giữ metadata recovery. Không modal chặn học; chuyển tab không hủy job đang chạy khi app active. Không hứa background download nếu native chưa hỗ trợ.
- Filter state thuộc screen/session, Back từ detail giữ query/scroll; clear search không reset filter khác; reset filter có action riêng. Refresh metadata giữ list cũ, không reset selection; nếu plan thay đổi trước xác nhận, cập nhật số mục/bytes và yêu cầu xác nhận lại. Khi đang tải, chụp plan; catalog mới không tự mở rộng job. Sau commit cập nhật row và count tại chỗ, không nhảy scroll, không tự mở Reader. Tải xong deck không tự import; user chọn Thêm bộ từ và preview T17. Gỡ theo level/loại có xác nhận số mục và bytes thực có thể giải phóng; không gỡ mục bundled hoặc đang được tham chiếu.
- Bell mở inbox; bấm cả row đánh dấu đọc và mở route an toàn; đánh dấu tất cả chỉ hiện khi có unread; Store CTA chỉ khi link xác minh. Settings chỉ hiển thị version/lần kiểm tra thành công và retry thủ công; không có công tắc auto-check. Kiểm tra metadata cold start là hành vi app bắt buộc, bỏ qua opt-out legacy; Daily English giữ lifecycle riêng theo BR-09. Notification permission không cần cho in-app.

Daily English chỉ đọc và luôn hiện tại Home khi có nội dung hợp lệ; không có thao tác bật/tắt hoặc cập nhật thủ công. Refresh pack không đổi snapshot ngày hiện tại; không ghi hoạt động học từ việc hiển thị câu.

### Trạng thái
Local ready ngay; refreshing giữ list, skeleton chỉ khi chưa có dữ liệu. Offline vẫn tìm/lọc metadata cache và học mục đã tải; mục chưa tải hiện “Cần Internet để tải”, CTA disabled hoặc retry khi online; không phủ lỗi lên toàn list. Cache chưa có: starter bundled + banner kiểm tra khi có mạng. Filter empty: “Không có học liệu phù hợp” + Xóa bộ lọc; kho rỗng thật khác filter empty. Download queued/downloading/verifying/installing/paused/partial/error/ready; progress bytes thật, indeterminate khi thiếu total; update lỗi giữ bản cũ. Incompatible hiển thị yêu cầu phiên bản nếu có contract, không tải. Không còn mục cần tải: “Đã tải đủ” và CTA disabled. Hết dung lượng mở manager. Touch target ≥48dp, label đọc được gồm tên bài và action, selected/disabled/busy state, focus restore sau sheet, announce kết quả job không đọc từng byte; dynamic type, safe area, dark/light, Reduce Motion, vi/en, test 320/390/430dp. Không chỉ dùng màu để phân biệt trạng thái.

Daily English ready bundled/cache, no eligible content (ẩn section), updating/error (Home giữ câu cũ); không skeleton chặn Home hoặc báo offline nếu câu local dùng được.

Toast cold start dùng icon theo loại, title đậm riêng với message tối đa hai dòng, action chữ Xem/chevron; cả vùng nội dung là một target mở đích, nút × của host chỉ đóng toast. Inbox dùng row có icon, title/message đầy đủ, badge Chưa đọc hoặc nhãn Đã đọc và chevron; không có nút Xem/Đóng lớn riêng từng mục. Bộ lọc loại wrap, summary unread rõ, nút Đọc tất cả ẩn khi đã đọc hết.

Toast cold start: sau metadata commit và navigation ready, gộp mọi thông báo chưa đọc/chưa đóng/chưa từng toast thành một toast 5 giây có nút Xem và đóng sớm. Học liệu mở Thư viện > Khám phá; app mở Cập nhật; news hoặc hỗn hợp mở Thông báo. Đóng/hết giờ không đánh dấu đã đọc hoặc xóa inbox. Claim persist trước trình bày để mỗi ID chỉ toast một lần qua restart; crash sau claim có thể bỏ qua toast nhưng inbox vẫn giữ. Không toast cho Daily English/model/dictionary, request lỗi hoặc không có thay đổi.

## 4. Dữ liệu và tích hợp
Delta 0.4.10: migration kế tiếp thêm `remote_update_notices.presented_at` nullable, độc lập read/dismiss, không backup. Dữ liệu cũ giữ nguyên. App release hợp lệ theo platform/installed build sinh notice ID `app:<platform>:<latestBuild>` ổn định, chỉ insert nếu chưa tồn tại. Claim các notice trong transaction có fence active/navigation; lỗi rollback cả claim.
### Daily English wire contract (đề xuất Assets)
- Optional manifest `dailyContent: {schemaVersion:1,version:integer,path,byteLength,sha256,itemCount}`; path immutable tương đối dưới `daily-content/en-vi/`, HTTPS origin allowlist hiện có. Pack JSON `{schemaVersion:1,version,items:[{id,version,type,level,text,translation,enabled,displayDate?,provenance}]}`. ID ổn định, version nguyên dương; type theo BR-09; level A1–C1 hoặc null; displayDate ngày lịch hợp lệ hoặc absent; provenance nguồn/quyền/review rõ. Tối đa một enabled assignment mỗi ngày; duplicate ID, enum sai, version/hash sai, chuỗi rỗng hoặc vượt giới hạn từ chối toàn pack. Đề xuất cap 2 MiB UTF-8, 5000 mục, 500 UTF-16 mỗi text/translation; đo trước chốt. Không HTML/URL hành động trong nội dung. Không dùng chung version với app. Assets sinh descriptor/count/hash từ pack đã duyệt, tăng version khi bytes nội dung đổi, không sửa version đã phát hành. Pin fixture trước app code; manifest cũ thiếu field vẫn hợp lệ.
- Local pack bundled immutable + remote validated cache; stage/verify/atomic promote, không downgrade, cùng version khác hash từ chối. Cache tái tạo được không backup; snapshot ngày và preferences là dữ liệu local, giữ qua restart và backup theo F08 nếu có owner scope; restore không tự khởi chạy request; lifecycle active bình thường tiếp tục kiểm tra theo quy tắc app. F08 export/import optional `dailyEnglishPreferences` (enabled/show_translation/rotation) và `dailyEnglishSnapshots`, đều theo owner/profile; archive cũ thiếu hai arrays được nhận như rỗng, official cache/job không export. Snapshot chứa ID/version/text/translation/level/type và localDate; unique owner/profile/date; lịch sử snapshot có giới hạn 366 ngày; rotation ID/ngày riêng tối đa 5000 mục giữ chu kỳ tránh lặp khi pool lớn hơn số snapshot, không xóa dữ liệu học. Không cần bảng mới nếu store hiện có đáp ứng atomicity. Không lưu secret hoặc gửi profile/level lên Assets.

Endpoint dự kiến: https://raw.githubusercontent.com/ToiNguyen321/g-study-assets/main/updates/manifest.json . Base root cùng origin/repo/main; catalog path relative root; item path relative thư mục catalog. Manifest schemaVersion=1, revision positive safe integer, app.ios/android nullable hoặc {latestVersion,latestBuild}; learningContent {path,catalogVersion,byteLength,sha256,lessonCount,deckCount}; announcements [{id,kind,publishedAt,vi:{title,message},en:{title,message}}]. Kind news/app/learning-content. Catalog schema 1 en/vi, lessons/decks, item ID/version/download.path/byteLength/sha256 theo Assets. Validate enum, lengths, unique ID/version, counts, SHA256 lowercase 64 hex, integer bounds, no traversal/absolute URL/redirect ngoài origin; không thực thi payload. Đề xuất cap manifest 512 KiB, catalog 16 MiB, item 2 MiB, timeout 15s metadata; đo trước khi chốt. HTTPS + hash integrity, chưa có signature độc lập. ETag tùy khả năng; 304 chỉ dùng cache hợp lệ. Không gửi owner/profile, dữ liệu học hoặc secret; hosting có thể nhận IP/request metadata, cập nhật privacy nếu cần.
Cache device-local manifest/catalog/lastSuccess/ETag; notification read state device-local, registry source mapping owner/profile theo T21; không tạo DB thứ hai. Backup giữ imported material/sense/card/history và mapping cần thiết; cache/read state tái tạo được, không export. Restore invalidate job generation và reconcile mapping; migration additive theo registry thật, test fixture/FK/rollback. Không giữ transaction trong network.

### Local storage và ownership (đề xuất map vào source)
- Catalog metadata/cache device-local không chứa owner; payload official immutable theo (kind, sourceId, version), hash và byteLength, location hoặc JSON validated; unique key và registry ready chỉ khi payload tồn tại hợp lệ. Tách latest available (catalog) khỏi latest installed (registry); bundled được resolve từ T21, không nhân bản. Dùng SQLite hiện có cho registry và payload text nếu audit xác nhận phù hợp; nếu dùng file, chỉ relative sandbox path và recovery journal theo DATA_CONTRACT. Không thêm DB engine. Index kind/level/sourceId/version; topic filter dùng index/quan hệ hiện có hoặc metadata projection đã đo. Không parse toàn bộ payload khi render list.
- CatalogMaterialLink/CatalogDeckLink của T21 vẫn là mapping owner/profile; không hard FK từ user data sang cache có thể gỡ. Snapshot đã học giữ nguyên. Job metadata device-local: jobId, catalog hash, scope, selection snapshot, state, per-item outcome, staging refs, error code; không lưu raw network log. Persist tại boundary commit/pause/cancel, không ghi mỗi byte. Một active job; retry idempotent. Không tạo bảng nếu source đã có tương đương.
- Backup giữ dữ liệu cá nhân và mapping như T21; official downloaded payload/cache/job không export mặc định (đề xuất), restore hiển thị cần tải lại nếu payload không còn; bản đã materialize/quiz/history vẫn học/xem offline. Không xóa payload hợp lệ đang có chỉ vì restore; reconcile scope và registry. Migration additive, rollback/FK fixture, không cấp số migration trước audit.

### Contract pack phía Assets (đề xuất, chưa có trên main)
- Giữ file lesson/deck và catalog hiện có. Sinh gzip JSON pack deterministic theo level × kind và toàn kho; không tạo pack rỗng. Đề xuất envelope schemaVersion=1, items [{kind,id,version,payloadBase64}] trong đó payloadBase64 là bytes JSON gốc để kiểm đúng SHA-256 từng mục; đo overhead trước chốt. Descriptor mở rộng optional `learningContent.packs` trong manifest: [{id,level (A1–C1 hoặc all),kind (lesson/deck/all),path,byteLength,sha256,uncompressedByteLength,itemCount,catalogSha256}]. Pack ID/path immutable theo hash; catalogSha256 khớp catalog đang dùng. App cũ bỏ qua field optional; nếu parser cũ strict thì version/compatibility phải được duyệt trước phát hành. Không thay schema lesson/deck. Assets sở hữu wire contract cuối, pin fixture thực trước code app.
- Generator chỉ đọc catalog public đã validate, kiểm bytes/hash từng file, sinh pack và descriptor/count tự động, không tự duyệt draft. Build lặp cùng input ra cùng bytes; CI test deterministic, tamper, missing/duplicate item, count và coverage. Publish pack immutable trước metadata trỏ tới nó; không xóa file đang được catalog cũ tham chiếu. Version app vẫn nhập tay. Audit workflow hiện có, quyền lưu artifact và giới hạn GitHub trước chọn nơi host; không tự publish khi chưa được cấp quyền.
- App validate compressed bytes/hash trước giải nén, cap output thực, kiểm envelope, base64 decode giới hạn, exact membership theo catalog và từng hash/ID/version; từ chối duplicate, mục lạ, thiếu mục, schema sai. Stage trong sandbox, không giữ toàn bộ kho trong RAM nếu benchmark không đạt; đề xuất cap 32 MiB nén/128 MiB giải nén, kiểm peak disk gồm staging và bản cũ; đo trên thiết bị phổ thông trước chốt. Không thực thi payload. Pack lỗi giữ dữ liệu cũ; fallback queue theo xác nhận. Cache pack tái tạo được không backup; giữ mapping và học liệu offline đã tải theo chính sách T21/restore, nếu không export payload thì báo cần tải lại và không mất dữ liệu đã học.
- Bằng chứng sizing từ catalog main: 20 bài 266.469 bytes, 10 deck 90.988 bytes, catalog 14.768 bytes; 1.000 bài + 500 deck ước tính 17,87 MB JSON theo mẫu C1. Chưa đo gzip, peak disk/RAM, SQLite; UI dùng bytes descriptor thật, không hardcode ước tính.

## 5. Thiết kế kỹ thuật
### Component và state
Update checker use case + repository/HTTPS adapter; reuse T21 downloader và validator, T17 importer; Home chỉ nhận summary, notification screen hook sở hữu filter/read state, Settings hook gọi refresh; shared primitives không chứa business logic. Catalog screen hook sở hữu query/filter/scroll anchor; CatalogFilterBar, CatalogItemRow, CatalogDownloadSummary và DownloadJobStrip là screen-local, nhận props/callback typed; reuse row primitive nếu contract phù hợp, không import component chéo screen. Shared download state từ repository/job coordinator, detail và manager subscribe cùng nguồn, không nhân bản state. Pure projection join catalog + registry + T21 progress, không SQL trong UI; query paginated/virtualized, debounce search và ignore stale. Tách catalog diff pure function, manifest parser, download orchestration; không thêm framework tài nguyên chung. Download screen hook sở hữu selection; level rows, filter, summary và progress là screen-local components; pure planner dedupe và chọn pack/queue; batch orchestrator dùng downloader/installer T21, không copy logic import. Assets generator/test nằm repo Assets.
### Lifecycle và chất lượng
Single-flight, AbortController/native cancel theo base; stale generation khi restore/profile switch/unmount; cache atomic, bounded retry, backoff lỗi; không log raw payload. Kiểm tra AppState/network adapter hiện có trước dependency mới. Test màn tại __test__ của screen, shared logic tại owner module. TSDoc giải thích ID/version và cache consistency.

Daily English: Home nhận projection từ use case chọn câu pure + clock inject, section screen-local hiển thị snapshot EN/VI, không có settings hoặc action cá nhân hóa. Reuse checker T30 và staging adapter, không tạo timer/network service riêng. Reconcile ngày khi foreground và khi Home active, cleanup listener; không block hydrate, không preload toàn bộ học liệu. Assets generator/test riêng trong repo Assets, chỉ công bố pack đã duyệt.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T30.01 | Audit source, pin fixture Assets, xác minh endpoint | none | AC-01 |
| T30.02 | Parser, cache, cold-start checker | T30.01 | AC-02, AC-03 |
| T30.03 | Diff, toast một lần và thông báo lưu lại, Settings | T30.02 | AC-04, AC-05, AC-19 |
| T30.04 | Tích hợp tải học liệu T21/T17 | T30.02 | AC-06, AC-07 |
| T30.05 | Assets: pack generator, descriptor, CI và fixture | T30.01 | AC-09 |
| T30.06 | App: auto-select level, batch planner, pack/queue và UI | T30.04, T30.05 | AC-10, AC-11, AC-12, AC-13, AC-14 |
| T30.08 | Assets: Daily English schema, generator, fixture và seed đã duyệt | T30.01 | AC-16 |
| T30.09 | App: Daily English Home, cache và chọn ngày | T30.02, T30.08 | AC-17, AC-18 |
| T30.07 | Regression, backup, native QA | T30.03, T30.06, T30.09 | AC-08, AC-12, AC-15, AC-18 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Fixture manifest/catalog thật khớp schema và hash. Kiểm thử: GET endpoint QA/public đã duyệt, verify bytes và descriptor; không dùng production để mutation.
- AC-02 — Cold start offline/timeout vào Home và học được. Kiểm thử: fake network fail, mở app, đọc/ôn; restart giữ cache.
- AC-03 — Cold-start/manual single-flight, revision/hash sai giữ cache. Kiểm thử: fake clock, concurrent triggers, 304, stale revision, mismatch deploy, retry thành công.
- AC-04 — 100→200, sửa 10 mục không đổi count, remove/add cùng count đều diff đúng. Kiểm thử: fixture ID/version, mở Home, đọc tin, restart không duplicate.
- AC-05 — App metadata null không hiện update; build mới hiện CTA đúng platform. Kiểm thử: Settings/Home flow, link thiếu disabled, locale và a11y.
- AC-06 — Tải lesson/deck hợp lệ dùng offline, retry không trùng. Kiểm thử: chọn item, download, restart airplane mode, học; lỗi hash/schema/no-space/cancel giữ bản cũ.
- AC-07 — Update không mất ghi chú/FSRS/snapshot. Kiểm thử: fixture bài đã sửa và deck trùng sense, cập nhật, kiểm ID/log/notes và membership; rollback DB lỗi.
- AC-08 — Restore/migration giữ mapping và lịch sử, không ghi sang profile cũ. Kiểm thử: backup round-trip, restore giữa download, native iOS/Android foreground/reconnect, typecheck/lint/test theo manifest thật.

- AC-09 — Assets build pack từ catalog public, hash/count/membership đúng và deterministic. Kiểm thử: fixture nhiều level, thêm/sửa mục, draft bị loại, file thiếu/hash sai bị chặn, build lặp giống bytes; manifest chỉ trỏ pack đã có.
- AC-10 — Mở màn với B1 tự tick B1 và hai loại, unknown gợi ý đúng, chọn tất cả/chủ đề/loại tính đúng mục và bytes, không network download trước xác nhận. Kiểm thử screen flow với catalog trộn bundled/installed/new, level rỗng, refresh khi đang chọn, font lớn.
- AC-11 — Tải level/toàn kho bằng pack hoặc queue đúng plan; mục trùng không tải/cài lại ngoài trường hợp bytes full pack, không tự tạo card/FSRS. Kiểm thử 100→200, chọn nhiều level/chủ đề giao nhau, pack hỏng/thiếu mục/oversize, fallback có xác nhận, offline mở bài đã tải.
- AC-12 — Batch pause/cancel/retry/restart/restore/profile switch giữ mục đã commit và lịch học, không duplicate hoặc ghi nhầm owner. Kiểm thử integration DB/file fixture, lỗi giữa batch, hết disk, stale revision, native iOS/Android đo peak RAM/disk và thời gian tải pack thực.

- AC-13 — Khám phá dùng các màn stack riêng level → chủ đề → danh sách cho bài đọc/bộ từ; popup bộ lọc có draft/Áp dụng, tìm kiếm debounce 300 ms; hiển thị đúng trạng thái bundled/installed/new/update và lọc/search theo level/topic/kind/status; row action không mở detail; Back giữ filter/scroll. Kiểm thử: screen flow fixture 1.500 metadata, mở B1, lọc chưa tải, tìm, tải một mục, row/count đổi tại chỗ, mở detail rồi Back; offline/cache rỗng và font lớn. Test tại __test__ của screen owner.
- AC-14 — CTA tải level/chủ đề/toàn kho mở đúng selection, không tự tải; job progress đồng nhất list/detail/manager, chuyển tab không mất job, tải deck không tự import. Kiểm thử: mở từ Khám phá B1, xác nhận, chuyển tab, pause/retry, hoàn tất, kiểm Vocabulary/FSRS không đổi; mock network tại adapter boundary.
- AC-15 — Install/recovery/gỡ bảo toàn dữ liệu cá nhân. Kiểm thử: pack có mục sai hash cuối → không install; crash sau promote trước commit → reconcile orphan; crash sau commit → retry no-op; cùng version khác hash từ chối; update bài đã ghi chú giữ snapshot; gỡ level không xóa bản đã học; restore backup thiếu cache báo tải lại; native đo peak RAM/disk, list scroll và startup không block.

- AC-16 — Assets sinh pack/descriptor deterministic từ nội dung đã duyệt; Kiểm thử: duplicate ID/date, sai level/type, thiếu quyền, hash sai, pack quá cap, manifest cũ thiếu field.
- AC-17 — Home chọn đúng câu theo ngày/level, giữ câu khi restart/refresh/đổi level, ưu tiên assignment, offline fallback và không lặp khi còn câu phù hợp. Kiểm thử: fake clock qua nửa đêm/timezone, unknown level, tập rỗng, pack lỗi, snapshot ngày cũ, Home luôn EN/VI ở Debug và khi rollout remote bị tắt như Release, kể cả enabled/showTranslation legacy false, không action ẩn/lưu, không entry Settings; test screen __test__.
- AC-18 — Tự cập nhật nhẹ khi app active có mạng, kể cả cellular, không cần opt-in; không tải lesson/deck, không đổi FSRS/streak, rollback giữ câu cũ, backup/restore giữ snapshot và không khởi chạy network trong restore. Kiểm thử: fake network/cancel/hash/oversize, native Home startup offline, font lớn/dark mode/a11y, restore giữa tải.

- AC-19 — Cold start có mạng bỏ TTL và chỉ kiểm metadata một lần/process; resume không gọi lại, caller trùng join. Học liệu/news/app hợp lệ tạo toast gộp một lần, bấm mở đúng nơi; hết giờ/đóng vẫn còn inbox, restart không lặp. Kiểm thử: real-SQLite claim/reopen/rollback, startup checker single-flight và screen flow toast/điều hướng/foreground.

## 8. Quyết định và giới hạn
Delta 0.4.12 (yêu cầu chủ dự án 09/12/2026): thiết kế lại toast và màn Thông báo theo theme hiện có; bỏ action Đóng thông báo ở inbox để giữ nội dung xem lại. Giữ dismiss toast tạm thời, chống spam/claim/lifetime 5 giây và điều hướng typed. Không đổi shared toast host hoặc thêm dependency.
Delta 0.4.11 (yêu cầu chủ dự án 09/12/2026): slogan Daily English phải hiện ở cả DEV/Release; bỏ điều kiện rollout ở riêng phần hiển thị slogan. Không bật toàn bộ remote feature hoặc thay quyền release. Link Cập nhật chuyển vào nhóm Thông tin ứng dụng sau Giới thiệu/phiên bản; giữ route và điều kiện khả dụng hiện có.
Delta 0.4.10 (yêu cầu chủ dự án 09/12/2026): chỉ kiểm metadata tự động khi mở app lần đầu trong process và toast mỗi cập nhật một lần, thông báo lưu để xem lại. Thay thế TTL 60 phút/foreground metadata của bản trước; Daily English giữ cập nhật ngầm riêng. Không cấp quyền bật production rollout hoặc release.
Required: version app nhập tay sau Store; dữ liệu học liệu tự sinh ở Assets; không push, không bắt mạng. Proposed: TTL/caps/UI nêu trên. UNVERIFIED: endpoint runtime, app source, native Store links, CI snapshot mới. Không bật remote feature production trước khi endpoint và compatibility/QA đạt; không tự duyệt release. Không thay catalog bundled hoặc installer dictionary/model. Contract Assets là nguồn wire format; app pin fixture theo commit và không tự đổi schema. T30 là ID do chủ dự án xác nhận; T29 dành cho nhắc lịch học, không thay đổi task đó.

Required delta 0.2.0: auto tick level, tải level/chủ đề/toàn kho do user xác nhận; giữ tải từng mục. Proposed: gzip envelope, descriptor, caps/concurrency và unknown fallback. UNVERIFIED: pack generator/hosting chưa triển khai, contract chưa pin, benchmark chưa chạy. Chỉ bật pack khi Assets và app cùng đạt AC; queue không giả pack. Không thay T21 level/placement hoặc T17 membership.

Delta 0.3.0: mở rộng UI Khám phá T21, download manager, lifecycle install/recovery và ownership; giữ T29 nhắc lịch học. Quyết định UX đề xuất: Bài đọc mặc định, list unknown = Tất cả, download unknown gợi ý A2; gỡ/cache backup như mục 4 cần đối chiếu source. Áp dụng mobile UI plugin và design system GStudy, không thay theme/navigation root. UNVERIFIED: chưa có screenshot/source app để audit visual thực tế, chưa triển khai pack Assets hoặc benchmark.

Delta 0.4.0: chủ dự án yêu cầu thêm Daily English. P0/P1/P2 và UI theo BR-09; proposed: seed 100, cap, retention, tự cập nhật nhẹ mặc định trên mọi mạng, không có công tắc cập nhật (quyết định chủ dự án 09/12/2026). UNVERIFIED: chưa có pack/seed đã duyệt, generator Assets hoặc app implementation; chưa xác minh wire compatibility, không tự publish.

Delta 0.4.1 (quyết định chủ dự án 09/12/2026): bộ câu mẫu dùng để implement trước, chủ dự án sẽ bổ sung dữ liệu chuẩn sau; không giả đã đủ 100 câu. Daily English là bộ câu EN/VI cache offline, không phải bộ câu hỏi. Tự cập nhật ngầm khi active có mạng kể cả cellular, bỏ opt-in Wi-Fi và công tắc cập nhật. Giữ ẩn card/ẩn nghĩa; câu hôm nay bất biến. Các thay đổi này thay thế quy tắc opt-in cũ ở 0.4.0.

Delta 0.4.2 — UI theo ảnh Android của chủ dự án 09/12/2026: áp dụng plugin UI/UX Designer/mobile-app-ui trên design system GStudy. Cập nhật dùng vùng trạng thái/version/lastSuccess riêng, auto-check cùng hàng switch, navigation phụ dạng row, privacy mở xem chi tiết. Notification dùng chip wrap có selected/check, action đọc tất cả gọn và empty state. Manager dùng chip level/kind, nhóm selection/summary, format bytes IEC; không gọi là đã tải đủ khi thiếu metadata/chưa chọn. Job hiển thị progress theo số mục commit thật cùng bytes nhận, pause/resume/cancel đặt cùng nhóm. Khám phá đưa loại nội dung/search/filter lên đầu, gộp status/sort và giảm độ cao header để sớm thấy list. Không đổi theme chung, tab/route, downloader hoặc quy tắc xác nhận; đây là delta presentation của T30.03/T30.06.

Delta 0.4.3 — quyết định bổ sung 09/12/2026: bỏ mọi công tắc tự kiểm tra metadata, luôn check sau hydrate/foreground/reconnect theo TTL/backoff, không reset DB/preference cũ. Settings không cho tắt hành vi app này. Khám phá không hiển thị job ready/canceled hoặc CTA tải khi không có mục cần tải, không có nút Kiểm tra ngay đứng riêng khi cache còn dùng được. Status/sort nằm trong panel bộ lọc; filter đóng thì danh sách có ít chrome hơn.

Học liệu offline đổi sang checklist phân nhóm (level kèm số đã có/cần tải; loại học liệu; chủ đề dạng disclosure), summary số mục/bytes và CTA chung trong footer; job chỉ xuất hiện khi cần xử lý. Popup chủ đề dùng duy nhất FlatList làm scroll owner, overlay `scroll:false`, không lồng virtualized list trong ScrollView. Tên chủ đề có nhãn VI/EN, ID wire và filter không đổi. Không hiển thị thuật ngữ cache/bytes thô ở action cho người dùng. UI states có regression cho tải xong → banner/CTA biến mất, chọn all topic đóng popup, legacy auto_check=0 vẫn check sau TTL.

Delta 0.4.4 — phản hồi bổ sung của chủ dự án 09/12/2026: batch running/paused/partial sở hữu footer manager; chỉ một primary pause/resume/retry và một cancel, không có Start mới trùng với Retry. Partial chưa cancel không được ghi đè bởi start mới. Lỗi DNS/timeout có message kết nối phù hợp tác vụ tải; batch ngừng dispatch khi lỗi mạng đã xác định, giữ mục commit và cho retry thủ công. Khi partial chưa nhận byte/commit thì không vẽ progress 0% và hàng 0 B vô nghĩa.

Không đưa GitHub, metadata/request/IP, payload/SQLite/cache hoặc cơ chế lưu trữ vào copy của màn Cập nhật/Học liệu offline; bỏ disclosure kỹ thuật riêng ở Cập nhật. Chỉ hiển thị điều giúp người học chọn tải, biết dung lượng và xử lý lỗi. URL allowlist, hash, contract quyền riêng tư và chi tiết hạ tầng vẫn nằm trong docs/source, không nới validation hoặc transport.

Delta 0.4.5 — yêu cầu chủ dự án 09/12/2026: thư mục level → màn Chủ đề → màn Danh sách dùng stack routes riêng; bộ lọc là popup draft + Áp dụng, không inline. (Luồng trung gian của delta này được thay bởi 0.4.8 bên dưới.) Áp dụng cho bài đọc và bộ từ; giữ tìm kiếm metadata, phân trang 20 mục và nhảy trang trong từng thư mục. Không thêm root tab, backend hoặc thay dữ liệu cá nhân.

Delta 0.4.6 — chủ dự án yêu cầu bổ sung lời chào theo buổi và slogan app trên Home; giữ câu thương hiệu đã có trong T19, không thay đổi cơ chế Daily English.

Delta 0.4.7 — ảnh tham chiếu chủ dự án 09/12/2026: Home dùng header GStudy, ngày/lời chào 👋; slogan là câu EN/VI mỗi ngày dưới mục tiêu, bỏ dòng slogan tĩnh vừa thêm, nút Ẩn nghĩa/menu/lưu và công tắc hiện nghĩa. Giữ dữ liệu mục tiêu thực, không hardcode 12/20 thẻ từ ảnh.

Delta 0.4.8 — phản hồi cuối 09/12/2026: chọn level mở thẳng danh sách, chủ đề lọc tùy chọn trong popup; bỏ route Chủ đề trung gian. Lỗi tải chỉ ở manager, partial có Đóng, không sticky trên nội dung. Compatibility: thêm migration 034 bổ sung rotation nếu thiếu ở bản cài schema 33 sớm; không sửa/reset snapshot, preference hoặc tiến độ/FSRS. Bản schema 33 đã có rotation được giữ nguyên.

Delta 0.4.9 — chỉ đạo chủ dự án 09/12/2026: bỏ toàn bộ cài đặt Daily English và nút/version kiểm tra cập nhật, không chỉ bỏ copy giải thích. Home luôn hiện câu EN/VI hợp lệ; bỏ qua opt-out legacy nhưng giữ nguyên dữ liệu backup, cập nhật ngầm theo lifecycle đã duyệt.
