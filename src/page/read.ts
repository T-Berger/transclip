import type { Answer, Problem } from '@/lib/messages'
import {
  chaptersIn,
  clientVersionIn,
  languageOf,
  transcriptRequest,
  videoIdFrom,
  videoIn,
  type Video,
} from '@/lib/youtube'

const failed = (problem: Problem): Answer => ({ ok: false, problem })
// No cookies, so a request is not tied to the YouTube account.
const quietly = () => ({ credentials: 'omit', signal: AbortSignal.timeout(20_000) }) as const

/** The video's data arrives with the page, so an early click waits until all of it is there. */
async function pageArrived() {
  if (document.readyState !== 'loading') return
  await new Promise((done) => document.addEventListener('DOMContentLoaded', done, { once: true }))
}

const scripts = () => [...document.scripts].map((script) => script.textContent)

let lastVideo: Video | null = null
/** Moving between videos leaves the first video's data in the page, so later ones are fetched. */
async function describe(id: string): Promise<Video> {
  if (lastVideo?.id === id) return lastVideo
  let video = scripts()
    .map(videoIn)
    .find((found) => found?.id === id)
  if (!video) {
    const page = await fetch('/watch?v=' + id, quietly())
      .then((response) => (response.ok ? response.text() : ''))
      .catch(() => '')
    const found = videoIn(page)
    if (found?.id === id) video = found
  }
  if (!video) {
    const title = document.title.replace(/^\(\d+\) /, '').replace(/ - YouTube$/, '')
    return { id, title, languages: [], spoken: null }
  }
  lastVideo = video
  return video
}

/** The remembered language if this video has it, or else the one spoken in the video. */
function pick({ languages, spoken }: Video, wanted: string | null) {
  const same = wanted && languages.find(({ code }) => languageOf(code) === languageOf(wanted))
  if (same) return same.code
  return spoken ?? languages[0]?.code ?? null
}

async function ask(id: string, wanted: string | null): Promise<Answer> {
  await pageArrived()
  const version = scripts()
    .map(clientVersionIn)
    .find((found) => found !== null)
  if (!version) return failed('changed')
  const video = await describe(id)
  const language = pick(video, wanted)
  let response: Response
  try {
    response = await fetch('/youtubei/v1/get_panel?prettyPrint=false', {
      ...quietly(),
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(
        transcriptRequest(id, language ?? (document.documentElement.lang || 'en'), version),
      ),
    })
  } catch {
    return failed('offline')
  }
  // Seen for Kurdish and Esperanto, which YouTube lists but does not accept in this request.
  if (response.status === 400 && language) return failed('unavailable')
  if (!response.ok) return failed('refused')
  const answer: unknown = await response.json().catch(() => null)
  if (!answer || typeof answer !== 'object') return failed('changed')
  const chapters = chaptersIn(answer)
  if (chapters.length) return { ok: true, transcript: { video, language, chapters } }
  // For a video without subtitles the answer has no content at all.
  if ('content' in answer) return failed('changed')
  return failed(video.languages.length ? 'withheld' : 'none')
}

// Opening the popup again on the same video needs no new request.
let answers = new Map<string, Promise<Answer>>()
let answersFor = ''

export async function readSubtitles(wanted: string | null): Promise<Answer> {
  const id = videoIdFrom(location.href)
  if (!id) return failed('not-a-video')
  if (id !== answersFor) {
    answers = new Map()
    answersFor = id
  }
  const key = wanted ?? ''
  const known = answers.get(key)
  if (known) return known
  const asked = ask(id, wanted)
  const kept = answers.set(key, asked)
  const answer = await asked
  if (!answer.ok) kept.delete(key)
  else if (answer.transcript.language) kept.set(answer.transcript.language, asked)
  return answer
}
