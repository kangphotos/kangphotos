import { forwardRef, useEffect, useState } from 'react'
import type { StudioSettings, Voucher } from '../types/studio'
import {
  calculateTotals,
  formatDateVN,
  formatVND,
  formatWeekdayVN,
  numberToVietnameseWords,
  PAYMENT_METHOD_LABEL,
  STATUS_META,
} from '../utils/format'
import { generateVietQRDataUrl } from '../utils/vietqr'
import { StudioLogo } from './StudioLogo'

interface VoucherPreviewProps {
  voucher: Voucher
  settings: StudioSettings
  compact?: boolean
}

export const VoucherPreview = forwardRef<HTMLDivElement, VoucherPreviewProps>(
  function VoucherPreview({ voucher, settings, compact = false }, ref) {
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
    const totals = calculateTotals(voucher)
    const statusMeta = STATUS_META[voucher.status]
    const qrAmount = totals.remaining > 0 ? totals.remaining : totals.grandTotal
    const shootWeekday = formatWeekdayVN(voucher.shootDate)
    const termLines = voucher.terms
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    useEffect(() => {
      let active = true
      generateVietQRDataUrl(settings, qrAmount, voucher.code)
        .then((url) => {
          if (active) setQrDataUrl(url)
        })
        .catch(() => {
          if (active) setQrDataUrl(null)
        })
      return () => {
        active = false
      }
    }, [
      settings.showVietQR,
      settings.bankBin,
      settings.bankAccountNumber,
      qrAmount,
      voucher.code,
      settings,
    ])

    return (
      <div
        ref={ref}
        className={`voucher-sheet ${compact ? 'voucher-sheet--compact' : ''}`}
      >
        <div className="voucher-outer-frame">
          <div className="voucher-inner-frame">
            {/* Header: Studio Identity & Document Code */}
            <header className="voucher-header">
              <div className="voucher-brand">
                <StudioLogo
                  logoDataUrl={settings.logoDataUrl}
                  studioName={settings.studioName}
                  size={56}
                />
                <div className="voucher-brand-text">
                  <div className="voucher-studio-name">{settings.studioName}</div>
                  {settings.tagline && (
                    <div className="voucher-studio-tagline">{settings.tagline}</div>
                  )}
                  <div className="voucher-studio-contact">
                    <span>Hotline: {settings.hotline}</span>
                    {settings.email && <span>• {settings.email}</span>}
                    {settings.website && <span>• {settings.website}</span>}
                  </div>
                  {settings.address && (
                    <div className="voucher-studio-address">{settings.address}</div>
                  )}
                </div>
              </div>

              <div className="voucher-doc-meta">
                <div className="voucher-code-box">
                  <span className="voucher-code-label">MÃ PHIẾU</span>
                  <span className="voucher-code-value">{voucher.code}</span>
                </div>
                <div className="voucher-date-row">
                  <span>Ngày lập:</span>
                  <strong>{formatDateVN(voucher.issueDate)}</strong>
                </div>
                <div className={`voucher-status-pill ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </div>
              </div>
            </header>

            {/* Formal Title */}
            <div className="voucher-title-block">
              <div className="voucher-ornament-line" />
              <div className="voucher-title-inner">
                <h2 className="voucher-title-vi">PHIẾU XÁC NHẬN DỊCH VỤ</h2>
                <p className="voucher-title-en">STUDIO SERVICE CONFIRMATION VOUCHER</p>
              </div>
              <div className="voucher-ornament-line" />
            </div>

            {/* Info Grid: Customer & Shooting Schedule */}
            <section className="voucher-info-grid">
              <div className="voucher-info-card">
                <div className="voucher-section-kicker">I. THÔNG TIN KHÁCH HÀNG</div>
                <dl className="voucher-dl">
                  <div className="voucher-dl-row">
                    <dt>Khách hàng</dt>
                    <dd className="voucher-strong">
                      {voucher.customerName.trim() || 'Chưa nhập tên khách hàng'}
                    </dd>
                  </div>
                  <div className="voucher-dl-row">
                    <dt>Điện thoại / Zalo</dt>
                    <dd className="voucher-tabular">
                      {voucher.customerPhone.trim() || '—'}
                    </dd>
                  </div>
                  <div className="voucher-dl-row">
                    <dt>Email</dt>
                    <dd>{voucher.customerEmail.trim() || '—'}</dd>
                  </div>
                  <div className="voucher-dl-row">
                    <dt>Địa chỉ</dt>
                    <dd>{voucher.customerAddress.trim() || '—'}</dd>
                  </div>
                </dl>
              </div>

              <div className="voucher-info-card">
                <div className="voucher-section-kicker">II. LỊCH CHỤP & EKIP THỰC HIỆN</div>
                <dl className="voucher-dl">
                  <div className="voucher-dl-row">
                    <dt>Ngày chụp</dt>
                    <dd className="voucher-strong">
                      {voucher.shootDate
                        ? `${shootWeekday ? `${shootWeekday}, ` : ''}${formatDateVN(voucher.shootDate)}`
                        : 'Chưa ấn định'}
                    </dd>
                  </div>
                  <div className="voucher-dl-row">
                    <dt>Khung giờ</dt>
                    <dd className="voucher-tabular">
                      {voucher.shootStartTime || '—'}
                      {voucher.shootEndTime ? ` – ${voucher.shootEndTime}` : ''}
                    </dd>
                  </div>
                  <div className="voucher-dl-row">
                    <dt>Địa điểm</dt>
                    <dd>{voucher.shootLocation.trim() || 'Tại Studio'}</dd>
                  </div>
                  <div className="voucher-dl-row">
                    <dt>Ekip phụ trách</dt>
                    <dd>{voucher.photographer.trim() || '—'}</dd>
                  </div>
                </dl>
              </div>
            </section>

            {/* Optional Concept / Delivery Note strip */}
            {(voucher.conceptNote.trim() || voucher.deliveryDate) && (
              <div className="voucher-concept-strip">
                {voucher.conceptNote.trim() && (
                  <div className="voucher-concept-item">
                    <span className="voucher-concept-label">Concept / Yêu cầu chụp:</span>
                    <span>{voucher.conceptNote}</span>
                  </div>
                )}
                {voucher.deliveryDate && (
                  <div className="voucher-delivery-pill">
                    <span>Dự kiến giao ảnh:</span>
                    <strong>{formatDateVN(voucher.deliveryDate)}</strong>
                  </div>
                )}
              </div>
            )}

            {/* Service Table */}
            <section className="voucher-table-section">
              <div className="voucher-section-kicker">III. CHI TIẾT HẠNG MỤC DỊCH VỤ</div>
              <table className="voucher-table">
                <thead>
                  <tr>
                    <th className="col-stt">STT</th>
                    <th className="col-name">Hạng mục dịch vụ &amp; Quyền lợi</th>
                    <th className="col-unit">ĐVT</th>
                    <th className="col-qty">SL</th>
                    <th className="col-price">Đơn giá</th>
                    <th className="col-total">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {voucher.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="voucher-table-empty">
                        Chưa có hạng mục dịch vụ nào được thêm vào phiếu.
                      </td>
                    </tr>
                  ) : (
                    voucher.items.map((item, idx) => {
                      const lineTotal =
                        Math.max(0, item.quantity) * Math.max(0, item.unitPrice)
                      return (
                        <tr key={item.id}>
                          <td className="col-stt voucher-tabular">{idx + 1}</td>
                          <td className="col-name">
                            <div className="voucher-item-title">
                              {item.name.trim() || 'Dịch vụ chụp ảnh'}
                            </div>
                            {item.description.trim() && (
                              <div className="voucher-item-desc">
                                {item.description}
                              </div>
                            )}
                          </td>
                          <td className="col-unit">{item.unit || 'Gói'}</td>
                          <td className="col-qty voucher-tabular">{item.quantity}</td>
                          <td className="col-price voucher-tabular">
                            {formatVND(item.unitPrice)}
                          </td>
                          <td className="col-total voucher-tabular voucher-strong">
                            {formatVND(lineTotal)}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </section>

            {/* Bottom Summary: Payment Bank/QR + Totals */}
            <section className="voucher-summary-grid">
              <div className="voucher-payment-box">
                <div className="voucher-section-kicker">IV. THÔNG TIN THANH TOÁN</div>
                <div className="voucher-bank-layout">
                  {qrDataUrl && (
                    <div className="voucher-qr-frame">
                      <img src={qrDataUrl} alt="Mã VietQR thanh toán" />
                      <span className="voucher-qr-caption">Quét mã VietQR</span>
                    </div>
                  )}
                  <div className="voucher-bank-details">
                    <div className="voucher-bank-row">
                      <span>Ngân hàng:</span>
                      <strong>{settings.bankName || '—'}</strong>
                    </div>
                    <div className="voucher-bank-row">
                      <span>Số tài khoản:</span>
                      <strong className="voucher-tabular voucher-acc-number">
                        {settings.bankAccountNumber || '—'}
                      </strong>
                    </div>
                    <div className="voucher-bank-row">
                      <span>Chủ tài khoản:</span>
                      <strong>{settings.bankAccountName || '—'}</strong>
                    </div>
                    <div className="voucher-bank-row">
                      <span>Nội dung CK:</span>
                      <strong className="voucher-transfer-note">
                        {voucher.code} {voucher.customerPhone.replace(/\s+/g, '')}
                      </strong>
                    </div>
                    {voucher.depositAmount > 0 && (
                      <div className="voucher-deposit-meta">
                        Hình thức cọc: {PAYMENT_METHOD_LABEL[voucher.depositMethod]}
                        {voucher.depositDate
                          ? ` (${formatDateVN(voucher.depositDate)})`
                          : ''}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="voucher-totals-box">
                <div className="voucher-total-line">
                  <span>Tạm tính</span>
                  <span className="voucher-tabular">{formatVND(totals.subtotal)}</span>
                </div>

                {totals.discountAmount > 0 && (
                  <div className="voucher-total-line voucher-discount-line">
                    <span>
                      Ưu đãi / Giảm giá
                      {voucher.discountType === 'percent'
                        ? ` (${voucher.discountValue}%)`
                        : ''}
                    </span>
                    <span className="voucher-tabular">
                      −{formatVND(totals.discountAmount)}
                    </span>
                  </div>
                )}

                <div className="voucher-total-line voucher-grand-total">
                  <span>TỔNG GIÁ TRỊ DỊCH VỤ</span>
                  <span className="voucher-tabular">{formatVND(totals.grandTotal)}</span>
                </div>

                <div className="voucher-total-line voucher-deposit-line">
                  <span>Đã đặt cọc / Thanh toán</span>
                  <span className="voucher-tabular">
                    {formatVND(totals.deposit)}
                  </span>
                </div>

                <div className="voucher-total-line voucher-remaining-line">
                  <span>CÒN LẠI PHẢI THANH TOÁN</span>
                  <span className="voucher-tabular">
                    {formatVND(totals.remaining)}
                  </span>
                </div>

                <div className="voucher-amount-words">
                  <span>Bằng chữ:</span>{' '}
                  <em>{numberToVietnameseWords(totals.remaining > 0 ? totals.remaining : totals.grandTotal)}</em>
                </div>
              </div>
            </section>

            {/* Terms & Conditions */}
            {termLines.length > 0 && (
              <section className="voucher-terms-section">
                <div className="voucher-section-kicker">V. LƯU Ý &amp; QUY ĐỊNH DỊCH VỤ</div>
                <div className="voucher-terms-list">
                  {termLines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              </section>
            )}

            {/* Signatures & Studio Confirmation Stamp */}
            <section className="voucher-signatures">
              <div className="voucher-sig-col">
                <div className="voucher-sig-role">ĐẠI DIỆN KHÁCH HÀNG</div>
                <div className="voucher-sig-hint">(Ký và ghi rõ họ tên)</div>
                <div className="voucher-sig-space" />
                <div className="voucher-sig-name">
                  {voucher.customerName.trim() || '........................................'}
                </div>
              </div>

              <div className="voucher-sig-col voucher-sig-studio">
                <div className="voucher-sig-role">
                  ĐẠI DIỆN {settings.studioName}
                </div>
                <div className="voucher-sig-hint">(Xác nhận lịch &amp; dịch vụ)</div>
                <div className="voucher-sig-space">
                  {settings.showStamp && (
                    <div
                      className="voucher-stamp"
                      style={{
                        borderColor: statusMeta.color,
                        color: statusMeta.color,
                      }}
                    >
                      <span className="voucher-stamp-studio">
                        {settings.studioName}
                      </span>
                      <span className="voucher-stamp-status">
                        {statusMeta.stampText}
                      </span>
                      <span className="voucher-stamp-date">
                        {formatDateVN(voucher.issueDate)}
                      </span>
                    </div>
                  )}
                </div>
                <div className="voucher-sig-name">
                  {settings.representativeName || settings.studioName}
                </div>
              </div>
            </section>

            {/* Footer */}
            <footer className="voucher-footer">
              <span>{settings.footerThankYou}</span>
            </footer>
          </div>
        </div>
      </div>
    )
  }
)
