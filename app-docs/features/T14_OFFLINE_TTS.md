<!-- legacy-spec: {"featureId":"T14","ownerTasks":["T14"]} -->
# T14 — KittenTTS offline

> Đặc tả triển khai, không phải bằng chứng SDK đã chạy. [AI Provider](AI_PROVIDER.md) · [Audio nền](F05_LISTENING.md) · [Data](../rules/DATA_SECURITY.md) · [UI/UX](../rules/UI_UX.md) · [Phạm vi](../project/PROJECT.md).

T14 mở rộng F05/T07, T09/T12; dùng Material/Segment, kho audio, C08 SampleAudioPlayer, Unistyles và native media hiện có. Các tên logic Lesson/Sentence/AudioProfile/Job dưới đây cần map vào schema thực tế và migration KittenTTS thực tế nếu đã có. Không tạo DB, player, segmenter hoặc feature tree thứ hai. Tổng hợp cố định 1.0x, chỉ player đổi tốc độ. Không cloud fallback ngầm, không ép tải model khi audio cache sẵn có. Phiên bản/enum/API SDK là thông tin từ tài liệu T14 cũ, phải kiểm tra thật trong spike; không bảo đảm khả dụng hay tương thích. Backup giữ dữ liệu học và audio thuộc hợp đồng nền; model và asset KittenTTS tái tạo được không bắt buộc export.

**Mở rộng:** F05/T07, F06/T09, F08/T12; không thay thế provider cloud cũ hoặc player. Delta chỉ hiệu lực khi triển khai/kích hoạt.

**Task:** T14.01–T14.12 · **Phụ thuộc:** T07, T09, T12 · **Sở hữu:** KittenTTS, model/voice, job/cache, UI và delta backup.

## 1. Mục tiêu và phạm vi

### 1.1 User story

Là người Việt học tiếng Anh, tôi muốn tải một model giọng đọc, lựa chọn giọng rõ ràng và tạo audio từ bài học 5.000–10.000 ký tự ngay trên điện thoại, để có thể nghe, đọc theo và shadowing bất cứ lúc nào, kể cả khi không có mạng hoặc tài khoản dịch vụ TTS.

### 1.2 Trong phạm vi

- Tải, kiểm tra, chọn, sửa lỗi và xóa model KittenTTS; sử dụng offline sau khi đủ tài nguyên.
- Chọn giọng đọc mặc định; nghe thử các giọng bằng cùng một đoạn tiếng Anh; lưu lựa chọn local.
- Tạo audio theo từng câu của bài học, xử lý văn bản dài, hiện tiến độ, tạm dừng, tiếp tục và hủy.
- Lưu WAV và metadata local; tái sử dụng file hợp lệ giữa Reading, Listening, Shadowing, Vocabulary.
- Tích hợp Audio Player hiện tại; hỗ trợ tốc độ, tua, lặp, highlight theo khả năng module hiện có.
- Quản lý dung lượng model/audio, lỗi thiếu tài nguyên, gián đoạn và kiểm thử trên thiết bị thật.

### 1.3 Ngoài phạm vi

Backend, Firebase/Node.js, cloud TTS, API key, đăng nhập, voice cloning, hội thoại nhiều người nói, AI chấm phát âm, dịch văn bản, thêm ngôn ngữ mới, nén audio, background inference khi app bị hệ điều hành suspend/kill, highlight từng từ bắt buộc. Không thay thế database, theme hoặc trình phát hiện có. Không tạo tùy chọn “tắt nối âm” hoặc ép accent nếu engine không hỗ trợ.

### 1.4 Liên kết với các module hiện tại

| Module | T14 cung cấp | Không thay đổi |
|---|---|---|
| Lesson / Reading | Audio theo câu, trạng thái và nguồn phát | Nội dung gốc, đánh dấu từ, ghi chú |
| Listening | Danh sách audio theo đúng thứ tự và timing câu | Player, tốc độ, thanh tua, hành vi phát hiện có |
| Shadowing | Audio mẫu theo câu | Ghi âm, tiến độ, khoảng nghỉ, số lần lặp hiện có |
| Vocabulary | Tạo/phát audio từ và câu ví dụ theo yêu cầu | Dữ liệu từ vựng, nghĩa, IPA, tiến độ ôn tập |
| Settings | Quản lý model, voice, dung lượng | Theme, navigation, cấu hình playback |
| Persistence | Asset, binding, job metadata qua repository | Công nghệ database và migration conventions |

## 2. Lựa chọn SDK và kiểm tra khả thi

SDK tham chiếu chưa xác minh: `@kittentts/react-native@1.2.0`, trạng thái Developer Preview theo bản cũ. Bản cũ mô tả hỗ trợ React Native >= 0.72, iOS >= 15.1, Android API >= 24, đầu ra WAV 24 kHz, inference ONNX local. Không cần tài khoản hoặc API key để tạo audio sau khi model và phonemizer đã sẵn sàng. Có thể cần Internet cho tải tài nguyên lần đầu.

| Model (enum SDK) | Dung lượng tải model tham khảo | Vai trò đề xuất |
|---|---:|---|
| `KittenModel.NanoInt8` | ~28 MB | Lựa chọn gợi ý khi cài lần đầu |
| `KittenModel.Nano` | ~59 MB | Tùy chọn Nano không lượng tử hóa |
| `KittenModel.Micro` | ~44 MB | Thử nghiệm cân bằng chất lượng |
| `KittenModel.Mini` | ~83 MB | Thử nghiệm ưu tiên chất lượng |

Dung lượng là ước tính theo SDK; tài nguyên phonemizer, voices, file tạm và kích thước sau giải nén có thể làm tăng tổng dung lượng. UI phải dùng kích thước thực tế khi có. Không tự tải tất cả model; chưa tải model nào thì activeModel = null.

Voice registry tham chiếu (mô tả từ nhà cung cấp, không phải đánh giá chất lượng đã kiểm chứng):

| Voice | Mô tả hiển thị gợi ý |
|---|---|
| Bella | Ấm áp, biểu cảm |
| Jasper | Rõ ràng, hội thoại |
| Luna | Nhẹ nhàng |
| Bruno | Trầm, đều |
| Rosie | Sáng, thân thiện |
| Hugo | Dứt khoát |
| Kiki | Năng động |
| Leo | Tự nhiên, thư giãn |

Jasper là voice mặc định **đề xuất thử nghiệm**, không khẳng định ít nối âm nhất. Không tự gắn nhãn accent hoặc giới tính nếu chưa có metadata xác thực. Không hardcode danh sách khác với enum/capabilities thực tế của SDK; mapping ID ổn định trong adapter.

### 2.1 Spike bắt buộc trước UI (Go/No-Go)

