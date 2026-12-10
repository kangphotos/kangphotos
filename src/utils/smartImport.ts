import type {
  DepositPayment,
  PaymentMethod,
  ShootSession,
  StudioSettings,
  Voucher,
  VoucherItem,
  VoucherStatus,
} from '../types/studio'
import { calculateTotals, generateId, getTodayISO } from './format'

export interface ParsedVoucherDraft {
  issueDate?: string
  customerName?: string
  customerPhone?: string
  customerEmail?: string
  sessions: ShootSession[]
  items: VoucherItem[]
  serviceDetails: string[]
  deposits: DepositPayment[]
  internalNote: string
  assignedMemberIds: string[]
  status?: VoucherStatus
  detectedCount: number
}

export const SAMPLE_STRUCTURED_TEXT = `Khách: Minh - 0968353263
Ngày lập: 10/12/2026
Buổi 1: Nhà Gái | 20/12/2026 | 07:00 - 11:00 | Hải An
Buổi 2: Nhà Trai | 20/12/2026 | 07:30 - 11:00 | An Đà
Photo x2 3tr
Video x1 5tr
Nội dung:
1 Chụp truyền thống
1 Phóng sự cưới
1 Quay phóng sự
Cọc lần 1: 3tr ngày 14/11/2026 ck
Ghi chú: Ekip 2 máy ảnh và 1 máy quay phóng sự`

export const SAMPLE_ZALO_TEXT = `Chị Lan & Anh Nam 0912 889 456
lan.nguyen@gmail.com
Ngày chụp 28/12/2026
7h30-11h Lễ Ăn Hỏi - Ngô Quyền
17h-21h Tiệc Cưới - Hải Đăng Plaza
2 Photo 3tr5 giảm 500k, 1 Video 5tr
1 Chụp truyền thống, 1 Phóng sự cưới, 1 Quay phóng sự
Đã cọc 4tr (12/12/2026) chuyển khoản
Ekip: Quang Hưng
Lưu ý: Cô dâu cần chụp thêm ảnh gia đình lúc 8h`

export const COPYABLE_FORM_TEMPLATE = `Khách: [Tên khách] - [SĐT]
Email: [Email nếu có]
Ngày lập: [DD/MM/YYYY]
Buổi 1: [Nhà Gái / Lễ Ăn Hỏi] | [DD/MM/YYYY] | [07:00 - 11:00] | [Địa điểm]
Buổi 2: [Nhà Trai / Tiệc Cưới] | [DD/MM/YYYY] | [07:30 - 11:00] | [Địa điểm]
Photo x2 3tr
Video x1 5tr
Nội dung:
1 Chụp truyền thống
1 Phóng sự cưới
1 Quay phóng sự
Cọc lần 1: [Số tiền] ngày [DD/MM/YYYY]
Ghi chú: [Ghi chú ekip nếu có]`

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
const PHONE_RE = /(?:\+84|0)(?:[\s.-]?\d){8,10}\b/
const DATE_RE = /(?<![hHg:\d])(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?(?![hHg:\d])/

// Time range e.g. 07:00 - 11:00 | 7h30-11h | 7h - 11h30 | 7:30 đến 11:00
const TIME_RANGE_RE =
  /(\d{1,2})(?:[:hHg](\d{1,2})?)?\s*(?:-|–|—|->|đến|den|tới|toi)\s*(\d{1,2})(?:[:hHg](\d{1,2})?)?/i

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function parseVietnameseDate(
  text: string,
  fallbackYear?: number
): { iso: string; rawMatch: string } | null {
  const m = text.match(DATE_RE)
  if (!m) return null
  const day = Number.parseInt(m[1], 10)
  const month = Number.parseInt(m[2], 10)
  if (day < 1 || day > 31 || month < 1 || month > 12) return null

  let year = fallbackYear ?? new Date().getFullYear()
  if (m[3]) {
    const parsedYear = Number.parseInt(m[3], 10)
    year = parsedYear < 100 ? 2000 + parsedYear : parsedYear
  }
  return {
    iso: `${year}-${pad2(month)}-${pad2(day)}`,
    rawMatch: m[0],
  }
}

function parseTimeRangeMatch(text: string): {
  startTime: string
  endTime: string
  rawMatch: string
} | null {
  const m = text.match(TIME_RANGE_RE)
  if (!m) return null
  // Avoid false match on dates like 20-12 or 7-14 ngày
  const before = text.slice(Math.max(0, (m.index ?? 0) - 6), m.index ?? 0)
  const after = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 10)
  if (/(?:ngay|ngày|thang|tháng|trong|vong|vòng)/i.test(before) || /^\s*(?:ngay|ngày)/i.test(after)) {
    return null
  }
  const hasExplicitTimeMarker = /[:hHg]/i.test(m[0])
  const sh = Number.parseInt(m[1], 10)
  const sm = m[2] ? Number.parseInt(m[2], 10) : 0
  const eh = Number.parseInt(m[3], 10)
  const em = m[4] ? Number.parseInt(m[4], 10) : 0

  if (!hasExplicitTimeMarker) return null
  if (sh < 0 || sh > 23 || eh < 0 || eh > 23 || sm < 0 || sm > 59 || em < 0 || em > 59) {
    return null
  }

  return {
    startTime: `${pad2(sh)}:${pad2(sm)}`,
    endTime: `${pad2(eh)}:${pad2(em)}`,
    rawMatch: m[0],
  }
}

