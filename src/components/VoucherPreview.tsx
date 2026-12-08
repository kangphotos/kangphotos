import { forwardRef, type CSSProperties } from 'react'
import type { StudioSettings, Voucher } from '../types/studio'
import {
  calculateLineTotal,
  calculateTotals,
  formatDateVN,
  formatFullDateVN,
  formatNumber,
  formatTimeRange,
  formatVND,
  hexToSoftTint,
} from '../utils/format'
import { StudioLogo } from './StudioLogo'

interface VoucherPreviewProps {
  voucher: Voucher
  settings: StudioSettings
  compact?: boolean
}

export const VoucherPreview = forwardRef<HTMLDivElement, VoucherPreviewProps>(
  function VoucherPreview({ voucher, settings, compact = false }, ref) {
    const totals = calculateTotals(voucher)
    const accent = settings.accentColor || '#9B2D9E'
    const accentSoft = hexToSoftTint(accent)

    const detailLines = voucher.serviceDetails
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    const termLines = voucher.terms
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    const contactParts = [settings.phone.trim(), settings.email.trim()].filter(
      Boolean
    )

    const sheetVars = {
      '--voucher-accent': accent,
      '--voucher-accent-soft': accentSoft,
    } as CSSProperties

    return (
      <div
        ref={ref}
        style={sheetVars}
        className={`voucher-sheet ${compact ? 'voucher-sheet--compact' : ''}`}
      >
        {/* Top Studio Header */}
        <header className="vp-header">
          <div className="vp-brand">
            <StudioLogo
              logoDataUrl={settings.logoDataUrl}
              studioName={settings.studioName}
              size={54}
            />
            <div className="vp-brand-info">
              <div className="vp-studio-name">
                {settings.studioName || 'KangPhotos'}
              </div>
              {settings.address.trim() && (
                <div className="vp-studio-meta">{settings.address}</div>
              )}
              {contactParts.length > 0 && (
                <div className="vp-studio-meta">
                  {contactParts.join(' · ')}
                </div>
              )}
            </div>
          </div>

          <div className="vp-doc-head">
            <div className="vp-doc-title">PHIẾU XÁC NHẬN DỊCH VỤ</div>
            <div className="vp-doc-date">
              <span className="vp-doc-date-label">Ngày lập</span>
              <span className="vp-doc-date-value">
                {formatDateVN(voucher.issueDate)}
              </span>
            </div>
          </div>
        </header>

        <div className="vp-rule-strong" />

        {/* Two-column Info: KHÁCH HÀNG & LỊCH CHỤP */}
        <section className="vp-info-columns">
          <div className="vp-info-col">
            <div className="vp-kicker vp-kicker--underlined">KHÁCH HÀNG</div>
            <div className="vp-kv-list">
              <div className="vp-kv-row">
                <span className="vp-kv-label">Họ tên</span>
                <span className="vp-kv-value vp-kv-value--bold">
                  {voucher.customerName.trim() || '—'}
                </span>
              </div>
              <div className="vp-kv-row">
                <span className="vp-kv-label">Điện thoại</span>
                <span className="vp-kv-value vp-tabular">
                  {voucher.customerPhone.trim() || '—'}
                </span>
              </div>
              <div className="vp-kv-row">
                <span className="vp-kv-label">Email</span>
                <span
                  className={`vp-kv-value ${!voucher.customerEmail.trim() ? 'vp-muted' : ''}`}
                >
                  {voucher.customerEmail.trim() || '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="vp-info-col">
            <div className="vp-kicker vp-kicker--underlined">LỊCH CHỤP</div>
            <div className="vp-kv-list">
              <div className="vp-kv-row">
                <span className="vp-kv-label">Số buổi</span>
                <span className="vp-kv-value vp-kv-value--bold">
                  {voucher.sessions.length} buổi
                </span>
              </div>
              {voucher.sessions.length === 0 ? (
                <div className="vp-kv-row">
                  <span className="vp-kv-label">Ngày</span>
                  <span className="vp-kv-value vp-muted">—</span>
                </div>
              ) : (
                voucher.sessions.map((session) => (
                  <div key={session.id} className="vp-kv-row">
                    <span className="vp-kv-label">Ngày</span>
                    <span className="vp-kv-value">
                      {formatFullDateVN(session.date)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Session Details Table: CHI TIẾT CÁC BUỔI */}
        {voucher.sessions.length > 0 && (
          <section className="vp-sessions-section">
            <div className="vp-kicker">CHI TIẾT CÁC BUỔI</div>
            <table className="vp-table vp-table--sessions">
              <thead>
                <tr>
                  <th className="vp-col-session-no">BUỔI</th>
                  <th className="vp-col-session-title">NỘI DUNG</th>
                  <th className="vp-col-session-date">NGÀY</th>
                  <th className="vp-col-session-time">GIỜ</th>
                  <th className="vp-col-session-loc">ĐỊA ĐIỂM</th>
                </tr>
              </thead>
              <tbody>
                {voucher.sessions.map((session, index) => (
                  <tr key={session.id}>
                    <td className="vp-col-session-no vp-mono vp-bold">
                      {index + 1}
                    </td>
                    <td className="vp-col-session-title vp-bold">
                      {session.title.trim() || `Buổi ${index + 1}`}
                    </td>
                    <td className="vp-col-session-date">
                      {formatFullDateVN(session.date)}
                    </td>
                    <td className="vp-col-session-time vp-mono">
                      {formatTimeRange(session.startTime, session.endTime)}
                    </td>
                    <td className="vp-col-session-loc">
                      {session.location.trim() || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <div className="vp-rule-strong vp-rule-strong--mid" />

        {/* Services & Pricing Table */}
        <section className="vp-pricing-section">
          <table className="vp-table vp-table--pricing">
            <thead>
              <tr>
                <th className="vp-col-desc">MÔ TẢ</th>
                <th className="vp-col-qty">SL</th>
                <th className="vp-col-price">ĐƠN GIÁ</th>
                <th className="vp-col-discount">GIẢM</th>
                <th className="vp-col-total">THÀNH TIỀN</th>
              </tr>
            </thead>
            <tbody>
              {voucher.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="vp-empty-row">
                    Chưa có hạng mục dịch vụ
                  </td>
                </tr>
              ) : (
                voucher.items.map((item) => {
                  const lineTotal = calculateLineTotal(item)
                  return (
                    <tr key={item.id}>
                      <td className="vp-col-desc vp-bold">
                        {item.description.trim() || 'Dịch vụ'}
                      </td>
                      <td className="vp-col-qty vp-mono">{item.quantity}</td>
                      <td className="vp-col-price vp-mono">
                        {formatNumber(item.unitPrice)}
                      </td>
                      <td className="vp-col-discount vp-mono">
                        {item.discount > 0 ? (
                          <span className="vp-discount-val">
                            -{formatNumber(item.discount)}
                          </span>
                        ) : (
                          <span className="vp-muted">—</span>
                        )}
                      </td>
                      <td className="vp-col-total vp-mono vp-bold">
                        {formatNumber(lineTotal)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </section>

        {/* Service Details List: NỘI DUNG DỊCH VỤ */}
        {detailLines.length > 0 && (
          <section className="vp-details-section">
            <div className="vp-kicker">NỘI DUNG DỊCH VỤ</div>
            <div className="vp-details-list">
              {detailLines.map((line, index) => (
                <div key={index} className="vp-details-line">
                  {line}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Financial Summary Box */}
        <section className="vp-summary-card">
          <div className="vp-summary-row vp-summary-row--total">
            <span className="vp-summary-label">Tổng phiếu</span>
            <span className="vp-summary-amount vp-mono vp-bold">
              {formatVND(totals.grandTotal)}
            </span>
          </div>

          {voucher.deposits.map((dep, idx) => (
            <div key={dep.id} className="vp-summary-row vp-summary-row--deposit">
              <span className="vp-summary-label">
                <span>{dep.label.trim() || `Cọc lần ${idx + 1}`}</span>
                {dep.date && (
                  <span className="vp-summary-date vp-mono">
                    {formatDateVN(dep.date)}
                  </span>
                )}
              </span>
              <span className="vp-summary-amount vp-mono">
                {formatVND(dep.amount)}
              </span>
            </div>
          ))}

          <div className="vp-summary-row vp-summary-row--remaining">
            <span className="vp-summary-label vp-bold">Số tiền còn lại</span>
            <span className="vp-summary-amount vp-mono vp-bold">
              {formatVND(totals.remaining)}
            </span>
          </div>
        </section>

        {/* Flex spacer pushes terms & signature cleanly to bottom of A4 sheet */}
        <div className="vp-bottom-spacer" />

        {/* Bottom Terms & Customer Confirmation */}
        <section className="vp-bottom-section">
          <div className="vp-terms-col">
            <div className="vp-terms-heading">ĐIỀU KHOẢN</div>
            <div className="vp-terms-list">
              {termLines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>
          </div>

          <div className="vp-confirm-col">
            <p className="vp-confirm-text">{settings.confirmationNote}</p>

            <div className="vp-confirm-box">
              <div className="vp-confirm-box-label">
                XÁC NHẬN CỦA KHÁCH HÀNG
              </div>
              <div className="vp-confirm-box-name">
                {voucher.customerName.trim() || '\u00A0'}
              </div>
            </div>

            <div className="vp-studio-sign">
              {settings.studioName || 'KangPhotos'}
            </div>
          </div>
        </section>

        {/* Micro Footer */}
        <footer className="vp-micro-footer">
          <span>
            {settings.footerLeftText ||
              `Phiếu lập qua ${settings.brandSlug || 'kangphotos'}`}
          </span>
          <span>
            {settings.footerRightText || settings.brandSlug || 'kangphotos'}
          </span>
        </footer>
      </div>
    )
  }
)
