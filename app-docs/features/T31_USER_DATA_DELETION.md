# T31 — Xóa dữ liệu người dùng trên thiết bị

<!-- feature-meta:start -->
```json
{"featureId":"T31","specVersion":"0.1.1","ownerTasks":["T31"],"dependsOn":["F08_SETTINGS_BACKUP.md","T30_REMOTE_UPDATES.md"],"ui":true,"format":3}
```
<!-- feature-meta:end -->

## 1. Tổng quan
Chủ dự án yêu cầu thêm xóa dữ liệu ở Cài đặt/Dữ liệu, đã chọn giữ gói offline đã tải. Đây là reset dữ liệu trên thiết bị, không là xóa tài khoản/server. Google Play account-deletion áp dụng app cho tạo tài khoản; hồ sơ offline không thuộc phạm vi đó (https://support.google.com/googleplay/android-developer/answer/13327111?hl=en). Không tự khai báo Console hoặc công bố pháp lý. F08 sở hữu backup hiện hữu; extension này sở hữu deletion/reset.

## 2. Nghiệp vụ
Xóa mọi hồ sơ local, nội dung tự thêm/import và bản sao học, vocabulary/deck/sense/occurrence, annotations/notes/translations, review/attempt/assessment/placement/quiz/history/study analytics, generated/reference audio/recordings/pending files, AI cache và cài đặt cá nhân. Tắt/hủy lịch nhắc, xóa tap/preferences; dọn widget snapshot/Live Activity. Source hiện không có lưu API key/secure credentials Gemini; reset các field AI trong AppSettings, không giả có key để xóa. Giữ binary app/bundled assets, model/voice/dictionary đã tải và registry tương ứng, học liệu remote dùng chung không chứa tiến độ, remote_app_update_policy (không bypass force gate). Backup đã xuất ngoài sandbox và dữ liệu đã gửi nhà cung cấp ngoài app không tự xóa; UI nói rõ giới hạn.

Sau xác nhận, unmount learner/navigation/overlays; suspend tracker/inference/update jobs trước reset. Transaction xóa tập learner + ghi durable cleanup intent; cleanup ngoài DB idempotent, chỉ xóa journal sau mọi cleanup thành công. Không tuyên bố rollback sau khi transaction xóa đã commit: lỗi cleanup giữ blocking retry, restart tiếp tục trước bootstrap workspace. Không cho dùng workspace cũ khi cleanup chưa xong. Hoàn tất tạo profile/setting mặc định mới, onboarding hiện lại; gói offline và policy vẫn giữ. Không thu hồi quyền OS đã cấp. Không test xóa trên profile thật.

## 3. UI/UX
### Bố cục
Cài đặt → Dữ liệu → “Xóa dữ liệu người dùng”, stack detail có Back. Danh sách xóa/giữ và phạm vi thiết bị; gợi ý mở Sao lưu trước. Footer destructive “Xóa dữ liệu”, popup xác nhận/hủy.
### Thao tác
Cancel không mutation; confirm khóa double-submit và chuyển root sang tiến trình. Hoàn tất về onboarding mới. Lỗi hiện hướng dẫn tiếp tục xóa, không báo thành công giả.
### Trạng thái
Ready/confirm/running/retry. Safe area/scroll, footer cố định, labels VI/EN, testID ổn định. Root gate không có Back/skip khi có pending deletion.

## 4. Dữ liệu và tích hợp
Migration kế tiếp registry tạo singleton user_data_deletion (pending intent không chứa nội dung cá nhân). Không backup/restore journal. Learner tables dùng chung delete order đã có của F08; thêm các bảng TTS/job/cache cá nhân và device settings. Giữ policy/model/dictionary/remote content. Native Media thêm cleanup media cố định, không nhận đường dẫn từ UI; xóa cả orphan/pending trong audio dirs, không đụng model dirs. Giữ PRAGMA foreign_keys; rollback transaction lỗi. Không hứa secure erase forensic hoặc xóa backup ngoài app.

## 5. Thiết kế kỹ thuật
### Component và state
UserDataDeletionScreen chỉ mô tả/bind confirm; root UserDataDeletionProvider sở hữu busy/retry, unmount workspace trước I/O, sau thành công remount. Domain deletion service điều phối repository begin/pending/finish và cleanup port; SQLite repository sở hữu mutation. LocalApp initialize recover pending trước profile seed. Native/infrastructure cleanup sở hữu files/reminders/widget. Reuse primitives/overlay patterns/backup row order; không đặt SQL/native deletion trong UI, không thêm dependency.
### Lifecycle và chất lượng
Single flight, durable intent, boot retry, cleanup idempotency. Chờ batch interrupt/pause ghi xong trước delete transaction; retire Welcome/Daily English timer và bỏ callback AppState/service đến muộn, chặn daily snapshot read sau level result của scope cũ. Root quiesces producers trước deletion; scope IDs mới chặn stale result vào learner. Native paths allowlist, lỗi không log nội dung. ENG-M01–M04 và giới hạn native QA ghi status.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T31 | Spec, DB/domain/native cleanup, root gate, Settings UI và QA | none | AC-01–AC-05 |

## 7. Nghiệm thu và kiểm thử
- AC-01: Settings entry → detail → cancel không xóa; confirm xóa dữ liệu thật ở disposable SQLite, về onboarding.
- AC-02: Nội dung/histories/media/settings bị xóa; downloaded model/dictionary/remote content + force policy giữ; FK check rỗng.
- AC-03: DB failure rollback; cleanup failure giữ intent; new process retry trước profile hydrate; no double-submit/false success.
- AC-04: Native media cleanup chỉ allowlisted audio/widget files, idempotent, backup ngoài app không bị xóa. Android build/smoke trên QA riêng; iOS build/smoke phân biệt NOT RUN nếu chưa đủ môi trường.
- AC-05: Tests domain/SQLite/screen flow tại owner __test__, boundary doubles; typecheck/lint/format/diff và regression backup/startup/update policy. Không giảm gate hoặc xóa fixture thật để pass.

## 8. Quyết định và giới hạn
Phạm vi giữ gói offline được chủ dự án chọn 10/12/2026; deletion behavior nêu trên hiện thực yêu cầu đó. Source audit chưa có account/cloud/Gemini key; không mở rộng thêm các tính năng đó. Không tự phê duyệt release hoặc Data safety. Native QA chỉ dùng app/profile disposable và ghi bằng chứng thực tế trong status.


Delta0.1.1 — chủ dự án yêu cầu sửa màn lỗi qua screenshot10/12/2026: tách failed/running title, căn giữa icon + mô tả ngắn màu secondary, warning hero dùng semantic amber, assurance chỉ giữ gói offline, footer primary retry cố định + note nhỏ; status bar theo theme để không chìm trên nền sáng. UserDataDeletionStatus là view dùng lại cho active reset và boot recovery, không thêm Back/Skip. Pending-cleanup error được phân loại riêng khi boot để không rơi vào generic storage screen; boot vẫn giữ retry limit hiện có. Giữ mọi transaction/persistence/deletion semantics. Test live failure, boot failure/retry, running không có retry; screenshot light/dark/màn nhỏ/font lớn.
