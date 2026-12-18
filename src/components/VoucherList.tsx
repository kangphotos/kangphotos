import { useMemo, useRef, useState } from 'react'
import {
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileDown,
  FilePlus2,
  FileUp,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import type { StudioSettings, Voucher, VoucherStatus } from '../types/studio'
import {
  calculateTotals,
  formatDateVN,
  formatVND,
  getTodayISO,
  STATUS_META,
} from '../utils/format'
import { countGoogleCalendarSyncStatus } from '../utils/googleCalendar'

interface VoucherListProps {
  vouchers: Voucher[]
  settings: StudioSettings
  isBulkCalendarSyncing: boolean
  bulkCalendarProgress: { done: number; total: number } | null
  onCreateNew: () => void
  onOpenSmartImport: () => void
  onEdit: (voucher: Voucher) => void
  onDuplicate: (voucher: Voucher) => void
  onDelete: (id: string) => void
  onStatusChange: (id: string, status: VoucherStatus) => void
  onQuickExportPng: (voucher: Voucher) => void
  onQuickPrintPdf: (voucher: Voucher) => void
  onOpenCalendarSync: (voucher: Voucher) => void
  onSyncAllToGoogleCalendar: () => void
  onExportBackup: () => void
  onImportBackup: (file: File) => void
}

interface VoucherMonthGroup {
  monthKey: string // YYYY-MM
  year: number
  monthIndex: number // 0-11
  label: string
  vouchers: Voucher[]
  activeCount: number
  totalRevenue: number
  totalDeposited: number
  totalRemaining: number
}

const FILTER_OPTIONS: Array<{ value: 'all' | VoucherStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'pending', label: 'Chờ đặt cọc' },
  { value: 'deposited', label: 'Đã đặt cọc' },
  { value: 'shot', label: 'Đã chụp' },
  { value: 'completed', label: 'Hoàn tất' },
  { value: 'cancelled', label: 'Đã huỷ' },
]

function getVoucherListDate(voucher: Voucher): string {
  const dated = (voucher.sessions ?? [])
    .map((s) => s.date)
    .filter(Boolean)
    .sort()
  return dated[0] || voucher.issueDate || getTodayISO()
}

function getVoucherMonthKey(voucher: Voucher): string {
  const iso = getVoucherListDate(voucher)
  return /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : getTodayISO().slice(0, 7)
}

function formatMonthKeyLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-')
  const monthNum = Number(m)
  if (!y || !Number.isFinite(monthNum)) return monthKey
  return `Tháng ${monthNum}/${y}`
}

function getVoucherFirstStartTime(voucher: Voucher): string {
  const dated = (voucher.sessions ?? [])
    .filter((s) => Boolean(s.date))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.startTime || '99:99').localeCompare(b.startTime || '99:99')
    )
  return dated[0]?.startTime || '99:99'
}

