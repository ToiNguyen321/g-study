# ADR-0010 — Audio mẫu theo câu và bộ nhớ đệm local

**Trạng thái** · Đã triển khai T07 theo yêu cầu. Nghiệm thu native và Gemini thật được hoãn.

## Quyết định

- Tận dụng Gemini Developer API và key cá nhân của T05. Tạo audio theo thao tác rõ ràng cho một câu hiện tại. Dùng `gemini-3.8-flash-lite-tts`, mặc định giọng `Kore`, và nhận WAV PCM 24 kHz mono 16 bit. Phiên bản yêu cầu là `speech-1`. [Tài liệu Gemini TTS](https://ai.google.dev/gemini-api/docs/speech-generation).
- Tái sử dụng Codegen của app với module file và player riêng. Android dùng MediaPlayer và AudioManager. iOS dùng AVAudioPlayer và AVAudioSession. Không thêm dependency hoặc quyền mic. [Android MediaPlayer](https://developer.android.com/reference/android/media/MediaPlayer) · [Apple AVAudioPlayer](https://developer.apple.com/documentation/avfaudio/avaudioplayer).
- Native transport giữ origin và redirect policy của T05. Chỉ nới phản hồi cho model speech đã định, với trần 4 MiB cộng 64 KiB cho JSON và timeout 45 giây. Domain kiểm tra header, các chunk và kích thước tối đa 3 MiB của WAV giải mã. Native lưu nguyên tử trong thư mục riêng ngoài backup OS rồi SQLite lưu đường dẫn tương đối và checksum. Khi tệp thiếu hoặc checksum sai, đánh dấu cache thiếu và cho tạo lại.
- Khóa cache gồm hồ sơ, tài liệu, câu, phiên bản, hash của văn bản chính xác, locale, giọng, model và phiên bản yêu cầu. Đổi tốc độ phát hoặc trạng thái lặp không làm đổi cache. Giữ metadata của câu cũ khi sửa tài liệu.
- Reader dùng player C08 cho câu hiện tại. Đổi câu, rời màn hình hoặc nền dừng phiên phát và hủy yêu cầu đang chờ ở UI. T08 bổ sung màn luyện nghe, transcript tiết lộ có kiểm soát và chính tả. Ghi âm thuộc T09.

## Kiểm chứng còn lại

Kiểm tra audio thật của Gemini, thay đổi tốc độ và tua trên iOS/Android, ngắt tai nghe/focus, xoay màn hình và thay ứng dụng. Kiểm thử JavaScript dùng adapter giả và SQLite Node. Nếu tiến trình bị dừng đúng lúc giữa ghi file và commit SQLite, file đã ghi có thể còn mồ côi. Luồng lỗi và hủy thường gặp đã dọn file vừa tạo. Không có tác vụ tự động xóa file lịch sử.
