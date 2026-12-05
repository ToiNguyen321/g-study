# Engineering — quy chuẩn dùng chung cho dự án React Native

**Phạm vi:** React Native + TypeScript. Các điều kiện cụ thể nằm ở [Project context](../project/PROJECT.md). MUST = bắt buộc; MUST NOT = cấm; SHOULD = mặc định, ngoại lệ phải ghi lý do; MAY = tùy chọn. Không áp quy chuẩn RN cho stack khác khi chưa có profile tương ứng.

## 1. Contract và kiến trúc
- MUST kiểm tra manifest, lockfile, native config, module, caller và test thật trước sửa. Không đoán API, schema, route, props, token hay package version. Dùng stack đã duyệt; không tự cài/nâng dependency, chuyển Expo/CLI, đổi state/database/navigation hoặc toolchain. Đánh giá license, maintenance, native compatibility, bundle/permissions và test trước khi đề xuất dependency.
- SHOULD Clean Architecture + MVVM khi profile chọn: Domain độc lập UI/SDK/I/O; Data hiện thực repository port, map DTO/Row ↔ Entity; Infrastructure chứa adapter side effect; composition/DI nối implementation; Screen → ViewModel → use case → port. Không tạo tầng rỗng hoặc ép class/singleton/ResultState nếu contract hiện tại không yêu cầu. Chỉ thêm port/mapper/use case khi có boundary, quy tắc hoặc giá trị kiểm thử thực sự; không tạo wrapper chỉ gọi lại một hàm. Module công bố public contract tối thiểu, consumer không import implementation nội bộ. Với kiến trúc khác, giữ dependency direction và boundary tương đương theo profile.
- MUST business rule ở Domain/Application, không lặp ở UI/adapter. UI chỉ presentation; không SQL, gọi provider SDK hoặc truy cập file trực tiếp. Dependency inject side effect/clock/ID khi cần test. Tránh circular dependency; phân quyền sở hữu state, hủy subscription.
- MUST TypeScript strict theo profile, type input/output và error boundary; validate external input tại boundary, không dùng `any`/cast để che lỗi. Giữ error contract hiện có, mã ổn định; không nuốt exception. Error UI qua locale, không lộ stack/secret. Dùng discriminated union hoặc kiểu hiện có, xử lý đầy đủ state; chỉ dùng exception có chủ đích ở ranh giới.

## 2. Structure và import
```text
src/
  domain/            # entities, ports, use cases, pure rules
  data/              # DTO, mapper, repository, datasource
  infrastructure/    # adapters (nếu base tách riêng)
  di/                # composition
  presentation/
    navigation/
    components/<name>/index.tsx + styles.ts
    screens/<name>/index.tsx + hook.ts + styles.ts
      components/<local-name>/index.tsx + styles.ts
      types.ts / form.ts  # khi cần
      __test__/          # test riêng của màn hình
  styles/            # theme / design tokens
  locales/           # theo locale đã chọn
  utils/             # tiện ích thực sự dùng chung
```
Cây trên là chuẩn cho code mới khi profile dùng Clean Architecture/MVVM; map vào thư mục thật, không di chuyển hàng loạt code cũ. Thư mục kebab-case, type PascalCase, biến/hàm camelCase; alias theo tsconfig/Metro/Jest đã đồng bộ. MUST NOT tạo barrel gom nhóm screens/components; import trực tiếp module có implementation `index.tsx`. Không tạo thêm re-export chỉ để đạt convention. Public entry point của package thực sự có contract riêng không bị cấm; tránh vòng lặp.

Screen render và bind event; ViewModel trong hook.ts điều phối state, effect, navigation, use case. Component riêng đặt dưới screen; chỉ promote shared khi reuse thực tế hoặc primitive có contract ổn định. Shared component nhận props/callback, không tự gọi business repository. Tab là screen độc lập. Styles tĩnh ở styles.ts; tách form/schema/type khi có ích. Test riêng của màn hình đặt trong `__test__/` theo mục 2.3. Không split file nhỏ vô nghĩa hoặc ép thêm folder trống.

## 2.1. Phân rã component và logic (bắt buộc)
**Mục tiêu:** lập trình viên có thể đọc, sửa, test và tái sử dụng từng phần độc lập mà không cần AI. Không dồn cả tính năng vào một screen, một component hoặc một ViewModel khổng lồ.

