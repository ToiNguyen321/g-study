<!-- legacy-spec: {"featureId":"F08","ownerTasks":["T12"]} -->
# F08 — Cài đặt, backup và tiến độ

**Task:** T12 · **Phụ thuộc:** T11 · **UI:** S01,S16,S17,S19 · **Sở hữu:** LanguageProfile, AppSettings, backup

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Delta sửa giao diện 08/12/2026 cho Home/S08: tải lại khi focus giữ nội dung đã có của đúng hồ sơ, không chèn dòng loading đẩy nội dung Home hoặc xóa/dựng lại câu đang chọn ở Luyện tập. Vẫn revalidate dữ liệu; đổi hồ sơ, đổi/xóa tài liệu phải bỏ nội dung không còn hợp lệ, không dùng kết quả trả muộn của luồng cũ. Nút câu đang chọn và các lựa chọn trong popup S08 căn trái, giới hạn chiều rộng để câu dài xuống dòng trong khung. Không đổi navigation, DB hoặc cách tính tiến độ.

Nhu cầu: cấu hình AI và bảo vệ dữ liệu học. Settings: hồ sơ tiếng Anh hoạt động, giải thích vi, voice/locale hỗ trợ, mục tiêu ôn ngày (1–100), cấu hình Gemini cá nhân và thử kết nối; credential chỉ secure storage, loại khỏi log/backup. Today hiện tiếp tục, số đến hạn, luyện gần đây; Progress đếm từ đang hoạt động, review log, attempt đã nộp, số ngày lịch local riêng biệt có hoạt động. Không bịa thời lượng/streak; hoãn thời lượng nếu chưa đo đáng tin. Dữ liệu rỗng hiện 0.

Phần Gemini cá nhân được thực hiện trong T05 theo yêu cầu chủ dự án. Cài đặt hỗ trợ nhập, kiểm tra, thay và xóa API key ở thiết bị, cùng nút dịch câu mẫu. Quản lý backup và thống kê theo backlog F08. Xem [hợp đồng Gemini cá nhân](AI_PROVIDER.md).

Delta theo yêu cầu chủ dự án 06/12/2026: Settings nhóm **AI và từ điển** gồm ba destination AI ngoại tuyến, Gemini và Từ điển offline. **Học tập**, **Giao diện**, **Widget** và **Dữ liệu** là các nhóm chức năng riêng. Gemini mở route `GeminiSettings`, gom nhập/ẩn-hiện/thay/xóa key, thử kết nối/dịch mẫu và chọn/nghe thử giọng Gemini. Màn chính chỉ có hàng tóm tắt trạng thái cấu hình và giọng đã lưu, không chứa key input hoặc picker giọng. Giọng AI offline vẫn quản lý độc lập.

Màn Gemini có nội dung cuộn và footer lưu cố định: có key mới thì kiểm tra key qua luồng T05 hiện có rồi lưu; chỉ đổi giọng thì lưu local preferredVoice, không cần gửi request Gemini. Bấm nghe thử/dịch mẫu mới dùng luồng mạng được mô tả. Giữ preview/cache theo F05, key ở secure storage và không đưa vào backup. Lưu giọng chỉ cập nhật preferredVoice, không ghi đè locale/dailyReviewGoal; lưu phần Học tập giữ giọng hiện hành. Key và profile là hai cổng lưu riêng: nếu key đã lưu nhưng lưu giọng lỗi, phản ánh trạng thái key mới và giữ draft giọng để retry, không báo tất cả thành công. Back có xác nhận bỏ draft/hủy request đang kiểm tra; không tự tạo preview hoặc lưu khi chọn giọng. Screen → VM điều phối → personalGemini/localApp hiện có; không thêm service hoặc schema.

Trong **Học tập**, tùy chọn **Tự lưu từ được tô màu** mặc định bật và lưu ngay khi thay đổi. Lựa chọn áp dụng cho lần tô màu từ hoặc cụm từ tiếp theo trong Reader.

Delta theo yêu cầu chủ dự án 07/12/2026: S17 để thanh tab xử lý vùng an toàn phía dưới và thêm nhóm **Thông tin ứng dụng**. **Giới thiệu GStudy** hiển thị phiên bản/build của gói cài iOS, bản quyền, nguồn dữ liệu và liên hệ của GStudy. **Chính sách quyền riêng tư** và **Điều khoản sử dụng** mở hai màn đọc được ngoại tuyến. Link công khai chỉ hiển thị sau khi có URL thật. Bản HTML tiếng Việt/Anh dùng để đưa lên trang công khai nằm trong [Chính sách quyền riêng tư](../store/privacy.html) và [Điều khoản sử dụng](../store/terms.html).

