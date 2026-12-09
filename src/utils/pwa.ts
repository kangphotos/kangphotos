export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
  prompt: () => Promise<void>
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  )
  const displayStandalone = window.matchMedia?.(
    '(display-mode: standalone)'
  ).matches
  return iosStandalone || Boolean(displayStandalone)
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent || ''
  const isClassicIos = /iPhone|iPad|iPod/i.test(ua)
  const isIpadOs =
    /Macintosh/i.test(ua) &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1
  return isClassicIos || isIpadOs
}

export async function registerPwaServiceWorker(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false
  }
  // Only register the precached build SW in production bundles
  if (import.meta.env.DEV) {
    return false
  }

  try {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`
    const registration = await navigator.serviceWorker.register(swUrl, {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none',
    })

    // Trigger background check for fresh deployments on GitHub Pages
    registration.update().catch(() => {})
    return true
  } catch (err) {
    console.warn('PWA Service Worker registration skipped:', err)
    return false
  }
}
