# Android signing: dev và production

- Dev: build type `debug`, keystore `android/app/debug.keystore`, alias `androiddebugkey`; chỉ dùng local.
- Production upload: build type `release`, cấu hình `.release/android/prod-signing.properties`, keystore `.release/android/prod-upload.p12`, alias `gstudy-prod-upload`. Không dùng khóa dev để upload bản public.
- Play App Signing có thể quản lý khóa ký bản phân phối riêng; khóa local này là upload key, không giả định là app signing key của Google.

Gradle đọc `storeFile`, `storePassword`, `keyAlias`, `keyPassword` từ file local. Đường dẫn tương đối tính từ root repo; đổi vị trí repo không làm hỏng cấu hình. CI có thể ghi đè qua secret store với `GSTUDY_PROD_STORE_FILE`, `GSTUDY_PROD_STORE_PASSWORD`, `GSTUDY_PROD_KEY_ALIAS`, `GSTUDY_PROD_KEY_PASSWORD`. Không truyền mật khẩu trên command line hoặc đưa vào log/CI artifact/chat.

Debug không cần cấu hình production. `preReleaseBuild` và `validateSigningRelease` bắt buộc chạy `validateProductionSigning`: thiếu cấu hình, không mở được keystore, alias dev hoặc certificate trùng dev đều báo lỗi. Android Gradle Plugin tiếp tục kiểm tra private-key password khi ký. Không có fallback về debug signing.

```sh
cd android
./gradlew :app:assembleDebug --offline
./gradlew :app:validateProductionSigning --offline
./gradlew :app:bundleRelease --offline
```

Kiểm APK bằng `apksigner verify --print-certs`; AAB bằng `keytool -printcert -jarfile app-release.aab`. Chỉ lưu certificate/fingerprint công khai trong báo cáo.

Thư mục `.release/android` có quyền 0700; keystore và properties có quyền 0600. Toàn bộ `.release/` đã ignore. Chủ dự án cần giữ bản sao lưu mã hóa của keystore và thông tin mở khóa ngoài checkout. Certificate public `prod-upload-certificate.pem` dùng đăng ký upload certificate nếu Console yêu cầu. Không ghi đè/tạo lại khóa này ở lượt sửa tiếp theo.

Dev/production cùng applicationId nhưng khác chữ ký. Test production trên AVD riêng; không uninstall app chứa dữ liệu để đổi certificate. Tạo artifact local không đồng nghĩa đã upload/phát hành.