Delta theo yêu cầu hoàn thiện pháp lý 08/12/2026: Giới thiệu gom **Giấy phép và ghi công**, mở danh sách có tìm theo tên và đọc nguyên văn từng thông báo ngoại tuyến; giữ quyền riêng của từng thư viện, mô hình và dữ liệu. Nội dung Việt/Anh và ba trang HTML (thêm bản quyền) dùng cùng nguồn JSON, có gate phát hiện nội dung lệch. Email hỗ trợ đã xác nhận; không tạo danh tính hoặc URL công khai giả. Việc công bố, khai báo Store và chốt quyền phân phối còn mở theo [hồ sơ pháp lý](../STORE_LEGAL_REVIEW.md), không được suy ra đã duyệt từ việc bổ sung thông báo.

Delta giới thiệu 08/12/2026: phần đầu nêu lợi ích đang có: học từ nội dung tự chọn, đọc/nghe/chép chính tả/ghi âm trong cùng app, ôn từ theo lịch, dịch AI ngoại tuyến khi binary hỗ trợ và quản lý dữ liệu cục bộ không cần tài khoản. Mô tả dịch nêu điều kiện tải mô hình; không quảng bá chấm âm vị hoặc tính năng còn giữ gate Release. Phần Giấy phép và ghi công đặt sau điểm nổi bật, gọn khi chưa mở, giữ nguyên nội dung giấy phép/NOTICE và khả năng đọc offline.

Backup: người dùng chủ động export archive di động gồm manifest.json (formatVersion, schemaVersion, exportedAt, ownerId, checksums), JSON có cấu trúc và file media theo đường dẫn tương đối. Loại credential, file tạm, AI cache có thể xóa; bao gồm segment lịch sử, note, attempt, assessment, review log và media được tham chiếu. Snapshot DB và manifest nhất quán; tạm dừng ghi khi snapshot hoặc dùng transaction hiện có. Nếu bản ghi được tham chiếu bị thiếu, báo export không đầy đủ và yêu cầu xác nhận; audio mẫu thiếu có thể tạo lại. Dùng native picker/share an toàn nếu nền tảng hỗ trợ. Cảnh báo backup có text/audio riêng tư trước export.

Restore MVP: thay thế tập dữ liệu học local, không merge. Validate manifest/version, checksum, đường dẫn an toàn (từ chối traversal/tuyệt đối/trùng), giới hạn kích thước và khóa ngoại trước khi sửa. Stage file/dữ liệu, tạo backup phục hồi, xác nhận thay thế có tính phá hủy, commit với rollback/recovery journal phù hợp; lỗi thì bản gốc vẫn dùng được. Không ghi đè credential; reset cấu hình gateway không hợp lệ nếu dự án bổ sung gateway. Không restore dở âm thầm. Format không hỗ trợ thì lỗi không mutation. Không thực thi nội dung archive. Chọn thư viện archive sau audit.

### Nghiệm thu
- F08-A1: settings tồn tại; từ chối mục tiêu sai; không secret trong export/log.
- F08-A2: export/restore fixture giữ tham chiếu, lịch sử và audio; AI cache có thể bỏ.
- F08-A3: archive hỏng/không hỗ trợ/traversal bị từ chối trước sửa live data.
- F08-A4: hủy hoặc lỗi storage giả lập giữ dữ liệu gốc; test quy trình phục hồi.
- F08-A5: số dashboard khớp fixture, zero state rõ, test ranh giới ngày local.


## Hợp đồng dữ liệu và tích hợp
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| LanguageProfile | targetLanguage, explanationLanguage, locale, dailyReviewGoal | preferredVoice; một hồ sơ đang hoạt động |
| AppSettings | activeLanguageProfileId, aiEnabled, providerConfigId, uiLocale, themeMode, readingFontSize, readingLineSpacing | một bản ghi local; không có bí mật; themeMode nhận `system`, `light`, `dark`, mặc định `system`; readingFontSize nhận 16, 18, 20 hoặc 22, mặc định 18; readingLineSpacing nhận `compact`, `standard`, `wide`, mặc định `standard` |

AppSettings lưu thêm `autoSaveHighlightedVocabulary` (boolean, mặc định bật). Migration 15 thêm cột `auto_save_highlighted_vocabulary` với giá trị 0 hoặc 1, mặc định 1 cho cả cài mới và dữ liệu đang có. Phục hồi backup schema 14 dùng mặc định 1. Backup schema 15 lưu lựa chọn hiện tại.