| Đơn vị | Trách nhiệm | Vị trí theo profile RN |
|---|---|---|
| Screen | Ghép các vùng UI, bind ViewModel, header/content/footer và state cấp màn hình | `screens/<screen>/index.tsx` |
| Screen ViewModel | Điều phối luồng màn hình, navigation, state chia sẻ giữa các vùng, gọi use case | `screens/<screen>/hook.ts` |
| Screen-local component | Một vùng UI/trách nhiệm riêng; props typed, callback rõ; state tương tác riêng khi cần | `screens/<screen>/components/<name>/index.tsx` + `styles.ts` |
| Feature-local module | Component/hook/helper dùng chung trong cùng tính năng | Thư mục feature hoặc module sở hữu theo cấu trúc thực tế; không đặt dưới screen khác để import chéo |
| Shared component | Primitive hoặc UI có contract ổn định, dùng được ở nhiều tính năng; không gắn nghiệp vụ màn hình cụ thể | `presentation/components/<name>/index.tsx` + `styles.ts` |
| Hook / pure helper / use case | Hook xử lý lifecycle/interaction; pure helper xử lý tính toán; use case giữ quy tắc nghiệp vụ, I/O qua port | Theo tầng và ownership hiện có; không chuyển business rule sang UI hook |

- MUST lập sơ đồ component khi thiết kế hoặc sửa màn hình phức tạp: vùng UI, trách nhiệm, owner state, props/callback, reuse hiện có và test. Màn hình mới có nhiều vùng độc lập (ví dụ header đặc thù, bộ lọc, danh sách/item, form section, card, footer, sheet/dialog) MUST tách các vùng có ý nghĩa thành component. Không khai báo hàng loạt component nghiệp vụ phụ trong cùng file screen. Với màn hình nhỏ một trách nhiệm, không ép chia giả tạo.
- MUST tách logic khi một hook có nhiều vòng đời độc lập (ví dụ playback, animation, form, pagination). ViewModel điều phối thay vì gom toàn bộ xử lý vào một hook lớn. State chỉ có một owner; state tạm của component để tại component, state dùng chung nâng lên owner gần nhất; không sao chép state hoặc tạo store global chỉ để tránh truyền props. Không tạo component bên trong render nếu làm remount/mất state.
- MUST kiểm tra component/hook/helper sẵn có trước khi tạo mới và **tự đánh giá lựa chọn reuse, mở rộng tương thích, composition hoặc tách riêng** theo trách nhiệm, ý nghĩa nghiệp vụ, contract, state/lifecycle, độ phức tạp API, khả năng kiểm thử và phạm vi regression. Không áp một lựa chọn cho mọi trường hợp. Cùng hình thức không đồng nghĩa cùng nghiệp vụ; cùng contract và hành vi ổn định SHOULD dùng chung ở owner phù hợp. Không promote lên shared chỉ vì dự đoán reuse.
- **Component riêng của screen/feature:** SHOULD ưu tiên logic đơn giản, dễ đọc tại nơi sở hữu. MAY chấp nhận lặp có kiểm soát một phần JSX/layout hoặc điều phối UI đơn giản nếu tách riêng làm giảm coupling, điều kiện rẽ nhánh và chi phí bảo trì; không nhân bản toàn bộ component chỉ vì một khác biệt nhỏ. Khi cần, chỉ trích xuất phần ổn định có cùng ý nghĩa.
- **Component chung:** SHOULD tái sử dụng primitive/design-system và contract shared đã ổn định; có thể hỗ trợ variants, props typed, composition/slots và logic nội tại phù hợp trách nhiệm (ví dụ focus, gesture, animation, trạng thái tương tác, cleanup). Không coi số props, mode, effect hoặc dòng code là lý do tự động tách. Không nhồi nghiệp vụ riêng của caller vào shared; khi biến thể lệch contract hoặc vòng đời, cân nhắc wrapper/composition riêng, giữ lõi dùng chung.
- MUST NOT nhân bản nguồn sự thật nghiệp vụ, thuật toán, validation theo cùng contract, mutation/transaction, phân quyền/bảo mật hoặc design tokens chỉ để giảm độ phức tạp UI. Khi chọn giữ chung hoặc tách riêng trong thiết kế phức tạp/có rủi ro, ghi lý do ngắn tại spec hoặc nơi quyết định; lựa chọn đơn giản, hiển nhiên không cần hồ sơ riêng.
- MUST tránh import chéo giữa các screen-local components; khi tái sử dụng, chuyển phần phù hợp về owner chung theo scope. Component shared không phụ thuộc screen/feature cụ thể, không tự gọi repository, SDK, navigation toàn cục hoặc mutation nghiệp vụ. Không chuyển JSX sang file khác mà vẫn giữ coupling ngầm qua global state.
- SHOULD dùng props nhỏ, có ý nghĩa, callback theo intent; không truyền nguyên ViewModel/repository/đối tượng lớn khi chỉ cần vài giá trị. Dùng composition/children/slot nếu phù hợp; không prop-drilling sâu một cách máy móc, không lạm dụng Context hoặc memo. Tách stylesheet theo component, dùng token chung, không nhân bản token hoặc tạo biến thể ngoài design system; style bố cục cục bộ có thể lặp có kiểm soát nếu giúp giữ ownership rõ.
- Review trigger (không phải giới hạn cứng): screen `index.tsx` hoặc component khoảng 200–300 dòng, hook khoảng 200–300 dòng, JSX nesting khó đọc, nhiều modal/section, nhiều effect/handler không liên quan, logic lặp hoặc khó test → MUST rà soát trách nhiệm và tách phần hợp lý; nếu giữ nguyên, ghi lý do. Không đếm dòng comment/import/generated code để ép split; không chia vụn một đơn vị cohesive chỉ để đạt số dòng. Không refactor toàn repo ngoài phạm vi; khi sửa code cũ, xử lý phần liên quan hoặc ghi debt/blocker nếu tách gây regression lớn.

