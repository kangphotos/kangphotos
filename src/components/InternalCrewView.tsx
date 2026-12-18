import { useMemo, useState } from 'react'
import {
  ArrowUpDown,
  BookmarkPlus,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import type {
  InternalCrewCategory,
  InternalCrewLog,
  ShootSession,
  StudioSettings,
  Voucher,
} from '../types/studio'
import {
  formatDateVN,
  formatFullDateVN,
  formatTimeRange,
  formatVND,
  generateId,
  getTodayISO,
} from '../utils/format'

interface InternalCrewViewProps {
  vouchers: Voucher[]
  crewLogs: InternalCrewLog[]
  settings: StudioSettings
  onSaveCrewLog: (log: InternalCrewLog, isNew: boolean) => void
  onDeleteCrewLog: (id: string) => void
  onToggleCrewLogDone: (id: string, done: boolean) => void
  onUpdateVoucherSessions: (
    voucherId: string,
    sessions: ShootSession[]
  ) => void
  onUpdateVoucherInternalNote: (voucherId: string, internalNote: string) => void
  onEditVoucher: (voucher: Voucher) => void
  onOpenCrewLookup: () => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

const CATEGORY_META: Record<
  InternalCrewCategory,
  { label: string; className: string }
> = {
  show: { label: 'Show chụp', className: 'crew-cat--show' },
  postprod: { label: 'Hậu kỳ / Trả ảnh', className: 'crew-cat--postprod' },
  equipment: { label: 'Thiết bị', className: 'crew-cat--equipment' },
  meeting: { label: 'Họp ekip', className: 'crew-cat--meeting' },
  note: { label: 'Ghi chú chung', className: 'crew-cat--note' },
}

type UnifiedCrewItem =
  | {
      kind: 'log'
      id: string
      date: string
      monthKey: string
      startTime: string
      endTime: string
      log: InternalCrewLog
    }
  | {
      kind: 'voucher-session'
      id: string
      date: string
      monthKey: string
      startTime: string
      endTime: string
      voucher: Voucher
      session: ShootSession
      sessionIndex: number
    }

interface DayGroup {
  dateISO: string
  items: UnifiedCrewItem[]
}

interface MonthGroup {
  monthKey: string
  year: number
  monthIndex: number
  label: string
  days: DayGroup[]
  totalItems: number
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-')
  const num = Number(m)
  if (!y || !Number.isFinite(num)) return monthKey
  return `Tháng ${num}/${y}`
}

function createBlankCrewDraft(dateISO: string, defaultLocation: string): InternalCrewLog {
  const nowIso = new Date().toISOString()
  return {
    id: generateId(),
    date: dateISO,
    startTime: '08:00',
    endTime: '11:30',
    title: '',
    category: 'show',
    location: defaultLocation,
    assignedMemberIds: [],
    extraCrewText: '',
    content: '',
    linkedVoucherId: undefined,
    done: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

export function InternalCrewView({
  vouchers,
  crewLogs,
  settings,
  onSaveCrewLog,
  onDeleteCrewLog,
  onToggleCrewLogDone,
  onUpdateVoucherSessions,
  onUpdateVoucherInternalNote,
  onEditVoucher,
  onOpenCrewLookup,
  onNotify,
}: InternalCrewViewProps) {
  const todayISO = getTodayISO()
  const todayYear = Number(todayISO.slice(0, 4))
  const todayMonthIndex = Math.max(0, Number(todayISO.slice(5, 7)) - 1)

  const [selectedYear, setSelectedYear] = useState<number>(todayYear)
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null) // null = tất cả tháng
  const [selectedDate, setSelectedDate] = useState<string>('') // '' = tất cả ngày
  const [sourceFilter, setSourceFilter] = useState<'all' | 'log' | 'voucher'>(
    'all'
  )
  const [memberFilterId, setMemberFilterId] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [sortDesc, setSortDesc] = useState(false)

  // Inline note editing for voucher-session cards
  const [editingNoteVoucherId, setEditingNoteVoucherId] = useState<
    string | null
  >(null)
  const [editingNoteText, setEditingNoteText] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Add / Edit modal for standalone InternalCrewLog
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null)
  const [draft, setDraft] = useState<InternalCrewLog>(() =>
    createBlankCrewDraft(todayISO, settings.defaultLocation || '')
  )

  const memberById = useMemo(() => {
    const map = new Map(settings.teamMembers.map((m) => [m.id, m]))
    return map
  }, [settings.teamMembers])

  const voucherById = useMemo(() => {
    const map = new Map(vouchers.map((v) => [v.id, v]))
    return map
  }, [vouchers])

  // Build unified list of all internal crew records (standalone logs + dated voucher sessions)
  const allItems = useMemo<UnifiedCrewItem[]>(() => {
    const list: UnifiedCrewItem[] = []

    for (const log of crewLogs) {
      const date = log.date || todayISO
      list.push({
        kind: 'log',
        id: `log:${log.id}`,
        date,
        monthKey: date.slice(0, 7),
        startTime: log.startTime || '',
        endTime: log.endTime || '',
        log,
      })
    }

    for (const voucher of vouchers) {
      if (voucher.status === 'cancelled') continue
      voucher.sessions.forEach((session, idx) => {
        const date = session.date || voucher.issueDate || todayISO
        list.push({
          kind: 'voucher-session',
          id: `vs:${voucher.id}:${session.id}`,
          date,
          monthKey: date.slice(0, 7),
          startTime: session.startTime || '',
          endTime: session.endTime || '',
          voucher,
          session,
          sessionIndex: idx,
        })
      })
    }

    return list
  }, [crewLogs, vouchers, todayISO])

  // Counts per month in selectedYear for the 12-month strip
  const monthCountsInYear = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => 0)
    const yearPrefix = `${selectedYear}-`
    for (const item of allItems) {
      if (item.monthKey.startsWith(yearPrefix)) {
        const idx = Number(item.monthKey.slice(5, 7)) - 1
        if (idx >= 0 && idx < 12) counts[idx] += 1
      }
    }
    return counts
  }, [allItems, selectedYear])

  const selectedMonthKey =
    selectedMonth !== null
      ? `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`
      : null

  // Items scoped to the selected month (used to build the distinct Day chips!)
  const monthScopedItems = useMemo(() => {
    if (!selectedMonthKey) return allItems
    return allItems.filter((item) => item.monthKey === selectedMonthKey)
  }, [allItems, selectedMonthKey])

  // Distinct days with item counts inside the active month (or all months)
  const dayChips = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of monthScopedItems) {
      map.set(item.date, (map.get(item.date) ?? 0) + 1)
    }
    const entries = Array.from(map.entries()).map(([date, count]) => ({
      date,
      count,
    }))
    entries.sort((a, b) =>
      sortDesc ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    )
    return entries
  }, [monthScopedItems, sortDesc])

  // Period-scoped items (Month + optional specific Day)
  const periodItems = useMemo(() => {
    if (selectedDate) {
      return allItems.filter((item) => item.date === selectedDate)
    }
    return monthScopedItems
  }, [allItems, monthScopedItems, selectedDate])

  // Apply search, source filter, and member filter
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return periodItems.filter((item) => {
      if (sourceFilter === 'log' && item.kind !== 'log') return false
      if (sourceFilter === 'voucher' && item.kind !== 'voucher-session') {
        return false
      }

      if (memberFilterId !== 'all') {
        const assigned =
          item.kind === 'log'
            ? item.log.assignedMemberIds
            : (item.session.assignedMemberIds ?? [])
        const payoutMatches =
          item.kind === 'voucher-session' &&
          (item.voucher.crewPayouts ?? []).some(
            (p) => p.memberId === memberFilterId
          )
        if (!assigned.includes(memberFilterId) && !payoutMatches) {
          return false
        }
      }

      if (!q) return true

      if (item.kind === 'log') {
        const memberNames = item.log.assignedMemberIds
          .map((id) => memberById.get(id)?.name || '')
          .join(' ')
        const hay = [
          item.log.title,
          item.log.location,
          item.log.content,
          item.log.extraCrewText,
          memberNames,
          CATEGORY_META[item.log.category].label,
          item.date,
        ]
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      }

      const memberNames = (item.session.assignedMemberIds ?? [])
        .map((id) => memberById.get(id)?.name || '')
        .join(' ')
      const payoutNames = (item.voucher.crewPayouts ?? [])
        .map((p) => `${p.memberName} ${p.role}`)
        .join(' ')
      const hay = [
        item.voucher.customerName,
        item.voucher.code,
        item.voucher.internalNote,
        item.session.title,
        item.session.location,
        memberNames,
        payoutNames,
        item.date,
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [periodItems, sourceFilter, memberFilterId, query, memberById])

  // 2-level hierarchy: Month -> Day -> Items (sorted by startTime)
  const monthGroups = useMemo<MonthGroup[]>(() => {
    const monthMap = new Map<string, Map<string, UnifiedCrewItem[]>>()

    for (const item of filteredItems) {
      let dayMap = monthMap.get(item.monthKey)
      if (!dayMap) {
        dayMap = new Map<string, UnifiedCrewItem[]>()
        monthMap.set(item.monthKey, dayMap)
      }
      const list = dayMap.get(item.date) ?? []
      list.push(item)
      dayMap.set(item.date, list)
    }

    const groups: MonthGroup[] = []
    for (const [monthKey, dayMap] of monthMap.entries()) {
      const year = Number(monthKey.slice(0, 4)) || todayYear
      const monthIndex = Math.max(0, (Number(monthKey.slice(5, 7)) || 1) - 1)
      const days: DayGroup[] = Array.from(dayMap.entries()).map(
        ([dateISO, items]) => ({
          dateISO,
          items: items.slice().sort((a, b) => {
            const timeCmp = (a.startTime || '99:99').localeCompare(
              b.startTime || '99:99'
            )
            if (timeCmp !== 0) return timeCmp
            return a.kind === 'log' && b.kind !== 'log' ? -1 : 1
          }),
        })
      )
      days.sort((a, b) =>
        sortDesc
          ? b.dateISO.localeCompare(a.dateISO)
          : a.dateISO.localeCompare(b.dateISO)
      )
      const totalItems = days.reduce((sum, d) => sum + d.items.length, 0)
      groups.push({
        monthKey,
        year,
        monthIndex,
        label: formatMonthLabel(monthKey),
        days,
        totalItems,
      })
    }

    groups.sort((a, b) => b.monthKey.localeCompare(a.monthKey))

    return groups
  }, [filteredItems, sortDesc, todayYear])

  // KPI metrics for current period
  const stats = useMemo(() => {
    const distinctDays = new Set<string>()
    let logCount = 0
    let voucherSessionCount = 0
    let pendingLogs = 0

    for (const item of periodItems) {
      distinctDays.add(item.date)
      if (item.kind === 'log') {
        logCount += 1
        if (!item.log.done) pendingLogs += 1
      } else {
        voucherSessionCount += 1
      }
    }

    return {
      totalItems: periodItems.length,
      dayCount: distinctDays.size,
      logCount,
      voucherSessionCount,
      pendingLogs,
    }
  }, [periodItems])

  const activePeriodLabel = selectedDate
    ? `Ngày ${formatDateVN(selectedDate)}`
    : selectedMonth !== null
      ? `Tháng ${selectedMonth + 1}/${selectedYear}`
      : 'Tất cả các tháng'

  const openCreateModal = (presetDate?: string) => {
    const targetDate = presetDate || selectedDate || todayISO
    setDraft(createBlankCrewDraft(targetDate, settings.defaultLocation || ''))
    setModalMode('create')
  }

  const openEditModal = (log: InternalCrewLog) => {
    setDraft({ ...log, assignedMemberIds: [...log.assignedMemberIds] })
    setModalMode('edit')
  }

  const openSaveFromVoucherSession = (
    voucher: Voucher,
    session: ShootSession
  ) => {
    const nowIso = new Date().toISOString()
    const payoutSummary = (voucher.crewPayouts ?? [])
      .map(
        (p) =>
          `• ${p.memberName}${p.role ? ` (${p.role})` : ''}: ${formatVND((p.fee || 0) + (p.bonus || 0))}`
      )
      .join('\n')
    const contentParts = [
      voucher.internalNote.trim(),
      payoutSummary ? `Chấm công ekip:\n${payoutSummary}` : '',
    ].filter(Boolean)

    setDraft({
      id: generateId(),
      date: session.date || voucher.issueDate || todayISO,
      startTime: session.startTime || '',
      endTime: session.endTime || '',
      title: `${voucher.customerName || voucher.code} · ${session.title || 'Show chụp'}`,
      category: 'show',
      location: session.location || '',
      assignedMemberIds: [...(session.assignedMemberIds ?? [])],
      extraCrewText: session.extraAttendeeEmails || '',
      content: contentParts.join('\n\n'),
      linkedVoucherId: voucher.id,
      done: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    setModalMode('create')
  }

  const handleSaveDraft = () => {
    const cleanTitle = draft.title.trim()
    if (!cleanTitle) {
      onNotify('Vui lòng nhập tiêu đề công việc / nội dung ekip.', 'error')
      return
    }
    const nowIso = new Date().toISOString()
    const normalized: InternalCrewLog = {
      ...draft,
      date: draft.date || todayISO,
      title: cleanTitle,
      location: draft.location.trim(),
      extraCrewText: draft.extraCrewText.trim(),
      content: draft.content.trim(),
      linkedVoucherId: draft.linkedVoucherId || undefined,
      updatedAt: nowIso,
      createdAt: modalMode === 'create' ? nowIso : draft.createdAt || nowIso,
    }
    onSaveCrewLog(normalized, modalMode === 'create')
    setModalMode(null)
  }

  const toggleDraftMember = (memberId: string) => {
    setDraft((prev) => {
      const set = new Set(prev.assignedMemberIds)
      if (set.has(memberId)) set.delete(memberId)
      else set.add(memberId)
      return { ...prev, assignedMemberIds: Array.from(set) }
    })
  }

  const handleToggleVoucherSessionMember = (
    voucher: Voucher,
    sessionId: string,
    memberId: string
  ) => {
    const nextSessions = voucher.sessions.map((s) => {
      if (s.id !== sessionId) return s
      const set = new Set(s.assignedMemberIds ?? [])
      if (set.has(memberId)) set.delete(memberId)
      else set.add(memberId)
      return { ...s, assignedMemberIds: Array.from(set) }
    })
    onUpdateVoucherSessions(voucher.id, nextSessions)
  }

  const copyDispatchZalo = (item: UnifiedCrewItem) => {
    const lines: string[] = []
    if (item.kind === 'log') {
      const crewNames = item.log.assignedMemberIds
        .map((id) => {
          const m = memberById.get(id)
          return m ? `${m.name}${m.role ? ` (${m.role})` : ''}` : ''
        })
        .filter(Boolean)
      if (item.log.extraCrewText.trim()) {
        crewNames.push(item.log.extraCrewText.trim())
      }
      lines.push(
        `[EKIP NỘI BỘ — ${CATEGORY_META[item.log.category].label.toUpperCase()}]`,
        `${item.log.title}`,
        `Ngày: ${formatFullDateVN(item.date)}${item.startTime ? ` · ${formatTimeRange(item.startTime, item.endTime)}` : ''}`
      )
      if (item.log.location) lines.push(`Địa điểm: ${item.log.location}`)
      if (crewNames.length > 0) lines.push(`Ekip: ${crewNames.join(', ')}`)
      if (item.log.content) lines.push('', item.log.content)
    } else {
      const { voucher, session } = item
      const crewNames = (session.assignedMemberIds ?? [])
        .map((id) => {
          const m = memberById.get(id)
          return m ? `${m.name}${m.role ? ` (${m.role})` : ''}` : ''
        })
        .filter(Boolean)
      lines.push(
        `[ĐIỀU PHỐI EKIP — ${(settings.studioName || 'KANGPHOTOS').toUpperCase()}]`,
        `Khách: ${voucher.customerName || voucher.code}${voucher.customerPhone ? ` (${voucher.customerPhone})` : ''}`,
        `Buổi: ${session.title || `Buổi ${item.sessionIndex + 1}`}`,
        `Ngày: ${formatFullDateVN(item.date)} · ${formatTimeRange(session.startTime, session.endTime)}`
      )
      if (session.location) lines.push(`Địa điểm: ${session.location}`)
      if (crewNames.length > 0) lines.push(`Ekip: ${crewNames.join(', ')}`)
      if (voucher.internalNote.trim()) {
        lines.push('', `Ghi chú nội bộ: ${voucher.internalNote.trim()}`)
      }
    }

    navigator.clipboard?.writeText(lines.join('\n')).then(
      () => onNotify('Đã sao chép thông tin ekip nội bộ để gửi Zalo!'),
      () => onNotify('Không thể sao chép vào clipboard', 'error')
    )
  }

  const handleSelectMonthPill = (monthIdx: number) => {
    setSelectedDate('')
    setSelectedMonth((curr) => (curr === monthIdx ? null : monthIdx))
  }

  const handlePickSpecificDate = (dateISO: string) => {
    setSelectedDate(dateISO)
    if (dateISO && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
      setSelectedYear(Number(dateISO.slice(0, 4)))
      setSelectedMonth(Math.max(0, Number(dateISO.slice(5, 7)) - 1))
    }
  }

  const handlePrevPeriod = () => {
    setSelectedDate('')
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
    setSelectedDate('')
    if (selectedMonth === null) {
      setSelectedYear((y) => y - 1 + 2)
      return
    }
    if (selectedMonth === 11) {
      setSelectedYear((y) => y + 1)
      setSelectedMonth(0)
    } else {
      setSelectedMonth(selectedMonth + 1)
    }
  }

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Ekip Nội Bộ</h1>
          <p className="page-subtitle">
            Lưu giữ riêng toàn bộ thông tin phân công, ghi chú hậu trường &amp; lịch ekip nội bộ — sắp xếp rõ ràng theo từng tháng và từng ngày riêng.
          </p>
        </div>
        <div className="header-actions-group">
          <button
            type="button"
            id="btn-crew-open-lookup"
            className="btn btn-soft"
            onClick={onOpenCrewLookup}
            title="Tìm kiếm nhanh khách hàng để xem thông tin nội bộ cho ekip (Ctrl+K)"
          >
            <Search size={15} />
            <span>Tra cứu nhanh khách</span>
          </button>
          <button
            type="button"
            id="btn-crew-sort-order"
            className="btn btn-outline"
            onClick={() => setSortDesc((prev) => !prev)}
            title="Đảo chiều sắp xếp ngày"
          >
            <ArrowUpDown size={15} />
            <span>
              {sortDesc ? 'Cuối tháng → Đầu tháng' : 'Đầu tháng → Cuối tháng'}
            </span>
          </button>
          <button
            type="button"
            id="btn-add-crew-log"
            className="btn btn-primary"
            onClick={() => openCreateModal()}
          >
            <Plus size={16} />
            <span>Thêm thông tin ekip</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="metrics-strip">
        <div className="metric-cell">
          <span className="metric-label">
            Tổng mục ekip ({activePeriodLabel})
          </span>
          <strong className="metric-value tabular-nums">
            {stats.totalItems} mục
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Số ngày có thông tin</span>
          <strong className="metric-value tabular-nums">
            {stats.dayCount} ngày
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Lưu riêng ekip nội bộ</span>
          <strong className="metric-value metric-value--accent tabular-nums">
            {stats.logCount} ghi chú
          </strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Tổng hợp từ phiếu chụp</span>
          <strong className="metric-value tabular-nums">
            {stats.voucherSessionCount} buổi
          </strong>
        </div>
      </div>

      {/* 2-Level Date Organizer: By Month + By Specific Day */}
      <section
        className="voucher-month-bar crew-date-bar"
        aria-label="Sắp xếp theo tháng và ngày riêng"
      >
        {/* Row 1: Month Selection */}
        <div className="voucher-month-bar-top">
          <div className="voucher-month-bar-title">
            <CalendarDays size={15} />
            <span>Chọn theo Tháng</span>
            <span className="voucher-month-active-badge">
              {activePeriodLabel}
            </span>
          </div>

          <div className="voucher-month-bar-controls">
            <div className="calendar-nav-group">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handlePrevPeriod}
                aria-label="Kỳ trước"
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
                className="btn btn-outline btn-sm"
                onClick={handleNextPeriod}
                aria-label="Kỳ sau"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <button
              type="button"
              id="btn-crew-this-month"
              className={`btn btn-sm ${!selectedDate && selectedYear === todayYear && selectedMonth === todayMonthIndex ? 'btn-accent' : 'btn-outline'}`}
              onClick={() => {
                setSelectedDate('')
                setSelectedYear(todayYear)
                setSelectedMonth(todayMonthIndex)
              }}
            >
              Tháng này (T{todayMonthIndex + 1})
            </button>

            <button
              type="button"
              id="btn-crew-all-months"
              className={`btn btn-sm ${selectedMonth === null && !selectedDate ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                setSelectedDate('')
                setSelectedMonth(null)
              }}
            >
              Tất cả ({allItems.length})
            </button>
          </div>
        </div>

        <div
          className="voucher-months-strip"
          role="tablist"
          aria-label={`Chọn tháng trong năm ${selectedYear}`}
        >
          {monthCountsInYear.map((count, idx) => {
            const isActive = selectedMonth === idx && !selectedDate
            const hasItems = count > 0
            return (
              <button
                key={idx}
                type="button"
                id={`btn-crew-month-${String(idx + 1).padStart(2, '0')}`}
                role="tab"
                aria-selected={isActive}
                className={`voucher-month-pill ${isActive ? 'is-active' : ''} ${hasItems ? 'has-items' : ''}`}
                onClick={() => handleSelectMonthPill(idx)}
                title={`Tháng ${idx + 1}/${selectedYear}: ${count} mục ekip`}
              >
                <span className="voucher-month-pill-label">T{idx + 1}</span>
                <span className="voucher-month-pill-count tabular-nums">
                  {hasItems ? `${count} mục` : '—'}
                </span>
              </button>
            )
          })}
        </div>

        {/* Row 2: Specific Day Selection */}
        <div className="crew-day-filter-row">
          <div className="crew-day-picker-controls">
            <span className="crew-day-filter-label">
              <Calendar size={14} />
              <span>Chọn ngày riêng:</span>
            </span>
            <input
              id="input-crew-day-picker"
              type="date"
              className="crew-date-input"
              value={selectedDate}
              onChange={(e) => handlePickSpecificDate(e.target.value)}
            />
            <button
              type="button"
              id="btn-crew-today"
              className={`btn btn-sm ${selectedDate === todayISO ? 'btn-accent' : 'btn-outline'}`}
              onClick={() => handlePickSpecificDate(todayISO)}
            >
              Hôm nay
            </button>
            {selectedDate && (
              <button
                type="button"
                id="btn-crew-clear-day"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedDate('')}
              >
                Xem tất cả ngày
              </button>
            )}
          </div>

          {dayChips.length > 0 && (
            <div
              className="crew-day-chips"
              aria-label="Các ngày có lịch ekip trong kỳ"
            >
              {dayChips.slice(0, 14).map((chip) => {
                const isSelected = selectedDate === chip.date
                return (
                  <button
                    key={chip.date}
                    type="button"
                    id={`btn-crew-day-${chip.date}`}
                    className={`crew-day-chip tabular-nums ${isSelected ? 'is-active' : ''}`}
                    onClick={() =>
                      setSelectedDate((curr) =>
                        curr === chip.date ? '' : chip.date
                      )
                    }
                    title={`${formatFullDateVN(chip.date)}: ${chip.count} mục`}
                  >
                    <span>{formatDateVN(chip.date).slice(0, 5)}</span>
                    <span className="crew-day-chip-count">{chip.count}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Search, Source & Staff Filter Bar */}
      <div className="list-controls-bar">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            id="input-search-crew"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tiêu đề, khách hàng, thành viên ekip, địa điểm, ghi chú nội bộ..."
          />
        </div>

        <div className="crew-filter-right">
          <select
            id="select-crew-member-filter"
            aria-label="Lọc theo thành viên ekip"
            className="crew-member-select"
            value={memberFilterId}
            onChange={(e) => setMemberFilterId(e.target.value)}
          >
            <option value="all">Tất cả thành viên ekip</option>
            {settings.teamMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.role ? `(${m.role})` : ''}
              </option>
            ))}
          </select>

          <div className="filter-pills" role="tablist" aria-label="Lọc nguồn">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'log', label: `Lưu riêng (${stats.logCount})` },
                { id: 'voucher', label: `Từ phiếu (${stats.voucherSessionCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                id={`btn-crew-source-${opt.id}`}
                className={`filter-pill ${sourceFilter === opt.id ? 'is-active' : ''}`}
                onClick={() => setSourceFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2-Level Timeline: Month Groups -> Individual Day Groups -> Crew Cards */}
      {monthGroups.length === 0 ? (
        <div className="table-card">
          <div className="empty-state">
            <ClipboardList size={28} style={{ opacity: 0.45 }} />
            <p>
              Chưa có thông tin ekip nội bộ nào trong{' '}
              <strong>{activePeriodLabel}</strong>
              {query.trim() || sourceFilter !== 'all' || memberFilterId !== 'all'
                ? ' khớp bộ lọc hiện tại'
                : ''}
              .
            </p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openCreateModal(selectedDate || undefined)}
              >
                <Plus size={14} />
                <span>
                  {selectedDate
                    ? `Thêm thông tin cho ngày ${formatDateVN(selectedDate)}`
                    : 'Thêm thông tin ekip mới'}
                </span>
              </button>
              {(selectedDate || selectedMonth !== null) && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSelectedDate('')
                    setSelectedMonth(null)
                  }}
                >
                  Xem tất cả các tháng
                </button>
              )}
              {(query.trim() ||
                sourceFilter !== 'all' ||
                memberFilterId !== 'all') && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setQuery('')
                    setSourceFilter('all')
                    setMemberFilterId('all')
                  }}
                >
                  Xoá bộ lọc
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="crew-month-groups">
          {monthGroups.map((monthGroup) => (
            <section
              key={monthGroup.monthKey}
              id={`crew-month-group-${monthGroup.monthKey}`}
              className="crew-month-section"
            >
              {/* Level 1: Month Header */}
              <header className="crew-month-header">
                <div className="voucher-month-group-left">
                  <CalendarDays size={16} />
                  <h2 className="voucher-month-group-title">
                    {monthGroup.label}
                  </h2>
                  <span className="voucher-month-group-count tabular-nums">
                    {monthGroup.days.length} ngày · {monthGroup.totalItems} mục
                  </span>
                </div>
                {selectedMonth === null && !selectedDate && (
                  <button
                    type="button"
                    className="btn-link-sm"
                    onClick={() => {
                      setSelectedYear(monthGroup.year)
                      setSelectedMonth(monthGroup.monthIndex)
                    }}
                  >
                    Chỉ xem tháng này →
                  </button>
                )}
              </header>

              {/* Level 2: Day Groups inside this Month */}
              <div className="crew-days-stack">
                {monthGroup.days.map((dayGroup) => (
                  <div
                    key={dayGroup.dateISO}
                    id={`crew-day-group-${dayGroup.dateISO}`}
                    className="crew-day-block"
                  >
                    <div className="crew-day-header">
                      <div className="crew-day-header-left">
                        <span className="crew-day-date-badge tabular-nums">
                          {formatDateVN(dayGroup.dateISO).slice(0, 5)}
                        </span>
                        <h3 className="crew-day-title">
                          {formatFullDateVN(dayGroup.dateISO)}
                        </h3>
                        <span className="crew-day-count tabular-nums">
                          {dayGroup.items.length} mục
                        </span>
                      </div>

                      <div className="crew-day-header-actions">
                        {selectedDate !== dayGroup.dateISO && (
                          <button
                            type="button"
                            className="btn-link-sm"
                            onClick={() =>
                              handlePickSpecificDate(dayGroup.dateISO)
                            }
                          >
                            Xem riêng ngày này
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openCreateModal(dayGroup.dateISO)}
                        >
                          <Plus size={13} />
                          <span>Thêm cho ngày này</span>
                        </button>
                      </div>
                    </div>

                    <div className="crew-cards-list">
                      {dayGroup.items.map((item) => {
                        if (item.kind === 'log') {
                          const { log } = item
                          const cat = CATEGORY_META[log.category]
                          const linkedVoucher = log.linkedVoucherId
                            ? voucherById.get(log.linkedVoucherId)
                            : undefined

                          return (
                            <article
                              key={item.id}
                              id={`crew-log-card-${log.id}`}
                              className={`crew-item-card crew-item-card--log ${log.done ? 'is-done' : ''}`}
                            >
                              <div className="crew-card-top">
                                <div className="crew-card-badges">
                                  <span className={`crew-cat-pill ${cat.className}`}>
                                    {cat.label}
                                  </span>
                                  <span className="crew-source-pill crew-source-pill--log">
                                    Lưu riêng
                                  </span>
                                  {(log.startTime || log.endTime) && (
                                    <span className="crew-meta-chip tabular-nums">
                                      <Clock size={12} />
                                      <span>
                                        {formatTimeRange(
                                          log.startTime,
                                          log.endTime
                                        )}
                                      </span>
                                    </span>
                                  )}
                                  {log.location && (
                                    <span className="crew-meta-chip">
                                      <MapPin size={12} />
                                      <span>{log.location}</span>
                                    </span>
                                  )}
                                </div>

                                <div className="crew-card-actions">
                                  <button
                                    type="button"
                                    className={`payout-status-chip ${log.done ? 'is-paid' : 'is-unpaid'}`}
                                    onClick={() =>
                                      onToggleCrewLogDone(log.id, !log.done)
                                    }
                                  >
                                    {log.done ? 'Đã xong ✓' : 'Đang chờ'}
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    title="Copy gửi Zalo ekip"
                                    onClick={() => copyDispatchZalo(item)}
                                  >
                                    <Copy size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    title="Chỉnh sửa ghi chú ekip"
                                    onClick={() => openEditModal(log)}
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  {confirmDeleteId === log.id ? (
                                    <button
                                      type="button"
                                      className="btn btn-danger-sm"
                                      onClick={() => {
                                        onDeleteCrewLog(log.id)
                                        setConfirmDeleteId(null)
                                      }}
                                    >
                                      Xoá?
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="icon-btn icon-btn--danger"
                                      title="Xoá mục ekip này"
                                      onClick={() => setConfirmDeleteId(log.id)}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <h4 className="crew-card-title">{log.title}</h4>

                              {(log.assignedMemberIds.length > 0 ||
                                log.extraCrewText) && (
                                <div className="crew-card-members">
                                  <Users size={13} />
                                  <div className="crew-member-tags">
                                    {log.assignedMemberIds.map((id) => {
                                      const m = memberById.get(id)
                                      if (!m) return null
                                      return (
                                        <span
                                          key={id}
                                          className="crew-member-tag"
                                        >
                                          {m.name}
                                          {m.role ? ` · ${m.role}` : ''}
                                        </span>
                                      )
                                    })}
                                    {log.extraCrewText && (
                                      <span className="crew-member-tag crew-member-tag--extra">
                                        {log.extraCrewText}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {log.content && (
                                <div className="crew-card-content">
                                  {log.content}
                                </div>
                              )}

                              {linkedVoucher && (
                                <div className="crew-linked-voucher">
                                  <span>Liên kết phiếu:</span>
                                  <button
                                    type="button"
                                    className="btn-link-sm"
                                    onClick={() => onEditVoucher(linkedVoucher)}
                                  >
                                    {linkedVoucher.customerName ||
                                      linkedVoucher.code}{' '}
                                    ({linkedVoucher.code}) →
                                  </button>
                                </div>
                              )}
                            </article>
                          )
                        }

                        // Voucher session internal crew card
                        const { voucher, session, sessionIndex } = item
                        const isEditingNote =
                          editingNoteVoucherId === voucher.id
                        const payouts = voucher.crewPayouts ?? []

                        return (
                          <article
                            key={item.id}
                            className="crew-item-card crew-item-card--voucher"
                          >
                            <div className="crew-card-top">
                              <div className="crew-card-badges">
                                <span className="crew-source-pill crew-source-pill--voucher">
                                  Từ phiếu chụp
                                </span>
                                <span className="crew-meta-chip tabular-nums">
                                  <Clock size={12} />
                                  <span>
                                    {formatTimeRange(
                                      session.startTime,
                                      session.endTime
                                    )}
                                  </span>
                                </span>
                                {session.location && (
                                  <span className="crew-meta-chip">
                                    <MapPin size={12} />
                                    <span>{session.location}</span>
                                  </span>
                                )}
                              </div>

                              <div className="crew-card-actions">
                                <button
                                  type="button"
                                  className="btn btn-soft btn-sm"
                                  title="Tạo bản lưu riêng trong Ekip nội bộ từ buổi chụp này"
                                  onClick={() =>
                                    openSaveFromVoucherSession(voucher, session)
                                  }
                                >
                                  <BookmarkPlus size={13} />
                                  <span>Lưu riêng</span>
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Copy lệnh điều phối gửi Zalo"
                                  onClick={() => copyDispatchZalo(item)}
                                >
                                  <Copy size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Mở phiếu khách hàng"
                                  onClick={() => onEditVoucher(voucher)}
                                >
                                  <ExternalLink size={14} />
                                </button>
                              </div>
                            </div>

                            <div className="crew-voucher-title-row">
                              <button
                                type="button"
                                className="code-link crew-card-title-btn"
                                onClick={() => onEditVoucher(voucher)}
                              >
                                {voucher.customerName || voucher.code} ·{' '}
                                {session.title || `Buổi ${sessionIndex + 1}`}
                              </button>
                              <span className="crew-voucher-code tabular-nums">
                                {voucher.code}
                                {voucher.customerPhone
                                  ? ` · ${voucher.customerPhone}`
                                  : ''}
                              </span>
                            </div>

                            {/* Interactive Ekip Assignment Chips */}
                            {settings.teamMembers.length > 0 && (
                              <div className="crew-inline-assign">
                                <span className="crew-inline-label">
                                  <Users size={12} />
                                  <span>Phân công ekip:</span>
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
                                          handleToggleVoucherSessionMember(
                                            voucher,
                                            session.id,
                                            member.id
                                          )
                                        }
                                      >
                                        <span>{member.name}</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Internal Note (Inline editable!) */}
                            <div className="crew-internal-note-area">
                              {isEditingNote ? (
                                <div className="crew-inline-note-editor">
                                  <textarea
                                    rows={2}
                                    value={editingNoteText}
                                    onChange={(e) =>
                                      setEditingNoteText(e.target.value)
                                    }
                                    placeholder="Nhập ghi chú nội bộ cho ekip..."
                                  />
                                  <div className="crew-inline-note-btns">
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() => {
                                        onUpdateVoucherInternalNote(
                                          voucher.id,
                                          editingNoteText
                                        )
                                        setEditingNoteVoucherId(null)
                                      }}
                                    >
                                      <Check size={13} />
                                      <span>Lưu ghi chú</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-sm"
                                      onClick={() =>
                                        setEditingNoteVoucherId(null)
                                      }
                                    >
                                      Huỷ
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="crew-inline-note-display">
                                  <div className="crew-inline-note-text">
                                    <strong>Ghi chú nội bộ:</strong>{' '}
                                    {voucher.internalNote.trim() ? (
                                      <span>{voucher.internalNote.trim()}</span>
                                    ) : (
                                      <span className="crew-note-empty">
                                        Chưa có ghi chú nội bộ
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    className="btn-link-sm"
                                    onClick={() => {
                                      setEditingNoteVoucherId(voucher.id)
                                      setEditingNoteText(voucher.internalNote)
                                    }}
                                  >
                                    Sửa ghi chú
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Payout summary strip if logged */}
                            {payouts.length > 0 && (
                              <div className="crew-payout-strip">
                                <span className="crew-payout-strip-label">
                                  Chấm công show:
                                </span>
                                <div className="crew-payout-pills">
                                  {payouts.map((p) => (
                                    <span
                                      key={p.id}
                                      className={`crew-payout-pill tabular-nums ${p.paid ? 'is-paid' : ''}`}
                                    >
                                      {p.memberName}:{' '}
                                      {formatVND((p.fee || 0) + (p.bonus || 0))}
                                      {p.paid ? ' ✓' : ''}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </article>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Add / Edit Internal Crew Log Modal */}
      {modalMode && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="crew-log-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalMode(null)
          }}
        >
          <div className="modal-card staff-modal-card">
            <header className="modal-header">
              <div className="modal-title-group">
                <div className="modal-icon-badge">
                  <ClipboardList size={18} />
                </div>
                <div>
                  <h2 id="crew-log-modal-title" className="modal-title">
                    {modalMode === 'create'
                      ? 'Lưu thông tin Ekip nội bộ mới'
                      : 'Chỉnh sửa thông tin Ekip nội bộ'}
                  </h2>
                  <p className="modal-subtitle">
                    Lưu tách biệt với phiếu khách hàng, tự động sắp xếp theo tháng &amp; ngày riêng và đồng bộ qua Cloud.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalMode(null)}
                aria-label="Đóng"
              >
                <X size={16} />
              </button>
            </header>

            <div className="modal-body">
              <div className="staff-modal-grid">
                <div className="form-grid-2">
                  <label className="field">
                    <span>Tiêu đề công việc / Nội dung *</span>
                    <input
                      id="input-crew-log-title"
                      type="text"
                      value={draft.title}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="VD: Phân công máy show Minh & Lan, Trả file gốc..."
                    />
                  </label>
                  <label className="field">
                    <span>Hạng mục</span>
                    <select
                      id="select-crew-log-category"
                      value={draft.category}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          category: e.target.value as InternalCrewCategory,
                        }))
                      }
                    >
                      {(
                        Object.keys(CATEGORY_META) as InternalCrewCategory[]
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="form-grid-3">
                  <label className="field">
                    <span>Ngày *</span>
                    <input
                      id="input-crew-log-date"
                      type="date"
                      value={draft.date}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, date: e.target.value }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Giờ bắt đầu</span>
                    <input
                      id="input-crew-log-start"
                      type="time"
                      value={draft.startTime}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, startTime: e.target.value }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Giờ kết thúc</span>
                    <input
                      id="input-crew-log-end"
                      type="time"
                      value={draft.endTime}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, endTime: e.target.value }))
                      }
                    />
                  </label>
                </div>

                <div className="form-grid-2">
                  <label className="field">
                    <span>Địa điểm</span>
                    <input
                      id="input-crew-log-location"
                      type="text"
                      value={draft.location}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, location: e.target.value }))
                      }
                      placeholder="VD: Hải An, Studio, Nhà Gái..."
                    />
                  </label>
                  <label className="field">
                    <span>Gắn với phiếu chụp (tuỳ chọn)</span>
                    <select
                      id="select-crew-log-voucher"
                      value={draft.linkedVoucherId || ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          linkedVoucherId: e.target.value || undefined,
                        }))
                      }
                    >
                      <option value="">-- Lưu độc lập (không gắn phiếu) --</option>
                      {vouchers
                        .filter((v) => v.status !== 'cancelled')
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.customerName || v.code} ({v.code})
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                {settings.teamMembers.length > 0 && (
                  <div className="field">
                    <span>Chọn thành viên ekip tham gia</span>
                    <div className="team-chip-list">
                      {settings.teamMembers.map((member) => {
                        const selected = draft.assignedMemberIds.includes(
                          member.id
                        )
                        return (
                          <button
                            key={member.id}
                            type="button"
                            className={`team-chip ${selected ? 'is-selected' : ''}`}
                            onClick={() => toggleDraftMember(member.id)}
                          >
                            <span className="team-chip-name">
                              {member.name}
                            </span>
                            {member.role && (
                              <span className="team-chip-role">
                                {member.role}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <label className="field">
                  <span>CTV ngoài / Nhân sự bổ sung (nếu có)</span>
                  <input
                    id="input-crew-log-extra"
                    type="text"
                    value={draft.extraCrewText}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, extraCrewText: e.target.value }))
                    }
                    placeholder="VD: Thợ phụ Nam (0912...), Makeup Lan..."
                  />
                </label>

                <label className="field">
                  <span>Chi tiết nội dung ekip nội bộ</span>
                  <textarea
                    id="input-crew-log-content"
                    rows={4}
                    value={draft.content}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, content: e.target.value }))
                    }
                    placeholder="Ghi rõ giờ tập trung, thiết bị mang theo, phân công góc máy, lưu ý hậu kỳ..."
                  />
                </label>

                <label className="staff-qr-checkbox">
                  <input
                    type="checkbox"
                    checked={draft.done}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, done: e.target.checked }))
                    }
                  />
                  <span>Đánh dấu đã hoàn thành</span>
                </label>
              </div>
            </div>

            <footer className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setModalMode(null)}
              >
                Huỷ
              </button>
              <button
                type="button"
                id="btn-save-crew-log"
                className="btn btn-primary"
                onClick={handleSaveDraft}
              >
                <CheckCircle2 size={15} />
                <span>
                  {modalMode === 'create' ? 'Lưu thông tin ekip' : 'Lưu thay đổi'}
                </span>
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}
