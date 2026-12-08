<!-- legacy-spec: {"featureId":"F06","ownerTasks":["T09","T10"]} -->
# F06 — Shadowing và luyện nói

**Task:** T09, T10 · **Phụ thuộc:** T07, T05; T09 trước T10 · **UI:** S11, O04 · **Sở hữu:** Recording draft, speaking extension

Áp dụng [rules](../rules/ENGINEERING.md), [data](../rules/DATA_SECURITY.md), [theme](../rules/THEME.md), [UI/UX](../rules/UI_UX.md). Tài liệu mô tả baseline; extension được duyệt tự chỉ rõ phần thay thế.

## Nghiệp vụ và nghiệm thu
Nhu cầu: nghe mẫu, nói, so sánh bản ghi. Chế độ listen-repeat (nghe xong ghi), read aloud (ghi không mẫu), shadowing (phát mẫu đồng thời ghi nếu hỗ trợ). Không gọi listen-repeat là shadowing thật; nếu native không hỗ trợ đồng thời thì hiện không khả dụng, fallback và ghi blocker nền tảng. Khuyên dùng tai nghe tránh lọt mẫu vào mic. Ghi âm có thao tác rõ ràng, chỉ báo, timer, stop/cancel; giới hạn theo hợp đồng media. Dừng/giải phóng khi gián đoạn; xử lý quyền và lỗi storage. Lưu audio trước nộp; phát riêng mẫu và bản ghi; ghi lại trước nộp chỉ thay nháp và dọn file tạm không tham chiếu. Attempt đã nộp bất biến; ghi lại tạo attempt mới. AI tùy chọn, gửi audio rõ ràng và có thông báo riêng tư. Hiện nhận xét định tính, điểm tùy chọn, bất định transcript và gợi ý hành động. Không tuyên bố căn chỉnh âm vị.

### Tích hợp theo task

T09 mở Ghi âm từ Reader cho câu hiện tại, xin quyền mic theo thao tác, giữ một bản ghi nháp local và cho phát lại. T10 triển khai các chế độ luyện nói, nộp attempt và đánh giá AI.

T10 tái sử dụng route `Recording` cho S11. Người dùng chọn Nghe-nói hoặc Đọc to trước khi ghi; bản nháp giữ chế độ qua mở lại app. Audio mẫu và bản ghi phát riêng, không ghi khi mẫu đang phát. Shadowing đồng thời hiển thị chưa hỗ trợ trên iOS/Android cho đến khi có xác minh native. Lưu bài local mở S12 theo `attemptId`; ở đó người dùng có thể nghe lại, xem lịch sử nhận xét, yêu cầu AI hoặc luyện lại. Xác nhận O03 có lựa chọn Chỉ lưu bài/Gửi nhận xét AI; không tự upload khi lưu. Lưu lỗi vào sổ lỗi thuộc T11.

### Nghiệm thu
- F06-A1: từ chối mic không để bản ghi; có hướng dẫn/retry.
- F06-A2: ghi/phát thành công còn sau restart; hủy/gián đoạn giải phóng native.
- F06-A3: listen-repeat chạy; shadowing đồng thời được test thật hoặc hiện không hỗ trợ theo nền tảng.
- F06-A4: offline/AI lỗi giữ bản ghi và attempt; retry gắn assessment không trùng attempt.
- F06-A5: validate output AI; không hiện metric không hỗ trợ, hiện bất định; lỗi được lưu theo thao tác rõ ràng.

## Hợp đồng dữ liệu và tích hợp
Migration 11 mở rộng `audio_assets` cho loại `recording`, giữ ID, cache key và metadata mẫu của schema 10. Bản ghi dùng `audio/mp4` và đường dẫn tương đối `recordings/<id>.m4a`. `recording_drafts` trỏ đến audio của cùng hồ sơ, tài liệu, phiên bản và câu. Thay bản nháp so sánh ID đang lưu để tránh ghi đè do hai lượt cạnh tranh. Trong transaction, app thêm metadata mới, đổi tham chiếu rồi bỏ metadata nháp cũ. Tệp nháp cũ chỉ dọn sau khi commit thành công. Quan hệ giữa audio và bài nói đã nộp thuộc T10.

Migration 12 mở rộng bảng phiên/bài/đánh giá cho loại `speaking`, bảo toàn ID, snapshot và cờ trợ giúp của bài dịch/chính tả. Bài nói lưu `speaking_mode` (`listenRepeat`, `readAloud`, `shadowing`), `recording_asset_id`, câu gốc và locale trong `source_language`/`target_language`. Khóa ngoại liên kết bản ghi cùng owner, tài liệu, phiên bản và câu. UI/use case hiện chỉ cho nộp `listenRepeat` và `readAloud`; shadowing đồng thời chưa được xác minh trên native.

Nộp tạo phiên đã kết thúc và bài `submitted`, bỏ con trỏ nháp, giữ metadata/file trong cùng transaction. Một recording chỉ thuộc một bài nói đang hoạt động; nộp lại cùng recording/chế độ trả bài đã nộp. Ghi lại sau nộp dùng file mới và tạo bài mới. Retry/chấm lại chỉ thêm assessment vào bài cũ, không tạo attempt mới. Lịch sử đọc snapshot kể cả khi nguồn đã đổi phiên bản hoặc được lưu trữ.

`recording_drafts.speaking_mode` lưu chế độ của bản nháp; nháp T09 nhận `readAloud` vì trước đó chưa có audio mẫu trong luồng ghi. Chế độ khóa khi đã có nháp để tránh gắn sai chế độ cho bản thu. Bài được lưu local trước; người dùng yêu cầu nhận xét tại S12 và xác nhận gửi audio riêng.

