# ADR-0008 — Unistyles và CocoaPods trên iOS

**Ngày** · 02/12/2026

**Trạng thái** · Accepted. Chủ dự án yêu cầu Unistyles và duyệt chuyển iOS sang CocoaPods.

## Bối cảnh và quyết định

- Dùng Unistyles 3.9.0, Nitro Modules 0.37.2 và peer `@react-native/normalize-colors` cùng bản 0.88.1 với React Native. Giữ component tự viết, palette và các chế độ Sáng, Tối, Theo hệ thống đã duyệt. Dùng resolver Metro của Unistyles và giữ Babel Worklets. [Cài đặt Unistyles](https://unistyl.es/v3/start/getting-started/) · [Tích hợp Metro](https://unistyl.es/v3/other/metro/).
- Unistyles là nguồn theme hiệu lực. App đọc preference SQLite trước khi mở navigator. Chế độ Theo hệ thống bật adaptive themes. React Navigation, StatusBar, SafeAreaView và Gorhom nhận theme hiệu lực từ cùng runtime. React Context giữ trạng thái giao diện Cài đặt, gồm lưu và báo lỗi.
- Gói phát hành Unistyles và Nitro Modules có podspec, gồm Swift và Objective-C++, thiếu manifest SwiftPM. Công cụ React Native không tự tạo package tương thích cho cấu trúc này. Dùng CocoaPods và `ios/GStudy.xcworkspace` sau phê duyệt. [Tài liệu SwiftPM của React Native](https://github.com/react/react-native/blob/main/packages/react-native/scripts/spm/__docs__/spm-scripts.md).
- Quyết định mới thay thế lớp stylesheet theo scheme mô tả trong ADR-0004. Preference và migration SQLite giữ cùng hợp đồng. Dùng `StyleSheet.create` theo semantic token và breakpoint 768 dp đã chốt.

Xem [theme GStudy](../../app-docs/ui/01-theme.md) và [báo cáo kiểm tra](../../app-docs/IMPLEMENTATION_STATUS.md).
