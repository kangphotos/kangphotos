import { useEffect, useRef, useState } from 'react'
import {
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  CreditCard,
  Download,
  FilePlus2,
  FileText,
  Layers,
  Plus,
  Printer,
  Receipt,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  Users,
  Wallet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type {
  CrewPayout,
  DepositPayment,
  PaymentMethod,
  ServicePreset,
  ShootSession,
  ShowExpense,
  StudioSettings,
  TeamMember,
  Voucher,
  VoucherItem,
  VoucherStatus,
} from '../types/studio'
import {
  calculateLineTotal,
  calculateShowFinance,
  calculateTotals,
  EXPENSE_CATEGORIES,
  formatVND,
  generateId,
  getTodayISO,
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
  onOpenCalendarSync: () => void
  onOpenSmartImport: () => void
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
  onOpenCalendarSync,
  onOpenSmartImport,
}: VoucherEditorProps) {
  const previewRef = useRef<HTMLDivElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const [autoScale, setAutoScale] = useState(0.78)
  const [zoomOffset, setZoomOffset] = useState(0)
  const [showPresetMenu, setShowPresetMenu] = useState(false)
  const [compactPreview, setCompactPreview] = useState(false)

  const totals = calculateTotals(voucher)
  const finance = calculateShowFinance(voucher)
  const crewPayouts = voucher.crewPayouts ?? []
  const expenses = voucher.expenses ?? []

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return

    const updateScale = () => {
      const availableWidth = el.clientWidth - 36
      if (availableWidth <= 0) return
      const fit = Math.min(1, Math.max(0.36, availableWidth / 794))
      setAutoScale(fit)
    }

    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const effectiveScale = Math.min(1.15, Math.max(0.35, autoScale + zoomOffset))

  const updateField = <K extends keyof Voucher>(
    field: K,
    value: Voucher[K]
  ) => {
    onChange({
      ...voucher,
      [field]: value,
      updatedAt: new Date().toISOString(),
    })
  }

  // --- Sessions ---
  const addSession = () => {
    const last = voucher.sessions[voucher.sessions.length - 1]
    const nextSession: ShootSession = {
      id: generateId(),
      title:
        voucher.sessions.length === 0
          ? 'Nhà Gái'
          : voucher.sessions.length === 1
            ? 'Nhà Trai'
            : `Buổi ${voucher.sessions.length + 1}`,
      date: last?.date || getTodayISO(),
      startTime: last?.startTime || '07:00',
      endTime: last?.endTime || '11:00',
      location: settings.defaultLocation || '',
      assignedMemberIds: last?.assignedMemberIds
        ? [...last.assignedMemberIds]
        : [],
    }
    updateField('sessions', [...voucher.sessions, nextSession])
  }

  const updateSession = (id: string, patch: Partial<ShootSession>) => {
    updateField(
      'sessions',
      voucher.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s))
    )
  }

  const toggleSessionMember = (sessionId: string, memberId: string) => {
    updateField(
      'sessions',
      voucher.sessions.map((s) => {
        if (s.id !== sessionId) return s
        const current = new Set(s.assignedMemberIds ?? [])
        if (current.has(memberId)) current.delete(memberId)
        else current.add(memberId)
        return { ...s, assignedMemberIds: Array.from(current) }
      })
    )
  }

  const removeSession = (id: string) => {
    updateField(
      'sessions',
      voucher.sessions.filter((s) => s.id !== id)
    )
  }

  // --- Service Items ---
  const addBlankItem = () => {
    const nextItem: VoucherItem = {
      id: generateId(),
      description: '',
      quantity: 1,
      unitPrice: 0,
      discount: 0,
    }
    updateField('items', [...voucher.items, nextItem])
  }

  const addPresetItem = (preset: ServicePreset) => {
    const nextItem: VoucherItem = {
      id: generateId(),
      description: preset.description,
      quantity: preset.defaultQuantity || 1,
      unitPrice: preset.unitPrice,
      discount: 0,
    }
    const nextItems = [...voucher.items, nextItem]
    let nextDetails = voucher.serviceDetails
    if (preset.detailLine && !nextDetails.includes(preset.detailLine)) {
      nextDetails = nextDetails.trim()
        ? `${nextDetails.trim()}\n${preset.detailLine}`
        : preset.detailLine
    }
    onChange({
      ...voucher,
      items: nextItems,
      serviceDetails: nextDetails,
      updatedAt: new Date().toISOString(),
    })
    setShowPresetMenu(false)
  }

  const updateItem = (id: string, patch: Partial<VoucherItem>) => {
    updateField(
      'items',
      voucher.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      )
    )
  }

  const removeItem = (id: string) => {
    updateField(
      'items',
      voucher.items.filter((item) => item.id !== id)
    )
  }

  const appendDetailSnippet = (snippet: string) => {
    const current = voucher.serviceDetails.trim()
    const next = current ? `${current}\n${snippet}` : snippet
    updateField('serviceDetails', next)
  }

  // --- Deposits ---
  const addDeposit = (customAmount?: number, customLabel?: string) => {
    const idx = voucher.deposits.length + 1
    const nextDep: DepositPayment = {
      id: generateId(),
      label: customLabel || `Cọc lần ${idx}`,
      date: getTodayISO(),
      amount: customAmount ?? 0,
      method: 'transfer',
    }
    const nextDeposits = [...voucher.deposits, nextDep]
    const totalPaid = nextDeposits.reduce((s, d) => s + d.amount, 0)
    const nextStatus: VoucherStatus =
      totalPaid >= totals.grandTotal && totals.grandTotal > 0
        ? 'completed'
        : totalPaid > 0 && voucher.status === 'pending'
          ? 'deposited'
          : voucher.status

    onChange({
      ...voucher,
      deposits: nextDeposits,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    })
  }

  const updateDeposit = (id: string, patch: Partial<DepositPayment>) => {
    updateField(
      'deposits',
      voucher.deposits.map((d) => (d.id === id ? { ...d, ...patch } : d))
    )
  }

  const removeDeposit = (id: string) => {
    updateField(
      'deposits',
      voucher.deposits.filter((d) => d.id !== id)
    )
  }

  const applyQuickDepositPercent = (percent: number) => {
    const targetAmount = Math.round((totals.grandTotal * percent) / 100)
    if (percent === 100 && voucher.deposits.length > 0 && totals.remaining > 0) {
      addDeposit(
        totals.remaining,
        `Thanh toán lần ${voucher.deposits.length + 1}`
      )
      return
    }
    if (voucher.deposits.length === 0) {
      addDeposit(targetAmount, percent >= 100 ? 'Thanh toán đủ' : 'Cọc lần 1')
      return
    }
    const updated = voucher.deposits.map((d, i) =>
      i === 0 ? { ...d, amount: targetAmount } : d
    )
    const nextStatus: VoucherStatus =
      percent >= 100
        ? 'completed'
        : targetAmount > 0 && voucher.status === 'pending'
          ? 'deposited'
          : voucher.status
    onChange({
      ...voucher,
      deposits: updated,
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
              {isExisting
                ? `Chỉnh sửa phiếu${voucher.customerName ? ` · ${voucher.customerName}` : ''}`
                : 'Tạo Phiếu Xác Nhận Mới'}
            </h1>
            <p className="page-subtitle">
              Nhập thông tin bên trái — bản xem trước phiếu cập nhật ngay theo thời gian thực.
            </p>
          </div>
          <div className="header-actions-group">
            <button
              type="button"
              id="btn-open-smart-import"
              className="btn btn-soft"
              onClick={onOpenSmartImport}
              title="Dán văn bản tổng hợp (Zalo, ghi chú) để tự điền phiếu"
            >
              <Sparkles size={16} />
              <span>Nhập nhanh</span>
            </button>
            <button
              type="button"
              id="btn-new-voucher"
              className="btn btn-ghost"
              onClick={onCreateNew}
              title="Khởi tạo phiếu mới"
            >
              <FilePlus2 size={16} />
              <span>Phiếu mới</span>
            </button>
          </div>
        </div>

        {/* Section 1: Issue Date & Meta */}
        <section className="form-section">
          <div className="form-section-head">
            <FileText size={16} />
            <h2>Thông tin phiếu</h2>
          </div>
          <div className="form-grid-3">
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
              <span>Trạng thái quản lý</span>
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
            <label className="field">
              <span>Mã phiếu (nội bộ)</span>
              <input
                id="input-voucher-code"
                type="text"
                value={voucher.code}
                onChange={(e) => updateField('code', e.target.value)}
                placeholder="KP-202612-001"
              />
            </label>
          </div>
        </section>

        {/* Section 2: Customer */}
        <section className="form-section">
          <div className="form-section-head">
            <User size={16} />
            <h2>Khách hàng</h2>
          </div>
          <div className="form-grid-3">
            <label className="field">
              <span>Họ tên *</span>
              <input
                id="input-customer-name"
                type="text"
                value={voucher.customerName}
                onChange={(e) => updateField('customerName', e.target.value)}
                placeholder="VD: Minh"
              />
            </label>
            <label className="field">
              <span>Điện thoại *</span>
              <input
                id="input-customer-phone"
                type="tel"
                value={voucher.customerPhone}
                onChange={(e) => updateField('customerPhone', e.target.value)}
                placeholder="VD: 0968353263"
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                id="input-customer-email"
                type="email"
                value={voucher.customerEmail}
                onChange={(e) => updateField('customerEmail', e.target.value)}
                placeholder="Để trống hiển thị —"
              />
            </label>
          </div>
        </section>

        {/* Section 3: Multi-Session Schedule & Internal Crew Assignment */}
        <section className="form-section">
          <div className="form-section-head form-section-head--between">
            <div className="form-section-head-title">
              <Calendar size={16} />
              <h2>Lịch chụp &amp; Chi tiết các buổi ({voucher.sessions.length})</h2>
            </div>
            <div className="item-actions-bar">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={onOpenCalendarSync}
                title="Gửi lịch làm việc lên Google Calendar & Email team"
              >
                <CalendarCheck2 size={14} />
                <span>Gửi Google Lịch</span>
              </button>
              <button
                type="button"
                id="btn-add-session"
                className="btn btn-outline btn-sm"
                onClick={addSession}
              >
                <Plus size={14} />
                <span>Thêm buổi</span>
              </button>
            </div>
          </div>

          <div className="stack-list">
            {voucher.sessions.length === 0 ? (
              <div className="inline-empty">
                Chưa có buổi chụp nào. Nhấn “Thêm buổi” để thêm lịch chụp.
              </div>
            ) : (
              voucher.sessions.map((session, idx) => (
                <div key={session.id} className="sub-card">
                  <div className="sub-card-top">
                    <span className="sub-card-badge">Buổi {idx + 1}</span>
                    <input
                      type="text"
                      className="sub-card-title-input"
                      value={session.title}
                      onChange={(e) =>
                        updateSession(session.id, { title: e.target.value })
                      }
                      placeholder="VD: Nhà Gái, Nhà Trai, Lễ Ăn Hỏi..."
                    />
                    {session.googleEventUrl && (
                      <a
                        href={session.googleEventUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="gcal-synced-link"
                        title="Đã đồng bộ Google Calendar"
                      >
                        <CheckCircle2 size={13} />
                        <span>G-Cal</span>
                      </a>
                    )}
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => removeSession(session.id)}
                      title="Xoá buổi chụp"
                      aria-label="Xoá buổi chụp"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="form-grid-4-session">
                    <label className="field field--compact">
                      <span>Ngày chụp</span>
                      <input
                        type="date"
                        value={session.date}
                        onChange={(e) =>
                          updateSession(session.id, { date: e.target.value })
                        }
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Địa điểm</span>
                      <input
                        type="text"
                        value={session.location}
                        onChange={(e) =>
                          updateSession(session.id, {
                            location: e.target.value,
                          })
                        }
                        placeholder="VD: Hải An"
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Từ giờ</span>
                      <input
                        type="time"
                        value={session.startTime}
                        onChange={(e) =>
                          updateSession(session.id, {
                            startTime: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Đến giờ</span>
                      <input
                        type="time"
                        value={session.endTime}
                        onChange={(e) =>
                          updateSession(session.id, { endTime: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  {/* Internal Team Assignment (does not appear on customer voucher) */}
                  {settings.teamMembers.length > 0 && (
                    <div className="session-crew-bar">
                      <span className="session-crew-label">
                        <Users size={12} />
                        <span>Ekip (gửi mail):</span>
                      </span>
                      <div className="team-chip-list">
                        {settings.teamMembers.map((member) => {
                          const selected = (
                            session.assignedMemberIds ?? []
                          ).includes(member.id)
                          return (
                            <button
                              key={member.id}
                              type="button"
                              className={`team-chip team-chip--sm ${selected ? 'is-selected' : ''}`}
                              onClick={() =>
                                toggleSessionMember(session.id, member.id)
                              }
                              title={
                                member.email
                                  ? `${member.name} · ${member.email}`
                                  : `${member.name} (chưa có email)`
                              }
                            >
                              <span>{member.name || 'Thành viên'}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Section 4: Service Pricing & Service Details */}
        <section className="form-section">
          <div className="form-section-head form-section-head--between">
            <div className="form-section-head-title">
              <Layers size={16} />
              <h2>Bảng giá &amp; Nội dung dịch vụ</h2>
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
                      Bảng giá dịch vụ Studio
                    </div>
                    {settings.servicePresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="preset-option"
                        onClick={() => addPresetItem(preset)}
                      >
                        <div>
                          <div className="preset-option-name">
                            {preset.description}
                          </div>
                          <div className="preset-option-cat">
                            {preset.category}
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
                <span>Thêm hạng mục</span>
              </button>
            </div>
          </div>

          <div className="stack-list">
            {voucher.items.map((item, idx) => (
              <div key={item.id} className="sub-card">
                <div className="sub-card-top">
                  <span className="sub-card-badge">#{idx + 1}</span>
                  <input
                    type="text"
                    className="sub-card-title-input"
                    value={item.description}
                    onChange={(e) =>
                      updateItem(item.id, { description: e.target.value })
                    }
                    placeholder="VD: Photo, Video, Flycam..."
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

                <div className="service-item-numbers">
                  <label className="field field--compact">
                    <span>Số lượng (SL)</span>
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
                      step={100000}
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateItem(item.id, {
                          unitPrice: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                  <label className="field field--compact">
                    <span>Giảm (VNĐ)</span>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={item.discount}
                      onChange={(e) =>
                        updateItem(item.id, {
                          discount: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                  <div className="service-item-subtotal">
                    <span>Thành tiền</span>
                    <strong>{formatVND(calculateLineTotal(item))}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="details-editor-block">
            <label className="field">
              <span>Nội dung dịch vụ (chỉ hiển thị trên phiếu khách hàng, không gửi team / Google Lịch)</span>
              <textarea
                id="input-service-details"
                rows={3}
                value={voucher.serviceDetails}
                onChange={(e) => updateField('serviceDetails', e.target.value)}
                placeholder={'1 Chụp truyền thống\n1 Phóng sự cưới\n1 Quay phóng sự'}
              />
            </label>
            {settings.quickDetailSnippets.length > 0 && (
              <div className="quick-chips-bar">
                <span className="quick-chips-label">Chèn nhanh:</span>
                {settings.quickDetailSnippets.map((snippet) => (
                  <button
                    key={snippet}
                    type="button"
                    className="chip-btn"
                    onClick={() => appendDetailSnippet(snippet)}
                  >
                    + {snippet}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Section 5: Multi-Deposit Payments */}
        <section className="form-section">
          <div className="form-section-head form-section-head--between">
            <div className="form-section-head-title">
              <CreditCard size={16} />
              <h2>Đặt cọc &amp; Thanh toán ({voucher.deposits.length})</h2>
            </div>
            <button
              type="button"
              id="btn-add-deposit"
              className="btn btn-outline btn-sm"
              onClick={() => addDeposit()}
            >
              <Plus size={14} />
              <span>Thêm đợt cọc</span>
            </button>
          </div>

          <div className="quick-chips-bar">
            <span className="quick-chips-label">Đặt cọc nhanh:</span>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyQuickDepositPercent(30)}
            >
              Cọc 30%
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyQuickDepositPercent(50)}
            >
              Cọc 50%
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyQuickDepositPercent(100)}
            >
              Thanh toán đủ 100%
            </button>
          </div>

          <div className="stack-list">
            {voucher.deposits.length === 0 ? (
              <div className="inline-empty">
                Chưa có khoản cọc nào. Nhấn “Thêm đợt cọc” hoặc chọn mức cọc nhanh ở trên.
              </div>
            ) : (
              voucher.deposits.map((dep, idx) => (
                <div key={dep.id} className="deposit-row-card">
                  <div className="deposit-row-top">
                    <label className="field field--compact">
                      <span>Tên đợt</span>
                      <input
                        type="text"
                        value={dep.label}
                        onChange={(e) =>
                          updateDeposit(dep.id, { label: e.target.value })
                        }
                        placeholder={`Cọc lần ${idx + 1}`}
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Ngày cọc</span>
                      <input
                        type="date"
                        value={dep.date}
                        onChange={(e) =>
                          updateDeposit(dep.id, { date: e.target.value })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger deposit-remove-btn"
                      onClick={() => removeDeposit(dep.id)}
                      title="Xoá đợt cọc"
                      aria-label="Xoá đợt cọc"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="deposit-row-bottom">
                    <label className="field field--compact">
                      <span>Số tiền (VNĐ)</span>
                      <input
                        type="number"
                        min={0}
                        step={100000}
                        value={dep.amount}
                        onChange={(e) =>
                          updateDeposit(dep.id, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Hình thức</span>
                      <select
                        value={dep.method}
                        onChange={(e) =>
                          updateDeposit(dep.id, {
                            method: e.target.value as PaymentMethod,
                          })
                        }
                      >
                        {(
                          Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]
                        ).map((m) => (
                          <option key={m} value={m}>
                            {PAYMENT_METHOD_LABEL[m]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="editor-totals-strip">
            <div>
              <span>Tổng phiếu</span>
              <strong>{formatVND(totals.grandTotal)}</strong>
            </div>
            <div>
              <span>Đã cọc</span>
              <strong>{formatVND(totals.totalDeposit)}</strong>
            </div>
            <div className="editor-totals-remaining">
              <span>Số tiền còn lại</span>
              <strong>{formatVND(totals.remaining)}</strong>
            </div>
          </div>
        </section>

        {/* Section 6: Terms & Internal Note */}
        <section className="form-section">
          <div className="form-section-head">
            <FileText size={16} />
            <h2>Điều khoản &amp; Ghi chú nội bộ</h2>
          </div>
          <label className="field">
            <span>Điều khoản (hiển thị trên phiếu)</span>
            <textarea
              id="input-terms"
              rows={4}
              value={voucher.terms}
              onChange={(e) => updateField('terms', e.target.value)}
            />
          </label>
          <label className="field">
            <span>Ghi chú nội bộ Studio (không in lên phiếu, có đính kèm khi gửi lịch team)</span>
            <textarea
              rows={2}
              value={voucher.internalNote}
              onChange={(e) => updateField('internalNote', e.target.value)}
              placeholder="Ghi chú phân công ekip, lưu ý đặc biệt..."
            />
          </label>
        </section>

        {/* Section 7: Internal Crew Payroll, Show Expenses & Net Profit */}
        <section className="form-section form-section--internal" id="section-show-payroll">
          <div className="form-section-head form-section-head--between">
            <div className="form-section-head-title">
              <Wallet size={16} />
              <h2>Chấm công Ekip &amp; Lợi nhuận show (Nội bộ)</h2>
            </div>
            <div className="item-actions-bar">
              <button
                type="button"
                id="btn-pull-crew-from-sessions"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  const assignedIds = new Set<string>()
                  for (const s of voucher.sessions) {
                    for (const id of s.assignedMemberIds ?? []) {
                      assignedIds.add(id)
                    }
                  }
                  const existingMemberIds = new Set(
                    crewPayouts.map((p) => p.memberId).filter(Boolean)
                  )
                  const additions: CrewPayout[] = []
                  for (const member of settings.teamMembers) {
                    if (
                      assignedIds.has(member.id) &&
                      !existingMemberIds.has(member.id)
                    ) {
                      additions.push({
                        id: generateId(),
                        memberId: member.id,
                        memberName: member.name || 'Thành viên',
                        role: member.role || '',
                        fee: member.defaultFee || 0,
                        bonus: 0,
                        paid: false,
                      })
                    }
                  }
                  if (additions.length > 0) {
                    updateField('crewPayouts', [...crewPayouts, ...additions])
                  }
                }}
                title="Tự thêm các thành viên đã gán ở các buổi chụp vào bảng chấm công"
              >
                <Users size={14} />
                <span>Lấy từ ekip buổi chụp</span>
              </button>
              <button
                type="button"
                id="btn-add-crew-payout"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  const next: CrewPayout = {
                    id: generateId(),
                    memberName: '',
                    role: '',
                    fee: 0,
                    bonus: 0,
                    paid: false,
                  }
                  updateField('crewPayouts', [...crewPayouts, next])
                }}
              >
                <Plus size={14} />
                <span>Thêm CTV / Thợ</span>
              </button>
            </div>
          </div>

          {settings.teamMembers.length > 0 && (
            <div className="quick-chips-bar">
              <span className="quick-chips-label">Thêm nhanh từ Team:</span>
              {settings.teamMembers.map((member: TeamMember) => (
                <button
                  key={member.id}
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    const next: CrewPayout = {
                      id: generateId(),
                      memberId: member.id,
                      memberName: member.name || 'Thành viên',
                      role: member.role || '',
                      fee: member.defaultFee || 0,
                      bonus: 0,
                      paid: false,
                    }
                    updateField('crewPayouts', [...crewPayouts, next])
                  }}
                >
                  + {member.name}
                  {member.defaultFee
                    ? ` (${formatVND(member.defaultFee)})`
                    : ''}
                </button>
              ))}
            </div>
          )}

          <div className="stack-list">
            {crewPayouts.length === 0 ? (
              <div className="inline-empty">
                Chưa chấm công thành viên nào cho show này. Bấm tên thành viên ở trên hoặc “Lấy từ ekip buổi chụp”.
              </div>
            ) : (
              crewPayouts.map((payout) => {
                const updatePayout = (patch: Partial<CrewPayout>) => {
                  updateField(
                    'crewPayouts',
                    crewPayouts.map((p) =>
                      p.id === payout.id ? { ...p, ...patch } : p
                    )
                  )
                }
                return (
                  <div key={payout.id} className="sub-card">
                    <div className="sub-card-top">
                      <input
                        type="text"
                        className="sub-card-title-input"
                        value={payout.memberName}
                        onChange={(e) =>
                          updatePayout({ memberName: e.target.value })
                        }
                        placeholder="Tên thợ / CTV"
                      />
                      <button
                        type="button"
                        className={`paid-toggle-pill ${payout.paid ? 'is-paid' : ''}`}
                        onClick={() =>
                          updatePayout({
                            paid: !payout.paid,
                            paidDate: !payout.paid ? getTodayISO() : undefined,
                          })
                        }
                      >
                        {payout.paid ? 'Đã trả ✓' : 'Chưa trả'}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() =>
                          updateField(
                            'crewPayouts',
                            crewPayouts.filter((p) => p.id !== payout.id)
                          )
                        }
                        aria-label="Xoá dòng chấm công"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="form-grid-3">
                      <label className="field field--compact">
                        <span>Vai trò</span>
                        <input
                          type="text"
                          value={payout.role}
                          onChange={(e) =>
                            updatePayout({ role: e.target.value })
                          }
                          placeholder="Photo / Video"
                        />
                      </label>
                      <label className="field field--compact">
                        <span>Cát-xê (VNĐ)</span>
                        <input
                          type="number"
                          min={0}
                          step={100000}
                          value={payout.fee}
                          onChange={(e) =>
                            updatePayout({
                              fee: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </label>
                      <label className="field field--compact">
                        <span>Phụ cấp / Thưởng</span>
                        <input
                          type="number"
                          min={0}
                          step={50000}
                          value={payout.bonus}
                          onChange={(e) =>
                            updatePayout({
                              bonus: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Other Show Expenses */}
          <div className="expenses-subhead">
            <div className="expenses-subhead-title">
              <Receipt size={14} />
              <span>Chi phí khác của show ({expenses.length})</span>
            </div>
            <button
              type="button"
              id="btn-add-show-expense"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                const next: ShowExpense = {
                  id: generateId(),
                  category: EXPENSE_CATEGORIES[0],
                  description: '',
                  amount: 0,
                }
                updateField('expenses', [...expenses, next])
              }}
            >
              <Plus size={12} />
              <span>Thêm chi phí</span>
            </button>
          </div>

          {expenses.length > 0 && (
            <div className="stack-list">
              {expenses.map((ex) => {
                const updateExpense = (patch: Partial<ShowExpense>) => {
                  updateField(
                    'expenses',
                    expenses.map((item) =>
                      item.id === ex.id ? { ...item, ...patch } : item
                    )
                  )
                }
                return (
                  <div key={ex.id} className="expense-row-card">
                    <select
                      value={ex.category}
                      onChange={(e) =>
                        updateExpense({ category: e.target.value })
                      }
                      aria-label="Danh mục chi phí"
                    >
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={ex.description}
                      onChange={(e) =>
                        updateExpense({ description: e.target.value })
                      }
                      placeholder="Mô tả (VD: In album, xăng xe...)"
                    />
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={ex.amount}
                      onChange={(e) =>
                        updateExpense({
                          amount: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      placeholder="VNĐ"
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() =>
                        updateField(
                          'expenses',
                          expenses.filter((item) => item.id !== ex.id)
                        )
                      }
                      aria-label="Xoá chi phí"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Live Show Net Profit Strip */}
          <div className="editor-profit-strip">
            <div>
              <span>Doanh thu</span>
              <strong>{formatVND(finance.grandTotal)}</strong>
            </div>
            <div>
              <span>Cát-xê Ekip</span>
              <strong>{formatVND(finance.crewCost)}</strong>
            </div>
            <div>
              <span>Chi phí khác</span>
              <strong>{formatVND(finance.expenseCost)}</strong>
            </div>
            <div className="editor-profit-net">
              <span>
                <TrendingUp size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
                Lợi nhuận ({finance.profitMargin}%)
              </span>
              <strong
                className={
                  finance.netProfit >= 0 ? 'text-paid' : 'text-danger'
                }
              >
                {formatVND(finance.netProfit)}
              </strong>
            </div>
          </div>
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
              <span>{isExisting ? 'Cập nhật phiếu' : 'Lưu phiếu'}</span>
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
              <span>In / PDF</span>
            </button>
            <button
              type="button"
              id="btn-open-gcal"
              className="btn btn-soft"
              onClick={onOpenCalendarSync}
              title="Gửi lịch làm việc lên Google Calendar & Email cho team"
            >
              <CalendarCheck2 size={16} />
              <span>Google Lịch</span>
            </button>
          </div>

          <div className="preview-toolbar-right">
            <label
              className="compact-toggle"
              title="Thu gọn khoảng cách khi phiếu có nhiều buổi/dòng"
            >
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
