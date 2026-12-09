import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDollarSign,
  Copy,
  Download,
  Edit3,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import type { CrewPayout, StudioSettings, Voucher } from '../types/studio'
import {
  calculateShowFinance,
  formatDateVN,
  formatVND,
  getTodayISO,
} from '../utils/format'
import { AnnualFinanceChart } from './AnnualFinanceChart'

interface PayrollProfitViewProps {
  vouchers: Voucher[]
  settings: StudioSettings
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

interface MemberPayoutEntry {
  voucher: Voucher
  payout: CrewPayout
  shootDate: string
  totalAmount: number
}

interface MemberPayrollGroup {
  key: string
  memberName: string
  roles: string[]
  entries: MemberPayoutEntry[]
  totalAmount: number
  paidAmount: number
  unpaidAmount: number
}

function getVoucherPrimaryDate(v: Voucher): string {
  const dated = v.sessions
    .map((s) => s.date)
    .filter(Boolean)
    .sort()
  return dated[0] || v.issueDate || getTodayISO()
}

function csvEscape(value: string | number): string {
  const str = String(value ?? '')
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function PayrollProfitView({
  vouchers,
  settings,
  onEditVoucher,
  onTogglePayoutPaid,
  onMarkMemberPaidForPeriod,
  onNotify,
}: PayrollProfitViewProps) {
  const today = new Date(`${getTodayISO()}T00:00:00`)
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth()) // 0-11
  const [showAllPeriods, setShowAllPeriods] = useState(false)
  const [expandedMemberKeys, setExpandedMemberKeys] = useState<
    Record<string, boolean>
  >({})

  const periodPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`
  const periodLabel = showAllPeriods
    ? 'Tất cả thời gian'
    : `Tháng ${viewMonth + 1}/${viewYear}`

  const activeShows = useMemo(() => {
    return vouchers
      .filter((v) => {
        if (v.status === 'cancelled') return false
        if (showAllPeriods) return true
        const primaryDate = getVoucherPrimaryDate(v)
        return primaryDate.startsWith(periodPrefix)
      })
      .sort((a, b) =>
        getVoucherPrimaryDate(b).localeCompare(getVoucherPrimaryDate(a))
      )
  }, [vouchers, showAllPeriods, periodPrefix])

  const summary = useMemo(() => {
    let totalRevenue = 0
    let totalCollected = 0
    let totalCrewCost = 0
    let totalCrewPaid = 0
    let totalExpenses = 0

    for (const v of activeShows) {
      const f = calculateShowFinance(v)
      totalRevenue += f.grandTotal
      totalCollected += f.totalDeposit
      totalCrewCost += f.crewCost
      totalCrewPaid += f.crewPaid
      totalExpenses += f.expenseCost
    }

    const totalCost = totalCrewCost + totalExpenses
    const netProfit = totalRevenue - totalCost
    const profitMargin =
      totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0

    return {
      showCount: activeShows.length,
      totalRevenue,
      totalCollected,
      totalCrewCost,
      totalCrewPaid,
      totalCrewUnpaid: Math.max(0, totalCrewCost - totalCrewPaid),
      totalExpenses,
      netProfit,
      profitMargin,
    }
  }, [activeShows])

  const memberPayrolls = useMemo<MemberPayrollGroup[]>(() => {
    const map = new Map<string, MemberPayrollGroup>()

    for (const v of activeShows) {
      const shootDate = getVoucherPrimaryDate(v)
      for (const payout of v.crewPayouts ?? []) {
        const cleanName = payout.memberName.trim() || 'Thành viên chưa đặt tên'
        const key = payout.memberId || `name:${cleanName.toLowerCase()}`
        const amount =
          Math.max(0, Math.round(payout.fee || 0)) +
          Math.max(0, Math.round(payout.bonus || 0))

        let group = map.get(key)
        if (!group) {
          group = {
            key,
            memberName: cleanName,
            roles: [],
            entries: [],
            totalAmount: 0,
            paidAmount: 0,
            unpaidAmount: 0,
          }
          map.set(key, group)
        }

        if (payout.role.trim() && !group.roles.includes(payout.role.trim())) {
          group.roles.push(payout.role.trim())
        }
        group.entries.push({ voucher: v, payout, shootDate, totalAmount: amount })
        group.totalAmount += amount
        if (payout.paid) group.paidAmount += amount
        else group.unpaidAmount += amount
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.unpaidAmount - a.unpaidAmount || b.totalAmount - a.totalAmount
    )
  }, [activeShows])

  const goToPrevMonth = () => {
    setShowAllPeriods(false)
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goToNextMonth = () => {
    setShowAllPeriods(false)
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const toggleMemberExpand = (key: string) => {
    setExpandedMemberKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleCopyMemberPayroll = (group: MemberPayrollGroup) => {
    const lines: string[] = [
      `BẢNG CÔNG ${periodLabel.toUpperCase()} — ${group.memberName.toUpperCase()}`,
      `Studio: ${settings.studioName || 'KangPhotos'}`,
      '',
    ]

    group.entries
      .slice()
      .sort((a, b) => a.shootDate.localeCompare(b.shootDate))
      .forEach((entry, idx) => {
        const bonusNote =
          entry.payout.bonus > 0
            ? ` (gồm phụ cấp ${formatVND(entry.payout.bonus)})`
            : ''
        const statusText = entry.payout.paid ? 'Đã trả' : 'Chưa trả'
        lines.push(
          `${idx + 1}. ${formatDateVN(entry.shootDate)} · ${entry.voucher.customerName || entry.voucher.code}${entry.payout.role ? ` (${entry.payout.role})` : ''}: ${formatVND(entry.totalAmount)}${bonusNote} [${statusText}]`
        )
      })

    lines.push(
      '',
      `Tổng công (${group.entries.length} show): ${formatVND(group.totalAmount)}`,
      `Đã thanh toán: ${formatVND(group.paidAmount)}`,
      `Còn phải thanh toán: ${formatVND(group.unpaidAmount)}`
    )

    navigator.clipboard?.writeText(lines.join('\n')).then(
      () => onNotify(`Đã copy bảng công của ${group.memberName} để gửi Zalo!`),
      () => onNotify('Không thể copy tự động vào clipboard', 'error')
    )
  }

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      [
        'Loại',
        'Ngày chụp',
        'Mã phiếu',
        'Khách hàng',
        'Thành viên / Hạng mục',
        'Vai trò',
        'Doanh thu show (VNĐ)',
        'Cát-xê / Chi phí (VNĐ)',
        'Phụ cấp (VNĐ)',
        'Lợi nhuận show (VNĐ)',
        'Trạng thái trả công',
      ],
    ]

    for (const v of activeShows) {
      const f = calculateShowFinance(v)
      const dateVN = formatDateVN(getVoucherPrimaryDate(v))
      rows.push([
        'SHOW',
        dateVN,
        v.code,
        v.customerName || 'Khách lẻ',
        'Tổng show',
        '',
        f.grandTotal,
        f.totalCost,
        0,
        f.netProfit,
        '',
      ])

      for (const p of v.crewPayouts ?? []) {
        rows.push([
          'CÁT-XÊ EKIP',
          dateVN,
          v.code,
          v.customerName || 'Khách lẻ',
          p.memberName,
          p.role,
          '',
          p.fee,
          p.bonus || 0,
          '',
          p.paid
            ? `Đã trả${p.paidDate ? ` (${formatDateVN(p.paidDate)})` : ''}`
            : 'Chưa trả',
        ])
      }

      for (const ex of v.expenses ?? []) {
        rows.push([
          'CHI PHÍ KHÁC',
          dateVN,
          v.code,
          v.customerName || 'Khách lẻ',
          ex.description || ex.category,
          ex.category,
          '',
          ex.amount,
          0,
          '',
          '',
        ])
      }
    }

    const csv = '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const slug = showAllPeriods ? 'tat-ca' : periodPrefix
    link.download = `kangphotos-bang-cong-loi-nhuan-${slug}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    onNotify(`Đã xuất bảng công & lợi nhuận (${periodLabel}) ra tệp CSV!`)
  }

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Chấm công Ekip &amp; Lợi nhuận</h1>
          <p className="page-subtitle">
            Tổng hợp cát-xê từng thành viên cuối tháng, chi phí phát sinh và lợi nhuận ròng theo từng show.
          </p>
        </div>

