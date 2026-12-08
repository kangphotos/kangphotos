export type VoucherStatus =
  | 'pending'
  | 'deposited'
  | 'shot'
  | 'completed'
  | 'cancelled'

export type PaymentMethod = 'transfer' | 'cash' | 'card'

export type DiscountType = 'amount' | 'percent'

export interface VoucherItem {
  id: string
  name: string
  description: string
  unit: string
  quantity: number
  unitPrice: number
}

export interface Voucher {
  id: string
  code: string
  createdAt: string
  updatedAt: string
  issueDate: string // YYYY-MM-DD
  status: VoucherStatus

  // Customer info
  customerName: string
  customerPhone: string
  customerEmail: string
  customerAddress: string

  // Shooting schedule info
  shootDate: string // YYYY-MM-DD
  shootStartTime: string // HH:mm
  shootEndTime: string // HH:mm
  shootLocation: string
  photographer: string
  conceptNote: string

  // Line items & financials
  items: VoucherItem[]
  discountType: DiscountType
  discountValue: number
  depositAmount: number
  depositMethod: PaymentMethod
  depositDate: string // YYYY-MM-DD

  // Delivery & terms
  deliveryDate: string // YYYY-MM-DD
  terms: string
  internalNote: string
}

export interface ServicePreset {
  id: string
  category: string
  name: string
  description: string
  unit: string
  unitPrice: number
}

export interface StudioSettings {
  studioName: string
  tagline: string
  hotline: string
  email: string
  address: string
  website: string
  facebook: string
  logoDataUrl: string | null
  codePrefix: string
  defaultPhotographer: string
  defaultLocation: string
  representativeName: string

  // Bank & VietQR settings
  bankBin: string // e.g. '970436' (VCB), '970422' (MB), '970407' (TCB), '970415' (VietinBank)
  bankName: string
  bankAccountNumber: string
  bankAccountName: string
  showVietQR: boolean
  showStamp: boolean

  // Default terms
  defaultTerms: string
  footerThankYou: string
  servicePresets: ServicePreset[]
}

export type AppTab = 'editor' | 'vouchers' | 'schedule' | 'settings'
