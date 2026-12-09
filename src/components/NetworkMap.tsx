// Carte schématique du réseau de stations (projection équirectangulaire sur l'Europe de l'Ouest).
// Les stations hors cadre (Golfe) sont signalées au bord, dans leur direction.
import type { Station } from '../lib/types'

const BOX = { lon0: -12, lon1: 14, lat0: 36, lat1: 53.5 }
const LEFT = new Set(['LPCS', 'LEBL'])

export function NetworkMap({ stations, dark = true }: { stations: Station[]; dark?: boolean }) {
  const W = 800, H = 520
  const x = (lon: number) => ((lon - BOX.lon0) / (BOX.lon1 - BOX.lon0)) * W
  const y = (lat: number) => ((BOX.lat1 - lat) / (BOX.lat1 - BOX.lat0)) * H
  const inside = (s: Station) => s.lon >= BOX.lon0 && s.lon <= BOX.lon1 && s.lat >= BOX.lat0 && s.lat <= BOX.lat1
  const hub = stations.find((s) => s.code === 'LPPT')
  const ink = dark ? 'rgba(255,255,255,' : 'rgba(13,58,64,'
  const far = stations.filter((s) => !inside(s))
  return (
    <div className="netmap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Réseau de stations JetPix">
        <defs>
          <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill={`${ink}0.16)`} />
          </pattern>
          <radialGradient id="glow"><stop offset="0" stopColor="#1FBF68" stopOpacity="0.55" /><stop offset="1" stopColor="#1FBF68" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#dots)" />
        {hub && stations.filter((s) => s !== hub && inside(s)).map((s) => {
          const x1 = x(hub.lon), y1 = y(hub.lat), x2 = x(s.lon), y2 = y(s.lat)
          const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.22
          return <path key={s.code} d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`} fill="none" stroke={s.active ? '#1FBF68' : `${ink}0.35)`} strokeWidth={s.active ? 2 : 1.4} strokeDasharray={s.active ? undefined : '5 7'} opacity={s.active ? 0.75 : 1} />
        })}
        {hub && far.map((s, i) => {
          const ey = H - 60 - i * 40
          return (
            <g key={s.code}>
              <path d={`M${x(hub.lon)},${y(hub.lat)} Q${W * 0.55},${H * 0.98} ${W - 26},${ey}`} fill="none" stroke={`${ink}0.35)`} strokeWidth="1.4" strokeDasharray="5 7" />
              <rect x={W - 32} y={ey - 6} width="12" height="12" fill={dark ? '#0D3A40' : '#fff'} stroke={`${ink}0.6)`} strokeWidth="2" />
              <text x={W - 40} y={ey - 10} textAnchor="end" fill={dark ? '#fff' : '#0D3A40'} fontSize="18" fontWeight="700" fontFamily="var(--display)">{s.code} →</text>
              <text x={W - 40} y={ey + 8} textAnchor="end" fill={`${ink}0.6)`} fontSize="14" fontFamily="var(--body)">{s.city}, {s.active ? 'active' : 'en ouverture'}</text>
            </g>
          )
        })}
        {stations.filter(inside).map((s) => {
          const cx = x(s.lon), cy = y(s.lat)
          const right = !LEFT.has(s.code)
          return (
            <g key={s.code}>
              {s.active && <circle cx={cx} cy={cy} r={26} fill="url(#glow)" />}
              <rect x={cx - 7} y={cy - 7} width="14" height="14" fill={s.active ? '#1FBF68' : dark ? '#0D3A40' : '#fff'} stroke={s.active ? 'none' : `${ink}0.6)`} strokeWidth="2" />
              <text x={right ? cx + 16 : cx - 16} y={cy + 1} textAnchor={right ? 'start' : 'end'} fill={dark ? '#fff' : '#0D3A40'} fontSize="20" fontWeight="700" fontFamily="var(--display)">{s.code}</text>
              <text x={right ? cx + 16 : cx - 16} y={cy + 19} textAnchor={right ? 'start' : 'end'} fill={`${ink}0.6)`} fontSize="14" fontFamily="var(--body)">{s.city}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