        <div className="header-actions-group">
          <div className="period-switcher">
            <button
              type="button"
              className="icon-btn"
              onClick={goToPrevMonth}
              aria-label="Tháng trước"
              title="Tháng trước"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="period-switcher-label">{periodLabel}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={goToNextMonth}
              aria-label="Tháng sau"
              title="Tháng sau"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${showAllPeriods ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setShowAllPeriods((prev) => !prev)}
          >
            {showAllPeriods ? 'Đang xem tất cả' : 'Xem tất cả'}
          </button>
          <button
            type="button"
            id="btn-export-payroll-csv"
            className="btn btn-outline btn-sm"
            onClick={handleExportCsv}
            disabled={activeShows.length === 0}
          >
            <Download size={15} />
            <span>Xuất CSV / Excel</span>
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="metrics-strip">
        <div className="metric-cell">
          <span className="metric-label">
            <CircleDollarSign size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
            Doanh thu ({summary.showCount} show)
          </span>
          <strong className="metric-value tabular-nums">
            {formatVND(summary.totalRevenue)}
          </strong>
          <span className="metric-subtext tabular-nums">
            Đã thu khách: {formatVND(summary.totalCollected)}
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">
            <Users size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
            Tổng cát-xê Ekip
          </span>
          <strong className="metric-value tabular-nums">
            {formatVND(summary.totalCrewCost)}
          </strong>
          <span className="metric-subtext tabular-nums">
            Đã trả: {formatVND(summary.totalCrewPaid)} · Còn nợ:{' '}
            <strong className="text-remaining">
              {formatVND(summary.totalCrewUnpaid)}
            </strong>
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">
            <Receipt size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
            Chi phí show khác
          </span>
          <strong className="metric-value tabular-nums">
            {formatVND(summary.totalExpenses)}
          </strong>
          <span className="metric-subtext">
            In ấn, di chuyển, thiết bị...
          </span>
        </div>

