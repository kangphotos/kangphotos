import type { CrewPayout, TeamMember, Voucher } from '../types/studio'
import { getTodayISO } from './format'

export interface VietQrBankOption {
  code: string
  name: string
  shortName: string
}

export const VIETQR_BANKS: VietQrBankOption[] = [
  { code: 'MB', shortName: 'MB Bank', name: 'MB Bank — Ngân hàng Quân Đội' },
  { code: 'VCB', shortName: 'Vietcombank', name: 'Vietcombank — Ngoại Thương' },
  { code: 'TCB', shortName: 'Techcombank', name: 'Techcombank — Kỹ Thương' },
  { code: 'ACB', shortName: 'ACB', name: 'ACB — Á Châu' },
  { code: 'BIDV', shortName: 'BIDV', name: 'BIDV — Đầu Tư & Phát Triển' },
  { code: 'ICB', shortName: 'VietinBank', name: 'VietinBank — Công Thương' },
  { code: 'VPB', shortName: 'VPBank', name: 'VPBank — Việt Nam Thịnh Vượng' },
  { code: 'TPB', shortName: 'TPBank', name: 'TPBank — Tiên Phong' },
  { code: 'STB', shortName: 'Sacombank', name: 'Sacombank — Sài Gòn Thương Tín' },
  { code: 'VBA', shortName: 'Agribank', name: 'Agribank — Nông Nghiệp & PTNT' },
  { code: 'HDB', shortName: 'HDBank', name: 'HDBank — Phát Triển TP.HCM' },
  { code: 'VIB', shortName: 'VIB', name: 'VIB — Quốc Tế' },
  { code: 'SHB', shortName: 'SHB', name: 'SHB — Sài Gòn Hà Nội' },
  { code: 'OCB', shortName: 'OCB', name: 'OCB — Phương Đông' },
  { code: 'MSB', shortName: 'MSB', name: 'MSB — Hàng Hải' },
  { code: 'EIB', shortName: 'Eximbank', name: 'Eximbank — Xuất Nhập Khẩu' },
  { code: 'LPB', shortName: 'LPBank', name: 'LPBank — Lộc Phát Việt Nam' },
  { code: 'SEAB', shortName: 'SeABank', name: 'SeABank — Đông Nam Á' },
  { code: 'NAB', shortName: 'Nam A Bank', name: 'Nam A Bank — Nam Á' },
  { code: 'CAKE', shortName: 'CAKE', name: 'CAKE by VPBank' },
  { code: 'TIMO', shortName: 'Timo', name: 'Timo by BVBank' },
]

export function getBankLabel(bankCode?: string): string {
  if (!bankCode) return ''
  const found = VIETQR_BANKS.find(
    (b) => b.code.toLowerCase() === bankCode.trim().toLowerCase()
  )
  return found ? found.shortName : bankCode.trim().toUpperCase()
}

export function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
}

export function buildVietQrUrl(params: {
  bankBin?: string
  accountNumber?: string
  accountName?: string
  amount?: number
  addInfo?: string
}): string | null {
  const bank = (params.bankBin || '').trim()
  const account = (params.accountNumber || '').replace(/[\s.-]+/g, '').trim()
  if (!bank || !account) return null

  const query = new URLSearchParams()
  const roundedAmount = Math.max(0, Math.round(params.amount || 0))
  if (roundedAmount > 0) {
    query.set('amount', String(roundedAmount))
  }
  if (params.addInfo?.trim()) {
    query.set(
      'addInfo',
      stripVietnameseAccents(params.addInfo.trim()).slice(0, 60)
    )
  }
  if (params.accountName?.trim()) {
    query.set(
      'accountName',
      stripVietnameseAccents(params.accountName.trim()).toUpperCase()
    )
  }

  const qs = query.toString()
  return `https://img.vietqr.io/image/${encodeURIComponent(bank)}-${encodeURIComponent(account)}-compact2.png${qs ? `?${qs}` : ''}`
}

export function getVoucherShootDate(voucher: Voucher): string {
  const dated = (voucher.sessions ?? [])
    .map((s) => s.date)
    .filter(Boolean)
    .sort()
  return dated[0] || voucher.issueDate || getTodayISO()
}

export function payoutMatchesMember(
  payout: CrewPayout,
  member: TeamMember
): boolean {
  if (payout.memberId && payout.memberId === member.id) return true
  if (!payout.memberId && member.name.trim()) {
    return (
      payout.memberName.trim().toLowerCase() ===
      member.name.trim().toLowerCase()
    )
  }
  return false
}

