# ADR-0011 — Ghi và phát lại bản nháp luyện nói local

**Trạng thái** · T09 đã triển khai, chờ nghiệm thu trên thiết bị.

## Quyết định

- Tận dụng module media của T07. iOS dùng AVAudioRecorder và AVAudioSession, Android dùng MediaRecorder và AudioManager. Chỉ xin quyền mic khi người dùng bấm ghi. Quyền bị chặn có nút mở cài đặt hệ thống. [Apple AVAudioRecorder](https://developer.apple.com/documentation/avfaudio/avaudiorecorder) · [Android MediaRecorder](https://developer.android.com/media/platform/mediarecorder).
- Dùng AAC trong MPEG-4 (`.m4a`, `audio/mp4`), mono, cấu hình 44,1 kHz và 64 kbps. Chọn giới hạn 60 giây/câu theo đề xuất MVP1. Native giới hạn thời gian ghi, kiểm tra tệp hợp lệ và đo thời lượng file. Dữ liệu giữ trong sandbox ngoài backup tự động của hệ điều hành.
- Native ghi tệp tạm rồi chuyển sang đường dẫn riêng. SQLite lưu AudioAsset và con trỏ bản nháp theo hồ sơ, tài liệu, câu và phiên bản. Bản thu cũ được giữ đến khi commit thành công. Sau commit, app dọn file nháp được thay thế. Hủy hoặc gián đoạn loại bỏ tệp tạm của phiên; dữ liệu đã lưu vẫn đọc được.
- Phát lại và ghi âm được tuần tự hóa. Khi thoát màn, chuyển nền hoặc native nhận sự kiện gián đoạn, app giải phóng phiên đang hoạt động. Các chế độ luyện nói, attempt nộp và đánh giá AI thuộc T10. Chưa xác nhận playback và recorder đồng thời trên thiết bị.

## Giới hạn nghiệm thu

Kiểm thử local dùng native giả lập. Còn thử quyền và vòng đời thực, AAC đầu/cuối clip, kết thúc ở 60 giây, chuyển tuyến audio và ngắt bởi cuộc gọi trên iOS/Android. Nếu hệ điều hành dừng hẳn tiến trình giữa ghi file và commit, tệp chưa được tham chiếu có thể vẫn nằm trong sandbox.