1. Kiểm tra min SDK, kiến trúc RN, native modules, package manager và dependency hiện tại. Pin version trong lockfile; không tự nâng version RN/minSDK hoặc chuyển sang Expo.
2. Cài SDK bằng package manager hiện tại, chạy native build; iOS cập nhật Pods theo repo. Không đăng ký ONNX Runtime thủ công hoặc thêm thư viện player riêng cho SDK.
3. Tạo WAV một câu bằng Nano INT8, lưu app-private storage; dùng Audio Player hiện tại phát WAV local thực tế và thử điều chỉnh tốc độ.
4. Restart app, bật airplane mode và khởi tạo lại engine, tạo một câu mới. Xác nhận không phát sinh network request tổng hợp.
5. Benchmark thử ít nhất hai model và vài voice; đo RAM, thời gian, độ rõ. Kiểm tra SDK có API thật cho model cache, progress và dispose; xác định cách phát danh sách file/timeline hiện có.
6. Nếu native build, offline init hoặc player không tương thích: ghi blocker và dừng mở rộng UI giả. Đề xuất bản sửa tối thiểu; không tự thêm backend hay đổi engine.

## 3. Kiến trúc và luồng tổng quát

```mermaid
flowchart TD
  A[Reading / Listening / Shadowing / Vocabulary] --> B[TTS Service]
  S[Audio & Voice Settings] --> B
  B --> M[Model Manager / Voice Registry]
  B --> T[Text Processor]
  T --> Q[Generation Queue]
  M --> K[KittenTTS Adapter]
  Q --> C{Cache hợp lệ?}
  C -- Không --> K
  K --> F[WAV local + metadata]
  C -- Có --> F
  F --> P[Audio Player hiện có]
  P --> A
```

- UI gọi service/hook; không import trực tiếp KittenTTS vào màn hình.
- Adapter chỉ biết model, voice, text và tốc độ tổng hợp cố định; không biết lesson UI hay tốc độ phát.
- Engine instance được tái sử dụng, tối đa một inference đang chạy. Mọi yêu cầu preview/vocabulary/lesson cùng qua một scheduler, tránh tranh tài nguyên.
- SDK quản lý file model và phonemizer. App quản lý file audio và dữ liệu liên kết.
- Không gửi text ra Internet. Cho phép tải model trực tiếp từ nguồn SDK chính thức sau khi người dùng yêu cầu; không dựng BE.

### 3.1 Luồng sử dụng lần đầu

Settings > Audio & Voice > chọn model > xem dung lượng, xác nhận tải > tải thành công > khởi tạo engine > nghe thử giọng > lưu mặc định > mở bài học > Generate audio > chọn model/voice > tạo câu đầu tiên > nghe ngay > hoàn thành bài > lần sau nghe offline từ cache.

Nếu vào bài học trước khi tải model: nút Generate audio mở màn hình model và truyền context quay lại bài; sau khi tải thành công chỉ quay lại sheet xác nhận, không tự tạo bài dài ngoài ý muốn. Nếu bài đã có audio local, cho phát ngay kể cả chưa có model.

## 4. UI/UX — quy định bắt buộc

### 4.1 Design system

Đọc tài liệu theme hiện tại trước khi code. Sử dụng semantic tokens cho background/surface/text/primary/border/success/error; typography, radius, spacing, elevation và icon hiện có. Không hardcode mã màu trong feature. Không tạo theme mới.

- Screen container, header/back, safe area, bottom sheet, button, input, toast, confirm dialog, list item, skeleton dùng shared components hiện có.
- CTA chính đặt cuối màn hình/sheet, không che nội dung hoặc vùng điều hướng hệ thống; danh sách cuộn được. Hỗ trợ text scaling, accessibility label cho icon-only, trạng thái không chỉ phân biệt bằng màu.
- Sử dụng i18n hiện có. Wireframe minh họa tiếng Việt; nếu repo dùng tiếng Anh, ánh xạ copy sang locale tương ứng, không trộn ngôn ngữ UI tùy tiện.
- Loading có thông tin trạng thái; chỉ khóa thao tác xung đột, không khóa toàn app trong inference. Không hiển thị ETA hoặc % tải giả.
- Không có mục Reading Style hoặc Speaking Speed trong TTS Settings/Generate Sheet. Dùng tốc độ sẵn có trên player; khoảng nghỉ/lặp giữ tại màn luyện tập tương ứng.

### 4.2 Screen map

| ID | Màn hình / component | Entry point |
|---|---|---|
| T14-S01 | Audio & Voice Settings | Settings |
| T14-S02 | Offline Voice Models | S01 / bài chưa có model |
| T14-S03 | Voice Selection & Preview | S01 / Generate Sheet |
| T14-S05 | Generate Lesson Audio (sheet) | Lesson detail / Listening |
| T14-S06 | Audio Status & Generation Progress (card) | Lesson detail |
| T14-S07 | Audio Player integration | Player hiện có |
| T14-S08 | Audio Storage Management | S01 |

Giữ S04 ở trạng thái retired để không làm nhầm tham chiếu bản cũ. Không triển khai route S04.

### 4.3 T14-S01 — Audio & Voice Settings

```text
┌───────────────────────────────────┐
│ ←  Âm thanh & giọng đọc            │
│ ┌───────────────────────────────┐ │
│ │ KittenTTS             Sẵn sàng │ │
│ │ Model: Nano INT8               │ │
│ │ Giọng mặc định: Jasper         │ │
│ └───────────────────────────────┘ │
│ Model offline                   › │
│ Chọn và nghe thử giọng          › │
│ Dung lượng audio                › │
│                                   │
│ Tạo audio ngay trên thiết bị.      │
│ Tốc độ chỉnh tại trình phát.       │
└───────────────────────────────────┘
```

| Thành phần | Hành vi |
|---|---|
| Engine status card | Chưa cài / đang chuẩn bị / sẵn sàng / đang tạo / lỗi; model và voice thực tế |
| Model offline | Mở S02; nếu chưa cài, nhãn “Tải model” |
| Chọn và nghe thử | Mở S03; khi chưa có model cho chọn mặc định nhưng preview phải tải model trước |
| Dung lượng | Mở S08, hiển thị tổng thực đo hoặc đang tính |

State: loading kiểm tra SDK cache; empty chưa cài có CTA tải; ready hiển thị model; busy chỉ chặn thao tác đổi/xóa model; error có nút thử lại hoặc quản lý model. Không tự khởi tạo engine nặng khi chỉ mở Settings.

### 4.4 T14-S02 — Offline Voice Models