Ví dụ cấu trúc minh họa (tên giả định, không tự tạo file/contract trong dự án):

```text
screens/example-list/
  index.tsx             # Ghép các vùng UI, bind ViewModel
  hook.ts               # Điều phối phiên và navigation
  styles.ts             # Layout cấp màn hình
  components/
    filter-bar/index.tsx + styles.ts
    result-list/index.tsx + styles.ts
    result-row/index.tsx + styles.ts
    action-footer/index.tsx + styles.ts
    detail-sheet/index.tsx + styles.ts
  hooks/                # Chỉ thêm khi có logic độc lập cần tách
    use-list-pagination.ts
```

## 2.2. Ghi chú mã nguồn và khả năng bảo trì (bắt buộc)
- MUST đặt tên file, biến, hàm, type, component theo mục đích thực tế; tránh tên mơ hồ như `data2`, `handleStuff`, `utils` chứa mọi thứ. Code phải đọc được độc lập với chat, prompt hoặc bộ nhớ AI. Dùng ngôn ngữ comment theo convention dự án, từ ngữ nhất quán; identifier giữ theo quy ước code.
- MUST có TSDoc/JSDoc cho mọi shared/public component, hook, utility, service/port và use case có contract nghiệp vụ: mục đích, dữ liệu vào/ra hoặc props quan trọng, default/nullable, giới hạn/invariant, side effect, điều kiện lỗi và cleanup nếu có. Ví dụ ngắn cho cách dùng không hiển nhiên. Không lặp toàn bộ type/props đã tự mô tả; không ghi các tag rỗng. Với component/hàm nội bộ phức tạp, ghi chú tương đương tại nơi cần hiểu contract; hàm đơn giản tự giải thích không cần comment hình thức.
- MUST đặt comment cạnh đoạn code có quyết định khó suy ra: công thức nghiệp vụ/đơn vị/rounding, thứ tự transaction và rollback, chống race/double-submit, async cancellation, lifecycle và cleanup, compatibility/migration, workaround native, cache key/invalidation. Nêu **vì sao tồn tại**, **điều kiện phải giữ** và **hậu quả nếu thay đổi**; không chỉ kể lại code làm gì. Trỏ spec/AC/ADR đúng đường dẫn khi cần lý do dài hạn, không chép lại nghiệp vụ vào nhiều nơi.
- MUST cập nhật hoặc xóa comment lỗi thời trong phần thay đổi; TODO/FIXME phải ghi vấn đề cụ thể, điều kiện hoàn thành và task/issue nếu có. Không để note kiểu “AI generated”, “hỏi AI” hoặc TODO chung chung thay cho implementation; không ghi bí mật/PII trong ví dụ, comment hoặc log. Không tự bịa nguyên nhân kỹ thuật; ghi điều chưa xác minh rõ ràng.
- SHOULD ghi ví dụ cách dùng component/hook chung ở TSDoc hoặc tài liệu contract sở hữu nếu API có nhiều trạng thái; kiểm thử ví dụ hoặc đối chiếu type/caller thật. Một người mới vào dự án phải biết component nằm ở đâu, nhận dữ liệu từ đâu, event đi đâu, logic nào không được sửa tùy ý và test liên quan ở đâu.

Ví dụ note có ích (minh họa):

```ts
// Chỉ cập nhật UI sau khi transaction commit. Nếu commit lỗi, giữ dữ liệu
// cũ để retry cùng action ID; chuyển UI trước sẽ làm mất lượt thao tác.
```

Không dùng comment kiểu `// tăng count` cho `count += 1`; tên và type rõ ràng là lớp tài liệu đầu tiên.

