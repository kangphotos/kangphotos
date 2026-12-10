import type {
  AttendeeResponse,
  AttendeeRsvpStatus,
  GoogleCalendarSettings,
  ShootSession,
  StudioSettings,
  TeamMember,
  Voucher,
} from '../types/studio'
import { buildExportBaseName } from './export'
import { formatDateVN, formatFullDateVN, formatTimeRange } from './format'

const TIMEZONE = 'Asia/Ho_Chi_Minh'
const TZ_OFFSET = '+07:00'
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send'
export const DRIVE_APPDATA_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata'
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

export interface GoogleCalendarColorOption {
  id: string // '' for default calendar color, or '1'..'11'
  label: string
  hex: string
}

export const GOOGLE_CALENDAR_COLORS: GoogleCalendarColorOption[] = [
  { id: '', label: 'Mặc định', hex: '#4285F4' },
  { id: '11', label: 'Cà chua', hex: '#D50000' },
  { id: '6', label: 'Quýt', hex: '#F4511E' },
  { id: '4', label: 'Hồng hạc', hex: '#E67C73' },
  { id: '5', label: 'Chuối', hex: '#F6BF26' },
  { id: '2', label: 'Xô thơm', hex: '#33B679' },
  { id: '10', label: 'Húng quế', hex: '#0B8043' },
  { id: '7', label: 'Con công', hex: '#039BE5' },
  { id: '9', label: 'Việt quất', hex: '#3F51B5' },
  { id: '1', label: 'Hoa oải hương', hex: '#7986CB' },
  { id: '3', label: 'Nho', hex: '#8E24AA' },
  { id: '8', label: 'Than chì', hex: '#616161' },
]

function parseTimeToMinutes(hhmm?: string, fallbackMinutes = 720): number {
  const clean = (hhmm || '').trim()
  const match = clean.match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return fallbackMinutes
  const h = Number.parseInt(match[1], 10)
  const m = Number.parseInt(match[2], 10)
  if (Number.isNaN(h) || Number.isNaN(m)) return fallbackMinutes
  return h * 60 + m
}

/**
 * Resolves the Google Calendar event colorId based on session start time.
 * Default rule: startTime >= 12:00 -> '11' (Cà chua / Tomato), startTime < 12:00 -> null (Mặc định).
 */
export function resolveSessionGoogleColor(
  startTime: string | undefined,
  gc: Partial<GoogleCalendarSettings> | undefined
): { colorId: string | null; label: string; hex: string } {
  const autoEnabled = gc?.autoColorByTime ?? true
  if (!autoEnabled) {
    return { colorId: null, label: 'Mặc định', hex: '#4285F4' }
  }

  const splitMinutes = parseTimeToMinutes(gc?.afternoonSplitTime || '12:00', 720)
  const startMinutes = parseTimeToMinutes(startTime, 480) // fallback 08:00
  const chosenId =
    startMinutes >= splitMinutes
      ? (gc?.afternoonColorId ?? '11').trim()
      : (gc?.morningColorId ?? '').trim()

  const found =
    GOOGLE_CALENDAR_COLORS.find((c) => c.id === chosenId) ??
    GOOGLE_CALENDAR_COLORS[0]

  return {
    colorId: found.id || null,
    label: found.label,
    hex: found.hex,
  }
}

export const RSVP_META: Record<
  AttendeeRsvpStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  accepted: {
    label: 'Đã xác nhận',
    shortLabel: 'Đã xác nhận',
    badgeClass: 'rsvp-accepted',
  },
  tentative: {
    label: 'Có thể tham gia',
    shortLabel: 'Có thể',
    badgeClass: 'rsvp-tentative',
  },
  declined: {
    label: 'Bận / Từ chối',
    shortLabel: 'Từ chối',
    badgeClass: 'rsvp-declined',
  },
  needsAction: {
    label: 'Chờ phản hồi',
    shortLabel: 'Chờ phản hồi',
    badgeClass: 'rsvp-pending',
  },
}

export interface ResolvedAttendee {
  email: string
  displayName: string
  role?: string
}

interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string
    scope: string
    include_granted_scopes?: boolean
    callback: (response: GoogleTokenResponse) => void
    error_callback?: (err: { type?: string; message?: string }) => void
  }) => GoogleTokenClient
  revoke: (token: string, done?: () => void) => void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2
      }
    }
  }
}

let cachedToken: {
  clientId: string
  token: string
  expiresAt: number
  scopes: Set<string>
} | null = null
let gisScriptPromise: Promise<void> | null = null

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim())
}

export function parseExtraEmails(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/[,;\s\n]+/)
    .map((s) => s.trim())
    .filter((s) => isValidEmail(s))
}

export function getAssignedMembers(
  session: ShootSession,
  teamMembers: TeamMember[]
): TeamMember[] {
  const ids = new Set(session.assignedMemberIds ?? [])
  return teamMembers.filter((m) => ids.has(m.id))
}

export function getSessionAttendees(
  voucher: Voucher,
  session: ShootSession,
  settings: StudioSettings
): ResolvedAttendee[] {
  const seen = new Set<string>()
  const result: ResolvedAttendee[] = []

  const add = (email: string, displayName: string, role?: string) => {
    const clean = email.trim()
    const key = clean.toLowerCase()
    if (!isValidEmail(clean) || seen.has(key)) return
    seen.add(key)
    result.push({ email: clean, displayName: displayName.trim() || clean, role })
  }

  for (const member of getAssignedMembers(session, settings.teamMembers)) {
    if (member.email) {
      add(member.email, member.name, member.role)
    }
  }

  for (const extra of parseExtraEmails(session.extraAttendeeEmails)) {
    add(extra, extra)
  }

  if (
    settings.googleCalendar.includeCustomerEmail &&
    voucher.customerEmail &&
    isValidEmail(voucher.customerEmail)
  ) {
    add(
      voucher.customerEmail,
      voucher.customerName.trim() || 'Khách hàng',
      'Khách hàng'
    )
  }

  return result
}

export function getAllVoucherAttendees(
  voucher: Voucher,
  settings: StudioSettings
): ResolvedAttendee[] {
  const seen = new Set<string>()
  const list: ResolvedAttendee[] = []
  for (const session of voucher.sessions) {
    for (const att of getSessionAttendees(voucher, session, settings)) {
      const key = att.email.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        list.push(att)
      }
    }
  }
  return list
}

export function getAttendeeRsvpForEmail(
  session: ShootSession,
  email?: string
): AttendeeRsvpStatus | null {
  if (!email || !session.attendeeResponses?.length) return null
  const needle = email.trim().toLowerCase()
  const match = session.attendeeResponses.find(
    (r) => r.email.trim().toLowerCase() === needle
  )
  return match ? match.status : null
}

function normalizeTime(timeStr: string, fallback: string): string {
  const trimmed = (timeStr || '').trim()
  if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed
  return fallback
}