```text
┌───────────────────────────────────┐
│ ← Model giọng đọc offline         │
│ Đã tải: 1 model · 30 MB            │
│ ┌───────────────────────────────┐ │
│ │ Nano INT8            Đang dùng │ │
│ │ ~28 MB · 8 giọng               │ │
│ │ Model nhỏ, phù hợp cài lần đầu │ │
│ └───────────────────────────────┘ │
│ ┌───────────────────────────────┐ │
│ │ Micro                 ~44 MB  │ │
│ │ Cân bằng chất lượng và size    │ │
│ │ [ Tải model ]                  │ │
│ └───────────────────────────────┘ │
│ Nano FP32 ...                     │
│ Mini ...                          │
└───────────────────────────────────┘
```

Mỗi card: tên, mô tả, kích thước dự kiến/thực tế, trạng thái, CTA phù hợp. Không hiển thị progress giả; progress có thể indeterminate nếu SDK không cung cấp tổng bytes.

| Trạng thái | CTA / phản hồi |
|---|---|
| NOT_INSTALLED | Tải model; xác nhận nếu mạng di động theo chính sách app |
| DOWNLOADING | Thanh tiến độ; nếu SDK không hỗ trợ cancel thật, không hiển thị nút hủy tải |
| INSTALLED | Sử dụng model / Xóa |
| INITIALIZING | Đang chuẩn bị; giữ model cũ nếu khởi tạo mới thất bại |
| ACTIVE | Đang dùng; không xóa trực tiếp |
| INVALID / ERROR | Sửa lỗi hoặc tải lại; hiện lý do dễ hiểu |

Nghiệp vụ: kiểm tra dung lượng kể cả file tạm và tài nguyên phụ; không tải lại cache hợp lệ; không đánh dấu ready nếu thiếu voices/phonemizer. Chỉ một model active; nếu job đang chạy, yêu cầu pause/cancel tại ranh giới câu trước khi đổi. Không tự đổi model của job đang tồn tại. Xóa model inactive phải xác nhận, không xóa WAV, không làm mất phonemizer dùng chung. Khi mất mạng tải lần đầu, giữ trạng thái lỗi và retry; không tự tải lại khi đã offline-ready.

### 4.5 T14-S03 — Voice Selection & Preview

```text
┌───────────────────────────────────┐
│ ← Chọn giọng đọc                   │
│ Model: Nano INT8                  │
│ ┌───────────────────────────────┐ │
│ │ Learning English takes time.  │ │
│ │ Practice a little every day.   │ │
│ └───────────────────────────────┘ │
│ (✓) Jasper · Rõ ràng         ▶    │
│ ( ) Bella  · Ấm áp           ▶    │
│ ( ) Luna   · Nhẹ nhàng        ▶    │
│ ( ) Bruno  · Trầm, đều        ▶    │
│ ...                               │
│ [ Lưu giọng mặc định ]             │
└───────────────────────────────────┘
```

- Voice card dùng radio selection, tên, mô tả và nút nghe thử độc lập. Nhấn preview không tự chọn voice; nhấn card không tự phát.
- Preview dùng đúng model được hiển thị và cùng đoạn sample ở 1.0x; cache riêng theo nội dung/model/voice. Không phát hai preview cùng lúc; phối hợp audio focus với player hiện tại, dừng preview khi rời màn hình. Nếu đang tạo bài dài, preview xếp ưu tiên sau câu hiện tại; hiển thị “Đang chờ”.
- Nút Lưu cập nhật mặc định global nếu đi từ Settings; nếu đi từ Generate Sheet thì trả lựa chọn về sheet, không sửa mặc định global.
- States: loading/queued, playing (nút stop), selected, error retry, unavailable khi thiếu model. Không khẳng định voice nào ít nối âm khi chưa nghe thử.

### 4.6 T14-S05 — Generate Lesson Audio Bottom Sheet

```text
┌───────────────────────────────────┐
│             ━━━                   │
│ Tạo audio bài học                 │
│ Daily Habits                      │
│ 6.420 ký tự · 48 câu               │
│ Model       [ Nano INT8        ▾ ]│
│ Giọng đọc   [ Jasper           ▾ ]│
│ Đã có 20/48 câu theo cấu hình này │
│ Còn cần tạo: 28 câu                │
│                                   │
│ Tạo trên thiết bị. Tốc độ nghe     │
│ được chỉnh tại trình phát.         │
│ [ Tạo audio còn thiếu ]           │
└───────────────────────────────────┘
```

| Field | Quy tắc |
|---|---|
| Lesson info | Read-only, lấy số ký tự/câu thực tế |
| Model | Chọn model đã tải, mặc định từ settings; chưa tải dẫn S02 |
| Voice | Chọn theo capabilities, mặc định từ settings |
| Cache summary | Kiểm tra theo snapshot model/voice/revision; tính lại khi đổi lựa chọn |
| CTA | Tạo các câu còn thiếu; nếu toàn bộ đã có thì “Nghe audio” |

Mặc định tạo đủ cả bài bằng cách chỉ tổng hợp phần thiếu; không có nút ép tạo lại file đã hợp lệ trong MVP. Nếu người dùng cần sửa audio lỗi, đánh dấu asset invalid hoặc xóa binding/cache theo quy tắc ở mục 8 trước khi retry. Không có synthesis speed, playback speed, preset hoặc repeat count ở sheet. Thay đổi model/voice cho bài chỉ ảnh hưởng bài đó; không cập nhật global settings.

Nút tạo bị disabled khi text rỗng, đang kiểm tra cache, model chưa hợp lệ, dung lượng không đủ hoặc đã có job tương đương. Khi đã có job, dẫn tới card S06 thay vì tạo trùng. Khi đóng sheet chưa xác nhận, không tạo job.

### 4.7 T14-S06 — Audio Status & Generation Progress

```text
┌───────────────────────────────────┐
│ Audio bài học                    │
│ Jasper · Nano INT8               │
│ Đang tạo audio            42%    │
│ ████████░░░░░░░░░░░░              │
│ 20/48 câu đã sẵn sàng             │
│ Đang xử lý câu 21                │
│ [ Nghe phần đã có ]               │
│ [ Tạm dừng ]           [ Hủy ]    │
└───────────────────────────────────┘
```

| Status | UI và thao tác |
|---|---|
| NONE | Chưa có audio; CTA Tạo audio |
| QUEUED | Đang chờ; hủy |
| RUNNING | % câu đã có audio, câu hiện tại; nghe phần sẵn sàng, pause/hủy |
| PAUSING / CANCELLING | Đang dừng sau câu hiện tại; không nhận thao tác xung đột |
| PAUSED / INTERRUPTED | Tiến độ đã lưu; tiếp tục hoặc hủy |
| PARTIAL / FAILED | Hiển thị số câu sẵn sàng/lỗi; nghe phần có, thử lại phần thiếu |
| CANCELLED | Giữ các câu đã tạo; nút tạo phần còn thiếu |
| READY | Nghe audio; menu đổi giọng/model hoặc quản lý audio |
| STALE | Nội dung bài đã sửa; giữ file cũ hợp lệ, đề nghị tạo phần thiếu theo revision mới |