        <div className="metric-cell metric-cell--profit">
          <span className="metric-label">
            <TrendingUp size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
            Lợi nhuận ròng Studio
          </span>
          <strong
            className={`metric-value tabular-nums ${summary.netProfit >= 0 ? 'metric-value--green' : 'metric-value--danger'}`}
          >
            {formatVND(summary.netProfit)}
          </strong>
          <span className="metric-subtext tabular-nums">
            Biên lợi nhuận: <strong>{summary.profitMargin}%</strong>
          </span>
        </div>
      </div>

      {/* Section 0: 12-Month Revenue & Profit Analytics Chart */}
      <AnnualFinanceChart
        vouchers={vouchers}
        selectedYear={viewYear}
        selectedMonth={viewMonth}
        showAllPeriods={showAllPeriods}
        onSelectMonth={(year, monthIndex) => {
          setShowAllPeriods(false)
          setViewYear(year)
          setViewMonth(monthIndex)
        }}
        onChangeYear={(year) => {
          setViewYear(year)
        }}
      />

      {/* Section A: Monthly Team Payroll Summary */}
      <section className="payroll-section">
        <div className="payroll-section-header">
          <div>
            <h2 className="payroll-section-title">
              <Wallet size={17} />
              <span>Bảng công thành viên Team ({periodLabel})</span>
            </h2>
            <p className="payroll-section-sub">
              Theo dõi số show, tổng cát-xê + phụ cấp, đánh dấu đã trả công và copy nhanh bảng kê gửi Zalo cho từng thành viên.
            </p>
          </div>
        </div>