export interface StaffPayrollEntry {
  voucher: Voucher
  payout: CrewPayout
  shootDate: string
  fee: number
  bonus: number
  totalAmount: number
}

export interface StaffMonthBucket {
  monthIndex: number // 0-11
  showCount: number
  totalAmount: number
  paidAmount: number
  unpaidAmount: number
}

export interface StaffMemberPayrollReport {
  entries: StaffPayrollEntry[]
  totalAmount: number
  paidAmount: number
  unpaidAmount: number
  showCount: number
  monthsInYear: StaffMonthBucket[]
  unloggedAssignedVouchers: Array<{ voucher: Voucher; shootDate: string }>
}

/**
 * Computes monthly (or whole-year / all-time) payroll entries and a 12-month breakdown
 * for a single staff member across all non-cancelled vouchers.
 */
export function computeStaffMemberPayroll(
  member: TeamMember,
  vouchers: Voucher[],
  year: number,
  monthIndex: number | null // 0-11 for specific month, null for all-time
): StaffMemberPayrollReport {
  const periodPrefix =
    monthIndex !== null
      ? `${year}-${String(monthIndex + 1).padStart(2, '0')}`
      : null
  const yearPrefix = `${year}-`

  const monthsInYear: StaffMonthBucket[] = Array.from({ length: 12 }, (_, i) => ({
    monthIndex: i,
    showCount: 0,
    totalAmount: 0,
    paidAmount: 0,
    unpaidAmount: 0,
  }))

  const entries: StaffPayrollEntry[] = []
  let totalAmount = 0
  let paidAmount = 0
  let unpaidAmount = 0

  const unloggedAssignedVouchers: Array<{ voucher: Voucher; shootDate: string }> =
    []

  for (const v of vouchers) {
    if (v.status === 'cancelled') continue
    const shootDate = getVoucherShootDate(v)
    const matchingPayouts = (v.crewPayouts ?? []).filter((p) =>
      payoutMatchesMember(p, member)
    )

    // Populate 12-month summary for the selected year
    if (shootDate.startsWith(yearPrefix)) {
      const mIdx = Number(shootDate.slice(5, 7)) - 1
      if (mIdx >= 0 && mIdx < 12) {
        const bucket = monthsInYear[mIdx]
        for (const p of matchingPayouts) {
          const fee = Math.max(0, Math.round(p.fee || 0))
          const bonus = Math.max(0, Math.round(p.bonus || 0))
          const amt = fee + bonus
          bucket.showCount += 1
          bucket.totalAmount += amt
          if (p.paid) bucket.paidAmount += amt
          else bucket.unpaidAmount += amt
        }
      }
    }

    // Filter for the selected period (single month or all-time)
    const inPeriod = periodPrefix ? shootDate.startsWith(periodPrefix) : true
    if (!inPeriod) continue

    for (const p of matchingPayouts) {
      const fee = Math.max(0, Math.round(p.fee || 0))
      const bonus = Math.max(0, Math.round(p.bonus || 0))
      const amt = fee + bonus
      entries.push({
        voucher: v,
        payout: p,
        shootDate,
        fee,
        bonus,
        totalAmount: amt,
      })
      totalAmount += amt
      if (p.paid) paidAmount += amt
      else unpaidAmount += amt
    }

    // Detect assigned shows in this period that have no payout logged yet
    if (matchingPayouts.length === 0) {
      const isAssigned = (v.sessions ?? []).some((s) =>
        (s.assignedMemberIds ?? []).includes(member.id)
      )
      if (isAssigned) {
        unloggedAssignedVouchers.push({ voucher: v, shootDate })
      }
    }
  }

  entries.sort(
    (a, b) =>
      b.shootDate.localeCompare(a.shootDate) ||
      b.voucher.code.localeCompare(a.voucher.code)
  )
  unloggedAssignedVouchers.sort((a, b) =>
    b.shootDate.localeCompare(a.shootDate)
  )

  return {
    entries,
    totalAmount,
    paidAmount,
    unpaidAmount,
    showCount: entries.length,
    monthsInYear,
    unloggedAssignedVouchers,
  }
}

export function getStaffInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'NV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/**
 * Compresses an uploaded QR image on an offscreen canvas (max 440px, white background)
 * so it remains sharp for banking scanners while staying tiny for localStorage & Cloud Sync.
 */
export function compressQrImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh mã QR.'))
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : ''
      if (!src) {
        reject(new Error('Tệp ảnh mã QR không hợp lệ.'))
        return
      }
      const img = new Image()
      img.onerror = () => reject(new Error('Không thể giải mã tệp ảnh.'))
      img.onload = () => {
        const maxDim = 440
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(src)
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.86))
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}