`READY` chỉ khi mọi câu thuộc cấu hình active của bài đều có asset hợp lệ. Không coi job cancelled là đã hoàn thành. Audio cũ vẫn có thể được giữ làm phiên bản trước; khi đổi cấu hình chưa xong không tự trộn nhiều giọng trong cùng playlist. Có thể nghe playlist cũ hoặc phần liên tục đã sẵn sàng của playlist mới, hiển thị rõ phiên bản.

### 4.8 T14-S07 — Tích hợp Audio Player hiện tại

**Không xây dựng màn hình player mới.** Wireframe dưới đây chỉ chỉ ra điểm tích hợp, không thay layout hiện có.

```text
┌───────────────────────────────────┐
│ Player hiện có                    │
│ Daily Habits · Jasper · Offline   │
│ Câu 3/48                          │
│ Learning English takes time.      │
│ ━━━━━━━━━━━●━━━━━━━━━━  02:15     │
│      ⏮        ▶        ⏭   0.75x │
│ Tốc độ / lặp / tua: dùng sẵn       │
└───────────────────────────────────┘
```

- Nguồn phát là WAV local qua player hiện có (URI/path đúng platform). Nếu player đã hỗ trợ queue, đưa các segment theo thứ tự; nếu chỉ hỗ trợ file đơn, bổ sung adapter tối thiểu hoặc ghép lossless đúng header WAV tại tầng audio sau khi đánh giá. Không nối bytes WAV thô hoặc tự phát bằng SDK `speak()` song song.
- Timeline lưu theo thời lượng media gốc; offset câu = tổng duration của segment trước. Seek map đến đúng file/câu và offset trong file; đồng bộ highlight từ event vị trí thực, không tính bằng timer giả.
- Tốc độ hiện tại áp dụng ngay và được giữ khi chuyển câu/segment, không reset vị trí hoặc trạng thái play/pause. Không gọi TTS hay tạo file mới. Ưu tiên giữ cao độ nếu player hỗ trợ; ghi rõ giới hạn nếu không.
- Khi câu tiếp theo chưa sẵn sàng, pause và hiển thị chờ, cho phép yêu cầu ưu tiên câu đó. Không bỏ qua câu im lặng hoặc đánh dấu đã nghe khi chưa phát.
- Duy trì hành vi repeat, audio focus, interruption, nền và resume của module hiện có; không mở rộng background inference trong T14.

### 4.9 T14-S08 — Audio Storage Management

```text
┌───────────────────────────────────┐
│ ← Dung lượng audio                │
│ Tổng: 186 MB                      │
│ Audio bài học       116 MB        │
│ Model AI             44 MB        │
│ Từ vựng / preview    26 MB        │
│                                   │
│ Daily Habits · 48 câu      [ ⋯ ]  │
│ Travel English · 32 câu    [ ⋯ ]  │
│                                   │
│ [ Dọn audio không sử dụng ]       │
│ [ Quản lý model ]                 │
└───────────────────────────────────┘
```

Các số trên chỉ minh họa. Thống kê byte vật lý theo asset duy nhất, không cộng trùng file dùng chung. Có thể phân nhóm “Dùng chung” nếu một asset có nhiều loại owner. Hiển thị dung lượng có thể thu hồi khi xóa binding của bài, không hứa xóa toàn bộ bytes nếu còn reference khác.

Xóa audio bài: xác nhận, dừng playback/job liên quan hoặc chặn nếu đang dùng, xóa binding phù hợp; chỉ xóa file khi không còn owner hoặc job/player pin. Không xóa lesson, note, từ vựng hay tiến độ học. Dọn cache chỉ xóa asset không còn tham chiếu và file tạm không hoạt động. Có empty/loading/error và thông báo kết quả thực tế.

## 5. Business rules

| ID | Quy tắc |
|---|---|
| BR-01 | Chỉ tạo audio tiếng Anh trong T14; nội dung song ngữ chỉ lấy phần tiếng Anh theo trường dữ liệu hiện có, không tự dịch hoặc loại bỏ từ. |
| BR-02 | Chưa có model chỉ chặn inference; audio local sẵn có vẫn nghe offline. |
| BR-03 | Mọi lần tổng hợp, kể cả preview/vocabulary, dùng 1.0x. Playback rate không đi xuống TTS service. |
| BR-04 | Audio gắn với text, model version, voice, phiên bản pipeline. Đổi tốc độ/volume/repeat/pause không đổi cache. |
| BR-05 | Cấu hình mặc định dùng khi tạo mới; đổi global model/voice không tự thay audio bài cũ. |
| BR-06 | Job snapshot bất biến; đổi model/voice/revision tạo job khác hoặc tái sử dụng cache tương ứng. |
| BR-07 | Một inference đang chạy, ưu tiên yêu cầu tương tác sau segment hiện tại; chống trùng theo cache key và job signature. |
| BR-08 | Lưu từng câu sau khi validate; lỗi câu sau không làm mất file câu trước. |
| BR-09 | Pause/cancel tại ranh giới câu; không giả định SDK có thể ngắt inference tức thời. |
| BR-10 | App bị kill: đánh dấu job running/pausing/cancelling cũ interrupted, đối soát disk và resume phần thiếu khi user yêu cầu. |
| BR-11 | Khi bài bị sửa hoặc xóa trong lúc gen, không attach output vào revision không còn hiệu lực; giữ asset nếu dùng chung. |
| BR-12 | Không xóa model đang active/job đang dùng. Xóa model không xóa audio đã tạo. |
| BR-13 | Mọi thao tác xóa có confirmation; bảo vệ asset đang phát hoặc được job giữ. |
| BR-14 | Không hứa giảm nối âm bằng giảm tốc độ. Ưu tiên chọn voice/model sau đánh giá nghe thật. |

## 6. Xử lý nội dung dài và hàng đợi

### 6.1 Sentence segmentation

Ưu tiên segmenter hiện có để tránh lệch sentenceId giữa Reading và Shadowing. Nếu chưa có, bổ sung processor versioned; giữ nguyên text gốc và offset theo UTF-16 (hoặc chuẩn offset hiện có, phải thống nhất toàn app). Không dùng đơn thuần `split('.')`.

| Trường hợp test | Kết quả mong đợi |
|---|---|
| `Mr. Smith is here. He is a teacher.` | Hai câu, không cắt sau Mr. |
| `It costs $10.50. I bought it.` | Không cắt giữa 10.50 |
| `I live in the U.S. Do you?` | Nhận biết viết tắt và ranh giới câu cuối |
| `She said, "Hello!" Then she left.` | Giữ dấu ngoặc kép, thứ tự và offset |
| Xuống dòng/Unicode/space thừa | Không mất nội dung; normalize bản dành cho TTS riêng |
| Một câu quá dài | Chia chunk nội bộ theo giới hạn token SDK; vẫn cùng sentenceId |

