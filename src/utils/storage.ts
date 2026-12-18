import type {
  GoogleCalendarSettings,
  InternalCrewCategory,
  InternalCrewLog,
  LocalSyncMeta,
  RealtimeRoomSettings,
  ServicePreset,
  StudioSettings,
  TeamMember,
  Voucher,
} from '../types/studio'
import { generateId, getTodayISO } from './format'

const SETTINGS_KEY = 'kangphotos_studio_settings_v2'
const VOUCHERS_KEY = 'kangphotos_studio_vouchers_v2'
const CREW_LOGS_KEY = 'kangphotos_studio_crew_logs_v1'
const SYNC_META_KEY = 'kangphotos_studio_sync_meta_v2'

export const DEFAULT_GOOGLE_CALENDAR_SETTINGS: GoogleCalendarSettings = {
  clientId: '',
  calendarId: 'primary',
  sendUpdates: 'all',
  reminderMinutes: 60,
  includeCustomerEmail: false,
  autoSyncDrive: false,
  autoColorByTime: true,
  afternoonSplitTime: '12:00',
  morningColorId: '',
  afternoonColorId: '11',
}

export const DEFAULT_REALTIME_ROOM_SETTINGS: RealtimeRoomSettings = {
  databaseUrl: '',
  roomCode: 'kangphotos-2026',
  autoSync: false,
}

export const DEFAULT_SYNC_META: LocalSyncMeta = {
  hasUserEdited: false,
  settingsUpdatedAt: '1970-01-01T00:00:00.000Z',
  deletedVoucherIds: {},
  deletedCrewLogIds: {},
  lastDriveSyncAt: null,
  driveFileId: null,
}

export const DEFAULT_TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'member-quang-hung',
    name: 'Quang Hưng',
    role: 'Phóng sự cưới (Photo)',
    email: 'd.quanghung96@gmail.com',
    phone: '0904921096',
    defaultFee: 1500000,
  },
  {
    id: 'member-truyen-thong',
    name: 'Photographer 2',
    role: 'Chụp truyền thống',
    email: '',
    phone: '',
    defaultFee: 1200000,
  },
  {
    id: 'member-quay-phim',
    name: 'Videographer',
    role: 'Quay phóng sự',
    email: '',
    phone: '',
    defaultFee: 2000000,
  },
]

export const DEFAULT_SERVICE_PRESETS: ServicePreset[] = [
  {
    id: 'preset-photo',
    category: 'Chụp ảnh',
    description: 'Photo',
    unitPrice: 3000000,
    defaultQuantity: 1,
    detailLine: '1 Chụp truyền thống',
  },
  {
    id: 'preset-photo-psc',
    category: 'Chụp ảnh',
    description: 'Phóng sự cưới (Photo)',
    unitPrice: 3500000,
    defaultQuantity: 1,
    detailLine: '1 Phóng sự cưới',
  },
  {
    id: 'preset-video',
    category: 'Quay phim',
    description: 'Video',
    unitPrice: 5000000,
    defaultQuantity: 1,
    detailLine: '1 Quay phóng sự',
  },
  {
    id: 'preset-video-trad',
    category: 'Quay phim',
    description: 'Quay truyền thống',
    unitPrice: 3000000,
    defaultQuantity: 1,
    detailLine: '1 Quay truyền thống',
  },
  {
    id: 'preset-flycam',
    category: 'Cộng thêm',
    description: 'Flycam',
    unitPrice: 1500000,
    defaultQuantity: 1,
    detailLine: '1 Máy Flycam sự kiện',
  },
  {
    id: 'preset-prewedding',
    category: 'Pre-Wedding',
    description: 'Gói Pre-Wedding Ngoại Cảnh',
    unitPrice: 6500000,
    defaultQuantity: 1,
    detailLine: '1 Chụp Pre-Wedding + Makeup & Trang phục',
  },
  {
    id: 'preset-photobook',
    category: 'In ấn',
    description: 'Album Photobook 25x25cm',
    unitPrice: 1200000,
    defaultQuantity: 1,
    detailLine: '1 Album Photobook 30 trang',
  },
]

