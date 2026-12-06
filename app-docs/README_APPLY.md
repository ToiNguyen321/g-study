# GStudy English-first — thay phạm vi T17–T19

05/12/2026. Ba đặc tả v0.3.0 thay kế hoạch đa ngôn ngữ v0.2.0 đã được Codex báo cáo. Bản đầy đủ v0.2.0 không có trong bộ file cung cấp; soạn lại từ bản v0.1.x, nhật ký triển khai và quyết định English-first mới. Không thay source, AGENTS Lite, rules, migration hoặc status live.

## Áp dụng
1. Chép ba file `app-docs/features/T17_...`, `T18_...`, `T19_...` vào đúng đường dẫn của repo; giữ diff/code chưa commit. Giữ bộ Rules Lite đã gửi trước đó.
2. Cập nhật **chỉ ba dòng** T17–T19 trong `app-docs/IMPLEMENTATION_STATUS.md` đang có. Không ghi đè toàn file bằng snapshot cũ. Ghi scope mới và subtask tiếp theo, giữ bằng chứng lịch sử; kế hoạch cũ .01–.10 của T17, .01–.07 của T18, .01–.09 của T19 được thay, không suy diễn hoàn thành.
3. T17: PARTIAL nếu parser vẫn có trong workspace; tiếp T17.11. T18: SPECIFIED nếu chưa có code, tiếp T18.08. T19: PARTIAL nếu resolver/profile code vẫn có; tiếp T19.10. Đối chiếu source/status thật, giữ các kết quả test cũ theo snapshot; không ghi native/performance PASS từ docs. Spec review theo quyết định thực tế của owner, không tự APPROVED.
4. Làm T17 import/flashcard trước; T19 onboarding có thể làm độc lập; T18 chọn nguồn và triển khai fixture/lookup độc lập, chỉ nối gói thật khi trust/license/QA đạt. Không cần sửa đa profile trước khi hoàn thiện các luồng English-first. Không xóa migration đã chạy hoặc code tương thích; không kích hoạt ngôn ngữ chưa hỗ trợ.

## Prompt Codex
Triển khai T17 v0.3.0 trước theo AGENTS Lite, từ parser hiện có đến preview, lưu deck và học Flashcard. Không audit lại T19, không chờ T18. Làm xong luồng thật và test, sau đó bàn giao ngắn. Giữ hiệu năng, dữ liệu và kiến trúc hiện tại. Native/benchmark thiếu thiết bị ghi NOT RUN; không claim release. Tiếp theo T19 onboarding; T18 dictionary độc lập. Cập nhật ba dòng status theo scope mới, không viết thêm tài liệu ngoài thay đổi cần thiết.
