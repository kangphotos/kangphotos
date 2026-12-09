import { useMemo, useState } from 'react'
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
} from 'lucide-react'
import type { Voucher } from '../types/studio'
import {
  calculateLineTotal,
  calculateShowFinance,
  formatVND,
  getTodayISO,
} from '../utils/format'

interface AnnualFinanceChartProps {
  vouchers: Voucher[]
  selectedYear: number
  selectedMonth: number // 0-11
  showAllPeriods: boolean
  onSelectMonth: (year: number, monthIndex: number) => void
  onChangeYear: (year: number) => void
}

interface MonthlyFinanceBucket {
  monthIndex: number // 0-11
  label: string // T1..T12
  showCount: number
  revenue: number
  crewCost: number
  expenseCost: number
  totalCost: number
  netProfit: number
  profitMargin: number
}

interface ServiceBreakdownRow {
  name: string
  revenue: number
  quantity: number
  showCount: number
  sharePct: number
}

function getVoucherPrimaryDate(v: Voucher): string {
  const dated = (v.sessions ?? [])
    .map((s) => s.date)
    .filter(Boolean)
    .sort()
  return dated[0] || v.issueDate || getTodayISO()
}

function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (abs === 0) return '0'
  if (abs >= 1_000_000_000) {
    const val = abs / 1_000_000_000
    return `${sign}${val >= 10 ? Math.round(val) : Number(val.toFixed(1))}tỷ`
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000
    return `${sign}${val >= 10 ? Math.round(val) : Number(val.toFixed(1))}tr`
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`
  }
  return `${sign}${Math.round(abs)}`
}

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 10_000_000
  const magnitude = 10 ** Math.floor(Math.log10(rawMax))
  const normalized = rawMax / magnitude
  let nice: number
  if (normalized <= 1.2) nice = 1.2
  else if (normalized <= 1.5) nice = 1.5
  else if (normalized <= 2) nice = 2
  else if (normalized <= 2.5) nice = 2.5
  else if (normalized <= 3) nice = 3
  else if (normalized <= 4) nice = 4
  else if (normalized <= 5) nice = 5
  else if (normalized <= 6) nice = 6
  else if (normalized <= 8) nice = 8
  else nice = 10
  return nice * magnitude
}

export function AnnualFinanceChart({
  vouchers,
  selectedYear,
  selectedMonth,
  showAllPeriods,
  onSelectMonth,
  onChangeYear,
}: AnnualFinanceChartProps) {
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null)

  const analytics = useMemo(() => {
    const buckets: MonthlyFinanceBucket[] = Array.from(
      { length: 12 },
      (_, idx) => ({
        monthIndex: idx,
        label: `T${idx + 1}`,
        showCount: 0,
        revenue: 0,
        crewCost: 0,
        expenseCost: 0,
        totalCost: 0,
        netProfit: 0,
        profitMargin: 0,
      })
    )

    const serviceMap = new Map<
      string,
      { name: string; revenue: number; quantity: number; voucherIds: Set<string> }
    >()

    const yearPrefix = `${selectedYear}-`

    for (const v of vouchers) {
      if (v.status === 'cancelled') continue
      const primaryDate = getVoucherPrimaryDate(v)
      if (!primaryDate.startsWith(yearPrefix)) continue

      const monthNum = Number.parseInt(primaryDate.slice(5, 7), 10)
      if (Number.isNaN(monthNum) || monthNum < 1 || monthNum > 12) continue

      const bucket = buckets[monthNum - 1]
      const fin = calculateShowFinance(v)
      bucket.showCount += 1
      bucket.revenue += fin.grandTotal
      bucket.crewCost += fin.crewCost
      bucket.expenseCost += fin.expenseCost
      bucket.totalCost += fin.totalCost
      bucket.netProfit += fin.netProfit

      for (const item of v.items ?? []) {
        const rawName = (item.description || '').trim() || 'Dịch vụ khác'
        const key = rawName.toLowerCase()
        const lineTotal = calculateLineTotal(item)
        const existing = serviceMap.get(key)
        if (existing) {
          existing.revenue += lineTotal
          existing.quantity += Math.max(0, Number(item.quantity) || 0)
          existing.voucherIds.add(v.id)
        } else {
          serviceMap.set(key, {
            name: rawName,
            revenue: lineTotal,
            quantity: Math.max(0, Number(item.quantity) || 0),
            voucherIds: new Set([v.id]),
          })
        }
      }
    }

    let yearShows = 0
    let yearRevenue = 0
    let yearCost = 0
    let yearProfit = 0
    let peakBucket: MonthlyFinanceBucket | null = null
    let rawMax = 0

    for (const b of buckets) {
      b.profitMargin =
        b.revenue > 0 ? Math.round((b.netProfit / b.revenue) * 100) : 0
      yearShows += b.showCount
      yearRevenue += b.revenue
      yearCost += b.totalCost
      yearProfit += b.netProfit
      rawMax = Math.max(rawMax, b.revenue, b.totalCost, Math.abs(b.netProfit))
      if (b.revenue > 0 && (!peakBucket || b.revenue > peakBucket.revenue)) {
        peakBucket = b
      }
    }

    const totalServiceRevenue = Array.from(serviceMap.values()).reduce(
      (sum, row) => sum + row.revenue,
      0
    )

    const topServices: ServiceBreakdownRow[] = Array.from(serviceMap.values())
      .map((entry) => ({
        name: entry.name,
        revenue: entry.revenue,
        quantity: entry.quantity,
        showCount: entry.voucherIds.size,
        sharePct:
          totalServiceRevenue > 0
            ? Math.round((entry.revenue / totalServiceRevenue) * 100)
            : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6)

    const yMax = computeNiceMax(rawMax)
    const yTicks = [yMax, yMax * 0.75, yMax * 0.5, yMax * 0.25, 0]
    const yearMargin =
      yearRevenue > 0 ? Math.round((yearProfit / yearRevenue) * 100) : 0

    return {
      buckets,
      yearShows,
      yearRevenue,
      yearCost,
      yearProfit,
      yearMargin,
      peakBucket,
      topServices,
      yMax,
      yTicks,
    }
  }, [vouchers, selectedYear])

  const inspectedMonthIndex =
    hoveredMonth !== null
      ? hoveredMonth
      : !showAllPeriods
        ? selectedMonth
        : (analytics.peakBucket?.monthIndex ?? selectedMonth)

  const inspectedBucket = analytics.buckets[inspectedMonthIndex] ?? analytics.buckets[0]

  return (
    <section className="payroll-section annual-analytics-section" id="section-annual-chart">
      <div className="payroll-section-header">
        <div>
          <h2 className="payroll-section-title">
            <BarChart3 size={17} />
            <span>Biểu đồ Doanh thu &amp; Lợi nhuận năm {selectedYear}</span>
          </h2>
          <p className="payroll-section-sub">
            So sánh doanh thu, tổng chi phí (công ekip + chi phí show) và lãi ròng suốt 12 tháng. Bấm vào cột tháng bất kỳ để xem chi tiết bảng công tháng đó.
          </p>
        </div>

        <div className="period-switcher" aria-label="Chọn năm thống kê">
          <button
            type="button"
            id="btn-chart-prev-year"
            className="icon-btn"
            onClick={() => onChangeYear(selectedYear - 1)}
            aria-label="Năm trước"
            title="Năm trước"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="period-switcher-label tabular-nums">
            Năm {selectedYear}
          </span>
          <button
            type="button"
            id="btn-chart-next-year"
            className="icon-btn"
            onClick={() => onChangeYear(selectedYear + 1)}
            aria-label="Năm sau"
            title="Năm sau"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Annual Compact KPI Strip */}
      <div className="annual-kpi-strip">
        <div className="annual-kpi-item">
          <span>Doanh thu năm {selectedYear}</span>
          <strong className="tabular-nums">
            {formatVND(analytics.yearRevenue)}
          </strong>
          <small className="tabular-nums">{analytics.yearShows} show hoạt động</small>
        </div>
        <div className="annual-kpi-item">
          <span>Tổng chi phí (Ekip + Show)</span>
          <strong className="tabular-nums">
            {formatVND(analytics.yearCost)}
          </strong>
          <small>Cát-xê + phụ cấp + chi phí khác</small>
        </div>
        <div className="annual-kpi-item">
          <span>Lãi ròng cả năm</span>
          <strong
            className={`tabular-nums ${analytics.yearProfit >= 0 ? 'text-paid' : 'text-danger'}`}
          >
            {formatVND(analytics.yearProfit)}
          </strong>
          <small className="tabular-nums">Biên lãi TB: {analytics.yearMargin}%</small>
        </div>
        <div className="annual-kpi-item">
          <span>
            <Sparkles size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
            Tháng cao điểm
          </span>
          <strong className="tabular-nums">
            {analytics.peakBucket
              ? `Tháng ${analytics.peakBucket.monthIndex + 1}/${selectedYear}`
              : 'Chưa có dữ liệu'}
          </strong>
          <small className="tabular-nums">
            {analytics.peakBucket
              ? `${formatVND(analytics.peakBucket.revenue)} (${analytics.peakBucket.showCount} show)`
              : 'Tạo phiếu để xem thống kê'}
          </small>
        </div>
      </div>

      <div className="annual-analytics-grid">
        {/* Left: 12-Month Grouped Bar Chart */}
        <div className="annual-chart-card">
          <div className="annual-chart-top">
            <div className="annual-chart-legend">
              <span className="chart-legend-item">
                <i className="chart-swatch chart-swatch--revenue" />
                Doanh thu
              </span>
              <span className="chart-legend-item">
                <i className="chart-swatch chart-swatch--cost" />
                Chi phí
              </span>
              <span className="chart-legend-item">
                <i className="chart-swatch chart-swatch--profit" />
                Lợi nhuận ròng
              </span>
            </div>

            {/* Active / Hovered Month Live Inspector */}
            <div className="annual-month-inspector tabular-nums" aria-live="polite">
              <strong>
                Tháng {inspectedBucket.monthIndex + 1}/{selectedYear}
              </strong>
              <span className="inspector-sep">·</span>
              <span>{inspectedBucket.showCount} show</span>
              <span className="inspector-sep">·</span>
              <span>
                Thu <strong>{formatCompactVND(inspectedBucket.revenue)}</strong>
              </span>
              <span className="inspector-sep">·</span>
              <span>
                Chi <strong>{formatCompactVND(inspectedBucket.totalCost)}</strong>
              </span>
              <span className="inspector-sep">·</span>
              <span
                className={
                  inspectedBucket.netProfit >= 0 ? 'text-paid' : 'text-danger'
                }
              >
                Lãi{' '}
                <strong>{formatCompactVND(inspectedBucket.netProfit)}</strong>
                {inspectedBucket.revenue > 0
                  ? ` (${inspectedBucket.profitMargin}%)`
                  : ''}
              </span>
            </div>
          </div>

          <div className="annual-bar-chart-wrap">
            <div className="annual-y-axis" aria-hidden="true">
              {analytics.yTicks.map((tick, idx) => (
                <span key={idx} className="annual-y-tick tabular-nums">
                  {formatCompactVND(tick)}
                </span>
              ))}
            </div>

            <div className="annual-bars-stage">
              {/* Background horizontal gridlines */}
              <div className="annual-gridlines" aria-hidden="true">
                {analytics.yTicks.map((_, idx) => (
                  <div key={idx} className="annual-gridline" />
                ))}
              </div>

              {/* 12 Month Columns */}
              <div className="annual-columns-row">
                {analytics.buckets.map((b) => {
                  const isSelected =
                    !showAllPeriods && b.monthIndex === selectedMonth
                  const isHovered = hoveredMonth === b.monthIndex
                  const revPct =
                    analytics.yMax > 0
                      ? Math.min(100, (b.revenue / analytics.yMax) * 100)
                      : 0
                  const costPct =
                    analytics.yMax > 0
                      ? Math.min(100, (b.totalCost / analytics.yMax) * 100)
                      : 0
                  const profitPct =
                    analytics.yMax > 0
                      ? Math.min(
                          100,
                          (Math.abs(b.netProfit) / analytics.yMax) * 100
                        )
                      : 0

                  return (
                    <button
                      key={b.monthIndex}
                      type="button"
                      id={`chart-month-${b.monthIndex + 1}`}
                      className={`annual-month-col ${isSelected ? 'is-selected' : ''} ${isHovered ? 'is-hovered' : ''} ${b.showCount === 0 ? 'is-empty' : ''}`}
                      onMouseEnter={() => setHoveredMonth(b.monthIndex)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      onFocus={() => setHoveredMonth(b.monthIndex)}
                      onBlur={() => setHoveredMonth(null)}
                      onClick={() => onSelectMonth(selectedYear, b.monthIndex)}
                      title={`Tháng ${b.monthIndex + 1}/${selectedYear}: ${b.showCount} show · Doanh thu ${formatVND(b.revenue)} · Chi phí ${formatVND(b.totalCost)} · Lãi ròng ${formatVND(b.netProfit)}`}
                    >
                      <span className="annual-col-top-val tabular-nums">
                        {b.revenue > 0 ? formatCompactVND(b.revenue) : ''}
                      </span>

                      <span className="annual-bar-group" aria-hidden="true">
                        <span
                          className="annual-bar annual-bar--revenue"
                          style={{
                            height: `${b.revenue > 0 ? Math.max(revPct, 2) : 0}%`,
                          }}
                        />
                        <span
                          className="annual-bar annual-bar--cost"
                          style={{
                            height: `${b.totalCost > 0 ? Math.max(costPct, 2) : 0}%`,
                          }}
                        />
                        <span
                          className={`annual-bar ${b.netProfit < 0 ? 'annual-bar--loss' : 'annual-bar--profit'}`}
                          style={{
                            height: `${b.netProfit !== 0 ? Math.max(profitPct, 2) : 0}%`,
                          }}
                        />
                      </span>

                      <span className="annual-month-label">{b.label}</span>
                      <span className="annual-month-shows tabular-nums">
                        {b.showCount > 0 ? `${b.showCount}` : '·'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Top Services Revenue Breakdown */}
        <div className="annual-services-card">
          <div className="annual-services-head">
            <Layers size={15} />
            <h3>Cơ cấu doanh thu theo dịch vụ</h3>
          </div>
          <p className="annual-services-sub">
            Top hạng mục mang lại doanh thu cao nhất trong năm {selectedYear}.
          </p>

          {analytics.topServices.length === 0 ? (
            <div className="annual-services-empty">
              Chưa có hạng mục dịch vụ nào trong năm {selectedYear}.
            </div>
          ) : (
            <div className="annual-services-list">
              {analytics.topServices.map((svc, idx) => (
                <div key={svc.name} className="annual-service-row">
                  <div className="annual-service-meta">
                    <span className="annual-service-name">
                      <span className="annual-service-rank">{idx + 1}</span>
                      {svc.name}
                    </span>
                    <strong className="tabular-nums">
                      {formatVND(svc.revenue)}
                    </strong>
                  </div>
                  <div className="annual-service-track">
                    <div
                      className="annual-service-fill"
                      style={{ width: `${Math.max(svc.sharePct, 3)}%` }}
                    />
                  </div>
                  <div className="annual-service-foot tabular-nums">
                    <span>
                      {svc.showCount} phiếu · SL {svc.quantity}
                    </span>
                    <span>{svc.sharePct}% doanh thu</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
