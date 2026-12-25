import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import { Button } from '@/components/ui/button'
import { problems, type Problem, type Transcript } from '@/lib/messages'
import {
  countWords,
  isChosen,
  shapes,
  textOf,
  toPieces,
  toSections,
  type Choice,
  type Piece,
  type Section,
  type Shape,
} from '@/lib/shapes'
import { cn } from '@/lib/utils'
import { linkTo } from '@/lib/youtube'
import { writeClipboard } from '@/platform/clipboard'
import { settings } from '@/platform/storage'
import { askPage } from '@/platform/tab'

type Shown = { transcript: Transcript; sections: Section[] }
/** What the clipboard holds. A selection copied with the keyboard is not one of the pieces. */
type Copied = { choice: Choice } | { selection: string } | 'failed' | null

const pieces = ({ transcript: { video }, sections }: Shown, shape: Shape) =>
  toPieces(sections, shape, { title: video.title, link: linkTo(video.id) })

function headline(copied: Copied, list: Piece[]) {
  if (copied === 'failed') return 'Not copied'
  if (copied === null) return 'Copying'
  if ('selection' in copied) return 'Copied your selection'
  if (copied.choice === 'all') return 'Copied'
  if ('section' in copied.choice) return 'Copied 1 chapter'
  return 'Copied 1 ' + (list[copied.choice.piece]?.kind ?? 'paragraph')
}

function amount(text: string) {
  // The times in front of paragraphs are not words.
  const count = countWords(text.replace(/^\d+(:\d\d)+ /gm, ''))
  return count.toLocaleString() + (count === 1 ? ' word' : ' words')
}

export function App() {
  const [shown, setShown] = useState<Shown | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [shape, setShape] = useState<Shape>('Text')
  const [copied, setCopied] = useState<Copied>(null)
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const latest = useRef(0)
  // The format can change while subtitles are on their way, and the newest one counts.
  const newestShape = useRef<Shape>('Text')

  const list = useMemo(() => (shown ? pieces(shown, shape) : []), [shown, shape])

  /** A new format is shown once it is on the clipboard, so the popup never promises too early. */
  const copy = useCallback(async (from: Piece[], choice: Choice, as?: Shape) => {
    setNotice('')
    const done = await writeClipboard(textOf(from, choice))
    if (as) setShape(as)
    setCopied(done ? { choice } : 'failed')
  }, [])

  /** Get the subtitles and copy them. False when there is nothing new to show. */
  const load = useCallback(
    async (language: string | null): Promise<Problem | null> => {
      const turn = ++latest.current
      const answer = await askPage(language)
      if (turn !== latest.current) return null
      if (!answer.ok) return answer.problem
      const { transcript } = answer
      const next = { transcript, sections: toSections(transcript.chapters) }
      if (!next.sections.length) return 'sounds'
      setProblem(null)
      setShown(next)
      setCopied(null)
      await copy(pieces(next, newestShape.current), 'all')
      return null
    },
    [copy],
  )

  const start = useCallback(async () => {
    const saved = await settings.getValue().catch(() => settings.fallback)
    newestShape.current = saved.shape
    setShape(saved.shape)
    let failure = await load(saved.language)
    // YouTube does not send every language for every video, but the spoken one may still arrive.
    if (saved.language && (failure === 'unavailable' || failure === 'withheld')) {
      failure = await load(null)
    }
    setProblem(failure)
  }, [load])

  useEffect(() => {
    // The popup exists to copy, so it starts as soon as it opens.
    void start()
  }, [start])

  useEffect(() => {
    const noticeCopy = () => setCopied({ selection: String(getSelection()) })
    document.addEventListener('copy', noticeCopy)
    return () => document.removeEventListener('copy', noticeCopy)
  }, [])

  if (problem) {
    const { title, detail, retry } = problems[problem]
    return (
      <main className="w-88 px-4.5 pt-5 pb-5.5" role="status">
        <h1 className="text-lg leading-tight font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-muted-foreground">{detail}</p>
        {retry && (
          <Button
            size="sm"
            className="mt-4"
            onClick={() => {
              setProblem(null)
              void start()
            }}
          >
            Try again
          </Button>
        )}
      </main>
    )
  }

  if (!shown) {
    return (
      <main className="w-110 px-4.5 pt-4 pb-5" role="status" aria-busy="true">
        <h1 className="text-xl leading-tight font-semibold tracking-tight">Reading subtitles</h1>
        <p className="mt-0.5 text-muted-foreground">They are copied as soon as they arrive.</p>
      </main>
    )
  }

  const { video, language } = shown.transcript
  const choice = copied && copied !== 'failed' && 'choice' in copied ? copied.choice : null
  const onClipboard =
    copied && copied !== 'failed'
      ? 'selection' in copied
        ? copied.selection
        : textOf(list, copied.choice)
      : ''

  function changeShape(next: Shape) {
    newestShape.current = next
    void copy(pieces(shown!, next), 'all', next)
    void settings
      .getValue()
      .then((saved) => settings.setValue({ ...saved, shape: next }))
      .catch(() => setNotice('This choice could not be saved for next time.'))
  }

  async function changeLanguage(code: string) {
    const name = video.languages.find((item) => item.code === code)?.name ?? code
    setNotice('')
    setWaitingFor(name)
    const failure = await load(code)
    setWaitingFor(null)
    if (failure) {
      setNotice(`${name}: ${problems[failure].title}. The text below is unchanged.`)
      return
    }
    await settings
      .getValue()
      .then((saved) => settings.setValue({ ...saved, language: code }))
      .catch(() => setNotice('This choice could not be saved for next time.'))
  }

  return (
    <main className="flex h-140 w-110 flex-col">
      <header className="flex items-start gap-3 pt-4 pr-4 pb-3 pl-4.5">
        <div className="min-w-0 flex-1" role="status">
          <h1 className="text-xl leading-tight font-semibold tracking-tight">
            {waitingFor ? 'Getting ' + waitingFor : headline(copied, list)}
          </h1>
          <p className="mt-0.5 truncate text-muted-foreground" title={video.title}>
            {copied === 'failed'
              ? 'Chrome did not allow it. Choose Copy all to try again.'
              : onClipboard && `${amount(onClipboard)} from “${video.title}”`}
          </p>
        </div>
        <Button
          size="sm"
          className="h-9 rounded-lg px-3.5 text-sm font-semibold"
          onClick={() => void copy(list, 'all')}
        >
          {choice === 'all' ? 'Copy again' : 'Copy all'}
        </Button>
      </header>

      <div className="flex items-center justify-between gap-2 border-b border-border pr-4 pb-3 pl-4.5">
        <div role="group" aria-label="Format" className="flex gap-0.5 rounded-lg bg-muted p-0.75">
          {shapes.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === shape}
              onClick={() => changeShape(name)}
              className="cursor-pointer rounded-md px-2.75 py-1 text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:shadow-xs"
            >
              {name}
            </button>
          ))}
        </div>
        {video.languages.length > 0 && (
          <div className="relative text-muted-foreground hover:text-foreground">
            <select
              aria-label="Subtitle language"
              className="field-sizing-content max-w-36 cursor-pointer appearance-none truncate rounded-md bg-background py-1 pr-4.5 pl-1 text-[13px] focus-visible:outline-2 focus-visible:outline-primary"
              value={language ?? ''}
              disabled={waitingFor !== null}
              onChange={(event) => void changeLanguage(event.target.value)}
            >
              {video.languages.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              viewBox="0 0 10 6"
              className="pointer-events-none absolute top-1/2 right-0.5 w-2.5 -translate-y-1/2 fill-none stroke-current stroke-[1.6]"
            >
              <path d="m1 1 4 4 4-4" />
            </svg>
          </div>
        )}
      </div>

      {notice && (
        <p role="alert" className="border-b border-border px-4.5 py-2 text-[13px]">
          {notice}
        </p>
      )}

      <div lang={language ?? undefined} className="flex-1 overflow-y-auto px-2.5 pt-2.5 pb-5">
        {list.map((piece, index) => (
          <Block
            key={index}
            piece={piece}
            marked={isChosen(choice, piece, index)}
            chapter={
              index === 0 || list[index - 1]!.section !== piece.section
                ? (shown.sections[piece.section]?.title ?? null)
                : null
            }
            onCopy={() => void copy(list, { piece: index })}
            onCopyChapter={() => void copy(list, { section: piece.section })}
          />
        ))}
      </div>
    </main>
  )
}