/**
 * Parse Vietnamese currency strings:
 * "3tr" -> 3000000, "3tr5" -> 3500000, "3.5 triệu" -> 3500000,
 * "500k" -> 500000, "3.000.000" -> 3000000, "1,500,000đ" -> 1500000
 */
export function parseVietnameseMoney(
  text: string
): { amount: number; rawMatch: string } | null {
  // 1) XtrY (e.g. 3tr5, 6tr500)
  const trSplit = text.match(/(\d+)\s*(?:tr|triệu|trieu)\s*(\d{1,3})\b/i)
  if (trSplit) {
    const whole = Number.parseInt(trSplit[1], 10)
    const fracStr = trSplit[2]
    const fracScale =
      fracStr.length === 1 ? 100_000 : fracStr.length === 2 ? 10_000 : 1_000
    const amount = whole * 1_000_000 + Number.parseInt(fracStr, 10) * fracScale
    return { amount, rawMatch: trSplit[0] }
  }

  // 2) X.Ytr / X,Y triệu / Xtr (e.g. 3.5tr, 5 triệu, 3tr)
  const trDec = text.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu|m)\b/i)
  if (trDec) {
    const val = Number.parseFloat(trDec[1].replace(',', '.'))
    if (Number.isFinite(val)) {
      return { amount: Math.round(val * 1_000_000), rawMatch: trDec[0] }
    }
  }

  // 3) Xk / X nghìn / X ngàn (e.g. 500k, 1500k)
  const kMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghìn|nghin|ngàn|ngan)\b/i)
  if (kMatch) {
    const val = Number.parseFloat(kMatch[1].replace(',', '.'))
    if (Number.isFinite(val)) {
      return { amount: Math.round(val * 1_000), rawMatch: kMatch[0] }
    }
  }

  // 4) Formatted thousands (e.g. 3.000.000, 11,000,000 đ, 500.000)
  const fullFormatted = text.match(
    /\b(\d{1,3}(?:[.,]\d{3})+)(?:\s*(?:đ|d|₫|vnd|vnđ))?\b/i
  )
  if (fullFormatted) {
    const digits = fullFormatted[1].replace(/[.,]/g, '')
    const amount = Number.parseInt(digits, 10)
    if (Number.isFinite(amount) && amount >= 1000) {
      return { amount, rawMatch: fullFormatted[0] }
    }
  }

  // 5) Plain large integer >= 10000 with optional đ/vnd (avoid phone numbers starting with 0)
  const plainBig = text.match(
    /\b([1-9]\d{4,8})(?:\s*(?:đ|d|₫|vnd|vnđ))?\b/i
  )
  if (plainBig) {
    const amount = Number.parseInt(plainBig[1], 10)
    if (Number.isFinite(amount)) {
      return { amount, rawMatch: plainBig[0] }
    }
  }

  return null
}

