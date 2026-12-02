# ADR-0001 — UI foundation của GStudy

**Trạng thái** · Accepted, theo yêu cầu của chủ dự án.

## Quyết định

GStudy sở hữu toàn bộ component UI, header và tab bar. Các component dùng primitive React Native, `StyleSheet` và theme nội bộ. Theme mặc định theo hệ thống, với hai bộ màu sáng/tối và token chung cho spacing, typography, radius và kích thước. Dictionary tiếng Việt cung cấp key có kiểu cho nội dung UI.

React Navigation giữ route và xử lý sự kiện điều hướng. `react-native-safe-area-context` cung cấp thông tin safe area trên iOS và Android. Jest và React Test Renderer hiện có kiểm tra hành vi của UI.

ESLint chặn các UI kit được liệt kê qua static import, `require()` và dynamic import có tên package dạng literal. GitHub Actions chạy cùng rule với `yarn lint`.

## Phạm vi và kiểm chứng

Hai tab giữ route `Home` và `Settings`. Thanh tab tiếp tục phát sự kiện `tabPress` và `tabLongPress`. Tên tab hiển thị lấy từ dictionary. Bộ P0 có API ban đầu theo nhu cầu app shell, được mô tả trong [catalog](../profiles/react-native/components.md). DI nghiệp vụ, lưu trữ và state dùng chung giữa các tính năng sẽ theo contract của luồng đầu tiên.

Kiểm tra bằng Jest, TypeScript, ESLint, Prettier và native smoke trên thiết bị. Native smoke xác nhận insets, font scale và accessibility thực tế của thanh tab tự viết.