Mục tiêu bài 5.000–10.000 ký tự, không coi là giới hạn SDK cố định. Kiểm tra token limit của model; không cắt giữa từ. Nếu nhiều chunk tạo thành một câu, ưu tiên SDK trả WAV hợp lệ cho cả câu hoặc lưu manifest chunk; không ghi nối nhiều WAV header thành một file. MVP ưu tiên một WAV cho một câu logic.

### 6.2 Generation algorithm

1. Lấy revision bài, sentence list, snapshot provider/model/version/voice; validate input, language, model và storage.
2. Tính cache key cho từng câu, validate file thật. Reuse asset ready hoặc tạo item pending.
3. Nếu tất cả ready, tạo/khôi phục binding playlist và trả ready không cần engine.
4. Enqueue job hoặc reuse job trùng. Khởi tạo đúng model đã cài, một instance. Không tự download ngoài luồng user xác nhận.
5. Lấy item ưu tiên, kiểm tra revision và cache lần nữa; khóa cache key để dedupe.
6. Gọi adapter tạo WAV tốc độ 1.0. Ghi file tạm vào cùng filesystem, kiểm tra WAV header, duration > 0, size hợp lệ; rename/move sang path cuối.
7. Lưu asset, binding và trạng thái item bằng transaction khi database hỗ trợ. Nếu crash giữa file và DB, reconcile orphan hoặc missing record khi startup. Không báo ready trước khi file hợp lệ.
8. Giải phóng PCM/base64/buffer. Cập nhật số câu đã hoàn thành, báo UI. Chuyển item kế tiếp hoặc thực hiện pause/cancel.
9. Nếu lỗi một câu, ghi item failed; cho retry riêng. Lỗi fatal như model hỏng/storage đầy dừng job; không retry vô hạn. Job hoàn thành chỉ khi mọi item ready.

### 6.3 Job state machine

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running
  queued --> cancelled
  running --> pausing
  pausing --> paused
  paused --> queued: Resume
  running --> cancelling
  cancelling --> cancelled
  paused --> cancelled
  running --> completed: All ready
  running --> failed: Error
  running --> interrupted: App terminated
  pausing --> interrupted
  cancelling --> interrupted
  interrupted --> queued: Resume missing
  failed --> queued: Retry missing
```

Progress = số item có asset hợp lệ / tổng item * 100, bao gồm cache hit; hiển thị số câu thiếu thực tế. Dùng trạng thái item `pending`, `running`, `ready`, `failed`. Khi resume, reset running cũ thành pending sau reconcile. Chỉ tự tiếp tục trong cùng foreground session nếu policy đã có; không tự resume job dài sau app restart ngoài ý muốn.

## 7. Thiết kế dữ liệu (logical schema)

Ánh xạ vào persistence/repository hiện tại. GStudy đã có Material/Segment/AudioAsset/player; ánh xạ lessonId → materialId, contentRevision → contentVersion, sentenceId → segmentId; không tạo LessonSentence riêng. Các interface dưới chỉ là hợp đồng logic minh họa, migration/source thực tế quyết định mapping vật lý; không đặt trước số version; không đổi UTC ISO hoặc owner scope. Dùng migration không phá dữ liệu và transaction theo convention.

```typescript
interface TTSSettings {
  providerId: 'kitten';
  activeModelId: string | null;
  defaultVoiceId: string;
  languageCode: 'en';
}

interface TTSModelRecord {
  id: string;
  providerId: string;
  modelVersion: string;
  status: 'not_installed' | 'downloading' | 'installed' | 'invalid' | 'error';
  sizeBytes?: number;
  downloadedAt: string | null; // UTC ISO
  lastUsedAt: string | null; // UTC ISO
}

// Dùng Segment hiện có, giữ contentVersion và offset UTF-16.

interface SynthesisConfig {
  providerId: string;
  modelId: string;
  modelVersion: string;
  voiceId: string;
  languageCode: string;
  pipelineVersion: string;
}

interface AudioAsset {
  id: string;
  cacheKey: string; // unique
  config: SynthesisConfig;
  textHash: string;
  relativePath: string;
  format: 'wav';
  durationMs: number; // media duration at 1x
  sampleRate: number;
  sizeBytes: number;
  status: 'ready' | 'invalid';
  createdAt: string; // UTC ISO
  lastUsedAt: string; // UTC ISO
}

interface LessonAudioProfile {
  id: string;
  lessonId: string;
  contentRevision: number; // Material.contentVersion
  config: SynthesisConfig;
  isActive: boolean;
  createdAt: string; // UTC ISO
}

interface AudioBinding {
  id: string;
  ownerId: string; // local profile, theo Data Contract
  targetType: 'lesson_sentence' | 'vocabulary' | 'example' | 'voice_preview';
  targetId: string; // ID đối tượng được liên kết; không phải ownerId
  profileId: string | null;
  audioAssetId: string;
  configHash: string;
}

interface TTSJob {
  id: string;
  lessonId: string;
  profileId: string;
  contentRevision: number; // Material.contentVersion
  configSnapshot: SynthesisConfig;
  status: 'queued' | 'running' | 'pausing' | 'paused' | 'cancelling' |
    'cancelled' | 'interrupted' | 'failed' | 'completed';
  totalSentences: number;
  createdAt: string; // UTC ISO
  updatedAt: string; // UTC ISO
  errorCode?: string;
}