function getSessionStartEnd(session: ShootSession): {
  date: string
  startHHMM: string
  endHHMM: string
} {
  const date = session.date || new Date().toISOString().slice(0, 10)
  const startHHMM = normalizeTime(session.startTime, '07:00')
  let endHHMM = normalizeTime(session.endTime, '')

  if (!endHHMM || endHHMM <= startHHMM) {
    const [h, m] = startHHMM.split(':').map(Number)
    const endH = Math.min(23, (Number.isFinite(h) ? h : 7) + 3)
    const endM = Number.isFinite(m) ? m : 0
    endHHMM = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`
  }

  return { date, startHHMM, endHHMM }
}

function toCompactDateTime(dateISO: string, hhmm: string): string {
  const d = dateISO.replace(/-/g, '')
  const t = hhmm.replace(/:/g, '')
  return `${d}T${t}00`
}

export function buildEventTitle(
  voucher: Voucher,
  session: ShootSession,
  settings: StudioSettings
): string {
  const studio = settings.studioName.trim() || 'KangPhotos'
  const customer = voucher.customerName.trim() || voucher.code
  const title = session.title.trim()
  return title ? `[${studio}] ${customer} · ${title}` : `[${studio}] ${customer}`
}

export function buildEventDescription(
  voucher: Voucher,
  session: ShootSession,
  sessionIndex: number,
  settings: StudioSettings
): string {
  const lines: string[] = []
  const studio = settings.studioName.trim() || 'KangPhotos'
  const assigned = getAssignedMembers(session, settings.teamMembers)
  const extras = parseExtraEmails(session.extraAttendeeEmails)

  lines.push(`LỊCH LÀM VIỆC — ${studio.toUpperCase()}`)
  lines.push(
    `Buổi ${sessionIndex + 1}/${Math.max(1, voucher.sessions.length)}: ${session.title.trim() || `Buổi ${sessionIndex + 1}`}`
  )
  lines.push(
    `Khách hàng: ${voucher.customerName.trim() || '—'}${voucher.customerPhone.trim() ? ` · SĐT: ${voucher.customerPhone.trim()}` : ''}`
  )
  lines.push(
    `Thời gian: ${formatTimeRange(session.startTime, session.endTime)} (${formatFullDateVN(session.date)})`
  )
  if (session.location.trim()) {
    lines.push(`Địa điểm: ${session.location.trim()}`)
  }

  if (assigned.length > 0 || extras.length > 0) {
    lines.push('')
    lines.push('EKIP PHỤ TRÁCH:')
    for (const m of assigned) {
      lines.push(
        `• ${m.name}${m.role ? ` (${m.role})` : ''}${m.phone ? ` · ${m.phone}` : ''}${m.email ? ` · ${m.email}` : ''}`
      )
    }
    for (const extra of extras) {
      lines.push(`• ${extra}`)
    }
  }

  if (voucher.internalNote.trim()) {
    lines.push('')
    lines.push('GHI CHÚ NỘI BỘ:')
    lines.push(voucher.internalNote.trim())
  }

  lines.push('')
  lines.push(
    `Mã phiếu: ${voucher.code} · Ngày lập: ${formatDateVN(voucher.issueDate)}`
  )
  return lines.join('\n')
}

/**
 * Way 1A: Zero-setup Google Calendar "Create Event" URL pre-filled with attendees (&add=email).
 */
export function buildGoogleCalendarTemplateUrl(
  voucher: Voucher,
  session: ShootSession,
  sessionIndex: number,
  settings: StudioSettings
): string {
  const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
  const dates = `${toCompactDateTime(date, startHHMM)}/${toCompactDateTime(date, endHHMM)}`
  const attendees = getSessionAttendees(voucher, session, settings)

  const params = new URLSearchParams()
  params.set('action', 'TEMPLATE')
  params.set('text', buildEventTitle(voucher, session, settings))
  params.set('dates', dates)
  params.set('ctz', TIMEZONE)
  if (session.location.trim()) {
    params.set('location', session.location.trim())
  }
  params.set(
    'details',
    buildEventDescription(voucher, session, sessionIndex, settings)
  )

  for (const att of attendees) {
    params.append('add', att.email)
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

/**
 * Way 1B: Export sessions of a voucher into a standard .ics iCalendar file with ATTENDEE entries.
 */
export function generateVoucherIcsContent(
  voucher: Voucher,
  settings: StudioSettings,
  sessionsFilter?: ShootSession[]
): string {
  const targetSessions = sessionsFilter ?? voucher.sessions
  const nowUtc = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
  const domain = `${(settings.brandSlug || 'kangphotos').replace(/[^a-z0-9]/gi, '').toLowerCase()}.studio`
  const reminderMin = Math.max(5, settings.googleCalendar.reminderMinutes || 60)

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${settings.studioName || 'KangPhotos'}//Studio Schedule//VI`,
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    `X-WR-TIMEZONE:${TIMEZONE}`,
    'BEGIN:VTIMEZONE',
    `TZID:${TIMEZONE}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'END:STANDARD',
    'END:VTIMEZONE',
  ]

  targetSessions.forEach((session, idx) => {
    const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
    const attendees = getSessionAttendees(voucher, session, settings)
    const uid = `${voucher.id}-${session.id}@${domain}`

    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${uid}`)
    lines.push(`DTSTAMP:${nowUtc}`)
    lines.push(`DTSTART;TZID=${TIMEZONE}:${toCompactDateTime(date, startHHMM)}`)
    lines.push(`DTEND;TZID=${TIMEZONE}:${toCompactDateTime(date, endHHMM)}`)
    lines.push(
      `SUMMARY:${escapeIcsText(buildEventTitle(voucher, session, settings))}`
    )
    if (session.location.trim()) {
      lines.push(`LOCATION:${escapeIcsText(session.location.trim())}`)
    }
    lines.push(
      `DESCRIPTION:${escapeIcsText(buildEventDescription(voucher, session, idx, settings))}`
    )
    if (isValidEmail(settings.email)) {
      lines.push(
        `ORGANIZER;CN="${escapeIcsText(settings.studioName || 'KangPhotos')}":mailto:${settings.email.trim()}`
      )
    }
    for (const att of attendees) {
      lines.push(
        `ATTENDEE;CN="${escapeIcsText(att.displayName)}";ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${att.email}`
      )
    }
    lines.push('BEGIN:VALARM')
    lines.push('ACTION:DISPLAY')
    lines.push(`TRIGGER:-PT${reminderMin}M`)
    lines.push('DESCRIPTION:Nhắc lịch chụp KangPhotos')
    lines.push('END:VALARM')
    lines.push('END:VEVENT')
  })

  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function downloadVoucherIcs(
  voucher: Voucher,
  settings: StudioSettings
): string {
  const ics = generateVoucherIcsContent(voucher, settings)
  const firstDate = voucher.sessions[0]?.date || voucher.issueDate
  const baseName = buildExportBaseName(
    settings.brandSlug,
    voucher.customerName,
    firstDate
  )
  const fileName = `lich_${baseName}.ics`

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return fileName
}

