import { useState } from 'react'
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react'
import type { ShootSession, StudioSettings, Voucher } from '../types/studio'
import { formatFullDateVN, formatTimeRange } from '../utils/format'
import {
  buildGoogleCalendarTemplateUrl,
  buildTeamMailtoUrl,
  downloadVoucherIcs,
  getAllVoucherAttendees,
  getSessionAttendees,
  hasActiveGoogleSession,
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

export function CalendarSyncModal({
  voucher,
  settings,
  onClose,
  onUpdateSessions,
  onOpenSettings,
  onNotify,
}: CalendarSyncModalProps) {
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)

  const hasClientId = Boolean(settings.googleCalendar.clientId.trim())
  const isGoogleConnected = hasActiveGoogleSession(
    settings.googleCalendar.clientId
  )
  const allAttendees = getAllVoucherAttendees(voucher, settings)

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
    setIsSyncing(true)
    setSyncError(null)
    try {
      const result = await syncVoucherToGoogleCalendar(
        voucher,
        settings,
        sessionIds
      )
      onUpdateSessions(result.updatedSessions)
      const parts: string[] = []
      if (result.createdCount > 0) parts.push(`tạo mới ${result.createdCount}`)
      if (result.updatedCount > 0) parts.push(`cập nhật ${result.updatedCount}`)
      const mailNote =
        result.notifiedEmailCount > 0 &&
        settings.googleCalendar.sendUpdates !== 'none'
          ? ` và gửi email mời tới ${result.notifiedEmailCount} thành viên`
          : ''
      onNotify(
        `Đã đồng bộ Google Lịch (${parts.join(', ')} buổi)${mailNote}!`,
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
                Gửi lịch làm việc qua Google Lịch &amp; Email Team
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

          {/* Way 2: 1-Click Google Calendar API Sync */}
          <section className="gcal-api-banner">
            <div className="gcal-api-info">
              <div className="gcal-api-title">
                <span>Cách 2 · Đồng bộ tự động 1-click (Google Calendar API)</span>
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
                  ? 'Tự động tạo hoặc cập nhật toàn bộ các buổi lên Google Lịch và gửi email lời mời trực tiếp tới các thành viên đã phân công.'
                  : 'Dán Google OAuth Client ID (miễn phí) trong Cài đặt Studio để bật tính năng bấm 1 nút là tạo lịch & gửi email tự động không cần mở tab Google Calendar.'}
              </p>
            </div>
            <div className="gcal-api-actions">
              {hasClientId ? (
                <button
                  type="button"
                  id="btn-gcal-api-sync-all"
                  className="btn btn-accent"
                  disabled={isSyncing || voucher.sessions.length === 0}
                  onClick={() => handleApiSync()}
                >
                  <RefreshCw
                    size={15}
                    className={isSyncing ? 'spin-icon' : ''}
                  />
                  <span>
                    {isSyncing
                      ? 'Đang đồng bộ...'
                      : 'Đồng bộ tất cả & Gửi mail'}
                  </span>
                </button>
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

          {/* Way 1: Per-session cards with instant Google Calendar links */}
          <section className="gcal-section">
            <div className="gcal-section-top">
              <div className="gcal-section-label">
                <CalendarPlus size={15} />
                <span>
                  Cách 1 · Gửi nhanh từng buổi lên Google Lịch (không cần cài đặt)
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
                                <span>Đã đồng bộ</span>
                              </a>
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
                          </div>
                        </div>

                        <div className="gcal-session-btns">
                          <a
                            href={templateUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-primary btn-sm"
                          >
                            <ExternalLink size={14} />
                            <span>Mở Google Lịch</span>
                          </a>
                          {hasClientId && (
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              disabled={isSyncing}
                              onClick={() => handleApiSync([session.id])}
                              title="Đồng bộ riêng buổi này qua Google API"
                            >
                              <RefreshCw size={13} />
                              <span>{session.googleEventId ? 'Cập nhật' : 'Sync'}</span>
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
              href={buildTeamMailtoUrl(voucher, settings)}
              className="btn btn-ghost btn-sm"
            >
              <Mail size={14} />
              <span>Soạn Email cho Team</span>
            </a>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Đóng
          </button>
        </footer>
      </div>
    </div>
  )
}
