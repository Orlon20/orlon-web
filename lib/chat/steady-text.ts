/**
 * The pace at which a streaming reply is shown.
 *
 * Providers send text in bursts: nothing for a moment, then half a sentence.
 * Shown as it lands, a reply stutters. Instead the words already received are
 * written out evenly, always in reading order, and faster the more of them
 * are waiting, so the screen is never far behind the model.
 */

/** Characters per millisecond when only a little is waiting. */
const CALM = 0.09
/** Whatever is waiting is on screen within about this long. */
const CATCH_UP_MS = 320
/** Once the reply is complete there is nothing left to pace. */
const FINISH_MS = 140

/** A word still arriving is held back, unless it is this long already. */
const LONG_WORD = 24

// Chinese, Japanese and Thai put no spaces between words: step by character.
const UNSPACED =
  /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/

/** The end of the word at or after `from`, with any space before it. */
export function wordEnd(text: string, from: number): number {
  let at = from
  while (at < text.length && /\s/.test(text[at])) at++
  if (at < text.length && UNSPACED.test(text[at])) return at + 1
  while (at < text.length && !/\s/.test(text[at]) && !UNSPACED.test(text[at]))
    at++
  return at
}

/** How much to show after `elapsed` ms, when `shown` characters were. */
export function nextLength(
  text: string,
  shown: number,
  elapsed: number,
  complete: boolean
): number {
  const waiting = text.length - shown
  if (waiting <= 0) return text.length
  const speed = complete
    ? Math.max(CALM * 6, waiting / FINISH_MS)
    : Math.max(CALM, waiting / CATCH_UP_MS)
  const reach = shown + speed * elapsed
  // Only whole words: half a word would flicker as it is completed.
  let end = shown
  for (;;) {
    const next = wordEnd(text, end)
    if (next === end || next > reach) break
    const arriving =
      !complete && next === text.length && !UNSPACED.test(text[next - 1])
    if (arriving && next - end < LONG_WORD && !/\s$/.test(text)) break
    end = next
  }
  return end
}