export function downloadAllVouchersIcs(
  vouchers: Voucher[],
  settings: StudioSettings
): { fileName: string; sessionCount: number; voucherCount: number } {
  const nowUtc = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
  const domain = `${(settings.brandSlug || 'kangphotos').replace(/[^a-z0-9]/gi, '').toLowerCase()}.studio`
  const reminderMin = Math.max(5, settings.googleCalendar.reminderMinutes || 60)

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${settings.studioName || 'KangPhotos'}//Studio Schedule//VI`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${settings.studioName || 'KangPhotos'} — Lịch chụp`)}`,
    `X-WR-TIMEZONE:${TIMEZONE}`,
    'BEGIN:VTIMEZONE',
    `TZID:${TIMEZONE}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'END:STANDARD',
    'END:VTIMEZONE',
  ]

  let sessionCount = 0
  let voucherCount = 0

  for (const voucher of vouchers) {
    if (voucher.status === 'cancelled') continue
    const dated = (voucher.sessions ?? []).filter((s) => Boolean(s.date))
    if (dated.length === 0) continue
    voucherCount += 1

    voucher.sessions.forEach((session, idx) => {
      if (!session.date) return
      sessionCount += 1
      const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
      const attendees = getSessionAttendees(voucher, session, settings)
      const uid = `${voucher.id}-${session.id}@${domain}`

      lines.push('BEGIN:VEVENT')
      lines.push(`UID:${uid}`)
      lines.push(`DTSTAMP:${nowUtc}`)
      lines.push(`DTSTART;TZID=${TIMEZONE}:${toCompactDateTime(date, startHHMM)}`)
      lines.push(`DTEND;TZID=${TIMEZONE}:${toCompactDateTime(date, endHHMM)}`)
      lines.push(
        `SUMMARY:${escapeIcsText(buildEventTitle(voucher, session, settings))}`
      )
      if (session.location.trim()) {
        lines.push(`LOCATION:${escapeIcsText(session.location.trim())}`)
      }
      lines.push(
        `DESCRIPTION:${escapeIcsText(buildEventDescription(voucher, session, idx, settings))}`
      )
      if (isValidEmail(settings.email)) {
        lines.push(
          `ORGANIZER;CN="${escapeIcsText(settings.studioName || 'KangPhotos')}":mailto:${settings.email.trim()}`
        )
      }
      for (const att of attendees) {
        lines.push(
          `ATTENDEE;CN="${escapeIcsText(att.displayName)}";ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${att.email}`
        )
      }
      lines.push('BEGIN:VALARM')
      lines.push('ACTION:DISPLAY')
      lines.push(`TRIGGER:-PT${reminderMin}M`)
      lines.push('DESCRIPTION:Nhắc lịch chụp KangPhotos')
      lines.push('END:VALARM')
      lines.push('END:VEVENT')
    })
  }

  lines.push('END:VCALENDAR')

  if (sessionCount === 0) {
    throw new Error('Chưa có buổi chụp nào có ngày cụ thể để xuất tệp lịch .ics.')
  }

  const today = new Date().toISOString().slice(0, 10)
  const slug = (settings.brandSlug || 'kangphotos')
    .replace(/[^a-z0-9-_]/gi, '')
    .toLowerCase()
  const fileName = `${slug}_tat-ca-lich_${today}.ics`

  const blob = new Blob([lines.join('\r\n')], {
    type: 'text/calendar;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  return { fileName, sessionCount, voucherCount }
}

function buildSchedulePlainBody(
  voucher: Voucher,
  settings: StudioSettings,
  sessions: ShootSession[],
  recipientName?: string
): string {
  const studio = settings.studioName.trim() || 'KangPhotos'
  const customer = voucher.customerName.trim() || voucher.code

  const bodyLines: string[] = [
    recipientName ? `Chào ${recipientName},` : `Chào team ${studio},`,
    '',
    `Gửi bạn lịch làm việc của khách hàng ${customer}${voucher.customerPhone.trim() ? ` (SĐT: ${voucher.customerPhone.trim()})` : ''}. Vui lòng bấm "Có" (Yes) trên lời mời lịch hoặc phản hồi email này để xác nhận tham gia:`,
    '',
  ]

  sessions.forEach((s, idx) => {
    const members = getAssignedMembers(s, settings.teamMembers)
    const crewText =
      members.length > 0
        ? ` | Ekip: ${members.map((m) => `${m.name}${m.role ? ` (${m.role})` : ''}`).join(', ')}`
        : ''
    const calLink =
      s.googleEventUrl ||
      buildGoogleCalendarTemplateUrl(voucher, s, idx, settings)
    bodyLines.push(
      `• Buổi ${idx + 1}: ${s.title || `Buổi ${idx + 1}`} — ${formatFullDateVN(s.date)} | ${formatTimeRange(s.startTime, s.endTime)} | Địa điểm: ${s.location || '—'}${crewText}`
    )
    bodyLines.push(`  Link Google Lịch: ${calLink}`)
  })

  if (voucher.internalNote.trim()) {
    bodyLines.push('', `Ghi chú nội bộ: ${voucher.internalNote.trim()}`)
  }

  bodyLines.push('', `Trân trọng,`, studio)
  return bodyLines.join('\n')
}

function buildEmailSubject(
  voucher: Voucher,
  settings: StudioSettings,
  sessions: ShootSession[]
): string {
  const studio = settings.studioName.trim() || 'KangPhotos'
  const customer = voucher.customerName.trim() || voucher.code
  const firstDate = sessions[0]?.date
    ? formatDateVN(sessions[0].date)
    : formatDateVN(voucher.issueDate)
  return `[${studio}] Xác nhận lịch làm việc — ${customer} (${firstDate})`
}

/**
 * Opens Gmail Web compose pre-filled with recipients, subject, and Google Calendar links (zero setup!).
 */
export function buildGmailComposeUrl(
  voucher: Voucher,
  settings: StudioSettings,
  targetEmail?: string,
  targetName?: string
): string {
  const attendees = getAllVoucherAttendees(voucher, settings)
  const to = targetEmail || attendees.map((a) => a.email).join(',')
  const subject = buildEmailSubject(voucher, settings, voucher.sessions)
  const body = buildSchedulePlainBody(
    voucher,
    settings,
    voucher.sessions,
    targetName
  )

  const params = new URLSearchParams()
  params.set('view', 'cm')
  params.set('fs', '1')
  if (to) params.set('to', to)
  params.set('su', subject)
  params.set('body', body)
  return `https://mail.google.com/mail/?${params.toString()}`
}

/**
 * Google Identity Services (OAuth 2.0 client-side) token management supporting incremental scopes.
 */
function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Trình duyệt không khả dụng'))
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve()
  }
  if (gisScriptPromise) return gisScriptPromise

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener(
        'error',
        () => reject(new Error('Không thể tải Google Identity Services')),
        { once: true }
      )
      return
    }

    const script = document.createElement('script')
    script.src = GIS_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      gisScriptPromise = null
      reject(
        new Error(
          'Không thể tải thư viện đăng nhập Google. Vui lòng kiểm tra kết nối mạng.'
        )
      )
    }
    document.head.appendChild(script)
  })

  return gisScriptPromise
}

