# F08 — Cài đặt, backup và tiến độ

[Mục lục](../README.md) · [Dữ liệu](../03-data.md) · [AI](../05-ai-audio.md) · [Kiểm thử](../06-testing.md)

Nhu cầu: cấu hình AI và bảo vệ dữ liệu học. Settings: hồ sơ tiếng Anh hoạt động, giải thích vi, voice/locale hỗ trợ, mục tiêu ôn ngày (1–100), cấu hình Gemini cá nhân và thử kết nối; credential chỉ secure storage, loại khỏi log/backup. Today hiện tiếp tục, số đến hạn, luyện gần đây; Progress đếm từ đang hoạt động, review log, attempt đã nộp, số ngày lịch local riêng biệt có hoạt động. Không bịa thời lượng/streak; hoãn thời lượng nếu chưa đo đáng tin. Dữ liệu rỗng hiện 0.

Phần Gemini cá nhân được thực hiện trong T05 theo yêu cầu chủ dự án. Cài đặt hỗ trợ nhập, kiểm tra, thay và xóa API key ở thiết bị, cùng nút dịch câu mẫu. Quản lý backup và thống kê theo backlog F08. Xem [hợp đồng Gemini cá nhân](../05-ai-audio.md#luồng-gemini-cá-nhân).

Trong **Học tập**, tùy chọn **Tự lưu từ được tô màu** mặc định bật và lưu ngay khi thay đổi. Lựa chọn áp dụng cho lần tô màu từ hoặc cụm từ tiếp theo trong Reader.

Backup: người dùng chủ động export archive di động gồm manifest.json (formatVersion, schemaVersion, exportedAt, ownerId, checksums), JSON có cấu trúc và file media theo đường dẫn tương đối. Loại credential, file tạm, AI cache có thể xóa; bao gồm segment lịch sử, note, attempt, assessment, review log và media được tham chiếu. Snapshot DB và manifest nhất quán; tạm dừng ghi khi snapshot hoặc dùng transaction hiện có. Nếu bản ghi được tham chiếu bị thiếu, báo export không đầy đủ và yêu cầu xác nhận; audio mẫu thiếu có thể tạo lại. Dùng native picker/share an toàn nếu nền tảng hỗ trợ. Cảnh báo backup có text/audio riêng tư trước export.

Restore MVP: thay thế tập dữ liệu học local, không merge. Validate manifest/version, checksum, đường dẫn an toàn (từ chối traversal/tuyệt đối/trùng), giới hạn kích thước và khóa ngoại trước khi sửa. Stage file/dữ liệu, tạo backup phục hồi, xác nhận thay thế có tính phá hủy, commit với rollback/recovery journal phù hợp; lỗi thì bản gốc vẫn dùng được. Không ghi đè credential; reset cấu hình gateway không hợp lệ nếu dự án bổ sung gateway. Không restore dở âm thầm. Format không hỗ trợ thì lỗi không mutation. Không thực thi nội dung archive. Chọn thư viện archive sau audit.

## Nghiệm thu
- F08-A1: settings tồn tại; từ chối mục tiêu sai; không secret trong export/log.
- F08-A2: export/restore fixture giữ tham chiếu, lịch sử và audio; AI cache có thể bỏ.
- F08-A3: archive hỏng/không hỗ trợ/traversal bị từ chối trước sửa live data.
- F08-A4: hủy hoặc lỗi storage giả lập giữ dữ liệu gốc; test quy trình phục hồi.
- F08-A5: số dashboard khớp fixture, zero state rõ, test ranh giới ngày local.

T15 dùng mục tiêu ôn hiện có của hồ sơ, mặc định 20 thẻ duy nhất mỗi ngày. Luyện tự do và rating đã hoàn tác không tính vào mục tiêu. Backup schema 17 giữ phiên học, hàng đợi, thẻ, log gốc và sự kiện Undo.
