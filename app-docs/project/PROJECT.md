# Project context — GStudy

## Mục tiêu và giới hạn
Một người học, ban đầu học tiếng Anh với giải thích tiếng Việt. App mobile đã có base React Native CLI + TypeScript. Lấy nội dung làm trung tâm, local-first, AI hỗ trợ. Không có subscription, tài khoản, cloud sync, khóa học, mạng xã hội, import URL/PDF/video hoặc hội thoại thời gian thực. Baseline luyện nói giữ phản hồi định tính. Chấm âm vị offline theo câu mẫu chỉ kích hoạt theo điều kiện chất lượng và khả năng thiết bị của [T26](../features/T26_PRONUNCIATION_ASSESSMENT.md) và [T27](../features/T27_PRONUNCIATION_PRACTICE.md). Ban đầu UI chỉ hỗ trợ học tiếng Anh nhưng lưu mã ngôn ngữ và tránh tên trường riêng cho tiếng Anh. Không kiếm tiền trong MVP1.

## Luồng thành công xuyên suốt
Khởi động tạo hồ sơ local và hồ sơ học tiếng Anh không cần đăng nhập. Dán văn bản → đọc → chọn cụm từ → lưu từ kèm ngữ cảnh → nghe audio câu → chép chính tả → ghi âm nhắc lại/shadowing → tùy chọn nhận phản hồi → ôn từ → đóng/mở lại app vẫn còn dữ liệu. Backup và restore bảo toàn nội dung, lịch sử và media. AI lỗi hoặc offline không cản trở đọc, sửa, ôn và nghe audio đã cache.

## Quyết định mặc định
Tên dưới icon/nhãn hệ điều hành Android và iOS: **GStudy EN**, rút gọn để tránh launcher cắt tên. Tên đầy đủ trong giao diện và nội dung sản phẩm/pháp lý: **GStudy English**. Định danh Android applicationId/iOS bundle ID: `com.danik.gstudy.en`; widget ID `com.danik.gstudy.en.GStudyWidgetExtension`, App Group `group.com.danik.gstudy.en`. Giữ tên module kỹ thuật GStudy; biểu tượng G trắng + badge EN trên nền teal theo ảnh đã chốt dùng chung cho app icon và splash. Master raster 1024px nằm trong `tools/store-assets-source.zip` (`scripts/store-assets/source/app-icon.jpg`); Google Play dùng bản PNG 512px tại `store-assets/google-play/icon/app-icon.png`. Notification Android dùng silhouette G đơn sắc theo quy tắc status bar.

Locale en-US, giải thích vi; người dùng chọn voice/locale được hỗ trợ. UI tiếng Việt, định danh code tiếng Anh. ID hồ sơ local ổn định; chưa liên kết tài khoản. Luôn cho nhập thủ công từ và bản dịch. Kết quả luyện tập giữ snapshot lịch sử. Điểm chỉ tham khảo, không chứng nhận trình độ. Không gửi toàn văn bản cho AI nếu không có hành động rõ ràng. Xem [AI Provider](../features/AI_PROVIDER.md).

## Phát hành
Mọi P0 được giao phải đạt AC trong spec sở hữu và DoD chung, hoặc có blocker được chủ dự án chấp nhận. Không tự mở rộng phạm vi sản phẩm. Task mới khai báo dependency và AC trong file feature; cập nhật trạng thái tại [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md).

## Profile kỹ thuật đang áp dụng
- React Native CLI + TypeScript strict; React Navigation; Hermes/New Architecture, Yarn; OP-SQLite local, Unistyles 3, Reanimated/Worklets, Gesture Handler, Gorhom theo manifest thật. Không Expo, không UI kit ngoài. Không ép Zustand, ResultState singleton, RHF/Zod nếu chưa có hoặc chưa được duyệt.
- GStudy hỗ trợ iOS 15.5 trở lên cho app và widget extension. Android giữ minSdk 24.
- Baseline phiên bản và native build xem [snapshot](../features/_BASELINE.md). Kiểm tra manifest/lockfile/native config trước code; snapshot không phải yêu cầu cài hay nâng version.
- Profile được chọn: Clean Architecture + MVVM, Custom UI First bắt buộc, TypeScript strict, import đích danh và shared components theo Engineering.
- Alias `@/`, `src/locales/vi.json` và `en.json`; UI Việt mặc định. Shared primitives, composition, error conventions theo source.
- Các gate lấy lệnh thật từ manifest; baseline dùng Yarn test/typecheck/lint/format, Jest, diff check; iOS dùng CocoaPods workspace theo snapshot mới nhất. Không tự chạy tác vụ phát hành hoặc dùng key thật.
- Local-first, chưa có cloud sync. [Data contract](DATA_CONTRACT.md) quyết định quy ước DB của GStudy. [Design system](DESIGN_SYSTEM.md) quyết định token và navigation GStudy.

- QA/release: dùng dữ liệu QA riêng và gate theo Engineering; tên thiết bị/scheme/variant kiểm tra trong repo/môi trường thật. Review độc lập nhiều agent chưa được kích hoạt; chỉ dùng khi chủ dự án yêu cầu và duyệt công cụ, quyền chia sẻ và phạm vi. Không mặc định có script `ai-pipeline.sh`.
