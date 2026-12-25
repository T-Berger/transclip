import type { Chapter } from './youtube'

/*
 * Turns subtitle lines into text worth pasting. The popup shows these pieces one by one, and the
 * clipboard gets the same pieces with a blank line between them, so both always agree.
 */

export const shapes = ['Text', 'Timestamps', 'Markdown'] as const
export type Shape = (typeof shapes)[number]

export type Paragraph = { at: string; text: string }
export type Section = { title: string | null; paragraphs: Paragraph[] }
export type Piece = { text: string; kind: 'title' | 'heading' | 'paragraph'; section: number }
/** What is on the clipboard: everything, one chapter or one piece. */
export type Choice = 'all' | { section: number } | { piece: number }

const long = 300
const tooLong = 700
const sentenceEnd = /[.!?…。！？]["'”’»)\]]*$/
const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u

/** Chinese and Japanese lines join without a space. */
function join(before: string, after: string) {
  if (!before || !after) return before || after
  const tight = unspaced.test(before.at(-1)!) && unspaced.test(after[0]!)
  return before + (tight ? '' : ' ') + after
}

/**
 * Remove sound tags such as [music] or (Laughter), and keep words that only look like one:
 * - [Nope!] is text shown in the video. Sentences, numbers and names before a colon stay.
 * - [ __ ] is how YouTube writes a word it hides.
 * - Round brackets go only where they stand alone, because people also use them in sentences.
 */
export function withoutSounds(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .replace(
      /[[［【]\s?([^[\]［］【】_\d.!?:。！？]{1,40})[\]］】](?!\s?[:：])/g,
      (tag, inside: string) => (inside.trim().split(' ').length <= 4 ? ' ' : tag),
    )
    .replace(/^\s*[(（][^\s()（）]+(?: [^\s()（）]+){0,2}[)）]\s*$/, '')
    .replace(
      /(^|[.!?…。！？"”:,-]\s*)(?:[(（](?:\p{Lu}|\p{Lo})[^()（）\d.,!?]{1,24}[)）](?:\s+|$))+/gu,
      '$1 ',
    )
    .replace(/^[\s♪♫♬]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Join lines into paragraphs that end with a sentence where the subtitles have punctuation. */
export function toSections(chapters: Chapter[]): Section[] {
  return chapters.flatMap(({ title, lines }) => {
    const paragraphs: Paragraph[] = []
    let open: Paragraph | null = null
    const close = () => {
      if (open) paragraphs.push(open)
      open = null
    }
    for (const line of lines) {
      // Automatic subtitles write >> where another person starts to speak.
      const [same = '', ...others] = line.text.split(/(?:>>|&gt;&gt;)+/)
      for (const [index, part] of [same, ...others].entries()) {
        const text = withoutSounds(part)
        if (index > 0) close()
        if (!text) continue
        const now: Paragraph = open ?? { at: line.at, text: '' }
        now.text = join(now.text, text)
        open = now
        if ((now.text.length >= long && sentenceEnd.test(now.text)) || now.text.length >= tooLong) {
          close()
        }
      }
    }
    close()
    return paragraphs.length ? [{ title, paragraphs }] : []
  })
}

export function toPieces(
  sections: Section[],
  shape: Shape,
  video: { title: string; link: string },
): Piece[] {
  const pieces: Piece[] = []
  if (shape === 'Markdown') {
    pieces.push({ kind: 'title', section: -1, text: `# ${video.title}\n${video.link}` })
  }
  sections.forEach(({ title, paragraphs }, section) => {
    if (shape === 'Markdown' && title) {
      pieces.push({ kind: 'heading', section, text: '## ' + title })
    }
    for (const { at, text } of paragraphs) {
      const shown = shape === 'Timestamps' && at ? at + ' ' + text : text
      pieces.push({ kind: 'paragraph', section, text: shown })
    }
  })
  return pieces
}

export const isChosen = (choice: Choice | null, piece: Piece, index: number) =>
  choice === 'all' ||
  (choice !== null &&
    ('piece' in choice ? choice.piece === index : choice.section === piece.section))

export const textOf = (pieces: Piece[], choice: Choice) =>
  pieces
    .filter((piece, index) => isChosen(choice, piece, index))
    .map((piece) => piece.text)
    .join('\n\n')

const words = new Intl.Segmenter(undefined, { granularity: 'word' })
export function countWords(text: string) {
  let count = 0
  for (const { isWordLike } of words.segment(text)) if (isWordLike) count += 1
  return count
}
