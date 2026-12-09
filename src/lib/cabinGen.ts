// Générateur procédural de vues de cabine (équirectangulaires 2:1 et détails 4:3).
// Sert à essayer tout le parcours sans caméra 360°. Aucune image externe.
import type { DemoShot, ShotKind } from './types'

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`
}

function mix(hex: string, grey: number, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const m = (v: number) => Math.round(v * (1 - t) + grey * t)
  return `rgb(${m((n >> 16) & 255)},${m((n >> 8) & 255)},${m(n & 255)})`
}

/** Vue 360° équirectangulaire : x = cap (0–360°), y = site (+90° en haut). */
function drawPano(ctx: CanvasRenderingContext2D, W: number, H: number, slot: string, d: DemoShot) {
  const r = rng(d.seed)
  const leather = mix(d.tone, 128, d.wear * 0.35)
  const horizon = H / 2
  // Plafond
  const ceil = ctx.createLinearGradient(0, 0, 0, horizon)
  ceil.addColorStop(0, '#f4f1ea'); ceil.addColorStop(1, '#dcd6c8')
  ctx.fillStyle = ceil; ctx.fillRect(0, 0, W, horizon)
  // Bandeaux LED
  ctx.fillStyle = 'rgba(255,250,235,0.9)'
  for (const y of [H * 0.24, H * 0.3]) ctx.fillRect(0, y, W, H * 0.008)
  // Parois
  const wall = ctx.createLinearGradient(0, H * 0.32, 0, H * 0.62)
  wall.addColorStop(0, '#ece6da'); wall.addColorStop(1, '#cfc6b4')
  ctx.fillStyle = wall; ctx.fillRect(0, H * 0.32, W, H * 0.3)
  // Moquette (s'use avec le temps)
  const carpet = mix('#5b5348', 150, d.wear * 0.25)
  ctx.fillStyle = carpet; ctx.fillRect(0, H * 0.62, W, H * 0.38)
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`
    ctx.fillRect(r() * W, H * 0.62 + r() * H * 0.38, 2, 2)
  }
  if (d.wear > 0.3) {
    for (let i = 0; i < Math.round(d.wear * 14); i++) {
      ctx.fillStyle = `rgba(40,30,20,${0.12 + r() * 0.12})`
      ctx.beginPath(); ctx.ellipse(r() * W, H * (0.7 + r() * 0.25), 20 + r() * 50, 8 + r() * 18, 0, 0, Math.PI * 2); ctx.fill()
    }
  }
  // Hublots sur les deux flancs (caps 90° et 270°)
  for (const side of [0.25, 0.75]) {
    for (let k = -3; k <= 3; k++) {
      const x = side * W + k * W * 0.045
      ctx.fillStyle = '#c9c0ae'
      ctx.beginPath(); ctx.ellipse(x, H * 0.42, W * 0.014, H * 0.055, 0, 0, Math.PI * 2); ctx.fill()
      const sky = ctx.createLinearGradient(0, H * 0.37, 0, H * 0.47)
      sky.addColorStop(0, '#9fc6e6'); sky.addColorStop(1, '#e8f1f7')
      ctx.fillStyle = sky
      ctx.beginPath(); ctx.ellipse(x, H * 0.42, W * 0.01, H * 0.043, 0, 0, Math.PI * 2); ctx.fill()
    }
  }
  // Cloisons avant (cap 0/360) et arrière (cap 180) en placage
  const veneer = (cx: number, w: number) => {
    const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
    g.addColorStop(0, '#6b4a2e'); g.addColorStop(0.5, '#8a6440'); g.addColorStop(1, '#6b4a2e')
    ctx.fillStyle = g; ctx.fillRect(cx - w / 2, H * 0.3, w, H * 0.34)
    ctx.strokeStyle = 'rgba(40,24,10,0.25)'
    for (let i = 0; i < 30; i++) {
      ctx.beginPath(); ctx.moveTo(cx - w / 2 + r() * w, H * 0.3); ctx.lineTo(cx - w / 2 + r() * w, H * 0.64); ctx.stroke()
    }
  }
  veneer(W * 0.5, W * 0.12)
  veneer(0, W * 0.12); veneer(W, W * 0.12)

  if (slot === 'cockpit') {
    ctx.fillStyle = '#1c1f22'; ctx.fillRect(W * 0.38, H * 0.36, W * 0.24, H * 0.2)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#1f6f8b' : '#14303b'
      ctx.fillRect(W * (0.395 + i * 0.056), H * 0.39, W * 0.048, H * 0.09)
      ctx.fillStyle = '#1FBF68'; ctx.fillRect(W * (0.4 + i * 0.056), H * 0.45, W * 0.02, 3)
    }
    ctx.fillStyle = '#89a9c4'; ctx.fillRect(W * 0.4, H * 0.3, W * 0.2, H * 0.05)
  } else if (slot === 'lav') {
    ctx.fillStyle = '#e9edf0'; ctx.fillRect(W * 0.42, H * 0.34, W * 0.16, H * 0.16)
    ctx.fillStyle = '#b8c4cc'; ctx.fillRect(W * 0.44, H * 0.52, W * 0.12, H * 0.04)
  } else if (slot === 'entry') {
    ctx.fillStyle = '#d8d2c4'; ctx.fillRect(W * 0.2, H * 0.33, W * 0.06, H * 0.3)
    ctx.strokeStyle = '#a89f8c'; ctx.lineWidth = 4; ctx.strokeRect(W * 0.2, H * 0.33, W * 0.06, H * 0.3)
  }

  // Sièges / divan
  const seat = (cx: number, w: number) => {
    ctx.fillStyle = shade(leather.startsWith('#') ? leather : '#b89b72', 1)
    ctx.fillStyle = leather
    roundRect(ctx, cx - w / 2, H * 0.47, w, H * 0.17, 18); ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; roundRect(ctx, cx - w / 2, H * 0.59, w, H * 0.05, 12); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(cx - w / 2 + 10, H * 0.48, w - 20, 4)
    if (d.wear > 0.4) {
      ctx.strokeStyle = `rgba(255,255,255,${d.wear * 0.25})`; ctx.lineWidth = 2
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(cx - w / 3 + r() * w * 0.6, H * 0.52); ctx.lineTo(cx - w / 3 + r() * w * 0.6, H * 0.56); ctx.stroke() }
    }
  }
  if (slot === 'divan') {
    seat(W * 0.25, W * 0.22)
    seat(W * 0.75, W * 0.08)
  } else if (slot !== 'cockpit' && slot !== 'lav') {
    for (const c of [0.18, 0.32, 0.68, 0.82]) seat(W * c, W * 0.07)
    if (slot.startsWith('club')) {
      ctx.fillStyle = '#7a5838'
      for (const c of [0.25, 0.75]) { roundRect(ctx, W * c - W * 0.03, H * 0.5, W * 0.06, H * 0.03, 6); ctx.fill() }
    }
  }
  // Vignettage
  const v = ctx.createLinearGradient(0, 0, 0, H)
  v.addColorStop(0, 'rgba(0,0,0,0.08)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.2)')
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H)
}

