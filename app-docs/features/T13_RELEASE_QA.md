<!-- legacy-spec: {"featureId":"T13","ownerTasks":["T13"]} -->
# T13 — Nghiệm thu phát hành và regression

**Task:** T13 · **Phụ thuộc:** T12 và T24–T28 · **Sở hữu:** regression xuyên tính năng và báo cáo release; chạy thêm AC của extension đã triển khai khi nghiệm thu bản mới.

## Nghiệm thu xuyên suốt

Bắt đầu T13 sau khi hoàn tất T24 → T25 → T26 → T27 → T28. Giữ các gate offline trên thiết bị, chất lượng model và tương thích của từng đặc tả. Nghiệm thu bản public kiểm tra việc loại đường thực thi Gemini theo T24 AC-02.

Dùng test runner và script hiện có; không thêm framework thứ hai nếu không có lý do. Unit test: offset chia câu (từ lặp, Unicode, dấu câu), chuẩn hóa, lịch ôn với clock inject, edit distance chính tả, validate AI/cache key, xung đột version và manifest backup. Integration test với DB/file store tạm: rollback transaction, migration từ fixture cũ, lưu graph từ vựng, submit/retry attempt, ôn nguyên tử, cache thiếu file, restore lỗi. Dùng fake AI/native media adapter để test xác định; CI không bắt buộc API trả phí. Smoke test native riêng Android/iOS được base hỗ trợ: quyền mic từ chối/cho phép, gián đoạn audio, background, tốc độ, ghi/phát đồng thời, export/import file. Không bịa kết quả test thiết bị.

## Kịch bản phát hành
| ID | Kịch bản | Tiêu chí feature |
|---|---|---|
| E01 | Dán → đọc → lưu cụm → ôn → khởi động lại | F01-A1, F02-A1/A2/A3, F03-A1/A2, F07-A1/A3 |
| E02 | Sửa nguồn, giữ ghi chú/audio/lịch sử cũ | F01-A3, F02-A5, F04-A5, F07-A5 |
| E03 | AI dịch timeout, retry cùng attempt | F04-A2/A3 |
| E04 | Tạo audio, nghe cache offline, chép chính tả | F05-A1/A3/A4 |
| E05 | Ghi/phát lại, AI lỗi, retry; quyền | F06-A1–A5 |
| E06 | Archive từ, restore, đánh giá một lần, lưu lỗi hai lần | F03-A4, F07-A2/A4 |
| E07 | Export/restore, rollback backup hỏng | F08-A2/A3/A4 |
| E08 | Khởi động offline, chức năng local dùng được, không lộ secret | Các tiêu chí local F01–F08 |

E09–E11 cho bản có T14/T15: dùng AC của [T14](T14_OFFLINE_TTS.md), [T15](T15_FLASHCARDS.md) và round-trip DB/backup trước/sau migration, rollback giữ cả byte media live. Không coi test mock là native pass; cần thiết bị/nền tảng được tuyên bố hỗ trợ và Gemini thật nếu scope có yêu cầu. Tách blocker và waiver.


## Delta version và tối ưu Android Release

- Native marketing version là `1.0.0` trên Android và iOS app/widget; Android tăng `versionCode` từ 1 lên 2 vì mã 1 đã upload Play, iOS giữ build 1. Không thay thuật toán update/minSupportedBuild.
- Release Android bật R8 và resource shrinking với default optimize rules, giữ entry JNI/reflection cần thiết. Debug giữ khả năng phát triển; không đổi SDK, ABI hỗ trợ, signing hay dependency version.
- Loại dependency chỉ phục vụ test (Mockito/JUnit và Byte Buddy/Objenesis/Hamcrest kéo theo) khỏi compile/runtime classpath Release; không sửa trực tiếp node_modules. APK cài trực tiếp tách theo ABI, AAB vẫn chứa đủ ABI để Play phân phối.
- Giữ thư viện tính năng AI/TTS/dịch, từ điển Basic và license; giữ native debug symbols phục vụ crash diagnostics.
- AC-R01: metadata APK/AAB là versionName 1.0.0/code 2; cấu hình iOS app/widget cùng marketing version.
- AC-R02: Release build thành công, có mapping/R8 metadata; classpath và DEX không chứa nhóm test bị loại; APK chỉ mang ABI tương ứng; đo DEX/artifact trước/sau, không suy diễn dung lượng tải Play từ kích thước AAB.
- Build riêng bằng `./gradlew :app:bundleRelease` cho AAB và `./gradlew :app:assembleRelease -PgstudySplitApks=true` cho APK (cùng SDK/JDK/signing đã cấu hình). Không chạy bundle với flag split: AGP issue 402800800 khi resource shrinking tạo nhiều output. Flag mặc định false để giữ Debug và pipeline AAB bình thường.
- AC-R03: bản tối ưu khởi động/relaunch và thực hiện smoke native trên hồ sơ QA riêng; mở bài mẫu/Reader và màn tài nguyên dịch để khởi tạo cả native module lazy (Home thành công chưa đủ), kiểm tra media/DB, update version và các boundary AI/JNI khả thi. Ghi riêng giới hạn model/máy thật/iOS và các gate chưa chạy, không xem build thành công là nghiệm thu toàn bộ T13.

## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.

### Delta Android 1.0.1 (12/12/2026)

