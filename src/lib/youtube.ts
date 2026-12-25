/*
 * Reads YouTube's own data. Everything that depends on how YouTube is built lives here and in
 * src/page/read.ts, so this is the first place to look when subtitles stop arriving.
 */

/** One subtitle line. `at` is the time YouTube shows beside it, such as 1:04. */
export type Line = { at: string; text: string }
export type Chapter = { title: string | null; lines: Line[] }
export type Language = { code: string; name: string }
export type Video = {
  id: string
  title: string
  languages: Language[]
  /** The language spoken in the video, as far as YouTube says. */
  spoken: string | null
}

/** The video shown at this address, or null when the page is not a video. */
export function videoIdFrom(address: string): string | null {
  const url = new URL(address)
  const id =
    url.pathname === '/watch'
      ? url.searchParams.get('v')
      : /^\/(?:shorts|live)\/([^/]+)/.exec(url.pathname)?.[1]
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

export const linkTo = (id: string) => 'https://www.youtube.com/watch?v=' + id

/** The request body YouTube's transcript panel sends, reduced to what it needs. */
export function transcriptRequest(id: string, language: string, clientVersion: string) {
  // A small protocol buffer: the video ID, then the kind of panel.
  const inner = [0x0a, id.length, ...new TextEncoder().encode(id), 0x18, 0x04]
  return {
    context: { client: { clientName: 'WEB', clientVersion, hl: language } },
    panelId: 'PAmodern_transcript_view',
    params: btoa(String.fromCharCode(0xaa, 0x09, inner.length, ...inner)),
  }
}

export const clientVersionIn = (script: string) =>
  /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/.exec(script)?.[1] ?? null

type Json = { [key: string]: Json } & Json[] & string

/** YouTube numbers its chapters, so "Chapter 2: Gates" becomes "Gates". */
function chapterTitle(title: string, position: number) {
  const numbered = /^[^:：]{0,20}?(\d+)[^:：\d]{0,3}[:：]\s*(\S.*)$/.exec(title)
  return numbered && Number(numbered[1]) === position ? numbered[2]! : title
}

/** The chapters and lines in a transcript answer. Empty when YouTube has no subtitles. */
export function chaptersIn(answer: unknown): Chapter[] {
  const sections = (answer as Json | null)?.content?.engagementPanelSectionListRenderer?.content
    ?.sectionListRenderer?.contents
  if (!Array.isArray(sections)) return []
  const chapters: Chapter[] = []
  let position = 0
  for (const { itemSectionRenderer: section } of sections as Json[]) {
    if (!section) continue
    const title =
      section.header?.macroMarkersPanelItemViewModel?.item?.timelineChapterViewModel?.title
    if (title) position += 1
    const lines = ((section.contents ?? []) as Json[]).flatMap((entry) => {
      const item = entry.macroMarkersPanelItemViewModel?.item?.timelineItemViewModel
      return ((item?.contentItems ?? []) as Json[]).flatMap((content) => {
        const segment = content.transcriptSegmentViewModel
        if (typeof segment?.simpleText !== 'string') return []
        return [
          { at: String(segment.timestamp ?? item?.timestamp ?? ''), text: segment.simpleText },
        ]
      })
    })
    if (lines.length) chapters.push({ title: title ? chapterTitle(title, position) : null, lines })
  }
  return chapters
}

/** The JSON object that starts at this position. Braces inside strings do not count. */
function objectAt(text: string, start: number): unknown {
  let depth = 0
  let quoted = false
  for (let at = start; at < text.length; at += 1) {
    const char = text[at]
    if (quoted) {
      if (char === '\\') at += 1
      else if (char === '"') quoted = false
    } else if (char === '"') quoted = true
    else if (char === '{') depth += 1
    else if (char === '}' && --depth === 0) return JSON.parse(text.slice(start, at + 1))
  }
  return null
}

/** French for fr, fr-CA and fr-FR. Old codes such as iw count as their new one. */
export function languageOf(code: string) {
  try {
    return new Intl.Locale(code).language
  } catch {
    return code
  }
}

/**
 * One entry a language. A video can have several versions of one, such as French (Canada) and
 * French (France), or written and automatic subtitles. YouTube then chooses by its own rules and
 * does not say which one it sent, so the entry names the language only and never a version.
 */
function languagesOf(tracks: Json[]): Language[] {
  const versions = new Map<string, Language[]>()
  for (const { languageCode: code, name } of tracks) {
    if (!code) continue
    const known = versions.get(languageOf(code)) ?? []
    known.push({ code, name: name?.simpleText ?? name?.runs?.[0]?.text ?? code })
    versions.set(languageOf(code), known)
  }
  return [...versions.values()]
    .map((all) => {
      const plain = all.reduce((best, next) => (next.code.length < best.code.length ? next : best))
      if (all.length === 1) return plain
      return { code: plain.code, name: plain.name.replace(/\s*[(（].*$|\s+[-–]\s.*$/, '') }
    })
    .toSorted((a, b) => a.name.localeCompare(b.name))
}

/** Title and subtitle languages, from the script YouTube puts in every video page. */
export function videoIn(script: string): Video | null {
  const found = /ytInitialPlayerResponse\s*=\s*(?=\{)/.exec(script)
  if (!found) return null
  const player = objectAt(script, found.index + found[0].length) as Json | null
  const details = player?.videoDetails
  if (!details?.videoId) return null
  const tracks = (player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []) as Json[]
  const audio = player?.captions?.playerCaptionsTracklistRenderer
  const usual = audio?.audioTracks?.[Number(audio.defaultAudioTrackIndex ?? 0)]
  const spoken =
    tracks.find((track) => String(track.kind) === 'asr') ??
    tracks[Number(usual?.defaultCaptionTrackIndex ?? 0)]
  const languages = languagesOf(tracks)
  const inSpoken = (code: string) => languageOf(code) === languageOf(spoken!.languageCode!)
  return {
    id: details.videoId,
    title: details.title ?? '',
    languages,
    spoken: (spoken?.languageCode && languages.find(({ code }) => inSpoken(code))?.code) ?? null,
  }
}
