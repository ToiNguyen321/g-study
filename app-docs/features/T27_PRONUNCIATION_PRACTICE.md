# T27 — Trải nghiệm luyện phát âm và sửa lỗi

<!-- feature-meta:start -->
```json
{
  "featureId": "T27",
  "specVersion": "0.1.4",
  "ownerTasks": [
    "T27"
  ],
  "dependsOn": [
    "T26_PRONUNCIATION_ASSESSMENT.md",
    "F07_REVIEW_MISTAKES.md",
    "T20_LEARNING_ANALYTICS.md",
    "T21_LEARNING_CONTENT.md"
  ],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan
P0: người học không chỉ nhận điểm mà biết từ/âm nào cần luyện, nghe lại, thực hành và lưu lỗi. T27 sở hữu delta S11/S12, feedback IPA, luyện lại và projection sang F07/T20; engine/evidence do T26 sở hữu. Giữ 5 tab, Recorder T09, native audio T07/T14/T16, attempt/Assessment PRACTICE, scheduler F07/T15. Không thêm course engine, phoneme flashcard scheduler, chatbot, chấm nói tự do. Không suy đoán phát âm từ transcript. T26 phải đạt chất lượng trước khi bật; UI fixture có thể làm độc lập sau contract duyệt.

## 2. Nghiệp vụ
- Entry Reader câu hiện tại / Practice chọn câu / catalog lesson T21 → mode thực có → nghe mẫu nếu có → ghi → lưu/nộp → tap Chấm phát âm offline. Nếu không model, CTA tải và giữ attempt, không mất draft; khi chưa supported chỉ ghi/phát/lưu thủ công, không giả AI. Luyện nói có thể không cần TTS nếu đọc thành tiếng; nghe mẫu ưu tiên audio local/KittenTTS hiện tại, không bắt tải voice để chấm. Không tự gọi engine mỗi lần mở Result/history.
- Result dùng immutable reference snapshot; overall/accuracy/fluency/completeness/stress chỉ hiện metric T26 đã xác minh, nhãn “Điểm phát âm ước lượng (offline)” và phương pháp/giọng đích. Thiếu metric không hiện 0. Word chips/inline text highlight theo evidence mức score/issue (ngưỡng display đề xuất ≥80 rõ, 60–79 luyện thêm, <60 cần chú ý; cần hiệu chỉnh dev split T26; unknown riêng, không gán severity khi thiếu evidence). Không ép tất cả từ phải có score. Show số từ/âm được đánh giá trên tổng, giới hạn/OOV/noisy; chỉ một mục được chọn. Không gọi “người bản xứ” là tiêu chuẩn tuyệt đối.
- Tap từ → hiển thị chính xác substring/IPA expected, observed nếu có evidence, loại lỗi thay/thừa/thiếu chỉ khi engine cung cấp, điểm âm vị nullable, gợi ý thực hành. Từ được highlight không mặc nhiên là sai; các biến thể hợp lệ không báo lỗi. Không dùng LLM sinh giải thích. Dữ liệu hướng dẫn en-US do dự án tự biên soạn/được phép, review bởi người có chuyên môn; bao phủ IPA phổ biến, hướng dẫn tiếng Việt ngắn (khẩu hình, vị trí lưỡi, hữu thanh/vô thanh, ví dụ từ/cặp tối thiểu), no medical/CEFR claims. Nếu không có hướng dẫn đúng âm → thông báo, không sinh giả. Source/version/license review; không lấy hình/audio từ nguồn thương mại. Không thêm video/hình nặng; hình sơ đồ nhỏ nếu có quyền và cần.
- Nghe mẫu từ/câu bằng cached audio/T14; không đưa IPA text vào TTS. Nghe bản ghi từ nếu timestamp hợp lệ và native player hỗ trợ clip bounds; seek theo original recording time, stop tại endMs; thiếu timestamp/codec hỗ trợ → nghe cả câu. Không copy WAV từng từ, không thay audio gốc, không autoplay. Đổi từ/Back dừng preview theo audio focus hiện có; không phá background playback hoặc queue. Nếu vừa ghi thì chỉ phát khi recording stop, shadowing thật theo F06.
- User lưu lỗi rõ ràng (từng evidence; optional chọn nhiều chỉ khi có lợi). Mistake F07 identity assessmentId+error index hoặc ổn định tương đương, lưu idempotent; không tự lưu hàng loạt low-score. Snapshot word/phoneme, target, explanation, source attempt, user note; giữ lỗi cũ đã lưu qua model update/delete, không merge các lần chấm khác nhau ngầm. Luyện lại từ câu mẫu gốc hoặc từ độc lập nếu engine hỗ trợ, mở attempt mới; không dùng sai material version hoặc reset SRS. Nếu nguồn không còn, dùng snapshot và route hợp lệ; nếu không thể mở thì đọc lịch sử. Resolve/archive theo F07 do người dùng xác nhận; không tự resolve vì một lần điểm cao. Không tạo ReviewCard cho âm vị nếu chưa duyệt riêng.
- T20 Analytics: dùng existing read model, không tạo tracking thứ hai. Skill Nói hiển thị số attempt đã nộp và n đã chấm, score riêng method/model/scoringVersion/locale; không trộn Gemini, transcript match, new/old calibration; score null không là 0. Insight nhóm lỗi khi đủ mẫu (BR-04 T20 ≥5 bài chấm, ≥3 attempt cùng nhóm), chỉ nhóm evidence hợp lệ, CTA Sổ lỗi/Luyện lại. Không gán lỗi accent/CEFR, không đếm retry/chấm lại trùng attempt; dùng latest assessment hợp lệ cùng phương pháp theo contract T20. Thời gian chờ AI không tính học; no auto report Gemini.

## 3. UI/UX
### Bố cục
S11 giữ mode và recorder, footer fixed theo ScreenWrapper, nút Lưu bài/Nộp thật. S12 layout cuộn, header Back đúng route, score card compact, source line, chips từ trong câu, panel chi tiết, lỗi đã lưu, footer Luyện lại/Câu tiếp theo theo PRACTICE. Một CTA chính mỗi card; không chart nặng, không gradient/animation per token. Wireframe dữ liệu giả lập chỉ để thiết kế:

```text
H  < Kết quả luyện nói
B  Đã lưu · Chấm phát âm offline
   Điểm ước lượng 84/100   [Giới hạn >]
   Chính xác 82   Trôi chảy 88 (chỉ nếu có)
   Đã đánh giá 5/6 từ
   I [think !] this is very important.
   [Nghe câu mẫu] [Nghe bản ghi]
   --- think /θɪŋk/ ---
   /θ/ Cần luyện | /ɪ/ Khá | /ŋ/ ...
   Hướng dẫn: ... (dữ liệu đã duyệt)
   [Nghe từ] [Nghe phần ghi] (nếu có timing)
   [Lưu lỗi này]
