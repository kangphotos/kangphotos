import type {
  ShootSession,
  StudioSettings,
  TeamMember,
  Voucher,
} from '../types/studio'
import { buildExportBaseName } from './export'
import { formatDateVN, formatFullDateVN, formatTimeRange } from './format'

const TIMEZONE = 'Asia/Ho_Chi_Minh'
const TZ_OFFSET = '+07:00'
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

export interface ResolvedAttendee {
  email: string
  displayName: string
  role?: string
}

interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number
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

let cachedToken: { clientId: string; token: string; expiresAt: number } | null =
  null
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

  if (voucher.items.length > 0 || voucher.serviceDetails.trim()) {
    lines.push('')
    lines.push('NỘI DUNG DỊCH VỤ:')
    for (const item of voucher.items) {
      lines.push(`• ${item.description || 'Dịch vụ'} (SL: ${item.quantity})`)
    }
    if (voucher.serviceDetails.trim()) {
      for (const detail of voucher.serviceDetails
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)) {
        lines.push(`  - ${detail}`)
      }
    }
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
  lines.push(`Mã phiếu: ${voucher.code} · Ngày lập: ${formatDateVN(voucher.issueDate)}`)
  return lines.join('\n')
}

/**
 * Way 1A: Zero-setup Google Calendar "Create Event" URL pre-filled with attendees (&add=email).
 * When the Studio owner clicks Save -> Send in Google Calendar, Google emails all team members.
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
 * Way 1B: Export all sessions of a voucher into a standard .ics iCalendar file with ATTENDEE entries.
 */
