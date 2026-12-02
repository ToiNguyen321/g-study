# Internal Base Component Library — contract & implementation guide

**Bắt buộc:** toàn bộ catalog là UI tự xây dựng, không import hoặc wrap UI Kit bên ngoài. Đọc [Custom UI First](custom-ui-policy.md). Native primitives và lib hỗ trợ behavior đã duyệt là nền tảng; source, props, tokens, composition và tests thuộc repo nội bộ.

Mục tiêu: foundation dùng lại giữa app, không mang business logic, brand hoặc backend riêng. Đây là danh mục **cần xây dựng**, không phải danh sách component đã có implementation. P0 làm trước feature đầu tiên; P1 khi feature đầu cần; P2 theo capability. Tên PascalCase, folder kebab-case, direct import. Catalog là API đề xuất cho repo mới, repo cũ ưu tiên API hiện hữu và migration có duyệt.

## 1. Quy tắc dùng / tạo component

```text
components/<component-name>/
├── index.tsx
├── styles.ts
├── hook.ts                 # Khi có logic phức tạp
├── types.ts                # Khi props/type phức tạp
└── __test__/index.test.tsx
```

1. Tìm component tương tự và kiểm tra API/TSDoc trước khi tạo.
2. Xác định phạm vi: dùng riêng đặt trong screens/<screen>/components/<name>/; dùng chung đặt presentation/components/<name>/. Chỉ promote khi có nhu cầu tái sử dụng rõ ràng.
3. Thiết kế typed props, variants, defaults, callback, disabled/loading/error và accessibility. Ưu tiên controlled component khi parent sở hữu state.
4. index.tsx render; styles.ts chứa style; hook chứa logic tương tác phức tạp. Shared primitive không biết nghiệp vụ, navigation hoặc repository.
5. Tái sử dụng Block, Text, SizedBox, Button, Input, Avatar, ScreenWrapper, BottomSheet, GlobalFeedback nếu có. Native primitives chỉ được dùng ở tầng xây dựng wrapper hoặc khi cần API native không được wrapper hỗ trợ; ghi rõ ngoại lệ.
6. Thêm testID, accessibility role/label/state, TSDoc và test render, props, callback, disabled/loading, edge cases.
7. Kiểm tra trên theme, locale, kích thước màn hình và font scale hỗ trợ.

- `index.tsx` chứa implementation + named export; `styles.ts` chứa style token; `types.ts` khi phức tạp; `hook.ts` khi có logic; `__test__/index.test.tsx` test behavior. Form adapters là ngoại lệ namespace `components/form/<name>/`. Không tạo barrel.
- Shared primitive MUST nhận dữ liệu và callbacks qua props; không tự navigate, gọi API, truy cập repository hoặc store nghiệp vụ. Feedback/overlay host có state UI riêng nhưng không biết feature.
- Props public MUST typed, có default rõ, accessibility, testID forward đúng native node; tránh `style` tùy tiện làm mất theme. Ưu tiên semantic `variant`, `size`, `tone`, `spacing` token, `disabled`, `loading`; không ép mọi component có cùng props nếu không cần. Mọi text app-controlled dùng key; dynamic text qua props riêng. Không dùng `t18n` và `text` đồng thời; xác định rõ bằng discriminated union nếu phù hợp.
- Native primitives chỉ tại wrapper hoặc khi capability chưa hỗ trợ và có lý do. Không copy implementation của wrapper vào feature.
- TSDoc: mô tả, props/default, callbacks, states, controlled/uncontrolled, side effects, accessibility, testID, example, @ai_usage_note. Update catalog khi đổi API. Chỉ promote local → shared khi có reuse rõ, không import chéo screen.

## 2. P0 — tối thiểu để phát triển screen

Mỗi dòng có folder (dưới `src/presentation/components/`), API gợi ý và hành vi bắt buộc kiểm thử. `testID` và accessibility áp dụng theo loại component, không lặp cột.

