# KangPhotos Studio — Tạo & Quản Lý Phiếu Xác Nhận Dịch Vụ

Ứng dụng web **KangPhotos** xây dựng bằng **Vite + React + TypeScript**, giúp Photography Studio tạo nhanh **Phiếu Xác Nhận Dịch Vụ** chuyên nghiệp, xuất ảnh PNG chất lượng cao gửi khách hàng (Zalo/Messenger), in/lưu PDF chuẩn khổ A4, quản lý danh sách phiếu, lịch chụp theo tháng và tuỳ chỉnh thông tin Studio.

## Tính năng chính

- **Tạo & Sửa Phiếu Xác Nhận Dịch Vụ (Xem trước trực tiếp)**
  - Nhập thông tin khách hàng, lịch chụp, địa điểm, ekip phụ trách, concept và ngày giao ảnh.
  - Chọn nhanh hạng mục từ bảng giá gói chụp Studio hoặc thêm dòng dịch vụ tuỳ chỉnh.
  - Tự động tính tạm tính, giảm giá (VNĐ hoặc %), tổng giá trị, tiền cọc (hỗ trợ nút đặt cọc nhanh 30% / 50% / 100%), số tiền còn lại và **đọc số tiền bằng chữ tiếng Việt**.
  - Tự động sinh mã **VietQR** chuyển khoản kèm số tiền & mã phiếu, kèm dấu xác nhận trạng thái Studio.
- **Xuất PNG & In / Lưu PDF**
  - Xuất ảnh **PNG độ phân giải cao (2.5x)** sắc nét, không bị vỡ chữ hay lệch bố cục khi gửi qua Zalo/Messenger.
  - In trực tiếp hoặc lưu **PDF chuẩn A4** sạch gọn (tự động ẩn toàn bộ giao diện ứng dụng, chỉ giữ bản phiếu).
- **Quản lý Danh sách Phiếu**
  - Thống kê nhanh số phiếu hoạt động, tổng giá trị dịch vụ, tổng tiền đã cọc và số tiền còn phải thu.
  - Tìm kiếm tức thì, lọc theo trạng thái (*Chờ đặt cọc, Đã đặt cọc, Đã chụp, Hoàn tất, Đã huỷ*), đổi trạng thái trực tiếp, nhân bản phiếu, xuất PNG/PDF nhanh và **sao lưu / khôi phục dữ liệu JSON**.
- **Lịch Chụp Studio**
  - Lịch tháng trực quan (Thứ 2 – Chủ Nhật) hiển thị từng ca chụp theo màu trạng thái.
  - Xem chi tiết lịch theo ngày, danh sách ca chụp sắp tới và tạo nhanh phiếu xác nhận cho bất kỳ ngày nào.
- **Cài đặt Studio & Bảng giá mẫu**
  - Tuỳ chỉnh tên Studio, slogan, hotline, địa chỉ, tải lên logo riêng, thông tin ngân hàng VietQR, quy định dịch vụ mặc định và quản lý danh mục gói chụp.
  - Lưu trữ tự động trên `localStorage` ngay tại trình duyệt.
- **Triển khai tự động GitHub Pages**
  - Đã cấu hình sẵn workflow `.github/workflows/deploy.yml` tự động build và deploy lên GitHub Pages mỗi khi đẩy code lên nhánh `main`.

## Phát triển cục bộ

```bash
npm install
npm run dev
```

Build bản sản phẩm và kiểm tra lỗi TypeScript / lint:

```bash
npm run lint
npm run build
```

## Triển khai lên GitHub Pages

1. Đẩy mã nguồn lên nhánh `main` của repository `kangphotos/kangphotos`.
2. Trên GitHub, vào **Settings → Pages → Build and deployment → Source** và chọn **GitHub Actions**.
3. Workflow `Deploy KangPhotos to GitHub Pages` sẽ tự động build và phát hành tại:
   `https://kangphotos.github.io/kangphotos/`