## 2.3. Vị trí test theo ownership (bắt buộc)
- MUST đặt unit/component test riêng của màn hình, bao gồm ViewModel, hook, component con và tương tác UI chỉ thuộc màn hình đó, ngay trong `src/presentation/screens/<screen-name>/__test__/`. Dùng tên phản ánh đối tượng/hành vi được test, ví dụ `index.test.tsx`, `hook.test.ts`, `<component-name>.test.tsx`. Dùng đúng tên thư mục `__test__` (số ít), không gom các test riêng này vào thư mục test tổng ở root và không rải chúng vào các thư mục con của màn hình.
- Test shared component, hook dùng chung, feature-local module, use case, repository, mapper và utility không thuộc riêng một màn hình: đặt theo module sở hữu hoặc quy ước test chung hiện tại. Screen flow test đặt cùng test màn hình; integration test xuyên màn hình có feature owner rõ ràng đặt tại `__test__/` của feature/entry flow theo layout thực tế. Integration xuyên nhiều feature và E2E toàn app đặt ở thư mục test chung. Fixture/helper chỉ phục vụ một màn hình đặt trong `__test__/` của màn hình; dùng chung thì đặt theo owner chung phù hợp. Không sao chép test/helper chỉ để đáp ứng vị trí file; test hành vi của module shared tại owner, test tích hợp của screen tại screen.
- MUST kiểm tra cấu hình discovery của test runner (ví dụ Jest `testMatch`/`testRegex`, ignore patterns, alias và setup) để file `__test__/*.test.ts(x)` thực sự được nhận diện và chạy. Nếu cấu hình chưa hỗ trợ, ghi blocker và đề xuất thay đổi tối thiểu được duyệt, bảo toàn discovery của test cũ; không để test mới tồn tại nhưng bị bỏ qua. Kiểm tra danh sách test hoặc chạy trực tiếp file/nhóm test theo lệnh thật của repo, sau đó chạy regression liên quan. Helper `test-utils.ts(x)` và `fixtures.ts` không phải test suite; cấu hình discovery phải phân biệt chúng với `*.test.ts(x)` và giữ test cũ.
- Áp dụng cho test mới và test đang thay đổi trong phạm vi task. Không tự di chuyển hàng loạt test cũ hoặc sửa test/config ngoài phạm vi; khi chuyển test phải giữ nguyên coverage hành vi, sửa import/mock path liên quan và xác minh discovery. Nếu dự án có layout source khác, map `<screen-name>/__test__/` vào thư mục màn hình thực tế.

Ví dụ:
```text
src/presentation/screens/example-list/
  index.tsx
  hook.ts
  styles.ts
  components/filter-bar/index.tsx
  __test__/
    index.test.tsx
    hook.test.ts
    filter-bar.test.tsx
    <flow-name>.test.tsx  # Khi cần tách luồng dài
    test-utils.ts        # Helper riêng, .tsx nếu render JSX
    fixtures.ts          # Khi cần dữ liệu dùng lại
```
Không bắt buộc tạo file helper/fixture/hook test rỗng nếu không có nhu cầu.

## 3. Shared code, UI, i18n
- MUST Custom UI First nếu profile bật: dùng shared primitive trước native primitive, không UI kit ngoài hoặc wrapper trùng. Kiểm tra contract thật. Native primitive được phép khi shared không phù hợp; ghi lý do. Dùng [THEME](THEME.md), [UI/UX](UI_UX.md); không hardcode style tĩnh/chuỗi UI, không inline object style tĩnh. Dynamic geometry/animated style được phép qua API typed theo base, không ép thành token cố định.
- MUST đồng bộ mọi locale đã hỗ trợ, có key/params cho label, validation, error; nội dung user/AI không dịch qua i18n. Không log dữ liệu người dùng. `testID` ổn định `feature.element[.id]`, không chứa PII; ưu tiên role/name; test text dịch qua API locale thật. Shared UI có accessibility contract, disabled/loading state.
- MUST tuân thủ quy tắc ghi chú và contract tại mục 2.2; không tạo bản sao quy chuẩn documentation trong từng feature.

## 4. Form và validation
| File | Trách nhiệm |
|---|---|
| types.ts | Form input shape, không dùng Row trực tiếp |
| form.ts | default values, schema/pure validator, cross-field, error key + params |
| hook.ts | dirty/reset/submit, scroll lỗi, use case, chống submit trùng |
| index.tsx | controlled shared fields, label/helper/error, CTA |
| styles.ts | semantic token và layout |