type BlockProps = {
  piece: Piece
  marked: boolean
  /** Set on the first piece of a chapter. */
  chapter: string | null
  onCopy: () => void
  onCopyChapter: () => void
}

function Block({ piece, marked, chapter, onCopy, onCopyChapter }: BlockProps) {
  function press(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onCopy()
  }
  const heading = piece.kind === 'heading'
  return (
    <div className={cn(heading && 'mt-2 flex items-center')}>
      {/* In Markdown the heading is part of the text, so it stands beside the button. */}
      {chapter !== null && !heading && (
        <div className="mx-2 mt-3 mb-2 flex items-center justify-between gap-3">
          <span className="truncate text-xs font-semibold text-muted-foreground">{chapter}</span>
          <CopyChapter name={chapter} onClick={onCopyChapter} />
        </div>
      )}
      {/* Not a <button>, because text inside one cannot be selected with the mouse. */}
      <div
        role="button"
        tabIndex={0}
        aria-pressed={marked}
        onKeyDown={press}
        onClick={() => {
          if (!String(getSelection())) onCopy()
        }}
        className={cn(
          'group relative cursor-copy rounded-lg px-2 py-1.75 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
          heading && 'min-w-0 flex-1',
        )}
      >
        <span
          data-marked={marked || undefined}
          className={cn('rounded-xs box-decoration-clone py-px', marked && 'bg-mark')}
        >
          {piece.text}
        </span>
        <span
          aria-hidden="true"
          data-label={marked ? 'Copied' : 'Copy this'}
          className="pointer-events-none absolute -top-2.5 right-2 rounded-md bg-primary px-2 text-xs leading-5 text-primary-foreground opacity-0 select-none group-hover:opacity-100 group-focus-visible:opacity-100 before:content-[attr(data-label)]"
        />
      </div>
      {chapter !== null && heading && (
        <span className="mx-2">
          <CopyChapter name={chapter} onClick={onCopyChapter} />
        </span>
      )}
    </div>
  )
}

function CopyChapter({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={'Copy chapter: ' + name}
      onClick={onClick}
      className="cursor-pointer rounded-md px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
    >
      Copy chapter
    </button>
  )
}
