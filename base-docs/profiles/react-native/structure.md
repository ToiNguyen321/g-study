# React Native profile — stack, source tree và ownership

Active chỉ khi `project-context.md` chọn react-native. Base đề xuất RN CLI + TS strict + MVVM + Zustand + Unistyles + RHF/Zod + Jest/RNTL. Phiên bản, package manager và aliases theo repo. Không ép SQLite/Firebase/analytics vào app không cần.

## Cây thư mục tham chiếu (repo mới)
```text
src/
  app/                        # bootstrap, providers, root lifecycle
  core/                       # ResultState, CustomError, ErrorCode (pure)
  domain/
    entities/<feature>/
    repositories/             # interface
    services/                 # port
    use-cases/<feature>/
  data/
    models/<feature>/         # DTO / Row
    mappers/<feature>/
    repositories/             # implementation
    datasources/
      local/                  # khi cần storage
        sqlite/migrations/    # chỉ khi bật SQLite
      remote/                 # khi có API
  infrastructure/             # HTTP, logger, SDK, clock, platform adapters
  di/                         # DIContainer.ts / composition factory
  presentation/
    components/               # flat kebab-case, shared catalog
      block/index.tsx
      block/styles.ts
      text/index.tsx
      button/index.tsx
      form/                   # nhóm form adapters, không barrel
        form-input/index.tsx
    screens/
      home/                   # app shell nếu có bottom tabs
      example/                # mỗi screen/tab độc lập
        index.tsx
        hook.ts
        styles.ts
        form.ts               # optional
        types.ts              # optional
        components/<local-name>/
        __test__/index.test.tsx
    hooks/                    # shared UI hooks
    navigation/               # typed routes, linking, stacks/tabs
    store/                    # app/session/preferences state
  styles/                     # palette, tokens, semantic themes, registry
  locales/                    # translation dictionaries, i18n.ts
  utils/                      # pure cross-feature functions
  assets/                     # icons/fonts/images (nếu có)
__tests__/                    # integration / test harness nếu cần
 e2e/                         # chỉ khi runner đã chọn
 android/ ios/                # do RN CLI sinh, không tự scaffold
```
`app/`, `infrastructure/` là bổ sung đề xuất cho repo mới; repo Cẩm nang dạy bé hiện dùng `utils/` cho một số I/O, không tự di chuyển. Không bắt buộc folder rỗng, thêm capability khi có feature. Không copy schema nghiệp vụ cũ. Folder scaffold chỉ tạo cấu trúc, không sinh native project.

## Naming / import
- TypeScript strict; tránh any, ép kiểu không kiểm chứng, non-null assertion và ts-ignore. Dùng unknown + narrowing tại boundary. Không tắt lint/typecheck để làm xanh CI.
- Thư mục kebab-case; component, entity, class PascalCase; biến/hàm camelCase; hook bắt đầu use; boolean is/has/can; DB snake_case; enum theo contract.
- Named export cho component và utility theo convention. Import trực tiếp module đích bằng alias đã cấu hình; không tạo barrel index.ts gom screens/components. index.tsx là implementation thực, không chỉ re-export.
- Dùng tên rõ nghĩa; hàm đơn nhiệm; tránh magic number, duplicate logic, abstraction sớm. Không để mock, placeholder, TODO giả hoàn thành trong production path.
- TSDoc cho shared component, utility, public contract: mục đích, props/params, return, defaults, constraints, side effects, ví dụ, @ai_usage_note khi cần. Không comment lặp lại code.
- Không log dữ liệu cá nhân, token, secret hoặc toàn bộ payload nhạy cảm.

Ví dụ direct import: `import { Button } from '@/presentation/components/button';` chỉ khi alias `@/` đã cấu hình. Không `@components` gom nhóm; folder `index.tsx` là implementation. `form/` là namespace; import thẳng adapter. Alias phải đồng nhất TypeScript, Metro/Babel và Jest. TSDoc cho cả shared hook, service, utility, public function.

## Ownership quyết định placement
| Loại code | Location | Không được |
|---|---|---|
| Primitive / reusable UI | presentation/components/<name> | business rule, SQL, HTTP |
| UI riêng screen | screens/<screen>/components/<name> | import chéo screen |
| ViewModel | screens/<screen>/hook.ts | query DB/SDK trực tiếp |
| Cross-screen UI hook | presentation/hooks | chứa business invariant |
| Domain rule | domain/use-cases hoặc entities | import React/RN |
| Data adapter/mapper | data hoặc infrastructure | render UI |
| Cross-feature pure helper | utils/core | side effect không khai báo |
| State shared | presentation/store | duplicate form state/database source |