interface TTSJobItem {
  id: string;
  jobId: string;
  sentenceId: string;
  index: number;
  cacheKey: string;
  status: 'pending' | 'running' | 'ready' | 'failed';
  audioAssetId?: string;
  attempts: number;
  errorCode?: string;
}
```

Ràng buộc: cacheKey unique trong owner scope; job item unique (jobId, sentenceId); binding lesson unique (ownerId, profileId, targetType, targetId); một profile active cho lesson/revision; foreign keys hoặc kiểm tra nhất quán tương đương. Các counter progress nên derive từ item, nếu lưu để tối ưu phải cập nhật cùng transaction. Model status persisted là hint, phải đối soát bằng SDK trước khi dùng.

Default: provider kitten, activeModelId null (gợi ý NanoInt8), defaultVoiceId Jasper, languageCode en. Không có synthesisSpeed, playbackSpeed, readingStyle, sentencePauseMs, repeatCount trong TTSSettings. Không xóa những trường tương ứng của Audio Player/Shadowing hiện tại.

## 8. Cache và filesystem

```typescript
// Canonical stable encoding; pipelineVersion bao gồm policy synthesis 1.0x,
// version text processor/phonemizer và định dạng đầu ra.
const cacheKey = sha256(JSON.stringify([
  config.providerId, config.modelId, config.modelVersion,
  config.voiceId, config.languageCode, config.pipelineVersion,
  normalizedText,
]));
```

Không thêm lessonId, playback speed, volume, repeat hoặc pause vào cache key. Nếu đổi chính sách synthesis, bump pipelineVersion; không nhận nhầm file được gen ở tốc độ khác nếu có dữ liệu từ bản thử nghiệm cũ. Không làm mất khác biệt văn bản ảnh hưởng phát âm do normalize quá mức.

| Thao tác | Hành vi |
|---|---|
| Đổi tốc độ / lặp / khoảng nghỉ / âm lượng | Không inference, không file mới, không invalid cache |
| Đổi model/voice | Chỉ gen phần chưa có cache đúng cấu hình |
| Sửa 1 câu | Re-segment revision mới; reuse các câu unchanged theo cache key |
| Xóa model | File audio giữ nguyên |
| File mất hoặc hỏng | Invalid asset, tạo lại khi cần nếu model sẵn sàng |
| Xóa bài / từ vựng | Bỏ binding liên quan, giữ file còn reference |

```text
AppPrivateStorage/
  KittenTTS/                    # SDK quản lý model/phonemizer
  gstudy/audio/
    assets/ab/<cache-key>.wav  # đường dẫn tương đối trong DB
    temp/<job-item-id>.tmp
```

Không lưu Base64 trong DB, không lưu tuyệt đối đường dẫn sandbox dễ thay đổi. Không xin quyền truy cập toàn bộ storage nếu app-private directory đủ. Không ghi raw lesson text vào crash/analytics logs. Reconcile file khi startup theo batch, không scan/block UI quá lâu.

WAV PCM mono 16-bit 24 kHz nếu SDK xuất đúng định dạng này: ~2,88 MB/phút (decimal MB); bài 10 phút ~28,8 MB. Dùng số byte thực tế để quản lý dung lượng, không giả định tất cả WAV cùng bit depth. MVP giữ WAV, chưa thêm ffmpeg/encoder.

## 9. Tích hợp nghiệp vụ học tập

| Điểm tích hợp | Hành vi chi tiết |
|---|---|
| Reading | Audio card ở chi tiết bài; nút nghe câu lấy binding đúng profile; highlight câu theo event player. Tap từ vẫn giữ luồng note/lookup hiện có. |
| Listening | Playlist theo index; play toàn bài hoặc câu theo khả năng player. Khi thiếu câu, pause/hiện CTA gen; không dùng cloud fallback. |
| Shadowing | Phát mẫu đúng sentenceId, sau đó chuyển phase nhắc lại/ghi âm hiện có. Tốc độ, khoảng nghỉ và repeat lấy từ Shadowing/player; không tạo lại WAV. Tôn trọng audio focus khi ghi âm. |
| Vocabulary | Tap loa phát cache hoặc tạo theo yêu cầu, spinner ngay icon; tap liên tục dedupe. Preview từ và ví dụ có owner riêng. Thiếu model đưa S02; nếu đang gen bài dài thì queue ưu tiên, không bật engine thứ hai. |

Không thay đổi thuật toán học, chấm điểm, progress hoặc schema recording ngoài phần mapping audio mẫu thật sự cần. T14 không chấm phát âm và không tự sinh audio hàng loạt cho toàn bộ từ vựng chỉ vì đổi voice mặc định.

## 10. Thiết kế kỹ thuật và cấu trúc mã

```typescript
interface TTSSynthesisRequest {
  text: string;
  config: SynthesisConfig;
}
interface TTSSynthesisResult {
  // Chỉ một biểu diễn binary/temporary path theo filesystem thực tế.
  temporaryWavPath: string;
  durationMs: number;
  sampleRate: number;
  sizeBytes: number;
}
interface TTSProvider {
  readonly id: string;
  initialize(config: SynthesisConfig): Promise<void>;
  getVoices(modelId: string): Promise<readonly TTSVoice[]>;
  synthesize(request: TTSSynthesisRequest): Promise<TTSSynthesisResult>;
  dispose(): Promise<void>;
}
interface TTSVoice { id: string; name: string; description?: string }
```

API minh họa theo SDK 1.2.0; Codex kiểm tra declarations của version thực tế trước khi copy:

```typescript
import { KittenTTS, KittenModel, KittenVoice } from '@kittentts/react-native';