F  [Luyện lại]      [Câu tiếp theo]
```

Sổ lỗi giữ filter loại pronunciation và card evidence + source, trạng thái lưu/giải quyết theo F07. Progress T20 thêm nhóm method, không thêm tab. Settings T26 là owner tải model. Font lớn word wrap, score chart text thay thế; không phụ thuộc màu, accessible label “think, cần luyện âm th”, focus khi chọn từ/after retry, dark/light, touch ≥48dp.
### Thao tác
Tap Chấm → progress/cancel → result; retry cùng attempt, history không tự chấm. Tap word → panel và focus hợp lý, giữ scroll khi đổi từ; nghe clip có stop; save error idempotent, toast localized, lỗi DB giữ panel để retry. Luyện lại tạo attempt mới; câu tiếp theo chỉ khi source valid. Back không xóa assessment; nếu đang chấm hủy/bỏ result theo T26, không đóng bằng force crash. Missing audio vẫn đọc history; không show playback dead CTA.
### Trạng thái
Unscored, missing model, assessing, cancel pending, canceled, insufficient audio, partial result, success, metric absent, guidance unavailable, audio missing, save error/retry, saved mistake, history/old Gemini, unsupported mode, stale source. Loading chỉ vị trí đang xử lý, không che core controls; a11y/keyboard/safe area.

## 4. Dữ liệu và tích hợp
T26 owns pronunciationDetails schema; T27 consumes typed validated data only. Guidance asset nhỏ JSON/TS stable IPA key + locale + version + source/license + steps/examples; bundle target ≤250 KiB, validate no invalid glyphs/links/scripts, no dynamic execution. Don't copy entire guidance into each Assessment unless necessary for historical snapshot; saved Mistake keeps relevant explanation snapshot, preserve source ID/version. Existing F07 error type pronunciation/fluency, extend only if schema requires typed phoneme context; no new scheduler table. Assessment errors stable index, map exact offsets/source attempt/owner. T20 queries bounded aggregate by mode/method/version, no audio/large JSON scans for Home. Backup includes durable assessment details and mistakes, excludes guidance asset/model/cache. Migration additive only if necessary, preserve old backup and historical Gemini labels/scale.

### Mapping hiện thực v0.1.1
- T26 details v1 được đọc theo reference snapshot của attempt; lựa chọn từ dùng `(assessmentId, wordIndex)` và offset UTF-16, chỉ một panel được chọn. Điểm từ/âm mang semantics xác suất chấp nhận của engine, khác expert overall/accuracy; không suy ra observed phone hoặc loại lỗi từ ngưỡng.
- F07 dùng chỉ số âm vị flatten trong thứ tự words/phones của cùng Assessment làm `error_index` ổn định tương đương. Chỉ save khi kind omission hoặc substitution có observed và score có dữ liệu; matched/unknown không tạo Mistake. Các trường hiện có giữ snapshot từ, IPA kỳ vọng/ghi nhận, span, engine/artifact/scoringVersion/locale trong explanation. Không sửa Assessment, không migration mới hoặc tạo thẻ SRS.
- Hướng dẫn là asset original draft của dự án, versioned và review flag; UI chỉ dùng entry approved, draft/missing hiện chưa có hướng dẫn. Quyết định bật asset sau review và quyết định ngưỡng hiển thị ghi riêng ở status; không lấy code draft làm bằng chứng chuyên môn.
- Audio player bản ghi hiện chỉ có load/control/stop, chưa có native clip bounds cho AAC/M4A. T27 dùng nút nghe cả bản ghi với nhãn fallback rõ, không dùng timer JS để giả clip; audio mẫu câu reuse player có sẵn. Chuyển từ/Back dừng preview. Luyện lại dùng route Recording hiện có khi material/segment/version còn hợp lệ; nguồn cũ giữ history và không mở sai phiên bản.
- T20 giữ query latest theo provider/model/scoring config/schema/locale cho Nói, distinct attempt denominator để retry/đa phương pháp không tăng số bài. Điểm của nhiều method không gộp mean. Aggregates không đọc audio/details JSON ở Home; nhóm lỗi acoustic chưa suy ra khi T26 không có phân loại trực tiếp.

## 5. Thiết kế kỹ thuật
### Component và state
Reuse PracticeResult VM + route, isolate pronunciation-result component, word-evidence panel, phoneme-guidance view, audio preview controller only where existing contract not sufficient; avoid monolithic component or shared generic score component if semantics differ. Pure projection from T26 validated evidence, test threshold/unknown. Selected word local state, no global rerender per playback tick; use existing media controls/native timestamps. T20 aggregate via existing repo, F07 save via existing use case; no direct SQL/UI side effects in components. Test flow in each screen `__test__/`, shared pure logic tests at owner.
### Lifecycle và chất lượng
No native inference on mount/history. Lazy load selected attempt details, bounded ≤80 words/400 phones, render only selected word detail, memoize if profiler shows benefit. Result render warm p95 ≤250ms after assessment persisted, no JS long task >100ms, scroll/tap responsive, no duplicate query per word. Preview seek uses valid original timing/rate, no new recording/player duplicate. T20 p95 no >10% regression with T20 fixture; no JSON/audio full scan. Test 100 attempts/history, repeated save/preview, model gỡ, backup round-trip, actual iOS/Android theme/font. Quality of guidance separate review, not assessed by engine score. Compare accepted variant, uncertain and low-confidence cases to avoid shaming; wording “có thể cần luyện”, not absolute.

## 6. Kế hoạch triển khai
| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T27.01 | S11/S12 entry, score card và word/phoneme panel | none | AC-01, AC-02 |
| T27.02 | Guidance asset, preview và luyện lại | T27.01 | AC-03 |
| T27.03 | F07 mistake save/repractice và history/backup | T27.01,T27.02 | AC-04 |
| T27.04 | T20 metrics/insights, native UI/performance regression | T27.03 | AC-05, AC-06 |

## 7. Nghiệm thu và kiểm thử
- AC-01 — Reader/Practice → record → submit → chấm → result đúng snapshot. Kiểm thử: fake native boundary + real DB, missing model download route, unsupported shadowing, cancel/retry, back/restore, attempt vẫn còn, no auto re-assess history.
- AC-02 — Word/phone evidence được trình bày đúng, không fake metric. Kiểm thử: complete/partial/OOV/unknown/silence/old Gemini, tap repeated word đúng UTF-16, nullable score not 0, accessible labels và selected state, model evidence mapping.
- AC-03 — Hướng dẫn và nghe lại có căn cứ. Kiểm thử: validated guidance assets/version/license, âm không có guidance, valid/invalid timestamps, clip start/stop, missing audio fallback whole sentence, TTS correct text not IPA, Back/interrupt/background playback regression, luyện lại tạo attempt mới.
- AC-04 — Lưu lỗi explicit/idempotent, lịch sử không mất. Kiểm thử: save twice, chấm lại, old snapshot/source edit/delete, resolve/archive, retry DB error, model gỡ, ZIP backup/restore và không tạo SRS card/log giả.
- AC-05 — Analytics không trộn phương pháp. Kiểm thử: mixed Gemini/new model/null/other version, retry/latest, denominator, group threshold, CTA route, no double duration/score; T20 existing insight remains, no Gemini request.
- AC-06 — UI/native/performance. Kiểm thử: device Release complete flow, screen reader/font lớn/dark, 320/390/430dp, result p95, T20 fixture, audio lifecycle, 100 history items, no leak; report actual/not run. Engine quality gate T26 must pass before release.

## 8. Quyết định và giới hạn
Đề xuất P0 phản hồi phát âm có metric thật theo từ/âm vị, không nói tự do. Ngưỡng chất lượng và asset hướng dẫn cần chủ dự án duyệt; T26 phải No-Go nếu thiếu evidence cốt lõi, không tạo điểm bằng styling hay transcript. Delta F06/PRACTICE/T20 chỉ kích hoạt khi duyệt. Không thêm tab/chatbot/scheduler/paywall. Rollback tắt CTA/engine mới, giữ attempt, kết quả và lỗi đã lưu đọc được. Đã đối chiếu source ở lượt triển khai 07/12/2026; bằng chứng hiện thực, phê duyệt và gate nằm tại status tổng.

Delta v0.1.2 ngày 08/12/2026: T26 cung cấp luồng Ghi âm → Dừng và chấm → kết quả để giảm bước Nộp/Chấm riêng. UX kết quả/luyện từ/IPA/F07 giữ nguyên, không tự lưu sổ lỗi; mở history không trigger chấm. Nếu muốn nghe lại trước, vẫn Dừng và lưu rồi Nộp và chấm ở footer. Nếu engine unavailable, giữ baseline lưu/nộp không chấm. Không đổi guidance/quality gates.

Delta v0.1.3 ngày 08/12/2026 theo yêu cầu redesign UI/UX lịch sử/kết quả: giữ GStudy teal/system font/theme và component hiện có, không đổi scoring/threshold/guidance. Kết quả gần nhất mở mặc định, tổng thể/accuracy thành hai metric chung vùng; thông tin version/coverage/probability/limitations mở theo mục Thông tin lần chấm. Các assessment cũ là row điểm + ngày; chọn một kết quả đầy đủ tại một thời điểm, có về mới nhất, không inference khi chọn lịch sử. Từ trong câu là chip theo offset ổn định, màu display band đã duyệt và nhãn text, unknown trung tính; không render gap/dấu câu thành item flex rời vì câu mẫu đầy đủ vẫn ở đầu. Viền có độ rộng ổn định trước/sau chọn, hỗ trợ wrap/font lớn, không thay score thành chẩn đoán. Panel âm gom IPA/band/điểm theo hàng; không lặp lời báo thiếu guidance cho từng âm nhưng không bật asset draft hoặc bịa hướng dẫn. Kết quả luyện nói gọn mode/ngày/thời lượng, nghe mẫu mở khi chọn, luyện lại/câu tiếp theo ở footer. Lịch sử recording hiển thị mode/ngày/thời lượng/câu trích; không gắn điểm suy đoán cho attempt chưa chấm.


Delta sửa theo chủ dự án 10/12/2026: Dừng và chấm/Nộp và chấm thực thi lưu attempt và chấm ngay trong hành động ghi âm; giữ busy/cancel fencing tới khi chấm settle rồi mở kết quả đã lưu hoặc lỗi rõ ràng để retry. Không phụ thuộc navigation effect tự bấm Chấm sau khi mở result, không chấm lại khi xem history.