export function generateVoucherIcsContent(
  voucher: Voucher,
  settings: StudioSettings
): string {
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

  voucher.sessions.forEach((session, idx) => {
    const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
    const attendees = getSessionAttendees(voucher, session, settings)
    const uid = `${voucher.id}-${session.id}@${domain}`

    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${uid}`)
    lines.push(`DTSTAMP:${nowUtc}`)
    lines.push(`DTSTART;TZID=${TIMEZONE}:${toCompactDateTime(date, startHHMM)}`)
    lines.push(`DTEND;TZID=${TIMEZONE}:${toCompactDateTime(date, endHHMM)}`)
    lines.push(`SUMMARY:${escapeIcsText(buildEventTitle(voucher, session, settings))}`)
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

/**
 * Bonus helper: Open default email client with pre-written full schedule for all team members.
 */
export function buildTeamMailtoUrl(
  voucher: Voucher,
  settings: StudioSettings
): string {
  const attendees = getAllVoucherAttendees(voucher, settings)
  const to = attendees.map((a) => a.email).join(',')
  const studio = settings.studioName.trim() || 'KangPhotos'
  const customer = voucher.customerName.trim() || voucher.code
  const firstDate = voucher.sessions[0]?.date
    ? formatDateVN(voucher.sessions[0].date)
    : formatDateVN(voucher.issueDate)

  const subject = `[${studio}] Lịch làm việc — ${customer} (${firstDate})`

  const bodyLines: string[] = [
    `Chào team ${studio},`,
    '',
    `Gửi mọi người lịch làm việc của khách hàng ${customer} (${voucher.customerPhone || 'chưa có SĐT'}):`,
    '',
  ]

  voucher.sessions.forEach((s, idx) => {
    const members = getAssignedMembers(s, settings.teamMembers)
    const crewText =
      members.length > 0
        ? ` | Ekip: ${members.map((m) => `${m.name}${m.role ? ` (${m.role})` : ''}`).join(', ')}`
        : ''
    bodyLines.push(
      `• Buổi ${idx + 1}: ${s.title || `Buổi ${idx + 1}`} — ${formatFullDateVN(s.date)} | ${formatTimeRange(s.startTime, s.endTime)} | Địa điểm: ${s.location || '—'}${crewText}`
    )
  })

  if (voucher.serviceDetails.trim()) {
    bodyLines.push('', 'Nội dung dịch vụ:')
    bodyLines.push(voucher.serviceDetails.trim())
  }

  if (voucher.internalNote.trim()) {
    bodyLines.push('', `Ghi chú nội bộ: ${voucher.internalNote.trim()}`)
  }

  bodyLines.push('', `Trân trọng,`, studio)

  const params = new URLSearchParams()
  params.set('subject', subject)
  params.set('body', bodyLines.join('\n'))
  return `mailto:${encodeURIComponent(to)}?${params.toString()}`
}

/**
 * Way 2: Direct 1-click Google Calendar API via Google Identity Services (OAuth 2.0 client-side).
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

export function hasActiveGoogleSession(clientId: string): boolean {
  const cleanId = clientId.trim()
  if (!cleanId || !cachedToken) return false
  return (
    cachedToken.clientId === cleanId &&
    cachedToken.expiresAt > Date.now() + 60_000
  )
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

export async function requestGoogleCalendarToken(
  clientId: string,
  forceConsent = false
): Promise<string> {
  const cleanId = clientId.trim()
  if (!cleanId) {
    throw new Error(
      'Chưa cấu hình Google OAuth Client ID trong Cài đặt Studio.'
    )
  }

  if (!forceConsent && hasActiveGoogleSession(cleanId) && cachedToken) {
    return cachedToken.token
  }

  await loadGisScript()

  const oauth2 = window.google?.accounts?.oauth2
  if (!oauth2) {
    throw new Error('Không khởi tạo được Google OAuth2 trên trình duyệt.')
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: cleanId,
      scope: CALENDAR_SCOPE,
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
        cachedToken = {
          clientId: cleanId,
          token: resp.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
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

export interface GoogleSyncResult {
  updatedSessions: ShootSession[]
  createdCount: number
  updatedCount: number
  notifiedEmailCount: number
}

export async function syncVoucherToGoogleCalendar(
  voucher: Voucher,
  settings: StudioSettings,
  sessionIdsFilter?: string[]
): Promise<GoogleSyncResult> {
  const { clientId, calendarId, sendUpdates, reminderMinutes } =
    settings.googleCalendar
  const token = await requestGoogleCalendarToken(clientId)
  const targetCalendar = encodeURIComponent((calendarId || 'primary').trim())
  const updateMode = encodeURIComponent(sendUpdates || 'all')

  const filterSet = sessionIdsFilter ? new Set(sessionIdsFilter) : null
  let createdCount = 0
  let updatedCount = 0
  const notifiedSet = new Set<string>()
  const updatedSessions: ShootSession[] = []

  for (let idx = 0; idx < voucher.sessions.length; idx++) {
    const session = voucher.sessions[idx]
    if (filterSet && !filterSet.has(session.id)) {
      updatedSessions.push(session)
      continue
    }

    const { date, startHHMM, endHHMM } = getSessionStartEnd(session)
    const attendees = getSessionAttendees(voucher, session, settings)
    for (const a of attendees) notifiedSet.add(a.email.toLowerCase())

    const eventBody = {
      summary: buildEventTitle(voucher, session, settings),
      location: session.location.trim() || undefined,
      description: buildEventDescription(voucher, session, idx, settings),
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
    }

    let response: Response | null = null
    let wasUpdate = false

    if (session.googleEventId) {
      const patchUrl = `https://www.googleapis.com/calendar/v3/calendars/${targetCalendar}/events/${encodeURIComponent(session.googleEventId)}?sendUpdates=${updateMode}`
      const patchRes = await fetch(patchUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventBody),
      })
      if (patchRes.ok) {
        response = patchRes
        wasUpdate = true
      } else if (patchRes.status !== 404 && patchRes.status !== 410) {
        const errJson = await patchRes.json().catch(() => ({}))
        const msg =
          (errJson as { error?: { message?: string } }).error?.message ||
          `HTTP ${patchRes.status}`
        throw new Error(`Lỗi cập nhật Google Calendar: ${msg}`)
      }
    }

    if (!response) {
      const createUrl = `https://www.googleapis.com/calendar/v3/calendars/${targetCalendar}/events?sendUpdates=${updateMode}`
      const createRes = await fetch(createUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventBody),
      })
      if (!createRes.ok) {
        if (createRes.status === 401) {
          cachedToken = null
        }
        const errJson = await createRes.json().catch(() => ({}))
        const msg =
          (errJson as { error?: { message?: string } }).error?.message ||
          `HTTP ${createRes.status}`
        throw new Error(`Lỗi tạo sự kiện Google Calendar: ${msg}`)
      }
      response = createRes
    }

    const savedEvent = (await response.json()) as {
      id?: string
      htmlLink?: string
    }

    if (wasUpdate) updatedCount += 1
    else createdCount += 1

    updatedSessions.push({
      ...session,
      googleEventId: savedEvent.id || session.googleEventId,
      googleEventUrl: savedEvent.htmlLink || session.googleEventUrl,
      googleSyncedAt: new Date().toISOString(),
    })
  }

  return {
    updatedSessions,
    createdCount,
    updatedCount,
    notifiedEmailCount: notifiedSet.size,
  }
}