- RHF + Zod chỉ khi profile chọn hoặc dependency được duyệt; không ép migration form cũ. Nếu dùng, audit version, `useForm` + resolver theo API thật; SHOULD onBlur, dùng Controller/useController và FieldPath typed; chỉ subscribe field cần thiết; isSubmitting/isValid qua form state, không tạo state song song vô lý. `shouldFocusError: false` chỉ khi có thay thế focus/scroll lỗi. Cross-field dùng superRefine/validator tương đương; không log form, không dùng any cho lỗi.
- MUST validate tại use case/trust boundary ngay cả khi UI đã validate. Default/nullable rõ, giữ input gốc nếu hợp đồng yêu cầu biểu diễn chính xác; không tự trim dữ liệu có ý nghĩa. Giữ draft khi lỗi/offline, confirm dirty back, focus lỗi đầu tiên. Reset/đóng form sau commit hoặc xác nhận bỏ. Chống double submit bằng guard đồng bộ và idempotency tại mutation, không chỉ disabled UI.

## 5. Async, native và hiệu năng
- MUST cancel/ignore stale result qua request/session ID, serialize mutation cạnh tranh, cleanup effect/timer/subscription, không I/O trong reducer hoặc worklet. Commit là nguồn sự thật; animation chỉ phản hồi, không quyết định nghiệp vụ. Xử lý crash/restart nếu workflow cần tính bền vững.
- MUST xác định vòng đời state theo flow: khởi tạo, đi tiếp/Back giữa bước, hủy/kết thúc, mở lại và resume theo contract; không reset store/session khi chỉ chuyển bước nếu dữ liệu cần được giữ. Audit các entry point, optional route params và caller; xử lý params thiếu/sai theo nghiệp vụ, không giả định mọi entry đi qua cùng màn hình.
- MUST chỉ xin permission khi người dùng cần tính năng; giải thích từ chối/blocked, không ghi/thu thập ngầm. Audio/recording có owner session, giải phóng khi đổi nguồn/unmount/background/interruption theo capability và policy đã duyệt. Không giả định play+record đồng thời; kiểm tra nền tảng thật.
- SHOULD batch I/O, list ảo hóa, tránh nested list cùng hướng, bounded input/cache/queue, không chạy inference/CPU nặng trên UI thread. Đo performance trên môi trường mục tiêu trước khi tuyên bố SLA/FPS. Không optimize bằng cách bỏ invariant hay gate.

## 6. Test, review và Definition of Done
- MUST review maintainability trước bàn giao: **ENG-M01** phân rã screen/component/hook theo trách nhiệm; **ENG-M02** đánh giá reuse/tách riêng theo trách nhiệm, ownership/import và regression; lặp UI/điều phối đơn giản có lý do được chấp nhận, không nhân bản contract/nguồn sự thật; **ENG-M03** contract/TSDoc và comment khó hiểu được cập nhật, không note lỗi thời; **ENG-M04** test hành vi của phần đã tách, giữ UI/logic và regression. Ghi PASS/FAIL/NOT RUN/N/A (lý do) cho các gate liên quan trong status tổng; nếu chưa đạt, không báo DONE trừ waiver rõ ràng. Kiểm tra bằng diff và test thực tế, không dựa riêng vào số dòng.
- MUST test hành vi mới và regression bug fix khi khả thi; dùng runner/script thật. Unit cho rule thuần, clock, edge case; integration cho adapter/DB/API, rollback/idempotency; component cho state/action/navigation/a11y/i18n; native smoke cho quyền, lifecycle, release build, tương thích, media và file nếu feature dùng. Fake tại boundary, không mock logic đang test; không sửa assertion/skip/tắt lint để pass. Không yêu cầu API trả phí hoặc secret trong CI mặc định.
- MUST chọn gate theo phạm vi/rủi ro bằng ma trận mục 6.1; với code, chạy test mục tiêu, typecheck/lint/format và regression liên quan; build/smoke khi thay native hoặc release gate yêu cầu. Không dùng ngoại lệ docs-only cho thay đổi code/config/migration. Ghi lệnh và kết quả thật, môi trường/thiết bị, số test, lỗi baseline có bằng chứng, lỗi mới và blocker. PASS/FAIL/NOT RUN/N/A; N/A có lý do, NOT RUN không phải PASS. Waiver chỉ chủ dự án duyệt; không biến gate chưa chạy thành PASS.
- DONE khi AC và gate bắt buộc đạt (hoặc waiver rõ ràng, không có lỗi mới chưa xử lý); nếu còn việc dùng PARTIAL/BLOCKED theo quy tắc status. Không đánh dấu DONE chỉ vì đã viết code. Chỉ sửa spec owner khi contract đổi; cập nhật [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) là nguồn trạng thái duy nhất. Không tự sang task khác.
- MUST bảo toàn thay đổi người dùng, không git reset/clean phá hủy, sửa migration đã phát hành, format toàn repo, commit/push/deploy/publish hoặc thao tác production khi chưa được giao. Nếu được yêu cầu commit, theo convention của repo.


