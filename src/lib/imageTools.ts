// Contrôles automatiques à l'import : format 360°, exposition, netteté, heure et n° de série caméra (EXIF).
import exifr from 'exifr'
import type { ShotKind } from './types'

export interface ImageCheck {
  width: number
  height: number
  takenAt: number
  source: 'exif' | 'file'
  cameraSerial?: string
  cameraModel?: string
  exposure: number // luminance moyenne 0–255
  sharpness: number // variance du laplacien (sur image réduite)
  problems: string[]
  warnings: string[]
}

export async function inspectImage(file: File, kind: ShotKind): Promise<ImageCheck> {
  const problems: string[] = []
  const warnings: string[] = []
  let takenAt = file.lastModified || Date.now()
  let source: 'exif' | 'file' = 'file'
  let cameraSerial: string | undefined
  let cameraModel: string | undefined
  try {
    const x = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate', 'SerialNumber', 'BodySerialNumber', 'InternalSerialNumber', 'Model', 'Make'])
    const dt: Date | undefined = x?.DateTimeOriginal ?? x?.CreateDate
    if (dt instanceof Date && !isNaN(dt.getTime())) { takenAt = dt.getTime(); source = 'exif' }
    cameraSerial = x?.BodySerialNumber ?? x?.SerialNumber ?? x?.InternalSerialNumber
    cameraModel = [x?.Make, x?.Model].filter(Boolean).join(' ') || undefined
  } catch { /* pas d'EXIF : on garde l'heure du fichier */ }

  const bmp = await createImageBitmap(file)
  const { width, height } = bmp
  const ratio = width / height
  if (kind === 'pano' && Math.abs(ratio - 2) > 0.05) problems.push(`Pas une vue 360° équirectangulaire (format ${ratio.toFixed(2)}:1, attendu 2:1).`)
  if (kind === 'pano' && width < 2000) warnings.push('Résolution faible pour une vue 360°.')

  // Analyse sur une version réduite (256 px de large)
  const w = 256, h = Math.max(1, Math.round((256 * height) / width))
  const c = new OffscreenCanvas(w, h)
  const ctx = c.getContext('2d')!
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const px = ctx.getImageData(0, 0, w, h).data
  const lum = new Float32Array(w * h)
  let sum = 0
  for (let i = 0; i < w * h; i++) {
    const l = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]
    lum[i] = l; sum += l
  }
  const exposure = sum / (w * h)
  let lapSum = 0, lapSq = 0, n = 0
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x
    const v = 4 * lum[i] - lum[i - 1] - lum[i + 1] - lum[i - w] - lum[i + w]
    lapSum += v; lapSq += v * v; n++
  }
  const sharpness = n ? lapSq / n - (lapSum / n) ** 2 : 0
  if (exposure < 45) problems.push('Image trop sombre : allumez l’éclairage cabine.')
  else if (exposure > 225) problems.push('Image surexposée.')
  if (sharpness < 12) problems.push('Image floue.')
  else if (sharpness < 30) warnings.push('Netteté limite.')

  return { width, height, takenAt, source, cameraSerial, cameraModel, exposure, sharpness, problems, warnings }
}

/** Aperçu réduit stocké localement (l'original n'est jamais modifié : seule son empreinte compte). */
export async function makePreview(file: Blob, maxW: number): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, maxW / bmp.width)
  const c = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale))
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
}