| Component / folder               | Contract props gợi ý                                                                                 | Hành vi và test bắt buộc                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Block / `block`                  | children, row, flex, align, justify, gap, padding, background, radius                                | layout theo token; native View wrapper; forward testID; không tùy ý numeric spacing                              |
| Text / `text`                    | t18n hoặc text/children, values, variant, tone, numberOfLines                                        | key dịch + dynamic text, long text, font scale, contrast; không silent truncate                                  |
| SizedBox / `sized-box`           | width/height token hoặc size                                                                         | spacing nhất quán; decorative, không accessible                                                                  |
| Icon / `icon`                    | name typed, size token, tone, decorative, label                                                      | icon registry, fallback được duyệt, decorative ẩn khỏi screen reader                                             |
| Button / `button`                | t18n/text, onPress, variant, size, disabled, loading, leadingIcon                                    | primary/secondary/outline/ghost/destructive; không trigger disabled/loading; loading giữ kích thước; role button |
| IconButton / `icon-button`       | icon, onPress, accessibilityLabel hoặc key, disabled, tone                                           | touch target đủ, accessible name bắt buộc, callback                                                              |
| Input / `input`                  | value, onChangeText, onBlur, labelKey, placeholderKey, errorKey, disabled, secureTextEntry, inputRef | controlled text, label/error/disabled, focus/blur, keyboard, không log giá trị                                   |
| ScreenWrapper / `screen-wrapper` | children, safeAreaEdges, scroll, keyboardAware, testID                                               | safe area/keyboard; không bọc ScrollView quanh virtualized list; forward root id                                 |
| Header / `header`                | titleKey, onBack, rightAction, subtitle                                                              | back optional, text dài, hit target, không tự navigate                                                           |
| Card / `card`                    | children, variant, padding, onPress?                                                                 | surface token; chỉ accessible button khi interactive; pressed/disabled nếu có                                    |
| Divider / `divider`              | orientation, tone, inset                                                                             | màu border token, decorative                                                                                     |
| Loading / `loading`              | size, labelKey?, overlay?                                                                            | busy state, không vô hiệu màn hình ngoài phạm vi, reduce motion                                                  |
| EmptyState / `empty-state`       | titleKey, descriptionKey, icon, action?                                                              | CTA optional, nội dung dài, accessibility                                                                        |
| ErrorState / `error-state`       | titleKey, descriptionKey, onRetry?                                                                   | safe mapped message, retry callback, không raw stack trace                                                       |
| GlobalFeedback / `feedback`      | provider + typed show/dismiss API, tone, messageKey, values                                          | success/error/info, queue/dedup policy, timeout cleanup, announce accessibility; không gọi business logic        |

### P0 đang dùng trong GStudy

Implementation ở `src/presentation/components`. `Block` cung cấp gap dọc theo token và `Card` là surface tĩnh. `Header` có tiêu đề, phụ đề, nút quay lại và action bên phải. `ScreenWrapper` mặc định dùng safe area bốn cạnh, `md` padding và layout tĩnh. Dùng `scroll` cho nội dung tĩnh cần cuộn. Để list tự cuộn trong layout mặc định. Truyền `safeAreaEdges` khi header hay tab bar đã xử lý một số cạnh, và `keyboardAware` khi màn hình cần tránh bàn phím. `IconButton` dùng lại `Button` và `Icon`. `Input` nhận `value`, `onChangeText` và key tiếng Việt cho label, placeholder và lỗi. `Loading` là inline. `useOverlays().showToast` hiển thị thông báo qua app host. API feedback cũ gọi cùng host. Xem [ADR-0002](../../decisions/ADR-0002-overlay-host.md) cho sheet, modal và popup.

## 3. P1 — mở rộng theo feature