        {memberPayrolls.length === 0 ? (
          <div className="table-card">
            <div className="empty-state">
              <p>
                Chưa có dữ liệu chấm công ekip trong {periodLabel.toLowerCase()}.
              </p>
              <span className="table-subtext">
                Mở bất kỳ phiếu nào → kéo xuống mục “Chấm công Ekip &amp; Chi phí show” để nhập cát-xê cho các thành viên.
              </span>
            </div>
          </div>
        ) : (
          <div className="payroll-member-grid">
            {memberPayrolls.map((group) => {
              const isExpanded = Boolean(expandedMemberKeys[group.key])
              const unpaidEntries = group.entries
                .filter((e) => !e.payout.paid)
                .map((e) => ({
                  voucherId: e.voucher.id,
                  payoutId: e.payout.id,
                }))

              return (
                <div key={group.key} className="payroll-member-card">
                  <div className="payroll-member-top">
                    <div className="payroll-member-identity">
                      <div className="payroll-member-name">
                        {group.memberName}
                        <span className="payroll-show-count">
                          {group.entries.length} show
                        </span>
                      </div>
                      {group.roles.length > 0 && (
                        <div className="payroll-member-roles">
                          {group.roles.join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="payroll-member-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => handleCopyMemberPayroll(group)}
                        title="Copy bảng kê công gửi Zalo"
                      >
                        <Copy size={12} />
                        <span>Copy Zalo</span>
                      </button>
                      {unpaidEntries.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-soft btn-xs"
                          onClick={() =>
                            onMarkMemberPaidForPeriod(unpaidEntries)
                          }
                          title="Đánh dấu đã trả tất cả show chưa thanh toán của thành viên này"
                        >
                          <CheckCircle2 size={12} />
                          <span>Trả hết ({unpaidEntries.length})</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="payroll-member-stats">
                    <div>
                      <span>Tổng công</span>
                      <strong className="tabular-nums">
                        {formatVND(group.totalAmount)}
                      </strong>
                    </div>
                    <div>
                      <span>Đã trả</span>
                      <strong className="text-paid tabular-nums">
                        {formatVND(group.paidAmount)}
                      </strong>
                    </div>
                    <div>
                      <span>Còn phải trả</span>
                      <strong
                        className={`tabular-nums ${group.unpaidAmount > 0 ? 'text-remaining' : 'text-paid'}`}
                      >
                        {formatVND(group.unpaidAmount)}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="payroll-expand-btn"
                    onClick={() => toggleMemberExpand(group.key)}
                  >
                    <span>
                      {isExpanded
                        ? 'Ẩn chi tiết các show'
                        : `Xem chi tiết ${group.entries.length} show`}
                    </span>
                    {isExpanded ? (
                      <ChevronUp size={14} />
                    ) : (
                      <ChevronDown size={14} />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="payroll-entries-list">
                      {group.entries.map((entry) => (
                        <div
                          key={entry.payout.id}
                          className="payroll-entry-row"
                        >
                          <div className="payroll-entry-info">
                            <button
                              type="button"
                              className="payroll-entry-link"
                              onClick={() => onEditVoucher(entry.voucher)}
                            >
                              {formatDateVN(entry.shootDate)} ·{' '}
                              {entry.voucher.customerName || entry.voucher.code}
                            </button>
                            <div className="payroll-entry-sub">
                              {entry.payout.role || 'Ekip'}
                              {entry.payout.bonus > 0
                                ? ` · Phụ cấp +${formatVND(entry.payout.bonus)}`
                                : ''}
                              {entry.payout.note
                                ? ` · ${entry.payout.note}`
                                : ''}
                            </div>
                          </div>

                          <div className="payroll-entry-right">
                            <strong className="tabular-nums">
                              {formatVND(entry.totalAmount)}
                            </strong>
                            <button
                              type="button"
                              className={`paid-toggle-pill ${entry.payout.paid ? 'is-paid' : ''}`}
                              onClick={() =>
                                onTogglePayoutPaid(
                                  entry.voucher.id,
                                  entry.payout.id,
                                  !entry.payout.paid
                                )
                              }
                            >
                              {entry.payout.paid ? 'Đã trả ✓' : 'Chưa trả'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Section B: Per-Show Profit & Loss Table */}
      <section className="payroll-section">
        <div className="payroll-section-header">
          <div>
            <h2 className="payroll-section-title">
              <TrendingUp size={17} />
              <span>Chi tiết lợi nhuận từng Show ({activeShows.length})</span>
            </h2>
            <p className="payroll-section-sub">
              So sánh doanh thu phiếu với tổng cát-xê ekip và chi phí phát sinh của từng show.
            </p>
          </div>
        </div>

        <div className="table-card">
          {activeShows.length === 0 ? (
            <div className="empty-state">
              <p>Không có show nào trong {periodLabel.toLowerCase()}.</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="studio-table">
                <thead>
                  <tr>
                    <th>Ngày chụp</th>
                    <th>Khách hàng / Show</th>
                    <th className="text-right">Doanh thu</th>
                    <th className="text-right">Cát-xê Ekip</th>
                    <th className="text-right">Chi phí khác</th>
                    <th className="text-right">Lợi nhuận ròng</th>
                    <th className="text-right">Biên %</th>
                    <th className="text-right">Sửa</th>
                  </tr>
                </thead>
                <tbody>
                  {activeShows.map((v) => {
                    const f = calculateShowFinance(v)
                    const crewCount = (v.crewPayouts ?? []).length
                    const shootDate = getVoucherPrimaryDate(v)
                    return (
                      <tr key={v.id}>
                        <td className="tabular-nums">
                          <strong>{formatDateVN(shootDate)}</strong>
                          <div className="table-subtext">{v.code}</div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="code-link"
                            onClick={() => onEditVoucher(v)}
                          >
                            {v.customerName || 'Khách lẻ'}
                          </button>
                          <div className="table-subtext">
                            {v.sessions
                              .map((s) => s.title)
                              .filter(Boolean)
                              .join(' · ') || 'Chưa có buổi'}
                          </div>
                        </td>
                        <td className="text-right tabular-nums">
                          <strong>{formatVND(f.grandTotal)}</strong>
                          <div className="table-subtext">
                            Đã thu: {formatVND(f.totalDeposit)}
                          </div>
                        </td>
                        <td className="text-right tabular-nums">
                          <strong>{formatVND(f.crewCost)}</strong>
                          <div className="table-subtext">
                            {crewCount > 0
                              ? f.crewUnpaid > 0
                                ? `${crewCount} người · Nợ ${formatVND(f.crewUnpaid)}`
                                : `${crewCount} người · Đã trả đủ`
                              : 'Chưa chấm công'}
                          </div>
                        </td>
                        <td className="text-right tabular-nums">
                          {f.expenseCost > 0 ? formatVND(f.expenseCost) : '—'}
                        </td>
                        <td className="text-right tabular-nums">
                          <strong
                            className={
                              f.netProfit >= 0 ? 'text-paid' : 'text-danger'
                            }
                          >
                            {formatVND(f.netProfit)}
                          </strong>
                        </td>
                        <td className="text-right tabular-nums">
                          <span
                            className={`margin-pill ${f.profitMargin >= 50 ? 'is-high' : f.profitMargin >= 25 ? 'is-mid' : 'is-low'}`}
                          >
                            {f.profitMargin}%
                          </span>
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="icon-btn"
                            title="Mở chỉnh sửa chấm công & chi phí show"
                            onClick={() => onEditVoucher(v)}
                          >
                            <Edit3 size={15} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