export function hasActiveGoogleSession(
  clientId: string,
  requiredScopes: string[] = [CALENDAR_SCOPE]
): boolean {
  const cleanId = clientId.trim()
  if (!cleanId || !cachedToken) return false
  if (
    cachedToken.clientId !== cleanId ||
    cachedToken.expiresAt <= Date.now() + 60_000
  ) {
    return false
  }
  return requiredScopes.every((s) => cachedToken?.scopes.has(s))
}

export function signOutGoogleCalendar(): void {
  if (cachedToken?.token && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(cachedToken.token)
    } catch {
      // Ignore revoke errors
    }
  }
  cachedToken = null
}

export async function requestGoogleAccessToken(
  clientId: string,
  requiredScopes: string[] = [CALENDAR_SCOPE],
  forceConsent = false
): Promise<string> {
  const cleanId = clientId.trim()
  if (!cleanId) {
    throw new Error(
      'Chưa cấu hình Google OAuth Client ID trong Cài đặt Studio.'
    )
  }

  if (
    !forceConsent &&
    hasActiveGoogleSession(cleanId, requiredScopes) &&
    cachedToken
  ) {
    return cachedToken.token
  }

  await loadGisScript()

  const oauth2 = window.google?.accounts?.oauth2
  if (!oauth2) {
    throw new Error('Không khởi tạo được Google OAuth2 trên trình duyệt.')
  }

  const mergedScopes = new Set<string>(requiredScopes)
  if (cachedToken && cachedToken.clientId === cleanId) {
    for (const s of cachedToken.scopes) mergedScopes.add(s)
  }
  const scopeString = Array.from(mergedScopes).join(' ')

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: cleanId,
      scope: scopeString,
      include_granted_scopes: true,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                'Đăng nhập Google bị huỷ hoặc thất bại.'
            )
          )
          return
        }
        const expiresInSec = Number(resp.expires_in) || 3500
        const granted = new Set<string>(
          (resp.scope || scopeString).split(/\s+/).filter(Boolean)
        )
        cachedToken = {
          clientId: cleanId,
          token: resp.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
          scopes: granted,
        }
        resolve(resp.access_token)
      },
      error_callback: (err) => {
        reject(
          new Error(
            err.message ||
              'Cửa sổ đăng nhập Google bị đóng hoặc bị trình duyệt chặn popup.'
          )
        )
      },
    })

    tokenClient.requestAccessToken({
      prompt: forceConsent ? 'consent' : '',
    })
  })
}

export async function requestGoogleCalendarToken(
  clientId: string,
  forceConsent = false
): Promise<string> {
  return requestGoogleAccessToken(
    clientId,
    [CALENDAR_SCOPE, GMAIL_SEND_SCOPE, DRIVE_APPDATA_SCOPE],
    forceConsent
  )
}

function parseGoogleAttendees(
  rawAttendees?: Array<{
    email?: string
    displayName?: string
    responseStatus?: string
    self?: boolean
  }>
): AttendeeResponse[] {
  if (!Array.isArray(rawAttendees)) return []
  const validStatuses = new Set<AttendeeRsvpStatus>([
    'accepted',
    'declined',
    'tentative',
    'needsAction',
  ])
  return rawAttendees
    .filter((a) => Boolean(a.email))
    .map((a) => {
      const rawStatus = a.responseStatus as AttendeeRsvpStatus | undefined
      const status: AttendeeRsvpStatus =
        rawStatus && validStatuses.has(rawStatus) ? rawStatus : 'needsAction'
      return {
        email: a.email || '',
        displayName: a.displayName,
        status,
      }
    })
}

export interface GoogleCalendarRemoteEvent {
  id?: string
  status?: string
  htmlLink?: string
  summary?: string
  description?: string
  iCalUID?: string
  extendedProperties?: {
    private?: Record<string, string>
  }
  attendees?: Array<{
    email?: string
    displayName?: string
    responseStatus?: string
  }>
}

/**
 * Pure matcher that identifies the existing Google Calendar event belonging to a specific
 * voucher session so updates ALWAYS overwrite the old event instead of creating duplicates.
 */
export function pickMatchingExistingCalendarEvent(
  candidates: GoogleCalendarRemoteEvent[],
  voucher: Voucher,
  session: ShootSession,
  sessionIndex: number,
  claimedEventIds: Set<string>
): GoogleCalendarRemoteEvent | null {
  const active = candidates.filter(
    (e) =>
      Boolean(e.id) &&
      e.status !== 'cancelled' &&
      !claimedEventIds.has(e.id as string)
  )
  if (active.length === 0) return null

  // 1. Exact KangPhotos sessionId tag
  const bySessionId = active.find(
    (e) => e.extendedProperties?.private?.kangphotosSessionId === session.id
  )
  if (bySessionId) return bySessionId

  // 2. Exact KangPhotos voucherId + sessionIndex tag
  const byVoucherAndIndex = active.find(
    (e) =>
      e.extendedProperties?.private?.kangphotosVoucherId === voucher.id &&
      e.extendedProperties?.private?.kangphotosSessionIndex ===
        String(sessionIndex)
  )
  if (byVoucherAndIndex) return byVoucherAndIndex

  // 3. Exact .ics iCalUID match (events previously imported from .ics)
  const expectedIcalUid = `kangphotos-${voucher.id}-${session.id}@kangphotos.studio`
  const byIcalUid = active.find((e) => e.iCalUID === expectedIcalUid)
  if (byIcalUid) return byIcalUid

  // 4. Filter strictly to events belonging to this exact voucher (via tag or "Mã phiếu: <code>")
  const cleanCode = voucher.code.trim()
  const voucherEvents = active.filter((e) => {
    const priv = e.extendedProperties?.private
    if (priv?.kangphotosVoucherId === voucher.id) return true
    if (cleanCode && priv?.kangphotosVoucherCode === cleanCode) return true
    if (cleanCode && (e.description || '').includes(`Mã phiếu: ${cleanCode}`)) {
      return true
    }
    return false
  })
  if (voucherEvents.length === 0) return null

  // 4a. Match session slot header "Buổi <n>/" in description
  const slotPrefix = `Buổi ${sessionIndex + 1}/`
  const bySlot = voucherEvents.find((e) =>
    (e.description || '').includes(slotPrefix)
  )
  if (bySlot) return bySlot

  // 4b. Match session title in summary/description
  const cleanTitle = session.title.trim().toLowerCase()
  if (cleanTitle) {
    const byTitle = voucherEvents.find(
      (e) =>
        (e.summary || '').toLowerCase().includes(cleanTitle) ||
        (e.description || '').toLowerCase().includes(cleanTitle)
    )
    if (byTitle) return byTitle
  }

  // 4c. Single-session voucher or fallback unclaimed event for this voucher
  if (voucher.sessions.length === 1 || voucherEvents.length === 1) {
    return voucherEvents[0]
  }

  return voucherEvents[0]
}

async function queryCalendarEvents(
  token: string,
  targetCalendar: string,
  queryParams: URLSearchParams
): Promise<GoogleCalendarRemoteEvent[]> {
  queryParams.set('showDeleted', 'false')
  queryParams.set('singleEvents', 'false')
  queryParams.set('maxResults', '25')
  const url = `https://www.googleapis.com/calendar/v3/calendars/${targetCalendar}/events?${queryParams.toString()}`
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    if (res.status === 401) cachedToken = null
    return []
  }
  const data = (await res.json().catch(() => ({}))) as {
    items?: GoogleCalendarRemoteEvent[]
  }
  return Array.isArray(data.items) ? data.items : []
}