export function VoucherList({
  vouchers,
  settings,
  isBulkCalendarSyncing,
  bulkCalendarProgress,
  onCreateNew,
  onOpenSmartImport,
  onEdit,
  onDuplicate,
  onDelete,
  onStatusChange,
  onQuickExportPng,
  onQuickPrintPdf,
  onOpenCalendarSync,
  onSyncAllToGoogleCalendar,
  onExportBackup,
  onImportBackup,
}: VoucherListProps) {
  const todayISO = getTodayISO()
  const todayYear = Number(todayISO.slice(0, 4))
  const todayMonthIndex = Math.max(0, Number(todayISO.slice(5, 7)) - 1)

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | VoucherStatus>('all')
  const [selectedYear, setSelectedYear] = useState<number>(todayYear)
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null) // null = tất cả các tháng (nhóm theo tháng)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const gcalSyncStatus = useMemo(
    () => countGoogleCalendarSyncStatus(vouchers, settings),
    [vouchers, settings]
  )

  const selectedMonthKey =
    selectedMonth !== null
      ? `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`
      : null

  const activePeriodLabel =
    selectedMonth !== null
      ? `Tháng ${selectedMonth + 1}/${selectedYear}`
      : 'Tất cả các tháng'

  // Count vouchers per month in the selected year (respecting search & status? Show total vouchers per month so user always knows where vouchers live!)
  const monthCountsInYear = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => 0)
    const yearPrefix = `${selectedYear}-`
    for (const v of vouchers) {
      const mk = getVoucherMonthKey(v)
      if (mk.startsWith(yearPrefix)) {
        const mIdx = Number(mk.slice(5, 7)) - 1
        if (mIdx >= 0 && mIdx < 12) {
          counts[mIdx] += 1
        }
      }
    }
    return counts
  }, [vouchers, selectedYear])

  // Vouchers scoped to the selected month (or all months) — used for KPI strip
  const periodScopedVouchers = useMemo(() => {
    if (!selectedMonthKey) return vouchers
    return vouchers.filter((v) => getVoucherMonthKey(v) === selectedMonthKey)
  }, [vouchers, selectedMonthKey])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return periodScopedVouchers
      .filter((v) => {
        if (statusFilter !== 'all' && v.status !== statusFilter) return false
        if (!q) return true
        const haystack = [
          v.code,
          v.customerName,
          v.customerPhone,
          v.customerEmail,
          v.serviceDetails,
          ...v.sessions.map((s) => `${s.title} ${s.location} ${s.date}`),
          ...v.items.map((i) => i.description),
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(q)
      })
      .sort((a, b) => {
        const dateA = getVoucherListDate(a)
        const dateB = getVoucherListDate(b)
        return (
          dateA.localeCompare(dateB) ||
          getVoucherFirstStartTime(a).localeCompare(
            getVoucherFirstStartTime(b)
          ) ||
          a.issueDate.localeCompare(b.issueDate) ||
          a.code.localeCompare(b.code)
        )
      })
  }, [periodScopedVouchers, query, statusFilter])

  // Group filtered vouchers by YYYY-MM (sorted newest month first)
  const monthGroups = useMemo<VoucherMonthGroup[]>(() => {
    const map = new Map<string, VoucherMonthGroup>()

    for (const v of filtered) {
      const monthKey = getVoucherMonthKey(v)
      let group = map.get(monthKey)
      if (!group) {
        const year = Number(monthKey.slice(0, 4)) || todayYear
        const monthIndex = Math.max(0, (Number(monthKey.slice(5, 7)) || 1) - 1)
        group = {
          monthKey,
          year,
          monthIndex,
          label: formatMonthKeyLabel(monthKey),
          vouchers: [],
          activeCount: 0,
          totalRevenue: 0,
          totalDeposited: 0,
          totalRemaining: 0,
        }
        map.set(monthKey, group)
      }
      group.vouchers.push(v)
      if (v.status !== 'cancelled') {
        const t = calculateTotals(v)
        group.activeCount += 1
        group.totalRevenue += t.grandTotal
        group.totalDeposited += t.totalDeposit
        group.totalRemaining += t.remaining
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    )
  }, [filtered, todayYear])

  const stats = useMemo(() => {
    let activeCount = 0
    let totalRevenue = 0
    let totalDeposited = 0
    let totalRemaining = 0

    for (const v of periodScopedVouchers) {
      if (v.status === 'cancelled') continue
      const t = calculateTotals(v)
      activeCount += 1
      totalRevenue += t.grandTotal
      totalDeposited += t.totalDeposit
      totalRemaining += t.remaining
    }

    return { activeCount, totalRevenue, totalDeposited, totalRemaining }
  }, [periodScopedVouchers])

  const handlePrevPeriod = () => {
    if (selectedMonth === null) {
      setSelectedYear((y) => y - 1)
      return
    }
    if (selectedMonth === 0) {
      setSelectedYear((y) => y - 1)
      setSelectedMonth(11)
    } else {
      setSelectedMonth(selectedMonth - 1)
    }
  }

  const handleNextPeriod = () => {
    if (selectedMonth === null) {
      setSelectedYear((y) => y + 1)
      return
    }
    if (selectedMonth === 11) {
      setSelectedYear((y) => y + 1)
      setSelectedMonth(0)
    } else {
      setSelectedMonth(selectedMonth + 1)
    }
  }

  const handleSelectMonthPill = (monthIdx: number) => {
    setSelectedMonth((curr) => (curr === monthIdx ? null : monthIdx))
  }

  const handleFocusMonthGroup = (group: VoucherMonthGroup) => {
    setSelectedYear(group.year)
    setSelectedMonth(group.monthIndex)
  }

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Danh sách Phiếu Xác Nhận</h1>
          <p className="page-subtitle">
            Các phiếu được sắp xếp theo tháng chụp — chọn từng tháng để xem nhanh công nợ, lịch chụp và xuất PNG/PDF.
          </p>
        </div>
        <div className="header-actions-group">
          <button
            type="button"
            id="btn-list-sync-all-gcal"
            className="btn btn-soft"
            disabled={isBulkCalendarSyncing || gcalSyncStatus.total === 0}
            onClick={onSyncAllToGoogleCalendar}
            title={
              gcalSyncStatus.total === 0
                ? 'Chưa có buổi chụp nào có ngày cụ thể'
                : gcalSyncStatus.pendingCount === 0
                  ? `Tất cả ${gcalSyncStatus.unchangedCount} buổi chụp đều đã đồng bộ Google Lịch và chưa có thay đổi mới`
                  : `Chỉ đồng bộ ${gcalSyncStatus.pendingCount} buổi mới hoặc vừa sửa (${gcalSyncStatus.newCount} mới, ${gcalSyncStatus.changedCount} thay đổi · bỏ qua ${gcalSyncStatus.unchangedCount} buổi không đổi)`
            }
          >
            {isBulkCalendarSyncing ? (
              <RefreshCw size={15} className="spin-icon" />
            ) : (
              <CalendarCheck2 size={15} />
            )}
            <span>
              {isBulkCalendarSyncing
                ? bulkCalendarProgress
                  ? `Đang đồng bộ ${bulkCalendarProgress.done}/${bulkCalendarProgress.total}...`
                  : 'Đang đồng bộ...'
                : gcalSyncStatus.pendingCount > 0
                  ? `Đồng bộ GG Lịch (${gcalSyncStatus.pendingCount} mới/sửa)`
                  : gcalSyncStatus.total > 0
                    ? 'Đã đồng bộ đủ GG Lịch ✓'
                    : 'Đồng bộ GG Lịch'}
            </span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onExportBackup}
            title="Sao lưu toàn bộ phiếu & cài đặt ra tệp JSON"
          >
            <FileDown size={16} />
            <span>Sao lưu JSON</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => fileInputRef.current?.click()}
            title="Khôi phục từ tệp JSON"
          >
            <FileUp size={16} />
            <span>Nhập JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) {
                onImportBackup(file)
                e.target.value = ''
              }
            }}
          />
          <button
            type="button"
            className="btn btn-soft"
            onClick={onOpenSmartImport}
            title="Dán văn bản tổng hợp để tự tạo phiếu"
          >
            <Sparkles size={16} />
            <span>Nhập nhanh</span>
          </button>
          <button
            type="button"
            id="btn-list-create"
            className="btn btn-primary"
            onClick={onCreateNew}
          >
            <FilePlus2 size={16} />
            <span>Tạo phiếu mới</span>
          </button>
        </div>
      </div>

      {/* Metrics Strip (scoped to selected month or all months) */}
      <div className="metrics-strip">
        <div className="metric-cell">
          <span className="metric-label">
            Phiếu hoạt động ({activePeriodLabel})
          </span>
          <strong className="metric-value">{stats.activeCount} phiếu</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">
            Tổng giá trị ({activePeriodLabel})
          </span>
          <strong className="metric-value tabular-nums">
            {formatVND(stats.totalRevenue)}
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Đã thu đặt cọc</span>
          <strong className="metric-value metric-value--green tabular-nums">
            {formatVND(stats.totalDeposited)}
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Số tiền còn phải thu</span>
          <strong className="metric-value metric-value--accent tabular-nums">
            {formatVND(stats.totalRemaining)}
          </strong>
        </div>
      </div>

      {/* Monthly Selector Bar */}
      <section className="voucher-month-bar" aria-label="Chọn tháng xem phiếu">
        <div className="voucher-month-bar-top">
          <div className="voucher-month-bar-title">
            <CalendarDays size={15} />
            <span>Chọn tháng xem phiếu</span>
            <span className="voucher-month-active-badge">
              {activePeriodLabel}
            </span>
          </div>

          <div className="voucher-month-bar-controls">
            <div className="calendar-nav-group">
              <button
                type="button"
                id="btn-voucher-period-prev"
                className="btn btn-outline btn-sm"
                onClick={handlePrevPeriod}
                aria-label={
                  selectedMonth === null ? 'Năm trước' : 'Tháng trước'
                }
              >
                <ChevronLeft size={14} />
              </button>
              <span className="calendar-month-pill tabular-nums">
                {selectedMonth === null
                  ? `Năm ${selectedYear}`
                  : `Tháng ${selectedMonth + 1}/${selectedYear}`}
              </span>
              <button
                type="button"
                id="btn-voucher-period-next"
                className="btn btn-outline btn-sm"
                onClick={handleNextPeriod}
                aria-label={selectedMonth === null ? 'Năm sau' : 'Tháng sau'}
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <button
              type="button"
              id="btn-voucher-this-month"
              className={`btn btn-sm ${selectedYear === todayYear && selectedMonth === todayMonthIndex ? 'btn-accent' : 'btn-outline'}`}
              onClick={() => {
                setSelectedYear(todayYear)
                setSelectedMonth(todayMonthIndex)
              }}
            >
              Tháng này (T{todayMonthIndex + 1})
            </button>

            <button
              type="button"
              id="btn-vouchers-all-months"
              className={`btn btn-sm ${selectedMonth === null ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setSelectedMonth(null)}
            >
              Tất cả ({vouchers.length})
            </button>
          </div>
        </div>

        <div
          className="voucher-months-strip"
          role="tablist"
          aria-label={`Danh sách 12 tháng năm ${selectedYear}`}
        >
          {monthCountsInYear.map((count, idx) => {
            const isActive = selectedMonth === idx
            const hasVouchers = count > 0
            return (
              <button
                key={idx}
                type="button"
                id={`btn-voucher-month-${String(idx + 1).padStart(2, '0')}`}
                role="tab"
                aria-selected={isActive}
                className={`voucher-month-pill ${isActive ? 'is-active' : ''} ${hasVouchers ? 'has-items' : ''}`}
                onClick={() => handleSelectMonthPill(idx)}
                title={`Tháng ${idx + 1}/${selectedYear}: ${count} phiếu`}
              >
                <span className="voucher-month-pill-label">T{idx + 1}</span>
                <span className="voucher-month-pill-count tabular-nums">
                  {hasVouchers ? `${count} phiếu` : '—'}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Search & Status Filter */}
      <div className="list-controls-bar">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            id="input-search-vouchers"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên khách, số điện thoại, địa điểm, dịch vụ..."
          />
        </div>
        <div className="filter-pills" role="tablist" aria-label="Lọc trạng thái">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`filter-pill ${statusFilter === opt.value ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Vouchers Grouped By Month */}
      {monthGroups.length === 0 ? (
        <div className="table-card">
          <div className="empty-state">
            <p>
              {selectedMonth !== null
                ? `Không có phiếu nào trong ${activePeriodLabel}${query.trim() || statusFilter !== 'all' ? ' khớp bộ lọc hiện tại' : ''}.`
                : 'Không tìm thấy phiếu xác nhận phù hợp.'}
            </p>
            <div className="empty-state-actions">
              {selectedMonth !== null && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setSelectedMonth(null)}
                >
                  Xem tất cả các tháng
                </button>
              )}
              {(query.trim() || statusFilter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setQuery('')
                    setStatusFilter('all')
                  }}
                >
                  Xoá bộ lọc
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="voucher-month-groups">
          {monthGroups.map((group) => (
            <section
              key={group.monthKey}
              id={`voucher-month-group-${group.monthKey}`}
              className="table-card voucher-month-group"
            >
              <header className="voucher-month-group-head">
                <div className="voucher-month-group-left">
                  <CalendarDays size={16} />
                  <h2 className="voucher-month-group-title">{group.label}</h2>
                  <span className="voucher-month-group-count tabular-nums">
                    {group.vouchers.length} phiếu
                  </span>
                </div>

                <div className="voucher-month-group-right">
                  <span className="voucher-month-stat tabular-nums">
                    Tổng: <strong>{formatVND(group.totalRevenue)}</strong>
                  </span>
                  <span className="voucher-month-stat tabular-nums">
                    Đã cọc:{' '}
                    <strong className="text-paid">
                      {formatVND(group.totalDeposited)}
                    </strong>
                  </span>
                  <span className="voucher-month-stat tabular-nums">
                    Còn thu:{' '}
                    <strong
                      className={
                        group.totalRemaining === 0
                          ? 'text-paid'
                          : 'text-remaining'
                      }
                    >
                      {formatVND(group.totalRemaining)}
                    </strong>
                  </span>
                  {selectedMonth === null && (
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => handleFocusMonthGroup(group)}
                    >
                      Chỉ xem tháng này →
                    </button>
                  )}
                </div>
              </header>

              <div className="table-responsive">
                <table className="studio-table">
                  <thead>
                    <tr>
                      <th>Khách hàng</th>
                      <th>Lịch chụp</th>
                      <th>Hạng mục</th>
                      <th className="text-right">Tổng phiếu</th>
                      <th className="text-right">Còn lại</th>
                      <th>Trạng thái</th>
                      <th className="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.vouchers.map((v) => {
                      const totals = calculateTotals(v)
                      const firstSession = v.sessions[0]
                      const sessionNames = v.sessions
                        .map((s) => s.title)
                        .filter(Boolean)
                        .join(' · ')
                      const itemsSummary = v.items
                        .map((i) => `${i.description} ×${i.quantity}`)
                        .join(', ')

                      return (
                        <tr key={v.id}>
                          <td>
                            <button
                              type="button"
                              className="code-link"
                              onClick={() => onEdit(v)}
                            >
                              {v.customerName || 'Khách lẻ'}
                            </button>
                            <div className="table-subtext tabular-nums">
                              {v.customerPhone || '—'} · Lập{' '}
                              {formatDateVN(v.issueDate)}
                            </div>
                          </td>
                          <td>
                            <div className="table-primary-text tabular-nums">
                              {v.sessions.length} buổi
                              {firstSession
                                ? ` · ${formatDateVN(firstSession.date)}`
                                : ''}
                            </div>
                            <div className="table-subtext">
                              {sessionNames || 'Chưa có lịch'}
                            </div>
                          </td>
                          <td>
                            <div className="table-service-name">
                              {itemsSummary || 'Chưa có hạng mục'}
                            </div>
                            {v.serviceDetails.trim() && (
                              <div className="table-subtext">
                                {v.serviceDetails.split('\n')[0]}
                              </div>
                            )}
                          </td>
                          <td className="text-right tabular-nums">
                            <strong>{formatVND(totals.grandTotal)}</strong>
                            {totals.totalDeposit > 0 && (
                              <div className="table-subtext">
                                Đã cọc: {formatVND(totals.totalDeposit)}
                              </div>
                            )}
                          </td>
                          <td className="text-right tabular-nums">
                            <strong
                              className={
                                totals.remaining === 0
                                  ? 'text-paid'
                                  : 'text-remaining'
                              }
                            >
                              {formatVND(totals.remaining)}
                            </strong>
                          </td>
                          <td>
                            <select
                              aria-label={`Trạng thái phiếu ${v.customerName || v.code}`}
                              className={`status-select ${STATUS_META[v.status].badgeClass}`}
                              value={v.status}
                              onChange={(e) =>
                                onStatusChange(
                                  v.id,
                                  e.target.value as VoucherStatus
                                )
                              }
                            >
                              {(
                                Object.keys(STATUS_META) as VoucherStatus[]
                              ).map((st) => (
                                <option key={st} value={st}>
                                  {STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="text-right">
                            <div className="row-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                title="Mở chỉnh sửa phiếu"
                                onClick={() => onEdit(v)}
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn icon-btn--accent"
                                title="Gửi Google Lịch & Email Team"
                                onClick={() => onOpenCalendarSync(v)}
                              >
                                <CalendarCheck2 size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Xuất ảnh PNG"
                                onClick={() => onQuickExportPng(v)}
                              >
                                <Download size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="In / Lưu PDF"
                                onClick={() => onQuickPrintPdf(v)}
                              >
                                <Printer size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Nhân bản phiếu"
                                onClick={() => onDuplicate(v)}
                              >
                                <Copy size={15} />
                              </button>
                              {confirmDeleteId === v.id ? (
                                <button
                                  type="button"
                                  className="btn btn-danger-sm"
                                  onClick={() => {
                                    onDelete(v.id)
                                    setConfirmDeleteId(null)
                                  }}
                                >
                                  Xoá?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn icon-btn--danger"
                                  title="Xoá phiếu"
                                  onClick={() => setConfirmDeleteId(v.id)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
