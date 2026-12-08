import { useMemo, useRef, useState } from 'react'
import {
  Copy,
  Download,
  Edit3,
  FileDown,
  FilePlus2,
  FileUp,
  Printer,
  Search,
  Trash2,
} from 'lucide-react'
import type { Voucher, VoucherStatus } from '../types/studio'
import {
  calculateTotals,
  formatDateVN,
  formatVND,
  STATUS_META,
} from '../utils/format'

interface VoucherListProps {
  vouchers: Voucher[]
  onCreateNew: () => void
  onEdit: (voucher: Voucher) => void
  onDuplicate: (voucher: Voucher) => void
  onDelete: (id: string) => void
  onStatusChange: (id: string, status: VoucherStatus) => void
  onQuickExportPng: (voucher: Voucher) => void
  onQuickPrintPdf: (voucher: Voucher) => void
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
  onCreateNew,
  onEdit,
  onDuplicate,
  onDelete,
  onStatusChange,
  onQuickExportPng,
  onQuickPrintPdf,
  onExportBackup,
  onImportBackup,
}: VoucherListProps) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | VoucherStatus>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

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
          v.shootLocation,
          v.photographer,
          ...v.items.map((i) => i.name),
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(q)
      })
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.code.localeCompare(a.code))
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
      totalDeposited += t.deposit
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
            Theo dõi hợp đồng chụp, tình trạng đặt cọc và xuất phiếu gửi khách hàng nhanh chóng.
          </p>
        </div>
        <div className="header-actions-group">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onExportBackup}
            title="Sao lưu dữ liệu ra tệp JSON"
          >
            <FileDown size={16} />
            <span>Sao lưu JSON</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => fileInputRef.current?.click()}
            title="Khôi phục danh sách phiếu từ tệp JSON"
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
            id="btn-list-create"
            className="btn btn-primary"
            onClick={onCreateNew}
          >
            <FilePlus2 size={16} />
            <span>Tạo phiếu mới</span>
          </button>
        </div>
      </div>

      {/* Editorial Metrics Bar */}
      <div className="metrics-strip">
        <div className="metric-cell">
          <span className="metric-label">Phiếu đang hoạt động</span>
          <strong className="metric-value">{stats.activeCount} phiếu</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Tổng giá trị dịch vụ</span>
          <strong className="metric-value">{formatVND(stats.totalRevenue)}</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Đã thu cọc &amp; thanh toán</span>
          <strong className="metric-value metric-value--teal">
            {formatVND(stats.totalDeposited)}
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Còn phải thu</span>
          <strong className="metric-value metric-value--accent">
            {formatVND(stats.totalRemaining)}
          </strong>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="list-controls-bar">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            id="input-search-vouchers"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo mã phiếu, tên khách, số điện thoại, gói chụp..."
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

      {/* Table */}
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
                  <th>Mã phiếu</th>
                  <th>Khách hàng</th>
                  <th>Lịch chụp</th>
                  <th>Dịch vụ chính</th>
                  <th className="text-right">Tổng tiền</th>
                  <th className="text-right">Còn lại</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => {
                  const totals = calculateTotals(v)
                  const mainService = v.items[0]?.name || 'Chưa có dịch vụ'
                  const extraCount = Math.max(0, v.items.length - 1)

                  return (
                    <tr key={v.id}>
                      <td>
                        <button
                          type="button"
                          className="code-link"
                          onClick={() => onEdit(v)}
                        >
                          {v.code}
                        </button>
                        <div className="table-subtext">
                          Lập {formatDateVN(v.issueDate)}
                        </div>
                      </td>
                      <td>
                        <div className="table-primary-text">
                          {v.customerName || 'Khách lẻ'}
                        </div>
                        <div className="table-subtext tabular-nums">
                          {v.customerPhone || '—'}
                        </div>
                      </td>
                      <td>
                        <div className="table-primary-text tabular-nums">
                          {formatDateVN(v.shootDate)}
                        </div>
                        <div className="table-subtext tabular-nums">
                          {v.shootStartTime}
                          {v.shootEndTime ? ` – ${v.shootEndTime}` : ''}
                        </div>
                      </td>
                      <td>
                        <div className="table-service-name">{mainService}</div>
                        {extraCount > 0 && (
                          <div className="table-subtext">
                            +{extraCount} hạng mục khác
                          </div>
                        )}
                      </td>
                      <td className="text-right tabular-nums">
                        <strong>{formatVND(totals.grandTotal)}</strong>
                        {totals.deposit > 0 && (
                          <div className="table-subtext">
                            Cọc: {formatVND(totals.deposit)}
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
                          aria-label={`Trạng thái phiếu ${v.code}`}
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
