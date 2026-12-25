import { storage } from '@wxt-dev/storage'

import type { Shape } from '@/lib/shapes'

/** The last format and language somebody chose. Null means the language spoken in the video. */
export type Settings = { shape: Shape; language: string | null }

export const settings = storage.defineItem<Settings>('local:settings', {
  fallback: { shape: 'Text', language: null },
  version: 1,
})
