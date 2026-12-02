# Kiểm tra bộ template v2.0

- PASS: đường dẫn điều hướng từ AGENTS.md và các Markdown links tới tài liệu có thật.
- PASS: script scaffold dry-run không ghi thư mục, apply tạo folder, rerun idempotent, giữ source file hiện hữu, từ chối file collision và symlink.
- PASS: Markdown files không rỗng, code fences cân bằng.
- NOT RUN: app build, component runtime/tests, lint, typecheck, CI và kiểm chứng với coding agent trên repository thực. Không có source app; catalog là contract đề xuất.
