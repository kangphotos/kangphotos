import { domToPng } from 'modern-screenshot'

function sanitizeFilename(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'phieu-xac-nhan'
  )
}

export async function exportVoucherToPng(
  element: HTMLElement,
  voucherCode: string,
  customerName?: string
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready
  }

  const naturalWidth = element.scrollWidth || 794
  const naturalHeight = element.scrollHeight || 1123

  const baseOptions = {
    scale: 2.5,
    width: naturalWidth,
    height: naturalHeight,
    backgroundColor: '#ffffff',
    timeout: 6000,
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      boxShadow: 'none',
      borderRadius: '0',
      margin: '0',
    } as Partial<CSSStyleDeclaration>,
  }

  let dataUrl: string
  try {
    dataUrl = await domToPng(element, baseOptions)
  } catch {
    // Fallback when external webfont stylesheet cannot be fetched (e.g. offline mode)
    dataUrl = await domToPng(element, {
      ...baseOptions,
      font: false,
    })
  }

  const namePart = customerName ? `-${sanitizeFilename(customerName)}` : ''
  const fileName = `${sanitizeFilename(voucherCode)}${namePart}.png`

  const link = document.createElement('a')
  link.download = fileName
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  return fileName
}

export function triggerPrintPdf(voucherCode: string, customerName?: string): void {
  const prevTitle = document.title
  const cleanTitle = [
    'Phieu-Xac-Nhan',
    voucherCode,
    customerName?.trim() || '',
  ]
    .filter(Boolean)
    .join(' - ')

  document.title = cleanTitle
  window.setTimeout(() => {
    window.print()
    window.setTimeout(() => {
      document.title = prevTitle
    }, 500)
  }, 80)
}
