# RN Screen / navigation / ViewModel / state / form

```text
screens/<screen-name>/
├── index.tsx                 # JSX, gọi use<ScreenName>ViewModel
├── hook.ts                   # State, effects, handlers, navigation, UseCase
├── styles.ts
├── types.ts                  # Nếu cần
├── form.ts                   # Nếu có form
├── components/<name>/
└── __test__/
    ├── index.test.tsx
    └── hook.test.ts          # Khi có logic cần test riêng
```

- Screen chỉ render state và dispatch handler từ ViewModel. Không chứa business rule, SQL, API hay schema validation inline.
- Hook điều phối UseCase qua DI, xử lý loading/error, navigation, lifecycle và cleanup. Business rule thuần đưa vào Domain.
- Mỗi bottom tab là screen độc lập; Home/App Shell chỉ điều phối header/navigation chung, không ôm component của các tab.
- Khai báo route và params type-safe, kiểm tra deep link, back navigation, focus/blur, safe area, keyboard và modal dismiss.
- Đặc tả UI trước code: cây component, layout, token, i18n key, testID, tương tác, state và acceptance criteria.
- Bao phủ initial/loading, success, empty, error/retry, disabled, offline, permission denied, submitting và refresh theo tính năng. Không dùng loading toàn màn hình cho tác vụ nhỏ.
- Chặn submit trùng, giữ dữ liệu nhập khi lỗi, xử lý stale response và unmount. Chỉ báo thành công khi hành động đã thực sự hoàn tất theo contract.

## Forms
- types.ts định nghĩa FormValues riêng khi khác Domain Entity. form.ts chứa getDefaultValues(initialData) và schema Zod; cross-field validation bằng refine/superRefine.
- hook.ts gọi useForm với zodResolver, defaultValues đầy đủ, ưu tiên mode onBlur. React Native có thể dùng shouldFocusError: false và scroll-to-error helper nếu đã có.
- Dùng FormInput/FormSelect/FormDatePicker chuẩn đã bọc useController; field name type-safe bằng FieldPath<T>. Kiểm tra tên prop thực tế (name/nameTrigger).
- Không duplicate form state vào useState/Zustand. useWatch theo field cần thiết; useFormState cho isValid/isSubmitting. Không watch toàn bộ form vô lý.
- Lỗi validation qua i18n key và params theo contract. Không copy helper hoặc thư viện nội bộ từ dự án khác nếu chưa tồn tại.
- handleSubmit gọi UseCase; normalize dữ liệu, chặn double submit, map server errors, giữ input khi thất bại. Reset khi đổi entity hoặc hoàn thành theo yêu cầu; không ghi đè dirty form khi refresh.
- Test default, required, invalid, boundary, cross-field, edit/reset, submit success/failure và double tap. Validation UI không thay thế validation Domain/server.

## Form adapter conventions (base mới)
- Chọn một API field `name: FieldPath<T>` hoặc `nameTrigger: FieldPath<T>`; mặc định base mới dùng `name`, repo cũ giữ `nameTrigger`. Không hỗ trợ hai API đồng thời nếu không có migration rõ.
- `FormProvider` hoặc explicit `control` là hai pattern hợp lệ; chọn một convention. Wrapper dùng `useController`, error key + interpolation; `FormButton` dùng `useFormState`/submit guard. Đừng bắt disabled-invalid nếu UX cần bấm để hiển thị lỗi: quyết định trong PRD, mặc định form cũ theo isValid.
- `useFormScrollToError` khi có keyboard/scroll; ref registration + onLayout/measure, test first invalid field và keyboard. `shouldFocusError: false` chỉ khi custom handler thực sự tồn tại.
- `form.ts`: Zod schema, getDefaultValues, normalize mapping; `handleData()` theo source cũ nếu repo có convention. Không bắt buộc msb-shared-component hoặc API nội bộ cho app mới. Domain/server vẫn validate.

## Store / lifecycle
- Local UI state dùng useState/useReducer; form dùng RHF; Zustand cho state chia sẻ nhiều màn hình. Không lưu trùng derived state hoặc toàn bộ DB vào store.
- Store có typed state/actions, selector hẹp, reset/dispose khi cần; không subscribe toàn store. Persist chỉ dữ liệu cần thiết, có version/migration và hydration state.
- Không lưu secret vào store persist thông thường. Dùng secure storage phù hợp.
- useEffect đúng dependencies; cleanup listener, timer, subscription, abort request. Không bỏ dependency để che bug. Dùng request ID/abort/version guard chống stale update.
- Không lạm dụng memo/useCallback; tối ưu khi có lợi ích đo được hoặc contract yêu cầu stable reference.

## Screen state matrix
| State | UI | Action |
|---|---|---|
| initial / loading | skeleton hoặc progress phù hợp | cancel/back nếu an toàn |
| content / refreshing | giữ data cũ, refresh indicator | tiếp tục đọc |
| empty | EmptyState có mô tả, CTA nếu có | create/refresh |
| recoverable error | ErrorState hoặc inline feedback | retry, không mất input |
| permission denied | lý do và action được phép | không bypass authorization |
| offline | OfflineBanner / cached data | queue hoặc chặn theo policy |
| submitting | disable submit + progress | guard double tap |
| success | cập nhật state sau commit | feedback/navigation đúng contract |

Chọn state thực sự có thể xảy ra; không tạo loading/empty giả cho screen tĩnh. Modal/sheet thuộc screen nếu chỉ dùng một nơi; shared overlay không chứa nghiệp vụ. Route screen/modal, deep link, back, lifecycle và dismiss policy phải rõ.
