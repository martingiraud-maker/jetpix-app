export function Logo({ color = '#0D3A40', mark = false, height = 32 }: { color?: string; mark?: boolean; height?: number }) {
  const vb = mark ? '0 0 120 120' : '0 0 420 120'
  const w = mark ? height : (height * 420) / 120
  return (
    <svg viewBox={vb} width={w} height={height} role="img" aria-label="JetPix">
      <g fill="none" stroke={color} strokeWidth="9" strokeLinecap="square">
        <path d="M10 38V10H38M82 10H110V38M110 82V110H82M38 110H10V82" />
      </g>
      <path fill={color} transform="translate(10 10) rotate(45 50 50)" d="M50 12C53 12 54.5 17 54.5 24V40L84 58V64L54.5 56L54 74L64 82V86L50 83L36 86V82L46 74L45.5 56L16 64V58L45.5 40V24C45.5 17 47 12 50 12Z" />
      <rect x="91" y="17" width="12" height="12" fill="#1FBF68" />
      {!mark && (
        <text x="136" y="84" fill={color} fontFamily="'Barlow Semi Condensed','Arial Narrow',Arial,sans-serif" fontWeight="800" fontSize="70" letterSpacing="-1">JETPIX</text>
      )}
    </svg>
  )
}
