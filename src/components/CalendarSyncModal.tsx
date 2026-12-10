import { useState } from 'react'
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  Mail,
  RefreshCw,
  Send,
  Settings,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import type {
  AttendeeRsvpStatus,
  ShootSession,
  StudioSettings,
  Voucher,
} from '../types/studio'
import { formatFullDateVN, formatTimeRange } from '../utils/format'
import {
  buildGmailComposeUrl,
  buildGoogleCalendarTemplateUrl,
  downloadVoucherIcs,
  getAllVoucherAttendees,
  getAttendeeRsvpForEmail,
  getSessionAttendees,
  hasActiveGoogleSession,
  isSessionCalendarDirty,
  refreshVoucherRsvpStatuses,
  resolveSessionGoogleColor,
  RSVP_META,
  sendGmailScheduleInvites,
  syncVoucherToGoogleCalendar,
} from '../utils/googleCalendar'

interface CalendarSyncModalProps {
  voucher: Voucher
  settings: StudioSettings
  onClose: () => void
  onUpdateSessions: (updatedSessions: ShootSession[]) => void
  onOpenSettings: () => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

function RsvpStatusIcon({ status }: { status: AttendeeRsvpStatus }) {
  if (status === 'accepted') return <CheckCircle2 size={12} />
  if (status === 'declined') return <XCircle size={12} />
  if (status === 'tentative') return <HelpCircle size={12} />
  return <Clock size={12} />
}

export function CalendarSyncModal({
  voucher,
  settings,
  onClose,
  onUpdateSessions,
  onOpenSettings,
  onNotify,
}: CalendarSyncModalProps) {
  const [isSyncing, setIsSyncing] = useState(false)
  const [isRefreshingRsvp, setIsRefreshingRsvp] = useState(false)
  const [sendingGmailKey, setSendingGmailKey] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)

  const hasClientId = Boolean(settings.googleCalendar.clientId.trim())
  const isGoogleConnected = hasActiveGoogleSession(
    settings.googleCalendar.clientId
  )
  const allAttendees = getAllVoucherAttendees(voucher, settings)
  const hasAnySyncedSession = voucher.sessions.some((s) =>
    Boolean(s.googleEventId)
  )
  const dirtySessionIds = voucher.sessions
    .filter((s, idx) => isSessionCalendarDirty(voucher, s, idx, settings))
    .map((s) => s.id)
  const unchangedSyncedCount = voucher.sessions.filter(
    (s, idx) =>
      Boolean(s.date) &&
      Boolean(s.googleEventId) &&
      !isSessionCalendarDirty(voucher, s, idx, settings)
  ).length

  const toggleMemberForSession = (sessionId: string, memberId: string) => {
    const nextSessions = voucher.sessions.map((s) => {
      if (s.id !== sessionId) return s
      const current = new Set(s.assignedMemberIds ?? [])
      if (current.has(memberId)) current.delete(memberId)
      else current.add(memberId)
      return { ...s, assignedMemberIds: Array.from(current) }
    })
    onUpdateSessions(nextSessions)
  }

  const updateExtraEmails = (sessionId: string, extraAttendeeEmails: string) => {
    const nextSessions = voucher.sessions.map((s) =>
      s.id === sessionId ? { ...s, extraAttendeeEmails } : s
    )
    onUpdateSessions(nextSessions)
  }

  const assignMemberToAll = (memberId: string) => {
    const allHaveIt =
      voucher.sessions.length > 0 &&
      voucher.sessions.every((s) => (s.assignedMemberIds ?? []).includes(memberId))

    const nextSessions = voucher.sessions.map((s) => {
      const current = new Set(s.assignedMemberIds ?? [])
      if (allHaveIt) current.delete(memberId)
      else current.add(memberId)
      return { ...s, assignedMemberIds: Array.from(current) }
    })
    onUpdateSessions(nextSessions)
  }

  const handleDownloadIcs = () => {
    if (voucher.sessions.length === 0) {
      onNotify('Phiếu chưa có buổi chụp nào để xuất lịch.', 'info')
      return
    }
    const fileName = downloadVoucherIcs(voucher, settings)
    onNotify(`Đã tải tệp lịch ${fileName}`)
  }

