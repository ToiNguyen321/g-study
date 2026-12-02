# F06 — Shadowing và luyện nói

[Mục lục](../README.md) · [Nghe](F05-listening.md) · [AI/audio](../05-ai-audio.md) · [Dữ liệu](../03-data.md)

Nhu cầu: nghe mẫu, nói, so sánh bản ghi. Chế độ listen-repeat (nghe xong ghi), read aloud (ghi không mẫu), shadowing (phát mẫu đồng thời ghi nếu hỗ trợ). Không gọi listen-repeat là shadowing thật; nếu native không hỗ trợ đồng thời thì hiện không khả dụng, fallback và ghi blocker nền tảng. Khuyên dùng tai nghe tránh lọt mẫu vào mic. Ghi âm có thao tác rõ ràng, chỉ báo, timer, stop/cancel; giới hạn theo 05. Dừng/giải phóng khi gián đoạn; xử lý quyền và lỗi storage. Lưu audio trước nộp; phát riêng mẫu và bản ghi; ghi lại trước nộp chỉ thay nháp và dọn file tạm không tham chiếu. Attempt đã nộp bất biến; ghi lại tạo attempt mới. AI tùy chọn, gửi audio rõ ràng và có thông báo riêng tư. Hiện nhận xét định tính, điểm tùy chọn, bất định transcript và gợi ý hành động. Không tuyên bố căn chỉnh âm vị.

## Tích hợp theo task

T09 mở Ghi âm từ Reader cho câu hiện tại, xin quyền mic theo thao tác, giữ một bản ghi nháp local và cho phát lại. T10 triển khai các chế độ luyện nói, nộp attempt và đánh giá AI.

## Nghiệm thu
- F06-A1: từ chối mic không để bản ghi; có hướng dẫn/retry.
- F06-A2: ghi/phát thành công còn sau restart; hủy/gián đoạn giải phóng native.
- F06-A3: listen-repeat chạy; shadowing đồng thời được test thật hoặc hiện không hỗ trợ theo nền tảng.
- F06-A4: offline/AI lỗi giữ bản ghi và attempt; retry gắn assessment không trùng attempt.
- F06-A5: validate output AI; không hiện metric không hỗ trợ, hiện bất định; lỗi được lưu theo thao tác rõ ràng.
