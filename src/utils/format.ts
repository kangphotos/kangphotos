import type {
  DiscountType,
  PaymentMethod,
  Voucher,
  VoucherStatus,
} from '../types/studio'

export const STATUS_META: Record<
  VoucherStatus,
  { label: string; stampText: string; badgeClass: string; color: string }
> = {
  pending: {
    label: 'Chờ đặt cọc',
    stampText: 'CHỜ XÁC NHẬN CỌC',
    badgeClass: 'badge-pending',
    color: '#B45309',
  },
  deposited: {
    label: 'Đã đặt cọc',
    stampText: 'ĐÃ XÁC NHẬN LỊCH',
    badgeClass: 'badge-deposited',
    color: '#0F766E',
  },
  shot: {
    label: 'Đã chụp — Chờ giao ảnh',
    stampText: 'ĐANG HẬU KỲ',
    badgeClass: 'badge-shot',
    color: '#3730A3',
  },
  completed: {
    label: 'Hoàn tất thanh toán',
    stampText: 'ĐÃ HOÀN TẤT',
    badgeClass: 'badge-completed',
    color: '#166534',
  },
  cancelled: {
    label: 'Đã huỷ',
    stampText: 'ĐÃ HUỶ PHIẾU',
    badgeClass: 'badge-cancelled',
    color: '#991B1B',
  },
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  transfer: 'Chuyển khoản ngân hàng',
  cash: 'Tiền mặt tại Studio',
  card: 'Quẹt thẻ / POS',
}

export const VIETNAM_BANKS = [
  { bin: '970422', name: 'MB Bank (Quân Đội)' },
  { bin: '970436', name: 'Vietcombank (VCB)' },
  { bin: '970407', name: 'Techcombank (TCB)' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970416', name: 'ACB (Á Châu)' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970405', name: 'Agribank' },
]

export function formatVND(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0
  return `${new Intl.NumberFormat('vi-VN').format(safe)}\u00A0₫`
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0
  return new Intl.NumberFormat('vi-VN').format(safe)
}

export function calculateTotals(voucher: Pick<Voucher, 'items' | 'discountType' | 'discountValue' | 'depositAmount'>) {
  const subtotal = voucher.items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
    0
  )

  const discountAmount = calculateDiscountAmount(
    subtotal,
    voucher.discountType,
    voucher.discountValue
  )
  const grandTotal = Math.max(0, subtotal - discountAmount)
  const deposit = Math.max(0, Math.min(voucher.depositAmount, grandTotal * 10))
  const remaining = Math.max(0, grandTotal - deposit)

  return {
    subtotal,
    discountAmount,
    grandTotal,
    deposit,
    remaining,
  }
}

export function calculateDiscountAmount(
  subtotal: number,
  discountType: DiscountType,
  discountValue: number
): number {
  const val = Math.max(0, Number.isFinite(discountValue) ? discountValue : 0)
  if (discountType === 'percent') {
    const pct = Math.min(100, val)
    return Math.round((subtotal * pct) / 100)
  }
  return Math.min(subtotal, Math.round(val))
}

export function formatDateVN(dateStr: string): string {
  if (!dateStr) return '—'
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const [y, m, d] = parts
  return `${d}/${m}/${y}`
}

export function formatWeekdayVN(dateStr: string): string {
  if (!dateStr) return ''
  const date = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  const days = [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ]
  return days[date.getDay()]
}

export function getTodayISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysISO(baseISO: string, days: number): string {
  const date = new Date(`${baseISO}T00:00:00`)
  if (Number.isNaN(date.getTime())) return baseISO
  date.setDate(date.getDate() + days)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function generateVoucherCode(prefix: string, existingCodes: string[]): string {
  const now = new Date()
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const cleanPrefix = (prefix || 'KP').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'KP'
  const base = `${cleanPrefix}-${ym}-`

  let maxNum = 0
  for (const code of existingCodes) {
    if (code.startsWith(base)) {
      const seq = Number.parseInt(code.slice(base.length), 10)
      if (!Number.isNaN(seq) && seq > maxNum) {
        maxNum = seq
      }
    }
  }
  return `${base}${String(maxNum + 1).padStart(3, '0')}`
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']

function readThreeDigits(num: number, isFirstGroup: boolean): string {
  const hundred = Math.floor(num / 100)
  const ten = Math.floor((num % 100) / 10)
  const unit = num % 10
  const parts: string[] = []

  if (hundred > 0 || !isFirstGroup) {
    parts.push(`${DIGITS[hundred]} trăm`)
  }

  if (ten > 1) {
    parts.push(`${DIGITS[ten]} mươi`)
    if (unit === 1) {
      parts.push('mốt')
    } else if (unit === 5) {
      parts.push('lăm')
    } else if (unit > 0) {
      parts.push(DIGITS[unit])
    }
  } else if (ten === 1) {
    parts.push('mười')
    if (unit === 5) {
      parts.push('lăm')
    } else if (unit > 0) {
      parts.push(DIGITS[unit])
    }
  } else if (ten === 0 && unit > 0) {
    if (hundred > 0 || !isFirstGroup) {
      parts.push('lẻ')
    }
    parts.push(DIGITS[unit])
  }

  return parts.join(' ')
}

export function numberToVietnameseWords(amount: number): string {
  const n = Math.round(Math.abs(amount))
  if (n === 0) return 'Không đồng'

  const scales = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ']
  const groups: number[] = []
  let temp = n
  while (temp > 0) {
    groups.push(temp % 1000)
    temp = Math.floor(temp / 1000)
  }

  const words: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]
    if (g > 0) {
      const isFirst = words.length === 0
      const text = readThreeDigits(g, isFirst)
      const scale = scales[i] ? ` ${scales[i]}` : ''
      words.push(`${text}${scale}`)
    }
  }

  const joined = words.join(' ').trim()
  const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1)
  return `${capitalized} đồng chẵn`
}