| Component / folder                       | Contract props gợi ý                                                         | Hành vi và test bắt buộc                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Avatar / `avatar`                        | uri, size token, fallbackName                                                | missing/failed URI fallback, reset lỗi khi URI đổi, tên dài, không PII trong testID |
| Badge / `badge`                          | text/key, tone                                                               | semantic status; không truyền HEX; không dựa màu đơn độc                            |
| Chip / `chip`                            | labelKey/text, selected, onPress, onRemove?                                  | selected state, callback, accessible name                                           |
| ListItem / `list-item`                   | title, subtitle, leading, trailing, onPress?                                 | wrapping, press target, disabled                                                    |
| Checkbox / `checkbox`                    | checked, onChange, labelKey, disabled, indeterminate?                        | controlled, role/state, không callback disabled                                     |
| RadioGroup / `radio-group`               | options typed, value, onChange, disabled                                     | một lựa chọn, labels, accessible selected state                                     |
| Switch / `switch`                        | value, onValueChange, labelKey, disabled                                     | controlled, trạng thái chính xác khi async fail                                     |
| Select / `select`                        | options, value, onChange, placeholderKey, errorKey, disabled                 | selected label, empty/options, dismiss không đổi giá trị                            |
| DatePicker / `date-picker`               | value, onChange, min/max, mode, locale                                       | timezone/date-only policy, cancel, invalid range, locale                            |
| SearchInput / `search-input`             | value, onChangeText, onClear, onSubmit?                                      | clear, debounce ở caller/hook, stale request guard ở ViewModel                      |
| BottomSheet / `bottom-sheet`             | visible, onDismiss, titleKey, children, dismissible                          | backdrop/back/swipe/keyboard, focus, reduced motion, no duplicate dismiss           |
| Modal / `modal`                          | visible, onDismiss, children, dismissible                                    | platform back, focus, safe area, scroll, restore focus nếu hỗ trợ                   |
| ConfirmDialog / `confirm-dialog`         | visible, titleKey, descriptionKey, onConfirm, onCancel, destructive, loading | explicit confirm, loading guard, destructive label, error giữ dialog                |
| Skeleton / `skeleton`                    | shape, size token, count                                                     | stable layout, reduced motion, hidden decorative                                    |
| Progress / `progress`                    | value? (0..1), labelKey                                                      | clamp/invalid policy, determinate/indeterminate, accessibility value                |
| Banner / `banner`                        | tone, messageKey, action?, onDismiss?                                        | text/icon + semantic color, accessible announcement theo nhu cầu                    |
| Tabs / `tabs`                            | items, value, onChange                                                       | controlled, selected semantics, long text; khác navigation tabs route               |
| ListWrapper / `list-wrapper`             | data, renderItem, keyExtractor, refresh, empty, loadMore                     | stable keys, virtualization, pagination guard, no nested scroll                     |
| FormInput / `form/form-input`            | control (hoặc context), name FieldPath, Input props                          | useController, error i18n, blur, dirty/touched, disabled                            |
| FormSelect / `form/form-select`          | control/name, Select props                                                   | typed field, option mapping, reset, errors                                          |
| FormDatePicker / `form/form-date-picker` | control/name, DatePicker props                                               | date-only, boundary, reset/error                                                    |
| FormCheckbox / `form/form-checkbox`      | control/name, Checkbox props                                                 | controlled boolean, required error, state                                           |
| FormButton / `form/form-button`          | control/context, onSubmit, isProcessing, labelKey                            | form state subscription, double submit guard, invalid policy từ spec                |

## 4. P2 — capability-specific

| Component                | Khi cần                     | Contract trọng tâm                                                                           |
| ------------------------ | --------------------------- | -------------------------------------------------------------------------------------------- |
| OfflineBanner            | offline-first/network state | status do caller cấp, retry nếu có; không tự sync                                            |
| SyncIndicator            | cloud sync                  | state DIRTY/SYNCING/SYNCED hoặc contract tương ứng; error/retry riêng                        |
| PermissionState          | OS permission               | status, rationale key, request/settings callbacks; không tự request                          |
| ImagePickerField         | media                       | selected uri(s), onPick/onRemove, progress; permission/adapter tách                          |
| FilePickerField          | import/export               | file metadata, error, callbacks; validate loại/kích thước tại boundary                       |
| ErrorBoundary / provider | app bootstrap               | fallback key, reset action, redacted reporting; React render error không thay async handling |
| Chart / data viz         | reports                     | typed series, units, labels, accessible summary, empty data; không gắn business rules        |