export const DEFAULT_QUICK_DETAIL_SNIPPETS: string[] = [
  '1 Chụp truyền thống',
  '1 Phóng sự cưới',
  '1 Quay phóng sự',
  '1 Quay truyền thống',
  '1 Flycam',
  'Trả toàn bộ file gốc + ảnh hậu kỳ',
]

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  studioName: 'KangPhotos',
  address: '435 Ngô Gia Tự - Hải An - Hải Phòng',
  phone: '0904921096',
  email: 'd.quanghung96@gmail.com',
  brandSlug: 'kangphotos',
  accentColor: '#9B2D9E',
  logoDataUrl: null,
  codePrefix: 'KP',
  defaultLocation: 'Hải An',
  confirmationNote:
    'Khách xác nhận đã đọc và đồng ý nội dung dịch vụ, ngày chụp và các khoản thanh toán trên phiếu.',
  defaultTerms: [
    '1. Trả toàn bộ ảnh gốc trong 24 giờ.',
    '2. Ảnh hậu kỳ trả trong vòng 7-14 ngày.',
    '3. Phiếu chi chưa bao gồm phí di chuyển nếu có.',
  ].join('\n'),
  footerLeftText: 'Phiếu lập qua kangphotos',
  footerRightText: 'kangphotos',
  servicePresets: DEFAULT_SERVICE_PRESETS,
  quickDetailSnippets: DEFAULT_QUICK_DETAIL_SNIPPETS,
  teamMembers: DEFAULT_TEAM_MEMBERS,
  googleCalendar: DEFAULT_GOOGLE_CALENDAR_SETTINGS,
  realtimeRoom: DEFAULT_REALTIME_ROOM_SETTINGS,
}

