# AI Engineering Base Template — v2.0

Bộ quy chuẩn tái sử dụng cho AI coding agent và developer, tiếng Việt. Universal engineering rules độc lập stack; React Native CLI + TypeScript + Clean Architecture/MVVM là profile tham chiếu đầy đủ. Đây là **documentation-first starter**, không phải app RN đã build hay thư viện UI đã cài đặt.

## GStudy

GStudy dùng Yarn 4 và React Native CLI. Header, tab bar và các component dùng chung nằm trong `src/presentation`. Theme dùng React Native Unistyles, cấu hình trong `src/styles`, theo [đặc tả UI GStudy](app-docs/ui/01-theme.md). Đổi Sáng, Tối hoặc Theo hệ thống trong Cài đặt → Giao diện. Lựa chọn được lưu trên thiết bị. Từ điển nằm ở `src/locales/vi.json` và `src/locales/en.json`, với tiếng Việt là mặc định.

```sh
yarn install --immutable
yarn start
```

Mở terminal riêng để chạy `yarn android`. Với iOS, cài Pods sau khi clone hoặc thay đổi dependency native, rồi chạy app từ root.

```sh
(cd ios && pod install)
yarn ios
```

Trong Xcode, mở `ios/GStudy.xcworkspace`.

```sh
yarn test --runInBand --no-watchman
yarn typecheck
yarn lint
yarn format:check
```

GitHub Actions chạy các lệnh kiểm tra trên pull request và khi push vào `main`. Xem [project context](base-docs/project-context.md) để biết phiên bản, phạm vi và các gate của GStudy.

Trong màn hình, lấy hàm từ `useOverlays` ở `@/presentation/components/overlay-host/hook` rồi gọi trong sự kiện. Provider được mount sẵn ở app root.

```tsx
const { showBottomSheet, showModal, showPopup, showToast } = useOverlays();

showBottomSheet(<SheetContent />, { snapPoints: ['50%', '90%'] });
showModal(<ModalContent />);
showPopup(({ dismiss }) => <PopupContent onClose={dismiss} />);
showToast('common.retry');
```

Truyền `scroll: true` khi muốn host cuộn nội dung sheet/modal/popup. Khi cung cấp `snapPoints`, liệt kê các điểm từ thấp đến cao. Xem [hợp đồng overlay](docs/decisions/ADR-0002-overlay-host.md) để biết cách đóng và thay thế.

## Dùng trong dự án mới

1. Copy `AGENTS.md`, `docs/`, `tools/` vào root repository (không ghi đè tài liệu đã có). README này có thể đổi tên thành `AI-BASE-README.md` nếu repo đã có README.
2. Điền `docs/project-context.md`: chọn profile, stack/version, commands, alias, module tùy chọn, theme, locale, yêu cầu và gate. Không để placeholder cho thông tin bắt buộc trước feature đầu tiên.
3. Đọc `docs/workflows/bootstrap.md`. Nếu dùng RN, khởi tạo project native theo phiên bản đã duyệt; chạy `python3 tools/scaffold-rn.py --root .` để xem cấu trúc dự kiến, thêm `--apply` để tạo thư mục còn thiếu; `--p0` thêm folder component, `--sqlite`, `--remote`, `--e2e` chỉ khi capability được bật (không sinh code/package, không ghi đè).
4. Xây dựng P0 shared components theo `docs/profiles/react-native/components.md`, token engine, i18n và test harness. Dùng screen showcase nội bộ để nghiệm thu. Chỉ sau khi nền tảng hoạt động mới triển khai feature đầu tiên.
5. Copy templates cho mỗi feature, lưu specs vào `docs/features/<feature>/`, ADR vào `docs/decisions/`. Agent phải đọc root AGENTS và hướng dẫn theo task.

## Dùng cho repository có sẵn

Inventory code và conventions trước. So sánh với base; giữ public API, alias và cấu trúc đang chạy nếu chưa duyệt migration. Không tự đổi tên component, format toàn repo hoặc nâng phiên bản. Ghi ngoại lệ trong project-context và ADR; triển khai dần bằng vertical slice.

## Bố cục bộ tài liệu

```text
AGENTS.md                       # Entry point bắt buộc cho agent
README.md                       # Cách áp dụng
CHANGELOG.md                    # Phiên bản base
docs/
   project-context.md           # Điền riêng từng sản phẩm
   standards/                   # Engineering, architecture, testing, data/security
   profiles/react-native/       # Structure, design, components, screens/forms, offline/sync
   workflows/                   # Bootstrap, feature, UI, maintenance, release
   templates/                   # PRD, technical, UI, test, ADR, task report
   features/                    # Specs thực tế, không chứa nghiệp vụ cũ
   decisions/                   # ADR thực tế
   references/                  # Nguồn và quyết định chuẩn hóa
 tools/scaffold-rn.py            # Tạo folder tùy chọn, dry-run mặc định
```

## Mức độ áp dụng

| Lớp          | Áp dụng                                                   |
| ------------ | --------------------------------------------------------- |
| Universal    | Tất cả repo: context, workflow, quality, safety           |
| React Native | Khi chọn RN: folder, UI primitives, theme, MVVM, form     |
| Capability   | Chỉ khi dùng DB/sync/auth/cloud/notifications/media       |
| Project      | Nghiệp vụ, brand, role, schema, API, KPI của sản phẩm mới |

Không copy màu, dữ liệu trẻ em, schema, Firebase collections, role và KPI của Cẩm nang dạy bé sang app khác. Các API dưới dạng contract minh họa; phải kiểm tra phiên bản thực trước khi implement.

## Prompt khởi tạo đề xuất

> Đọc AGENTS.md, project-context và bootstrap workflow. Inventory repository và lập kế hoạch foundation theo profile đã chọn. Xây dựng từng P0 component theo catalog; không tạo duplicate, không tự cài package, không bỏ test. Hoàn thành một vertical slice mẫu có typecheck, lint, tests và native smoke test trước khi triển khai nghiệp vụ. Báo cáo kết quả thực tế theo task-report.
