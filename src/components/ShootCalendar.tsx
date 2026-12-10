import { useMemo, useState } from 'react'
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  Phone,
  RefreshCw,
  Users,
} from 'lucide-react'
import type { ShootSession, StudioSettings, Voucher } from '../types/studio'
import {
  calculateTotals,
  formatDateVN,
  formatTimeRange,
  formatVND,
  formatWeekdayVN,
  getTodayISO,
  STATUS_META,
} from '../utils/format'
import {
  countGoogleCalendarSyncStatus,
  getAssignedMembers,
  getAttendeeRsvpForEmail,
  RSVP_META,
} from '../utils/googleCalendar'

interface ShootCalendarProps {
  vouchers: Voucher[]
  settings: StudioSettings
  isBulkCalendarSyncing: boolean
  bulkCalendarProgress: { done: number; total: number } | null
  onEditVoucher: (voucher: Voucher) => void
  onCreateForDate: (dateISO: string) => void
  onOpenCalendarSync: (voucher: Voucher) => void
  onSyncAllToGoogleCalendar: () => void
  onDownloadAllIcs: () => void
}

interface CalendarSessionItem {
  voucher: Voucher
  session: ShootSession
  sessionIndex: number
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function toISO(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function ShootCalendar({
  vouchers,
  settings,
  isBulkCalendarSyncing,
  bulkCalendarProgress,
  onEditVoucher,
  onCreateForDate,
  onOpenCalendarSync,
  onSyncAllToGoogleCalendar,
  onDownloadAllIcs,
}: ShootCalendarProps) {
  const todayISO = getTodayISO()
  const now = new Date(`${todayISO}T00:00:00`)

  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState(todayISO)

  const syncStats = useMemo(
    () => countGoogleCalendarSyncStatus(vouchers, settings),
    [vouchers, settings]
  )

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, CalendarSessionItem[]>()
    for (const voucher of vouchers) {
      voucher.sessions.forEach((session, idx) => {
        if (!session.date) return
        const existing = map.get(session.date) ?? []
        existing.push({ voucher, session, sessionIndex: idx + 1 })
        map.set(session.date, existing)
      })
    }
    for (const [, list] of map) {
      list.sort((a, b) =>
        a.session.startTime.localeCompare(b.session.startTime)
      )
    }
    return map
  }, [vouchers])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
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
        iso: toISO(
          prevDate.getFullYear(),
          prevDate.getMonth(),
          prevDate.getDate()
        ),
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
        iso: toISO(
          nextDate.getFullYear(),
          nextDate.getMonth(),
          nextDate.getDate()
        ),
        day: d,
        inCurrentMonth: false,
      })
    }

    return cells
  }, [viewYear, viewMonth])

  const selectedDaySessions = sessionsByDate.get(selectedDate) ?? []

  const upcomingSessions = useMemo(() => {
    const list: CalendarSessionItem[] = []
    for (const voucher of vouchers) {
      if (voucher.status === 'cancelled') continue
      voucher.sessions.forEach((session, idx) => {
        if (session.date && session.date >= todayISO) {
          list.push({ voucher, session, sessionIndex: idx + 1 })
        }
      })
    }
    return list
      .sort(
        (a, b) =>
          a.session.date.localeCompare(b.session.date) ||
          a.session.startTime.localeCompare(b.session.startTime)
      )
      .slice(0, 8)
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
            Hiển thị từng buổi chụp từ tất cả phiếu xác nhận — theo dõi ekip phụ trách và đồng bộ hàng loạt lên Google Calendar.
          </p>
        </div>
        <div className="header-actions-group">
          <button
            type="button"
            id="btn-sync-all-gcal"
            className="btn btn-accent"
            disabled={isBulkCalendarSyncing || syncStats.total === 0}
            onClick={onSyncAllToGoogleCalendar}
            title={
              syncStats.total === 0
                ? 'Chưa có buổi chụp nào có ngày cụ thể'
                : syncStats.pendingCount === 0
                  ? `Tất cả ${syncStats.unchangedCount} buổi chụp đều đã đồng bộ Google Lịch và chưa có thay đổi mới`
                  : `Chỉ đồng bộ ${syncStats.pendingCount} buổi mới hoặc vừa sửa (${syncStats.newCount} mới, ${syncStats.changedCount} thay đổi · bỏ qua ${syncStats.unchangedCount} buổi không đổi)`
            }
          >
            {isBulkCalendarSyncing ? (
              <RefreshCw size={16} className="spin-icon" />
            ) : (
              <CalendarCheck2 size={16} />
            )}
            <span>
              {isBulkCalendarSyncing
                ? bulkCalendarProgress
                  ? `Đang đồng bộ ${bulkCalendarProgress.done}/${bulkCalendarProgress.total} buổi...`
                  : 'Đang đồng bộ Google Lịch...'
                : syncStats.pendingCount > 0
                  ? `Đồng bộ GG Lịch (${syncStats.pendingCount} mới/sửa)`
                  : syncStats.total > 0
                    ? 'Đã đồng bộ đủ GG Lịch ✓'
                    : 'Đồng bộ GG Lịch'}
            </span>
          </button>
          <button
            type="button"
            id="btn-download-all-ics"
            className="btn btn-ghost"
            disabled={syncStats.total === 0}
            onClick={onDownloadAllIcs}
            title="Tải 1 tệp .ics gộp tất cả buổi chụp để nhập nhanh vào Google Lịch (không cần Client ID)"
          >
            <Download size={15} />
            <span>Tải .ics tất cả</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onCreateForDate(selectedDate)}
          >
            <CalendarPlus size={16} />
            <span>Đặt lịch ngày {formatDateVN(selectedDate)}</span>
          </button>
        </div>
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
              const items = sessionsByDate.get(cell.iso) ?? []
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
                    {items.slice(0, 3).map((entry) => (
                      <div
                        key={entry.session.id}
                        className={`calendar-event-pill ${STATUS_META[entry.voucher.status].badgeClass}`}
                        title={`${entry.session.startTime} · ${entry.voucher.customerName} (${entry.session.title})`}
                      >
                        <span className="tabular-nums">
                          {entry.session.startTime}
                        </span>{' '}
                        <span>
                          {entry.voucher.customerName || entry.voucher.code}
                          {entry.session.title ? ` · ${entry.session.title}` : ''}
                        </span>
                      </div>
                    ))}
                    {items.length > 3 && (
                      <div className="calendar-more-label">
                        +{items.length - 3} buổi khác
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Sidebar: Selected Date & Upcoming */}
        <aside className="calendar-sidebar">
          <div className="agenda-card">
            <div className="agenda-card-header">
              <div>
                <div className="agenda-kicker">
                  {formatWeekdayVN(selectedDate)}
                </div>
                <h2 className="agenda-date-title">
                  {formatDateVN(selectedDate)}
                </h2>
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

            {selectedDaySessions.length === 0 ? (
              <div className="agenda-empty">
                Không có buổi chụp nào trong ngày này. Nhấn “Thêm lịch” để tạo phiếu mới.
              </div>
            ) : (
              <div className="agenda-list">
                {selectedDaySessions.map((entry) => {
                  const totals = calculateTotals(entry.voucher)
                  const meta = STATUS_META[entry.voucher.status]
                  const crew = getAssignedMembers(
                    entry.session,
                    settings.teamMembers
                  )
                  return (
                    <div
                      key={entry.session.id}
                      className="agenda-booking-item"
                      onClick={() => onEditVoucher(entry.voucher)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onEditVoucher(entry.voucher)
                        }
                      }}
                    >
                      <div className="agenda-booking-top">
                        <span className="agenda-time tabular-nums">
                          <Clock size={13} />
                          {formatTimeRange(
                            entry.session.startTime,
                            entry.session.endTime
                          )}
                        </span>
                        <span className={`status-badge ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="agenda-customer">
                        {entry.voucher.customerName || 'Khách lẻ'}{' '}
                        <span className="agenda-session-tag">
                          Buổi {entry.sessionIndex}: {entry.session.title}
                        </span>
                      </div>
                      <div className="agenda-meta-row">
                        <Phone size={12} />
                        <span className="tabular-nums">
                          {entry.voucher.customerPhone || '—'}
                        </span>
                      </div>
                      <div className="agenda-meta-row">
                        <MapPin size={12} />
                        <span>{entry.session.location || '—'}</span>
                      </div>
                      {crew.length > 0 && (
                        <div className="agenda-crew-pills">
                          <Users size={12} />
                          <div className="agenda-crew-list">
                            {crew.map((m) => {
                              const rsvp = getAttendeeRsvpForEmail(
                                entry.session,
                                m.email
                              )
                              return (
                                <span
                                  key={m.id}
                                  className={`agenda-crew-chip ${rsvp ? RSVP_META[rsvp].badgeClass : ''}`}
                                  title={
                                    rsvp
                                      ? `${m.name}: ${RSVP_META[rsvp].label}`
                                      : m.name
                                  }
                                >
                                  <span>{m.name}</span>
                                  {rsvp && (
                                    <span className="agenda-crew-rsvp">
                                      · {RSVP_META[rsvp].shortLabel}
                                    </span>
                                  )}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      )}
                      <div className="agenda-booking-footer">
                        <span className="agenda-code">{entry.voucher.code}</span>
                        <strong className="tabular-nums">
                          Còn lại: {formatVND(totals.remaining)}
                        </strong>
                      </div>
                      <div className="agenda-booking-actions">
                        <button
                          type="button"
                          className="btn btn-soft btn-sm agenda-gcal-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenCalendarSync(entry.voucher)
                          }}
                        >
                          {entry.session.googleEventId ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <CalendarCheck2 size={13} />
                          )}
                          <span>
                            {entry.session.googleEventId
                              ? 'Đã đồng bộ · Gửi lại Google Lịch'
                              : 'Gửi Google Lịch cho Team'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="agenda-card">
            <h3 className="agenda-section-title">Các buổi chụp sắp tới</h3>
            {upcomingSessions.length === 0 ? (
              <div className="agenda-empty">Chưa có buổi chụp sắp tới.</div>
            ) : (
              <div className="upcoming-list">
                {upcomingSessions.map((entry) => (
                  <button
                    key={entry.session.id}
                    type="button"
                    className="upcoming-row"
                    onClick={() => onEditVoucher(entry.voucher)}
                  >
                    <div className="upcoming-date-col">
                      <span className="tabular-nums">
                        {formatDateVN(entry.session.date).slice(0, 5)}
                      </span>
                      <small className="tabular-nums">
                        {entry.session.startTime}
                      </small>
                    </div>
                    <div className="upcoming-info-col">
                      <div className="upcoming-name">
                        {entry.voucher.customerName || entry.voucher.code} ·{' '}
                        {entry.session.title}
                      </div>
                      <div className="upcoming-service">
                        {entry.session.location || 'Chưa rõ địa điểm'}
                      </div>
                    </div>
                    <span
                      className="upcoming-dot"
                      style={{
                        background: STATUS_META[entry.voucher.status].color,
                      }}
                      title={STATUS_META[entry.voucher.status].label}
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
