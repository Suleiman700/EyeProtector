import { globalShortcut } from 'electron'

const DONE_KEYS = ['Space', 'Return']

/**
 * Held back briefly so a Space/Enter from someone mid-sentence when the overlay
 * appears still reaches their app instead of instantly dismissing it.
 */
export const DONE_KEYS_DELAY_MS = 700

/**
 * Space/Enter hide an overlay early but count it as completed in Insights
 * (unlike ESC, which records a skip). Global shortcuts, as overlays never take
 * focus. Returns a function that releases the keys; safe to call repeatedly.
 */
export function holdDoneShortcut(onDone: () => void): () => void {
  let held: string[] = []
  const timer = setTimeout(() => {
    held = DONE_KEYS.filter((key) => globalShortcut.register(key, onDone))
  }, DONE_KEYS_DELAY_MS)
  return () => {
    clearTimeout(timer)
    for (const key of held) globalShortcut.unregister(key)
    held = []
  }
}