// Chỉ thực hiện sau khi người dùng tải model và cache được kiểm tra.
const engine = await KittenTTS.create({ model: KittenModel.NanoInt8, speed: 1.0 });
try {
  const result = await engine.generate('Learning English takes time.', KittenVoice.Jasper, 1.0);
  // result.wavBase64() là một cách lấy WAV theo SDK;
  // ghi vào filesystem hiện có, ưu tiên bytes nếu phù hợp, không lưu base64 trong DB.
} finally {
  await engine.dispose(); // POC; production reuse engine theo vòng đời, không dispose mỗi câu.
}
```

Bản cũ nêu các API chưa xác minh: `isModelDownloaded`, `getModelCacheInfo`, `predownload`, `redownloadModel`, `clearModelCache` theo tài liệu. Dùng adapter bao bọc những API thực có; kiểm tra tài nguyên chung và tiến độ callback. Không dùng SDK player `speak()` vì app đã có player.

Cấu trúc theo Engineering: Domain port/use case, Data repository/migration, Infrastructure KittenTTS/native/file adapter, DI composition, Presentation screen/hook/styles và component riêng; không tạo `src/features/tts` song song với base.

## 11. Error handling

| Error code (app-level) | UI / recovery |
|---|---|
| MODEL_NOT_INSTALLED | Dẫn S02, vẫn phát audio có sẵn |
| NETWORK_UNAVAILABLE / DOWNLOAD_FAILED | Chỉ ảnh hưởng tải model; retry theo thao tác người dùng |
| MODEL_INVALID / ENGINE_INIT_FAILED | Repair hoặc chọn model khác, giữ audio cũ |
| INSUFFICIENT_STORAGE | Dừng an toàn, mở S08; resume khi đủ chỗ |
| UNSUPPORTED_LANGUAGE / EMPTY_TEXT | Không enqueue, thông báo rõ |
| SYNTHESIS_FAILED | Giữ phần đã tạo, retry item còn thiếu |
| AUDIO_FILE_MISSING / INVALID_WAV | Mark invalid, tạo lại theo yêu cầu |
| GENERATION_INTERRUPTED | Reconcile và nút tiếp tục |
| ENGINE_BUSY | Xếp hàng, hiển thị đang chờ |
| CONTENT_REVISION_CHANGED | Không publish binding cũ lên nội dung mới; yêu cầu tạo phần thiếu |
| PLAYBACK_FAILED | Retry player / kiểm tra file; không gen lại nếu WAV vẫn hợp lệ |

Các mã lỗi trên là mapping nội bộ, không giả định trùng enum của SDK. Không hiển thị stack trace; log code và metadata kỹ thuật không chứa nội dung riêng tư.

## 12. Thứ tự triển khai và subtask

| ID | Nội dung | Điều kiện hoàn thành / phụ thuộc |
|---|---|---|
| T14.01 | SDK spike | Native build + WAV + player + airplane mode; gate trước UI |
| T14.02 | Provider/service abstraction | Adapter, engine lifecycle, typed errors; sau .01 |
| T14.03 | Model management | S01/S02, download/cache/repair/delete; sau .02 |
| T14.04 | Voice registry & preview | S03, cache preview, save selection; sau .02–.03 và cache .07 |
| T14.05 | Sentence segmentation | Reuse segmenter, offset, revision, test văn bản dài |
| T14.06 | Generation queue | Snapshot, priority, persist, pause/cancel/resume; sau .05 và .07 |
| T14.07 | Audio cache & storage | Schema/migration, file atomic, dedupe, reconciliation; sau .02 |
| T14.08 | Existing Audio Player | Local WAV source, timeline, rate, focus; sau .01/.07 |
| T14.09 | Reading & Listening | S05/S06, playlist, highlight; sau .05–.08 |
| T14.10 | Shadowing & Vocabulary | Reuse sample/audio on demand; sau .07–.09 |
| T14.11 | Storage Management | S08, reference-safe deletion; sau .07 |
| T14.12 | QA & benchmark | Functional, offline, lifecycle, theme, performance; sau các mục trên |

Thứ tự thực thi đề xuất: .01 → .02 → .03 → .05 → .07 → .04 → .06 → .08 → .09 → .10 → .11 → .12. Không triển khai .04/.06 trước lớp cache cần thiết.

## 13. Acceptance criteria và test cases

Các tiêu chí dưới đây là bắt buộc trừ khi ghi rõ optional. Trước khi có kết quả kiểm thử, tất cả đều ở trạng thái pending, không tự tick.

| ID | Given / When | Then |
|---|---|---|
| AC-01 | App chưa tải model; mở Settings | Hiện chưa cài, không tự download, có CTA đúng |
| AC-02 | Chọn model, có mạng và đủ chỗ | Hiện progress thật, xác minh model/voices/phonemizer trước installed |
| AC-03 | Mất mạng khi tải lần đầu | UI báo lỗi, retry được, không coi file thiếu là ready |
| AC-04 | Đã tải model; restart và bật airplane mode | Khởi tạo và tạo câu mới thành công, không gọi cloud |
| AC-05 | Đổi model khi engine idle | Khởi tạo đúng model, dispose engine cũ, audio trước vẫn phát được |
| AC-06 | Job đang chạy; đổi/xóa model | Chặn thao tác xung đột; không xóa tài nguyên đang dùng |
| AC-07 | Mở voice selection; nghe từng voice | Có đủ voice SDK hỗ trợ, cùng sample, chỉ một preview đang phát |
| AC-08 | Lưu voice mặc định; restart | Khôi phục cấu hình; không tự tạo lại audio cũ |
| AC-09 | Tạo bài 5.000 và 10.000 ký tự | Đủ câu đúng thứ tự, WAV hợp lệ; UI không treo/crash |
| AC-10 | Có câu viết tắt/số thập phân/câu rất dài | Không mất chữ, offset hợp lệ, chunk đúng câu logic |
| AC-11 | Job đang gen; câu đầu đã xong | Nghe được phần ready; progress phản ánh dữ liệu thực |
| AC-12 | Pause/cancel giữa câu | Dừng sau ranh giới an toàn, giữ file hợp lệ, không tiếp tục câu mới |
| AC-13 | Kill app giữa job; mở lại | Interrupted, reconcile; resume chỉ xử lý item thiếu |
| AC-14 | Gen lại cùng text/model/voice/pipeline | Cache hit, không inference hoặc file trùng |
| AC-15 | Đổi tốc độ liên tục khi play và pause | Không tạo job, inference, file mới hay đổi cacheKey; giữ vị trí và trạng thái |
| AC-16 | Đổi tốc độ rồi chuyển câu/seek | Rate giữ đúng; timeline và highlight theo media position thực |
| AC-17 | Reading, Listening, Shadowing cùng profile | Dùng chung asset; lặp/khoảng nghỉ không tạo lại WAV |
| AC-18 | Nhấn loa từ vựng liên tục | Dedupe, phát một lần theo UI; lần sau reuse cache |
| AC-19 | Sửa một câu trong bài | Revision mới; reuse câu không đổi, không attach job cũ sai revision |
| AC-20 | Xóa model inactive | WAV vẫn nghe được offline kể cả không còn model phù hợp |
| AC-21 | Xóa audio một bài có asset dùng chung | Owner khác vẫn phát được, dung lượng tính không trùng |
| AC-22 | File mất/hỏng hoặc storage đầy | Xử lý lỗi có recovery, không crash, không xóa phần hợp lệ |
| AC-23 | Đổi voice/model của bài | Không tự đổi mặc định toàn app; không trộn profile trong playlist |
| AC-24 | Dark mode / font scale / screen nhỏ | Dùng theme cũ, không overflow, CTA và icon có accessibility |
| AC-25 | Kiểm tra code/DB/network | Không backend/API key, không Base64 persisted, không player riêng, không UI speed trùng |
| AC-26 | Nghe thử các voice và model trên máy thật | Có bảng đánh giá rõ âm cuối, nối âm, ngắt nghỉ; chọn mặc định dựa trên kết quả |

### 13.1 Checklist kiểm thử

- [ ] Unit: segmentation, offsets, normalize, cache key, invalidation, timeline mapping, state transitions.
- [ ] Integration: adapter, download lifecycle, persistence migration, queue dedupe, atomic file/DB, shared asset deletion.
- [ ] Device: Android và iOS mục tiêu của repo; ghi rõ thiết bị/OS thực sự đã test, nền tảng chưa có máy thì pending.
- [ ] Offline: airplane mode sau tải, app restart, model bị thiếu, phát WAV không cần engine.
- [ ] Lifecycle: rời màn hình, app background/suspend, kill, phone/audio interruption, storage full.
- [ ] Regression: Reading, Listening, Vocabulary, Shadowing, player speed, notes và dữ liệu học hiện tại.
- [ ] UI: light/dark, error, empty, loading, long text, accessibility, không tạo theme mới.

### 13.2 Benchmark template

| Thiết bị / OS | Model / voice | Init ms | Câu đầu ms | Gen 5k / 10k | RTF | Peak RAM | Disk | Kết quả nghe |
|---|---|---:|---:|---|---:|---:|---:|---|
| [chưa test] | Nano INT8 | — | — | — | — | — | — | — |
| [chưa test] | Micro | — | — | — | — | — | — | — |
| [chưa test] | Mini | — | — | — | — | — | — | — |

RTF = thời gian inference / thời lượng audio. Ghi số câu, ký tự, SDK/model version, cold/warm start và điều kiện đo. Đánh giá nghe cùng đoạn sample ở 1.0x và một tốc độ chậm có sẵn trong player; chú ý âm cuối, consonant clusters, số, từ nhiều âm tiết, linking tự nhiên, tiếng nhiễu/đứt đoạn. Không đặt SLA giả hoặc mặc định model lớn hơn chắc chắn tốt hơn. Chốt model/voice sau benchmark; nếu chất lượng không đạt, ghi blocker và đề xuất task đánh giá engine khác.

## 15. Nguồn tham chiếu kỹ thuật và giới hạn

- SDK React Native: https://docs.kittenml.com/sdks/react-native
- Hướng dẫn cài đặt: https://docs.kittenml.com/sdks/react-native/installation
- Package và API tham chiếu 1.2.0: https://www.npmjs.com/package/@kittentts/react-native
- Repository: https://github.com/KittenML/KittenTTS-react-native

Các URL và thông tin package/platform/model/API là tham chiếu từ bản T14 cũ, chưa được kiểm chứng lại trong lượt tổng hợp. SDK/version và trạng thái hỗ trợ phải được xác minh bằng tài liệu upstream, declarations và native build thực tế. Các wireframe, schema, ngưỡng mặc định, thứ tự subtask và cơ chế orchestration là thiết kế đề xuất cho GStudy, không phải tính năng mặc nhiên có sẵn trong SDK.

Đã đối chiếu các tài liệu T00–T12, UI và hợp đồng dữ liệu được cung cấp; chưa có source code/manifest live để xác nhận mapping, chưa build, nghe thử hoặc benchmark trên thiết bị thật. Tài liệu được xuất Markdown để Codex đọc trực tiếp; không phải báo cáo đã triển khai.

## Backup / restore — delta T14
Theo 03-data snapshot lịch sử (chưa xác minh source): migration 16 được mô tả thêm cấu hình, tài sản tái tạo được, lượt tạo và liên kết KittenTTS; gói sao lưu học tập tiếp tục đọc schema 14–16. Backup giữ dữ liệu học và audio theo hợp đồng F08; model và tài sản KittenTTS tái tạo được không bắt buộc xuất. Sau restore model còn local có thể chọn lại, audio tạo lại từ nội dung đã phục hồi. Đối chiếu migration và validator thật trước chốt.


## Theo dõi triển khai
Xem [IMPLEMENTATION_STATUS](../IMPLEMENTATION_STATUS.md) cho trạng thái và bằng chứng thực tế; không ghi trùng status trong đặc tả.

### Làm rõ contract tích hợp (lượt chuẩn hóa docs)
- Số migration vật lý xác định bằng registry/source khi tích hợp; nếu T15 đi trước, không giữ chỗ migration 16/17. Không sửa migration đã phát hành. Kiểm tra fixture theo thứ tự triển khai được hỗ trợ; nếu chưa hỗ trợ một thứ tự, ghi blocker. Các mốc schema 14–16 nêu ở trên là snapshot lịch sử, không bảo đảm source hiện tại có đủ.
- Mọi row nghiệp vụ bổ sung ownerId, revision/trường chung theo [Data Contract](../project/DATA_CONTRACT.md); nullable dùng null tại persistence. Cache dedupe không vượt owner scope. Tên targetType/targetId là hợp đồng logic, không yêu cầu đổi tên cột đã tồn tại nếu mapper rõ ràng.
- Model/voice/phonemizer chỉ từ nguồn nhà cung cấp đã xác minh, pin phiên bản/license, kiểm tra integrity theo metadata/checksum tin cậy nếu có; kiểm tra kích thước tải/giải nén, tài nguyên hỏng/tải dở, giữ model cũ khi cập nhật lỗi. Không dùng URL do bài học cung cấp. Thiếu bằng chứng SDK hoặc integrity cần ghi giới hạn trước go/no-go.
- Kích hoạt offline generation chỉ khi spike native và kiểm tra model/voice, file WAV, cache/player và offline đạt; không đổi hành vi player/cache cũ khi capability chưa sẵn sàng.


### Delta sửa vòng đời tải model · 10/12/2026

- Chặn tải khi native xác nhận không có mạng Internet; mạng có kết nối không chứng minh endpoint tải truy cập được, nên vẫn kiểm tra HTTP và giới hạn chờ. Không tự lặp nhiều lần khi host bị chặn.
- Một lượt tải model giọng đọc có owner theo hồ sơ, tiến độ/lỗi dùng chung giữa onboarding và Settings. Mở lại Settings phải thấy lượt đang chạy và có nút Hủy; bấm lại cùng model dùng chung lượt, không trả lỗi audio bận giả.
- Hủy/mất mạng/quá 30 giây không có byte tiến triển (tối đa 5 phút toàn lượt) dừng native download, đợi native settle rồi dọn riêng staging và nhả khóa; không Promise.race để bỏ rơi transfer. Native connect/read timeout 15 giây làm chặn I/O hữu hạn. Giữ gói đã cài, engine và audio có sẵn khi thất bại; không tự chạy tiếp sau cancel.
- Phân biệt mất mạng, timeout, hủy tải, lỗi HTTP/download và gói khác đang tải; không hướng dẫn tạm dừng tạo audio khi khóa đang do download giữ. Tải thành công vẫn xác minh model/voices/phonemizer trước promotion.
- AC-27: offline trước khi bấm → báo thiếu mạng, không gọi download; online nhưng endpoint treo → timeout hữu hạn, stop native và giải phóng slot sau settle, retry được.
- AC-28: đang tải → Hủy hoặc mất mạng → dừng transfer, dọn staging, giữ bản cũ, tải model khác được sau khi đã dừng thật.
- AC-29: onboarding tải rồi rời màn → Settings thấy cùng owner/progress/Hủy; không tạo transfer trùng và không báo audio busy sai.
- AC-30: regression timeout/cancel/error/late callbacks và native Release QA ở hồ sơ riêng; không dùng dữ liệu người dùng để gây lỗi mạng hoặc xóa model thử.

Delta bổ sung 10/12/2026: Tải TTS dùng lại native bounded model writer (OkHttp/NSURLSession) có hủy socket thực, timeout và host allowlist cho mọi redirect; không dùng downloader RNFS/SDK có đường redirect thiếu read timeout. URL/layout giữ đúng SDK1.2.0; model/phonemizer vẫn phải khởi tạo hợp lệ trước promote.
