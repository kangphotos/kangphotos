import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Mail,
  Phone,
  QrCode,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import type { StudioSettings, TeamMember, Voucher } from '../types/studio'
import {
  formatDateVN,
  formatVND,
  generateId,
  getTodayISO,
} from '../utils/format'
import {
  buildVietQrUrl,
  compressQrImageFile,
  computeStaffMemberPayroll,
  getBankLabel,
  getStaffInitials,
  stripVietnameseAccents,
  VIETQR_BANKS,
} from '../utils/staffPayroll'

interface StaffDirectoryViewProps {
  vouchers: Voucher[]
  settings: StudioSettings
  onUpdateTeamMembers: (members: TeamMember[], toastText?: string) => void
  onEditVoucher: (voucher: Voucher) => void
  onTogglePayoutPaid: (
    voucherId: string,
    payoutId: string,
    paid: boolean
  ) => void
  onMarkMemberPaidForPeriod: (
    entries: Array<{ voucherId: string; payoutId: string }>
  ) => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

function formatCompactMoney(amount: number): string {
  if (amount <= 0) return '0đ'
  if (amount >= 1_000_000) {
    const tr = amount / 1_000_000
    return `${Number.isInteger(tr) ? tr : tr.toFixed(1).replace(/\.0$/, '')}tr`
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`
  }
  return `${amount}đ`
}

function createEmptyMemberDraft(): TeamMember {
  return {
    id: generateId(),
    name: '',
    role: 'Photographer',
    email: '',
    phone: '',
    defaultFee: 1500000,
    bankBin: '',
    bankAccountNumber: '',
    bankAccountName: '',
    qrImageDataUrl: null,
    note: '',
  }
}

export function StaffDirectoryView({
  vouchers,
  settings,
  onUpdateTeamMembers,
  onEditVoucher,
  onTogglePayoutPaid,
  onMarkMemberPaidForPeriod,
  onNotify,
}: StaffDirectoryViewProps) {
  const today = new Date(`${getTodayISO()}T00:00:00`)
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState<number | null>(today.getMonth()) // 0-11 or null for all-time
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string>(
    () => settings.teamMembers[0]?.id ?? ''
  )
  const [includeAmountInQr, setIncludeAmountInQr] = useState(true)
  const [qrSourcePref, setQrSourcePref] = useState<'auto' | 'vietqr' | 'upload'>(
    'auto'
  )
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Modal Add/Edit State
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null)
  const [draft, setDraft] = useState<TeamMember>(() => createEmptyMemberDraft())
  const [isUploadingQr, setIsUploadingQr] = useState(false)
  const qrFileInputRef = useRef<HTMLInputElement | null>(null)
  const detailPanelRef = useRef<HTMLDivElement | null>(null)

  const members = settings.teamMembers

  const effectiveSelectedId = useMemo(() => {
    if (members.some((m) => m.id === selectedId)) return selectedId
    return members[0]?.id ?? ''
  }, [members, selectedId])

  const selectedMember = useMemo(
    () => members.find((m) => m.id === effectiveSelectedId) ?? null,
    [members, effectiveSelectedId]
  )

  const periodLabel =
    viewMonth === null
      ? 'Tất cả thời gian'
      : `Tháng ${viewMonth + 1}/${viewYear}`

  // Precompute current-period report for every member (for list rows & top KPIs)
  const reportsByMemberId = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof computeStaffMemberPayroll>
    >()
    for (const m of members) {
      map.set(m.id, computeStaffMemberPayroll(m, vouchers, viewYear, viewMonth))
    }
    return map
  }, [members, vouchers, viewYear, viewMonth])

  const teamSummary = useMemo(() => {
    let totalShows = 0
    let totalSalary = 0
    let totalPaid = 0
    let totalUnpaid = 0
    for (const r of reportsByMemberId.values()) {
      totalShows += r.showCount
      totalSalary += r.totalAmount
      totalPaid += r.paidAmount
      totalUnpaid += r.unpaidAmount
    }
    return {
      staffCount: members.length,
      totalShows,
      totalSalary,
      totalPaid,
      totalUnpaid,
    }
  }, [members.length, reportsByMemberId])

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter((m) => {
      const hay = [
        m.name,
        m.role,
        m.phone || '',
        m.email || '',
        getBankLabel(m.bankBin),
        m.bankAccountNumber || '',
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [members, query])

  const selectedReport = selectedMember
    ? (reportsByMemberId.get(selectedMember.id) ??
      computeStaffMemberPayroll(selectedMember, vouchers, viewYear, viewMonth))
    : null

  const transferAddInfo = useMemo(() => {
    if (!selectedMember) return ''
    const suffix =
      viewMonth !== null
        ? `T${viewMonth + 1}/${viewYear}`
        : `${viewYear}`
    const cleanName = stripVietnameseAccents(
      selectedMember.name.trim() || 'Nhan su'
    )
    return `Luong ${suffix} ${cleanName}`.trim()
  }, [selectedMember, viewMonth, viewYear])

  const selectedVietQrUrl = useMemo(() => {
    if (!selectedMember) return null
    const qrAmount =
      includeAmountInQr && selectedReport && selectedReport.unpaidAmount > 0
        ? selectedReport.unpaidAmount
        : 0
    return buildVietQrUrl({
      bankBin: selectedMember.bankBin,
      accountNumber: selectedMember.bankAccountNumber,
      accountName: selectedMember.bankAccountName || selectedMember.name,
      amount: qrAmount,
      addInfo: transferAddInfo,
    })
  }, [selectedMember, selectedReport, includeAmountInQr, transferAddInfo])

  const hasUploadedQr = Boolean(selectedMember?.qrImageDataUrl)
  const hasVietQr = Boolean(selectedVietQrUrl)
  const activeQrMode: 'vietqr' | 'upload' | 'none' =
    qrSourcePref === 'upload' && hasUploadedQr
      ? 'upload'
      : qrSourcePref === 'vietqr' && hasVietQr
        ? 'vietqr'
        : hasVietQr
          ? 'vietqr'
          : hasUploadedQr
            ? 'upload'
            : 'none'

  const draftVietQrUrl = useMemo(
    () =>
      buildVietQrUrl({
        bankBin: draft.bankBin,
        accountNumber: draft.bankAccountNumber,
        accountName: draft.bankAccountName || draft.name,
      }),
    [draft.bankBin, draft.bankAccountNumber, draft.bankAccountName, draft.name]
  )

  const handleSelectMember = (id: string) => {
    setSelectedId(id)
    setConfirmDeleteId(null)
    setQrSourcePref('auto')
    if (window.innerWidth <= 920) {
      window.setTimeout(() => {
        detailPanelRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
      }, 60)
    }
  }

  const openCreateModal = () => {
    setDraft(createEmptyMemberDraft())
    setEditorMode('create')
  }

  const openEditModal = (member: TeamMember) => {
    setDraft({
      ...member,
      phone: member.phone || '',
      email: member.email || '',
      bankBin: member.bankBin || '',
      bankAccountNumber: member.bankAccountNumber || '',
      bankAccountName: member.bankAccountName || '',
      qrImageDataUrl: member.qrImageDataUrl || null,
      note: member.note || '',
    })
    setEditorMode('edit')
  }

  const handleSaveDraft = () => {
    const cleanName = draft.name.trim()
    if (!cleanName) {
      onNotify('Vui lòng nhập họ tên nhân sự.', 'error')
      return
    }
    const normalized: TeamMember = {
      ...draft,
      name: cleanName,
      role: draft.role.trim() || 'Thành viên ekip',
      email: draft.email.trim(),
      phone: (draft.phone || '').trim(),
      defaultFee:
        draft.defaultFee && draft.defaultFee > 0
          ? Math.round(draft.defaultFee)
          : undefined,
      bankBin: (draft.bankBin || '').trim() || undefined,
      bankAccountNumber:
        (draft.bankAccountNumber || '').replace(/\s+/g, '').trim() || undefined,
      bankAccountName: (draft.bankAccountName || '').trim() || undefined,
      qrImageDataUrl: draft.qrImageDataUrl || null,
      note: (draft.note || '').trim() || undefined,
    }

    if (editorMode === 'create') {
      const nextList = [...members, normalized]
      onUpdateTeamMembers(nextList, `Đã thêm nhân sự ${normalized.name}`)
      setSelectedId(normalized.id)
    } else {
      const nextList = members.map((m) =>
        m.id === normalized.id ? normalized : m
      )
      onUpdateTeamMembers(
        nextList,
        `Đã cập nhật thông tin nhân sự ${normalized.name}`
      )
      setSelectedId(normalized.id)
    }
    setEditorMode(null)
  }

  const handleDeleteMember = (member: TeamMember) => {
    const nextList = members.filter((m) => m.id !== member.id)
    onUpdateTeamMembers(nextList, `Đã xoá nhân sự ${member.name}`)
    setConfirmDeleteId(null)
    if (selectedId === member.id) {
      setSelectedId(nextList[0]?.id ?? '')
    }
  }

  const handleUploadQrFile = async (file: File) => {
    setIsUploadingQr(true)
    try {
      const compressed = await compressQrImageFile(file)
      setDraft((prev) => ({ ...prev, qrImageDataUrl: compressed }))
      onNotify('Đã tải ảnh mã QR thành công!', 'info')
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể tải ảnh mã QR.'
      onNotify(msg, 'error')
    } finally {
      setIsUploadingQr(false)
    }
  }

  const copyText = (value: string, label: string) => {
    if (!value.trim()) return
    navigator.clipboard?.writeText(value.trim()).then(
      () => onNotify(`Đã sao chép ${label}: ${value.trim()}`, 'info'),
      () => onNotify(`Không thể sao chép ${label}`, 'error')
    )
  }

  const handleCopyMemberPayroll = () => {
    if (!selectedMember || !selectedReport) return
    const lines: string[] = [
      `BẢNG LƯƠNG ${periodLabel.toUpperCase()} — ${selectedMember.name.toUpperCase()}`,
      `Studio: ${settings.studioName || 'KangPhotos'}`,
      '',
    ]

    selectedReport.entries
      .slice()
      .sort((a, b) => a.shootDate.localeCompare(b.shootDate))
      .forEach((entry, idx) => {
        const bonusText =
          entry.bonus > 0 ? ` (+ phụ cấp ${formatVND(entry.bonus)})` : ''
        const statusText = entry.payout.paid ? 'Đã trả' : 'Chưa trả'
        lines.push(
          `${idx + 1}. ${formatDateVN(entry.shootDate)} · ${entry.voucher.customerName || entry.voucher.code}${entry.payout.role ? ` (${entry.payout.role})` : ''}: ${formatVND(entry.totalAmount)}${bonusText} [${statusText}]`
        )
      })

    lines.push(
      '',
      `Tổng lương (${selectedReport.showCount} show): ${formatVND(selectedReport.totalAmount)}`,
      `Đã thanh toán: ${formatVND(selectedReport.paidAmount)}`,
      `Còn phải thanh toán: ${formatVND(selectedReport.unpaidAmount)}`
    )

    if (selectedMember.bankBin && selectedMember.bankAccountNumber) {
      lines.push(
        `TK nhận lương: ${getBankLabel(selectedMember.bankBin)} · ${selectedMember.bankAccountNumber}${selectedMember.bankAccountName ? ` (${selectedMember.bankAccountName})` : ''}`
      )
    }

    navigator.clipboard?.writeText(lines.join('\n')).then(
      () =>
        onNotify(
          `Đã sao chép bảng lương ${periodLabel} của ${selectedMember.name}!`
        ),
      () => onNotify('Không thể sao chép bảng lương vào clipboard', 'error')
    )
  }

  const goToPrevMonth = () => {
    if (viewMonth === null) {
      setViewMonth(today.getMonth())
      setViewYear(today.getFullYear())
      return
    }
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => (m === null ? 0 : m - 1))
    }
  }

  const goToNextMonth = () => {
    if (viewMonth === null) {
      setViewMonth(today.getMonth())
      setViewYear(today.getFullYear())
      return
    }
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => (m === null ? 0 : m + 1))
    }
  }

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Quản lý Nhân sự</h1>
          <p className="page-subtitle">
            Danh sách thành viên ekip Studio — bấm vào từng nhân sự để xem SĐT, Gmail, bảng lương theo tháng và mã QR chuyển khoản.
          </p>
        </div>
        <div className="header-actions-group">
          <div className="calendar-nav-group">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={goToPrevMonth}
              aria-label="Tháng trước"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="calendar-month-pill">{periodLabel}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={goToNextMonth}
              aria-label="Tháng sau"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${viewMonth === null ? 'btn-primary' : 'btn-outline'}`}
            onClick={() =>
              setViewMonth((curr) => (curr === null ? today.getMonth() : null))
            }
          >
            {viewMonth === null ? 'Đang xem tất cả' : 'Tất cả thời gian'}
          </button>
          <button
            type="button"
            id="btn-add-staff"
            className="btn btn-primary"
            onClick={openCreateModal}
          >
            <UserPlus size={16} />
            <span>Thêm nhân sự</span>
          </button>
        </div>
      </div>

      {/* Top KPI Summary Strip */}
      <div className="metrics-strip">
        <div className="metric-cell">
          <span className="metric-label">Tổng nhân sự</span>
          <strong className="metric-value tabular-nums">
            {teamSummary.staffCount} thành viên
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Lượt đi show ({periodLabel})</span>
          <strong className="metric-value tabular-nums">
            {teamSummary.totalShows} show
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Tổng bảng lương ({periodLabel})</span>
          <strong className="metric-value tabular-nums">
            {formatVND(teamSummary.totalSalary)}
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Còn phải thanh toán</span>
          <strong
            className={`metric-value tabular-nums ${teamSummary.totalUnpaid > 0 ? 'metric-value--accent' : 'metric-value--green'}`}
          >
            {formatVND(teamSummary.totalUnpaid)}
          </strong>
        </div>
      </div>

      {/* Master-Detail Split Directory */}
      <div className="staff-directory-layout">
        {/* Left: Staff List */}
        <aside className="staff-list-panel" aria-label="Danh sách nhân sự">
          <div className="staff-list-head">
            <div className="staff-list-title">
              <Users size={15} />
              <span>Danh sách nhân sự ({filteredMembers.length})</span>
            </div>
            <div className="search-input-wrap staff-search-wrap">
              <Search size={14} />
              <input
                id="input-search-staff"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên, vai trò, SĐT, Gmail..."
              />
            </div>
          </div>

          {members.length === 0 ? (
            <div className="staff-empty-list">
              <p>Chưa có nhân sự nào trong danh sách Studio.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                <UserPlus size={14} />
                <span>Thêm nhân sự đầu tiên</span>
              </button>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="staff-empty-list">
              <p>Không tìm thấy nhân sự khớp từ khoá “{query}”.</p>
            </div>
          ) : (
            <div className="staff-list-items" role="listbox">
              {filteredMembers.map((member) => {
                const report = reportsByMemberId.get(member.id)
                const isSelected = member.id === effectiveSelectedId
                const hasQr = Boolean(
                  member.qrImageDataUrl ||
                    (member.bankBin && member.bankAccountNumber)
                )

                return (
                  <button
                    key={member.id}
                    type="button"
                    id={`staff-item-${member.id}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`staff-list-row ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectMember(member.id)}
                  >
                    <div className="staff-avatar" aria-hidden="true">
                      {getStaffInitials(member.name)}
                    </div>
                    <div className="staff-row-main">
                      <div className="staff-row-top">
                        <strong className="staff-row-name">
                          {member.name || 'Chưa đặt tên'}
                        </strong>
                        {hasQr && (
                          <span
                            className="staff-qr-dot"
                            title="Đã cấu hình mã QR chuyển khoản"
                          >
                            <QrCode size={12} />
                          </span>
                        )}
                      </div>
                      <div className="staff-row-role">
                        {member.role || 'Thành viên ekip'}
                      </div>
                      <div className="staff-row-contact">
                        {member.phone || member.email || 'Chưa cập nhật SĐT / Gmail'}
                      </div>
                    </div>
                    <div className="staff-row-salary">
                      <strong className="tabular-nums">
                        {formatCompactMoney(report?.totalAmount ?? 0)}
                      </strong>
                      <span
                        className={`staff-row-status ${
                          (report?.unpaidAmount ?? 0) > 0
                            ? 'is-unpaid'
                            : (report?.totalAmount ?? 0) > 0
                              ? 'is-paid'
                              : ''
                        }`}
                      >
                        {(report?.unpaidAmount ?? 0) > 0
                          ? `Nợ ${formatCompactMoney(report?.unpaidAmount ?? 0)}`
                          : (report?.showCount ?? 0) > 0
                            ? `${report?.showCount} show ✓`
                            : '0 show'}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </aside>

        {/* Right: Selected Staff Detail Panel */}
        <section
          ref={detailPanelRef}
          id="staff-detail-panel"
          className="staff-detail-panel"
          aria-label="Thông tin chi tiết nhân sự"
        >
          {!selectedMember || !selectedReport ? (
            <div className="staff-detail-empty">
              <Users size={32} />
              <h3>Chọn một nhân sự trong danh sách</h3>
              <p>
                Thông tin liên hệ (SĐT, Gmail), bảng lương chi tiết theo từng tháng và mã QR chuyển khoản sẽ hiển thị tại đây.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={openCreateModal}
              >
                <UserPlus size={15} />
                <span>Thêm nhân sự mới</span>
              </button>
            </div>
          ) : (
            <>
              {/* Top Profile + QR Split Card */}
              <div className="staff-profile-grid">
                {/* Identity & Contact Card */}
                <div className="staff-card staff-identity-card">
                  <div className="staff-identity-head">
                    <div className="staff-identity-left">
                      <div
                        className="staff-avatar staff-avatar--lg"
                        aria-hidden="true"
                      >
                        {getStaffInitials(selectedMember.name)}
                      </div>
                      <div>
                        <h2 id="staff-detail-name" className="staff-detail-name">
                          {selectedMember.name}
                        </h2>
                        <div className="staff-detail-badges">
                          <span className="staff-role-pill">
                            {selectedMember.role || 'Thành viên ekip'}
                          </span>
                          {selectedMember.defaultFee ? (
                            <span className="staff-fee-pill tabular-nums">
                              Cát-xê mặc định:{' '}
                              {formatVND(selectedMember.defaultFee)}/show
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="staff-identity-actions">
                      <button
                        type="button"
                        id="btn-edit-selected-staff"
                        className="btn btn-outline btn-sm"
                        onClick={() => openEditModal(selectedMember)}
                      >
                        <Edit3 size={14} />
                        <span>Chỉnh sửa</span>
                      </button>
                      {confirmDeleteId === selectedMember.id ? (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDeleteMember(selectedMember)}
                        >
                          Xác nhận xoá
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          onClick={() => setConfirmDeleteId(selectedMember.id)}
                          title="Xoá nhân sự"
                          aria-label="Xoá nhân sự"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Contact Info Tiles: Phone & Gmail */}
                  <div className="staff-contact-grid">
                    <div className="staff-contact-tile">
                      <div className="staff-contact-label">
                        <Phone size={13} />
                        <span>Số điện thoại</span>
                      </div>
                      <div className="staff-contact-value-row">
                        {selectedMember.phone ? (
                          <>
                            <a
                              href={`tel:${selectedMember.phone}`}
                              className="staff-contact-link tabular-nums"
                            >
                              {selectedMember.phone}
                            </a>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() =>
                                copyText(
                                  selectedMember.phone || '',
                                  'số điện thoại'
                                )
                              }
                              title="Sao chép số điện thoại"
                              aria-label="Sao chép số điện thoại"
                            >
                              <Copy size={13} />
                            </button>
                          </>
                        ) : (
                          <span className="staff-contact-empty">
                            Chưa nhập SĐT
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="staff-contact-tile">
                      <div className="staff-contact-label">
                        <Mail size={13} />
                        <span>Gmail / Email</span>
                      </div>
                      <div className="staff-contact-value-row">
                        {selectedMember.email ? (
                          <>
                            <a
                              href={`mailto:${selectedMember.email}`}
                              className="staff-contact-link"
                            >
                              {selectedMember.email}
                            </a>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() =>
                                copyText(selectedMember.email, 'Gmail')
                              }
                              title="Sao chép Gmail"
                              aria-label="Sao chép Gmail"
                            >
                              <Copy size={13} />
                            </button>
                          </>
                        ) : (
                          <span className="staff-contact-empty">
                            Chưa nhập Gmail
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bank account quick summary */}
                  {(selectedMember.bankBin ||
                    selectedMember.bankAccountNumber) && (
                    <div className="staff-bank-strip">
                      <div className="staff-bank-strip-left">
                        <Building2 size={14} />
                        <div>
                          <div className="staff-bank-name">
                            {getBankLabel(selectedMember.bankBin) ||
                              'Ngân hàng'}
                            {selectedMember.bankAccountName
                              ? ` · ${selectedMember.bankAccountName.toUpperCase()}`
                              : ''}
                          </div>
                          <div className="staff-bank-acct tabular-nums">
                            STK: {selectedMember.bankAccountNumber || '—'}
                          </div>
                        </div>
                      </div>
                      {selectedMember.bankAccountNumber && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            copyText(
                              selectedMember.bankAccountNumber || '',
                              'số tài khoản'
                            )
                          }
                        >
                          <Copy size={13} />
                          <span>Copy STK</span>
                        </button>
                      )}
                    </div>
                  )}

                  {selectedMember.note && (
                    <div className="staff-note-box">
                      <strong>Ghi chú:</strong> {selectedMember.note}
                    </div>
                  )}
                </div>

                {/* QR Code Card */}
                <div id="staff-qr-card" className="staff-card staff-qr-card">
                  <div className="staff-qr-head">
                    <div className="staff-qr-title">
                      <QrCode size={15} />
                      <span>Mã QR chuyển khoản lương</span>
                    </div>
                    {hasVietQr && hasUploadedQr && (
                      <div className="staff-qr-switch">
                        <button
                          type="button"
                          className={`staff-qr-tab ${activeQrMode === 'vietqr' ? 'is-active' : ''}`}
                          onClick={() => setQrSourcePref('vietqr')}
                        >
                          VietQR
                        </button>
                        <button
                          type="button"
                          className={`staff-qr-tab ${activeQrMode === 'upload' ? 'is-active' : ''}`}
                          onClick={() => setQrSourcePref('upload')}
                        >
                          Ảnh QR
                        </button>
                      </div>
                    )}
                  </div>

                  {activeQrMode === 'none' ? (
                    <div className="staff-qr-empty">
                      <QrCode size={34} />
                      <p>
                        Chưa có mã QR nhận lương. Nhập ngân hàng &amp; STK để tạo VietQR tự động hoặc tải ảnh mã QR lên.
                      </p>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => openEditModal(selectedMember)}
                      >
                        <Upload size={14} />
                        <span>Thiết lập mã QR</span>
                      </button>
                    </div>
                  ) : (
                    <div className="staff-qr-body">
                      <div className="staff-qr-frame">
                        <img
                          src={
                            activeQrMode === 'vietqr'
                              ? (selectedVietQrUrl as string)
                              : (selectedMember.qrImageDataUrl as string)
                          }
                          alt={`Mã QR chuyển khoản của ${selectedMember.name}`}
                          className="staff-qr-image"
                        />
                      </div>

                      {activeQrMode === 'vietqr' && (
                        <div className="staff-qr-controls">
                          <label className="staff-qr-checkbox">
                            <input
                              type="checkbox"
                              checked={includeAmountInQr}
                              onChange={(e) =>
                                setIncludeAmountInQr(e.target.checked)
                              }
                            />
                            <span>
                              Tự điền số tiền còn nợ kỳ này (
                              <strong className="tabular-nums">
                                {formatVND(selectedReport.unpaidAmount)}
                              </strong>
                              )
                            </span>
                          </label>
                          <div className="staff-qr-memo">
                            <span>ND: {transferAddInfo}</span>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() =>
                                copyText(transferAddInfo, 'nội dung CK')
                              }
                              title="Sao chép nội dung chuyển khoản"
                            >
                              <Copy size={12} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly Payroll Section */}
              <div className="staff-card staff-payroll-card">
                <div className="staff-payroll-head">
                  <div>
                    <div className="staff-payroll-title-row">
                      <Wallet size={16} />
                      <h3>Bảng lương {periodLabel}</h3>
                    </div>
                    <p className="staff-payroll-sub">
                      Tổng hợp tự động từ các phiếu chụp có ghi nhận công của{' '}
                      <strong>{selectedMember.name}</strong>.
                    </p>
                  </div>

                  <div className="staff-payroll-actions">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={selectedReport.entries.length === 0}
                      onClick={handleCopyMemberPayroll}
                    >
                      <Copy size={14} />
                      <span>Copy bảng lương Zalo</span>
                    </button>
                    {selectedReport.unpaidAmount > 0 && (
                      <button
                        type="button"
                        id="btn-staff-pay-all-month"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          onMarkMemberPaidForPeriod(
                            selectedReport.entries
                              .filter((e) => !e.payout.paid)
                              .map((e) => ({
                                voucherId: e.voucher.id,
                                payoutId: e.payout.id,
                              }))
                          )
                        }
                      >
                        <CheckCircle2 size={14} />
                        <span>Trả hết kỳ này</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 12-Month Quick Picker Bar */}
                <div
                  className="staff-months-strip"
                  role="tablist"
                  aria-label={`Chọn tháng trong năm ${viewYear}`}
                >
                  {selectedReport.monthsInYear.map((bucket) => {
                    const isActive = viewMonth === bucket.monthIndex
                    const hasIncome = bucket.totalAmount > 0
                    const hasUnpaid = bucket.unpaidAmount > 0
                    return (
                      <button
                        key={bucket.monthIndex}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`staff-month-pill ${isActive ? 'is-active' : ''} ${hasIncome ? 'has-income' : ''}`}
                        onClick={() => setViewMonth(bucket.monthIndex)}
                        title={`Tháng ${bucket.monthIndex + 1}/${viewYear}: ${bucket.showCount} show · ${formatVND(bucket.totalAmount)}`}
                      >
                        <span className="staff-month-label">
                          T{bucket.monthIndex + 1}
                          {hasUnpaid && (
                            <span
                              className="staff-month-unpaid-dot"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="staff-month-amt tabular-nums">
                          {hasIncome
                            ? formatCompactMoney(bucket.totalAmount)
                            : '—'}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* 3-Cell Monthly Payroll KPI */}
                <div className="staff-payroll-kpis">
                  <div className="staff-kpi-box">
                    <span>Tổng lương ({selectedReport.showCount} show)</span>
                    <strong className="tabular-nums">
                      {formatVND(selectedReport.totalAmount)}
                    </strong>
                  </div>
                  <div className="staff-kpi-box">
                    <span>Đã thanh toán</span>
                    <strong className="tabular-nums text-paid">
                      {formatVND(selectedReport.paidAmount)}
                    </strong>
                  </div>
                  <div className="staff-kpi-box">
                    <span>Còn phải trả</span>
                    <strong
                      className={`tabular-nums ${selectedReport.unpaidAmount > 0 ? 'text-remaining' : 'text-paid'}`}
                    >
                      {formatVND(selectedReport.unpaidAmount)}
                    </strong>
                  </div>
                </div>

                {/* Unlogged assigned shows hint */}
                {selectedReport.unloggedAssignedVouchers.length > 0 && (
                  <div className="staff-unlogged-banner">
                    <AlertCircle size={15} />
                    <div>
                      <strong>
                        Có {selectedReport.unloggedAssignedVouchers.length} show đã phân công {selectedMember.name} trong {periodLabel} nhưng chưa nhập cát-xê:
                      </strong>{' '}
                      {selectedReport.unloggedAssignedVouchers.map(
                        ({ voucher, shootDate }, idx) => (
                          <span key={voucher.id}>
                            {idx > 0 ? ', ' : ''}
                            <button
                              type="button"
                              className="btn-link-sm"
                              onClick={() => onEditVoucher(voucher)}
                            >
                              {voucher.customerName || voucher.code} (
                              {formatDateVN(shootDate)})
                            </button>
                          </span>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Detailed Payroll Table */}
                {selectedReport.entries.length === 0 ? (
                  <div className="inline-empty">
                    Chưa có khoản công / lương nào của{' '}
                    <strong>{selectedMember.name}</strong> trong {periodLabel}.
                    Mở phiếu chụp → mục “Chấm công ekip” để ghi nhận cát-xê.
                  </div>
                ) : (
                  <div className="table-scroll-wrap">
                    <table className="data-table staff-payroll-table">
                      <thead>
                        <tr>
                          <th>Ngày chụp</th>
                          <th>Khách hàng / Phiếu</th>
                          <th>Vai trò</th>
                          <th className="col-num">Cát-xê</th>
                          <th className="col-num">Phụ cấp</th>
                          <th className="col-num">Tổng</th>
                          <th className="col-num">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedReport.entries.map((entry) => (
                          <tr key={`${entry.voucher.id}-${entry.payout.id}`}>
                            <td className="tabular-nums">
                              {formatDateVN(entry.shootDate)}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="payroll-entry-link"
                                onClick={() => onEditVoucher(entry.voucher)}
                              >
                                {entry.voucher.customerName ||
                                  entry.voucher.code}
                              </button>
                              <div className="staff-table-sub">
                                {entry.voucher.code}
                                {entry.payout.note
                                  ? ` · ${entry.payout.note}`
                                  : ''}
                              </div>
                            </td>
                            <td>{entry.payout.role || '—'}</td>
                            <td className="col-num tabular-nums">
                              {formatVND(entry.fee)}
                            </td>
                            <td className="col-num tabular-nums">
                              {entry.bonus > 0 ? formatVND(entry.bonus) : '—'}
                            </td>
                            <td className="col-num tabular-nums">
                              <strong>{formatVND(entry.totalAmount)}</strong>
                            </td>
                            <td className="col-num">
                              <button
                                type="button"
                                className={`payout-status-chip ${entry.payout.paid ? 'is-paid' : 'is-unpaid'}`}
                                onClick={() =>
                                  onTogglePayoutPaid(
                                    entry.voucher.id,
                                    entry.payout.id,
                                    !entry.payout.paid
                                  )
                                }
                                title="Bấm để chuyển trạng thái thanh toán"
                              >
                                {entry.payout.paid ? 'Đã trả ✓' : 'Chưa trả'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Add / Edit Staff Modal */}
      {editorMode && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditorMode(null)
          }}
        >
          <div className="modal-card staff-modal-card">
            <header className="modal-header">
              <div className="modal-title-group">
                <div className="modal-icon-badge">
                  <Users size={18} />
                </div>
                <div>
                  <h2 id="staff-modal-title" className="modal-title">
                    {editorMode === 'create'
                      ? 'Thêm nhân sự mới'
                      : `Chỉnh sửa nhân sự: ${draft.name}`}
                  </h2>
                  <p className="modal-subtitle">
                    Lưu thông tin liên hệ, cát-xê mặc định và mã QR nhận lương (tự động đồng bộ giữa PC &amp; điện thoại).
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditorMode(null)}
                aria-label="Đóng"
              >
                <X size={16} />
              </button>
            </header>

            <div className="modal-body">
              <div className="staff-modal-grid">
                {/* Basic Info */}
                <div className="staff-modal-section">
                  <h3 className="staff-modal-section-title">
                    1. Thông tin cơ bản &amp; Liên hệ
                  </h3>
                  <div className="form-grid-2">
                    <label className="field">
                      <span>Họ và tên *</span>
                      <input
                        id="input-staff-name"
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, name: e.target.value }))
                        }
                        placeholder="VD: Quang Hưng, Minh Photo..."
                      />
                    </label>
                    <label className="field">
                      <span>Vai trò / Vị trí</span>
                      <input
                        id="input-staff-role"
                        type="text"
                        value={draft.role}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, role: e.target.value }))
                        }
                        placeholder="VD: Photographer, Quay phim, Makeup..."
                      />
                    </label>
                    <label className="field">
                      <span>Số điện thoại</span>
                      <input
                        id="input-staff-phone"
                        type="tel"
                        value={draft.phone || ''}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, phone: e.target.value }))
                        }
                        placeholder="090xxxxxxx"
                      />
                    </label>
                    <label className="field">
                      <span>Gmail / Email</span>
                      <input
                        id="input-staff-email"
                        type="email"
                        value={draft.email}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, email: e.target.value }))
                        }
                        placeholder="ten@gmail.com"
                      />
                    </label>
                    <label className="field">
                      <span>Cát-xê mặc định mỗi show (VNĐ)</span>
                      <input
                        id="input-staff-fee"
                        type="number"
                        min={0}
                        step={100000}
                        value={draft.defaultFee || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            defaultFee: Number(e.target.value) || 0,
                          }))
                        }
                        placeholder="1500000"
                      />
                    </label>
                    <label className="field">
                      <span>Ghi chú nội bộ</span>
                      <input
                        id="input-staff-note"
                        type="text"
                        value={draft.note || ''}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, note: e.target.value }))
                        }
                        placeholder="VD: Có sẵn máy Sony A7IV, xe riêng..."
                      />
                    </label>
                  </div>
                </div>

                {/* Bank & QR Section */}
                <div className="staff-modal-section">
                  <h3 className="staff-modal-section-title">
                    2. Mã QR &amp; Tài khoản nhận lương
                  </h3>
                  <div className="staff-modal-qr-layout">
                    <div className="staff-modal-qr-fields">
                      <label className="field">
                        <span>Ngân hàng (tạo mã VietQR tự động)</span>
                        <select
                          id="select-staff-bank"
                          value={draft.bankBin || ''}
                          onChange={(e) =>
                            setDraft((p) => ({ ...p, bankBin: e.target.value }))
                          }
                        >
                          <option value="">-- Chọn ngân hàng --</option>
                          {VIETQR_BANKS.map((bank) => (
                            <option key={bank.code} value={bank.code}>
                              {bank.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Số tài khoản</span>
                        <input
                          id="input-staff-bank-acct"
                          type="text"
                          value={draft.bankAccountNumber || ''}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              bankAccountNumber: e.target.value,
                            }))
                          }
                          placeholder="VD: 0904921096"
                        />
                      </label>
                      <label className="field">
                        <span>Tên chủ tài khoản</span>
                        <input
                          id="input-staff-bank-owner"
                          type="text"
                          value={draft.bankAccountName || ''}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              bankAccountName: e.target.value,
                            }))
                          }
                          placeholder="VD: DANG QUANG HUNG"
                        />
                      </label>

                      <div className="staff-qr-upload-bar">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={isUploadingQr}
                          onClick={() => qrFileInputRef.current?.click()}
                        >
                          <Upload size={14} />
                          <span>
                            {isUploadingQr
                              ? 'Đang nén ảnh...'
                              : draft.qrImageDataUrl
                                ? 'Đổi ảnh mã QR'
                                : 'Hoặc tải ảnh mã QR từ máy'}
                          </span>
                        </button>
                        {draft.qrImageDataUrl && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              setDraft((p) => ({ ...p, qrImageDataUrl: null }))
                            }
                          >
                            Xoá ảnh QR
                          </button>
                        )}
                        <input
                          ref={qrFileInputRef}
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) {
                              void handleUploadQrFile(file)
                              e.target.value = ''
                            }
                          }}
                        />
                      </div>
                    </div>

                    <div className="staff-modal-qr-preview">
                      {draft.qrImageDataUrl || draftVietQrUrl ? (
                        <>
                          <img
                            src={
                              (draft.qrImageDataUrl ||
                                draftVietQrUrl) as string
                            }
                            alt="Xem trước mã QR"
                            className="staff-qr-preview-img"
                          />
                          <span className="staff-qr-preview-caption">
                            {draft.qrImageDataUrl
                              ? 'Ảnh QR tải lên (xem được offline)'
                              : 'VietQR tự động (tự điền số tiền khi trả lương)'}
                          </span>
                        </>
                      ) : (
                        <div className="staff-qr-preview-placeholder">
                          <QrCode size={28} />
                          <span>Xem trước mã QR</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditorMode(null)}
              >
                Huỷ
              </button>
              <button
                type="button"
                id="btn-save-staff"
                className="btn btn-primary"
                onClick={handleSaveDraft}
              >
                {editorMode === 'create' ? 'Thêm nhân sự' : 'Lưu thay đổi'}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}
