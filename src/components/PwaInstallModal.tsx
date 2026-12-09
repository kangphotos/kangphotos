import {
  CheckCircle2,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react'
import { isIosDevice } from '../utils/pwa'

interface PwaInstallModalProps {
  isStandalone: boolean
  canNativeInstall: boolean
  isOfflineReady: boolean
  isOnline: boolean
  onTriggerInstall: () => void
  onClose: () => void
}

export function PwaInstallModal({
  isStandalone,
  canNativeInstall,
  isOfflineReady,
  isOnline,
  onTriggerInstall,
  onClose,
}: PwaInstallModalProps) {
  const ios = isIosDevice()

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-card pwa-modal">
        <header className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <Smartphone size={18} />
            </div>
            <div>
              <h2 id="pwa-modal-title" className="modal-title">
                Cài đặt App KangPhotos trên điện thoại (PWA)
              </h2>
              <p className="modal-subtitle">
                Mở toàn màn hình như ứng dụng thật trên iPhone/Android và dùng mượt cả khi mất mạng lúc đi show.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
          >
            <X size={16} />
          </button>
        </header>

        <div className="modal-body">
          {/* Status Strip */}
          <div className="pwa-status-grid">
            <div className="pwa-status-card">
              <span className="pwa-status-label">Chế độ App</span>
              <strong className={isStandalone ? 'text-paid' : ''}>
                {isStandalone ? 'Đã cài toàn màn hình ✓' : 'Đang mở trình duyệt'}
              </strong>
            </div>
            <div className="pwa-status-card">
              <span className="pwa-status-label">Hỗ trợ Offline</span>
              <strong className="text-paid">
                {isOfflineReady
                  ? 'Sẵn sàng dùng ngoại tuyến ✓'
                  : 'Tự lưu bộ nhớ đệm offline'}
              </strong>
            </div>
            <div className="pwa-status-card">
              <span className="pwa-status-label">Trạng thái mạng</span>
              <strong className={isOnline ? 'text-paid' : 'text-remaining'}>
                {isOnline ? 'Đang trực tuyến' : 'Ngoại tuyến (Offline)'}
              </strong>
            </div>
          </div>

          {/* 1-Click Native Install Banner (Android Chrome / Edge / Desktop Chrome) */}
          {!isStandalone && canNativeInstall && (
            <div className="pwa-native-banner">
              <div>
                <strong>Trình duyệt hỗ trợ cài trực tiếp 1 chạm!</strong>
                <p>
                  Bấm nút bên cạnh để thêm biểu tượng KangPhotos ra màn hình chính ngay lập tức.
                </p>
              </div>
              <button
                type="button"
                id="btn-pwa-native-install"
                className="btn btn-accent"
                onClick={onTriggerInstall}
              >
                <Download size={16} />
                <span>Cài App ngay</span>
              </button>
            </div>
          )}

          {isStandalone && (
            <div className="pwa-installed-note">
              <CheckCircle2 size={16} />
              <span>
                Bạn đang sử dụng <strong>KangPhotos</strong> ở chế độ App toàn màn hình. Mọi lịch chụp, danh sách phiếu và bảng chấm công đều có thể mở xem ngay cả khi không có 4G/Wi-Fi.
              </span>
            </div>
          )}

          {/* Step-by-step instructions for iPhone & Android */}
          <div className="pwa-guides-grid">
            <div className={`pwa-guide-card ${ios ? 'is-highlighted' : ''}`}>
              <div className="pwa-guide-head">
                <strong>iPhone / iPad (Safari)</strong>
                {ios && <span className="gcal-status-pill is-connected">Thiết bị của bạn</span>}
              </div>
              <ol>
                <li>
                  Mở trang này bằng trình duyệt <strong>Safari</strong>.
                </li>
                <li>
                  Bấm biểu tượng <strong>Chia sẻ</strong>{' '}
                  <span className="pwa-inline-icon">
                    <Share size={12} />
                  </span>{' '}
                  ở thanh dưới cùng màn hình.
                </li>
                <li>
                  Cuộn xuống chọn <strong>Thêm vào Màn hình chính</strong> (<em>Add to Home Screen</em>) → bấm <strong>Thêm</strong>.
                </li>
              </ol>
            </div>

            <div className={`pwa-guide-card ${!ios ? 'is-highlighted' : ''}`}>
              <div className="pwa-guide-head">
                <strong>Android (Chrome / Edge)</strong>
                {!ios && <span className="gcal-status-pill">Hướng dẫn</span>}
              </div>
              <ol>
                <li>
                  Mở trang này bằng trình duyệt <strong>Chrome</strong>.
                </li>
                <li>
                  Bấm nút <strong>Cài App ngay</strong> ở trên hoặc bấm menu{' '}
                  <span className="pwa-inline-icon">
                    <MoreVertical size={12} />
                  </span>{' '}
                  góc trên bên phải.
                </li>
                <li>
                  Chọn <strong>Cài đặt ứng dụng</strong> (<em>Install app</em>) → xác nhận <strong>Cài đặt</strong>.
                </li>
              </ol>
            </div>
          </div>

          {/* Offline Capabilities Info */}
          <div className="pwa-offline-box">
            <div className="pwa-offline-title">
              <WifiOff size={15} />
              <span>Hoạt động khi mất mạng lúc đi show:</span>
            </div>
            <ul>
              <li>
                <strong>Dùng hoàn toàn Offline:</strong> Xem toàn bộ Lịch Chụp, Danh sách Phiếu, tạo/chỉnh sửa phiếu mới, Nhập nhanh từ văn bản, Xuất ảnh PNG, In PDF và Chấm công ekip.
              </li>
              <li>
                <strong>Khi có mạng trở lại:</strong> Bấm <strong>Đồng bộ Drive</strong> để đẩy các phiếu vừa tạo lúc đi show lên Google Drive &amp; đồng bộ về PC.
              </li>
            </ul>
          </div>
        </div>

        <footer className="modal-footer">
          <span className="table-subtext">
            Biểu tượng App: <strong>KangPhotos</strong> (Logo vuông đen chuẩn Studio)
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onClose}
          >
            Đã hiểu
          </button>
        </footer>
      </div>
    </div>
  )
}