export function createSampleVouchers(settings: StudioSettings): Voucher[] {
  const nowIso = new Date().toISOString()
  const leadId = settings.teamMembers[0]?.id

  return [
    {
      id: 'sample-minh-20261210',
      code: 'KP-202612-001',
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: '2026-12-10',
      status: 'deposited',
      customerName: 'Minh',
      customerPhone: '0968353263',
      customerEmail: '',
      sessions: [
        {
          id: generateId(),
          title: 'Nhà Gái',
          date: '2026-12-20',
          startTime: '07:00',
          endTime: '11:00',
          location: 'Hải An',
          assignedMemberIds: leadId ? [leadId] : [],
        },
        {
          id: generateId(),
          title: 'Nhà Trai',
          date: '2026-12-20',
          startTime: '07:30',
          endTime: '11:00',
          location: 'An Đà',
          assignedMemberIds: leadId ? [leadId] : [],
        },
      ],
      items: [
        {
          id: generateId(),
          description: 'Photo',
          quantity: 2,
          unitPrice: 3000000,
          discount: 0,
        },
        {
          id: generateId(),
          description: 'Video',
          quantity: 1,
          unitPrice: 5000000,
          discount: 0,
        },
      ],
      serviceDetails: [
        '1 Chụp truyền thống',
        '1 Phóng sự cưới',
        '1 Quay phóng sự',
      ].join('\n'),
      deposits: [
        {
          id: generateId(),
          label: 'Cọc lần 1',
          date: '2026-11-14',
          amount: 3000000,
          method: 'transfer',
        },
      ],
      crewPayouts: [
        {
          id: generateId(),
          memberId: settings.teamMembers[0]?.id,
          memberName: settings.teamMembers[0]?.name || 'Quang Hưng',
          role: 'Phóng sự cưới (Photo)',
          fee: 1500000,
          bonus: 0,
          paid: false,
          note: '2 buổi Nhà Gái & Nhà Trai',
        },
        {
          id: generateId(),
          memberId: settings.teamMembers[1]?.id,
          memberName: settings.teamMembers[1]?.name || 'Photographer 2',
          role: 'Chụp truyền thống',
          fee: 1200000,
          bonus: 0,
          paid: false,
        },
        {
          id: generateId(),
          memberId: settings.teamMembers[2]?.id,
          memberName: settings.teamMembers[2]?.name || 'Videographer',
          role: 'Quay phóng sự',
          fee: 2000000,
          bonus: 0,
          paid: false,
        },
      ],
      expenses: [
        {
          id: generateId(),
          category: 'Di chuyển',
          description: 'Xăng xe di chuyển Hải An – An Đà',
          amount: 150000,
        },
      ],
      terms: settings.defaultTerms,
      internalNote:
        'Ekip 2 máy ảnh (1 truyền thống nhà gái + 1 phóng sự) và 1 máy quay phóng sự.',
    },
    {
      id: 'sample-thao-hoang-202612',
      code: 'KP-202612-002',
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: '2026-12-08',
      status: 'deposited',
      customerName: 'Thu Thảo & Đức Hoàng',
      customerPhone: '0912884561',
      customerEmail: 'thuthao.hp@gmail.com',
      sessions: [
        {
          id: generateId(),
          title: 'Lễ Ăn Hỏi',
          date: '2026-12-14',
          startTime: '08:00',
          endTime: '11:30',
          location: 'Lê Chân, Hải Phòng',
          assignedMemberIds: leadId ? [leadId] : [],
        },
        {
          id: generateId(),
          title: 'Tiệc Cưới Nhà Hàng',
          date: '2026-12-15',
          startTime: '16:30',
          endTime: '20:30',
          location: 'Trung tâm Tiệc cưới Hải Đăng',
          assignedMemberIds: leadId ? [leadId] : [],
        },
      ],
      items: [
        {
          id: generateId(),
          description: 'Photo',
          quantity: 2,
          unitPrice: 3000000,
          discount: 500000,
        },
        {
          id: generateId(),
          description: 'Video',
          quantity: 1,
          unitPrice: 5000000,
          discount: 0,
        },
      ],
      serviceDetails: [
        '1 Chụp truyền thống',
        '1 Phóng sự cưới',
        '1 Quay phóng sự Highlight 3-5 phút',
      ].join('\n'),
      deposits: [
        {
          id: generateId(),
          label: 'Cọc lần 1',
          date: '2026-12-01',
          amount: 4000000,
          method: 'transfer',
        },
      ],
      crewPayouts: [
        {
          id: generateId(),
          memberId: settings.teamMembers[0]?.id,
          memberName: settings.teamMembers[0]?.name || 'Quang Hưng',
          role: 'Phóng sự cưới (Photo)',
          fee: 1500000,
          bonus: 200000,
          paid: false,
          note: 'Ăn hỏi + Tiệc tối',
        },
        {
          id: generateId(),
          memberId: settings.teamMembers[2]?.id,
          memberName: settings.teamMembers[2]?.name || 'Videographer',
          role: 'Quay phóng sự',
          fee: 2000000,
          bonus: 0,
          paid: false,
        },
      ],
      expenses: [],
      terms: settings.defaultTerms,
      internalNote: 'Khách ưu đãi khách quen giảm 500k hạng mục Photo.',
    },
    {
      id: 'sample-huyen-202612',
      code: 'KP-202612-003',
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: '2026-12-05',
      status: 'pending',
      customerName: 'Khánh Huyền',
      customerPhone: '0987442190',
      customerEmail: '',
      sessions: [
        {
          id: generateId(),
          title: 'Pre-Wedding Ngoại Cảnh',
          date: '2026-12-26',
          startTime: '06:30',
          endTime: '16:00',
          location: 'Nhà Hát Lớn & Biển Đồ Sơn',
          assignedMemberIds: leadId ? [leadId] : [],
        },
      ],
      items: [
        {
          id: generateId(),
          description: 'Gói Pre-Wedding Ngoại Cảnh',
          quantity: 1,
          unitPrice: 6500000,
          discount: 0,
        },
        {
          id: generateId(),
          description: 'Album Photobook 25x25cm',
          quantity: 1,
          unitPrice: 1200000,
          discount: 0,
        },
      ],
      serviceDetails: [
        '1 Chụp Pre-Wedding ngoại cảnh trọn ngày',
        '1 Album Photobook 25x25cm (30 trang)',
        '2 Ảnh phóng 60x90cm tráng gương',
      ].join('\n'),
      deposits: [],
      crewPayouts: [
        {
          id: generateId(),
          memberId: settings.teamMembers[0]?.id,
          memberName: settings.teamMembers[0]?.name || 'Quang Hưng',
          role: 'Chụp Pre-Wedding',
          fee: 1800000,
          bonus: 0,
          paid: false,
        },
      ],
      expenses: [
        {
          id: generateId(),
          category: 'In ấn / Album',
          description: 'In Photobook 25x25 + 2 ảnh phóng 60x90',
          amount: 850000,
        },
        {
          id: generateId(),
          category: 'Di chuyển',
          description: 'Xe đi ngoại cảnh Đồ Sơn',
          amount: 400000,
        },
      ],
      terms: settings.defaultTerms,
      internalNote: 'Chờ khách chốt lịch chuyển cọc 2.000.000đ.',
    },
    {
      id: 'sample-tuan-202612',
      code: 'KP-202612-004',
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: '2026-12-01',
      status: 'completed',
      customerName: 'Anh Tuấn & Mai Linh',
      customerPhone: '0936712889',
      customerEmail: 'tuan.nguyen@gmail.com',
      sessions: [
        {
          id: generateId(),
          title: 'Lễ Thành Hôn',
          date: '2026-12-06',
          startTime: '07:00',
          endTime: '13:00',
          location: 'Ngô Quyền, Hải Phòng',
          assignedMemberIds: leadId ? [leadId] : [],
        },
      ],
      items: [
        {
          id: generateId(),
          description: 'Photo',
          quantity: 1,
          unitPrice: 3500000,
          discount: 0,
        },
      ],
      serviceDetails: ['1 Phóng sự cưới trọn buổi sáng'].join('\n'),
      deposits: [
        {
          id: generateId(),
          label: 'Cọc lần 1',
          date: '2026-11-20',
          amount: 1500000,
          method: 'transfer',
        },
        {
          id: generateId(),
          label: 'Thanh toán lần 2',
          date: '2026-12-06',
          amount: 2000000,
          method: 'transfer',
        },
      ],
      crewPayouts: [
        {
          id: generateId(),
          memberId: settings.teamMembers[0]?.id,
          memberName: settings.teamMembers[0]?.name || 'Quang Hưng',
          role: 'Phóng sự cưới (Photo)',
          fee: 1500000,
          bonus: 0,
          paid: true,
          paidDate: '2026-12-07',
          note: 'Đã chuyển khoản thanh toán công',
        },
      ],
      expenses: [],
      terms: settings.defaultTerms,
      internalNote: 'Đã trả toàn bộ ảnh gốc & ảnh hậu kỳ hoàn thiện.',
    },
  ]
}