## 5. Quy trình xây dựng library theo dependency

1. Tokens + theme registry + i18n + app providers + test render helper.
2. Block/Text/SizedBox/Icon; kiểm tra sizing, typography, dynamic text.
3. Button/IconButton/Input/ScreenWrapper/Header/Card/Divider.
4. Loading/EmptyState/ErrorState/GlobalFeedback; internal showcase screen để test state/theme.
5. P1 overlays/select/controls trước form adapters; RHF adapters dùng primitive đã test.
6. P2 chỉ khi spec cần. Khi promote component từ feature, remove duplicate có kiểm tra usages.

## 6. Ví dụ contract TypeScript (minh họa, không phải source đã build)

```ts
// button/types.ts — tên key phải trỏ type translation thật của repo
import type { ReactNode } from 'react';
import type { TxKeyPath } from '@/locales/i18n';

type ButtonLabel =
  | { t18n: TxKeyPath; text?: never }
  | { text: string; t18n?: never };
export type ButtonProps = ButtonLabel & {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: ReactNode;
  onPress: () => void;
  testID?: string;
  accessibilityLabel?: string;
};
```

`TxKeyPath` là tên minh họa phải định nghĩa hoặc thay bằng type thật. Text động hợp lệ; copy UI phải dùng `t18n`. `Button` phải gộp disabled/loading vào native disabled và guard; test cả callback khi enabled/disabled/loading. Accessibility busy/disabled state, label từ text hoặc translation. Styles dùng variant engine theo version, không đưa object style vào JSX.

```tsx
// usage tại screen, key/props là contract đề xuất
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

<Block gap="md">
  <Text t18n="profile.title" variant="heading" />
  <Button
    t18n="profile.save"
    onPress={onSave}
    loading={isSubmitting}
    testID="profile.button.save"
  />
</Block>;
```

Không copy nguyên vào repo nếu chưa khai báo locale, aliases, theme, provider, props. `onSave` thuộc ViewModel. Không đưa API/SQL vào Button.

## 7. Shared hooks / utilities / adapters

| Tên đề xuất                         | Vị trí                                 | Contract                                                            |
| ----------------------------------- | -------------------------------------- | ------------------------------------------------------------------- |
| useDebouncedValue                   | presentation/hooks                     | delay, cleanup, không gọi API tự động                               |
| useLatestRequest / request guard    | presentation/hooks                     | stale response/cancellation, cleanup; ưu tiên reuse SDK có sẵn      |
| useFormScrollToError                | presentation/hooks hoặc form namespace | field refs/layout, scroll invalid field, cleanup                    |
| useAppLifecycle                     | presentation/hooks                     | AppState subscription, cleanup, không chạy sync nghiệp vụ trực tiếp |
| date/number formatting              | utils hoặc locale adapter              | locale/timezone explicit, pure với input cố định                    |
| ResultState / CustomError           | core                                   | typed success/error, stable code                                    |
| HttpClient / SecureStorage / Logger | infrastructure                         | injectable, timeout/redaction, no UI import                         |

Không tạo tất cả hook chỉ vì catalog. Chỉ reuse behavior từ API native hoặc thư viện hỗ trợ đã duyệt; cấm wrap component UI dựng sẵn từ UI Kit.

## 8. Component Definition of Done

- [ ] Implementation nội bộ; không import/wrap UI Kit; lib hỗ trợ có approval, không lộ vendor API không cần thiết.
- [ ] Inventory không duplicate; scope và owner đúng.
- [ ] Props/defaults/variants/documentation rõ; no business dependency; direct imports.
- [ ] Tokens, theme, locale, font scale, keyboard/safe area nếu liên quan.
- [ ] Controlled state, disabled/loading guard, cleanup, native accessibility và testID.
- [ ] Unit behavior tests, negative/edge case, showcase manual QA khi có UI.
- [ ] Không breaking API ngoài scope; catalog cập nhật và test thực tế báo cáo đúng.