async function findExistingGoogleCalendarEventId(params: {
  token: string
  targetCalendar: string
  voucher: Voucher
  session: ShootSession
  sessionIndex: number
  claimedEventIds: Set<string>
}): Promise<string | null> {
  const { token, targetCalendar, voucher, session, sessionIndex, claimedEventIds } =
    params

  // Step 1: Exact extendedProperties lookup by sessionId
  const p1 = new URLSearchParams()
  p1.set('privateExtendedProperty', `kangphotosSessionId=${session.id}`)
  const m1 = pickMatchingExistingCalendarEvent(
    await queryCalendarEvents(token, targetCalendar, p1),
    voucher,
    session,
    sessionIndex,
    claimedEventIds
  )
  if (m1?.id) return m1.id

  // Step 2: Lookup by voucherId extendedProperty
  const p2 = new URLSearchParams()
  p2.set('privateExtendedProperty', `kangphotosVoucherId=${voucher.id}`)
  const m2 = pickMatchingExistingCalendarEvent(
    await queryCalendarEvents(token, targetCalendar, p2),
    voucher,
    session,
    sessionIndex,
    claimedEventIds
  )
  if (m2?.id) return m2.id

  // Step 3: Lookup by .ics iCalUID
  const p3 = new URLSearchParams()
  p3.set('iCalUID', `kangphotos-${voucher.id}-${session.id}@kangphotos.studio`)
  const m3 = pickMatchingExistingCalendarEvent(
    await queryCalendarEvents(token, targetCalendar, p3),
    voucher,
    session,
    sessionIndex,
    claimedEventIds
  )
  if (m3?.id) return m3.id

  // Step 4: Fallback lookup for legacy / pre-tag events by voucher code ("Mã phiếu: ...")
  const cleanCode = voucher.code.trim()
  if (cleanCode) {
    const p4 = new URLSearchParams()
    p4.set('q', cleanCode)
    const m4 = pickMatchingExistingCalendarEvent(
      await queryCalendarEvents(token, targetCalendar, p4),
      voucher,
      session,
      sessionIndex,
      claimedEventIds
    )
    if (m4?.id) return m4.id
  }

  return null
}

async function upsertGoogleCalendarEvent(params: {
  token: string
  targetCalendar: string
  updateMode: string
  voucher: Voucher
  session: ShootSession
  sessionIndex: number
  settings: StudioSettings
  claimedEventIds: Set<string>
}): Promise<{
  savedEvent: GoogleCalendarRemoteEvent
  wasUpdate: boolean
  notifiedEmails: string[]
}> {
  const {
    token,
    targetCalendar,
    updateMode,
    voucher,
    session,
    sessionIndex,
    settings,
    claimedEventIds,
  } = params

  const { reminderMinutes } = settings.googleCalendar
  const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
  const attendees = getSessionAttendees(voucher, session, settings)
  const resolvedColor = resolveSessionGoogleColor(
    startHHMM,
    settings.googleCalendar
  )

  const baseEventBody = {
    summary: buildEventTitle(voucher, session, settings),
    location: session.location.trim(),
    description: buildEventDescription(voucher, session, sessionIndex, settings),
    start: {
      dateTime: `${date}T${startHHMM}:00${TZ_OFFSET}`,
      timeZone: TIMEZONE,
    },
    end: {
      dateTime: `${date}T${endHHMM}:00${TZ_OFFSET}`,
      timeZone: TIMEZONE,
    },
    attendees: attendees.map((a) => ({
      email: a.email,
      displayName: a.displayName,
    })),
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'email', minutes: 24 * 60 },
        { method: 'popup', minutes: Math.max(5, reminderMinutes || 60) },
      ],
    },
    extendedProperties: {
      private: {
        kangphotosApp: 'kangphotos',
        kangphotosVoucherId: voucher.id,
        kangphotosVoucherCode: voucher.code.trim(),
        kangphotosSessionId: session.id,
        kangphotosSessionIndex: String(sessionIndex),
      },
    },
  }

  const tryPatchEvent = async (eventId: string): Promise<Response | null> => {
    const patchUrl = `https://www.googleapis.com/calendar/v3/calendars/${targetCalendar}/events/${encodeURIComponent(eventId)}?sendUpdates=${updateMode}`
    const patchBody = settings.googleCalendar.autoColorByTime
      ? { ...baseEventBody, colorId: resolvedColor.colorId }
      : baseEventBody
    const patchRes = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(patchBody),
    })
    if (patchRes.ok) return patchRes
    if (patchRes.status === 404 || patchRes.status === 410) return null
    if (patchRes.status === 401) cachedToken = null
    const errJson = await patchRes.json().catch(() => ({}))
    const msg =
      (errJson as { error?: { message?: string } }).error?.message ||
      `HTTP ${patchRes.status}`
    throw new Error(`Lỗi ghi đè sự kiện Google Calendar: ${msg}`)
  }

  let response: Response | null = null
  let wasUpdate = false

  // 1. Direct overwrite when local session already holds googleEventId
  if (session.googleEventId?.trim()) {
    response = await tryPatchEvent(session.googleEventId.trim())
    if (response) {
      wasUpdate = true
    }
  }

  // 2. Before creating a new event, search Google Calendar for an existing event to overwrite
  if (!response) {
    const existingId = await findExistingGoogleCalendarEventId({
      token,
      targetCalendar,
      voucher,
      session,
      sessionIndex,
      claimedEventIds,
    })
    if (existingId) {
      response = await tryPatchEvent(existingId)
      if (response) {
        wasUpdate = true
      }
    }
  }

  // 3. Create a brand-new event ONLY when no existing event exists on Google Calendar
  if (!response) {
    const createUrl = `https://www.googleapis.com/calendar/v3/calendars/${targetCalendar}/events?sendUpdates=${updateMode}`
    const createBody = resolvedColor.colorId
      ? { ...baseEventBody, colorId: resolvedColor.colorId }
      : baseEventBody
    const createRes = await fetch(createUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(createBody),
    })
    if (!createRes.ok) {
      if (createRes.status === 401) cachedToken = null
      const errJson = await createRes.json().catch(() => ({}))
      const msg =
        (errJson as { error?: { message?: string } }).error?.message ||
        `HTTP ${createRes.status}`
      throw new Error(`Lỗi tạo sự kiện Google Calendar: ${msg}`)
    }
    response = createRes
  }

  const savedEvent = (await response.json()) as GoogleCalendarRemoteEvent
  if (savedEvent.id) {
    claimedEventIds.add(savedEvent.id)
  }

  return {
    savedEvent,
    wasUpdate,
    notifiedEmails: attendees.map((a) => a.email.toLowerCase()),
  }
}

export interface GoogleSyncResult {
  updatedSessions: ShootSession[]
  createdCount: number
  updatedCount: number
  notifiedEmailCount: number
}

