# F05 — Luyện nghe và chép chính tả

[Mục lục](../README.md) · [AI/audio](../05-ai-audio.md) · [Reader](F02-reader.md) · [Shadowing](F06-shadowing.md)

Nhu cầu: nghe câu nhiều lần và kiểm tra nghe. Chọn segment → tạo audio mẫu nếu thiếu → play/pause, nghe lại/lặp, trước/sau, tốc độ nếu hỗ trợ, bật/tắt transcript. Audio cache nghe offline. Chỉ tạo theo yêu cầu, không tạo hàng loạt cả thư viện. Đổi segment dừng audio cũ; bỏ callback cũ. Chính tả ẩn transcript đến khi nộp (cho hiện rõ ràng; đánh dấu trợ giúp nếu hỗ trợ), ghi câu trả lời và tính edit distance theo token local. Chuẩn hóa hoa thường/khoảng trắng, bỏ dấu câu tiếng Anh, giữ apostrophe trong từ, Unicode xác định. Điểm = làm tròn max(0, 100*(1-distance/max(1,referenceTokenCount))); gắn nhãn độ khớp văn bản, không phải trình độ nghe. Hiện token thiếu/thừa/thay thế; không cần AI. Lưu attempt snapshot và assessment xác định (provider local, version thuật toán). Cho lưu lỗi vào sổ.

## Tích hợp theo task

T07 có nút Nghe câu trong Reader để tạo, phát lại và kiểm tra cache audio mẫu. Chuyển câu bằng điều khiển Reader. T08 thêm màn Luyện nghe từ Reader, chế độ Chép chính tả, lưu nháp, hiện/ẩn câu gốc và kết quả chấm offline. Khi người dùng xem câu gốc trong lượt làm bài, kết quả hiện dấu trợ giúp. Có thể trả lời rỗng và nhận 0% nếu câu gốc có từ. Điểm là Độ khớp văn bản. Lưu mục khác biệt vào Sổ lỗi sai được tích hợp ở T11.

## Nghiệm thu
- F05-A1: audio tạo được lưu, dùng sau restart/offline; cache miss/file thiếu có nút tạo lại.
- F05-A2: pause/replay/next/repeat chạy; vô hiệu tốc độ không hỗ trợ.
- F05-A3: chính tả khớp sau chuẩn hóa đạt 100, rỗng/sai xử lý xác định; hiện khác biệt token.
- F05-A4: attempt/kết quả lưu offline; tạo lỗi/hủy không để file hỏng trạng thái ready.
- F05-A5: chuyển câu nhanh/background giải phóng hoặc dừng audio an toàn; không phát nhầm cũ.