function detectPaymentMethod(text: string): PaymentMethod {
  const norm = normalizeText(text)
  if (/\b(tien mat|tm|cash)\b/.test(norm)) return 'cash'
  if (/\b(the|card|pos|quet)\b/.test(norm)) return 'card'
  return 'transfer'
}

function stripPrefixes(line: string): string {
  return line.replace(/^[-•*+▪▸►]\s*/, '').trim()
}

function tryParseServiceSegment(
  segment: string,
  settings: StudioSettings
): VoucherItem | null {
  let work = stripPrefixes(segment)
  if (!work) return null

  // Extract per-item discount first (e.g. "giảm 500k" / "giam 500.000")
  let discount = 0
  const discMatch = work.match(
    /(?:giảm|giam|ưu đãi|uu dai)\s*[:-]?\s*([^\s,|;]+(?:\s*(?:tr|triệu|trieu|k|nghìn|nghin|ngàn|ngan|đ|₫|vnd)\s*\d*)?)/i
  )
  if (discMatch) {
    const parsedDisc = parseVietnameseMoney(discMatch[1])
    if (parsedDisc) {
      discount = parsedDisc.amount
      work = work.replace(discMatch[0], ' ').trim()
    }
  }

  // Extract price
  const money = parseVietnameseMoney(work)
  let unitPrice = money ? money.amount : 0
  if (money) {
    work = work.replace(money.rawMatch, ' ').trim()
  }

  // Extract quantity: either "x2" / "SL: 2" / "SL 2" or leading "2 Photo"
  let quantity = 1
  const qtyX = work.match(/(?:\bsl\s*[:-]?\s*(\d+)|\b[x×*]\s*(\d+)|(\d+)\s*[x×*]\b)/i)
  if (qtyX) {
    const q = Number.parseInt(qtyX[1] || qtyX[2] || qtyX[3], 10)
    if (q > 0 && q <= 99) {
      quantity = q
      work = work.replace(qtyX[0], ' ').trim()
    }
  } else {
    const leadingQty = work.match(/^(\d{1,2})\s+(.+)$/)
    if (leadingQty) {
      const q = Number.parseInt(leadingQty[1], 10)
      if (q > 0 && q <= 50) {
        quantity = q
        work = leadingQty[2].trim()
      }
    }
  }

  // Clean separators around remaining description
  const description = work
    .replace(/^\s*[-:|,/]+\s*|\s*[-:|,/]+\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  if (!description) return null

  // If no price provided, only accept if it matches a known Studio preset
  if (unitPrice === 0) {
    const normDesc = normalizeText(description)
    const preset = settings.servicePresets.find((p) => {
      const normPreset = normalizeText(p.description)
      return normPreset === normDesc || normPreset.includes(normDesc) || normDesc.includes(normPreset)
    })
    if (!preset) return null
    unitPrice = preset.unitPrice
  }

  return {
    id: generateId(),
    description,
    quantity,
    unitPrice,
    discount,
  }
}

function tryParseSessionLine(
  rawLine: string,
  defaultDate: string,
  defaultLocation: string,
  indexHint: number
): ShootSession | null {
  const line = stripPrefixes(rawLine)
  const norm = normalizeText(line)
  const isExplicitSession = /^(buoi|ca|lich)\s*\d*\s*[:-]?/i.test(norm)
  const timeMatch = parseTimeRangeMatch(line)
  const lineWithoutTime = timeMatch
    ? line.replace(timeMatch.rawMatch, ' ')
    : line
  const dateMatch = parseVietnameseDate(lineWithoutTime)

  const sessionKeywords =
    /\b(nha gai|nha trai|an hoi|ruoc dau|thanh hon|vu quy|tiec cuoi|pre-?wedding|ngoai canh|phong su|studio)\b/i
  const hasKeyword = sessionKeywords.test(norm)

  // Must look like a session (explicit label OR time range OR date+keyword)
  if (!isExplicitSession && !timeMatch && !(dateMatch && hasKeyword)) {
    return null
  }
  // Reject if it's actually a deposit, issue date, or pricing line
  if (
    /^(coc|dat coc|da coc|thanh toan|ngay lap|tong phieu|con lai)/i.test(norm)
  ) {
    return null
  }

  let work = lineWithoutTime
    .replace(/^(?:buổi|buoi|ca|lịch|lich)\s*\d*\s*[:-]?\s*/i, '')
    .trim()

  const date = dateMatch?.iso || defaultDate || getTodayISO()
  if (dateMatch) {
    work = work
      .replace(
        /(?:chủ\s*nhật|chu\s*nhat|thứ\s*[a-zà-ỹ0-9]+|thu\s*[a-z0-9]+)\s*,?\s*/i,
        ''
      )
      .replace(dateMatch.rawMatch, ' ')
      .replace(/\b(?:ngày|ngay)\b/gi, ' ')
  }

  const startTime = timeMatch?.startTime || '07:00'
  const endTime = timeMatch?.endTime || '11:00'

  // Split remaining text into title + location using separators (|, -, tại, ở, địa điểm)
  let title = ''
  let location = ''

  const explicitLoc = work.match(/(?:địa điểm|dia diem|tại|tai|ở|o)\s*[:-]?\s*(.+)$/i)
  if (explicitLoc) {
    location = explicitLoc[1].replace(/^[-|,:\s]+|[-|,:\s]+$/g, '').trim()
    title = work.slice(0, explicitLoc.index).replace(/^[-|,:\s]+|[-|,:\s]+$/g, '').trim()
  } else {
    const parts = work
      .split(/\s*[|–—]\s*|\s+-\s+|\s*,\s*/)
      .map((p) => p.replace(/^[-|,:\s]+|[-|,:\s]+$/g, '').trim())
      .filter(Boolean)

    if (parts.length >= 2) {
      title = parts[0]
      location = parts.slice(1).join(', ')
    } else if (parts.length === 1) {
      // Check if single part has keyword + trailing location e.g. "Nhà Gái Hải An"
      const kwSplit = parts[0].match(
        /^(Nhà\s*Gái|Nhà\s*Trai|Lễ\s*Ăn\s*Hỏi|Lễ\s*Thành\s*Hôn|Lễ\s*Vu\s*Quy|Rước\s*Dâu|Tiệc\s*Cưới|Pre-?Wedding(?:\s+Ngoại\s+Cảnh)?)(?:\s+(.+))?$/i
      )
      if (kwSplit) {
        title = kwSplit[1].trim()
        location = (kwSplit[2] || '').trim()
      } else {
        title = parts[0]
      }
    }
  }

  return {
    id: generateId(),
    title: title || `Buổi ${indexHint + 1}`,
    date,
    startTime,
    endTime,
    location: location || defaultLocation,
    assignedMemberIds: [],
  }
}

export function parseSummaryToVoucherDraft(
  rawText: string,
  settings: StudioSettings
): ParsedVoucherDraft {
  const result: ParsedVoucherDraft = {
    sessions: [],
    items: [],
    serviceDetails: [],
    deposits: [],
    internalNote: '',
    assignedMemberIds: [],
    detectedCount: 0,
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length === 0) return result

  const noteLines: string[] = []
  let activeSection: 'none' | 'details' | 'items' | 'sessions' | 'notes' = 'none'
  let sharedShootDate = ''

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]
    const line = stripPrefixes(rawLine)
    const norm = normalizeText(line)

    // 1. Section headers (standalone or inline)
    if (/^(noi dung dich vu|noi dung|chi tiet dich vu|bao gom|gom)\s*[:-]?\s*$/i.test(norm)) {
      activeSection = 'details'
      continue
    }
    const inlineDetails = line.match(
      /^(?:nội dung dịch vụ|noi dung dich vu|nội dung|noi dung|bao gồm|bao gom)\s*[:-]\s*(.+)$/i
    )
    if (inlineDetails) {
      activeSection = 'details'
      const parts = inlineDetails[1]
        .split(/[,;]+/)
        .map((p) => p.trim())
        .filter(Boolean)
      result.serviceDetails.push(...parts)
      continue
    }

    if (/^(bang gia|hang muc|dich vu|gia)\s*[:-]?\s*$/i.test(norm)) {
      activeSection = 'items'
      continue
    }
    if (/^(lich chup|chi tiet cac buoi|cac buoi)\s*[:-]?\s*$/i.test(norm)) {
      activeSection = 'sessions'
      continue
    }

    // 2. Internal Note
    const noteMatch = line.match(
      /^(?:ghi chú nội bộ|ghi chu noi bo|ghi chú|ghi chu|lưu ý|luu y|note)\s*[:-]?\s*(.*)$/i
    )
    if (noteMatch) {
      activeSection = 'notes'
      if (noteMatch[1].trim()) noteLines.push(noteMatch[1].trim())
      continue
    }

    // 3. Team / Ekip assignment line
    const ekipMatch = line.match(/^(?:ekip|team|nhân sự|nhan su|phụ trách|phu trach)\s*[:-]\s*(.+)$/i)
    if (ekipMatch) {
      const normEkip = normalizeText(ekipMatch[1])
      for (const member of settings.teamMembers) {
        if (member.name && normEkip.includes(normalizeText(member.name))) {
          if (!result.assignedMemberIds.includes(member.id)) {
            result.assignedMemberIds.push(member.id)
          }
        }
      }
      noteLines.push(`Ekip: ${ekipMatch[1].trim()}`)
      continue
    }

    // 4. Issue Date (Ngày lập)
    if (/^(ngay lap|ngay tao|lap phieu)/i.test(norm)) {
      const d = parseVietnameseDate(line)
      if (d) result.issueDate = d.iso
      continue
    }

    // 5. Standalone shoot date line (e.g. "Ngày chụp: 20/12/2026" or "20/12/2026")
    if (
      /^(ngay chup|ngay)\s*[:-]?\s*\d{1,2}[./-]\d{1,2}/i.test(norm) ||
      /^(?:chu nhat|thu \w+)?[,\s]*\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?$/i.test(norm)
    ) {
      const d = parseVietnameseDate(line)
      if (d) sharedShootDate = d.iso
      continue
    }

    // 6. Deposit / Payment lines (Cọc lần 1, Đã cọc, Thanh toán...)
    if (/^(coc|dat coc|da coc|thanh toan|tt lan|ck coc)/i.test(norm)) {
      activeSection = 'none'
      const money = parseVietnameseMoney(line)
      if (money) {
        const depDate = parseVietnameseDate(line)?.iso || getTodayISO()
        const labelMatch = line.match(
          /^((?:cọc|coc|đặt cọc|dat coc|đã cọc|da coc|thanh toán|thanh toan)(?:\s+lần\s*\d+|\s+lan\s*\d+)?)/i
        )
        const rawLabel = labelMatch ? labelMatch[1].trim() : ''
        const normalizedLabel =
          /^đã cọc|^da coc|^đặt cọc|^dat coc|^cọc$|^coc$/i.test(rawLabel)
            ? `Cọc lần ${result.deposits.length + 1}`
            : rawLabel || `Cọc lần ${result.deposits.length + 1}`

        result.deposits.push({
          id: generateId(),
          label: normalizedLabel,
          date: depDate,
          amount: money.amount,
          method: detectPaymentMethod(line),
        })
      }
      continue
    }

    // 7. Customer info lines (explicit labels OR email/phone lines near top)
    const explicitCustomer = line.match(
      /^(?:khách hàng|khach hang|khách|khach|họ tên|ho ten|tên khách|ten khach|kh|cd-?cr)\s*[:-]\s*(.+)$/i
    )
    if (explicitCustomer) {
      let rest = explicitCustomer[1].trim()
      const emailM = rest.match(EMAIL_RE)
      if (emailM) {
        result.customerEmail = emailM[0]
        rest = rest.replace(emailM[0], ' ')
      }
      const phoneM = rest.match(PHONE_RE)
      if (phoneM) {
        result.customerPhone = phoneM[0].replace(/[\s.-]+/g, '')
        rest = rest.replace(phoneM[0], ' ')
      }
      const cleanName = rest.replace(/^[-|,:\s]+|[-|,:\s]+$/g, '').trim()
      if (cleanName) result.customerName = cleanName
      continue
    }

    const explicitPhone = line.match(
      /^(?:điện thoại|dien thoai|sđt|sdt|zalo|phone|tel)\s*[:-]\s*(.+)$/i
    )
    if (explicitPhone) {
      const phoneM = explicitPhone[1].match(PHONE_RE)
      result.customerPhone = (phoneM ? phoneM[0] : explicitPhone[1])
        .replace(/[\s.-]+/g, '')
        .trim()
      continue
    }

    const explicitEmail = line.match(/^(?:email|mail|gmail)\s*[:-]\s*(.+)$/i)
    if (explicitEmail) {
      const emailM = explicitEmail[1].match(EMAIL_RE)
      if (emailM) result.customerEmail = emailM[0]
      continue
    }

    // Pure email line
    const pureEmail = line.match(EMAIL_RE)
    if (pureEmail && line.trim() === pureEmail[0]) {
      result.customerEmail = pureEmail[0]
      continue
    }

    // Top lines with phone number + customer name (e.g. "Minh 0968353263" or "Chị Lan & Anh Nam - 0912889456")
    if (!result.customerPhone && i <= 3) {
      const phoneM = line.match(PHONE_RE)
      if (phoneM && !parseTimeRangeMatch(line) && !parseVietnameseMoney(line)) {
        result.customerPhone = phoneM[0].replace(/[\s.-]+/g, '')
        let rest = line.replace(phoneM[0], ' ')
        const emailM = rest.match(EMAIL_RE)
        if (emailM) {
          result.customerEmail = emailM[0]
          rest = rest.replace(emailM[0], ' ')
        }
        const maybeName = rest.replace(/^[-|,:\s]+|[-|,:\s]+$/g, '').trim()
        if (maybeName && !result.customerName) {
          result.customerName = maybeName
        }
        continue
      }
    }

    // 8. If currently inside 'notes' section
    if (activeSection === 'notes') {
      noteLines.push(line)
      continue
    }

    // 9. Session detection
    const parsedSession = tryParseSessionLine(
      line,
      sharedShootDate,
      settings.defaultLocation || '',
      result.sessions.length
    )
    if (parsedSession) {
      if (parsedSession.date) sharedShootDate = parsedSession.date
      result.sessions.push(parsedSession)
      continue
    }

    // 10. Pricing / Service items (supports comma-separated e.g. "2 photo 3tr, 1 video 5tr")
    const hasMoneyOnLine = Boolean(parseVietnameseMoney(line))
    if (hasMoneyOnLine || activeSection === 'items') {
      // Split by comma only if comma separates distinct items (not inside numbers like 3,5tr or 3,000,000)
      const segments = line.split(/,(?=\s*[^\d]|\s*\d+\s+[a-zA-ZÀ-ỹ])/g)
      const parsedFromLine: VoucherItem[] = []
      for (const seg of segments) {
        const item = tryParseServiceSegment(seg, settings)
        if (item) parsedFromLine.push(item)
      }
      if (parsedFromLine.length > 0) {
        result.items.push(...parsedFromLine)
        activeSection = 'none'
        continue
      }
    }

    // 11. Deliverable / Service detail lines (e.g. "1 Chụp truyền thống, 1 Phóng sự cưới")
    const looksLikeDeliverable =
      activeSection === 'details' ||
      /^\d+\s+(chup|quay|phong su|flycam|album|anh phong|makeup|trang phuc|truyen thong)/i.test(
        norm
      )
    if (looksLikeDeliverable) {
      const parts = line
        .split(/[,;]+/)
        .map((p) => p.trim())
        .filter(Boolean)
      result.serviceDetails.push(...parts)
      continue
    }

    // 12. Fallback: first unassigned plain line might be customer name
    if (i === 0 && !result.customerName && line.length <= 50 && !/\d{4}/.test(line)) {
      result.customerName = line
      continue
    }
  }

  // If a shared shoot date was detected but no detailed session lines existed, create 1 default session
  if (result.sessions.length === 0 && sharedShootDate) {
    result.sessions.push({
      id: generateId(),
      title: 'Buổi chụp chính',
      date: sharedShootDate,
      startTime: '07:00',
      endTime: '11:00',
      location: settings.defaultLocation || '',
      assignedMemberIds: [],
    })
  }

  // Propagate team assignments parsed from Ekip line
  if (result.assignedMemberIds.length > 0) {
    result.sessions = result.sessions.map((s) => ({
      ...s,
      assignedMemberIds: Array.from(
        new Set([...(s.assignedMemberIds ?? []), ...result.assignedMemberIds])
      ),
    }))
  }

  result.internalNote = noteLines.join('\n')

  // Compute recommended status from totals & deposits
  if (result.deposits.length > 0) {
    const totals = calculateTotals({
      items: result.items,
      deposits: result.deposits,
    })
    if (totals.grandTotal > 0 && totals.remaining === 0) {
      result.status = 'completed'
    } else {
      result.status = 'deposited'
    }
  }

  // Count how many sections were successfully recognized
  let detected = 0
  if (result.customerName) detected += 1
  if (result.customerPhone) detected += 1
  if (result.customerEmail) detected += 1
  if (result.issueDate) detected += 1
  if (result.sessions.length > 0) detected += result.sessions.length
  if (result.items.length > 0) detected += result.items.length
  if (result.serviceDetails.length > 0) detected += 1
  if (result.deposits.length > 0) detected += result.deposits.length
  if (result.internalNote) detected += 1
  result.detectedCount = detected

  return result
}

