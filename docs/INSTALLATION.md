# Tài liệu cài đặt

## Môi trường

- Node.js 22+ và npm 10+
- PostgreSQL 15+ hoặc dịch vụ PostgreSQL tương thích
- Connection URL PostgreSQL có quyền tạo và sử dụng schema `dbo`

## Tạo cơ sở dữ liệu

1. Tạo database trên nhà cung cấp PostgreSQL, ví dụ Neon. Sao chép connection URL có bật SSL; không chia sẻ URL vì nó chứa thông tin đăng nhập.
2. Mở SQL Editor của nhà cung cấp hoặc dùng `psql` để chạy `database/schema.sql`. Script tạo schema `dbo`, bảng, chỉ mục, trigger và ba kho mẫu.
3. Có thể chạy `database/seed_sample_products.sql` để nạp danh mục và sản phẩm mẫu. Đây là dữ liệu minh họa, không dùng làm dữ liệu doanh nghiệp.
4. Database mới không cần chạy migration. Nếu nâng cấp database PostgreSQL đã có, chạy `database/migrations/001_password_reset_tokens.sql` và `database/migrations/002_product_image_key.sql`.

## Cấu hình và chạy cục bộ

1. Tại thư mục gốc:

   ```powershell
   npm install
   Copy-Item backend\.env.example backend\.env
   ```

2. Điền `DATABASE_URL` bằng connection URL SSL của PostgreSQL. Tạo `JWT_SECRET` ngẫu nhiên dài ít nhất 32 ký tự. Cấu hình `APP_BASE_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` và `MAIL_FROM` nếu cần chức năng khôi phục mật khẩu. Không commit thông tin bí mật.
3. Tạo tài khoản quản trị bằng biến môi trường tạm thời trong PowerShell:

   ```powershell
   $env:BOOTSTRAP_ADMIN_EMAIL = "admin@example.com"
   $env:BOOTSTRAP_ADMIN_PASSWORD = "<mật khẩu ngẫu nhiên ít nhất 14 ký tự>"
   $env:BOOTSTRAP_ADMIN_NAME = "Quản trị hệ thống"
   npm run seed:admin -w backend
   Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_PASSWORD, Env:BOOTSTRAP_ADMIN_NAME
   ```

4. Chạy `npm run build`, sau đó `npm run dev`. Truy cập `http://localhost:5173`.
5. Kiểm tra API/database tại `http://localhost:4000/api/health`.

## Triển khai Vercel

1. Import repository với Root Directory là `./` để Vercel dùng `vercel.json` ở thư mục gốc.
2. Thêm các biến cho **Production** và **Preview** trong Vercel:
   - `DATABASE_URL`: connection URL SSL từ nhà cung cấp PostgreSQL.
   - `JWT_SECRET`: chuỗi ngẫu nhiên ít nhất 32 ký tự.
   - `CORS_ORIGIN` và `APP_BASE_URL`: origin của deployment, ví dụ `https://ten-du-an.vercel.app`.
   - `BLOB_READ_WRITE_TOKEN`: token của Vercel Blob để lưu ảnh sản phẩm.
3. Redeploy. API dùng cùng domain với frontend; kiểm tra `/api/health`.
4. Tạo admin bằng cách chạy lệnh seed từ môi trường tin cậy, đặt `DATABASE_URL` và ba biến `BOOTSTRAP_ADMIN_*` trong môi trường đó. Không đặt mật khẩu bootstrap lâu dài trong biến production.

Vercel Function dùng pool một kết nối để hạn chế kết nối đồng thời tới database serverless. Lưu ý nhà cung cấp miễn phí có thể có giới hạn dung lượng, thời gian nhàn rỗi hoặc kết nối; xác nhận chính sách hiện hành trước khi đưa dữ liệu thật vào. Vercel Blob public được dùng cho ảnh sản phẩm tải lên.

## Xử lý sự cố

- **API không kết nối database:** kiểm tra `DATABASE_URL`, SSL mode, quyền của database user và giới hạn kết nối của nhà cung cấp.
- **Không đăng nhập được:** xác nhận schema đã chạy, admin đã được bootstrap, tài khoản đang hoạt động và `JWT_SECRET` giống giữa các deployment.
- **Vite không gọi được API:** chạy cả hai workspace bằng `npm run dev`, kiểm tra API cổng 4000 và `CORS_ORIGIN`.
- **Không tải được ảnh:** kiểm tra `BLOB_READ_WRITE_TOKEN` và cấu hình Blob store là public.
