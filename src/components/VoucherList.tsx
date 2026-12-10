import { useMemo, useRef, useState } from 'react'
import {
  CalendarCheck2,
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

const FILTER_OPTIONS: Array<{ value: 'all' | VoucherStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'pending', label: 'Chờ đặt cọc' },
  { value: 'deposited', label: 'Đã đặt cọc' },
  { value: 'shot', label: 'Đã chụp' },
  { value: 'completed', label: 'Hoàn tất' },
  { value: 'cancelled', label: 'Đã huỷ' },
]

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
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | VoucherStatus>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const gcalSyncStatus = useMemo(
    () => countGoogleCalendarSyncStatus(vouchers, settings),
    [vouchers, settings]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return vouchers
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
      .sort(
        (a, b) =>
          b.issueDate.localeCompare(a.issueDate) || b.code.localeCompare(a.code)
      )
  }, [vouchers, query, statusFilter])

  const stats = useMemo(() => {
    let activeCount = 0
    let totalRevenue = 0
    let totalDeposited = 0
    let totalRemaining = 0

    for (const v of vouchers) {
      if (v.status === 'cancelled') continue
      const t = calculateTotals(v)
      activeCount += 1
      totalRevenue += t.grandTotal
      totalDeposited += t.totalDeposit
      totalRemaining += t.remaining
    }

    return { activeCount, totalRevenue, totalDeposited, totalRemaining }
  }, [vouchers])

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Danh sách Phiếu Xác Nhận</h1>
          <p className="page-subtitle">
            Quản lý toàn bộ phiếu dịch vụ, theo dõi cọc nhiều đợt, gửi lịch Google Calendar và xuất PNG/PDF nhanh chóng.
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

      {/* Metrics Strip */}
      <div className="metrics-strip">
        <div className="metric-cell">
          <span className="metric-label">Phiếu đang hoạt động</span>
          <strong className="metric-value">{stats.activeCount} phiếu</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Tổng giá trị phiếu</span>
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

      {/* Search & Filter */}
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

      {/* Vouchers Table */}
      <div className="table-card">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <p>Không tìm thấy phiếu xác nhận phù hợp.</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setQuery('')
                setStatusFilter('all')
              }}
            >
              Xoá bộ lọc
            </button>
          </div>
        ) : (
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
                {filtered.map((v) => {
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
                          {v.customerPhone || '—'} · Lập {formatDateVN(v.issueDate)}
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
                            onStatusChange(v.id, e.target.value as VoucherStatus)
                          }
                        >
                          {(Object.keys(STATUS_META) as VoucherStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {STATUS_META[st].label}
                              </option>
                            )
                          )}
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
        )}
      </div>
    </div>
  )
}
