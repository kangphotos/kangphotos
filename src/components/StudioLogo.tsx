interface StudioLogoProps {
  logoDataUrl: string | null
  studioName: string
  size?: number
}

export function StudioLogo({
  logoDataUrl,
  studioName,
  size = 54,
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

  const label = (studioName || 'Kangphotos').trim()
  const displayWord =
    label.length <= 12
      ? label.charAt(0).toUpperCase() + label.slice(1).toLowerCase()
      : 'Kangphotos'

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
      <rect width="64" height="64" rx="12" fill="#09090B" />
      <text
        x="32"
        y="27"
        textAnchor="middle"
        fill="#E4E4E7"
        fontFamily="'Playfair Display', Georgia, serif"
        fontStyle="italic"
        fontSize="7.4"
        letterSpacing="0.2"
      >
        Taken by
      </text>
      <text
        x="32"
        y="40"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="'Playfair Display', Georgia, serif"
        fontWeight="700"
        fontSize="10"
        letterSpacing="-0.2"
      >
        {displayWord}
      </text>
    </svg>
  )
}
