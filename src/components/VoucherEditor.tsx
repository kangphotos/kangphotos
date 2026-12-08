import { useEffect, useRef, useState } from 'react'
import {
  Calendar,
  CreditCard,
  Download,
  FilePlus2,
  FileText,
  Layers,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type {
  PaymentMethod,
  ServicePreset,
  StudioSettings,
  Voucher,
  VoucherItem,
  VoucherStatus,
} from '../types/studio'
import {
  calculateTotals,
  formatVND,
  generateId,
  PAYMENT_METHOD_LABEL,
  STATUS_META,
} from '../utils/format'
import { VoucherPreview } from './VoucherPreview'

interface VoucherEditorProps {
  voucher: Voucher
  isExisting: boolean
  settings: StudioSettings
  isExportingPng: boolean
  onChange: (updated: Voucher) => void
  onSave: () => void
  onCreateNew: () => void
  onExportPng: (element: HTMLElement | null) => void
  onPrintPdf: () => void
}

const STATUS_OPTIONS: VoucherStatus[] = [
  'pending',
  'deposited',
  'shot',
  'completed',
  'cancelled',
]

export function VoucherEditor({
  voucher,
  isExisting,
  settings,
  isExportingPng,
  onChange,
  onSave,
  onCreateNew,
  onExportPng,
  onPrintPdf,
}: VoucherEditorProps) {
  const previewRef = useRef<HTMLDivElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const [autoScale, setAutoScale] = useState(0.8)
  const [zoomOffset, setZoomOffset] = useState(0)
  const [showPresetMenu, setShowPresetMenu] = useState(false)
  const [compactPreview, setCompactPreview] = useState(false)

  const totals = calculateTotals(voucher)

  // Dynamically fit 794px voucher sheet into available preview column width
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return

    const updateScale = () => {
      const availableWidth = el.clientWidth - 36
      if (availableWidth <= 0) return
      const fit = Math.min(1, Math.max(0.38, availableWidth / 794))
      setAutoScale(fit)
    }

    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const effectiveScale = Math.min(1.15, Math.max(0.35, autoScale + zoomOffset))

  const updateField = <K extends keyof Voucher>(field: K, value: Voucher[K]) => {
    onChange({
      ...voucher,
      [field]: value,
      updatedAt: new Date().toISOString(),
    })
  }

  const updateItem = (itemId: string, patch: Partial<VoucherItem>) => {
    const nextItems = voucher.items.map((item) =>
      item.id === itemId ? { ...item, ...patch } : item
    )
    updateField('items', nextItems)
  }

  const addBlankItem = () => {
    const nextItem: VoucherItem = {
      id: generateId(),
      name: '',
      description: '',
      unit: 'Gói',
      quantity: 1,
      unitPrice: 0,
    }
    updateField('items', [...voucher.items, nextItem])
  }

  const addPresetItem = (preset: ServicePreset) => {
    const nextItem: VoucherItem = {
      id: generateId(),
      name: preset.name,
      description: preset.description,
      unit: preset.unit,
      quantity: 1,
      unitPrice: preset.unitPrice,
    }
    updateField('items', [...voucher.items, nextItem])
    setShowPresetMenu(false)
  }

  const removeItem = (itemId: string) => {
    updateField(
      'items',
      voucher.items.filter((item) => item.id !== itemId)
    )
  }

  const applyDepositPercentage = (percent: number) => {
    const amount = Math.round((totals.grandTotal * percent) / 100)
    const nextStatus: VoucherStatus =
      percent >= 100
        ? 'completed'
        : percent > 0 && voucher.status === 'pending'
          ? 'deposited'
          : voucher.status

    onChange({
      ...voucher,
      depositAmount: amount,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    })
  }

  return (
    <div className="editor-workspace">
      {/* Left Column: Structured Form */}
      <div className="editor-form-pane no-print">
        <div className="editor-pane-header">
          <div>
            <h1 className="page-title">
              {isExisting ? `Chỉnh sửa phiếu ${voucher.code}` : 'Tạo Phiếu Xác Nhận Mới'}
            </h1>
            <p className="page-subtitle">
              Chỉnh sửa trực tiếp — bản xem trước cập nhật theo thời gian thực.
            </p>
          </div>
          <button
            type="button"
            id="btn-new-voucher"
            className="btn btn-ghost"
            onClick={onCreateNew}
            title="Tạo phiếu trắng mới"
          >
            <FilePlus2 size={16} />
            <span>Phiếu mới</span>
          </button>
        </div>

        {/* Section 1: Meta & Status */}
        <section className="form-section">
          <div className="form-section-head">
            <FileText size={16} />
            <h2>Thông tin phiếu &amp; Trạng thái</h2>
          </div>
          <div className="form-grid-3">
            <label className="field">
              <span>Mã phiếu</span>
              <input
                id="input-voucher-code"
                type="text"
                value={voucher.code}
                onChange={(e) => updateField('code', e.target.value)}
                placeholder="KP-202612-001"
              />
            </label>
            <label className="field">
              <span>Ngày lập phiếu</span>
              <input
                id="input-issue-date"
                type="date"
                value={voucher.issueDate}
                onChange={(e) => updateField('issueDate', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Trạng thái</span>
              <select
                id="select-voucher-status"
                value={voucher.status}
                onChange={(e) =>
                  updateField('status', e.target.value as VoucherStatus)
                }
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_META[status].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* Section 2: Customer */}
        <section className="form-section">
          <div className="form-section-head">
            <User size={16} />
            <h2>Thông tin khách hàng</h2>
          </div>
          <div className="form-grid-2">
            <label className="field">
              <span>Họ và tên khách hàng *</span>
              <input
                id="input-customer-name"
                type="text"
                value={voucher.customerName}
                onChange={(e) => updateField('customerName', e.target.value)}
                placeholder="VD: Nguyễn Minh Anh & Trần Quốc Bảo"
              />
            </label>
            <label className="field">
              <span>Số điện thoại / Zalo *</span>
              <input
                id="input-customer-phone"
                type="tel"
                value={voucher.customerPhone}
                onChange={(e) => updateField('customerPhone', e.target.value)}
                placeholder="VD: 0909 123 456"
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                id="input-customer-email"
                type="email"
                value={voucher.customerEmail}
                onChange={(e) => updateField('customerEmail', e.target.value)}
                placeholder="khachhang@email.com"
              />
            </label>
            <label className="field">
              <span>Địa chỉ / Khu vực</span>
              <input
                id="input-customer-address"
                type="text"
                value={voucher.customerAddress}
                onChange={(e) => updateField('customerAddress', e.target.value)}
                placeholder="VD: Quận 3, TP. HCM"
              />
            </label>
          </div>
        </section>

        {/* Section 3: Shoot Schedule */}
        <section className="form-section">
          <div className="form-section-head">
            <Calendar size={16} />
            <h2>Lịch chụp &amp; Ekip thực hiện</h2>
          </div>
          <div className="form-grid-3">
            <label className="field">
              <span>Ngày chụp</span>
              <input
                id="input-shoot-date"
                type="date"
                value={voucher.shootDate}
                onChange={(e) => updateField('shootDate', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Giờ bắt đầu</span>
              <input
                id="input-shoot-start"
                type="time"
                value={voucher.shootStartTime}
                onChange={(e) => updateField('shootStartTime', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Giờ kết thúc</span>
              <input
                id="input-shoot-end"
                type="time"
                value={voucher.shootEndTime}
                onChange={(e) => updateField('shootEndTime', e.target.value)}
              />
            </label>
          </div>
          <div className="form-grid-2">
            <label className="field">
              <span>Địa điểm chụp</span>
              <input
                id="input-shoot-location"
                type="text"
                value={voucher.shootLocation}
                onChange={(e) => updateField('shootLocation', e.target.value)}
                placeholder="Phòng chụp Studio / Địa điểm ngoại cảnh"
              />
            </label>
            <label className="field">
              <span>Nhiếp ảnh gia / Ekip</span>
              <input
                id="input-photographer"
                type="text"
                value={voucher.photographer}
                onChange={(e) => updateField('photographer', e.target.value)}
                placeholder="VD: Khang Nguyễn & Makeup Linh Chi"
              />
            </label>
          </div>
          <div className="form-grid-2">
            <label className="field">
              <span>Concept &amp; Yêu cầu buổi chụp</span>
              <input
                id="input-concept-note"
                type="text"
                value={voucher.conceptNote}
                onChange={(e) => updateField('conceptNote', e.target.value)}
                placeholder="VD: Concept Hàn Quốc tối giản, hoa tươi..."
              />
            </label>
            <label className="field">
              <span>Ngày dự kiến giao ảnh</span>
              <input
                id="input-delivery-date"
                type="date"
                value={voucher.deliveryDate}
                onChange={(e) => updateField('deliveryDate', e.target.value)}
              />
            </label>
          </div>
        </section>

        {/* Section 4: Service Items */}
        <section className="form-section">
          <div className="form-section-head form-section-head--between">
            <div className="form-section-head-title">
              <Layers size={16} />
              <h2>Hạng mục dịch vụ ({voucher.items.length})</h2>
            </div>
            <div className="item-actions-bar">
              <div className="preset-dropdown-wrap">
                <button
                  type="button"
                  id="btn-open-presets"
                  className="btn btn-soft btn-sm"
                  onClick={() => setShowPresetMenu((prev) => !prev)}
                >
                  <Sparkles size={14} />
                  <span>Chọn từ bảng giá</span>
                </button>
                {showPresetMenu && (
                  <div className="preset-dropdown">
                    <div className="preset-dropdown-title">
                      Bảng giá gói dịch vụ Studio
                    </div>
                    {settings.servicePresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="preset-option"
                        onClick={() => addPresetItem(preset)}
                      >
                        <div>
                          <div className="preset-option-name">{preset.name}</div>
                          <div className="preset-option-cat">
                            {preset.category} • {preset.unit}
                          </div>
                        </div>
                        <span className="preset-option-price">
                          {formatVND(preset.unitPrice)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                id="btn-add-item"
                className="btn btn-outline btn-sm"
                onClick={addBlankItem}
              >
                <Plus size={14} />
                <span>Thêm dòng</span>
              </button>
            </div>
          </div>

          <div className="service-items-stack">
            {voucher.items.map((item, idx) => (
              <div key={item.id} className="service-item-editor">
                <div className="service-item-top">
                  <span className="service-item-index">#{idx + 1}</span>
                  <input
                    type="text"
                    className="service-item-name-input"
                    value={item.name}
                    onChange={(e) => updateItem(item.id, { name: e.target.value })}
                    placeholder="Tên gói chụp / hạng mục dịch vụ"
                  />
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    onClick={() => removeItem(item.id)}
                    title="Xoá hạng mục"
                    aria-label="Xoá hạng mục"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <textarea
                  rows={2}
                  className="service-item-desc-input"
                  value={item.description}
                  onChange={(e) =>
                    updateItem(item.id, { description: e.target.value })
                  }
                  placeholder="Mô tả quyền lợi (số lượng ảnh retouch, trang phục, makeup, file gốc...)"
                />

                <div className="service-item-numbers">
                  <label className="field field--compact">
                    <span>ĐVT</span>
                    <input
                      type="text"
                      value={item.unit}
                      onChange={(e) => updateItem(item.id, { unit: e.target.value })}
                      placeholder="Gói"
                    />
                  </label>
                  <label className="field field--compact">
                    <span>Số lượng</span>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(item.id, {
                          quantity: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                  <label className="field field--compact">
                    <span>Đơn giá (VNĐ)</span>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateItem(item.id, {
                          unitPrice: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                  <div className="service-item-subtotal">
                    <span>Thành tiền</span>
                    <strong>{formatVND(item.quantity * item.unitPrice)}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: Payment & Deposit */}
        <section className="form-section">
          <div className="form-section-head">
            <CreditCard size={16} />
            <h2>Thanh toán, Ưu đãi &amp; Đặt cọc</h2>
          </div>
          <div className="form-grid-2">
            <label className="field">
              <span>Loại ưu đãi / giảm giá</span>
              <select
                value={voucher.discountType}
                onChange={(e) =>
                  updateField(
                    'discountType',
                    e.target.value as 'amount' | 'percent'
                  )
                }
              >
                <option value="amount">Giảm theo số tiền (VNĐ)</option>
                <option value="percent">Giảm theo phần trăm (%)</option>
              </select>
            </label>
            <label className="field">
              <span>
                Giá trị giảm ({voucher.discountType === 'percent' ? '%' : 'VNĐ'})
              </span>
              <input
                id="input-discount-value"
                type="number"
                min={0}
                step={voucher.discountType === 'percent' ? 1 : 50000}
                value={voucher.discountValue}
                onChange={(e) =>
                  updateField(
                    'discountValue',
                    Math.max(0, Number(e.target.value) || 0)
                  )
                }
              />
            </label>
          </div>

          <div className="form-grid-3">
            <label className="field">
              <span>Đã đặt cọc (VNĐ)</span>
              <input
                id="input-deposit-amount"
                type="number"
                min={0}
                step={100000}
                value={voucher.depositAmount}
                onChange={(e) =>
                  updateField(
                    'depositAmount',
                    Math.max(0, Number(e.target.value) || 0)
                  )
                }
              />
            </label>
            <label className="field">
              <span>Hình thức thanh toán</span>
              <select
                value={voucher.depositMethod}
                onChange={(e) =>
                  updateField('depositMethod', e.target.value as PaymentMethod)
                }
              >
                {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map(
                  (method) => (
                    <option key={method} value={method}>
                      {PAYMENT_METHOD_LABEL[method]}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="field">
              <span>Ngày đặt cọc</span>
              <input
                type="date"
                value={voucher.depositDate}
                onChange={(e) => updateField('depositDate', e.target.value)}
              />
            </label>
          </div>

          <div className="quick-deposit-bar">
            <span>Đặt cọc nhanh:</span>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyDepositPercentage(30)}
            >
              Cọc 30%
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyDepositPercentage(50)}
            >
              Cọc 50%
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyDepositPercentage(100)}
            >
              Thanh toán 100%
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyDepositPercentage(0)}
            >
              Chưa cọc (0đ)
            </button>
          </div>

          <div className="editor-totals-strip">
            <div>
              <span>Tổng cộng</span>
              <strong>{formatVND(totals.grandTotal)}</strong>
            </div>
            <div>
              <span>Đã cọc</span>
              <strong>{formatVND(totals.deposit)}</strong>
            </div>
            <div className="editor-totals-remaining">
              <span>Còn lại</span>
              <strong>{formatVND(totals.remaining)}</strong>
            </div>
          </div>
        </section>

        {/* Section 6: Terms & Notes */}
        <section className="form-section">
          <div className="form-section-head">
            <FileText size={16} />
            <h2>Quy định trên phiếu &amp; Ghi chú nội bộ</h2>
          </div>
          <label className="field">
            <span>Lưu ý &amp; Quy định dịch vụ (hiển thị trên phiếu)</span>
            <textarea
              rows={4}
              value={voucher.terms}
              onChange={(e) => updateField('terms', e.target.value)}
            />
          </label>
          <label className="field">
            <span>Ghi chú nội bộ Studio (không in lên phiếu)</span>
            <textarea
              rows={2}
              value={voucher.internalNote}
              onChange={(e) => updateField('internalNote', e.target.value)}
              placeholder="Ghi chú riêng cho ekip: thử đồ, yêu cầu đặc biệt, đạo cụ..."
            />
          </label>
        </section>
      </div>

      {/* Right Column: Sticky Live Preview & Export Actions */}
      <div className="editor-preview-pane">
        <div className="preview-toolbar no-print">
          <div className="preview-toolbar-left">
            <button
              type="button"
              id="btn-save-voucher"
              className="btn btn-primary"
              onClick={onSave}
            >
              <Save size={16} />
              <span>{isExisting ? 'Cập nhật phiếu' : 'Lưu vào danh sách'}</span>
            </button>
            <button
              type="button"
              id="btn-export-png"
              className="btn btn-accent"
              disabled={isExportingPng}
              onClick={() => onExportPng(previewRef.current)}
            >
              <Download size={16} />
              <span>{isExportingPng ? 'Đang xuất PNG...' : 'Xuất PNG'}</span>
            </button>
            <button
              type="button"
              id="btn-print-pdf"
              className="btn btn-outline"
              onClick={onPrintPdf}
            >
              <Printer size={16} />
              <span>In / Lưu PDF</span>
            </button>
          </div>

          <div className="preview-toolbar-right">
            <label className="compact-toggle" title="Chế độ gọn cho phiếu nhiều dòng">
              <input
                type="checkbox"
                checked={compactPreview}
                onChange={(e) => setCompactPreview(e.target.checked)}
              />
              <span>Gọn</span>
            </label>
            <div className="zoom-controls">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setZoomOffset((z) => Math.max(-0.3, z - 0.1))}
                aria-label="Thu nhỏ"
                title="Thu nhỏ"
              >
                <ZoomOut size={15} />
              </button>
              <span className="zoom-readout">
                {Math.round(effectiveScale * 100)}%
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setZoomOffset((z) => Math.min(0.3, z + 0.1))}
                aria-label="Phóng to"
                title="Phóng to"
              >
                <ZoomIn size={15} />
              </button>
            </div>
          </div>
        </div>

        <div ref={viewportRef} className="preview-stage">
          <div
            className="preview-scale-box"
            style={{
              width: `${794 * effectiveScale}px`,
            }}
          >
            <div
              className="preview-scale-inner"
              style={{
                transform: `scale(${effectiveScale})`,
                transformOrigin: 'top left',
              }}
            >
              <VoucherPreview
                ref={previewRef}
                voucher={voucher}
                settings={settings}
                compact={compactPreview}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