export function applyDraftToVoucher(
  base: Voucher,
  draft: ParsedVoucherDraft
): Voucher {
  const nowIso = new Date().toISOString()
  const mergedSessions =
    draft.sessions.length > 0
      ? draft.sessions.map((draftSession, idx) => {
          const prevSession = base.sessions[idx]
          if (!prevSession) return draftSession
          return {
            ...draftSession,
            id: prevSession.id,
            googleEventId: prevSession.googleEventId,
            googleEventUrl: prevSession.googleEventUrl,
            googleSyncedAt: prevSession.googleSyncedAt,
            googleSyncFingerprint: prevSession.googleSyncFingerprint,
            attendeeResponses: prevSession.attendeeResponses,
          }
        })
      : base.sessions

  return {
    ...base,
    updatedAt: nowIso,
    issueDate: draft.issueDate || base.issueDate,
    status: draft.status || base.status,
    customerName: draft.customerName || base.customerName,
    customerPhone: draft.customerPhone || base.customerPhone,
    customerEmail:
      draft.customerEmail !== undefined ? draft.customerEmail : base.customerEmail,
    sessions: mergedSessions,
    items: draft.items.length > 0 ? draft.items : base.items,
    serviceDetails:
      draft.serviceDetails.length > 0
        ? draft.serviceDetails.join('\n')
        : base.serviceDetails,
    deposits: draft.deposits.length > 0 ? draft.deposits : base.deposits,
    internalNote: draft.internalNote || base.internalNote,
  }
}