## 6.1. Ma trận kiểm chứng theo phạm vi (bắt buộc)

| Phạm vi | Kiểm tra tối thiểu | Bổ sung theo rủi ro |
|---|---|---|
| Chỉ Markdown/tài liệu | Kiểm tra diff, nội dung, link nội bộ, contract/AC và cấu trúc | Không bắt buộc build app/Jest nếu không đổi code, config hay dữ liệu chạy |
| Domain/utility/use case | Unit/regression, typecheck, lint, format | Boundary, clock, concurrency, idempotency |
| Component/screen/form | Component/screen flow test theo mục 6.2, state/a11y/i18n, regression, gate UI | Native smoke khi có thay đổi hành vi, layout/lifecycle hoặc AC yêu cầu |
| DB/migration/backup | Integration trên engine phù hợp, fixture nâng cấp và rollback | Native persistence, file thật, restore và relaunch khi áp dụng |
| Native/SDK/permission/media | Build nền tảng bị ảnh hưởng; kiểm tra chức năng/lifecycle trên simulator hoặc máy thật phù hợp | Release configuration, máy thật, quyền, interruption, background, offline nếu AC yêu cầu |
| Backend/security rules (nếu có) | Build/test module liên quan; integration và auth/authorization trên môi trường test | Emulator/staging theo profile, không dùng production để thay thế |
| Release | Toàn bộ gate bắt buộc của profile/feature, E2E và smoke nền tảng công bố hỗ trợ | Kiểm tra signing/capabilities thực tế, service thật có quyền, dữ liệu QA riêng |

- MUST lấy lệnh từ manifest/scripts, package manager và lockfile của từng workspace; không đoán tên script hoặc đổi toolchain/lockfile để qua lỗi. Ghi command thực tế và môi trường. Kiểm tra thiết bị, scheme, build variant, backend project/environment trước chạy.
- MUST phân biệt bằng chứng: static check, unit/component với mock, integration thật/emulator, native compile, simulator/emulator functional, thiết bị vật lý, service deployed và release distribution. Chỉ xác nhận phạm vi thật đã thử. Test điều hướng không chứng minh dữ liệu đã lưu; test mock không chứng minh native hoặc dịch vụ thật hoạt động. Với luồng ghi dữ liệu, kiểm tra UI, relaunch, DB/file thực khi phù hợp, ca lỗi, hủy, permission denied và recovery.
- MUST dùng fixture/hồ sơ QA riêng, theo [Data & Security](DATA_SECURITY.md) mục 6. Không reset app hoặc xóa dữ liệu thật để test. Không tự kết nối production, tự deploy, thay signing/capabilities, entitlements hoặc cấu hình phân phối. Nếu được duyệt dùng cấu hình thử thay thế, ghi rõ khác biệt và capability không kiểm chứng; không coi bản thử là release PASS.
- MUST NOT sửa trực tiếp generated files, Pods, node_modules hoặc cache build như bản sửa chính thức. Sửa nguồn sinh/config, hoặc dùng cơ chế patch được dự án duyệt có thể tái lập, kiểm thử và ghi lý do. Không thay assertion, security rule, test threshold hoặc lint để che lỗi.
- MUST review toàn bộ phạm vi diff liên quan, gồm staged, unstaged và file mới (không đưa dữ liệu nhạy cảm vào review). Phân biệt thay đổi có sẵn và thay đổi của task. Kết quả kiểm tra gắn với snapshot code; nếu sửa code/config/test/dependency sau gate, chạy lại gate bị ảnh hưởng trước khi kết luận. Không báo pass chỉ vì đã sửa source hoặc command reviewer exit 0.
- MUST ghi lỗi theo tác động và tiêu chí nghiệm thu: release blocker (security, mất dữ liệu, crash, AC bắt buộc hoặc gate chưa đạt); lỗi không chặn release nếu được chủ dự án chấp nhận; mức độ dựa vào ảnh hưởng thực tế. Ghi cách tái hiện, bằng chứng đã lược dữ liệu, môi trường, hướng xử lý, kết quả retest và người quyết định waiver trong status tổng. Không tự hạ mức lỗi để DONE. Dùng [AI workflow](AI_WORKFLOW.md) chỉ khi được yêu cầu review độc lập theo pipeline; review thủ công cũng áp dụng các nguyên tắc bằng chứng và gate này.

## 6.2. Flow-based Testing (bắt buộc theo phạm vi)

