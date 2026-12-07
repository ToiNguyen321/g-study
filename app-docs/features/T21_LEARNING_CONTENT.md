# T21 — Kho học liệu, trình độ và đề xuất bài học

<!-- feature-meta:start -->
```json
{
  "featureId": "T21",
  "specVersion": "0.1.7",
  "ownerTasks": ["T21"],
  "dependsOn": ["F01_LIBRARY.md", "F02_READER.md", "F03_VOCABULARY.md", "F08_SETTINGS_BACKUP.md", "T19_ONBOARDING.md"],
  "ui": true,
  "format": 3
}
```
<!-- feature-meta:end -->

## 1. Tổng quan

P0 cho GStudy English-first v1.0: người Việt tự học tiếng Anh có thể chọn level hoặc làm bài xếp lớp ngắn, mở bài phù hợp, tra/lưu từ, luyện và theo dõi tiến độ ngay khi cài app, không cần mạng, tài khoản, Gemini API key hoặc model LLM. T21 sở hữu catalog text bundled đầy đủ từ `resources/learning-content/`, xếp lớp và đề xuất bài; tái sử dụng Reader, Vocabulary, Deck, Practice, Today/Progress T20 và onboarding T19. Không tạo hệ học tập/scheduler thứ hai. T21 có thể viết code/fixture khi T17/T18 còn phần QA; tích hợp đúng capability đã có. T20 đã hoàn thành theo chủ dự án, chỉ nối entry/summary cần thiết, không làm lại analytics.

## 2. Nghiệp vụ

**BR-01 — Nội dung v1.0.** Theo quyết định chủ dự án, dùng nguyên bộ GStudy trong `resources/learning-content/` và chấp nhận AI review theo BR-01b; danh sách VOA/CEFR bên dưới là tham chiếu cho lựa chọn tương lai, không phải provenance của bộ hiện tại; không sinh nội dung trên thiết bị lúc học. Không phụ thuộc dịch vụ AI để build thường xuyên hoặc tải app. Ưu tiên A2–B1, phủ A1–C1; mức độ là nhãn biên tập tham chiếu CEFR, không chứng nhận CEFR. Mục tiêu phát hành:

| Level | Bài đọc | Độ dài tham khảo (từ tiếng Anh/bài) | Chủ đề |
|---|---:|---:|---|
| A1 | 6 | 60–100 | giới thiệu, gia đình, mua sắm, sinh hoạt |
| A2 | 8 | 100–160 | di chuyển, du lịch, thói quen, sở thích |
| B1 | 8 | 160–250 | công việc, học tập, đời sống, công nghệ |
| B2 | 6 | 250–400 | quan điểm, khoa học, môi trường, nghề nghiệp |
| C1 | 2 | 350–550 | lập luận, văn hóa, chủ đề chuyên sâu |
| Tổng | 30 | | 10 bộ từ vựng × 20 mục, ưu tiên A1–B2 |

Mỗi bài có title, description vi, level, topic, sourceText en, bản dịch vi theo segment đã kiểm định, 5–10 từ/cụm chọn lọc có nghĩa vi và ví dụ nếu có thật, 3 câu đọc hiểu trắc nghiệm có đáp án/giải thích, metadata nguồn/license. Bộ từ vựng 20 mục có surface form, type, nghĩa, IPA/POS/example tùy có, level/topic; không bắt buộc 200 từ khác nhau nhưng báo số unique thật. Không tuyên bố Oxford/Cambridge/CEFR official wordlist nếu không có quyền. Thứ tự bài do biên tập, không tự gán level chỉ theo độ dài. Chất lượng hơn số lượng: không phát hành bài chưa duyệt; mục tiêu 30/10, nếu phải giảm báo chủ dự án số thật và phương án scope trước release, không chặn viết code.

