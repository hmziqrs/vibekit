import { estimateReadingTime } from '$lib/reading-time'
import { describe, expect, it } from 'vitest'

describe('estimateReadingTime', () => {
  it('returns at least 1 minute for empty or missing content', () => {
    expect(estimateReadingTime(null)).toBe(1)
    expect(estimateReadingTime(undefined)).toBe(1)
    expect(estimateReadingTime('')).toBe(1)
    expect(estimateReadingTime('   ')).toBe(1)
  })

  it('returns 1 minute for short content', () => {
    expect(estimateReadingTime('Hello world, this is a short article.')).toBe(1)
  })

  it('estimates from plain text at ~200 words per minute', () => {
    const words = Array.from({ length: 600 }, (_, i) => `word${i}`).join(' ')
    expect(estimateReadingTime(words)).toBe(3)
  })

  it('strips HTML tags before counting', () => {
    const paragraph = '<p>word</p>'.repeat(200).replace(/><p>/g, '> <p>')
    // 200 words regardless of markup
    expect(estimateReadingTime(paragraph)).toBe(1)
    const words = Array.from({ length: 400 }, (_, i) => `w${i}`).join(' ')
    const html = `<div><p>${words}</p><script>var x = 'not counted as words ideally but is text'</script></div>`
    // 400+ words -> 3 minutes with the script text included (tags themselves are stripped)
    expect(estimateReadingTime(html)).toBeGreaterThanOrEqual(2)
  })

  it('rounds up partial minutes', () => {
    const words = Array.from({ length: 201 }, (_, i) => `w${i}`).join(' ')
    expect(estimateReadingTime(words)).toBe(2)
  })
})
