import type { Chapter, Video } from './youtube'

/** What the popup asks the page, and what it gets back. */
export type Question = { type: 'subtitles'; language: string | null }

export type Transcript = { video: Video; language: string | null; chapters: Chapter[] }
export type Problem =
  | 'no-page'
  | 'not-a-video'
  | 'none'
  | 'withheld'
  | 'sounds'
  | 'unavailable'
  | 'refused'
  | 'offline'
  | 'changed'
export type Answer = { ok: true; transcript: Transcript } | { ok: false; problem: Problem }

const kept = 'Your clipboard was not changed.'

export const problems: Record<Problem, { title: string; detail: string; retry?: boolean }> = {
  'no-page': {
    title: 'Open a YouTube video first',
    detail:
      'Is this one already? Then reload the page once. Tabs from before the extension was installed need that.',
  },
  'not-a-video': {
    title: 'Open a YouTube video first',
    detail: 'Then click the toolbar button again, and its subtitles are copied.',
  },
  none: {
    title: 'This video has no subtitles',
    detail: 'YouTube offers no text for it, so there is nothing to copy. ' + kept,
  },
  withheld: {
    title: 'YouTube did not send the subtitles',
    detail:
      'This video has some, but YouTube keeps them back. That can happen with private, members-only or age-restricted videos. ' +
      kept,
  },
  sounds: {
    title: 'There are no words to copy',
    detail: 'The subtitles of this video only describe sounds, such as [music]. ' + kept,
  },
  unavailable: {
    title: 'YouTube did not send these subtitles',
    detail:
      'It lists them but keeps them back. That happens with less common languages and with some Shorts. “Show transcript” below the video may still work. ' +
      kept,
  },
  refused: {
    title: 'YouTube refused the request',
    detail: 'Wait a few minutes before you try again. ' + kept,
    retry: true,
  },
  offline: {
    title: 'YouTube could not be reached',
    detail: 'Check your connection. ' + kept,
    retry: true,
  },
  changed: {
    title: 'The subtitles could not be read',
    detail:
      'YouTube may have changed how it sends them. “Show transcript” below the video may still work. ' +
      kept,
    retry: true,
  },
}