Nguồn tái sử dụng chỉ khi có quyền thương mại và phân phối rõ cho từng asset: VOA Learning English (https://learningenglish.voanews.com/) chỉ nội dung do VOA sở hữu sau kiểm tra điều khoản/third-party credit, không lấy ảnh/audio của bên thứ ba mặc định; Simple English Wikipedia (https://simple.wikipedia.org/) chỉ khi thực hiện đúng attribution, version/link, license và share-alike tương ứng. Không scraping British Council, Cambridge, Oxford hay đề thi có bản quyền. Không dùng raw dữ liệu AI chưa kiểm định; không gửi text/audio người dùng để biên soạn catalog. Mỗi mục có provenance, ngày duyệt, bản quyền/attribution và version; phân phối nguyên văn hoặc phái sinh chỉ theo quyền thực tế. Audio mẫu nếu có dùng giọng/model được phép phân phối; ưu tiên một số clip/bài ngắn cho first lesson, không bundle toàn bộ TTS model bắt buộc. Nếu không có audio thì dùng TTS đã khả dụng (system nếu base hỗ trợ hoặc KittenTTS đã cài), hoặc hiển thị tùy chọn tải model/không có audio; không yêu cầu tải để đọc, tra, lưu, ôn hoặc làm test. Không hứa mọi bài có audio offline nếu chưa có asset/voice.

**Nguồn ưu tiên và quy trình chọn nội dung (bất buộc trước release).** Kho tài liệu phải dựa trên nguồn uy tín, không tự sinh lại thay bộ học liệu được chủ dự án cung cấp. Các link dưới là danh mục nguồn đã xác minh trang, không phải danh sách asset đã duyệt. Ưu tiên chọn bài có nội dung bền vững, phù hợp người Việt trưởng thành; không lấy ảnh/video khiến app nặng.

| Source | Use / candidate pool |
|---|---|
| [VOA Let's Learn English 1](https://learningenglish.voanews.com/p/5644.html) | A1/A2: introductions, daily life, travel, shopping; original VOA teacher-designed course. |
| [VOA Let's Learn English 2](https://learningenglish.voanews.com/p/6765.html) | A2/B1 candidates: work, interviews, travel, everyday situations; review difficulty per lesson. |
| [VOA Intermediate](https://learningenglish.voanews.com/p/5610.html) | B1/B2 candidates: health, science, culture, technology. |
| [VOA Advanced](https://learningenglish.voanews.com/p/5611.html) | B2/C1 candidates: argumentation, idioms, news literacy, original VOA material. |
| [VOA usage policy](https://learningenglish.voanews.com/p/6861.html) / [terms](https://learningenglish.voanews.com/p/5374.html) | VOA-owned material can be reused commercially with credit; exclude third-party material, inspect every asset. |
| [Council of Europe CEFR](https://www.coe.int/en/web/portfolio/the-common-european-framework-of-reference-for-languages-learning-teaching-assessment-cefr-) / [self-assessment grid](https://www.coe.int/en/web/common-european-framework-reference-languages/table-2-cefr-3.3-common-reference-levels-self-assessment-grid) | Reference for learning outcomes and independent item design, not a ready-made test or automatic CEFR mapping. |
| [British Council level test](https://learnenglish.britishcouncil.org/level) / [terms](https://www.britishcouncil.org/terms) | Methodology reference only; no copying or adapting protected questions/text without permission. |

Quy trình: chọn bài và ghi URL cụ thể, tác giả, ngày truy cập, version/hash, license, attribution và phân loại quyền từng text/audio/ảnh; loại third-party không rõ quyền. Biên tập đọc toàn bài, xác minh từ vựng, ngữ pháp, bản dịch Việt và câu hỏi; đối chiếu level với mục tiêu CEFR, không gán level chỉ theo nhãn VOA. Bộ hiện tại được chấp nhận duyệt bằng AI theo BR-01b; với nguồn mới, quy trình duyệt phải nêu rõ phương thức thực tế; kiểm tra thành phần trùng, đáp án duy nhất, nhiều cách hiểu, ngôn ngữ tự nhiên và sự phù hợp văn hóa. Lưu checklist duyệt theo ID/version, chỉ build nội dung pass. Không gắn nhãn đã được giáo viên duyệt khi chỉ có AI review; không bịa kiểm thử trên người học. Không chiếm chỗ người dùng bằng nội dung giả.

**BR-01a — Phân phối tài nguyên, quyết định mới của chủ dự án.** Bundle cả `resources/learning-content/packs/starter-draft.json` (5 bài, 1 Deck, 25 câu placement) và `full-draft.json` (25 bài, 9 Deck): tổng 30 bài, 10 Deck và 25 câu placement đều dùng ngay offline. Không tải Full qua GitHub trong T21 hiện tại; không bundle gzip trùng, source biên tập/Python/ZIP/bản duyệt. Hai tên Starter/Full chỉ còn cách chia artifact nguồn, không phải quyền truy cập hoặc trạng thái tải. Nguồn hiện tại `0.1.0-draft.2`, lesson/deck version 2, placement version 1; map giữ ID/version/text/offset/đáp án, IPA/POS/ví dụ. Không sinh lại nội dung; không sửa pack sinh tự động để phù hợp app. Validator báo lỗi schema thay vì tự thay đáp án/nội dung. Chỉ lazy đọc/map catalog local khi cần; không tải mạng hoặc sinh audio khi khởi động/mở Reader. Basic/Full dictionary và model/audio vẫn do T18/T14/T16 sở hữu. Audio tạo sẵn tải sau này chỉ khi có quyết định riêng, không triển khai trong scope này. Backup chỉ chứa snapshot đã học/đã import, không chép catalog bundled hoặc model/cache.

**BR-01b — Duyệt AI và phát âm (quyết định chủ dự án).** Chấp nhận `reviewStatus=ai-reviewed` trong bộ nguồn đã cung cấp, không bắt buộc giáo viên/người thật duyệt để tích hợp. Giữ nguồn, attribution, reviewer AI và giới hạn thực tế; không giả tên người duyệt, pilot hoặc chứng nhận CEFR. Nguồn draft.2 có 152 gợi ý trong bài và 200 mục Deck với IPA en-US dạng rộng, POS, example/exampleTranslation. Map đầy đủ vào trường đã có, không đoán IPA mới; sourceSegmentId chỉ tạo occurrence nếu người dùng xác nhận lưu và range đúng trong Material thật. Deck example không tạo occurrence giả. Giữ notice CMUdict trong thông tin nguồn/giấy phép của app. `license=null` và `releaseEligible=false` của artifact không bị đổi thành giấy phép hoặc phát hành Store đã duyệt; quyền bundle theo chỉ dẫn chủ dự án tách khỏi quyền publish. Với bài/Deck đã học từ version cũ, giữ identity/snapshot và dữ liệu do người dùng chỉnh, không nhân đôi hay tự ghi đè IPA/nghĩa/SRS. Nghe dùng capability T14/T16 thật theo text/câu tiếng Anh, không đưa IPA vào TTS và không sinh audio cả bài khi mount.

**BR-02 — Level người học.** Onboarding sau intro hoặc Settings > Học tập: chọn A1/A2/B1/B2/C1, hoặc “Chưa biết trình độ — Làm bài kiểm tra”, hoặc Bỏ qua. Mặc định level unknown; đề xuất A2 dễ tiếp cận + cho chọn A1, không ghi A2 là kết quả đánh giá. Người dùng được đổi level bất cứ lúc nào; không ép học lại, không khóa bài ngoài level, không ghi đè level đã chọn nếu test chưa hoàn tất. Mục tiêu (giao tiếp/công việc/thi cử/sở thích) optional, reuse field thực tế T19; không yêu cầu khai báo tuổi/tên/email. User level chỉ để gợi ý, không phải entitlement. Giữ mọi dữ liệu cũ, không ép onboarding người nâng cấp.

**Luồng chọn level.** Hiển thị hai CTA ngang hàng về quyền sử dụng: "Làm bài kiểm tra" và "Tự chọn trình độ"; cho user biết test là tùy chọn, không khoá bài học. Biết level thì chọn A1-C1 trong một màn, mỗi level có mô tả ngắn do GStudy tự viết. Chưa biết thì có thể test ngay hoặc để sau. Người dùng cũ có level thì không hỏi lại; có thể vào Settings hoặc Home đổi level/làm lại test. Kho v1.0 cao nhất C1; không hiện C2 như một level có học liệu.

A1: hiểu câu cơ bản; A2: giao tiếp quen thuộc; B1: đọc văn bản thông dụng; B2: hiểu lập luận phức tạp hơn; C1: đọc nội dung dài, khó. Mô tả ngắn do GStudy biên tập, không sao chép mô tả CEFR.

**BR-03 — Placement test offline.** 25 câu gốc có đáp án xác định, 5 câu cho mỗi band A1–C1, trộn từ vựng, ngữ pháp và đọc hiểu, 4 lựa chọn hoặc dạng khách quan tương đương. Câu hỏi tăng độ khó theo band; không hỏi AI, không đánh giá kỹ năng nói/nghe toàn diện, có đồng hồ đếm thời gian đã dùng từ Bắt đầu đến Nộp, không đặt giới hạn phút (ước tính 8–12 phút, không SLA). Mỗi câu 1 điểm; bỏ qua tính 0 nếu người dùng xác nhận nộp. Một câu chỉ có một đáp án đúng; option IDs ổn định, shuffle xác định theo attempt nếu dùng, không chấm theo vị trí. Đáp án không lộ trước nộp. Mỗi band đạt khi >=4/5; chọn band cao nhất có chuỗi đạt liên tiếp từ A1. Nếu A1 chưa đạt, đề xuất A1; nếu kết quả không nhất quán (band cao đạt sau band thấp không đạt), ghi độ tin cậy thấp và đề nghị tự chọn/làm lại; không nâng band tự động. Ví dụ 5,4,4,2,1 → B1; 5,2,5,4,2 → A1 với lưu ý. Đây là bài sàng lọc đọc/từ/ngữ pháp, không phải điểm CEFR chính thức. Kết quả hiện số đúng từng band, level đề xuất, giải thích ngắn và CTA “Học theo level này” hoặc “Tự chọn”. Chỉ persist level chính khi người dùng xác nhận. Lưu attempt khi nộp; chỉ cho tính kết quả khi làm liên tục trong foreground. Trước Bắt đầu placement và quiz phải cảnh báo rõ: rời màn hình bài, chuyển app, mở hệ thống làm app mất active, khóa màn hình hoặc background làm lượt đó không được tính; phải làm lại. App không thể chặn Home/app switch của OS: xử lý AppState mất active bằng vô hiệu session đồng bộ, ghi invalidation local và chặn submit/đổi level/completion từ lượt đó. Back có xác nhận rời và vô hiệu ngay cả khi chưa chọn câu nào; không cho resume draft để lấy điểm sau khi rời/khởi động lại. Giữ đáp án/snapshot bị vô hiệu để giải thích lịch sử; không hiện score/recommendation của lượt vô hiệu. Chống submit hai lần và submit/background race; quiz đã nộp hợp lệ trước khi rời giữ kết quả. Timer monotonic khi làm, lưu elapsedMs số nguyên khi nộp/vô hiệu, không cộng vào T20 hoặc streak. Test lại có thể thay recommendation nhưng không xóa lịch sử học. Không cộng điểm test vào điểm luyện tập T20 hoặc streak giả; thời gian tracking chỉ dùng cơ chế T20 nếu đã hỗ trợ activity phù hợp, nếu không ghi riêng/hoãn, không cộng hai lần.

**Blueprint và chất lượng test.** Mỗi band có 5 item: 2 từ vựng/collocation, 1 ngữ pháp, 2 đọc hiểu. Tiêu chí câu hỏi theo mục tiêu CEFR ở trên, câu hỏi gốc do GStudy biên soạn hoặc từ nguồn có quyền sử dụng cụ thể. Không copy đề Cambridge, British Council, EF SET hay đề thi thương mại. P0 yêu cầu 25 câu được duyệt trước phát hành, không lấy lại passage/câu hỏi từ Starter theo cách lộ đáp án test; version câu hỏi cố định, không sinh ngữ pháp/đáp án runtime. Review độ khó, đáp án và rationaleVi; pilot với người học thực nếu có, ghi nhận sample size và các item mờ hồ. Ngưỡng 4/5 là heuristic P0 chưa chuẩn hóa; không dùng kết quả làm chứng chỉ hay xác nhận trình độ bốn kỹ năng.

**BR-04 — Khám phá và học.** Library có hai scope “Của tôi” (giữ UI hiện hành) và “Khám phá”; Home có card “Bài học dành cho bạn” mở catalog. Catalog filter level (Tất cả, A1–C1) và topic; search title/tag, hiển thị level, số câu/thời lượng đọc ước tính có nhãn, trạng thái chưa học/đang học/hoàn thành dựa trên dữ liệu thật. Một CTA “Bắt đầu” tạo/reuse Material bằng transaction owner F01; giữ catalog ID+version và liên kết với bản người dùng. Bài đang học tiếp tục đúng vị trí. Bản dịch/gợi ý có sẵn chỉ điền vào contract snapshot hợp lệ, không tạo ReviewLog/Assessment giả, không tự lưu từ. Chọn nghĩa và lưu theo F03; đọc hiểu có kết quả khách quan (đúng/tổng, giải thích), lưu local riêng theo catalog attempt, không giả là bài dịch/AI. Luyện nói không AI vẫn nghe mẫu/ghi/phát lại; dịch tự kiểm với đáp án mẫu nếu có (không tự chấm tương đương ngữ nghĩa); nhánh chấm Gemini chỉ khi chủ động và có consent. Kết quả đọc hiểu không được gộp với score dictation/AI T20. Hoàn thành bài khi user xác nhận ở cuối Reader hoặc hoàn thành quiz theo quy tắc thống nhất với T20; không tính khi chỉ mở, không nhân đôi completion trên retry. Dữ liệu bài đã chỉnh sửa thuộc người dùng; quiz/dịch mẫu gắn version gốc, không dùng nhầm sau chỉnh nguồn.

**BR-05 — Bộ từ vựng.** Vocabulary/Khám phá có section “Bộ từ theo chủ đề”. Preview list, số mục sẽ thêm và trùng theo F03/T17; người dùng chọn “Thêm bộ từ” và confirm; dùng batch/transaction và membership Deck T17 thật, reuse sense/card có identity phù hợp, không reset SRS, không tạo occurrence giả. Một lần import/retry không nhân bản; nếu T17 chưa đủ capability thì cho xem bộ từ, chưa bật CTA tạo Deck giả; hoàn thiện integration trước công bố. Học bộ mở Review/T15 theo scope thật. Không auto-import 200 từ ở bootstrap, không tạo 30 Material ở cài mới. Archive/xóa bản đã học không tự restore; user chủ động mở lại catalog, nếu muốn tạo lại xác nhận rõ.

Theo quyết định chủ dự án 06/12/2026: bộ gốc bundled là nguồn chỉ đọc; preview T17 tạo bản cá nhân có thể chọn/chỉnh mục trước xác nhận. Khi đã có bản cá nhân, Khám phá mở đúng bản đã lưu/đổi tên, không tự nhập lại bộ gốc hoặc phục hồi mục người dùng đã bỏ. Bộ cá nhân archive/xóa dẫn tới quản lý bộ, không tự tạo lại. Đổi tên/thêm/bỏ mục reuse Deck T17; chỉnh từ/nghĩa qua F03/WordDetail. Vì VocabularySense được dùng chung giữa các bộ cá nhân, UI phải nêu rõ sửa nghĩa tác động các bộ đang tham chiếu; bỏ membership không xóa VocabularySense/ReviewCard hoặc reset SRS. Cập nhật nguồn app không ghi đè sửa cá nhân. Không bổ sung cơ chế clone sense/SRS riêng cho từng bộ.

**BR-06 — Đề xuất offline.** Một bài tiếp theo trên Home: ưu tiên bài catalog đang học hợp lệ; nếu không, chọn bài chưa hoàn thành theo level đã chọn, chủ đề mục tiêu phù hợp, thứ tự biên tập rồi stable ID. Nếu hết level, gợi ý bài kế hoặc level cao hơn theo ý muốn; không tự đổi level. Level unknown: A2 hoặc bài starter A1, CTA kiểm tra trình độ; có nút đổi level. Không suy luận người dùng kém nói chỉ từ điểm đọc. T20 insight có thể mở đúng entry thực tế; không sửa thuật toán SRS hoặc tái tính score AI. Không dùng LLM offline, embeddings, server recommendation, auto-generated quiz hoặc chatbot trong P0.

## 3. UI/UX

### Bố cục

Dùng Minimal Learning Workspace, theme/typography/tokens hiện có; teal là primary, không gán màu level quá rực, level có chữ không chỉ màu. Giữ 5 tab Today/Library/Vocabulary/Practice/Settings của T20. Không thêm tab riêng cho catalog. Header/back theo route thực; nội dung detail/test ẩn bottom tabs theo convention hiện có.

```text
Home (giữ T20)                  Thư viện > Khám phá
H GStudy                        H Thư viện        [Tìm kiếm]
B Mục tiêu hôm nay              B [Của tôi | Khám phá]
  Tiếp tục học                    Trình độ [A2 v] [Chủ đề v]
  Bài học dành cho bạn            [A2] A day at the market
  [A2 · Everyday routines]          Đời sống · 7 câu · Chưa học
  [Học ngay] [Xem tất cả >]       [A2] ...
  [Kiểm tra trình độ >] nếu cần   Bộ từ theo chủ đề [Xem tất cả >]
  Các khối T20 hiện có            [Travel · 20 mục]
F 5 tabs                        F 5 tabs

Chi tiết bài                    Kiểm tra trình độ
H < Bài học                     H < Xác định trình độ
B [A2] Chủ đề · 7 câu            B Câu 6/25    thanh tiến độ
  Title                           Đề/câu hỏi
  Mô tả tiếng Việt                ( ) phương án A
  Nội dung: đọc · từ · quiz       ( ) phương án B
  Nguồn/giấy phép >               ( ) phương án C
  Tiến độ thật nếu đã học         ( ) phương án D
F [Bắt đầu / Tiếp tục]          F [Trước] [Tiếp theo]

Kết quả xếp lớp                 Bộ từ theo chủ đề
H < Kết quả                     H < Travel
B Đề xuất: B1                   B [A2] 20 mục · 12 mục mới
  5/5 A1 · 4/5 A2 · 4/5 B1        [ticket · vé] ...
  2/5 B2 · 1/5 C1                 Xem nghĩa trước khi thêm
  Ước lượng đọc/từ/ngữ pháp        [Mục đã có: 8]
  [Chọn trình độ khác]           F [Thêm bộ từ]
F [Học theo B1]
```

Màn chọn trình độ (mở từ entry T19 hiện có, không làm lại onboarding):

```text
H < Trình độ của bạn
B Bạn đã biết trình độ tiếng Anh?
  [icon clipboard] Làm bài kiểm tra
    25 câu - 8-12 phút - Offline
  [icon list] Tự chọn trình độ
    A1 / A2 / B1 / B2 / C1
F Để sau
```

Settings > Học tập: dòng Level hiện tại + nguồn tự chọn/test và CTA kiểm tra lại; không hiện score giả. Intro T19 chỉ chèn đường dẫn optional, không bắt buộc làm 25 câu để vào Home. Quiz đọc hiểu dùng UI câu hỏi tương tự nhưng có feedback sau submit, điểm đúng/tổng và giải thích; CTA lưu từ hoặc học tiếp. Dùng list ảo hóa khi cần, row 1–2 dòng title + subtitle, chips/filter theo theme; không banner marketing lớn, gradient lòe loẹt, hình remote bắt buộc. Mỗi màn hình có một CTA chính; fixed footer respect safe area/keyboard/font lớn; test light/dark, 320/390/430dp, screen reader, role/name, focus sau lỗi, không phụ thuộc màu.

### Thao tác

Home CTA mở catalog/detail; filter persist trong session, có reset; back giữ scroll/list selection. Bắt đầu bài show loading ngắn trong lúc transaction; chống double tap và route đúng materialId. Placement chọn đáp án, Trước/Tiếp theo trong bài giữ lựa chọn; rời màn hình bài vô hiệu lượt; chưa trả lời có thể skip với xác nhận cuối, nộp hiện kết quả ngay offline. Xác nhận level chuyển Home/catalog phù hợp; Back/skip không đổi level. Deck import preview count thật, chọn/confirm, commit rồi CTA học. Lịch sử quiz/placement chỉ mở dữ liệu đã lưu, không show câu trả lời người khác. Nguồn/license mở screen/sheet local, link external optional. Không yêu cầu network trong Starter hoặc placement test. Catalog hiện đầy đủ 30 bài và 10 Deck có sẵn offline; Settings mở kho học liệu, không có CTA tải/gỡ Full text.

Reader của bài Catalog có nút **Từ gợi ý** kèm số mục cạnh tiến độ. Sheet cho xem nghĩa và mở từng mục để xem IPA, từ loại, câu gốc, ví dụ và mở editor F03. **Chọn nhiều** cho phép chọn từng mục hoặc chọn tất cả rồi bỏ chọn tùy ý. Nút **Thêm** ở chân sheet xác nhận các nghĩa gợi ý đang hiển thị. Cả hai đường lưu từ sheet chỉ thêm vào Từ vựng và tạo thẻ theo F03, không tạo occurrence, highlight hay ghi chú trong bài. Câu gốc chỉ dùng để tham khảo trong sheet và editor. Chọn chữ trực tiếp trong Reader vẫn dùng luồng đánh dấu và ghi chú F02/F03. Lưu nhóm dùng một transaction F03, bỏ qua và báo số mục trùng nghĩa hoặc đang lưu trữ. Lỗi lưu rollback toàn bộ lượt và giữ lựa chọn để thử lại. Đóng sheet giữ vị trí đọc. Thanh tiến độ có khoảng đệm phía dưới. Bản dịch mẫu và bài đọc hiểu vẫn ở cuối bài.

### Trạng thái

Catalog loading/ready/empty theo bộ lọc/asset invalid; cả hai JSON đã bundled. Asset lỗi báo retry và vẫn giữ Library cá nhân cùng snapshot đã học. Không hiển thị tải/cài/gỡ Full text. Không có level: gợi ý starter; không có bài mới: đề xuất ôn hoặc đổi filter. Placement not started/in progress/confirm submit/result/abandoned/save error; lỗi lưu giữ draft và retry cùng action ID. Bài not started/in progress/completed/archived/deleted; không tự restore. Deck preview/duplicates/saving/success/error; commit lỗi giữ dữ liệu cũ. AI không cấu hình/offline: không show paywall hoặc lỗi cho các luồng local; chỉ nhánh AI tùy chọn báo unavailable và gợi ý tự kiểm. Audio chưa có: nêu rõ lựa chọn tải/giọng khả dụng, không khóa đọc.

## 4. Dữ liệu và tích hợp

Hai artifact JSON text được cung cấp và bundled theo BR-01a, map từ schema trung gian sang schema app. Giữ `catalogVersion`, item version, source/license/attribution thực; kiểm tra counts/IDs/offsets/answers tại boundary. Không có resource registry/descriptor T21 cho bản hiện tại. Stable IDs đồng nhất Starter/Full, merge index theo ID/version không nhân đôi; Full chỉ ưu tiên khi hợp lệ, không đổi snapshot bài đã học. `LessonDefinition`: stable lessonId, version, level, topic IDs, title, descriptionVi, sourceText, segment snapshot/translation keyed by validated offset/version, suggested words, quiz definitions, optional audio asset metadata. `DeckDefinition`: stable deckId, version, title, level/topic, entries, provenance. `PlacementDefinition`: testVersion, band, stable item/option IDs, correctOptionId, rationaleVi; validator reject invalid count/duplicate ID/missing key. Không lưu user ID trong catalog; content và user state tách biệt.

`LearningLevel` map vào LanguageProfile/owner setting hiện có nếu phù hợp: level nullable, source self/placement, updatedAt, placementAttemptId nullable; không đổi target/explanation. `PlacementAttempt`: id, ownerId, languageProfileId, testVersion, startedAt, submittedAt nullable, invalidatedAt nullable, elapsedMs nullable, status derivable từ các timestamp, response item/option IDs, band scores và recommendation khi submitted; immutable snapshot câu/đáp án/giải thích cần cho lịch sử nếu catalog đổi. `CatalogMaterialLink`: owner/profile + lessonId/version → materialId, unique/idempotent theo scope; giữ link bản đã sửa/xóa để quyết định reopen. `CatalogDeckLink`: owner/profile + catalogDeckId → Deck thật, unique theo scope, giữ qua backup/version update; wrapper gọi transaction T17, không tự tạo card/scheduler. `CatalogQuizAttempt`: owner/profile + lessonId/version, actionId, answers, submittedAt, elapsedMs, invalidatedAt nullable, score đúng/tổng, snapshot; nếu muốn dùng PracticeAttempt phải giữ type/metric riêng và schema đúng, không tạo thêm Assessment giả. Completion state derivable từ link/progress hoặc marker event idempotent theo source thực. Deck import dùng mapping T17 nếu có; không hard FK từ user data sang bundled asset. Index owner/profile/lessonId/version, test attempts submittedAt; chỉ tạo bảng/cột cần thật.

Backup F08 bao gồm level, placement/quiz attempts, link/completion cần để giữ lịch sử và Material/Deck thật; không chứa Starter catalog, Full pack, audio tải lại được, model/cache. Restore backup cũ thiếu trường dùng unknown/null, không reset progress; catalog version cũ vẫn mở snapshot học, không overwrite bài đã học. Additive migration registry thật, không cấp số trước audit source. Không có account/backend. T20 đọc activity thật qua contract hiện hành, không backfill thời lượng/score giả. T19 giữ intro/sample, chỉ nối level/catalog optional; không thay source sample đang được người dùng học. T17/T18 integration theo capability, không tạo hard dependency vào Full Dictionary/Gemini.

## 5. Thiết kế kỹ thuật

### Component và state

Tách catalog read repository nhỏ (manifest/list/get), resolve Starter/Full theo installed version; không có download job/registry học liệu ở phiên bản bundle toàn bộ; use case materialize lesson dùng F01, placement scorer thuần, next-lesson selector thuần, use case quiz submit và deck import reuse. UI: screen-local catalog filter/card, detail, placement question/footer/result, deck preview; ViewModel quản lý draft, query và action guard, không SQL trong component. Reuse shared Card/Search/SegmentedControl/Sheet, Reader/Vocabulary/Review thực, không duplicate editor hoặc scheduler. Dùng scope bất biến owner/profile cho mutation, ignore stale khi route/restore đổi. Không thêm package AI/LLM hoặc dependency chưa duyệt. Locale vi/en nếu hiện có; nội dung tiếng Anh giữ nguyên, lời giải vi theo dữ liệu.

### Lifecycle và chất lượng

Build/validate catalog một lần ngoài app: kiểm tra IDs/version, schema, level/topic, giới hạn F01 UTF-16, đáp án đúng duy nhất, offset/translation source, nguồn/attribution, không markup thực thi, không lỗi dữ liệu/PII, 30 bài và 10 bộ theo mục tiêu; biên tập đọc toàn bộ bài/test/deck trước release. Build fixture không phải content production. Đề xuất mục tiêu Starter text/test/deck <=1 MiB chưa nén, không cắt nội dung đúng chỉ để đạt số; Full text/deck mục tiêu tải <=5 MiB, trần an toàn 10 MiB nén/30 MiB giải nén cho content JSON, audio tách riêng có descriptor/cap riêng đo thực tế trước phát hành. Đây là ngân sách đề xuất, không phải số đo. Đo AAB/IPA download size thực trên Store/build và installed size riêng; không suy ra từ gzip. Không load cả pack vào RAM nếu không cần; parse bounded ngoài UI critical path, lazy detail/index theo adapter thật. Không load mọi bài/test/ảnh ở boot, chỉ catalog index nhẹ khi cần, lazy detail, FlatList/pagination theo thực tế. Tận dụng query hiện hành, không scan user DB nhiều lần; Home chỉ lấy một recommendation. Chạy typecheck/lint và flow test cùng code; kiểm tra app cold start/Reader scroll, memory và offline trên iOS/Android release. Mục tiêu không tăng p95 startup >10% so baseline cùng thiết bị/workload; đo nếu môi trường cho phép, không bịa số. Không thu thập lịch sử học ngoài thiết bị. Gemini chỉ optional qua T05 consent, không có key vẫn hoàn thành first lesson + placement + quiz + flashcard.

## 6. Kế hoạch triển khai

| Task | Nội dung | Dependency | AC |
|---|---|---|---|
| T21.01 | Catalog schema/validator, fixture, biên soạn và kiểm định nội dung song song | none | AC-01 |
| T21.02 | Level setting và placement offline, UI/test/result | none | AC-02 |
| T21.03 | Catalog UI, materialize, quiz và tiếp tục Reader | T21.01 | AC-03, AC-04 |
| T21.04 | Bộ từ, tích hợp Deck/Review và Home/onboarding recommendation | T21.01,T21.02,T21.03 | AC-04, AC-05 |
| T21.05 | Backup/migration regression, kiểm định content thật, offline/native và release scope | T21.04,T21.06 | AC-01, AC-06 |
| T21.06 | Map hai artifact nguồn, bundle toàn bộ text/placement/IPA và notice, không tạo downloader | T21.01 | AC-07 |

## 7. Nghiệm thu và kiểm thử

- AC-01 — Catalog phát hành đúng số thật, nguồn hợp lệ, nội dung tự biên soạn/được phép và đã duyệt; schema/offset/quiz/deck đúng. Kiểm thử: validator fixture xấu (ID trùng, answer sai, thiếu attribution, text quá dài), báo count/bytes thực và biên bản kiểm định từng mục; không đưa asset không đủ quyền vào release.
- AC-02 — Hai luồng làm test / tự chọn level đều độc lập, có thể bỏ qua; placement offline chấm đúng, không nhận định CEFR chính thức. Kiểm thử: unknown/self-select, 25 câu đúng/sai/bỏ qua, pass theo band liên tiếp, kết quả bất nhất, Back/background/inactive/khóa màn hình/kill-relaunch làm vô hiệu, timer start/stop, submit/background race, submit trùng, đổi level sau xác nhận; upgrade giữ dữ liệu cũ.
- AC-03 — Cài mới offline không Gemini → khám phá catalog bundled → bắt đầu → Reader → chọn/lưu từ → Review thật → quiz đúng/tổng. Kiểm thử: no network/no key, Basic nếu có/manual nghĩa mẫu, retry transaction, đúng material/version và source, không phát sinh log/occurrence giả, no audio fallback rõ.
- AC-04 — Mở lại/đổi catalog version không nhân đôi, không ghi đè bản người dùng, giữ kết quả quiz và lịch sử; đề xuất đúng level/topic/progress, không auto đổi level. Kiểm thử: duplicate tap, archived/deleted, sửa nguồn, hết bài, unknown, đổi mục tiêu, không match, restore cũ; quiz score riêng khỏi AI/Dictation.
- AC-05 — Import bộ từ với preview thật, giữ identity và scheduler. Kiểm thử: 20 mục có trùng, nhiều sense, rollback, retry, archive, học Deck offline; không gọi AI hoặc tạo card trùng, fallback khi capability chưa có. T20/Home giữ navigation và thống kê hiện hành.
- AC-06 — Backup round-trip và release QA an toàn. Kiểm thử: fixture trước/sau migration, level/quiz/placement/completion, không đưa catalog/model/pack tải lại được vào backup, old backup defaults, light/dark/font/a11y, iOS/Android thật và cold start/list performance; Gemini không key không chặn, không giả thời lượng hoặc số liệu. Thiếu native QA ghi NOT RUN, không thay bằng fixture.

- AC-07 — Cả 30 bài, 10 Deck, 25 placement và 352 IPA/POS/ví dụ có sẵn offline từ hai JSON được cung cấp. Kiểm thử: map giữ ID/version/text/offset/answer IDs và metadata phát âm; không copy gzip/source/Python/ZIP vào bundle, không gọi mạng/inference khi mở catalog/Reader, notices CMUdict có thể xem, version cập nhật không nhân đôi bản học/Deck hoặc ghi đè dữ liệu người dùng. Bỏ toàn bộ nghiệm thu tải/cài/gỡ Full text của v0.1.2 theo quyết định bundle toàn bộ.

## 8. Quyết định và giới hạn

**Delta v0.1.4 (chỉ dẫn chủ dự án 06/12/2026):** dùng nguyên `resources/learning-content/` bản mới nhất; bundle toàn bộ 30 bài/10 Deck/25 placement, chấp nhận review AI, map đủ IPA/POS/ví dụ draft.2. Thay BR-01a và AC-07 về tải Full; không làm lại T00–T20. Chủ dự án yêu cầu sửa UI cả intro T19 và chọn level/bắt đầu placement: giữ persistence/navigation, trình bày hero/ba bước/CTA cố định, level radio rows, intro và cảnh báo test riêng, đồng hồ cố định, lựa chọn/feedback theo theme hiện có.

**Delta v0.1.3 (chỉ dẫn chủ dự án 06/12/2026):** thêm elapsed timer cho placement/quiz và vô hiệu lượt khi rời bài/app mất active; thay yêu cầu resume draft của v0.1.2. Không đặt thời gian tối đa khi chưa có quyết định riêng. Các phạm vi còn lại của v0.1.2 giữ nguyên.

T21 mới thay vị trí T21 entitlement trước đây (chuyển T22, không tạo hai owner). Scope hiện tại là catalog bundled đầy đủ 30 bài + 10 bộ và placement 25 câu từ resources, gợi ý offline đơn giản; các giới hạn QA/phát hành được ghi riêng trong status. Không làm course engine, CMS, multi-language, AI model offline, backend hoặc thu phí. Gemini là option cho người hiểu API key, không bắt buộc ở bất kỳ luồng P0 nào. T22 identity độc lập; T23 reminder P1 không chặn phát hành. Đọc source thật, tự quyết chi tiết kỹ thuật nhỏ, dùng Rules Lite, không dừng để audit/báo cáo giữa subtask. Rollback disable catalog/quiz entry nếu cần, không xóa material, Deck, level hoặc lịch sử đã lưu. Không hứa audio/AI/level chính thức ngoài capability đã kiểm chứng. Artifact nguồn hiện đã có tại resources theo BR-01a/01b; app integration/native/release QA là gate riêng trong status. Không tự publish/commit/push hoặc tự ghi release approval.

**Delta v0.1.5 (chủ dự án xác nhận 06/12/2026):** giữ bộ nguồn chỉ đọc, cho chỉnh bản cá nhân bằng editor và Deck hiện có; Khám phá ưu tiên mở bản cá nhân thay vì reimport. Nêu rõ phạm vi sense dùng chung và bảo toàn membership removal/SRS. Chỉnh vùng cuộn Import/Khám phá theo UI_UX, không đổi parser hoặc nghiệp vụ nhập.

**Delta v0.1.6 (yêu cầu chủ dự án 07/12/2026):** chuyển phần từ gợi ý của Reader vào sheet và thêm thao tác chọn nhiều/chọn tất cả để lưu một lần. Giữ phạm vi nguồn, identity, lịch ôn và schema F03 hiện có.

**Delta v0.1.7 (yêu cầu chủ dự án 07/12/2026):** lưu từ sheet **Từ gợi ý** chỉ thêm vào sổ Từ vựng. Đánh dấu trong bài là thao tác riêng khi người dùng chọn chữ trong Reader. Giữ nguyên ghi chú và occurrence đã tồn tại.
