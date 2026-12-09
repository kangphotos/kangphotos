import type {
  PaymentMethod,
  Voucher,
  VoucherItem,
  VoucherStatus,
} from '../types/studio'

export const STATUS_META: Record<
  VoucherStatus,
  { label: string; badgeClass: string; color: string }
> = {
  pending: {
    label: 'Chờ đặt cọc',
    badgeClass: 'badge-pending',
    color: '#B45309',
  },
  deposited: {
    label: 'Đã đặt cọc',
    badgeClass: 'badge-deposited',
    color: '#9B2D9E',
  },
  shot: {
    label: 'Đã chụp — Hậu kỳ',
    badgeClass: 'badge-shot',
    color: '#2563EB',
  },
  completed: {
    label: 'Hoàn tất',
    badgeClass: 'badge-completed',
    color: '#15803D',
  },
  cancelled: {
    label: 'Đã huỷ',
    badgeClass: 'badge-cancelled',
    color: '#B91C1C',
  },
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  transfer: 'Chuyển khoản',
  cash: 'Tiền mặt',
  card: 'Quẹt thẻ',
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0
  return new Intl.NumberFormat('vi-VN').format(safe)
}

export function formatVND(amount: number): string {
  return `${formatNumber(amount)}\u00A0₫`
}

export function calculateLineTotal(item: Pick<VoucherItem, 'quantity' | 'unitPrice' | 'discount'>): number {
  const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0)
  const price = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0)
  const discount = Math.max(0, Number.isFinite(item.discount) ? item.discount : 0)
  return Math.max(0, Math.round(qty * price - discount))
}

export function calculateTotals(
  voucher: Pick<Voucher, 'items' | 'deposits'>
) {
  let subtotal = 0
  let totalDiscount = 0
  let grandTotal = 0

  const items = Array.isArray(voucher?.items) ? voucher.items : []
  const deposits = Array.isArray(voucher?.deposits) ? voucher.deposits : []

  for (const item of items) {
    const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0)
    const price = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0)
    const gross = Math.round(qty * price)
    const disc = Math.min(gross, Math.max(0, Math.round(item.discount || 0)))
    subtotal += gross
    totalDiscount += disc
    grandTotal += gross - disc
  }

  const totalDeposit = deposits.reduce(
    (sum, dep) => sum + Math.max(0, Math.round(dep.amount || 0)),
    0
  )
  const remaining = Math.max(0, grandTotal - totalDeposit)

  return {
    subtotal,
    totalDiscount,
    grandTotal,
    totalDeposit,
    remaining,
  }
}

export const EXPENSE_CATEGORIES = [
  'Di chuyển',
  'In ấn / Album',
  'Thuê thiết bị',
  'Ăn uống ekip',
  'Đạo cụ / Hoa',
  'Khác',
] as const

export function calculateShowFinance(
  voucher: Pick<Voucher, 'items' | 'deposits' | 'crewPayouts' | 'expenses'>
) {
  const totals = calculateTotals(voucher)
  const payouts = voucher.crewPayouts ?? []
  const expenses = voucher.expenses ?? []

  let crewCost = 0
  let crewPaid = 0
  for (const p of payouts) {
    const amount =
      Math.max(0, Math.round(p.fee || 0)) +
      Math.max(0, Math.round(p.bonus || 0))
    crewCost += amount
    if (p.paid) crewPaid += amount
  }
  const crewUnpaid = Math.max(0, crewCost - crewPaid)

  const expenseCost = expenses.reduce(
    (sum, ex) => sum + Math.max(0, Math.round(ex.amount || 0)),
    0
  )

  const totalCost = crewCost + expenseCost
  const netProfit = totals.grandTotal - totalCost
  const profitMargin =
    totals.grandTotal > 0
      ? Math.round((netProfit / totals.grandTotal) * 100)
      : 0

  return {
    ...totals,
    crewCost,
    crewPaid,
    crewUnpaid,
    expenseCost,
    totalCost,
    netProfit,
    profitMargin,
  }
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

export function formatFullDateVN(dateStr: string): string {
  if (!dateStr) return '—'
  const weekday = formatWeekdayVN(dateStr)
  const formatted = formatDateVN(dateStr)
  return weekday ? `${weekday}, ${formatted}` : formatted
}

export function formatTimeRange(startTime: string, endTime: string): string {
  const s = typeof startTime === 'string' ? startTime.trim() : ''
  const e = typeof endTime === 'string' ? endTime.trim() : ''
  if (s && e) return `${s} – ${e}`
  return s || e || '—'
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

export function generateVoucherCode(
  prefix: string,
  existingCodes: string[],
  issueDate?: string
): string {
  const baseDate = issueDate && issueDate.length >= 7 ? issueDate : getTodayISO()
  const ym = baseDate.slice(0, 7).replace('-', '')
  const cleanPrefix =
    (prefix || 'KP').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'KP'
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

export function hexToSoftTint(hex: string): string {
  const normalized = hex.trim().toLowerCase()
  if (normalized === '#9b2d9e' || normalized === '#932b9b') {
    return '#F8E7F9'
  }
  const clean = normalized.replace('#', '')
  if (!/^[0-9a-f]{6}$/.test(clean)) return '#F8E7F9'
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  // Blend 11% accent with 89% white for soft pastel tint
  const mix = (c: number) => Math.round(c * 0.11 + 255 * 0.89)
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`
}