/**
 * Way 2A: Sync voucher sessions to Google Calendar with sendUpdates=all.
 * Always overwrites existing events in-place when modified instead of creating duplicates.
 */
export async function syncVoucherToGoogleCalendar(
  voucher: Voucher,
  settings: StudioSettings,
  sessionIdsFilter?: string[]
): Promise<GoogleSyncResult> {
  const { clientId, calendarId, sendUpdates } = settings.googleCalendar
  const token = await requestGoogleAccessToken(clientId, [CALENDAR_SCOPE])
  const targetCalendar = encodeURIComponent((calendarId || 'primary').trim())
  const updateMode = encodeURIComponent(sendUpdates || 'all')

  const filterSet = sessionIdsFilter ? new Set(sessionIdsFilter) : null
  let createdCount = 0
  let updatedCount = 0
  const notifiedSet = new Set<string>()
  const updatedSessions: ShootSession[] = []

  // Reserve existing googleEventIds of OTHER sessions so newly added sessions never overwrite them
  const claimedEventIds = new Set<string>()
  for (const s of voucher.sessions) {
    if (s.googleEventId?.trim()) {
      claimedEventIds.add(s.googleEventId.trim())
    }
  }

  for (let idx = 0; idx < voucher.sessions.length; idx++) {
    const session = voucher.sessions[idx]
    if (filterSet && !filterSet.has(session.id)) {
      updatedSessions.push(session)
      continue
    }

    if (session.googleEventId?.trim()) {
      claimedEventIds.delete(session.googleEventId.trim())
    }

    const { savedEvent, wasUpdate, notifiedEmails } =
      await upsertGoogleCalendarEvent({
        token,
        targetCalendar,
        updateMode,
        voucher,
        session,
        sessionIndex: idx,
        settings,
        claimedEventIds,
      })

    for (const email of notifiedEmails) notifiedSet.add(email)
    if (wasUpdate) updatedCount += 1
    else createdCount += 1

    const syncedFingerprint = computeSessionCalendarFingerprint(
      voucher,
      session,
      idx,
      settings
    )

    updatedSessions.push({
      ...session,
      googleEventId: savedEvent.id || session.googleEventId,
      googleEventUrl: savedEvent.htmlLink || session.googleEventUrl,
      googleSyncedAt: new Date().toISOString(),
      googleSyncFingerprint: syncedFingerprint,
      attendeeResponses: parseGoogleAttendees(savedEvent.attendees),
    })
  }

  return {
    updatedSessions,
    createdCount,
    updatedCount,
    notifiedEmailCount: notifiedSet.size,
  }
}

/**
 * Deterministic fingerprint of every field sent to Google Calendar for a session.
 * Allows bulk sync to push ONLY brand-new or actually modified sessions without touching unchanged ones.
 */
export function computeSessionCalendarFingerprint(
  voucher: Voucher,
  session: ShootSession,
  sessionIndex: number,
  settings: StudioSettings
): string {
  const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
  const attendees = getSessionAttendees(voucher, session, settings)
    .map((a) => `${a.email.toLowerCase()}|${a.displayName}`)
    .sort()
  const resolvedColor = resolveSessionGoogleColor(
    startHHMM,
    settings.googleCalendar
  )

  return JSON.stringify({
    v: 1,
    summary: buildEventTitle(voucher, session, settings),
    location: session.location.trim(),
    description: buildEventDescription(voucher, session, sessionIndex, settings),
    date,
    startHHMM,
    endHHMM,
    attendees,
    colorId: resolvedColor.colorId,
    reminderMinutes: Math.max(5, settings.googleCalendar.reminderMinutes || 60),
    calendarId: (settings.googleCalendar.calendarId || 'primary').trim(),
  })
}

export function isSessionCalendarDirty(
  voucher: Voucher,
  session: ShootSession,
  sessionIndex: number,
  settings: StudioSettings
): boolean {
  if (voucher.status === 'cancelled' || !session.date) return false
  if (!session.googleEventId) return true
  if (!session.googleSyncFingerprint) return true
  const currentFp = computeSessionCalendarFingerprint(
    voucher,
    session,
    sessionIndex,
    settings
  )
  return session.googleSyncFingerprint !== currentFp
}

export function countGoogleCalendarSyncStatus(
  vouchers: Voucher[],
  settings: StudioSettings
): {
  total: number
  newCount: number
  changedCount: number
  pendingCount: number
  unchangedCount: number
} {
  let total = 0
  let newCount = 0
  let changedCount = 0
  let unchangedCount = 0

  for (const v of vouchers) {
    if (v.status === 'cancelled') continue
    ;(v.sessions ?? []).forEach((s, idx) => {
      if (!s.date) return
      total += 1
      if (!s.googleEventId) {
        newCount += 1
      } else if (isSessionCalendarDirty(v, s, idx, settings)) {
        changedCount += 1
      } else {
        unchangedCount += 1
      }
    })
  }

  return {
    total,
    newCount,
    changedCount,
    pendingCount: newCount + changedCount,
    unchangedCount,
  }
}

export interface BulkGoogleSyncProgress {
  done: number
  total: number
  currentLabel: string
}

export interface BulkGoogleSyncResult {
  updatedVouchers: Voucher[]
  createdCount: number
  updatedCount: number
  skippedUnchangedCount: number
  totalSessions: number
  voucherCount: number
  notifiedEmailCount: number
}

/**
 * Smart delta bulk sync: pushes ONLY brand-new sessions or sessions whose details/time/crew/color changed
 * directly to Google Calendar. Modified sessions ALWAYS overwrite the existing event in-place (never duplicate).
 * Unchanged sessions are skipped completely (zero redundant PATCHes or emails).
 */