Theo F08; ZIP manifest version/schema/checksum, JSON + media referenced, loại secret, ai_cache, model/tài sản KittenTTS tái tạo được theo hợp đồng T14. Stage dữ liệu/media, validate trước thay thế, không ghi đè file live cùng ID khi chưa commit; rollback phải giữ cả byte file và DB. ID record audio có thể khác ID file, resolve đường dẫn đã validate. Giữ lịch sử/segment/attempt/review, upgrade backup cũ qua migration; không merge, không import executable. T12 có regression cho hai lỗi media này, phải giữ. Model đã tải vẫn có thể chọn lại sau restore; không bắt tải để đọc dữ liệu học.

Mỗi feature mới khai báo phần export/import, nâng schema và rollback ngay trong spec của nó. Backup service tích hợp theo hợp đồng, không chép lại schema feature vào tài liệu này.

## UI/UX riêng
### S01 — Hôm nay (Today)
Task T12 · [F08](F08_SETTINGS_BACKUP.md) · Không params.
```
H  GStudy                         [Cài đặt]
B  Tiếng Anh · Học hôm nay
   [Từ đến hạn] [Từ đang học] 
   Tiếp tục học
   [Tên bài | câu 4/10 | thanh tiến độ]
   [Tiếp tục]
   Luyện tập nhanh
   [Luyện dịch] [Luyện nghe]
   [Luyện nói ] [Ôn từ     ]
   Hoạt động gần đây >
F  5 tabs
```
- Card thống kê 2 cột khi đủ rộng, 1 cột khi chữ lớn; dữ liệu thật theo F08. Không streak/thời lượng giả. Tiếp tục mở Reader ở tiến độ đã lưu; bài archive không hiện. Quick action mở Practice đúng mode hoặc Review; chưa có bài mở chọn tài liệu.
- Empty: “Thêm tài liệu đầu tiên” mở S03, số liệu 0. Recent row mở S12 theo attemptId; không hiện row giả. Refresh khi focus sau mutation.

### S16 — Tiến độ (Progress)

Theo delta T20, Progress chuyển thành stack detail từ Home, có range 7/30/90/Tất cả và bốn tab nội bộ. Wireframe cũ bên dưới là tham chiếu nội dung đã có; navigation và analytics mới theo T20_LEARNING_ANALYTICS.
Task T12 · [F08](F08_SETTINGS_BACKUP.md).
```
H  Tiến độ                       [Cài đặt]
B  Tiếng Anh
   [Từ đang hoạt động] [Lượt ôn]
   [Bài đã nộp] [Ngày có học]
   Lịch sử luyện tập
   [Loại bài | ngày | kết quả >]
   [Sổ lỗi sai >]
F  5 tabs
```
- Grid 2 cột responsive, số liệu theo F08, ngày local riêng biệt; không chart giả hoặc time/streak chưa đo. Lịch sử mở S12. Rỗng 0 + CTA học, không placeholder số giả. Lọc/pagination nếu dataset lớn theo base; không yêu cầu chart mới trong MVP.

### S17 — Cài đặt (Settings)

Theo delta T20, Settings là tab root thứ năm, không có Back giả. Mục tiêu phút 5–180 hoặc tắt được lưu riêng theo owner/profile, giữ dailyReviewGoal 1–100 hiện có.
Phần Giao diện thuộc lượt theme đã duyệt. Các phần Học tập, AI và Dữ liệu thuộc T12 · [F08](F08_SETTINGS_BACKUP.md).
```
H  < Cài đặt
B  Giao diện
   (◉) Theo hệ thống  (○) Sáng  (○) Tối
   Học tập
   Ngôn ngữ: English / Giải thích: Việt
   Mục tiêu ôn [20]
   Giọng đọc / locale [v]
   Tự lưu từ được tô màu [Bật] [Tắt]
   AI [Cấu hình >]
   Dữ liệu [Sao lưu và phục hồi >]
F  [Lưu] (nếu dùng form thay vì lưu từng field)
```
- Theme đổi ngay khi chọn và persist; lựa chọn có radio/check. Ngôn ngữ khác chưa hỗ trợ thì không cho tạo profile giả. Mục tiêu 1–100, lỗi field; voice chỉ danh sách cấu hình có thật. Không hiển thị secret. Dùng cùng theme cho native status bar/dialog.
- Tự lưu từ được tô màu mặc định bật. Lựa chọn lưu ngay và khóa trong lúc ghi.

