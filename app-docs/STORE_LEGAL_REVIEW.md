# Hồ sơ pháp lý trước phát hành GStudy

Cập nhật: **08/12/2026**. Phạm vi: điều khoản, chính sách quyền riêng tư và thông báo bản quyền cho bản app đang tích hợp. Đây là hồ sơ chuẩn bị; không phải phê duyệt pháp lý, nghiệm thu Release hoặc bảo đảm Store chấp thuận.

## Nội dung đã chuẩn bị

- Nội dung Việt/Anh nằm tại `src/presentation/screens/settings/components/app-information/documents.json`; ngày phiên bản không đồng nghĩa đã phát hành công khai. App hiển thị bản Việt và đọc được khi không có mạng.
- Ba trang tĩnh [quyền riêng tư](store/privacy.html), [điều khoản](store/terms.html), [bản quyền](store/copyright.html) sinh từ nội dung app và các thông báo gốc. Không có JavaScript, analytics hoặc tài nguyên từ xa trong HTML.
- Giới thiệu có mục **Bản quyền và giấy phép**, tìm theo tên và mở nguyên văn từng thông báo ngoại tuyến. Không áp điều khoản sở hữu của GStudy lên mã nguồn mở, mô hình, từ điển hoặc nội dung người dùng.
- Email **GTop.06368@gmail.com** đã được chủ dự án xác nhận. Tên dùng trong app là **GStudy**. Không tự tạo danh tính pháp lý hay đưa địa chỉ nhà vào app. Thông tin nhà phát triển cần khớp tài khoản Store khi nộp; nghĩa vụ định danh/liên hệ cụ thể còn phụ thuộc thị trường và tư cách bên phát hành. Không coi thiếu địa chỉ nhà là lý do dừng việc soạn nội dung.
- Đã công bố lên GitHub Pages của `ToiNguyen321/g-study-assets`, nhánh `main`, commit `72de4cb6a84eaf089f85a3130a296bd8bcc6534d` theo yêu cầu chủ dự án ngày 08/12/2026. `publisher.json` đã nối [privacyUrl](https://toinguyen321.github.io/g-study-assets/legal/privacy.html) và [termsUrl](https://toinguyen321.github.io/g-study-assets/legal/terms.html). Ba trang và ZIP nguồn đều HTTP 200, SHA-256 khớp bản local. Nội dung trong app tiếp tục đọc offline; thêm nút mở bản công khai. GitHub Pages là đơn vị lưu trữ; kết nối chịu chính sách của GitHub như mô tả trong tài liệu.

## Dữ liệu thực tế và khai báo Store

| Luồng | Xử lý hiện tại | Khi hoàn thiện App Privacy |
|---|---|---|
| Nội dung học, từ, ghi chú, câu trả lời, tiến độ | Hồ sơ và DB cục bộ; không đăng nhập/backend/cloud sync GStudy | Không suy diễn rằng dữ liệu rời thiết bị chỉ vì app lưu nó. Đối chiếu bản Release và tệp sao lưu. |
| Bản ghi và chấm phát âm | Xin micro khi ghi; inference bản ghi/câu mẫu trên thiết bị khi tính năng khả dụng | Không khai gửi âm thanh để chấm online. Email/backup do người dùng gửi có vòng đời riêng. |
| Dịch AI ngoại tuyến | ML Kit xử lý input/output trên thiết bị; model dùng lại sau tải; tải có lựa chọn Wi-Fi/dữ liệu di động | SDK vẫn có kết nối tài nguyên và số liệu kỹ thuật. Không dùng nhãn “không thu thập dữ liệu” chỉ dựa vào xử lý văn bản cục bộ. |
| Số liệu SDK ML Kit | Tài liệu Google liệt kê thiết bị/app, định danh cài đặt, sự kiện/cấu hình API, lỗi/hiệu năng, ngôn ngữ nguồn/đích | Đối chiếu phiên bản Pods đã khóa với tài liệu tương ứng, merged privacy manifests và khai báo diagnostics/product interaction/device identifiers thực tế. Không tự đánh dấu linked/tracking theo suy đoán. |
| Tải từ điển, model, audio | Kết nối GitHub/Hugging Face/Google/upstream; máy chủ nhận dữ liệu kết nối | Đối chiếu máy chủ thật và chính sách của bên nhận. Không hứa máy chủ không lưu IP. |
| Hỗ trợ | Người dùng chủ động gửi email/nội dung/tệp tới Gmail | Chỉ yêu cầu dữ liệu cần thiết; tiếp nhận quyền truy cập/xóa theo luật; không yêu cầu gửi toàn bộ DB hoặc bản ghi để dùng app. |
| Sao lưu, màn hình khóa, widget | Export/share do người dùng chọn; nội dung có thể hiện trên màn hình hệ thống nếu bật | Có thông tin rủi ro và quyền hệ thống. Không hứa xóa app sẽ xóa cả backup/iCloud/email. |

`ios/GStudy/PrivacyInfo.xcprivacy` đang khai báo tracking false và dữ liệu thu thập của app rỗng. Manifest này **không thay thế** việc kiểm tra SDK và App Privacy của bản phát hành. Không thay signing, capability hay tự gửi tờ khai Store trong tác vụ này.

## Quyền phân phối cần chốt

| Thành phần | Bằng chứng đã giữ | Việc còn lại trước public app |
|---|---|---|
| Thư viện JS/native | Inventory từ source map Metro production iOS, dependency trực tiếp, Pod acknowledgements, nguyên văn license/NOTICE; năm thư viện thiếu file npm lấy declaration/license từ tag upstream | Đối chiếu binary/archive cuối cùng; nếu phát hành Android, rà thêm thành phần native/transitive Android. Inventory không tự chứng minh mọi thư viện trong binary đã được rà pháp lý. |
| Google ML Kit và nhận diện Translate | Điều khoản Google, official badge giữ tỷ lệ/màu, disclaimer dịch máy và đường dẫn nhà cung cấp | Giữ attribution cạnh kết quả/nhãn thao tác theo nội dung đã duyệt; kiểm tra bản Release thực tế. |
| Pronunciation EN v1.0.0 | LICENSE/NOTICE đúng gói đã phát hành, ZIPA CC BY 4.0; CMUdict; Panphon; Apache; bảo toàn nghĩa vụ CC BY-SA bổ sung cho shared stress head | Câu hỏi phân loại upstream vẫn được ghi trong `scripts/pronunciation/license-evidence.json`; không tự tuyên bố upstream đã giải quyết. Gate chất lượng T26 riêng vẫn áp dụng. |
| Kitten TTS 0.8 | Bốn model card upstream ghi Apache-2.0; thư viện `@kittentts/react-native` 1.2.0 Apache-2.0 | Model card không bao phủ mọi dependency. Đối chiếu chính tài nguyên được chọn trong release và chuỗi dưới đây. |
| **Dữ liệu phát âm eSpeak NG** | `CEPhonemizer.js` tải `en_rules` và `en_list` từ revision `59eb19938f12e30881c81d86ce4a7de25414c9f4`. Header `en_rules` ghi GPL-3.0-or-later; giữ attribution, GPL đầy đủ và đường dẫn source | **Chưa chốt nghĩa vụ phân phối/corresponding source và tương thích cách đóng gói app.** Không coi Apache của KittenTTS là giấy phép cho dữ liệu eSpeak. Không tự đổi engine hoặc giấy phép app để vượt mục này. |
| **Từ điển Basic/Full** | Giữ LICENSE/ATTRIBUTION upstream tại revision `68a5594836e6df8a3fab6eae5efda870ec8044f1`, ghi công Skypedia/MinhQND/Wiktionary và chuyển đổi GStudy | Descriptor/source-lock vẫn ghi distribution review pending. Upstream nêu OVDP GPLv2 dùng làm nguồn đối chiếu, nguồn hỗn hợp và yêu cầu review nguồn gốc. Chưa đủ căn cứ tự xóa nhãn pending bằng một tuyên bố CC BY-SA chung. Không cần chạy lại downloader Full chỉ vì sửa pháp lý. |
| Học liệu và audio biên soạn | Tài nguyên T21 có trạng thái biên tập/duyệt riêng | Chỉ đưa học liệu có quyền phân phối và đã duyệt vào bản public; quyền của nội dung người dùng nhập không cấp quyền phân phối cho GStudy. |

Các văn bản gốc và hash nằm ở `app-docs/store/license-sources/`; payload ngoại tuyến ở `src/assets/legal/`. Header GPL của eSpeak đã được đọc từ đúng revision; không suy ra toàn app tự động chịu GPL chỉ từ tên thư viện. Cần đánh giá chuỗi đóng gói/phân phối cụ thể để quyết định hợp lệ.

## Người học chưa thành niên

Chủ dự án đã xác nhận có người học dưới 16 tuổi. Chính sách không tự đổi thành app 18+ và không tuyên bố đã có cơ chế đồng ý của phụ huynh nếu source chưa triển khai. Cần đối chiếu quyền, căn cứ xử lý, cơ chế đại diện/đồng ý thích hợp, giới hạn hiển thị riêng tư, tuổi khai báo Store và thị trường trước phát hành. Không tự chọn Kids Category hoặc khai dữ liệu trẻ em để vượt review. Nội dung trên thiết bị không loại bỏ nghĩa vụ với số liệu SDK, hỗ trợ và dữ liệu được chia sẻ ra ngoài.

## Công bố và kiểm tra cuối

1. Chốt quyền phân phối còn mở, phạm vi tuổi/thị trường và thông tin nhà phát triển tương ứng. Với EU, nếu được xác định là trader, Apple yêu cầu thông tin liên hệ công khai; địa chỉ liên hệ hoặc hộp thư được Apple chấp nhận không mặc nhiên phải là địa chỉ nhà.
2. Duyệt và công bố ba HTML lên hosting HTTPS thật; xác nhận bên lưu trữ và hành vi nhật ký. Cập nhật URL thật vào `publisher.json`, sinh lại HTML và kiểm tra mở từ app. Việc chuẩn bị file không cấp quyền tự publish/push.
3. Đối chiếu ngày phiên bản, privacy manifests, App Privacy, age rating, third-party notices và binary Release cuối. Dùng Standard EULA của Apple trừ khi một custom EULA hợp lệ được chủ dự án quyết định riêng.
4. Chạy các gate phát hành/T13 sau khi tích hợp và sửa lỗi hoàn tất theo yêu cầu chủ dự án. Bộ nội dung pháp lý không thay thế gate T24–T28.

## Cách cập nhật

- Sinh trang: `python3 scripts/legal-documents.py`; phát hiện bản HTML lệch: `python3 scripts/legal-documents.py --check`.
- Test: `python3 scripts/legal-documents.test.py`; Jest mục tiêu tại Settings.
- Khi đổi dependency/model: tạo source map Metro production iOS rồi chạy `python3 scripts/refresh-legal-notices.py --bundle-map /path/to/main.jsbundle.map`, rà inventory và nguồn, format JSON, sinh lại HTML. Script chỉ đọc dependencies/Pods; không vá các thư mục generated.
- `inventory.json` ghi hash lockfile và nguồn phạm vi kiểm kê. Không coi dòng “0 missing texts” là phê duyệt quyền phân phối.

## Nguồn đối chiếu

- [Apple App Review Guidelines, privacy và IP](https://developer.apple.com/app-store/review/guidelines/), [App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/), [Apple Standard EULA](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/), [EU trader contact requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/).
- [ML Kit terms](https://developers.google.com/ml-kit/terms), [ML Kit iOS data disclosure](https://developers.google.com/ml-kit/ios-data-disclosure), [Translate attribution](https://docs.cloud.google.com/translate/attribution), [Google privacy policy](https://policies.google.com/privacy).
- [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160), [Nghị định 356/2025/NĐ-CP](https://chinhphu.vn/?docid=216387&pageid=27160). Không chèn thời hạn hoặc bảo đảm tuân thủ không có căn cứ vào điều khoản.
- [eSpeak pinned GPL](https://github.com/espeak-ng/espeak-ng/blob/59eb19938f12e30881c81d86ce4a7de25414c9f4/COPYING), [Skypedia pinned LICENSE](https://github.com/skypediacode/english-vietnamese-dictionary/blob/68a5594836e6df8a3fab6eae5efda870ec8044f1/LICENSE), [KittenML model cards](https://huggingface.co/KittenML).