Theo yêu cầu chủ dự án, bản Android tiếp theo dùng `versionName=1.0.1`, `versionCode=4` để nâng cấp từ 1.0.0/build 3; thay giá trị metadata Android tại AC-R01 cho bản này. iOS app/widget giữ version hiện có. Build AAB và APK Release theo lệnh/cấu hình ở trên, giữ signing, R8 và các ABI đã hỗ trợ. Catalog phát âm bundled dùng GitHub Release của `ToiNguyen321/g-study-assets`; giữ nguyên Release/link cũ ở `ToiNguyen321/g-study` cho app đã phát hành. Chỉ build artifact local và commit source; không bao gồm cài thiết bị, push source hoặc upload binary lên Store.

## Delta Google Play Store Assets (10/12/2026)

Theo yêu cầu chủ dự án: tạo bộ marketing tại `store-assets/google-play/`, dùng hướng mẫu 3 (teal/mint, sách mở + sóng âm, minh họa học tập). Phạm vi chỉ asset/scripts/fixture QA và tài liệu; không đổi UI, theme, logic hoặc tài nguyên launcher đang dùng trong app.

- AC-S01: logo SVG chỉnh sửa được; icon 512×512; feature graphic 1024×500; sáu ảnh tính năng 1080×1920 với nội dung Việt/Anh.
- AC-S02: screenshot lấy từ app Android thật trên package/emulator QA riêng, dữ liệu mẫu đúng schema, có source PNG/XML/hash; không vẽ lại UI hoặc quảng bá Gemini/chất lượng chấm phát âm chưa đạt gate.
- AC-S03: script seed/capture/render/validate, copy tập trung, tách source với exports; render lại từ ảnh gốc không cần đổi app/dependency. Kiểm tra kích thước, màu PNG, checksum, font/chữ/clip và tính nhất quán.
- AC-S04: ngoại tuyến có điều kiện tải trước tài nguyên; không hứa mọi tính năng dùng offline ngay từ cài mới. Ghi riêng gate release/licensing/quality còn tồn tại của feature, không dùng asset làm release approval. Không upload hoặc phát hành.

### Store Assets Redesign V2 — review trước adoption (10/12/2026)

- AC-SV2-01: V2 nằm riêng tại `store-assets/google-play/v2/`, bảo toàn toàn bộ V1 bằng hash; không đổi app UI/theme/logic hoặc native icon.
- AC-SV2-02: 3 concept SVG độc lập A (G/sóng âm âm bản), B (sách–nhịp âm hợp nhất), C (G/trang gấp/tiến bộ); preview 24/32/48/64/128/512 và circle/squircle/rounded-square. Không gradient/3D/bóng đen/bong bóng chồng sách hoặc chữ dưới icon.
- AC-SV2-03: 3 banner Brand First/Product First/Premium Minimal 1024×500 RGB cho Việt/Anh, bỏ nhân vật trung tâm; logo/brand/message trong vùng review an toàn, có preview thu nhỏ.
- AC-SV2-04: 7 ảnh 1080×1920 RGB theo Reader → Ngữ cảnh → Flashcard → Nghe → Nói → Offline → Tiến độ; giữ headline Reader/Flashcard V1, dùng UI Android thật và crop liên tục có metadata, không dựng lại control. Chỉ quảng bá capability hiện có; source/script local tái tạo đủ bộ.
- AC-SV2-05: contact sheet 3 icon/3 banner/toàn bộ ảnh và review 6 tiêu chí, ghi nhận phân biệt English/HSK/GTop theo ngữ cảnh chủ dự án. Các lựa chọn là proposal; không tự chọn/tích hợp/phát hành logo trước khi chủ dự án duyệt.

### Bản giao Android đã chốt và dọn các bản thử (10/12/2026)

Theo yêu cầu mới của chủ dự án, gỡ yêu cầu bảo lưu các thư mục V1/V2 dùng để review sau khi đã chọn icon; xóa các concept/preview/export dư. Cấu trúc giao cuối là `store-assets/google-play/icon/` (1 icon), `vi/` và `en/` (mỗi folder 1 banner + 7 screenshot). Dùng đúng raster icon 1024px chủ dự án gửi, chỉ resize/chuyển PNG 512px; đồng bộ lên banner. Source tái tạo/SVG construction companion/template/raw captures cần thiết được gom vào `tools/store-assets-source.zip`, không để folder tool/source trong bộ ảnh giao hoặc `scripts`. Archive có README khôi phục về `scripts/store-assets/` và lệnh render. Không thay app native icon/UI/theme/logic, không upload/phát hành trong task này.


### Đồng bộ icon native theo yêu cầu chủ dự án (10/12/2026)

Delta này cho phép tích hợp ảnh G + badge EN đã chốt vào app Android/iOS, thay phạm vi chỉ giao Store ở mục trước. Android giữ tên resource launcher/round trên 5 density, iOS giữ AppIcon và BrandLogo (native launch screen). Dùng master JPEG 1024px trong archive, resize trực tiếp; iOS PNG RGB8 không alpha. Notification Android giữ resource `ic_stat_gstudy` nhưng chuyển sang G + sparkle đơn sắc, không dùng badge EN nhỏ trong status bar. Android 12+ inset artwork 18% trong drawable splash riêng để G và EN nằm trong vùng mask; không đổi thời gian splash, layout, theme chung, tên app, bundle ID hoặc logic. Không thay icon chức năng đọc/sách trong app/widget.

AC: asset đúng master và kích thước; round icon alpha anti-alias, iOS opaque; các caller manifest/storyboard/reminder còn đúng; aapt2 compile resources và actool catalog nếu môi trường cho phép; ghi rõ kiểm chứng runtime chưa chạy. Script `native_icons.py` trong archive nguồn tái tạo 12 PNG native trên macOS sau khi restore; XML native là source trực tiếp trong repo.
