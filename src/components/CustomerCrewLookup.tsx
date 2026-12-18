import { useMemo, useState } from 'react'
import {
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

  const matches = useMemo(() => {
    const cleanQ = normalizeSearch(query)
    if (!cleanQ) return activeVouchers
    return activeVouchers.filter((v) => {
      const sessionHay = (v.sessions ?? [])
        .map((s) => {
          const crewNames = (s.assignedMemberIds ?? [])
            .map((id) => memberById.get(id)?.name || '')
            .join(' ')
          return `${s.title} ${s.location} ${s.date} ${crewNames}`
        })
        .join(' ')
      const haystack = normalizeSearch(
        `${v.customerName} ${v.customerPhone} ${v.code} ${v.internalNote} ${sessionHay}`
      )
      return haystack.includes(cleanQ)
    })
  }, [activeVouchers, query, memberById])

  // Auto-select single match when searching; otherwise use clicked voucher
  const activeVoucher = useMemo(() => {
    if (selectedVoucherId) {
      const found = matches.find((v) => v.id === selectedVoucherId)
      if (found) return found
    }
    if (query.trim() && matches.length === 1) {
      return matches[0]
    }
    if (variant === 'modal' && matches.length > 0) {
      return matches[0]
    }
    return null
  }, [matches, selectedVoucherId, query, variant])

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
                Gõ tên khách, SĐT, địa điểm hoặc bấm chọn nhanh để xem lịch chụp, phân công ekip &amp; ghi chú nội bộ (ẩn hoàn toàn bảng giá &amp; nội dung dịch vụ).
              </p>
            </div>
          </div>
          <span className="crew-lookup-privacy-pill" title="Không hiển thị bảng giá hay nội dung dịch vụ của khách">
            <ShieldCheck size={13} />
            <span>Chỉ thông tin nội bộ Ekip</span>
          </span>
        </div>
      )}

      {/* Search Input */}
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
            placeholder="Nhập tên khách, số điện thoại, địa điểm hoặc mã phiếu (VD: Minh, 0968, Hải An)..."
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
      </div>

      {/* Quick Customer Chips / Search Results */}
      {matches.length === 0 ? (
        <div className="crew-lookup-empty">
          Không tìm thấy khách hàng nào khớp “{query}”.
        </div>
      ) : (
        <div className="crew-lookup-chips-wrap">
          <span className="crew-lookup-chips-label">
            {query.trim()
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
                      variant === 'inline' && curr === v.id && !query.trim()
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

              return (
                <div key={session.id} className="crew-lookup-session-card">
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
                Hiển thị riêng lịch chụp, địa điểm, phân công ekip &amp; ghi chú nội bộ (ẩn bảng giá và nội dung dịch vụ).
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
