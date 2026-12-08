# KangPhotos — Tạo & Quản Lý Phiếu Xác Nhận Dịch Vụ Studio

Ứng dụng web **KangPhotos** xây dựng bằng **Vite + React + TypeScript**, giúp studio chụp ảnh & quay phim tạo, quản lý và xuất **Phiếu Xác Nhận Dịch Vụ** chuyên nghiệp chuẩn A4 theo phong cách tối giản của KangPhotos.

🌐 **GitHub Pages:** https://kangphotos.github.io/kangphotos/

## Tính năng chính

- **Tạo & Sửa Phiếu Xác Nhận Dịch Vụ (Live A4 Preview):**
  - Thông tin khách hàng (`KHÁCH HÀNG`), lịch chụp đa buổi (`LỊCH CHỤP` & bảng `CHI TIẾT CÁC BUỔI` với nhiều buổi như Nhà Gái, Nhà Trai, Lễ Ăn Hỏi...).
  - Bảng giá dịch vụ (`MÔ TẢ`, `SL`, `ĐƠN GIÁ`, `GIẢM`, `THÀNH TIỀN`) kèm chọn nhanh từ bảng giá mẫu.
  - Mục `NỘI DUNG DỊCH VỤ` với nút chèn nhanh các dòng dịch vụ phổ biến.
  - Hỗ trợ nhiều đợt đặt cọc (`Cọc lần 1`, `Cọc lần 2` kèm ngày cọc) và tự động tính `Tổng phiếu` & `Số tiền còn lại`.
  - Mục `ĐIỀU KHOẢN`, khung `XÁC NHẬN CỦA KHÁCH HÀNG`, chữ ký Studio và chân trang tối giản.
- **Xuất PNG độ phân giải cao & In / Lưu PDF chuẩn A4:**
  - Xuất PNG sắc nét với tên file `kangphotos_<TenKhach>_<YYYYMMDD>.png`.
  - In trực tiếp hoặc lưu PDF khổ A4 giữ nguyên màu nền & bố cục.
- **Quản lý Danh sách Phiếu:**
  - Thống kê nhanh tổng giá trị phiếu, tổng tiền đã cọc và số tiền còn phải thu.
  - Tìm kiếm, lọc theo trạng thái, nhân bản phiếu, xuất PNG/PDF nhanh và **Sao lưu / Khôi phục JSON**.
- **Lịch Chụp Studio & Liên kết Google Calendar (Gửi lịch làm qua Email Team):**
  - Lịch tháng tự động hiển thị từng buổi chụp từ tất cả phiếu xác nhận, xem chi tiết ekip phụ trách trong ngày & danh sách buổi chụp sắp tới.
  - Quản lý danh sách thành viên Team (Tên, Vai trò, Email) trong **Cài đặt Studio** và phân công ekip theo từng buổi chụp (lưu nội bộ, không ảnh hưởng mẫu phiếu gửi khách).
  - **Cách 1 (Dùng ngay không cần cấu hình):** Mở sẵn sự kiện Google Calendar kèm đầy đủ thông tin buổi chụp & email khách mời (`&add=email`), xuất tệp lịch chuẩn `.ics` gộp tất cả các buổi, hoặc mở email soạn sẵn gửi team.
  - **Cách 2 (Đồng bộ 1-click Google Calendar API):** Nhập Google OAuth 2.0 Web Client ID trong **Cài đặt Studio** để tạo/cập nhật sự kiện trực tiếp và tự động gửi email mời (`sendUpdates=all`) tới toàn bộ thành viên team.
- **Cài đặt Studio:**
  - Tuỳ chỉnh tên Studio, địa chỉ, số điện thoại, email, logo (mặc định logo vuông đen `Taken by Kangphotos`), màu nhấn, điều khoản mặc định, bảng giá mẫu, danh sách thành viên Team và cấu hình Google Calendar.
- **Tự động triển khai GitHub Pages:**
  - Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) tự động build và deploy lên GitHub Pages khi push lên nhánh `main`.

## Cài đặt & Chạy local

```bash
npm install
npm run dev
```

Build production:

```bash
npm run build
npm run preview
```
