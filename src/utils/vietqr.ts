import QRCode from 'qrcode'
import type { StudioSettings } from '../types/studio'

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0')
  return `${id}${len}${value}`
}

function crc16CcittFalse(input: string): string {
  let crc = 0xffff
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff
      } else {
        crc = (crc << 1) & 0xffff
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function toAsciiClean(str: string, maxLen: number): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

/**
 * Build standard EMVCo / NAPAS247 VietQR payload string.
 * Scannable by Vietnamese banking apps (VCB, MB, TCB, BIDV, VietinBank, ACB, etc.)
 * and rendered 100% offline with zero CORS issues during PNG export.
 */
export function buildVietQRPayload(
  bankBin: string,
  accountNumber: string,
  amount: number,
  description: string
): string | null {
  const cleanBin = bankBin.replace(/\D/g, '')
  const cleanAcc = accountNumber.replace(/\s+/g, '')
  if (cleanBin.length < 6 || !cleanAcc) return null

  const cleanAmount = Math.max(0, Math.round(amount))
  const cleanDesc = toAsciiClean(description, 45)

  const beneficiary = tlv('00', cleanBin) + tlv('01', cleanAcc)
  const merchantAccount =
    tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA')

  let payload =
    tlv('00', '01') +
    tlv('01', cleanAmount > 0 ? '12' : '11') +
    tlv('38', merchantAccount) +
    tlv('53', '704')

  if (cleanAmount > 0) {
    payload += tlv('54', String(cleanAmount))
  }

  payload += tlv('58', 'VN')

  if (cleanDesc) {
    payload += tlv('62', tlv('08', cleanDesc))
  }

  const bodyWithCrcTag = `${payload}6304`
  const crc = crc16CcittFalse(bodyWithCrcTag)
  return `${bodyWithCrcTag}${crc}`
}

export async function generateVietQRDataUrl(
  settings: StudioSettings,
  amount: number,
  voucherCode: string
): Promise<string | null> {
  if (!settings.showVietQR) return null
  const payload = buildVietQRPayload(
    settings.bankBin,
    settings.bankAccountNumber,
    amount,
    `Thanh toan ${voucherCode}`
  )
  if (!payload) return null

  return QRCode.toDataURL(payload, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1C1B19',
      light: '#FFFFFF',
    },
  })
}
