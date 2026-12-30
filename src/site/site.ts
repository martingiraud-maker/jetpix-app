import './site.css'
import neuf from './img/cabine-neuve.webp'
import neufM from './img/cabine-neuve-m.webp'
import ancien from './img/cabine-ancienne.webp'
import photoSrc from './img/photo.webp'
import { ouvrirCabine, type Cabine } from './cabine'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const doux = (t: number) => t * t * (3 - 2 * t)

/* ---------- menu ---------- */
const root = document.documentElement, burger = $('burger'), sheet = $('sheet')
const menu = (on: boolean) => { root.classList.toggle('menu', on); burger.setAttribute('aria-expanded', String(on)); sheet.inert = !on }
burger.onclick = () => menu(!root.classList.contains('menu'))
sheet.onclick = (e) => { if ((e.target as Element).closest('a')) menu(false) }
addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false) })

/* ---------- dates ---------- */
const jour = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
document.querySelector('[data-date]')!.textContent = jour
document.querySelector('[data-stamp]')!.textContent = `Le Bourget, ${jour}, 14:08`

/* ---------- la cabine ---------- */
const stage = $('stage'), hero = $('hero'), vol = $('top'), wipe = $('wipe'), hd = $('hd'), reg = $<HTMLInputElement>('reg'), hint = $('hint')
let cab: Cabine | null = null
const REPOS = innerWidth < innerHeight ? -.1 : 0 // en portrait, la plaque reste dans le cadre
let yaw = REPOS, pitch = -.05, ty = REPOS, tp = -.05, zoom = 1, tz = 1, touche = false, drag: { x: number; y: number; yaw: number; pitch: number } | null = null
const PLAQUE = { yaw: -.2255, pitch: .0335 }

const nom = () => reg.value.trim().toUpperCase() || 'F-HJPX'
const graver = () => { cab?.graver(nom()); document.querySelector('[data-reg]')!.textContent = nom() }
reg.oninput = graver
$('immat').onsubmit = (e) => {
  e.preventDefault(); reg.blur(); graver()
  root.classList.add('abord'); touche = true
  ty = PLAQUE.yaw; tp = PLAQUE.pitch; tz = .42
  const lien = document.createElement('a'); lien.href = '#s1'; lien.textContent = 'Faites le tour'
  hint.replaceChildren(`Bienvenue à bord de ${nom()}. `, lien)
  setTimeout(() => { if (tz === .42) { tz = 1; ty = REPOS; tp = -.05; root.classList.remove('abord') } }, calme ? 6000 : 4200)
}
const relacher = () => { if (tz !== 1) { tz = 1; root.classList.remove('abord') } }

stage.addEventListener('pointerdown', (e) => { if (e.button) return; relacher(); touche = true; drag = { x: e.clientX, y: e.clientY, yaw: ty, pitch: tp }; stage.setPointerCapture(e.pointerId); stage.classList.add('drag') })
stage.addEventListener('pointermove', (e) => {
  if (!drag) return
  const k = 1.5 / Math.max(stage.clientWidth, 700)
  ty = drag.yaw - (e.clientX - drag.x) * k
  if (e.pointerType === 'mouse') tp = clamp(drag.pitch + (e.clientY - drag.y) * k, -.45, .45)
})
for (const t of ['pointerup', 'pointercancel'] as const) stage.addEventListener(t, () => { drag = null; stage.classList.remove('drag') })
addEventListener('keydown', (e) => {
  if (document.activeElement !== document.body || !visible) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { touche = true; ty += e.key === 'ArrowLeft' ? -.25 : .25 }
})

/* le défilement fait passer l'ancienne cabine, puis ramène la vraie */
let visible = true, bord: [number, number] = [1, 1]
const lire = () => {
  const h = innerHeight, y = scrollY - vol.offsetTop
  hd.classList.toggle('on', scrollY > vol.offsetTop + vol.offsetHeight - 70)
  visible = y < vol.offsetHeight
  const s1 = $('s1').offsetTop, s2 = $('s2').offsetTop
  const a = doux(clamp((y - (s1 - h * .75)) / (h * .7))), b = doux(clamp((y - (s2 - h * .55)) / (h * .75)))
  bord = [1 - a, 1 - b]
  const ligne = b > 0 ? bord[1] : bord[0], montre = (a > 0 && a < 1) || (b > 0 && b < 1)
  wipe.style.opacity = montre ? '1' : '0'; wipe.style.left = `${ligne * 100}%`
  const [g, d] = wipe.querySelectorAll('span'); g.textContent = b > 0 ? 'Dans l’annonce' : 'À bord, aujourd’hui'; d.textContent = b > 0 ? 'À bord, aujourd’hui' : 'Dans l’annonce'
  $('shade').style.opacity = String(1 - .5 * clamp(y / h))
  if (y > h * .3) relacher()
  hero.style.opacity = String(1 - clamp(y / (h * .55)))
  hero.inert = y > h * .5
}
addEventListener('scroll', lire, { passive: true }); addEventListener('resize', lire); lire()

const image = (t: number) => {
  if (cab && visible) {
    const flot = calme || touche ? 0 : Math.sin(t / 5200) * .16
    const k = calme ? 1 : .07
    yaw += (ty + flot - yaw) * k; pitch += (tp - pitch) * k; zoom += (tz - zoom) * (calme ? 1 : .045)
    cab.yaw = yaw; cab.pitch = pitch; cab.zoom = zoom; cab.wipe = bord
    cab.dessiner()
  }
  requestAnimationFrame(image)
}
const petit = Math.min(screen.width, screen.height) < 600
Promise.all([ouvrirCabine($<HTMLCanvasElement>('cabine'), petit ? neufM : neuf, ancien), document.fonts.load('600 100px "Inter Tight"')]).then(([c]) => {
  if (!c) return
  cab = c; graver(); requestAnimationFrame(image); $('cabine').classList.add('on')
}).catch(() => {})