### S19 — Sao lưu và phục hồi (BackupRestore logic)
Task T12 · [F08](F08_SETTINGS_BACKUP.md).
```
H  < Sao lưu và phục hồi
B  Dữ liệu của bạn được lưu trên thiết bị.
   [Sao lưu]  Mô tả dữ liệu riêng tư
   [Xuất bản sao lưu]
   [Phục hồi] Thay thế dữ liệu hiện tại
   [Chọn file sao lưu]
   [Kết quả kiểm tra manifest / phiên bản]
   [Tiến trình thực tế / lỗi]
F  [Phục hồi dữ liệu] (chỉ khi validate xong)
```
- Export cảnh báo text/audio riêng tư; chỉ share/picker sau archive hoàn tất. Restore validate trước, preview thông tin manifest có thật, cảnh báo thay thế và confirm destructive O02. Không merge, không khôi phục credential. Chặn thao tác trùng trong commit; lỗi giữ dữ liệu gốc, báo recovery theo F08. Cancel picker không báo lỗi. Không show phần trăm nếu service chưa cung cấp tiến trình thật.
- Delta giao diện 08/12/2026: giữ chọn tệp → kiểm tra → thông tin bản sao lưu. Chỉ khi bấm **Phục hồi dữ liệu** mới mở popup xác nhận native với Hủy/Phục hồi; không tự mở popup sau khi chọn tệp và không chèn khối xác nhận phía dưới trang. Hủy/Back/đóng popup không phục hồi. Bỏ callback xác nhận cũ khi chọn lại tệp, rời màn hoặc đổi workspace; không mở trùng popup hay thực hiện trùng restore. Giữ validation, transaction, rollback và xử lý reminder/widget/tracker như cũ.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.

T20 bổ sung migration 27 (`study_preferences`, `study_segments`) và backup schema 21. Backup giữ mục tiêu phút, mốc bắt đầu tracking và các checkpoint thời gian đã xác minh; backup trước schema 21 phục hồi không có đoạn thời gian, mục tiêu mặc định 20 khi mở profile. Flush và fence tracker trước restore, không suy ra thời lượng từ thời điểm khởi động lại.

Delta Giới thiệu 08/12/2026: Giấy phép và ghi công chỉ có nút mở/đóng tài liệu giấy phép offline; ẩn danh sách tên/phiên bản thư viện, ô tìm kiếm và dòng URL source riêng. Nội dung copyright/LICENSE/NOTICE gốc được giữ đầy đủ trong tài liệu, không sửa payload hoặc quyền phân phối.

Delta input mục tiêu 08/12/2026: tách rõ đơn vị thẻ ôn (1–100 thẻ/ngày) và thời gian học (5–180 phút/ngày) trong nhãn, placeholder ví dụ và helper; placeholder không thay giá trị đã lưu. Giữ chuỗi rỗng khi xóa để nhập lại, kiểm tra số nguyên/range khi lưu, không lưu mặc định khi field rỗng. Tắt/bật trong cùng form giữ draft thời gian; bật từ trạng thái đã lưu tắt dùng draft trước đó hoặc giá trị khởi đầu 20 phút, chỉ persist sau Lưu. Không thay trần mục tiêu, scheduler/streak hoặc notification policy.


Delta 10/12/2026: nhóm Dữ liệu có thêm entry “Xóa dữ liệu người dùng”. Contract/phạm vi xóa, giữ gói offline, xác nhận và recovery do [T31](T31_USER_DATA_DELETION.md) sở hữu; backup/restore F08 hiện hữu giữ hành vi.


### Mốc dữ liệu nâng cấp 1.0.0 build 3 (10/12/2026)

Theo yêu cầu chủ dự án, giữ fixture bất biến tại `test-utils/fixtures/upgrades/1.0.0-build3/` (SQLite user_version37, backup schema22), chỉ dữ liệu hư cấu và audio tone tổng hợp, không lấy database/bản ghi trên máy cá nhân. `baseline.json` giữ hash DB/media/migration1–37 và rows ở22 bảng có dữ liệu. Regression `__tests__/UpgradeBaseline.test.ts` copy DB cũ thật sang vùng tạm, chạy production migrator2 lần, so schema với cài mới, bảo toàn row/ID/quan hệ/lịch sử/settings/audio metadata, FK/integrity, media hash và backup snapshot roundtrip. Mốc này không được tái sinh từ schema mới để vượt test; thay đổi nghiệp vụ dữ liệu có chủ đích cần assertion nâng cấp riêng được review. Giữ mốc cũ và thêm mốc theo release sau. Không thay thế QA nâng cấp trên máy, native audio restore hoặc backup cá nhân. Không đưa fixture vào runtime bundle.
