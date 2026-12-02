# 02 — Kiến trúc và tích hợp base hiện tại

[Mục lục](README.md) · [Dữ liệu](03-data.md) · [AI](05-ai-audio.md) · [Sync tương lai](08-future-sync.md)

## Audit base (T00)
Ghi phiên bản RN/React/TS, package manager, Android minSdk/target, iOS deployment target, Hermes/new architecture, navigation, persistence, thư viện file/audio/permission, UI, state và data fetching, script test, module hiện có và tình trạng build. Ánh xạ module đặc tả vào thư mục thực tế. Không cài package trong audit. Chỉ chọn dependency tương thích sau audit; ưu tiên công cụ sẵn có. Nếu thiếu cơ chế lưu trữ phù hợp, đề xuất SQLite adapter được duy trì cho RN CLI, hỗ trợ transaction/migration. Nếu chỉ có KV store, đánh giá database có cấu trúc thay vì lưu một JSON khổng lồ.

## Ranh giới logic (không bắt buộc cấu trúc thư mục)
- UI: trạng thái màn hình, navigation, nhập liệu, render. Không gọi SQL, SDK provider hoặc đường dẫn file trực tiếp.
- Application: use case (createMaterial, saveSelection, submitAttempt, rateCard, restoreBackup), điều phối repository và transaction.
- Domain: entity, xử lý ngôn ngữ, lịch ôn, quy tắc chọn văn bản, so sánh chép chính tả xác định được.
- Infrastructure: persistence, file store, phát/ghi audio, AI gateway client. Cho phép inject fake khi test.

Luồng: Screen → use case → repository → database local. Use case AI → service theo tác vụ → provider/gateway → validate → repository. Media đi qua file service; database lưu metadata. Không đặt I/O bất đồng bộ trong reducer. Dependency injection theo cách composition hiện có, không đổi framework.

## Hợp đồng logic (tên có thể điều chỉnh)
```ts
interface LanguageProcessor {
  splitSentences(text: string): Array<{start: number; end: number; text: string}>;
  normalize(text: string): string;
}
interface MaterialRepository {
  get(id: string): Promise<Material | null>;
  list(profileId: string): Promise<Material[]>;
  saveWithSegments(input: MaterialDraft): Promise<Material>;
}
interface MediaStore {
  put(input: MediaInput): Promise<AudioAsset>;
  resolve(assetId: string): Promise<string | null>;
  remove(assetId: string): Promise<void>;
}
```
Các type trên minh họa; trường persistence theo [03](03-data.md). Xác định ranh giới transaction khi triển khai. Nhóm lỗi: validation, not_found, conflict, permission_denied, offline, unavailable, quota, storage, cancelled, unknown. Không nuốt lỗi hoặc loading vô hạn. Hủy request UI lỗi thời, tuần tự hóa mutation cạnh tranh và chống bấm lặp.

## Native
Dùng module audio/recording/file phù hợp RN hiện tại, không Expo API. Chỉ xin quyền mic khi ghi âm; hướng dẫn khi bị từ chối/vĩnh viễn từ chối. Cấu hình quyền native Android/iOS theo quy ước base. Dừng/giải phóng recorder/player khi thoát, background và bị gián đoạn theo khả năng nền tảng; không ghi âm ngầm. Test thiết bị/simulator khi có thể. Không giả định có thể phát và ghi cùng lúc; xem F06. Giới hạn thao tác file và dọn file tạm. Có accessibility label, focus, font co giãn; trạng thái không chỉ dựa vào màu.

## Offline và mạng
Local là nguồn dữ liệu chuẩn. AI theo yêu cầu, cần mạng; giữ bản nháp hoặc attempt khi lỗi, cho retry rõ ràng. Gateway transport và AI adapter có thể thay thế. Không triển khai sync engine hoặc backend giả trong MVP1. Xem [05](05-ai-audio.md), [08](08-future-sync.md).
