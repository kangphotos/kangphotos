export type VoucherStatus =
  | 'pending'
  | 'deposited'
  | 'shot'
  | 'completed'
  | 'cancelled'

export type PaymentMethod = 'transfer' | 'cash' | 'card'

export type AttendeeRsvpStatus =
  | 'accepted'
  | 'declined'
  | 'tentative'
  | 'needsAction'

export interface AttendeeResponse {
  email: string
  displayName?: string
  status: AttendeeRsvpStatus
}

export interface TeamMember {
  id: string
  name: string
  role: string
  email: string
  phone?: string
  defaultFee?: number // Cát-xê mặc định mỗi show (VNĐ)
  bankBin?: string // Mã ngân hàng VietQR (VD: 'MB', 'VCB', 'TCB', 'ACB', ...)
  bankAccountNumber?: string // Số tài khoản nhận lương
  bankAccountName?: string // Tên chủ tài khoản
  qrImageDataUrl?: string | null // Ảnh mã QR tự tải lên (nén nhẹ để xem offline & sync Cloud)
  note?: string // Ghi chú nội bộ về nhân sự
}

export interface CrewPayout {
  id: string
  memberId?: string // Link to TeamMember.id (empty for external freelance CTV)
  memberName: string
  role: string
  fee: number // Cát-xê chính (VNĐ)
  bonus: number // Phụ cấp xăng xe / tăng ca (VNĐ)
  paid: boolean
  paidDate?: string // YYYY-MM-DD
  note?: string
}

export interface ShowExpense {
  id: string
  category: string // 'Di chuyển' | 'In ấn' | 'Thiết bị' | 'Ăn uống' | 'Khác'
  description: string
  amount: number
}

export interface GoogleCalendarSettings {
  clientId: string
  calendarId: string // default 'primary'
  sendUpdates: 'all' | 'externalOnly' | 'none'
  reminderMinutes: number
  includeCustomerEmail: boolean
  autoSyncDrive: boolean
  autoColorByTime: boolean // Auto-set Google Calendar event colorId by session start time
  afternoonSplitTime: string // HH:mm threshold (default '12:00')
  morningColorId: string // Google Calendar colorId for sessions < threshold ('' = Default)
  afternoonColorId: string // Google Calendar colorId for sessions >= threshold ('11' = Tomato / Cà chua)
}

export interface RealtimeRoomSettings {
  databaseUrl: string // Firebase Realtime Database URL (no-login realtime sync)
  roomCode: string // Secret Studio Room Code (>= 6 chars)
  autoSync: boolean // Live Realtime SSE + automatic push after edits
}

export interface LocalSyncMeta {
  hasUserEdited: boolean
  settingsUpdatedAt: string
  deletedVoucherIds: Record<string, string>
  deletedCrewLogIds?: Record<string, string>
  lastDriveSyncAt: string | null
  driveFileId: string | null
}

export type InternalCrewCategory =
  | 'show'
  | 'postprod'
  | 'equipment'
  | 'meeting'
  | 'note'

export interface InternalCrewLog {
  id: string
  date: string // YYYY-MM-DD
  startTime: string // HH:mm or ''
  endTime: string // HH:mm or ''
  title: string
  category: InternalCrewCategory
  location: string
  assignedMemberIds: string[]
  extraCrewText: string
  content: string
  linkedVoucherId?: string
  done: boolean
  createdAt: string
  updatedAt: string
}

export interface ShootSession {
  id: string
  title: string // e.g. 'Nhà Gái', 'Nhà Trai'
  date: string // YYYY-MM-DD
  startTime: string // HH:mm
  endTime: string // HH:mm
  location: string // e.g. 'Hải An', 'An Đà'
  assignedMemberIds?: string[] // Internal crew assignment (not shown on customer voucher)
  extraAttendeeEmails?: string // Optional comma-separated ad-hoc emails
  googleEventId?: string // Synced Google Calendar event ID (for updates & RSVP polling)
  googleEventUrl?: string // Direct link to event on Google Calendar
  googleSyncedAt?: string // ISO timestamp of last sync
  googleSyncFingerprint?: string // Deterministic snapshot hash to skip unchanged sessions on bulk sync
  attendeeResponses?: AttendeeResponse[] // Live RSVP status from Google Calendar
  lastGmailSentAt?: string // ISO timestamp of last direct Gmail dispatch
}

export interface VoucherItem {
  id: string
  description: string // e.g. 'Photo', 'Video'
  quantity: number // SL
  unitPrice: number // ĐƠN GIÁ
  discount: number // GIẢM (VNĐ)
}

export interface DepositPayment {
  id: string
  label: string // e.g. 'Cọc lần 1', 'Cọc lần 2'
  date: string // YYYY-MM-DD
  amount: number // VNĐ
  method: PaymentMethod
}

export interface Voucher {
  id: string
  code: string
  createdAt: string
  updatedAt: string
  issueDate: string // YYYY-MM-DD (Ngày lập)
  status: VoucherStatus

  // Customer info (KHÁCH HÀNG)
  customerName: string
  customerPhone: string
  customerEmail: string

  // Multi-session schedule (LỊCH CHỤP & CHI TIẾT CÁC BUỔI)
  sessions: ShootSession[]

  // Pricing table (MÔ TẢ, SL, ĐƠN GIÁ, GIẢM, THÀNH TIỀN)
  items: VoucherItem[]

  // Service details block (NỘI DUNG DỊCH VỤ)
  serviceDetails: string

  // Deposit records (Cọc lần 1, Cọc lần 2, ...)
  deposits: DepositPayment[]

  // Internal crew payroll & show expenses (not shown on customer voucher)
  crewPayouts?: CrewPayout[]
  expenses?: ShowExpense[]

  // Terms & internal note
  terms: string
  internalNote: string
}

export interface ServicePreset {
  id: string
  category: string
  description: string
  unitPrice: number
  defaultQuantity: number
  detailLine?: string
}

export interface StudioSettings {
  studioName: string
  address: string
  phone: string
  email: string
  brandSlug: string // e.g. 'kangphotos' for micro-footer & filenames
  accentColor: string // e.g. '#9B2D9E'
  logoDataUrl: string | null
  codePrefix: string
  defaultLocation: string
  confirmationNote: string
  defaultTerms: string
  footerLeftText: string
  footerRightText: string
  servicePresets: ServicePreset[]
  quickDetailSnippets: string[]
  teamMembers: TeamMember[]
  googleCalendar: GoogleCalendarSettings
  realtimeRoom: RealtimeRoomSettings
}

export type AppTab =
  | 'home'
  | 'editor'
  | 'vouchers'
  | 'schedule'
  | 'crew'
  | 'staff'
  | 'payroll'
  | 'settings'
