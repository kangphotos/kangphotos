import { CheckCircle2, Info, X } from 'lucide-react'

export interface ToastMessage {
  id: string
  type: 'success' | 'info' | 'error'
  text: string
}

interface ToastProps {
  toasts: ToastMessage[]
  onDismiss: (id: string) => void
}

export function ToastContainer({ toasts, onDismiss }: ToastProps) {
  if (toasts.length === 0) return null

  return (
    <div className="toast-container no-print" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-item toast-item--${toast.type}`}>
          {toast.type === 'success' ? (
            <CheckCircle2 size={17} />
          ) : (
            <Info size={17} />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Đóng thông báo"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
