import { useMemo, useState } from 'react'
import {
  Calendar,
  CalendarCheck2,
  Check,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import type {
  InternalCrewCategory,
  InternalCrewLog,
  StudioSettings,
  TeamMember,
  Voucher,
} from '../types/studio'
import {
  formatDateVN,
  formatFullDateVN,
  formatTimeRange,
  getTodayISO,
  STATUS_META,
} from '../utils/format'
import { stripVietnameseAccents } from '../utils/staffPayroll'

interface CustomerCrewLookupProps {
  vouchers: Voucher[]
  crewLogs: InternalCrewLog[]
  settings: StudioSettings
  variant: 'inline' | 'modal'
  onClose?: () => void
  onEditVoucher: (voucher: Voucher) => void
  onOpenCalendarSync: (voucher: Voucher) => void
  onUpdateVoucherInternalNote: (voucherId: string, internalNote: string) => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

const CREW_CATEGORY_LABEL: Record<InternalCrewCategory, string> = {
  show: 'Show chụp',
  postprod: 'Hậu kỳ / Trả ảnh',
  equipment: 'Thiết bị',
  meeting: 'Họp ekip',
  note: 'Ghi chú chung',
}

function normalizeSearch(value: string): string {
  return stripVietnameseAccents(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function buildDateSearchTokens(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || ''
  const [yyyy, mm, dd] = isoDate.split('-')
  const dNum = String(Number(dd))
  const mNum = String(Number(mm))
  const yy = yyyy.slice(2)
  return [
    isoDate,
    `${dd}/${mm}/${yyyy}`,
    `${dNum}/${mNum}/${yyyy}`,
    `${dd}/${mm}/${yy}`,
    `${dNum}/${mNum}/${yy}`,
    `${dd}/${mm}`,
    `${dNum}/${mNum}`,
    `${dd}-${mm}-${yyyy}`,
    `${dNum}-${mNum}-${yyyy}`,
    `${dd}-${mm}`,
    `${dNum}-${mNum}`,
    `${dd}.${mm}.${yyyy}`,
    `${dNum}.${mNum}.${yyyy}`,
    `${dd}.${mm}`,
    `${dNum}.${mNum}`,
    `${mm}/${yyyy}`,
    `${mNum}/${yyyy}`,
    `thang ${mNum}`,
    `t${mNum}`,
    formatFullDateVN(isoDate),
  ].join(' ')
}

function getEarliestSessionDate(voucher: Voucher): string {
  const dated = (voucher.sessions ?? [])
    .map((s) => s.date)
    .filter(Boolean)
    .sort()
  return dated[0] || voucher.issueDate || getTodayISO()
}

function getSortedSessions(voucher: Voucher) {
  return (voucher.sessions ?? []).slice().sort((a, b) => {
    return (
      (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99') ||
      (a.startTime || '99:99').localeCompare(b.startTime || '99:99')
    )
  })
}

function voucherMatchesMember(
  voucher: Voucher,
  member: TeamMember,
  linkedLogs: InternalCrewLog[]
): boolean {
  const memberNameNorm = normalizeSearch(member.name)
  const inSessions = (voucher.sessions ?? []).some((s) =>
    (s.assignedMemberIds ?? []).includes(member.id)
  )
  if (inSessions) return true

  const inPayouts = (voucher.crewPayouts ?? []).some((p) => {
    if (p.memberId && p.memberId === member.id) return true
    if (!p.memberId && memberNameNorm) {
      return normalizeSearch(p.memberName) === memberNameNorm
    }
    return false
  })
  if (inPayouts) return true

  return linkedLogs.some((log) => log.assignedMemberIds.includes(member.id))
}

export function CustomerCrewLookup({
  vouchers,
  crewLogs,
  settings,
  variant,
  onClose,
  onEditVoucher,
  onOpenCalendarSync,
  onUpdateVoucherInternalNote,
  onNotify,
}: CustomerCrewLookupProps) {
  const todayISO = getTodayISO()
  const [query, setQuery] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [memberFilterId, setMemberFilterId] = useState('all')
  const [selectedVoucherId, setSelectedVoucherId] = useState<string>('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editingNoteText, setEditingNoteText] = useState('')

  const memberById = useMemo(
    () => new Map(settings.teamMembers.map((m) => [m.id, m])),
    [settings.teamMembers]
  )

  const activeVouchers = useMemo(() => {
    return vouchers
      .filter((v) => v.status !== 'cancelled')
      .slice()
      .sort((a, b) => {
        const dateA = getEarliestSessionDate(a)
        const dateB = getEarliestSessionDate(b)
        const aUpcoming = dateA >= todayISO ? 0 : 1
        const bUpcoming = dateB >= todayISO ? 0 : 1
        if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming
        return aUpcoming === 0
          ? dateA.localeCompare(dateB)
          : dateB.localeCompare(dateA)
      })
  }, [vouchers, todayISO])

  // Map linked standalone crew logs per voucher ID for complete photographer/note search
  const crewLogsByVoucherId = useMemo(() => {
    const map = new Map<string, InternalCrewLog[]>()
    for (const log of crewLogs) {
      if (!log.linkedVoucherId) continue
      const list = map.get(log.linkedVoucherId) ?? []
      list.push(log)
      map.set(log.linkedVoucherId, list)
    }
    return map
  }, [crewLogs])

  const hasAnyFilter = Boolean(
    query.trim() || dateFilter || memberFilterId !== 'all'
  )

  const matches = useMemo(() => {
    const cleanQ = normalizeSearch(query)
    const tokens = cleanQ ? cleanQ.split(' ').filter(Boolean) : []
    const filterMember =
      memberFilterId !== 'all' ? memberById.get(memberFilterId) : undefined

    return activeVouchers.filter((v) => {
      const linkedLogs = crewLogsByVoucherId.get(v.id) ?? []

      // 1. Exact Event Date Filter (matches any session date, or issueDate if undated)
      if (dateFilter) {
        const datedSessions = (v.sessions ?? []).filter((s) => Boolean(s.date))
        const matchesSessionDate =
          datedSessions.length > 0
            ? datedSessions.some((s) => s.date === dateFilter)
            : v.issueDate === dateFilter
        const matchesLinkedLogDate = linkedLogs.some(
          (log) => log.date === dateFilter
        )
        if (!matchesSessionDate && !matchesLinkedLogDate) return false
      }

      // 2. Photographer / Crew Member Filter
      if (filterMember && !voucherMatchesMember(v, filterMember, linkedLogs)) {
        return false
      }

      // 3. Multi-token accent-insensitive text search (customer, phone, code, date, photographer/crew, location, internal note)
      if (tokens.length === 0) return true

      const sessionHay = (v.sessions ?? [])
        .map((s) => {
          const crewText = (s.assignedMemberIds ?? [])
            .map((id) => {
              const m = memberById.get(id)
              return m ? `${m.name} ${m.role} ${m.phone || ''}` : ''
            })
            .join(' ')
          return `${s.title} ${s.location} ${buildDateSearchTokens(s.date)} ${crewText} ${s.extraAttendeeEmails || ''}`
        })
        .join(' ')

      const payoutCrewHay = (v.crewPayouts ?? [])
        .map((p) => `${p.memberName} ${p.role}`)
        .join(' ')

      const linkedLogsHay = linkedLogs
        .map((log) => {
          const logCrew = log.assignedMemberIds
            .map((id) => {
              const m = memberById.get(id)
              return m ? `${m.name} ${m.role}` : ''
            })
            .join(' ')
          return `${log.title} ${log.location} ${buildDateSearchTokens(log.date)} ${logCrew} ${log.extraCrewText} ${log.content}`
        })
        .join(' ')

      const haystack = normalizeSearch(
        `${v.customerName} ${v.customerPhone} ${v.code} ${buildDateSearchTokens(v.issueDate)} ${v.internalNote} ${sessionHay} ${payoutCrewHay} ${linkedLogsHay}`
      )

      return tokens.every((tok) => {
        if (/^\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{0,4})?$/.test(tok)) {
          const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          return new RegExp(`(?:^|[^\\d])${escaped}`).test(haystack)
        }
        return haystack.includes(tok)
      })
    })
  }, [
    activeVouchers,
    query,
    dateFilter,
    memberFilterId,
    memberById,
    crewLogsByVoucherId,
  ])

  // Auto-select single match or first match when filtering by date / photographer / modal
  const activeVoucher = useMemo(() => {
    if (selectedVoucherId) {
      const found = matches.find((v) => v.id === selectedVoucherId)
      if (found) return found
    }
    if (query.trim() && matches.length === 1) {
      return matches[0]
    }
    if ((dateFilter || memberFilterId !== 'all') && matches.length > 0) {
      return matches[0]
    }
    if (variant === 'modal' && matches.length > 0) {
      return matches[0]
    }
    return null
  }, [matches, selectedVoucherId, query, dateFilter, memberFilterId, variant])

  // Standalone internal crew logs associated with the active customer/voucher
  const relatedCrewLogs = useMemo(() => {
    if (!activeVoucher) return []
    const normCustomer = normalizeSearch(activeVoucher.customerName)
    const normCode = normalizeSearch(activeVoucher.code)

    return crewLogs
      .filter((log) => {
        if (log.linkedVoucherId === activeVoucher.id) return true
        const hay = normalizeSearch(`${log.title} ${log.content}`)
        if (normCode && hay.includes(normCode)) return true
        if (normCustomer && normCustomer.length >= 3 && hay.includes(normCustomer)) {
          return true
        }
        return false
      })
      .slice()
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.startTime || '99:99').localeCompare(b.startTime || '99:99')
      )
  }, [activeVoucher, crewLogs])

  const copyPhone = (phone: string) => {
    if (!phone.trim()) return
    navigator.clipboard?.writeText(phone.trim()).then(
      () => onNotify(`Đã sao chép SĐT khách: ${phone.trim()}`, 'info'),
      () => onNotify('Không thể sao chép số điện thoại', 'error')
    )
  }

  /**
   * Builds a strictly internal-only crew dispatch summary for Zalo.
   * NEVER includes customer pricing, deposits, voucher.items, or voucher.serviceDetails.
   */
  const handleCopyInternalBrief = (voucher: Voucher) => {
    const sortedSessions = getSortedSessions(voucher)
    const lines: string[] = [
      `[THÔNG TIN NỘI BỘ EKIP — ${(settings.studioName || 'KANGPHOTOS').toUpperCase()}]`,
      `Khách hàng: ${voucher.customerName || voucher.code}${voucher.customerPhone ? ` · SĐT: ${voucher.customerPhone}` : ''}`,
      `Mã phiếu: ${voucher.code}`,
      '',
    ]

    if (sortedSessions.length > 0) {
      lines.push('LỊCH CHỤP & PHÂN CÔNG EKIP:')
      sortedSessions.forEach((s, idx) => {
        const crewList = (s.assignedMemberIds ?? [])
          .map((id) => {
            const m = memberById.get(id)
            if (!m) return ''
            return `${m.name}${m.role ? ` (${m.role})` : ''}${m.phone ? ` - ${m.phone}` : ''}`
          })
          .filter(Boolean)
        lines.push(
          `${idx + 1}. ${s.title || `Buổi ${idx + 1}`} — ${formatFullDateVN(s.date)} | ${formatTimeRange(s.startTime, s.endTime)}`
        )
        if (s.location.trim()) {
          lines.push(`   Địa điểm: ${s.location.trim()}`)
        }
        if (crewList.length > 0) {
          lines.push(`   Ekip: ${crewList.join(', ')}`)
        }
      })
    }

    if (voucher.internalNote.trim()) {
      lines.push('', `GHI CHÚ NỘI BỘ STUDIO:`, voucher.internalNote.trim())
    }

    if (relatedCrewLogs.length > 0) {
      lines.push('', 'GHI CHÚ EKIP LƯU RIÊNG:')
      for (const log of relatedCrewLogs) {
        lines.push(
          `• [${CREW_CATEGORY_LABEL[log.category]}] ${formatDateVN(log.date)}${log.startTime ? ` ${formatTimeRange(log.startTime, log.endTime)}` : ''} — ${log.title}`
        )
        if (log.content.trim()) {
          lines.push(`  ${log.content.trim()}`)
        }
      }
    }

    navigator.clipboard?.writeText(lines.join('\n')).then(
      () =>
        onNotify(
          `Đã copy thông tin nội bộ của khách ${voucher.customerName || voucher.code} để gửi Ekip!`
        ),
      () => onNotify('Không thể copy vào clipboard', 'error')
    )
  }

  const clearAllFilters = () => {
    setQuery('')
    setDateFilter('')
    setMemberFilterId('all')
    setSelectedVoucherId('')
    setEditingNoteId(null)
  }

  const content = (
    <div
      className={`crew-lookup-box ${variant === 'modal' ? 'crew-lookup-box--modal' : ''}`}
    >
      {/* Header (Inline Mode) */}
      {variant === 'inline' && (
        <div className="crew-lookup-header">
          <div className="crew-lookup-title-row">
            <div className="crew-lookup-icon">
              <Search size={16} />
            </div>
            <div>
              <h2 className="crew-lookup-title">
                Tra cứu nhanh khách — Thông tin nội bộ cho Ekip
              </h2>
              <p className="crew-lookup-sub">
                Tìm theo tên khách, SĐT, <strong>ngày tổ chức</strong> (VD: 20/12), <strong>người chụp / ekip</strong> hoặc địa điểm — ẩn hoàn toàn bảng giá &amp; nội dung dịch vụ.
              </p>
            </div>
          </div>
          <span
            className="crew-lookup-privacy-pill"
            title="Không hiển thị bảng giá hay nội dung dịch vụ của khách"
          >
            <ShieldCheck size={13} />
            <span>Chỉ thông tin nội bộ Ekip</span>
          </span>
        </div>
      )}

      {/* Search Input + Quick Event Date & Photographer Filters */}
      <div className="crew-lookup-search-row">
        <div className="crew-lookup-input-wrap">
          <Search size={16} />
          <input
            id={
              variant === 'modal'
                ? 'input-crew-lookup-modal'
                : 'input-crew-lookup-inline'
            }
            type="text"
            autoFocus={variant === 'modal'}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setEditingNoteId(null)
            }}
            placeholder="Tìm theo tên khách, SĐT, ngày tổ chức (20/12), người chụp, địa điểm..."
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Xoá từ khoá tìm kiếm"
              onClick={() => {
                setQuery('')
                setSelectedVoucherId('')
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="crew-lookup-filters">
          <label
            className="crew-lookup-filter-field"
            title="Lọc nhanh theo ngày tổ chức / ngày chụp"
          >
            <Calendar size={14} />
            <input
              id={
                variant === 'modal'
                  ? 'input-crew-lookup-date-modal'
                  : 'input-crew-lookup-date'
              }
              type="date"
              aria-label="Lọc theo ngày tổ chức"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value)
                setSelectedVoucherId('')
                setEditingNoteId(null)
              }}
            />
          </label>

          <label
            className="crew-lookup-filter-field"
            title="Lọc nhanh theo người chụp / thành viên ekip"
          >
            <Users size={14} />
            <select
              id={
                variant === 'modal'
                  ? 'select-crew-lookup-member-modal'
                  : 'select-crew-lookup-member'
              }
              aria-label="Lọc theo người chụp"
              value={memberFilterId}
              onChange={(e) => {
                setMemberFilterId(e.target.value)
                setSelectedVoucherId('')
                setEditingNoteId(null)
              }}
            >
              <option value="all">Tất cả người chụp</option>
              {settings.teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.role ? ` (${m.role})` : ''}
                </option>
              ))}
            </select>
          </label>

          {hasAnyFilter && (
            <button
              type="button"
              id={
                variant === 'modal'
                  ? 'btn-crew-lookup-reset-modal'
                  : 'btn-crew-lookup-reset'
              }
              className="btn btn-ghost btn-sm"
              onClick={clearAllFilters}
            >
              Xoá lọc
            </button>
          )}
        </div>
      </div>

      {/* Quick Customer Chips / Search Results */}
      {matches.length === 0 ? (
        <div className="crew-lookup-empty">
          Không tìm thấy lịch / khách hàng nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="crew-lookup-chips-wrap">
          <span className="crew-lookup-chips-label">
            {hasAnyFilter
              ? `Tìm thấy ${matches.length} khách:`
              : 'Chọn nhanh khách:'}
          </span>
          <div className="crew-lookup-chips" role="listbox">
            {matches.slice(0, variant === 'modal' ? 12 : 8).map((v) => {
              const isSelected = activeVoucher?.id === v.id
              const firstDate = getEarliestSessionDate(v)
              return (
                <button
                  key={v.id}
                  type="button"
                  id={`crew-lookup-chip-${v.id}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`crew-lookup-chip ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    setSelectedVoucherId((curr) =>
                      variant === 'inline' && curr === v.id && !hasAnyFilter
                        ? ''
                        : v.id
                    )
                    setEditingNoteId(null)
                  }}
                >
                  <span className="crew-lookup-chip-name">
                    {v.customerName || v.code}
                  </span>
                  <span className="crew-lookup-chip-date tabular-nums">
                    {formatDateVN(firstDate).slice(0, 5)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Selected Customer's Internal Crew Brief Card */}
      {activeVoucher && (
        <div id="crew-lookup-detail" className="crew-lookup-detail">
          <div className="crew-lookup-detail-head">
            <div>
              <div className="crew-lookup-detail-name-row">
                <h3 id="crew-lookup-customer-name">
                  {activeVoucher.customerName || activeVoucher.code}
                </h3>
                <span
                  className={`status-badge ${STATUS_META[activeVoucher.status].badgeClass}`}
                >
                  {STATUS_META[activeVoucher.status].label}
                </span>
                <span className="crew-lookup-code tabular-nums">
                  {activeVoucher.code}
                </span>
              </div>

              <div className="crew-lookup-detail-contact">
                {activeVoucher.customerPhone ? (
                  <>
                    <a
                      href={`tel:${activeVoucher.customerPhone}`}
                      className="crew-lookup-phone-link tabular-nums"
                    >
                      <Phone size={13} />
                      <span>{activeVoucher.customerPhone}</span>
                    </a>
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => copyPhone(activeVoucher.customerPhone)}
                    >
                      Copy SĐT
                    </button>
                  </>
                ) : (
                  <span className="crew-note-empty">Chưa có SĐT khách</span>
                )}
              </div>
            </div>

            <div className="crew-lookup-detail-actions">
              <button
                type="button"
                id="btn-crew-lookup-copy"
                className="btn btn-primary btn-sm"
                onClick={() => handleCopyInternalBrief(activeVoucher)}
              >
                <Copy size={14} />
                <span>Copy gửi Ekip (Zalo)</span>
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  onClose?.()
                  onOpenCalendarSync(activeVoucher)
                }}
              >
                <CalendarCheck2 size={14} />
                <span>Google Lịch</span>
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  onClose?.()
                  onEditVoucher(activeVoucher)
                }}
              >
                <ExternalLink size={14} />
                <span>Mở phiếu</span>
              </button>
            </div>
          </div>

          {/* Sessions & Assigned Crew (chronological, NO pricing / NO serviceDetails) */}
          <div className="crew-lookup-sessions">
            {getSortedSessions(activeVoucher).map((session, idx) => {
              const assignedMembers = (session.assignedMemberIds ?? [])
                .map((id) => memberById.get(id))
                .filter((m): m is NonNullable<typeof m> => Boolean(m))
              const mapsUrl = session.location.trim()
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(session.location.trim())}`
                : null

              const isMatchedDate = Boolean(
                dateFilter && session.date === dateFilter
              )

              return (
                <div
                  key={session.id}
                  className={`crew-lookup-session-card ${isMatchedDate ? 'is-matched-date' : ''}`}
                >
                  <div className="crew-lookup-session-top">
                    <div className="crew-lookup-session-title">
                      <span className="sub-card-badge">Buổi {idx + 1}</span>
                      <strong>{session.title || `Buổi ${idx + 1}`}</strong>
                    </div>
                    <div className="crew-lookup-session-time tabular-nums">
                      <Clock size={13} />
                      <span>
                        {formatFullDateVN(session.date)} ·{' '}
                        <strong>
                          {formatTimeRange(session.startTime, session.endTime)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {session.location.trim() && (
                    <div className="crew-lookup-session-loc">
                      <MapPin size={13} />
                      <span>{session.location.trim()}</span>
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-link-sm"
                        >
                          Mở bản đồ ↗
                        </a>
                      )}
                    </div>
                  )}

                  <div className="crew-lookup-session-crew">
                    <span className="crew-inline-label">
                      <Users size={12} />
                      <span>Ekip phụ trách:</span>
                    </span>
                    {assignedMembers.length === 0 &&
                    !session.extraAttendeeEmails?.trim() ? (
                      <span className="crew-note-empty">
                        Chưa phân công ekip cho buổi này
                      </span>
                    ) : (
                      <div className="crew-member-tags">
                        {assignedMembers.map((m) => (
                          <span key={m.id} className="crew-member-tag">
                            <strong>{m.name}</strong>
                            {m.role ? ` · ${m.role}` : ''}
                            {m.phone ? (
                              <>
                                {' '}
                                ·{' '}
                                <a
                                  href={`tel:${m.phone}`}
                                  className="crew-member-phone-link tabular-nums"
                                >
                                  {m.phone}
                                </a>
                              </>
                            ) : null}
                          </span>
                        ))}
                        {session.extraAttendeeEmails?.trim() && (
                          <span className="crew-member-tag crew-member-tag--extra">
                            {session.extraAttendeeEmails.trim()}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Studio Internal Note (Inline Editable) */}
          <div className="crew-internal-note-area">
            {editingNoteId === activeVoucher.id ? (
              <div className="crew-inline-note-editor">
                <textarea
                  rows={3}
                  value={editingNoteText}
                  onChange={(e) => setEditingNoteText(e.target.value)}
                  placeholder="Nhập ghi chú nội bộ cho ekip (lưu ý hậu trường, thiết bị, yêu cầu đặc biệt)..."
                />
                <div className="crew-inline-note-btns">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onUpdateVoucherInternalNote(
                        activeVoucher.id,
                        editingNoteText
                      )
                      setEditingNoteId(null)
                    }}
                  >
                    <Check size={13} />
                    <span>Lưu ghi chú nội bộ</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setEditingNoteId(null)}
                  >
                    Huỷ
                  </button>
                </div>
              </div>
            ) : (
              <div className="crew-inline-note-display">
                <div className="crew-inline-note-text">
                  <strong>Ghi chú nội bộ Studio:</strong>{' '}
                  {activeVoucher.internalNote.trim() ? (
                    <span>{activeVoucher.internalNote.trim()}</span>
                  ) : (
                    <span className="crew-note-empty">
                      Chưa có ghi chú nội bộ cho show này
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-link-sm"
                  onClick={() => {
                    setEditingNoteId(activeVoucher.id)
                    setEditingNoteText(activeVoucher.internalNote)
                  }}
                >
                  <Edit3 size={12} style={{ marginRight: 3, verticalAlign: -1 }} />
                  Sửa nhanh
                </button>
              </div>
            )}
          </div>

          {/* Related Standalone Internal Crew Logs */}
          {relatedCrewLogs.length > 0 && (
            <div className="crew-lookup-related-logs">
              <div className="crew-lookup-related-head">
                <ClipboardList size={14} />
                <span>
                  Ghi chú Ekip lưu riêng liên quan ({relatedCrewLogs.length})
                </span>
              </div>
              <div className="crew-lookup-related-list">
                {relatedCrewLogs.map((log) => (
                  <div key={log.id} className="crew-lookup-related-item">
                    <div className="crew-lookup-related-top">
                      <span className="crew-source-pill crew-source-pill--log">
                        {CREW_CATEGORY_LABEL[log.category]}
                      </span>
                      <strong>{log.title}</strong>
                      <span className="crew-voucher-code tabular-nums">
                        {formatDateVN(log.date)}
                        {log.startTime
                          ? ` · ${formatTimeRange(log.startTime, log.endTime)}`
                          : ''}
                      </span>
                    </div>
                    {log.content && (
                      <div className="crew-lookup-related-content">
                        {log.content}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )

  if (variant === 'inline') {
    return content
  }

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crew-lookup-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="modal-card crew-lookup-modal-card">
        <header className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <Search size={18} />
            </div>
            <div>
              <h2 id="crew-lookup-modal-title" className="modal-title">
                Tra cứu nhanh khách — Thông tin nội bộ cho Ekip
              </h2>
              <p className="modal-subtitle">
                Tìm theo tên khách, SĐT, ngày tổ chức hoặc người chụp — hiển thị lịch chụp, địa điểm, phân công ekip &amp; ghi chú nội bộ (ẩn bảng giá và nội dung dịch vụ).
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ tra cứu"
          >
            <X size={16} />
          </button>
        </header>
        <div className="modal-body">{content}</div>
      </div>
    </div>
  )
}
