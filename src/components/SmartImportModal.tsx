import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  ClipboardPaste,
  Copy,
  FilePlus2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { StudioSettings } from '../types/studio'
import {
  calculateLineTotal,
  calculateTotals,
  formatDateVN,
  formatFullDateVN,
  formatTimeRange,
  formatVND,
} from '../utils/format'
import {
  COPYABLE_FORM_TEMPLATE,
  type ParsedVoucherDraft,
  parseSummaryToVoucherDraft,
  SAMPLE_STRUCTURED_TEXT,
  SAMPLE_ZALO_TEXT,
} from '../utils/smartImport'

interface SmartImportModalProps {
  settings: StudioSettings
  onClose: () => void
  onApplyToCurrent: (draft: ParsedVoucherDraft) => void
  onCreateNewFromDraft: (draft: ParsedVoucherDraft) => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

export function SmartImportModal({
  settings,
  onClose,
  onApplyToCurrent,
  onCreateNewFromDraft,
  onNotify,
}: SmartImportModalProps) {
  const [rawText, setRawText] = useState('')

  const draft = useMemo(
    () => parseSummaryToVoucherDraft(rawText, settings),
    [rawText, settings]
  )

  const totals = useMemo(
    () =>
      calculateTotals({
        items: draft.items,
        deposits: draft.deposits,
      }),
    [draft.items, draft.deposits]
  )

  const handleCopyTemplate = () => {
    navigator.clipboard?.writeText(COPYABLE_FORM_TEMPLATE).then(
      () => onNotify('Đã sao chép khung mẫu tổng hợp vào clipboard', 'info'),
      () => onNotify('Không thể sao chép tự động', 'error')
    )
  }

  const canApply = draft.detectedCount > 0

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-card smart-import-modal">
        <header className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 id="smart-import-title" className="modal-title">
                Nhập nhanh từ văn bản tổng hợp
              </h2>
              <p className="modal-subtitle">
                Dán tin nhắn Zalo, Messenger hoặc ghi chú tổng hợp — hệ thống tự nhận diện khách hàng, nhiều buổi chụp, giá tiền (3tr, 500k...) và tiền cọc.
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

        <div className="modal-body smart-import-body">
          {/* Left Pane: Input Textarea */}
          <div className="smart-import-input-col">
            <div className="smart-import-toolbar">
              <button
                type="button"
                id="btn-fill-sample-minh"
                className="chip-btn"
                onClick={() => setRawText(SAMPLE_STRUCTURED_TEXT)}
              >
                Thử mẫu Minh (chuẩn)
              </button>
              <button
                type="button"
                id="btn-fill-sample-zalo"
                className="chip-btn"
                onClick={() => setRawText(SAMPLE_ZALO_TEXT)}
              >
                Thử mẫu tin Zalo ngắn
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={handleCopyTemplate}
                title="Sao chép form mẫu để gửi khách hoặc ekip điền"
              >
                <Copy size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
                Copy khung mẫu
              </button>
              {rawText && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => setRawText('')}
                  title="Xoá nội dung"
                >
                  <Trash2 size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
                  Xoá
                </button>
              )}
            </div>

            <textarea
              id="textarea-smart-import"
              className="smart-import-textarea"
              rows={13}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Dán nội dung tổng hợp vào đây, ví dụ:\n\nKhách: Minh - 0968353263\nNgày lập: 10/12/2026\nBuổi 1: Nhà Gái | 20/12/2026 | 07:00 - 11:00 | Hải An\nBuổi 2: Nhà Trai | 20/12/2026 | 07:30 - 11:00 | An Đà\nPhoto x2 3tr\nVideo x1 5tr\nNội dung:\n1 Chụp truyền thống\n1 Phóng sự cưới\nCọc lần 1: 3tr ngày 14/11/2026`}
            />

            <div className="smart-import-tips">
              Hỗ trợ viết tắt tự nhiên: <code>3tr</code>, <code>3tr5</code>,{' '}
              <code>500k</code>, <code>7h30-11h</code>, <code>20/12/2026</code>,{' '}
              <code>Photo x2 3tr giảm 500k</code>, <code>Cọc 3tr (14/11/2026)</code>.
            </div>
          </div>

          {/* Right Pane: Real-time Parsed Preview */}
          <div className="smart-import-preview-col">
            <div className="smart-preview-head">
              <span>Kết quả nhận diện tự động</span>
              {canApply && (
                <span className="gcal-status-pill is-connected">
                  <CheckCircle2 size={12} />
                  <span>Đã nhận diện {draft.detectedCount} mục</span>
                </span>
              )}
            </div>

            {!canApply ? (
              <div className="smart-preview-empty">
                <ClipboardPaste size={26} />
                <p>
                  Dán đoạn văn bản tổng hợp bên trái (hoặc bấm <strong>Thử mẫu Minh</strong> / <strong>Thử mẫu tin Zalo</strong>) để xem hệ thống bóc tách tự động trước khi điền vào phiếu.
                </p>
              </div>
            ) : (
              <div className="smart-preview-cards">
                {/* Customer & Issue Date */}
                <div className="smart-preview-box">
                  <div className="smart-preview-kicker">Khách hàng &amp; Phiếu</div>
                  <div className="smart-preview-kv">
                    <span>Họ tên:</span>
                    <strong>{draft.customerName || '—'}</strong>
                  </div>
                  <div className="smart-preview-kv">
                    <span>Điện thoại:</span>
                    <strong className="tabular-nums">
                      {draft.customerPhone || '—'}
                    </strong>
                  </div>
                  {draft.customerEmail && (
                    <div className="smart-preview-kv">
                      <span>Email:</span>
                      <strong>{draft.customerEmail}</strong>
                    </div>
                  )}
                  {draft.issueDate && (
                    <div className="smart-preview-kv">
                      <span>Ngày lập:</span>
                      <strong className="tabular-nums">
                        {formatDateVN(draft.issueDate)}
                      </strong>
                    </div>
                  )}
                </div>

                {/* Sessions */}
                {draft.sessions.length > 0 && (
                  <div className="smart-preview-box">
                    <div className="smart-preview-kicker">
                      Lịch chụp ({draft.sessions.length} buổi)
                    </div>
                    {draft.sessions.map((s, idx) => (
                      <div key={s.id} className="smart-preview-row">
                        <strong>
                          {idx + 1}. {s.title}
                        </strong>
                        <span>
                          {formatFullDateVN(s.date)} ·{' '}
                          {formatTimeRange(s.startTime, s.endTime)}
                          {s.location ? ` · ${s.location}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Items & Totals */}
                {draft.items.length > 0 && (
                  <div className="smart-preview-box">
                    <div className="smart-preview-kicker">
                      Bảng giá ({draft.items.length} hạng mục)
                    </div>
                    {draft.items.map((item) => (
                      <div key={item.id} className="smart-preview-line">
                        <span>
                          <strong>{item.description}</strong> ×{item.quantity} (
                          {formatVND(item.unitPrice)}
                          {item.discount > 0
                            ? `, giảm ${formatVND(item.discount)}`
                            : ''}
                          )
                        </span>
                        <strong className="tabular-nums">
                          {formatVND(calculateLineTotal(item))}
                        </strong>
                      </div>
                    ))}
                    <div className="smart-preview-totals">
                      <span>
                        Tổng: <strong>{formatVND(totals.grandTotal)}</strong>
                      </span>
                      {totals.totalDeposit > 0 && (
                        <span>
                          Cọc: <strong>{formatVND(totals.totalDeposit)}</strong>
                        </span>
                      )}
                      <span className="text-remaining">
                        Còn lại: <strong>{formatVND(totals.remaining)}</strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Service Details */}
                {draft.serviceDetails.length > 0 && (
                  <div className="smart-preview-box">
                    <div className="smart-preview-kicker">Nội dung dịch vụ</div>
                    <div className="smart-preview-list">
                      {draft.serviceDetails.map((d, idx) => (
                        <div key={idx}>• {d}</div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Deposits */}
                {draft.deposits.length > 0 && (
                  <div className="smart-preview-box">
                    <div className="smart-preview-kicker">Đặt cọc</div>
                    {draft.deposits.map((dep) => (
                      <div key={dep.id} className="smart-preview-line">
                        <span>
                          {dep.label} ({formatDateVN(dep.date)})
                        </span>
                        <strong className="tabular-nums">
                          {formatVND(dep.amount)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}

                {/* Internal Note */}
                {draft.internalNote && (
                  <div className="smart-preview-box">
                    <div className="smart-preview-kicker">Ghi chú nội bộ</div>
                    <div className="smart-preview-note">{draft.internalNote}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <footer className="modal-footer">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            Huỷ
          </button>
          <div className="modal-footer-left">
            <button
              type="button"
              id="btn-smart-apply-current"
              className="btn btn-outline btn-sm"
              disabled={!canApply}
              onClick={() => onApplyToCurrent(draft)}
            >
              <ClipboardPaste size={14} />
              <span>Điền vào phiếu đang mở</span>
            </button>
            <button
              type="button"
              id="btn-smart-create-new"
              className="btn btn-accent btn-sm"
              disabled={!canApply}
              onClick={() => onCreateNewFromDraft(draft)}
            >
              <FilePlus2 size={14} />
              <span>Tạo phiếu mới từ dữ liệu này</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
