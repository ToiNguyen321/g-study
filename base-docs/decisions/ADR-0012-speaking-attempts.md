# ADR-0012 — Bài nói bất biến và nhận xét AI tùy chọn

**Trạng thái** · Triển khai trong T10 theo F06. Chờ nghiệm thu native/Gemini thật; không bật shadowing đồng thời.

## Quyết định

- Tái sử dụng recorder/player T09, provider T05 và bảng practice/assessment hiện có. Không thêm dependency, route hoặc UI kit. Hai chế độ khả dụng là `readAloud` và `listenRepeat`. Native chưa xác minh phát/ghi đồng thời nên UI vô hiệu `shadowing`, giải thích và cho chọn hai chế độ còn lại.
- Migration 12 mở rộng các CHECK của bảng practice để lưu loại `speaking`, `speaking_mode` và `recording_asset_id`. Giữ dữ liệu dịch/chính tả cùng `transcript_revealed`. Composite FK trỏ đúng recording cùng owner và segment/version. Submit tạo phiên và bài đã nộp, rồi bỏ con trỏ nháp trong một giao dịch; metadata/file trở thành lịch sử và không bị recorder thay thế. Unique theo recording làm submit lặp idempotent.
- Nháp T09 được xem là `readAloud`, vì luồng T09 không có mẫu nghe. Nháp mới lưu chế độ cùng con trỏ, khóa chọn mode khi có nháp. UI mặc định Đọc to để luồng local dùng ngay cả khi chưa có audio mẫu. Lưu bài mở kết quả trước; AI là hành động tùy chọn trên kết quả, luôn có xác nhận riêng trước đọc/gửi file.
- Dùng model văn bản hiện có `gemini-3.5-flash-lite` cho audio input và phản hồi JSON qua `generateContent`. Prompt `speaking-1` yêu cầu nhận xét định tính, nêu bất định transcript và không chứng nhận/chấm âm vị. MIME của M4A tại provider là `audio/m4a`; DB giữ `audio/mp4` của T09. [Model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Audio](https://aistudio.google.com/docs/audio#supported-formats) · [API](https://aistudio.google.com/api-reference/generate-content).
- Native đọc tối đa 2 MiB từ recording sandbox và xác minh checksum/length. Body base64 giới hạn riêng 3 MiB + 64 KiB khi dùng model đã chọn với audio; response vẫn 64 KiB. Giữ origin Google, header key và chặn redirect. Timeout 45 giây. Retry thủ công cùng attempt; regrade thêm assessment, không sửa lịch sử. Không cache đánh giá, log audio hoặc đọc secret thật để test.

## Kiểm chứng còn lại

Jest dùng native/provider giả và SQLite Node. Codegen kiểm tra chữ ký cả hai nền tảng; không thay thế compile/smoke. Cần thử codec M4A thật, body lớn, timeout, file mất, background/gián đoạn và luồng gửi Gemini bằng key do chủ dự án chủ động cấu hình trên iOS/Android. Shadowing đồng thời chỉ được bật sau một task xác minh capability riêng.
