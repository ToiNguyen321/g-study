# F04 — Luyện dịch

[Mục lục](../README.md) · [Reader](F02-reader.md) · [AI](../05-ai-audio.md) · [Dữ liệu](../03-data.md) · [Lỗi sai](F07-review.md)

Nhu cầu: tự dịch rồi so sánh phản hồi AI. EN→VI lấy nguồn segment; VI→EN lấy bản dịch Việt đã lưu (thủ công/AI), nếu thiếu hướng dẫn tạo trước; snapshot lưu đề thực tế. Tạo bản dịch Reader khác đánh giá bài tập. Nhập câu trả lời, lưu nháp, nộp một lần rồi yêu cầu AI chấm; lưu attempt đã nộp dù offline. Hiện gốc, câu trả lời, sửa gợi ý, lỗi và giải thích; chấp nhận nhiều bản dịch hợp lệ. Bản dịch thủ công sửa được; AI không ghi đè nếu chưa xác nhận. Assessment là lịch sử riêng; retry không nộp lại attempt. Cho chọn phản hồi lưu sổ lỗi.

## Tích hợp T06

Reader mở thẳng Luyện dịch cho câu hiện tại. Mỗi chiều có nháp riêng. Đổi chiều hoặc quay lại xác nhận trước khi bỏ nội dung chưa lưu. Kết quả mở sau khi nộp local và cho chủ động yêu cầu Gemini đánh giá. Lịch sử của tài liệu mở được cả bài của phiên bản cũ. Lưu lỗi sang Sổ lỗi sai thuộc T11 theo đặc tả S12.

## Nghiệm thu
- F04-A1: hai chiều đúng nguồn/đích; thiếu đề chiều ngược hiện điều kiện cần.
- F04-A2: bài nộp tồn tại sau restart/lỗi mạng; retry gắn kết quả cùng attempt.
- F04-A3: từ chối AI sai schema, không điểm giả; kết quả hợp lệ được lưu/hiện.
- F04-A4: bản dịch thủ công giữ khi hủy tạo; Reader song ngữ refresh khi lưu rõ ràng.
- F04-A5: lưu lỗi idempotent, giữ snapshot cũ sau sửa material.
