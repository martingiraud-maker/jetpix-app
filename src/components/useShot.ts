import { useEffect, useState } from 'react'
import { getImage } from '../lib/store/db'
import { demoShotUrl } from '../lib/cabinGen'
import type { CaptureFile } from '../lib/types'

/** URL d'affichage d'une vue : aperçu stocké, ou rendu de démonstration. */
export function useShotUrl(file: CaptureFile | undefined, plateText = '', size = 1): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    let revoke: string | null = null
    setUrl(null)
    if (!file) return
    ;(async () => {
      if (file.imageKey) {
        const b = await getImage(file.imageKey)
        if (b && alive) { revoke = URL.createObjectURL(b); setUrl(revoke) }
      } else if (file.demo) {
        const u = await demoShotUrl(file.slot, file.kind, file.demo, plateText, size)
        if (alive) setUrl(u)
      }
    })()
    return () => { alive = false; if (revoke) URL.revokeObjectURL(revoke) }
  }, [file?.imageKey, file?.demo?.seed, file?.slot, plateText, size])
  return url
}
