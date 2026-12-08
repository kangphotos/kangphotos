import { useMemo, useState } from 'react'
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Phone,
  User,
} from 'lucide-react'
import type { Voucher } from '../types/studio'
import {
  calculateTotals,
  formatDateVN,
  formatVND,
  formatWeekdayVN,
  getTodayISO,
  STATUS_META,
} from '../utils/format'

interface ShootCalendarProps {
  vouchers: Voucher[]
  onEditVoucher: (voucher: Voucher) => void
  onCreateForDate: (dateISO: string) => void
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function toISO(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function ShootCalendar({
  vouchers,
  onEditVoucher,
  onCreateForDate,
}: ShootCalendarProps) {
  const todayISO = getTodayISO()
  const now = new Date(`${todayISO}T00:00:00`)

  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState(todayISO)

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, Voucher[]>()
    for (const v of vouchers) {
      if (!v.shootDate) continue
      const existing = map.get(v.shootDate) ?? []
      existing.push(v)
      map.set(v.shootDate, existing)
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.shootStartTime.localeCompare(b.shootStartTime))
    }
    return map
  }, [vouchers])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    // Monday-first offset: Mon=0 ... Sun=6
    const startOffset = (firstDay.getDay() + 6) % 7

    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()
    const cells: Array<{
      iso: string
      day: number
      inCurrentMonth: boolean
    }> = []

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i
      const prevDate = new Date(viewYear, viewMonth - 1, d)
      cells.push({
        iso: toISO(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
        day: d,
        inCurrentMonth: false,
      })
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toISO(viewYear, viewMonth, d),
        day: d,
        inCurrentMonth: true,
      })
    }

    const totalCells = cells.length <= 35 ? 35 : 42
    const remaining = totalCells - cells.length
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(viewYear, viewMonth + 1, d)
      cells.push({
        iso: toISO(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
        day: d,
        inCurrentMonth: false,
      })
    }

    return cells
  }, [viewYear, viewMonth])

  const selectedDayBookings = bookingsByDate.get(selectedDate) ?? []

  const upcomingBookings = useMemo(() => {
    return vouchers
      .filter((v) => v.status !== 'cancelled' && v.shootDate >= todayISO)
      .sort(
        (a, b) =>
          a.shootDate.localeCompare(b.shootDate) ||
          a.shootStartTime.localeCompare(b.shootStartTime)
      )
      .slice(0, 6)
  }, [vouchers, todayISO])

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const goToToday = () => {
    const t = new Date(`${todayISO}T00:00:00`)
    setViewYear(t.getFullYear())
    setViewMonth(t.getMonth())
    setSelectedDate(todayISO)
  }

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Lịch Chụp Studio</h1>
          <p className="page-subtitle">
            Quản lý lịch hẹn chụp theo tháng, xem nhanh ekip và tạo phiếu xác nhận cho từng ngày.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onCreateForDate(selectedDate)}
        >
          <CalendarPlus size={16} />
          <span>Đặt lịch ngày {formatDateVN(selectedDate)}</span>
        </button>
      </div>

      <div className="calendar-layout">
        {/* Monthly Calendar Grid */}
        <div className="calendar-card">
          <div className="calendar-toolbar">
            <div className="calendar-month-label">
              Tháng {viewMonth + 1}, {viewYear}
            </div>
            <div className="calendar-nav-group">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={goToToday}
              >
                Hôm nay
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={goToPrevMonth}
                aria-label="Tháng trước"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={goToNextMonth}
                aria-label="Tháng sau"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="calendar-weekdays">
            {WEEKDAYS.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}
          </div>

          <div className="calendar-grid">
            {calendarCells.map((cell) => {
              const items = bookingsByDate.get(cell.iso) ?? []
              const isToday = cell.iso === todayISO
              const isSelected = cell.iso === selectedDate

              return (
                <div
                  key={cell.iso}
                  role="button"
                  tabIndex={0}
                  className={[
                    'calendar-cell',
                    !cell.inCurrentMonth ? 'is-outside' : '',
                    isToday ? 'is-today' : '',
                    isSelected ? 'is-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setSelectedDate(cell.iso)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelectedDate(cell.iso)
                    }
                  }}
                >
                  <div className="calendar-cell-top">
                    <span className="calendar-day-num">{cell.day}</span>
                    {items.length > 0 && (
                      <span className="calendar-count-dot">{items.length}</span>
                    )}
                  </div>
                  <div className="calendar-cell-events">
                    {items.slice(0, 3).map((booking) => (
                      <div
                        key={booking.id}
                        className={`calendar-event-pill ${STATUS_META[booking.status].badgeClass}`}
                        title={`${booking.shootStartTime} - ${booking.customerName}`}
                      >
                        <span className="tabular-nums">{booking.shootStartTime}</span>{' '}
                        <span>{booking.customerName || booking.code}</span>
                      </div>
                    ))}
                    {items.length > 3 && (
                      <div className="calendar-more-label">
                        +{items.length - 3} lịch khác
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Side: Selected Date & Upcoming Agenda */}
        <aside className="calendar-sidebar">
          <div className="agenda-card">
            <div className="agenda-card-header">
              <div>
                <div className="agenda-kicker">
                  {formatWeekdayVN(selectedDate)}
                </div>
                <h2 className="agenda-date-title">{formatDateVN(selectedDate)}</h2>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => onCreateForDate(selectedDate)}
              >
                <CalendarPlus size={14} />
                <span>Thêm lịch</span>
              </button>
            </div>

            {selectedDayBookings.length === 0 ? (
              <div className="agenda-empty">
                Không có ca chụp nào trong ngày này. Nhấn “Thêm lịch” để tạo phiếu xác nhận mới.
              </div>
            ) : (
              <div className="agenda-list">
                {selectedDayBookings.map((booking) => {
                  const totals = calculateTotals(booking)
                  const meta = STATUS_META[booking.status]
                  return (
                    <div
                      key={booking.id}
                      className="agenda-booking-item"
                      onClick={() => onEditVoucher(booking)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onEditVoucher(booking)
                        }
                      }}
                    >
                      <div className="agenda-booking-top">
                        <span className="agenda-time tabular-nums">
                          <Clock size={13} />
                          {booking.shootStartTime}
                          {booking.shootEndTime ? ` – ${booking.shootEndTime}` : ''}
                        </span>
                        <span className={`status-badge ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="agenda-customer">
                        {booking.customerName || 'Khách lẻ'}
                      </div>
                      <div className="agenda-meta-row">
                        <Phone size={12} />
                        <span className="tabular-nums">
                          {booking.customerPhone || '—'}
                        </span>
                      </div>
                      <div className="agenda-meta-row">
                        <MapPin size={12} />
                        <span>{booking.shootLocation || 'Tại Studio'}</span>
                      </div>
                      {booking.photographer && (
                        <div className="agenda-meta-row">
                          <User size={12} />
                          <span>{booking.photographer}</span>
                        </div>
                      )}
                      <div className="agenda-booking-footer">
                        <span className="agenda-code">{booking.code}</span>
                        <strong className="tabular-nums">
                          {formatVND(totals.grandTotal)}
                        </strong>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="agenda-card">
            <h3 className="agenda-section-title">Lịch chụp sắp tới</h3>
            {upcomingBookings.length === 0 ? (
              <div className="agenda-empty">Chưa có lịch chụp sắp tới.</div>
            ) : (
              <div className="upcoming-list">
                {upcomingBookings.map((booking) => (
                  <button
                    key={booking.id}
                    type="button"
                    className="upcoming-row"
                    onClick={() => onEditVoucher(booking)}
                  >
                    <div className="upcoming-date-col">
                      <span className="tabular-nums">
                        {formatDateVN(booking.shootDate).slice(0, 5)}
                      </span>
                      <small className="tabular-nums">
                        {booking.shootStartTime}
                      </small>
                    </div>
                    <div className="upcoming-info-col">
                      <div className="upcoming-name">
                        {booking.customerName || booking.code}
                      </div>
                      <div className="upcoming-service">
                        {booking.items[0]?.name || booking.shootLocation}
                      </div>
                    </div>
                    <span
                      className="upcoming-dot"
                      style={{ background: STATUS_META[booking.status].color }}
                      title={STATUS_META[booking.status].label}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
