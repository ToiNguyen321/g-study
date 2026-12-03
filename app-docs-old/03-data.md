# 03 — Hợp đồng dữ liệu và vòng đời

[Mục lục](README.md) · [Kiến trúc](02-architecture.md) · [Đặc tả tính năng](README.md#feature-specs)

## Quy ước
Schema logic độc lập với thư viện. ID là UUID sinh local; thời gian UTC ISO; mã ngôn ngữ BCP-47; thời lượng số nguyên mili giây; offset UTF-16 nửa mở [start,end) tương thích JS slice. Validate trường JSON. Entity thay đổi được có trường chung: id, ownerId, createdAt, updatedAt, deletedAt nullable, revision số nguyên bắt đầu 1 (tăng mỗi mutation local). Log bất biến dùng id, ownerId, createdAt. Tất cả khóa ngoại cùng owner; bảo đảm transaction và toàn vẹn tham chiếu. Hồ sơ local có id, createdAt; ownerId tham chiếu hồ sơ. Tạo index tương đương danh sách dưới. Không lưu nhị phân audio hoặc bí mật trong dữ liệu quan hệ. Trường nullable phải rõ ràng, không lưu undefined.

## Entity
| Entity | Trường bắt buộc ngoài trường chung | Tùy chọn / ràng buộc |
|---|---|---|
| LanguageProfile | targetLanguage, explanationLanguage, locale, dailyReviewGoal | preferredVoice; một hồ sơ đang hoạt động |
| Material | languageProfileId, title, sourceText, contentVersion, archived | tags[], sourceUrl; contentVersion bắt đầu 1 |
| Segment | materialId, contentVersion, orderIndex, text, startOffset, endOffset | unique(materialId,contentVersion,orderIndex) |
| ReadingProgress | materialId, contentVersion, segmentId | unique(materialId); reset nếu phiên bản cũ |
| Annotation | materialId, segmentId, contentVersion, startOffset, endOffset, selectedText, kind | note; offset theo segment; kind highlight/note |
| Vocabulary | languageProfileId, surfaceForm, normalizedForm, type, status, archived | status nhận new, learning, familiar, mastered. archived mặc định false và độc lập với status. Từ đã lưu trữ giữ ID, trạng thái học và khóa (profile,normalizedForm,type) để khôi phục. lemma, phonetic, partOfSpeech, personalNote tùy chọn. |
| VocabularySense | vocabularyId, explanationLanguage, meaning | definition, example, exampleTranslation |
| VocabularyOccurrence | vocabularyId, materialId, segmentId, contentVersion, startOffset, endOffset, selectedText, contextSnapshot | senseId nullable; unique từ+segment+khoảng chọn |
| Translation | segmentId, contentVersion, sourceLanguage, targetLanguage, translatedText, origin | provider/model nullable; origin manual/ai; một bản hiện hành mỗi chiều |
| AudioAsset | kind, mimeType, relativePath, byteLength, durationMs, status | segmentId, contentVersion, textHash, cacheKey, voice, model, checksum; kind reference/recording; status ready/missing |
| PracticeSession | languageProfileId, type, startedAt | endedAt nullable, materialId nullable |
| PracticeAttempt | sessionId, type, referenceText, status, contentVersion | segmentId, vocabularyId, userAnswer, recordingAssetId, sourceLanguage, targetLanguage; status draft/submitted/abandoned; bất biến sau nộp trừ metadata được đặc tả |
| Assessment | attemptId, provider, model, promptVersion, schemaVersion, summary, metrics, errors | score nullable, correctedText, transcript, suggestions; thêm bản ghi mỗi lần đánh giá thành công; mới nhất theo timestamp+id |
| Mistake | attemptId, assessmentId, type, original, correction, explanation, status | segmentId nullable; status open/resolved; unique assessment+chỉ số lỗi |
| ReviewCard | vocabularyId, senseId, direction, dueAt, intervalDays, repetitions, lapses | lastReviewedAt; unique thẻ hoạt động theo sense+direction |
| ReviewLog | cardId, rating, reviewedAt, previousDueAt, nextDueAt, intervalDays | bất biến; rating again/hard/good/easy |
| AICache | ownerId, task, cacheKey, schemaVersion, payload, createdAt | SQLite T05 dùng khóa SHA-256 và unique(ownerId,task,cacheKey) cho giải nghĩa từ và dịch. Payload là phản hồi đã kiểm tra, không gồm thông tin xác thực. Giữ media bằng tham chiếu ở task audio. Có thể xóa cache và loại khỏi backup. |
| AppSettings | activeLanguageProfileId, aiEnabled, providerConfigId, uiLocale, themeMode, readingFontSize, readingLineSpacing | một bản ghi local; không có bí mật; themeMode nhận `system`, `light`, `dark`, mặc định `system`; readingFontSize nhận 16, 18, 20 hoặc 22, mặc định 18; readingLineSpacing nhận `compact`, `standard`, `wide`, mặc định `standard` |

Index đề xuất: material(profile,archived,updatedAt), segment(material,version,order), vocabulary(profile,normalizedForm), occurrence(segment,version), attempt(session,createdAt), assessment(attempt,createdAt), mistake(status,createdAt), reviewCard(dueAt), reviewLog(card,reviewedAt), audio(cacheKey), cache(task,cacheKey). Tính duy nhất của bản ghi hoạt động phải cho phép tạo lại sau soft delete hoặc khôi phục bản ghi cũ rõ ràng.

AppSettings lưu thêm `autoSaveHighlightedVocabulary` (boolean, mặc định bật). Migration 15 thêm cột `auto_save_highlighted_vocabulary` với giá trị 0 hoặc 1, mặc định 1 cho cả cài mới và dữ liệu đang có. Phục hồi backup schema 14 dùng mặc định 1. Backup schema 15 lưu lựa chọn hiện tại.

Migration 16 thêm cấu hình, tài sản tái tạo được, lượt tạo và liên kết của KittenTTS. Tài sản WAV được nhận diện theo cấu hình và văn bản, còn lượt tạo gắn với phiên bản bài. Gói sao lưu học tập tiếp tục đọc schema 14–16. Gói này chỉ lưu dữ liệu học tập và audio thuộc hợp đồng sao lưu hiện tại. Sau khi phục hồi, model còn trong thiết bị có thể chọn lại và audio KittenTTS có thể tạo lại từ nội dung đã phục hồi.

Migration 17 mở rộng thẻ hiện có với `suspended` và `scheduler_state`, rồi thêm session, queue item, rating event và sự kiện Undo cùng owner. `effective_review_logs` dùng cho thống kê và mục tiêu ngày, còn backup giữ log gốc. Các lượt luyện tự do không chỉnh lịch. Backup schema 17 lưu cả cursor để tiếp tục, đọc lại schema 14–16 với dữ liệu T15 mặc định. Xem [ADR-0013](../base-docs/decisions/ADR-0013-smart-flashcard-sessions.md).

## Bất biến và chỉnh sửa
- Giữ nguyên sourceText; chia câu không đổi ký tự. Slice của mỗi segment khớp text, không rỗng, đúng thứ tự, không chồng lấn; cho phép khoảng trắng giữa các segment. Offset segment theo material; offset annotation/occurrence theo segment. Validate selectedText khớp slice trước ghi. MVP không chọn xuyên segment; cung cấp chọn từng segment. Không đoán vị trí từ lặp. Không cắt đôi surrogate pair; xử lý combining mark theo khả năng API chọn.
- Sửa title/tags không tăng contentVersion. Sửa văn bản tạo bộ segment bất biến mới trong một transaction, tăng version, reset tiến độ đọc. Segment, ghi chú, bản dịch, audio, occurrence và attempt cũ giữ làm lịch sử, không xuất hiện trong reader hiện tại. Cảnh báo trước sửa, cho hủy. Không tự remap offset. Từ đã lưu độc lập, giữ contextSnapshot.
- Archive ẩn material khỏi danh sách mặc định nhưng không ẩn lịch sử ôn; cho restore. MVP không hard delete nội dung/lịch sử. Archive từ tạm ngưng thẻ, restore kích hoạt lại. Không xóa liên đới khi archive. Xóa tài liệu theo thao tác xác nhận chỉ cập nhật deletedAt và revision, giữ segment, dữ liệu liên quan và lịch sử. Annotation cũng dùng soft delete. Chỉ dọn rõ ràng file tạm/mồ côi không được lịch sử hoặc cache tham chiếu.
- Lưu từ, nghĩa, occurrence và thẻ đầu tiên trong cùng transaction khi phù hợp. Thẻ chiều ngôn ngữ học sang ngôn ngữ giải thích đến hạn ngay khi nghĩa được tạo. Từ chuẩn hóa trùng dùng lại Vocabulary; nghĩa khác tách sense, người dùng xác nhận gộp/thêm. Không tạo occurrence/thẻ trùng khi retry. Gợi ý AI/bản dịch chưa lưu không ghi đè dữ liệu thủ công.
- Nộp bài lưu snapshot referenceText, câu trả lời/link audio; Assessment là kết quả append-only riêng. AI lỗi không mất attempt. Lưu lỗi idempotent theo assessment+error index. Chấm lại tạo Assessment mới không ghi đè lịch sử; không tự tạo lỗi trùng khi chấm lại trừ khi người dùng chọn.
- Đánh giá thẻ cập nhật card và thêm log cùng transaction. Chống bấm hai lần bằng action ID duy nhất hoặc transaction guard. Thời gian UTC, hiển thị ngày local. Lịch ôn xem F07.

## Migration và nhất quán media
Dùng migration hiện có hoặc migration theo phiên bản tuần tự; test nâng cấp trên fixture, rollback khi lỗi, không drop bảng lạ. Audio: ghi file tạm, kiểm tra định dạng/kích thước khác rỗng, chuyển nguyên tử sang đường dẫn tương đối cuối cùng rồi commit metadata; dọn nếu DB lỗi. Chỉ resolve đường dẫn tương đối trong sandbox; phát hiện file thiếu và cho tạo lại audio mẫu. Ghi âm thiếu không thể phục hồi nếu không có backup; hiện trạng thái rõ ràng, không giả file tồn tại. Định dạng backup tại F08.

## Ánh xạ SQLite của T06

Migration 7 thêm `translations`, `practice_sessions`, `practice_attempts` và `assessments`. Bản dịch hiện hành duy nhất theo hồ sơ, câu, phiên bản và cặp ngôn ngữ. Mỗi câu và chiều có tối đa một bài nháp đang hoạt động. Một phiên luyện dịch bắt đầu khi mở nháp và kết thúc khi nộp. Đề được chụp khi mở nháp, nên sửa bản dịch Reader sau đó vẫn giữ đúng đề của bài đã mở. Nộp chốt câu trả lời và không sửa lại bài đã nộp. Luyện lại mở nháp mới hoặc tiếp tục nháp đang có. Đánh giá là bản ghi riêng được thêm sau khi phản hồi hợp lệ. Migration này chỉ nhận bài luyện dịch; bổ sung các loại luyện khác tại task tương ứng.

## Ánh xạ SQLite của T07

Migration 8 lưu giãn dòng trong `app_settings`. Migration 9 lưu audio mẫu dạng `reference` trong `audio_assets`, kèm phiên bản câu và đường dẫn tương đối `reference-audio/<id>.wav`. Tệp và checksum được xác minh trước khi dùng lại. Audio đã tạo giữ theo phiên bản câu; ghi âm và liên kết bài nói thuộc các task sau.

## Ánh xạ SQLite của T08

Migration 10 mở rộng `practice_sessions` và `practice_attempts` để nhận loại `dictation`. Nó sao chép các phiên, bài dịch và đánh giá hiện có trong một giao dịch, giữ ID và nội dung snapshot. Một nháp hoạt động theo hồ sơ, loại, câu, phiên bản và cặp ngôn ngữ. Chính tả dùng cùng ngôn ngữ ở nguồn và đích. Trường `transcript_revealed` ghi nhận người dùng đã xem câu gốc trong lượt làm bài. Bài chính tả được phép nộp câu trả lời rỗng. Khi nộp, app lưu bài và assessment `local` nguyên tử. `metrics` lưu khoảng cách và số token câu gốc; `errors` lưu khác biệt thiếu/thừa/thay theo thứ tự. Bài đã nộp vẫn dùng snapshot sau khi nội dung nguồn đổi phiên bản.

## Ánh xạ SQLite của T09

Migration 11 mở rộng `audio_assets` cho loại `recording`, giữ ID, cache key và metadata mẫu của schema 10. Bản ghi dùng `audio/mp4` và đường dẫn tương đối `recordings/<id>.m4a`. `recording_drafts` trỏ đến audio của cùng hồ sơ, tài liệu, phiên bản và câu. Thay bản nháp so sánh ID đang lưu để tránh ghi đè do hai lượt cạnh tranh. Trong transaction, app thêm metadata mới, đổi tham chiếu rồi bỏ metadata nháp cũ. Tệp nháp cũ chỉ dọn sau khi commit thành công. Quan hệ giữa audio và bài nói đã nộp thuộc T10.

## Ánh xạ SQLite của T10

Migration 12 mở rộng bảng phiên/bài/đánh giá cho loại `speaking`, bảo toàn ID, snapshot và cờ trợ giúp của bài dịch/chính tả. Bài nói lưu `speaking_mode` (`listenRepeat`, `readAloud`, `shadowing`), `recording_asset_id`, câu gốc và locale trong `source_language`/`target_language`. Khóa ngoại liên kết bản ghi cùng owner, tài liệu, phiên bản và câu. UI/use case hiện chỉ cho nộp `listenRepeat` và `readAloud`; shadowing đồng thời chưa được xác minh trên native.

Nộp tạo phiên đã kết thúc và bài `submitted`, bỏ con trỏ nháp, giữ metadata/file trong cùng transaction. Một recording chỉ thuộc một bài nói đang hoạt động; nộp lại cùng recording/chế độ trả bài đã nộp. Ghi lại sau nộp dùng file mới và tạo bài mới. Retry/chấm lại chỉ thêm assessment vào bài cũ, không tạo attempt mới. Lịch sử đọc snapshot kể cả khi nguồn đã đổi phiên bản hoặc được lưu trữ.

`recording_drafts.speaking_mode` lưu chế độ của bản nháp; nháp T09 nhận `readAloud` vì trước đó chưa có audio mẫu trong luồng ghi. Chế độ khóa khi đã có nháp để tránh gắn sai chế độ cho bản thu. Bài được lưu local trước; người dùng yêu cầu nhận xét tại S12 và xác nhận gửi audio riêng.

## Ánh xạ SQLite của T11

Migration 13 bổ sung chỉ mục duy nhất `(owner_id, id)` cho `review_cards` và `assessments`, rồi tạo `review_logs` và `mistakes`. `review_logs` là log bất biến lưu `action_id` duy nhất theo `owner_id` để chống bấm lặp và tham chiếu `review_cards`. Mỗi lượt đánh giá cập nhật `review_cards` (`due_at`, `interval_days`, `repetitions`, `lapses`, `last_reviewed_at`, `revision`) và ghi `review_logs` trong cùng transaction mà không thay đổi `vocabulary.status`.

`mistakes` lưu bản chụp `reference_text`, `user_answer`, `original`, `correction`, `explanation`, `practice_type`, `material_id`, `segment_id` tùy chọn, `content_version` và trạng thái `open`/`resolved`. Chỉ mục duy nhất `(owner_id, assessment_id, error_index) WHERE deleted_at IS NULL` bảo đảm lưu lỗi từ kết quả luyện dịch, chính tả và luyện nói là idempotent. Sửa hoặc lưu trữ tài liệu giữ nguyên bản chụp để xem lại và vô hiệu hành động luyện lại trực tiếp.