export async function syncAllVouchersToGoogleCalendar(
  vouchers: Voucher[],
  settings: StudioSettings,
  onProgress?: (progress: BulkGoogleSyncProgress) => void
): Promise<BulkGoogleSyncResult> {
  const { clientId, calendarId, sendUpdates } = settings.googleCalendar

  const status = countGoogleCalendarSyncStatus(vouchers, settings)

  if (status.total === 0) {
    throw new Error(
      'Chưa có buổi chụp nào (có ngày cụ thể) trong các phiếu đang hoạt động để đồng bộ lên Google Lịch.'
    )
  }

  if (status.pendingCount === 0) {
    return {
      updatedVouchers: vouchers,
      createdCount: 0,
      updatedCount: 0,
      skippedUnchangedCount: status.unchangedCount,
      totalSessions: 0,
      voucherCount: 0,
      notifiedEmailCount: 0,
    }
  }

  const token = await requestGoogleAccessToken(clientId, [CALENDAR_SCOPE])
  const targetCalendar = encodeURIComponent((calendarId || 'primary').trim())
  const updateMode = encodeURIComponent(sendUpdates || 'all')

  let done = 0
  let createdCount = 0
  let updatedCount = 0
  let skippedUnchangedCount = 0
  let voucherCount = 0
  const notifiedSet = new Set<string>()
  const nowIso = new Date().toISOString()

  // Track all known Google Event IDs across active vouchers so new sessions never collide with existing events
  const claimedEventIds = new Set<string>()
  for (const v of vouchers) {
    for (const s of v.sessions ?? []) {
      if (s.googleEventId?.trim()) {
        claimedEventIds.add(s.googleEventId.trim())
      }
    }
  }

  const updatedVouchers: Voucher[] = []

  for (const voucher of vouchers) {
    if (voucher.status === 'cancelled') {
      updatedVouchers.push(voucher)
      continue
    }

    let voucherTouched = false
    const nextSessions: ShootSession[] = []

    for (let idx = 0; idx < voucher.sessions.length; idx++) {
      const session = voucher.sessions[idx]
      if (!session.date) {
        nextSessions.push(session)
        continue
      }

      if (!isSessionCalendarDirty(voucher, session, idx, settings)) {
        skippedUnchangedCount += 1
        nextSessions.push(session)
        continue
      }

      voucherTouched = true
      onProgress?.({
        done,
        total: status.pendingCount,
        currentLabel: `${voucher.customerName || voucher.code} · ${session.title || `Buổi ${idx + 1}`}`,
      })

      if (session.googleEventId?.trim()) {
        claimedEventIds.delete(session.googleEventId.trim())
      }

      const { savedEvent, wasUpdate, notifiedEmails } =
        await upsertGoogleCalendarEvent({
          token,
          targetCalendar,
          updateMode,
          voucher,
          session,
          sessionIndex: idx,
          settings,
          claimedEventIds,
        })

      for (const email of notifiedEmails) notifiedSet.add(email)
      const syncedFingerprint = computeSessionCalendarFingerprint(
        voucher,
        session,
        idx,
        settings
      )

      if (wasUpdate) updatedCount += 1
      else createdCount += 1
      done += 1

      onProgress?.({
        done,
        total: status.pendingCount,
        currentLabel: `${voucher.customerName || voucher.code} · ${session.title || `Buổi ${idx + 1}`}`,
      })

      nextSessions.push({
        ...session,
        googleEventId: savedEvent.id || session.googleEventId,
        googleEventUrl: savedEvent.htmlLink || session.googleEventUrl,
        googleSyncedAt: nowIso,
        googleSyncFingerprint: syncedFingerprint,
        attendeeResponses: parseGoogleAttendees(savedEvent.attendees),
      })
    }

    if (voucherTouched) {
      voucherCount += 1
      updatedVouchers.push({
        ...voucher,
        sessions: nextSessions,
        updatedAt: nowIso,
      })
    } else {
      updatedVouchers.push(voucher)
    }
  }

  return {
    updatedVouchers,
    createdCount,
    updatedCount,
    skippedUnchangedCount,
    totalSessions: done,
    voucherCount,
    notifiedEmailCount: notifiedSet.size,
  }
}

export interface RsvpRefreshResult {
  updatedSessions: ShootSession[]
  refreshedCount: number
  acceptedCount: number
  declinedCount: number
  tentativeCount: number
  pendingCount: number
}

/**
 * Way 2B: Read back each team member's Yes / Maybe / No confirmation status from Google Calendar.
 */