  const handleApiSync = async (sessionIds?: string[]) => {
    if (voucher.sessions.length === 0) {
      onNotify('Phiếu chưa có buổi chụp nào để đồng bộ.', 'info')
      return
    }
    let effectiveSessionIds = sessionIds
    let skippedCount = 0
    if (!sessionIds) {
      if (dirtySessionIds.length === 0) {
        onNotify(
          'Tất cả buổi chụp của phiếu này đều đã đồng bộ Google Lịch và chưa có thay đổi mới! (Bấm "Cập nhật" ở từng buổi nếu muốn đồng bộ lại thủ công)',
          'info'
        )
        return
      }
      effectiveSessionIds = dirtySessionIds
      skippedCount = unchangedSyncedCount
    }

    setIsSyncing(true)
    setSyncError(null)
    try {
      const result = await syncVoucherToGoogleCalendar(
        voucher,
        settings,
        effectiveSessionIds
      )
      onUpdateSessions(result.updatedSessions)
      const parts: string[] = []
      if (result.createdCount > 0) parts.push(`tạo mới ${result.createdCount}`)
      if (result.updatedCount > 0) parts.push(`ghi đè ${result.updatedCount} lịch cũ`)
      if (skippedCount > 0) parts.push(`bỏ qua ${skippedCount} không đổi`)
      const mailNote =
        result.notifiedEmailCount > 0 &&
        settings.googleCalendar.sendUpdates !== 'none'
          ? ` và gửi email mời xác nhận tới ${result.notifiedEmailCount} thành viên`
          : ''
      onNotify(
        `Đã đồng bộ Google Lịch (${parts.join(', ')})${mailNote}!`,
        'success'
      )
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể đồng bộ Google Calendar.'
      setSyncError(msg)
      onNotify(msg, 'error')
    } finally {
      setIsSyncing(false)
    }
  }

  const handleRefreshRsvp = async () => {
    setIsRefreshingRsvp(true)
    setSyncError(null)
    try {
      const result = await refreshVoucherRsvpStatuses(voucher, settings)
      onUpdateSessions(result.updatedSessions)
      onNotify(
        `Đã cập nhật RSVP (${result.refreshedCount} buổi): ${result.acceptedCount} xác nhận · ${result.pendingCount} chờ · ${result.declinedCount} từ chối`,
        'info'
      )
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể kiểm tra trạng thái xác nhận.'
      setSyncError(msg)
      onNotify(msg, 'error')
    } finally {
      setIsRefreshingRsvp(false)
    }
  }

  const handleSendDirectGmail = async (options?: {
    key: string
    sessionIds?: string[]
    recipientEmail?: string
    recipientName?: string
  }) => {
    const key = options?.key || 'all'
    setSendingGmailKey(key)
    setSyncError(null)
    try {
      const res = await sendGmailScheduleInvites(voucher, settings, {
        sessionIds: options?.sessionIds,
        recipientEmail: options?.recipientEmail,
        recipientName: options?.recipientName,
      })
      const targetSet = options?.sessionIds
        ? new Set(options.sessionIds)
        : null
      const nextSessions = voucher.sessions.map((s) =>
        !targetSet || targetSet.has(s.id)
          ? { ...s, lastGmailSentAt: res.sentAt }
          : s
      )
      onUpdateSessions(nextSessions)
      onNotify(
        `Đã gửi Gmail xác nhận (kèm file lịch .ics) tới ${res.sentEmails.join(', ')}!`,
        'success'
      )
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể gửi email qua Gmail API.'
      setSyncError(msg)
      onNotify(msg, 'error')
    } finally {
      setSendingGmailKey(null)
    }
  }

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gcal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-card gcal-modal">
        <header className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <CalendarCheck2 size={18} />
            </div>
            <div>
              <h2 id="gcal-modal-title" className="modal-title">
                Gửi Gmail xác nhận &amp; Đồng bộ Google Lịch
              </h2>
              <p className="modal-subtitle">
                Phiếu: <strong>{voucher.customerName || voucher.code}</strong> ·{' '}
                {voucher.sessions.length} buổi chụp ·{' '}
                {allAttendees.length} email nhận lịch
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
          >
            <X size={16} />
          </button>
        </header>

        <div className="modal-body">
          {/* Quick Team Assign Bar */}
          <section className="gcal-section">
            <div className="gcal-section-top">
              <div className="gcal-section-label">
                <Users size={15} />
                <span>Chọn nhanh ekip cho tất cả các buổi</span>
              </div>
              <button
                type="button"
                className="btn-link-sm"
                onClick={() => {
                  onClose()
                  onOpenSettings()
                }}
              >
                Quản lý danh sách Team →
              </button>
            </div>