export function loadStudioSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return DEFAULT_STUDIO_SETTINGS
    const parsed = JSON.parse(raw) as Partial<StudioSettings>
    return {
      ...DEFAULT_STUDIO_SETTINGS,
      ...parsed,
      servicePresets:
        Array.isArray(parsed.servicePresets) && parsed.servicePresets.length > 0
          ? parsed.servicePresets
          : DEFAULT_SERVICE_PRESETS,
      quickDetailSnippets:
        Array.isArray(parsed.quickDetailSnippets) &&
        parsed.quickDetailSnippets.length > 0
          ? parsed.quickDetailSnippets
          : DEFAULT_QUICK_DETAIL_SNIPPETS,
      teamMembers: Array.isArray(parsed.teamMembers)
        ? parsed.teamMembers
        : DEFAULT_TEAM_MEMBERS,
      googleCalendar: {
        ...DEFAULT_GOOGLE_CALENDAR_SETTINGS,
        ...(parsed.googleCalendar || {}),
      },
      realtimeRoom: {
        ...DEFAULT_REALTIME_ROOM_SETTINGS,
        ...(parsed.realtimeRoom || {}),
      },
    }
  } catch {
    return DEFAULT_STUDIO_SETTINGS
  }
}

export function saveStudioSettings(settings: StudioSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

function toSafeArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val.filter((x): x is T => x != null)
  if (val && typeof val === 'object') {
    return Object.values(val as Record<string, T>).filter(
      (x): x is T => x != null
    )
  }
  return []
}

const VALID_VOUCHER_STATUSES = new Set([
  'pending',
  'deposited',
  'shot',
  'completed',
  'cancelled',
])