export async function refreshVoucherRsvpStatuses(
  voucher: Voucher,
  settings: StudioSettings
): Promise<RsvpRefreshResult> {
  const { clientId, calendarId } = settings.googleCalendar
  const syncedSessions = voucher.sessions.filter((s) => Boolean(s.googleEventId))
  if (syncedSessions.length === 0) {
    throw new Error(
      'Chưa có buổi nào được đồng bộ lên Google Calendar. Hãy đồng bộ lịch trước khi kiểm tra xác nhận.'
    )
  }

  const token = await requestGoogleAccessToken(clientId, [CALENDAR_SCOPE])
  const targetCalendar = encodeURIComponent((calendarId || 'primary').trim())

  let refreshedCount = 0
  let acceptedCount = 0
  let declinedCount = 0
  let tentativeCount = 0
  let pendingCount = 0

  const updatedSessions: ShootSession[] = []

  for (const session of voucher.sessions) {
    if (!session.googleEventId) {
      updatedSessions.push(session)
      continue
    }

    const getUrl = `https://www.googleapis.com/calendar/v3/calendars/${targetCalendar}/events/${encodeURIComponent(session.googleEventId)}`
    const res = await fetch(getUrl, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (res.status === 404 || res.status === 410) {
      updatedSessions.push({
        ...session,
        googleEventId: undefined,
        googleEventUrl: undefined,
        googleSyncFingerprint: undefined,
        attendeeResponses: [],
      })
      continue
    }

    if (!res.ok) {
      if (res.status === 401) cachedToken = null
      const errJson = await res.json().catch(() => ({}))
      const msg =
        (errJson as { error?: { message?: string } }).error?.message ||
        `HTTP ${res.status}`
      throw new Error(`Không thể đọc trạng thái xác nhận: ${msg}`)
    }

    const eventData = (await res.json()) as {
      htmlLink?: string
      attendees?: Array<{
        email?: string
        displayName?: string
        responseStatus?: string
      }>
    }

    const responses = parseGoogleAttendees(eventData.attendees)
    refreshedCount += 1

    for (const r of responses) {
      if (r.status === 'accepted') acceptedCount += 1
      else if (r.status === 'declined') declinedCount += 1
      else if (r.status === 'tentative') tentativeCount += 1
      else pendingCount += 1
    }

    updatedSessions.push({
      ...session,
      googleEventUrl: eventData.htmlLink || session.googleEventUrl,
      googleSyncedAt: new Date().toISOString(),
      attendeeResponses: responses,
    })
  }

  return {
    updatedSessions,
    refreshedCount,
    acceptedCount,
    declinedCount,
    tentativeCount,
    pendingCount,
  }
}

// --- UTF-8 safe Base64 / Base64URL helpers for Gmail MIME ---
function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function utf8ToBase64Url(input: string): string {
  return utf8ToBase64(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function encodeMimeHeader(value: string): string {
  return `=?UTF-8?B?${utf8ToBase64(value)}?=`
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildStyledScheduleHtml(
  voucher: Voucher,
  settings: StudioSettings,
  sessions: ShootSession[],
  recipientName?: string
): string {
  const studio = escapeHtml(settings.studioName.trim() || 'KangPhotos')
  const accent = settings.accentColor || '#9B2D9E'
  const customer = escapeHtml(voucher.customerName.trim() || voucher.code)
  const phone = escapeHtml(voucher.customerPhone.trim() || '—')

  const sessionRowsHtml = sessions
    .map((s, idx) => {
      const calUrl =
        s.googleEventUrl ||
        buildGoogleCalendarTemplateUrl(voucher, s, idx, settings)
      const crew = getAssignedMembers(s, settings.teamMembers)
      const crewHtml =
        crew.length > 0
          ? `<div style="margin-top:4px;font-size:12px;color:#52525b;">Ekip: ${crew
              .map(
                (m) =>
                  `${escapeHtml(m.name)}${m.role ? ` (${escapeHtml(m.role)})` : ''}`
              )
              .join(', ')}</div>`
          : ''

      return `
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #f1f5f9;">
            <div style="font-weight:700;color:#111827;font-size:14px;">Buổi ${idx + 1}: ${escapeHtml(s.title || `Buổi ${idx + 1}`)}</div>
            <div style="margin-top:3px;font-size:13px;color:#3f3f46;">
              ${escapeHtml(formatFullDateVN(s.date))} &middot; <strong>${escapeHtml(formatTimeRange(s.startTime, s.endTime))}</strong>
            </div>
            <div style="margin-top:2px;font-size:13px;color:#52525b;">Địa điểm: ${escapeHtml(s.location || '—')}</div>
            ${crewHtml}
            <div style="margin-top:9px;">
              <a href="${escapeHtml(calUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:7px 14px;background:${accent};color:#ffffff;text-decoration:none;border-radius:6px;font-size:12.5px;font-weight:600;">Xác nhận &amp; Mở trên Google Lịch</a>
            </div>
          </td>
        </tr>
      `
    })
    .join('')

  const noteHtml = voucher.internalNote.trim()
    ? `<div style="margin-top:12px;padding:12px 14px;background:#fdf6fe;border:1px solid #e5b7e7;border-radius:8px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;color:${accent};text-transform:uppercase;margin-bottom:4px;">GHI CHÚ EKIP</div>
        <div style="font-size:13px;color:#27272a;line-height:1.55;white-space:pre-line;">${escapeHtml(voucher.internalNote.trim())}</div>
      </div>`
    : ''

  return `<!doctype html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f4f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:2px solid #18181b;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;color:${accent};text-transform:uppercase;">LỊCH LÀM VIỆC &amp; XÁC NHẬN EKIP</div>
      <div style="margin-top:4px;font-size:20px;font-weight:700;color:#111827;">${studio}</div>
    </div>
    <div style="padding:20px 24px;">
      <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#27272a;">
        Chào <strong>${escapeHtml(recipientName || `team ${settings.studioName || 'KangPhotos'}`)}</strong>,
      </p>
      <p style="margin:0 0 16px;font-size:13.5px;line-height:1.55;color:#52525b;">
        Bạn được phân công lịch chụp cho khách hàng <strong>${customer}</strong> (SĐT: <strong>${phone}</strong>).
        Vui lòng bấm <strong>Có (Yes)</strong> ở đầu thư hoặc nút bên dưới để xác nhận và tự động ghi lịch lên Google Lịch của bạn.
      </p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e4e4e7;border-radius:8px;overflow:hidden;">
        ${sessionRowsHtml}
      </table>
      ${noteHtml}
      <p style="margin:18px 0 0;font-size:12px;color:#71717a;">
        Tệp lịch <code>.ics</code> đã được đính kèm sẵn trong email này. Mã phiếu: ${escapeHtml(voucher.code)}.
      </p>
    </div>
  </div>
</body>
</html>`
}

function buildMimeEmailWithIcs(params: {
  toEmails: string[]
  subject: string
  plainBody: string
  htmlBody: string
  icsContent: string
  icsFilename: string
}): string {
  const mixedBoundary = `kp_mixed_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const altBoundary = `kp_alt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

  const headers = [
    `To: ${params.toEmails.join(', ')}`,
    `Subject: ${encodeMimeHeader(params.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
  ]

  const parts = [
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    utf8ToBase64(params.plainBody),
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    utf8ToBase64(params.htmlBody),
    '',
    `--${altBoundary}`,
    'Content-Type: text/calendar; charset="UTF-8"; method=REQUEST',
    'Content-Transfer-Encoding: base64',
    '',
    utf8ToBase64(params.icsContent),
    '',
    `--${altBoundary}--`,
    '',
    `--${mixedBoundary}`,
    `Content-Type: application/ics; name="${params.icsFilename}"`,
    `Content-Disposition: attachment; filename="${params.icsFilename}"`,
    'Content-Transfer-Encoding: base64',
    '',
    utf8ToBase64(params.icsContent),
    '',
    `--${mixedBoundary}--`,
  ]

  return `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`
}

export interface GmailSendResult {
  sentEmails: string[]
  sentAt: string
}

/**
 * Way 2C: Send a styled HTML Gmail confirmation invite with embedded RFC 5545 .ics (METHOD:REQUEST)
 * directly from the Studio's Gmail account via Gmail API.
 */
export async function sendGmailScheduleInvites(
  voucher: Voucher,
  settings: StudioSettings,
  options?: {
    sessionIds?: string[]
    recipientEmail?: string
    recipientName?: string
  }
): Promise<GmailSendResult> {
  const { clientId } = settings.googleCalendar
  const targetSessions = options?.sessionIds?.length
    ? voucher.sessions.filter((s) => options.sessionIds?.includes(s.id))
    : voucher.sessions

  if (targetSessions.length === 0) {
    throw new Error('Phiếu chưa có buổi chụp nào để gửi Gmail.')
  }

  let recipients: string[]
  if (options?.recipientEmail) {
    if (!isValidEmail(options.recipientEmail)) {
      throw new Error('Địa chỉ email thành viên không hợp lệ.')
    }
    recipients = [options.recipientEmail.trim()]
  } else {
    const seen = new Set<string>()
    recipients = []
    for (const s of targetSessions) {
      for (const att of getSessionAttendees(voucher, s, settings)) {
        const key = att.email.toLowerCase()
        if (!seen.has(key)) {
          seen.add(key)
          recipients.push(att.email)
        }
      }
    }
  }

  if (recipients.length === 0) {
    throw new Error(
      'Chưa có email thành viên nào được chọn. Hãy chọn thành viên có email hoặc nhập email cộng tác viên trước khi gửi.'
    )
  }

  const token = await requestGoogleAccessToken(clientId, [GMAIL_SEND_SCOPE])
  const subject = buildEmailSubject(voucher, settings, targetSessions)
  const plainBody = buildSchedulePlainBody(
    voucher,
    settings,
    targetSessions,
    options?.recipientName
  )
  const htmlBody = buildStyledScheduleHtml(
    voucher,
    settings,
    targetSessions,
    options?.recipientName
  )
  const icsContent = generateVoucherIcsContent(
    voucher,
    settings,
    targetSessions
  )
  const firstDate = targetSessions[0]?.date || voucher.issueDate
  const icsFilename = `lich_${buildExportBaseName(settings.brandSlug, voucher.customerName, firstDate)}.ics`

  const rawMime = buildMimeEmailWithIcs({
    toEmails: recipients,
    subject,
    plainBody,
    htmlBody,
    icsContent,
    icsFilename,
  })

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw: utf8ToBase64Url(rawMime),
      }),
    }
  )

  if (!res.ok) {
    if (res.status === 401) cachedToken = null
    const errJson = await res.json().catch(() => ({}))
    const msg =
      (errJson as { error?: { message?: string } }).error?.message ||
      `HTTP ${res.status}`
    throw new Error(
      `Không thể gửi Gmail (${msg}). Hãy đảm bảo đã bật Gmail API trong Google Cloud Console.`
    )
  }

  return {
    sentEmails: recipients,
    sentAt: new Date().toISOString(),
  }
}
