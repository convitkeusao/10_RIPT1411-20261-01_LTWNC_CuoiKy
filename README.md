# TeamflowX

TeamflowX gồm một API NestJS, một ứng dụng web React và một worker xử lý email.

## Chuẩn bị

- Node.js 24.15 trở lên trong nhánh 24, kèm npm.
- PostgreSQL đang chạy. Tài khoản chạy migration cần quyền tạo bảng và bật extension `pg_trgm`.
- Redis nếu cần thử đăng nhập OTP qua email hoặc các luồng gửi mail.

```sh
git clone https://github.com/convitkeusao/10_RIPT1411-20261-01_LTWNC_CuoiKy.git teamflow
cd teamflow
```

## 1. Cài đặt và chạy backend

Tạo database PostgreSQL `teamflowx` bằng công cụ quản trị PostgreSQL hoặc chạy `createdb -h localhost -U postgres teamflowx` nếu đã có tài khoản `postgres`. Từ thư mục gốc của repo, chạy các lệnh sau.

```sh
cd backend
npm ci
```

Tạo `.env` từ `.env.example` bằng `Copy-Item .env.example .env` trong PowerShell hoặc `cp .env.example .env` trên macOS/Linux. Điền `DATABASE_URL` theo thông tin kết nối của bạn, ví dụ `postgresql://postgres:MAT_KHAU_POSTGRES@localhost:5432/teamflowx`. Xóa dòng `DATABASE_URL_POOLED=` nếu dùng kết nối trực tiếp. Giữ `FRONTEND_URL=http://localhost:5173` và `API_BASE_URL=http://localhost:3000` khi dùng các cổng mặc định.

Chạy lệnh đầu ba lần để tạo giá trị riêng cho `JWT_ACCESS_SECRET`, `JWT_MFA_SECRET` và `OTP_PEPPER`. Dùng kết quả của lệnh thứ hai cho `TOTP_ENCRYPTION_KEY`. Điền bốn giá trị vào `.env`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Trên **database local mới, trống**, chạy hai lệnh sau một lần để tạo các bảng xác thực và khởi tạo lịch sử migration.

```sh
npx prisma db execute --config prisma7.config.ts --file prisma/auth-baseline.sql
npx prisma migrate resolve --config prisma7.config.ts --applied 20261119153500_add_email_delivery_queue
```

Áp dụng các migration còn thiếu, sinh Prisma Client và chạy API.

```sh
npx prisma migrate deploy --config prisma7.config.ts
npm run generate
npm run start:dev
```

Mở [trang kiểm tra kết nối database](http://localhost:3000/health/ready). Khi API trả về `{"status":"ok"}`, tiếp tục chạy frontend. Xem thêm [hướng dẫn backend](backend/README.md) nếu cần cấu hình đăng nhập Google hoặc GitHub.

## 2. Cài đặt và chạy frontend

Mở terminal thứ hai tại thư mục gốc của repo.

```sh
cd frontend
npm ci
npm run dev
```

Mở [ứng dụng web](http://localhost:5173). Frontend mặc định gọi API tại `http://localhost:3000`. Nếu đổi địa chỉ API hoặc cổng frontend, xem [hướng dẫn frontend](frontend/README.md#chạy-frontend-local) để cấu hình `VITE_API_URL` và `FRONTEND_URL`.

## 3. Cài đặt và chạy mail worker

Khởi động Redis sau khi hoàn tất migration của backend. Nếu dùng Docker để chạy Redis local, mở một terminal riêng và chạy lệnh sau.

```sh
docker run --rm --name teamflowx-redis -p 127.0.0.1:6379:6379 redis:7
```

Trong `teamflowx-mail-worker`, tạo `.env` từ `.env.example`. Đặt `NODE_ENV=development`, `REDIS_URL=redis://localhost:6379` nếu dùng cổng mặc định, rồi sao chép `DATABASE_URL` và `TOTP_ENCRYPTION_KEY` từ `.env` của backend.

Mở thêm một terminal tại thư mục gốc của repo để chạy worker.

```sh
cd teamflowx-mail-worker
npm ci
npm run build
npm start
```

Để thử đăng nhập bằng email, mở [trang đăng nhập](http://localhost:5173/auth) và lấy mã OTP từ log của worker. Xem [hướng dẫn mail worker](teamflowx-mail-worker/README.md) nếu cần cấu hình Mailjet để gửi email thật.

## Tài khoản demo và dữ liệu mẫu

Sau khi chạy migration, mở terminal tại thư mục `backend` và chạy lệnh sau. Script dùng `DATABASE_URL` của môi trường phát triển đã cấu hình ở trên.

```sh
npm run seed
```

Script tạo dự án **TeamflowX Demo** với một bảng Kanban, năm công việc ở các trạng thái khác nhau và ba tài khoản cùng tham gia. Khi chạy lại, script giữ dữ liệu đã có của dự án demo.

| Vai trò | Email | Thao tác để thử |
| --- | --- | --- |
| `OWNER` | `owner@teamflowx.test` | Quản lý thành viên, cài đặt dự án và duyệt công việc. |
| `MEMBER` | `member@teamflowx.test` | Tạo, sửa và chuyển trạng thái công việc. |
| `VIEWER` | `viewer@teamflowx.test` | Xem dự án, bảng Kanban và chi tiết công việc. |

Khởi động backend, frontend và mail worker với `NODE_ENV=development` ở worker. Nhập email tương ứng ở [trang đăng nhập](http://localhost:5173/auth), lấy mã OTP mới từ log của worker rồi mở dự án **TeamflowX Demo**. Dùng các hồ sơ trình duyệt riêng nếu muốn mở nhiều vai trò cùng lúc.
