import { useEffect, useRef } from 'react'
import QRCode from 'qrcode'

export function Qr({ value, size = 220, label }: { value: string; size?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) QRCode.toCanvas(ref.current, value, { width: size, margin: 0, errorCorrectionLevel: 'L', color: { dark: '#0D3A40', light: '#ffffff' } }).catch(() => {})
  }, [value, size])
  return <canvas ref={ref} role="img" aria-label={label ?? 'QR code de vérification'} />
}