export function sanitizeVoucher(raw: unknown): Voucher | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Partial<Voucher>
  const nowIso = new Date().toISOString()
  const today = getTodayISO()

  const sessions = toSafeArray<Voucher['sessions'][number]>(v.sessions).map(
    (s) => ({
      ...s,
      id: typeof s.id === 'string' && s.id ? s.id : generateId(),
      title: typeof s.title === 'string' ? s.title : '',
      date: typeof s.date === 'string' ? s.date : '',
      startTime: typeof s.startTime === 'string' ? s.startTime : '',
      endTime: typeof s.endTime === 'string' ? s.endTime : '',
      location: typeof s.location === 'string' ? s.location : '',
      assignedMemberIds: toSafeArray<string>(s.assignedMemberIds),
      attendeeResponses: s.attendeeResponses
        ? toSafeArray<
            NonNullable<Voucher['sessions'][number]['attendeeResponses']>[number]
          >(s.attendeeResponses)
        : undefined,
    })
  )

  const items = toSafeArray<Voucher['items'][number]>(v.items).map((item) => ({
    ...item,
    id: typeof item.id === 'string' && item.id ? item.id : generateId(),
    description: typeof item.description === 'string' ? item.description : '',
    quantity: Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : 1,
    unitPrice: Number.isFinite(Number(item.unitPrice))
      ? Number(item.unitPrice)
      : 0,
    discount: Number.isFinite(Number(item.discount))
      ? Number(item.discount)
      : 0,
  }))

  const deposits: Voucher['deposits'] = toSafeArray<
    Voucher['deposits'][number]
  >(v.deposits).map((dep) => {
    const method: Voucher['deposits'][number]['method'] =
      dep.method === 'cash' || dep.method === 'card' ? dep.method : 'transfer'
    return {
      ...dep,
      id: typeof dep.id === 'string' && dep.id ? dep.id : generateId(),
      label: typeof dep.label === 'string' ? dep.label : 'Đặt cọc',
      date: typeof dep.date === 'string' ? dep.date : today,
      amount: Number.isFinite(Number(dep.amount)) ? Number(dep.amount) : 0,
      method,
    }
  })

  const crewPayouts = toSafeArray<NonNullable<Voucher['crewPayouts']>[number]>(
    v.crewPayouts
  ).map((p) => ({
    ...p,
    id: typeof p.id === 'string' && p.id ? p.id : generateId(),
    memberId: typeof p.memberId === 'string' ? p.memberId : '',
    memberName: typeof p.memberName === 'string' ? p.memberName : '',
    role: typeof p.role === 'string' ? p.role : '',
    fee: Number.isFinite(Number(p.fee)) ? Number(p.fee) : 0,
    bonus: Number.isFinite(Number(p.bonus)) ? Number(p.bonus) : 0,
    paid: Boolean(p.paid),
  }))

  const expenses = toSafeArray<NonNullable<Voucher['expenses']>[number]>(
    v.expenses
  ).map((ex) => ({
    ...ex,
    id: typeof ex.id === 'string' && ex.id ? ex.id : generateId(),
    category: typeof ex.category === 'string' ? ex.category : 'Khác',
    description: typeof ex.description === 'string' ? ex.description : '',
    amount: Number.isFinite(Number(ex.amount)) ? Number(ex.amount) : 0,
  }))

  return {
    id: typeof v.id === 'string' && v.id ? v.id : generateId(),
    code: typeof v.code === 'string' ? v.code : '',
    createdAt: typeof v.createdAt === 'string' && v.createdAt ? v.createdAt : nowIso,
    updatedAt: typeof v.updatedAt === 'string' && v.updatedAt ? v.updatedAt : nowIso,
    issueDate: typeof v.issueDate === 'string' && v.issueDate ? v.issueDate : today,
    status:
      typeof v.status === 'string' && VALID_VOUCHER_STATUSES.has(v.status)
        ? (v.status as Voucher['status'])
        : 'pending',
    customerName: typeof v.customerName === 'string' ? v.customerName : '',
    customerPhone: typeof v.customerPhone === 'string' ? v.customerPhone : '',
    customerEmail: typeof v.customerEmail === 'string' ? v.customerEmail : '',
    sessions,
    items,
    serviceDetails:
      typeof v.serviceDetails === 'string' ? v.serviceDetails : '',
    deposits,
    crewPayouts,
    expenses,
    terms: typeof v.terms === 'string' ? v.terms : '',
    internalNote: typeof v.internalNote === 'string' ? v.internalNote : '',
  }
}

export function sanitizeVouchers(raw: unknown): Voucher[] {
  return toSafeArray<unknown>(raw)
    .map((item) => sanitizeVoucher(item))
    .filter((item): item is Voucher => item !== null)
}

export function loadVouchers(settings: StudioSettings): Voucher[] {
  try {
    const raw = localStorage.getItem(VOUCHERS_KEY)
    if (!raw) {
      const samples = createSampleVouchers(settings)
      localStorage.setItem(VOUCHERS_KEY, JSON.stringify(samples))
      return samples
    }
    const parsed = JSON.parse(raw)
    return sanitizeVouchers(parsed)
  } catch {
    return []
  }
}