**Mục tiêu:** test hành vi người dùng và kết quả nghiệp vụ, không chỉ render thành công, snapshot hoặc xác nhận một handler được gọi. Unit test thuần vẫn cần cho rule/thuật toán; không gọi mọi Jest test là unit test.

- MUST xác định đối tượng kiểm thử và ranh giới trước khi viết: unit (logic độc lập), component (props/state/action), screen flow (tương tác trong màn hình), feature integration (luồng nhiều màn hình/module) hoặc E2E (app chạy trên môi trường thiết bị). Với feature/bug có UI, đọc source, spec, test, entry point, route params, state owner, thứ tự I/O và caller thật; chọn các entry có hành vi khác nhau và nhánh nghiệp vụ liên quan, không nhân bản mọi case cho mọi entry. Đặt test theo mục 2.3.
- MUST viết theo Arrange → Act → Assert (hoặc Given → When → Then). Tên `describe` theo feature/flow; tên `it` nêu hành vi và kết quả kỳ vọng. Flow UI đi từ entry → trạng thái ban đầu → thao tác thực → trạng thái trung gian có ý nghĩa → kết quả → trạng thái cuối. Kiểm tra happy path và nhánh lỗi, retry/hủy, validation, empty/loading/disabled, permission/offline, navigation/Back, lifecycle/reopen và regression khi có liên quan. Không ép mọi case vào một test dài hoặc sinh case hình thức; mỗi test độc lập và có thể đọc như kịch bản. Comment giải thích fixture/invariant/điều kiện khó hiểu, không lặp từng assertion.
- MUST flow test render screen/feature entry thật cùng provider cần thiết; nếu mục tiêu là luồng navigation thì dùng navigator/route thực của phạm vi đó, thao tác qua UI và kiểm tra màn đích, params hoặc kết quả quan sát được. Không mock hook, use case, navigation hoặc component chứa chính logic cần xác minh để tạo success giả. Unit use case có thể dùng fake repository; component riêng có thể dùng props/callback test double. Test hook không thay thế flow test. Mocked integration không phải E2E hoặc bằng chứng native/persistence thật.
- MUST mock tại boundary phù hợp (API/DB adapter/native SDK/provider ngoài phạm vi) bằng công cụ đã có. Đối chiếu DTO, method, endpoint, schema và fixture với contract thật; dùng dữ liệu giả lập an toàn. Đăng ký mock trước thao tác kích hoạt request, kể cả trước render nếu mount tự fetch. Kiểm tra request/payload/path hoặc mutation quan trọng, số lần ghi khi chống double-submit và trạng thái UI sau thành công/thất bại; với callback SDK giả lập phải chạy phần xử lý thật sau callback. Không mock nội bộ đang test, không gọi production, không tự cài MSW/runner/provider chỉ vì quy tắc này.
- MUST cô lập mỗi test: fixture, DB giả, store, request history, mock/spy, listener, timer và locale theo setup thực tế; reset/restore đúng lúc, cleanup khi cần. Không phụ thuộc thứ tự chạy hoặc test trước để khởi tạo state. Không dùng delay/sleep tùy tiện hoặc tăng timeout để che race; await thao tác/điều kiện quan sát được, fake clock/timer có kiểm soát khi cần. Không lặp side effect trong callback chờ assertion.
- SHOULD ưu tiên query theo accessibility role/name/label hoặc nội dung người dùng thấy; `testID` ổn định theo mục 3 cho control động, trùng nội dung và automation. Dùng `within` để giới hạn vùng; `getBy*` khi phải có ngay, `findBy*` cho bất đồng bộ, `queryBy*` để xác minh không tồn tại (chờ điều kiện biến mất nếu async). Dùng API tương tác người dùng như `userEvent` nếu phiên bản test library hỗ trợ; `fireEvent`/gesture helper/callback giả lập cho sự kiện đặc thù không được hỗ trợ. Không gọi handler nội bộ thay UI action trong flow test. Với text dịch, query bằng API locale thật của repo (ví dụ `translate(key)` nếu có), không tự tạo chuỗi `i18n:key` hoặc hardcode bản dịch; kiểm tra locale/params khi đó là mục tiêu test. Nội dung người dùng/fixture có thể assert trực tiếp.
- MUST kiểm tra test harness/helper/fixture sẵn có trước khi viết mới. Tái sử dụng render với provider/navigation, popup/sheet, thao tác form và gesture; helper riêng nằm ở `screens/<screen>/__test__/test-utils.ts(x)`, helper dùng chung nằm ở test support của owner phù hợp (ví dụ `presentation/__test__/test-utils.tsx` nếu repo dùng cấu trúc đó). Helper tên theo hành động, có input typed và không che giấu bước nghiệp vụ/điều kiện nghiệm thu quan trọng; tránh import chéo giữa test-utils riêng của hai màn hình, promote phần thực sự dùng chung. Fixture lớn tách theo boundary/owner; không tạo thêm harness song song, không ép tên API helper chưa tồn tại. Khi sửa helper/mock chung, chạy test của caller bị ảnh hưởng.
- MUST test được viết/cập nhật cùng task code, không dồn về cuối feature. Nếu chỉ được giao sửa test, không thay production code để ép pass; báo bug thực tế, đề xuất sửa đúng phạm vi. Chạy test mục tiêu trước rồi regression liên quan, typecheck/lint và gate theo mục 6.1; kiểm tra discovery mục 2.3. Báo lệnh, phạm vi, kết quả thật và giới hạn ở status; không bỏ assertion, mock success giả, skip hay tắt gate để vượt lỗi.

