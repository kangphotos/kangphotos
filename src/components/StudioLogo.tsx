interface StudioLogoProps {
  logoDataUrl: string | null
  studioName: string
  size?: number
}

export function StudioLogo({
  logoDataUrl,
  studioName,
  size = 52,
}: StudioLogoProps) {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt={studioName}
        className="studio-logo-img"
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={studioName}
      className="studio-logo-svg"
    >
      <rect width="64" height="64" rx="12" fill="#1C1B19" />
      <rect
        x="4.5"
        y="4.5"
        width="55"
        height="55"
        rx="8.5"
        stroke="#C5A068"
        strokeWidth="1.25"
        strokeOpacity="0.8"
      />
      <circle cx="32" cy="32" r="16.5" stroke="#C5A068" strokeWidth="1.35" />
      <path
        d="M25.5 22.5V41.5M25.5 32L37.5 22.5M30.5 28.2L39 41.5"
        stroke="#FBF8F3"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
