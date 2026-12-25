import { describe, expect, test } from 'vitest'

import { countWords, isChosen, textOf, toPieces, toSections, withoutSounds } from '@/lib/shapes'
import { chaptersIn } from '@/lib/youtube'
import { answerWith, canal } from './samples'

const video = { title: 'How a canal lock lifts a boat', link: 'https://www.youtube.com/watch?v=x' }
const sections = toSections(chaptersIn(answerWith(canal)))
const lines = (...texts: string[]) =>
  toSections([{ title: null, lines: texts.map((text, at) => ({ at: '0:0' + at, text })) }])
const texts = (...input: string[]) =>
  lines(...input).flatMap(({ paragraphs }) => paragraphs.map(({ text }) => text))

describe('sound tags', () => {
  test.each([
    ['[music]', ''],
    ['[♪♪♪]', ''],
    ['♪♪', ''],
    ['been [music] into the workshop', 'been into the workshop'],
    ['(Applause)', ''],
    ['(upbeat music playing)', ''],
    ['So, you know -- (Laughter) you get started', 'So, you know -- you get started'],
    ['(Rires) Vous commencez', 'Vous commencez'],
    ['（笑聲） 大學的時候', '大學的時候'],
    ['it costs (about) ten euros', 'it costs (about) ten euros'],
    ['the lock (built in 1790) still works', 'the lock (built in 1790) still works'],
    ['what the [ __ ] is that', 'what the [ __ ] is that'],
    ['ever seen." (Laughter) (Applause) That did not happen.', 'ever seen." That did not happen.'],
    ['(Laughter) (Applause)', ''],
    ['[sighs and gasps] So', 'So'],
    ['[MUSIC PLAYING]', ''],
    ['[Nope!]', '[Nope!]'],
    ['[This is a perfect time to work.]', '[This is a perfect time to work.]'],
    ['[Anna]: Good morning', '[Anna]: Good morning'],
    ['see figure [2]', 'see figure [2]'],
    ['two\nlines', 'two lines'],
  ])('%j becomes %j', (before, after) => {
    expect(withoutSounds(before)).toBe(after)
  })
})

describe('paragraphs', () => {
  test('join lines and end with a sentence', () => {
    const [first, second] = sections[0]!.paragraphs
    expect(first!.text).toMatch(/^Water runs downhill.*behind you\. For a long time/)
    expect(first!.text).toMatch(/on the way\.$/)
    expect(first!.at).toBe('0:06')
    expect(second).toEqual({ at: '0:35', text: 'Nobody enjoyed it, least of all the oxen.' })
  })
  test('start anew when another person speaks', () => {
    expect(sections[1]!.paragraphs.map(({ text }) => text).slice(1)).toEqual([
      'Is it pumped?',
      'No, the water comes from uphill because it wants to.',
    ])
  })
  test('stay readable without any punctuation', () => {
    const many = texts(...Array.from({ length: 60 }, () => 'words that never end in a full stop'))
    expect(many.length).toBeGreaterThan(2)
    for (const text of many) expect(text.length).toBeLessThan(800)
  })
  test('join Chinese and Japanese without spaces', () => {
    expect(texts('我主修政治學，', '這表示我必須')).toEqual(['我主修政治學，這表示我必須'])
  })
  test('are absent when there are only sounds', () => {
    expect(lines('[music]', '(Applause)')).toEqual([])
  })
})

describe('formats', () => {
  test('Text has words only', () => {
    const text = textOf(toPieces(sections, 'Text', video), 'all')
    expect(text).not.toMatch(/\d:\d\d|\[|Laughter|chapter|hills\n/i)
    expect(text.split('\n\n')).toHaveLength(5)
  })
  test('Timestamps start each paragraph with its time', () => {
    const paragraphs = textOf(toPieces(sections, 'Timestamps', video), 'all').split('\n\n')
    for (const paragraph of paragraphs) expect(paragraph).toMatch(/^\d:\d\d \S/)
  })
  test('Markdown has the title, the link and chapter headings', () => {
    const text = textOf(toPieces(sections, 'Markdown', video), 'all')
    expect(text).toMatch(
      /^# How a canal lock lifts a boat\nhttps:\/\/www\.youtube\.com\/watch\?v=x\n\n## The/,
    )
    expect(text).toContain('\n\n## Two gates and a box\n\nA lock is a box')
  })
  test('a chapter or a single piece can be taken alone', () => {
    const pieces = toPieces(sections, 'Markdown', video)
    expect(textOf(pieces, { section: 1 })).toMatch(
      /^## Two gates and a box\n\nA lock[^]*wants to\.$/,
    )
    expect(textOf(pieces, { piece: 1 })).toBe('## The problem with hills')
    expect(pieces.some((piece, index) => isChosen(null, piece, index))).toBe(false)
  })
})

test('words are counted in any script', () => {
  expect(countWords('A lock is a box.')).toBe(5)
  expect(countWords('大學的時候')).toBeGreaterThan(1)
})