/* ---------- essayez de tricher ---------- */
const pc = $<HTMLCanvasElement>('photo'), px = pc.getContext('2d', { willReadFrequently: true })!
const sceau = $('sceau'), etat = $('etat'), detail = $('detail'), code = $('hash'), remettre = $<HTMLButtonElement>('remettre')
let original: ImageData | null = null, rondes: [number, number][] = [], tour = 0
const empreinte = async (d: ImageData) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', d.data)), (b) => b.toString(16).padStart(2, '0')).join('')
const lisible = (h: string) => h.slice(0, 32).replace(/(.{4})/g, '$1 ').trim()

async function verifier() {
  if (!original) return
  const n = ++tour, cur = px.getImageData(0, 0, pc.width, pc.height)
  let diff = 0
  const a = new Uint32Array(original.data.buffer), b = new Uint32Array(cur.data.buffer)
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++
  const h = await empreinte(cur)
  if (n !== tour) return
  sceau.dataset.ok = diff ? '0' : '1'
  etat.textContent = diff ? 'Sceau rompu' : 'Sceau valide'
  detail.textContent = diff ? `${diff.toLocaleString('fr-FR')} pixels modifiés sur ${a.length.toLocaleString('fr-FR')}. L'acheteur le voit tout de suite.` : "Aucun pixel n'a changé depuis la prise de vue."
  code.textContent = lisible(h); remettre.hidden = !diff
  // les repères sont dessinés après le calcul, ils ne comptent pas dans l'empreinte
  px.strokeStyle = '#fff'; px.lineWidth = 3
  for (const [x, y] of rondes) { px.beginPath(); px.arc(x, y, 46, 0, 7); px.stroke() }
  propre = cur
}
let propre: ImageData | null = null
function retoucher(x: number, y: number) {
  if (!original || !propre) return
  px.putImageData(propre, 0, 0)
  const R = 42, S = 6, src = px.getImageData(x - R, y - R, 2 * R, 2 * R), out = new ImageData(new Uint8ClampedArray(src.data), 2 * R, 2 * R)
  // tampon : recopie la matière voisine, avec un bord fondu
  const ox = x > pc.width - 3 * R - S ? -2 * R : 2 * R, v = px.getImageData(x - R + ox, y - R, 2 * R, 2 * R)
  for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) {
    const m = clamp((R - Math.hypot(i - R, j - R)) / 12), k = (j * 2 * R + i) * 4
    for (let c = 0; c < 3; c++) out.data[k + c] = src.data[k + c] * (1 - m) + v.data[k + c] * m
  }
  px.putImageData(out, x - R, y - R); rondes.push([x, y]); void verifier()
}
pc.addEventListener('click', (e) => {
  const r = pc.getBoundingClientRect(), k = Math.max(r.width / pc.width, r.height / pc.height)
  retoucher(Math.round(clamp((e.clientX - r.left - (r.width - pc.width * k) / 2) / k, 44, pc.width - 44)), Math.round(clamp((e.clientY - r.top - (r.height - pc.height * k) / 2) / k, 44, pc.height - 44)))
})
$('retouche').onclick = () => retoucher(560 + Math.round(Math.random() * 160), 300 + Math.round(Math.random() * 260))
remettre.onclick = () => { if (original) { rondes = []; px.putImageData(original, 0, 0); void verifier() } }
const im = new Image(); im.onload = () => { px.drawImage(im, 0, 0, pc.width, pc.height); original = propre = px.getImageData(0, 0, pc.width, pc.height); void verifier() }; im.src = photoSrc

/* ---------- le plan ---------- */
const POINTS: [number, number, string][] = [
  [97, 15, 'La plaque du constructeur, avec le numéro de série'], [97, 50, "L'entrée, en 360°"], [97, 84, 'Le cockpit, en 360°'], [59, 50, 'Le club avant, en 360°'],
  [27, 50, 'Le club arrière, en 360°'], [20, 33, 'Le divan, en 360°'], [2.4, 50, 'Les toilettes, en 360°'], [79, 72, 'La sellerie, de près'],
  [90, 50, 'La moquette, là où tout le monde passe'], [59, 80, 'Les placages, en lumière rasante'], [9, 74, 'Les écrans, allumés'],
]
const plan = $('plan'), leg = $('leg'), debut = leg.textContent!
const pts = POINTS.map(([x, y, t], i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pt on'; b.style.left = x + '%'; b.style.top = y + '%'; b.setAttribute('aria-label', t)
  const dire = () => { clearInterval(horloge); pts.forEach((p) => p.classList.add("on")); pts.forEach((p, j) => p.classList.toggle('cur', j === i)); leg.textContent = t }
  b.onpointerenter = dire; b.onfocus = dire; b.onclick = dire
  plan.append(b); return b
})
let horloge = 0
if (!calme) new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return
  o.disconnect(); let i = 0; pts.forEach((p) => p.classList.remove('on'))
  horloge = window.setInterval(() => {
    pts.forEach((p, j) => { p.classList.toggle('cur', j === i); p.classList.toggle('on', j <= i) })
    if (i < POINTS.length) { const m = (i + 1) * 480 / 11; leg.textContent = `${Math.floor(m / 60)} min ${String(Math.floor(m % 60)).padStart(2, '0')} · ${POINTS[i][2]}`; i++ } else { leg.textContent = debut; clearInterval(horloge) }
  }, 750)
}, { threshold: .6 }).observe(plan)