### T09 — Bản ghi local

Reader mở Ghi âm cho câu hiện tại. Module media chỉ xin quyền mic khi người học bấm ghi và dùng native AAC trong MPEG-4, tối đa 60 giây/câu. Người dùng có thể dừng và lưu, hủy lượt đang ghi hoặc phát lại bản đã lưu. File lưu có checksum, byte length và thời lượng thực. Gián đoạn giải phóng phiên native. Quyết định triển khai (`../base-docs/decisions/ADR-0011-local-recording.md` — tham chiếu repo cũ).

### T10 — Nhận xét bài nói

Sau khi lưu bài, O03 xác nhận riêng việc gửi recording và câu tham chiếu. `assessSpeaking` dùng `gemini-3.5-flash-lite`, prompt `speaking-1`, schema 1 và timeout tối đa 45 giây. Chế độ đầu vào nhận `listenRepeat`, `readAloud`, `shadowing`; UI hiện vô hiệu shadowing đồng thời. Native chỉ đọc file trong sandbox theo UUID, giới hạn 2 MiB, đối chiếu byte length/checksum trước khi trả bytes. Adapter giữ MIME local `audio/mp4` và ánh xạ cùng container M4A thành `audio/m4a` trong `inlineData` của Gemini. Trần request native là 3 MiB + 64 KiB cho request có audio của model này; response vẫn bị giới hạn 64 KiB, chặn redirect như trước.

Đánh giá không cache và luôn gắn bài đã nộp. Phản hồi qua bộ kiểm tra schema T05 trước khi lưu append-only. Giao diện hiện nhận xét, lỗi, gợi ý và transcript tùy chọn có nhãn bất định; chỉ hiện điểm nếu có và không hiện metric chưa có hợp đồng hỗ trợ. AI lỗi/offline/hủy hoặc file mất giữ bài và lịch sử. Không đưa audio, nội dung hay key vào log. ADR-0012 (`../base-docs/decisions/ADR-0012-speaking-attempts.md` — tham chiếu repo cũ) · [Audio formats](https://aistudio.google.com/docs/audio#supported-formats) · [Model hỗ trợ audio input](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [generateContent](https://aistudio.google.com/api-reference/generate-content).

### T10 — Điều phối C08

`SampleAudioPlayer` giữ props `source` và `cacheOnly`, thêm callback tùy chọn `onActivityChange(active)` cho trạng thái đang tạo/phát. S11/S12 dùng callback để khóa thao tác ghi hoặc phát bản ghi trong lúc audio mẫu đang hoạt động. Callback trả `false` khi player dừng hoặc unmount; player vẫn sở hữu session và cleanup native.

## UI/UX riêng
### S11 — Luyện nói / Shadowing
Task T09/T10 · [F06](F06_SPEAKING.md) · materialId, segmentId. T09 dùng màn Ghi âm từ Reader cho câu hiện tại, có chỉ báo thời lượng, Dừng và lưu, Hủy lượt ghi và Phát bản ghi. Ba chế độ dưới thuộc T10.
```
H  < Luyện nói                 Câu 3/12
B  [Nghe-nói] [Đọc to] [Shadowing]
   Câu mẫu: I would like ...
   Audio mẫu [C08 rút gọn]
   Gợi ý: Dùng tai nghe khi shadowing
   Bản ghi của bạn
   [● Ghi âm]    00:00
   [Dừng] [Hủy] (khi ghi)
   [Phát bản ghi] [Ghi lại] (khi có file)
F  [Lưu bài] / [Lưu và nhận xét AI]
```
- Listen-repeat nghe xong ghi; Read aloud không bắt buộc audio mẫu; shadowing đồng thời chỉ enable khi capability native đã xác nhận. Nếu không hỗ trợ hiện lý do, cho chọn nghe-nói, không đổi tên giả. C09 timer thật, limit theo hợp đồng media, mic denied O04. Ghi lại trước submit thay draft; sau submit attempt mới. Không upload tự động; O03 xác nhận gửi audio. Gián đoạn/background dừng an toàn, thông báo. Hai audio phát riêng khi so sánh, không phát chồng ngoài shadowing.

### O04 — Quyền microphone
C06/C10: giải thích chỉ dùng khi người học ghi âm, “Cho phép microphone” nếu có thể request, “Mở cài đặt” nếu blocked, “Hủy”. Không tự mở Settings; khi quay lại kiểm tra quyền lại. Không yêu cầu quyền ở màn hình không ghi âm.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.

Delta tích hợp T26 ngày 08/12/2026: khi acoustic runtime khả dụng, CTA Dừng và chấm/Nộp và chấm kết hợp thao tác hiện có theo yêu cầu chủ dự án. F06 vẫn lưu recording/draft và submit attempt trước; T26 sở hữu chấm, không ghi điểm trước submit, không đổi idempotence/schema. Lưu không chấm và lịch sử vẫn hoạt động; chi tiết contract ở T26 v0.1.4.

Delta UI ngày 08/12/2026: lịch sử bài nói dùng hàng có icon/mode/ngày/thời lượng/câu trích thay nút dài; giữ paging và mở snapshot, không tự chấm. S12 gom metadata, giữ câu mẫu/phát bản ghi, nghe mẫu dạng mở/thu gọn và footer luyện lại/câu tiếp theo. T27 v0.1.3 sở hữu presentation của acoustic results/history; không đổi submit/playback/assessment contract.
