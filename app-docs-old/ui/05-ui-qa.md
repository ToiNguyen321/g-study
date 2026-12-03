# Tiêu chí nghiệm thu UI

[Mục lục UI](README.md) · [Testing gốc](../06-testing.md)

UI-A01: mọi màn hình S01–S19 và overlay O01–O04 trong phạm vi task dùng semantic tokens, không hardcode hex/font/spacing mới; kiểm tra code diff và theme mapping. UI-A02: light/dark/system đổi ngay, persist restart, cập nhật navigation/status bar; không flash nền sai đáng kể. UI-A03: không clipping/overflow tại viewport khoảng 320, 390, 430 dp và tablet; font scale 1.0 và 1.5–2.0 nếu OS hỗ trợ; keyboard không che CTA. UI-A04: screen reader đọc tên, role, selected/disabled; touch target 48; không chỉ dùng màu, contrast đạt mục tiêu trong 01. UI-A05: loading/empty/filtered-empty/error/offline/missing/permission theo màn hình, không dummy data; retry không tạo bản ghi trùng. UI-A06: back/gesture/dirty guard, safe area, focus modal và scroll; không có route chết. UI-A07: audio/recording state thật, không giả timestamp/waveform/điểm; AI labels và consent đúng. UI-A08: list dài không lag do render toàn bộ, không nested virtualized list sai, không mất draft khi lỗi. UI-A09: chụp màn hình light/dark trên ít nhất một thiết bị/emulator có sẵn, ghi đường dẫn ảnh hoặc ghi rõ chưa chạy native; không tuyên bố đã kiểm chứng nếu chỉ xem code. UI-A10: chạy lint/typecheck/test hiện có, regression feature trước đó; không đổi UX ngoài task.

## Ma trận review
- T01: theme switching, primitive variants, focus/disabled/loading.
- T02–T04: Library form, Reader selection, Word status, archive, keyboard.
- T06–T10: AI offline/retry, audio lifecycle, recording permission/consent, kết quả có thật.
- T11: flashcard reveal/rating, mistake snapshot.
- T12: empty dashboard, settings, backup confirm/rollback.
- T13: test hành trình tạo bài → đọc/lưu từ → luyện dịch/nghe/nói → ôn → backup; hai theme, font lớn và offline. Kiểm tra snapshot cũ và dữ liệu sau restart.

Mỗi task báo cáo: screen ID, acceptance ID, thiết bị/OS, kết quả thực tế, ảnh nếu có, lỗi chưa sửa, blocker cần duyệt. Chủ dự án duyệt UI trước chuyển task; test không thay thế nghiệm thu nghiệp vụ.

T15 kiểm tra Quick và Verified trên cả hai mặt, khóa khi commit, lật 3D và Reduce Motion, footer 2×2 ở font lớn, đọc từng mặt bằng trình đọc màn hình, Undo trong lượt chờ và quay lại đúng vị trí Reader.