export function saveVouchers(vouchers: Voucher[]): void {
  localStorage.setItem(VOUCHERS_KEY, JSON.stringify(vouchers))
}

const VALID_CREW_CATEGORIES = new Set<string>([
  'show',
  'postprod',
  'equipment',
  'meeting',
  'note',
])

export function sanitizeCrewLog(raw: unknown): InternalCrewLog | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Partial<InternalCrewLog>
  const today = getTodayISO()
  const nowIso = new Date().toISOString()
  const category: InternalCrewCategory =
    typeof c.category === 'string' && VALID_CREW_CATEGORIES.has(c.category)
      ? (c.category as InternalCrewCategory)
      : 'note'

  return {
    id: typeof c.id === 'string' && c.id ? c.id : generateId(),
    date: typeof c.date === 'string' && c.date ? c.date : today,
    startTime: typeof c.startTime === 'string' ? c.startTime : '',
    endTime: typeof c.endTime === 'string' ? c.endTime : '',
    title: typeof c.title === 'string' ? c.title : '',
    category,
    location: typeof c.location === 'string' ? c.location : '',
    assignedMemberIds: toSafeArray<string>(c.assignedMemberIds).filter(
      (id): id is string => typeof id === 'string' && Boolean(id)
    ),
    extraCrewText: typeof c.extraCrewText === 'string' ? c.extraCrewText : '',
    content: typeof c.content === 'string' ? c.content : '',
    linkedVoucherId:
      typeof c.linkedVoucherId === 'string' && c.linkedVoucherId
        ? c.linkedVoucherId
        : undefined,
    done: Boolean(c.done),
    createdAt:
      typeof c.createdAt === 'string' && c.createdAt ? c.createdAt : nowIso,
    updatedAt:
      typeof c.updatedAt === 'string' && c.updatedAt ? c.updatedAt : nowIso,
  }
}

export function sanitizeCrewLogs(raw: unknown): InternalCrewLog[] {
  return toSafeArray<unknown>(raw)
    .map((item) => sanitizeCrewLog(item))
    .filter((item): item is InternalCrewLog => item !== null)
}

export function loadCrewLogs(): InternalCrewLog[] {
  try {
    const raw = localStorage.getItem(CREW_LOGS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return sanitizeCrewLogs(parsed)
  } catch {
    return []
  }
}

export function saveCrewLogs(logs: InternalCrewLog[]): void {
  localStorage.setItem(CREW_LOGS_KEY, JSON.stringify(logs))
}

export function loadSyncMeta(): LocalSyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY)
    if (!raw) return { ...DEFAULT_SYNC_META }
    const parsed = JSON.parse(raw) as Partial<LocalSyncMeta>
    return {
      ...DEFAULT_SYNC_META,
      ...parsed,
      deletedVoucherIds:
        parsed.deletedVoucherIds && typeof parsed.deletedVoucherIds === 'object'
          ? parsed.deletedVoucherIds
          : {},
      deletedCrewLogIds:
        parsed.deletedCrewLogIds && typeof parsed.deletedCrewLogIds === 'object'
          ? parsed.deletedCrewLogIds
          : {},
    }
  } catch {
    return { ...DEFAULT_SYNC_META }
  }
}

export function saveSyncMeta(meta: LocalSyncMeta): void {
  localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta))
}

export function createBlankVoucher(
  settings: StudioSettings,
  code: string,
  shootDate?: string
): Voucher {
  const today = getTodayISO()
  const nowIso = new Date().toISOString()

  return {
    id: generateId(),
    code,
    createdAt: nowIso,
    updatedAt: nowIso,
    issueDate: today,
    status: 'pending',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    sessions: [
      {
        id: generateId(),
        title: 'Buổi chụp chính',
        date: shootDate || today,
        startTime: '07:00',
        endTime: '11:00',
        location: settings.defaultLocation || 'Hải Phòng',
        assignedMemberIds: [],
      },
    ],
    items: [
      {
        id: generateId(),
        description: 'Photo',
        quantity: 1,
        unitPrice: 3000000,
        discount: 0,
      },
    ],
    serviceDetails: '1 Chụp truyền thống',
    deposits: [],
    terms: settings.defaultTerms,
    internalNote: '',
  }
}