function drawDetail(ctx: CanvasRenderingContext2D, W: number, H: number, slot: string, d: DemoShot, label: string) {
  const r = rng(d.seed)
  if (slot === 'd-seat') {
    ctx.fillStyle = mix(d.tone, 128, d.wear * 0.4); ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(0,0,0,${r() * 0.06})`; ctx.fillRect(r() * W, r() * H, 2, 2) }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 3
    for (const y of [H * 0.3, H * 0.7]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
    ctx.setLineDash([])
    for (let i = 0; i < Math.round(d.wear * 40); i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.2})`; ctx.lineWidth = 1 + r() * 2
      const x = r() * W, y = H * 0.35 + r() * H * 0.3
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 30 + r() * 80, y + (r() - 0.5) * 20); ctx.stroke()
    }
  } else if (slot === 'd-carpet') {
    ctx.fillStyle = mix('#6b6256', 150, d.wear * 0.3); ctx.fillRect(0, 0, W, H)
    // Motif tissé : losanges réguliers, bien visibles (la netteté est contrôlée à l'import)
    ctx.strokeStyle = 'rgba(30,24,16,0.55)'; ctx.lineWidth = 6
    for (let i = -H; i < W + H; i += 60) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + H, 0); ctx.stroke()
    }
    for (let i = 0; i < 30000; i++) { ctx.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0,${r() * 0.06})`; ctx.fillRect(r() * W, r() * H, 3, 3) }
    for (let i = 0; i < Math.round(d.wear * 10); i++) {
      ctx.fillStyle = `rgba(30,20,10,${0.15 + r() * 0.15})`
      ctx.beginPath(); ctx.ellipse(r() * W, r() * H, 40 + r() * 120, 20 + r() * 60, r() * 3, 0, Math.PI * 2); ctx.fill()
    }
  } else if (slot === 'd-veneer') {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#5e3f25'); g.addColorStop(1, '#9a7048'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 120; i++) {
      ctx.strokeStyle = `rgba(40,22,8,${0.1 + r() * 0.2})`; ctx.lineWidth = 1 + r() * 3
      const y = r() * H
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 60, W * 0.6, y + (r() - 0.5) * 60, W, y + (r() - 0.5) * 40); ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, H * 0.1, W, H * 0.08)
  } else if (slot === 'd-screens') {
    ctx.fillStyle = '#ddd6c8'; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#2b2f33'; roundRect(ctx, W * 0.08, H * 0.12, W * 0.84, H * 0.76, 20); ctx.fill()
    ctx.fillStyle = '#2c6f78'; roundRect(ctx, W * 0.1, H * 0.15, W * 0.8, H * 0.7, 16); ctx.fill()
    ctx.fillStyle = '#1FBF68'; ctx.font = `700 ${H * 0.08}px Inter, sans-serif`; ctx.fillText('CABIN · 21 °C', W * 0.16, H * 0.35)
    ctx.fillStyle = '#cfe9e0'; ctx.font = `${H * 0.05}px Inter, sans-serif`; ctx.fillText('Moving map  ·  Lights  ·  Media', W * 0.16, H * 0.5)
    for (let i = 0; i < Math.round(d.wear * 6); i++) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(W * (0.12 + r() * 0.7), H * (0.2 + r() * 0.6), 6, 6) }
  } else {
    // Plaque constructeur
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#c9ccd0'); g.addColorStop(1, '#9ea3a8'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#6f757b'; ctx.lineWidth = 8; ctx.strokeRect(W * 0.06, H * 0.08, W * 0.88, H * 0.84)
    ctx.fillStyle = '#2b2f33'
    const lines = label.split('\n')
    lines.forEach((l, i) => {
      ctx.font = `${i === 0 ? 700 : 600} ${H * (i === 0 ? 0.09 : 0.075)}px "Barlow Semi Condensed", Arial, sans-serif`
      ctx.fillText(l, W * 0.12, H * (0.26 + i * 0.16))
    })
    for (const [x, y] of [[0.1, 0.14], [0.9, 0.14], [0.1, 0.86], [0.9, 0.86]]) {
      ctx.fillStyle = '#7d838a'; ctx.beginPath(); ctx.arc(W * x, H * y, 12, 0, Math.PI * 2); ctx.fill()
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

export function renderDemoShot(slot: string, kind: ShotKind, d: DemoShot, plateText = '', size = 1): HTMLCanvasElement {
  const c = document.createElement('canvas')
  if (kind === 'pano') { c.width = 2048 * size; c.height = 1024 * size } else { c.width = 1600 * size; c.height = 1200 * size }
  const ctx = c.getContext('2d')!
  ctx.scale(size, size)
  const W = c.width / size, H = c.height / size
  if (kind === 'pano') drawPano(ctx, W, H, slot, d)
  else drawDetail(ctx, W, H, slot, d, plateText)
  return c
}

export function canvasToBlob(c: HTMLCanvasElement, q = 0.88): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Rendu impossible'))), 'image/jpeg', q))
}

const cache = new Map<string, string>()
/** URL d'objet mise en cache pour une vue de démo. */
export async function demoShotUrl(slot: string, kind: ShotKind, d: DemoShot, plateText = '', size = 1): Promise<string> {
  const k = `${slot}|${kind}|${d.seed}|${d.tone}|${d.wear}|${plateText}|${size}`
  const hit = cache.get(k)
  if (hit) return hit
  const url = URL.createObjectURL(await canvasToBlob(renderDemoShot(slot, kind, d, plateText, size)))
  cache.set(k, url)
  return url
}
