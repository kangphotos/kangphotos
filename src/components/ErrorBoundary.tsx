import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  errorMessage: string
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || String(error || 'Lỗi không xác định'),
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KangPhotos UI error:', error, info)
  }

  private handleReload = () => {
    window.location.reload()
  }

  private handleClearCacheAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map((r) => r.unregister()))
      }
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map((k) => caches.delete(k)))
      }
    } catch {
      // Ignore cache cleanup errors
    }
    window.location.reload()
  }

  private handleResetLocalVouchers = () => {
    try {
      localStorage.removeItem('kangphotos_studio_vouchers_v2')
    } catch {
      // Ignore storage errors
    }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: '#f8f9fb',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          color: '#18181b',
        }}
      >
        <div
          style={{
            maxWidth: 480,
            width: '100%',
            background: '#ffffff',
            border: '1px solid #e4e4e7',
            borderRadius: 14,
            padding: 24,
            boxShadow: '0 10px 30px rgba(0,0,0,0.06)',
          }}
        >
          <h1 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700 }}>
            KangPhotos gặp sự cố hiển thị
          </h1>
          <p
            style={{
              margin: '0 0 14px',
              fontSize: 13.5,
              lineHeight: 1.55,
              color: '#52525b',
            }}
          >
            Dữ liệu cục bộ hoặc bộ nhớ đệm cũ trên trình duyệt vừa gây lỗi khi hiển thị. Bạn hãy bấm một trong các nút dưới đây để khôi phục ngay (dữ liệu đã lưu trên Cloud vẫn an toàn):
          </p>
          <div
            style={{
              marginBottom: 16,
              padding: '8px 10px',
              borderRadius: 8,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              fontSize: 12,
              fontFamily: 'monospace',
              wordBreak: 'break-word',
            }}
          >
            {this.state.errorMessage}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                padding: '9px 14px',
                borderRadius: 8,
                border: 'none',
                background: '#9b2d9e',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Tải lại trang
            </button>
            <button
              type="button"
              onClick={() => void this.handleClearCacheAndReload()}
              style={{
                padding: '9px 14px',
                borderRadius: 8,
                border: '1px solid #d4d4d8',
                background: '#ffffff',
                color: '#18181b',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Xoá cache cũ &amp; tải lại
            </button>
            <button
              type="button"
              onClick={this.handleResetLocalVouchers}
              style={{
                padding: '9px 14px',
                borderRadius: 8,
                border: '1px solid #fecaca',
                background: '#fff5f5',
                color: '#b91c1c',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Đặt lại danh sách máy này
            </button>
          </div>
        </div>
      </div>
    )
  }
}