            {settings.teamMembers.length === 0 ? (
              <div className="gcal-hint-box">
                Chưa có thành viên nào trong danh sách Team. Vào{' '}
                <strong>Cài đặt Studio</strong> để thêm tên &amp; email các thành viên.
              </div>
            ) : (
              <div className="team-chip-list">
                {settings.teamMembers.map((member) => {
                  const allSelected =
                    voucher.sessions.length > 0 &&
                    voucher.sessions.every((s) =>
                      (s.assignedMemberIds ?? []).includes(member.id)
                    )
                  return (
                    <button
                      key={member.id}
                      type="button"
                      className={`team-chip ${allSelected ? 'is-selected' : ''}`}
                      onClick={() => assignMemberToAll(member.id)}
                      title={
                        member.email
                          ? `${member.name} (${member.role}) · ${member.email}`
                          : `${member.name} — Chưa nhập email trong Cài đặt Studio`
                      }
                    >
                      <span className="team-chip-name">{member.name}</span>
                      {member.role && (
                        <span className="team-chip-role">{member.role}</span>
                      )}
                      {!member.email && (
                        <span className="team-chip-warn">thiếu mail</span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Way 2: 1-Click Google Calendar API + RSVP Tracking + Direct Gmail API */}
          <section className="gcal-api-banner">
            <div className="gcal-api-info">
              <div className="gcal-api-title">
                <span>
                  Cách 2 · Tự động 1-click (Google Calendar API + Gmail API + Theo dõi xác nhận RSVP)
                </span>
                {hasClientId && (
                  <span
                    className={`gcal-status-pill ${isGoogleConnected ? 'is-connected' : ''}`}
                  >
                    {isGoogleConnected ? 'Đã kết nối Google' : 'Sẵn sàng kết nối'}
                  </span>
                )}
              </div>
              <p className="gcal-api-desc">
                {hasClientId
                  ? 'Đồng bộ lịch kèm lời mời xác nhận (khi thành viên bấm “Có” trong Gmail, lịch tự ghi lên Google Lịch của họ), gửi Gmail HTML kèm file .ics trực tiếp và kiểm tra ai đã xác nhận / từ chối.'
                  : 'Dán Google OAuth Client ID (miễn phí) trong Cài đặt Studio để bật đồng bộ Google Lịch 1-click, gửi Gmail trực tiếp kèm file .ics và đọc trạng thái xác nhận (Đã xác nhận / Chờ / Từ chối) của từng thành viên.'}
              </p>
            </div>
            <div className="gcal-api-actions">
              {hasClientId ? (
                <>
                  <button
                    type="button"
                    id="btn-gcal-api-sync-all"
                    className="btn btn-accent btn-sm"
                    disabled={isSyncing || voucher.sessions.length === 0}
                    onClick={() => handleApiSync()}
                  >
                    <RefreshCw
                      size={14}
                      className={isSyncing ? 'spin-icon' : ''}
                    />
                    <span>
                      {isSyncing
                        ? 'Đang đồng bộ...'
                        : dirtySessionIds.length > 0
                          ? `Đồng bộ GG Lịch (${dirtySessionIds.length} mới/sửa)`
                          : hasAnySyncedSession
                            ? 'Đã đồng bộ đủ GG Lịch ✓'
                            : 'Đồng bộ Google Lịch & Mời'}
                    </span>
                  </button>
                  <button
                    type="button"
                    id="btn-gmail-send-all"
                    className="btn btn-primary btn-sm"
                    disabled={
                      sendingGmailKey !== null ||
                      voucher.sessions.length === 0 ||
                      allAttendees.length === 0
                    }
                    onClick={() => handleSendDirectGmail({ key: 'all' })}
                  >
                    <Send size={14} />
                    <span>
                      {sendingGmailKey === 'all'
                        ? 'Đang gửi Gmail...'
                        : 'Gửi Gmail (.ics)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    id="btn-refresh-rsvp"
                    className="btn btn-outline btn-sm"
                    disabled={isRefreshingRsvp || !hasAnySyncedSession}
                    onClick={handleRefreshRsvp}
                    title={
                      hasAnySyncedSession
                        ? 'Kiểm tra trạng thái Có / Không / Có thể của từng thành viên từ Google Calendar'
                        : 'Đồng bộ lên Google Lịch trước để theo dõi trạng thái xác nhận'
                    }
                  >
                    <CheckCircle2
                      size={14}
                      className={isRefreshingRsvp ? 'spin-icon' : ''}
                    />
                    <span>
                      {isRefreshingRsvp
                        ? 'Đang kiểm tra...'
                        : 'Kiểm tra xác nhận'}
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    onClose()
                    onOpenSettings()
                  }}
                >
                  <Settings size={14} />
                  <span>Cấu hình Google API</span>
                </button>
              )}
            </div>
          </section>

          {syncError && <div className="gcal-error-box">{syncError}</div>}

          {/* Way 1 & Per-session Breakdown + Individual Attendee RSVP / Direct Gmail */}
          <section className="gcal-section">
            <div className="gcal-section-top">
              <div className="gcal-section-label">
                <CalendarPlus size={15} />
                <span>
                  Cách 1 · Gửi nhanh từng buổi &amp; Trạng thái xác nhận thành viên
                </span>
              </div>
            </div>

            {voucher.sessions.length === 0 ? (
              <div className="inline-empty">
                Phiếu hiện chưa có buổi chụp nào. Hãy thêm buổi chụp ở mục Lịch chụp trước.
              </div>
            ) : (
              <div className="gcal-sessions-list">
                {voucher.sessions.map((session, idx) => {
                  const attendees = getSessionAttendees(
                    voucher,
                    session,
                    settings
                  )
                  const templateUrl = buildGoogleCalendarTemplateUrl(
                    voucher,
                    session,
                    idx,
                    settings
                  )
                  const isDirty = isSessionCalendarDirty(
                    voucher,
                    session,
                    idx,
                    settings
                  )
                  return (
                    <div key={session.id} className="gcal-session-card">
                      <div className="gcal-session-head">
                        <div>
                          <div className="gcal-session-title">
                            <span className="sub-card-badge">Buổi {idx + 1}</span>
                            <strong>
                              {session.title || `Buổi ${idx + 1}`}
                            </strong>
                            {session.googleEventUrl && (
                              <a
                                href={session.googleEventUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="gcal-synced-link"
                              >
                                <CheckCircle2 size={13} />
                                <span>Đã ghi Google Lịch</span>
                              </a>
                            )}
                            {session.googleEventId && isDirty && (
                              <span
                                className="gcal-dirty-badge"
                                title="Thông tin buổi chụp vừa thay đổi so với lần đồng bộ trước"
                              >
                                Có thay đổi mới
                              </span>
                            )}
                          </div>
                          <div className="gcal-session-meta">
                            {formatFullDateVN(session.date)} ·{' '}
                            <span className="tabular-nums">
                              {formatTimeRange(
                                session.startTime,
                                session.endTime
                              )}
                            </span>
                            {session.location ? ` · ${session.location}` : ''}
                            {settings.googleCalendar.autoColorByTime &&
                              (() => {
                                const c = resolveSessionGoogleColor(
                                  session.startTime,
                                  settings.googleCalendar
                                )
                                return (
                                  <span
                                    className="gcal-color-chip"
                                    title={`Màu sự kiện trên Google Lịch: ${c.label}`}
                                  >
                                    <span
                                      className="gcal-color-dot"
                                      style={{ background: c.hex }}
                                      aria-hidden="true"
                                    />
                                    <span>Màu {c.label}</span>
                                  </span>
                                )
                              })()}
                          </div>
                        </div>

                        <div className="gcal-session-btns">
                          {session.googleEventUrl ? (
                            <a
                              href={session.googleEventUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-outline btn-sm"
                              title="Mở đúng sự kiện đã tạo trên Google Lịch (không tạo trùng)"
                            >
                              <ExternalLink size={14} />
                              <span>Xem lịch cũ</span>
                            </a>
                          ) : (
                            <a
                              href={templateUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-primary btn-sm"
                            >
                              <ExternalLink size={14} />
                              <span>Mở Google Lịch</span>
                            </a>
                          )}
                          {hasClientId && (
                            <button
                              type="button"
                              className={`btn btn-sm ${session.googleEventId && isDirty ? 'btn-accent' : 'btn-soft'}`}
                              disabled={isSyncing}
                              onClick={() => handleApiSync([session.id])}
                              title={
                                session.googleEventId
                                  ? 'Ghi đè thông tin mới trực tiếp vào lịch cũ trên Google Lịch (không tạo lịch mới)'
                                  : 'Đồng bộ buổi này lên Google Lịch (tự tìm lịch cũ theo mã phiếu để ghi đè nếu đã có)'
                              }
                            >
                              <RefreshCw size={13} />
                              <span>
                                {session.googleEventId
                                  ? isDirty
                                    ? 'Ghi đè lịch cũ'
                                    : 'Ghi đè lại'
                                  : 'Đồng bộ'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {settings.teamMembers.length > 0 && (
                        <div className="gcal-session-crew">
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
                                  toggleMemberForSession(session.id, member.id)
                                }
                              >
                                <span>{member.name}</span>
                                {member.role && (
                                  <span className="team-chip-role">
                                    {member.role}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}

                      {/* Per-attendee RSVP status & Individual Gmail invite trigger */}
                      {attendees.length > 0 && (
                        <div className="rsvp-attendees-list">
                          {attendees.map((att) => {
                            const rsvp = getAttendeeRsvpForEmail(
                              session,
                              att.email
                            )
                            const meta = rsvp ? RSVP_META[rsvp] : null
                            const gmailKey = `${session.id}:${att.email}`
                            return (
                              <div key={att.email} className="rsvp-attendee-row">
                                <div className="rsvp-attendee-info">
                                  <strong>{att.displayName}</strong>
                                  <span className="rsvp-attendee-email">
                                    {att.email}
                                  </span>
                                </div>
                                <div className="rsvp-attendee-actions">
                                  {meta ? (
                                    <span
                                      className={`rsvp-pill ${meta.badgeClass}`}
                                    >
                                      <RsvpStatusIcon
                                        status={rsvp || 'needsAction'}
                                      />
                                      <span>{meta.shortLabel}</span>
                                    </span>
                                  ) : (
                                    <span className="rsvp-pill rsvp-unsynced">
                                      Chưa đồng bộ
                                    </span>
                                  )}

                                  {hasClientId ? (
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-xs"
                                      disabled={sendingGmailKey !== null}
                                      onClick={() =>
                                        handleSendDirectGmail({
                                          key: gmailKey,
                                          sessionIds: [session.id],
                                          recipientEmail: att.email,
                                          recipientName: att.displayName,
                                        })
                                      }
                                      title={`Gửi Gmail xác nhận kèm .ics riêng cho ${att.displayName}`}
                                    >
                                      <Send size={11} />
                                      <span>
                                        {sendingGmailKey === gmailKey
                                          ? 'Đang gửi...'
                                          : 'Gửi Gmail'}
                                      </span>
                                    </button>
                                  ) : (
                                    <a
                                      href={buildGmailComposeUrl(
                                        voucher,
                                        settings,
                                        att.email,
                                        att.displayName
                                      )}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn btn-ghost btn-xs"
                                      title={`Mở Gmail soạn sẵn gửi riêng cho ${att.displayName}`}
                                    >
                                      <Mail size={11} />
                                      <span>Mở Gmail</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      <div className="gcal-extra-row">
                        <input
                          type="text"
                          value={session.extraAttendeeEmails || ''}
                          onChange={(e) =>
                            updateExtraEmails(session.id, e.target.value)
                          }
                          placeholder="Thêm email cộng tác viên ngoài (cách nhau bằng dấu phẩy)..."
                        />
                        <span className="gcal-attendee-count">
                          {attendees.length > 0
                            ? `${attendees.length} email mời`
                            : 'Chưa có email mời'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        <footer className="modal-footer">
          <div className="modal-footer-left">
            <button
              type="button"
              id="btn-download-ics"
              className="btn btn-outline btn-sm"
              onClick={handleDownloadIcs}
              disabled={voucher.sessions.length === 0}
            >
              <Download size={14} />
              <span>Tải file lịch .ics (tất cả buổi)</span>
            </button>
            <a
              id="btn-open-gmail-web"
              href={buildGmailComposeUrl(voucher, settings)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              <Mail size={14} />
              <span>Mở Gmail soạn sẵn cho Team</span>
            </a>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onClose}
          >
            Đóng
          </button>
        </footer>
      </div>
    </div>
  )
}