Ví dụ minh họa (pseudocode, helper/fixture và testID không phải API đã có):
```tsx
describe('[Example] Save flow', () => {
  it('should show saved data after a successful save', async () => {
    // Arrange: fixture và mock boundary trước render.
    mockSaveSuccess();
    await renderExampleScreen();
    const user = userEvent.setup();
    expect(await screen.findByTestId('example.form')).toBeOnTheScreen();

    // Act: thao tác UI thực tế.
    await user.press(screen.getByTestId('example.save'));

    // Assert: kết quả và trạng thái cuối; không chỉ callback được gọi.
    expect(await screen.findByTestId('example.saved')).toBeOnTheScreen();
    expect(screen.queryByTestId('example.form')).toBeNull();
  });
});
```
Ví dụ chỉ minh họa cách tổ chức; dùng API, testID, kết quả và state thực tế của feature. Nếu UI giữ form sau save, assert đúng trạng thái đó thay vì sao chép ví dụ.

## 7. Vòng đời shared code, quan sát và gate tự động
- Khi thay API/props/default của shared component, MUST tìm caller hiện tại, nêu compatibility, test các caller bị ảnh hưởng. Chỉ promote screen-local → feature-local → shared khi có nhu cầu reuse thật và contract chung phù hợp; không tự tạo `component-v2` song song vô thời hạn.
- Khi thay implementation, nêu owner, caller chuyển đổi, giới hạn giữ code cũ và điều kiện bỏ. Mã phục vụ migration/history chỉ bỏ khi hợp đồng hỗ trợ dữ liệu cũ cho phép. Không refactor toàn repo vì chỉ một caller cần đổi.
- Tác vụ async phức tạp SHOULD có job/action ID, mã lỗi và thời gian xử lý phục vụ debug qua logger hiện có. Không log nội dung riêng tư, PII hoặc credential; quy định môi trường, retention và mức log. Không tự cài telemetry/service.
- Khi hiệu năng là yêu cầu, spec ghi workload, thiết bị/build, metric, cách đo và ngưỡng đã duyệt; chưa có benchmark thì ghi NOT RUN, tiếp tục implementation an toàn và chốt bằng chứng trước nghiệm thu/release; audit là công việc liên tục, không phải điểm bắt buộc dừng. Không áp một SLA/FPS cho mọi dự án, không đồng nhất file nhỏ với hiệu năng tốt.
- Rule có thể kiểm tra SHOULD được ánh xạ vào gate đã có: import boundary, i18n keys, migration ordering, circular dependency. Chưa có tool thì review thủ công; không tuyên bố đã enforce hay tự cài lint framework. Script `docs.mjs` chỉ enforce hợp đồng tài liệu, không kiểm tra kiến trúc source.
- `DONE` của task không phải quyền release. Ghi implementation, automated QA, native QA, waiver và release gate riêng ở status tổng. Lỗi mất dữ liệu/security/corruption đã xác minh không được che bằng lint PASS hay waiver thủ tục.

## 8. Đặc tả trước implementation
Áp dụng [FEATURE_SPECIFICATION](FEATURE_SPECIFICATION.md). Tính năng mới dùng duy nhất mẫu hiện hành, không mỗi task tạo một bộ docs khác. AC có cách kiểm thử; BR/UI/TC ID khi cần truy vết, không dùng lint docs thay review nghiệp vụ. Thay contract sau approval phải cập nhật specVersion, impact và duyệt phần thay đổi; không tự đổi việc đã giao.

Khi đã được giao feature, chủ động chuyển subtask, tự quyết contract kỹ thuật nội bộ và migration/recovery tương thích; giữ nguyên yêu cầu bảo toàn dữ liệu, security, test và gate release. Thiếu thiết bị không biến NOT RUN thành PASS và không chặn các phần độc lập an toàn.
