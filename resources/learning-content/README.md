# GStudy T21 — Học liệu có phiên âm (0.1.0-draft.2)

## Dùng ngay trong T21

Giải nén đè vào `resources/learning-content/`. Dùng cả `packs/starter-draft.json` (5 bài, 1 Deck, 25 câu placement) và `packs/full-draft.json` (25 bài, 9 Deck), bundle text nếu phù hợp với base. Hai pack không trùng nhau; không bundle bản gzip thứ hai cùng JSON. Không bundle source, file duyệt, Python hoặc công cụ sinh phiên âm vào app. Không làm lại T00–T20, không cần Gemini.

Bổ sung 352 mục: 152 từ/cụm trong 30 bài, 200 mục trong 10 Deck. `phonetic` là IPA Anh–Mỹ dạng rộng, `phoneticLocale=en-US`, `partOfSpeech` theo nghĩa/ngữ cảnh, `example` và `exampleTranslation` đều có. `sourceSegmentId` của từ trong bài giữ nguyên; ví dụ Deck là câu tự biên soạn, không tạo occurrence Reader giả. `surfaceForm`, `type`, nghĩa, toàn bộ bài đọc/bản dịch, ID, thứ tự segment, quiz và placement không đổi (test đối chiếu snapshot cũ). Catalog version tăng draft.2, lesson/deck version 2 do bổ sung metadata; placement version 1 giữ nguyên. Nếu bản cũ đã được người dùng học/import, không tạo bài/Deck trùng hoặc ghi đè nội dung, nghĩa, phiên âm do người dùng chỉnh; chỉ làm giàu dữ liệu theo cơ chế update/preview hiện có khi phù hợp. Map schema vào F03/T17/T21 thật; không tự cấp migration hoặc đổi contract lưu trữ.

## Audio — không tạo cả bài khi mở Reader

- Mở bài phải hiển thị text ngay, không khởi tạo inference, không tải model hoặc sinh audio chỉ vì mount Reader. Chỉ kiểm tra trạng thái/metadata cache cần thiết theo base; không scan toàn bộ kho.
- Dùng lại nút nghe từ/câu/cả bài, player, job và cache của T14/T16. Bấm nghe: nếu asset hợp lệ thì phát ngay; nếu chưa có thì yêu cầu TTS với nội dung được chọn, chỉ loading control/dock tương ứng. Không khóa đọc, tra từ, ghi chú hoặc Back. Gửi văn bản tiếng Anh, không gửi chuỗi IPA làm TTS input; với homograph ưu tiên phát câu ngữ cảnh hoặc cách đọc đã hỗ trợ thật, không bảo đảm engine đọc đúng mọi biến thể.
- Khi nghe cả bài, ưu tiên tạo câu đầu/phần đang nghe trước; phát từ cached prefix và chuẩn bị câu tiếp theo theo queue/capability hiện có. Không rewrite player, không hứa phát liên tục nếu chưa đủ buffer; trạng thái chờ thật nếu thiếu câu. Một engine/inference active, chống request trùng, ưu tiên tương tác, giải phóng buffer sau mỗi câu, pause/cancel tại ranh giới SDK hỗ trợ. Không chạy inference nặng trên JS/UI thread, không tự sinh thêm khi rời màn hình (ngoại lệ phiên phát nền hợp lệ theo T16). Không mở rộng native background inference.
- Cache theo text/provider/model/voice/pipeline hiện hành (không theo playback speed); tái sử dụng audio hợp lệ giữa Reader/Deck/Practice. Dọn file tạm và cache không còn owner theo T14; giữ file đang phát, dữ liệu học và lịch sử. Không đổ tất cả WAV vào RAM. Không tạo framework cache mới.
- Nếu chưa có model, có thể phát giọng hệ thống offline khi adapter/voice đã kiểm chứng hỗ trợ thật; nếu không có, CTA tải KittenTTS theo luồng hiện có hoặc đọc tiếp không audio. Không gọi Gemini/Internet ngầm. Tùy chọn tải audio tạo sẵn theo bài từ GitHub sau này chỉ khi cần và có quyền phân phối; bản pack này không có audio.
- QA mục tiêu: cài mới offline mở bài không khởi động TTS; nghe từ/câu, phát cached, nghe cả bài, lỗi/thiếu model, hủy, chuyển bài không attach callback cũ; đo cold/warm first audio, RAM, startup, Reader frame-time và cache bytes trên thiết bị thật theo T14. Chưa có benchmark thiết bị, không đặt kết quả giả.

## Rebuild và kiểm tra

`source/lessons.txt`, `source/decks.txt`, `source/placement.txt` là nội dung cũ. `source/lesson_pronunciation.txt` lưu lessonId|surface|POS|IPA; `source/deck_pronunciation.txt` lưu header @deckId và surface|POS|IPA|example|translation. Builder dùng Python standard library, không gọi mạng, AI hay cần cài thư viện phiên âm. Sửa nguồn rồi build lại, không sửa song song file pack sinh tự động.

```sh
python3 build_content.py
python3 -m unittest -v test_build.py
```

`QA_REPORT.json` chứa số liệu/hash thật, `REVIEW_CONTENT.md` chứa toàn bộ học liệu/phiên âm và đáp án. `REVIEW_LEDGER.tsv` phân biệt review AI và duyệt người thật. `ATTRIBUTION.md` và `LICENSE_CMUDICT.txt` chứa thông tin nguồn tham chiếu; giữ thông báo bản quyền thích hợp trong phần license của app.

## Trạng thái chất lượng

IPA được biên tập bằng AI theo nghĩa cụ thể và đối chiếu CMUdict cho các từ đơn; cách đọc cụm ở dạng citation, trọng âm/ngữ điệu thực tế có thể thay đổi. Không tuyên bố đã được giáo viên duyệt, chứng nhận CEFR hoặc kiểm thử giọng đọc thực tế. Chủ dự án đã cho phép duyệt bằng AI đối với bộ học liệu này, không cần bước duyệt giáo viên riêng để tiếp tục implementation. `reviewStatus=ai-reviewed`; tên file draft và `releaseEligible=false` giữ giới hạn của artifact nguồn chưa kiểm thử tích hợp/chốt license phân phối, không phải yêu cầu dừng code. Áp dụng vào app theo contract và quyền phân phối thực tế, không ghi approval/QA giả. Không có audio asset, không thay T14/T16 hoặc source app. Không phải bản phát hành Store đã kiểm chứng.
