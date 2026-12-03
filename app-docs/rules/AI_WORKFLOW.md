# AI workflow — review độc lập tùy chọn

[AGENTS](../../AGENTS.md) · [Engineering](ENGINEERING.md) · [Data & Security](DATA_SECURITY.md) · [Status](../IMPLEMENTATION_STATUS.md)

## 1. Phạm vi và quyền
- Workflow mặc định vẫn là Inspect → Analyze → Plan → Implement → Verify → Review → Deliver trong AGENTS. Review độc lập nhiều agent chỉ chạy khi chủ dự án yêu cầu rõ hoặc profile quy định gate đã được duyệt và môi trường được phép. Không mặc định mọi task cần hai agent; không tự cài CLI, gọi thêm AI, gửi mã ra ngoài hoặc giả định có script pipeline.
- Vai trò: Implementer (developer hoặc AI) thay đổi code trong scope; Reviewer độc lập đọc và chỉ đưa findings, không sửa code; Developer/chủ dự án quyết định xử lý, waiver, phê duyệt và merge/release. Không gắn vai trò cố định với hãng AI. Có thể dùng reviewer là người thật.
- Nếu không có reviewer độc lập, ghi NOT RUN và lý do cho gate đó khi được yêu cầu; self-review không được gọi là independent review. Không báo approval từ timeout, lỗi tool, output trống hoặc reviewer exit 0.

## 2. Bắt đầu session
1. Xác định task/AC/scope, dependency và gate theo Engineering; chỉ định implementer, reviewer, môi trường và giới hạn vòng. Mặc định tối đa 4 vòng nếu chưa được chủ dự án duyệt giá trị khác.
2. Kiểm tra git status, diff staged/unstaged/untracked và baseline. Working tree sạch là thuận lợi, không tự reset/clean/stash thay đổi của người dùng. Khi đã có thay đổi, ghi phạm vi/nguồn gốc đã biết; tách findings thuộc task khỏi baseline. Không tự tạo commit/branch nếu không được yêu cầu hoặc duyệt.
3. Chỉ dùng script/CLI đã xác minh trong repo và profile. Nếu không có automation, thực hiện thủ công. Session riêng theo task, có ID, log ở vị trí an toàn, giới hạn chia sẻ/retention. Tuân thủ Data & Security trước khi mở reviewer bên ngoài; read-only không ngăn đọc hoặc truyền dữ liệu.

## 3. Vòng Check → Review → Fix
| Bước | Quy tắc |
|---|---|
| Implement | Sửa code trong phạm vi task, thêm test và comment cần thiết |
| Check | Chạy gate phù hợp, ghi lệnh và kết quả thật; mỗi lần check bắt đầu một vòng |
| Review | Chỉ review snapshot đã qua check bắt buộc hoặc ngoại lệ được duyệt và ghi rõ; reviewer độc lập có quyền đọc tối thiểu, không write |
| Triage | Implementer và developer đánh giá findings; không sửa máy móc nếu sai scope hoặc không đúng; ghi disposition và bằng chứng |
| Fix | Sửa findings hợp lệ; mọi thay đổi ảnh hưởng snapshot bắt đầu vòng check mới trước khi review tiếp |

- Gắn kết quả check/review với commit nền, phạm vi diff (staged, unstaged, file mới) và snapshot fingerprint hoặc cơ chế so sánh tương đương đã xác minh. Không thay code/config/test/dependency giữa check và review; nếu đổi, snapshot cũ không còn là bằng chứng cho code mới. Nếu phát hiện snapshot khác, dừng vòng và chạy check lại. Không chỉ dựa vào HEAD vì thay đổi chưa commit có thể khác.
- Review ưu tiên correctness, security/privacy, data loss, concurrency, regression, AC, accessibility và maintainability ENG-M01–M04. Findings ghi ID, severity, file/vị trí, hành vi thực tế, tác động, cách tái hiện hoặc lập luận kiểm chứng được, hướng sửa. Phân biệt defect với đề xuất style. Disposition: open, fixed-pending-retest, verified, rejected có lý do, deferred/waived có phê duyệt. Không coi fixed-pending-retest là đã verified.
- Check fail: ghi lỗi, chuyển cho implementer, sửa và bắt đầu vòng mới. Không tự đổi môi trường hoặc bỏ gate để đạt pass. Reviewer lỗi/timeout/không có kết quả: ghi NOT RUN hoặc FAIL theo thực tế, không coi đã duyệt; retry chỉ trong ngân sách được duyệt. Hết 4 vòng mặc định thì dừng, tổng hợp findings/gate chưa đạt để developer quyết định; không tự nối session để né giới hạn. Có thể kết thúc sớm khi các gate và findings bắt buộc đã được xử lý.

## 4. Bàn giao và phê duyệt
- Developer xem diff cuối, kết quả check, findings, retest, gate native/backend/release liên quan và giới hạn. Review độc lập không thay thế các gate đó. Phân biệt review hoàn tất, findings xử lý và quyết định chấp thuận; không tự commit/push/merge/deploy/publish hay ghi approval thay người có thẩm quyền.
- Ghi vào status tổng: session/task, số vòng đã dùng, snapshot, reviewer/môi trường (không ghi secret), kết quả từng gate, findings còn mở và disposition, retest, waiver/approval thật nếu có, bước tiếp theo. Không tạo status thứ hai trong spec. Chi tiết log nhạy cảm ở nơi bảo vệ theo policy; status chỉ giữ bằng chứng đã lược dữ liệu.

Nguồn ý tưởng: quy trình Gemini triển khai và Codex review của dự án kids. Quy chuẩn này không cung cấp script tự động hoặc yêu cầu sử dụng công cụ cụ thể.

## 5. Phân loại finding
| Severity | Ý nghĩa |
|---|---|
| Critical | Bằng chứng nguy cơ nghiêm trọng về mất dữ liệu, lộ bí mật, phân quyền |
| High | Sai nghiệp vụ chính, crash/corruption, regression quan trọng |
| Medium | Sai edge case/lifecycle, maintainability đáng kể có tác động cụ thể |
| Low | Lỗi UX/quality hạn chế |
| Suggestion | Đề xuất, không tự coi là defect hay blocker |

Mỗi finding gắn file/vị trí, contract/AC bị vi phạm, scenario, impact và bằng chứng; nếu chỉ suy luận thì ghi chưa tái hiện. Severity và release-blocker là hai thuộc tính khác nhau; reviewer không biến sở thích style thành lỗi. `rejected` cần lý do; `verified` cần retest đúng snapshot. Review SPEC đối chiếu thêm checklist review nội dung trong [FEATURE_SPECIFICATION](FEATURE_SPECIFICATION.md).
