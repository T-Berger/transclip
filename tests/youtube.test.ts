import { describe, expect, test } from 'vitest'

import { chaptersIn, clientVersionIn, transcriptRequest, videoIdFrom, videoIn } from '@/lib/youtube'
import { answerWith, canal, emptyAnswer, videoScript } from './samples'

const id = 'canal000001'

describe('video address', () => {
  test.each([
    ['/watch?v=' + id, id],
    ['/watch?app=desktop&v=' + id + '&t=30s', id],
    ['/shorts/' + id, id],
    ['/live/' + id + '?feature=share', id],
    ['/watch', null],
    ['/watch?v=short', null],
    ['/results?search_query=canal', null],
    ['/@canals', null],
  ])('%s', (path, expected) => {
    expect(videoIdFrom('https://www.youtube.com' + path)).toBe(expected)
  })
})

describe('request', () => {
  test('matches the one YouTube sent on 24 December 2026', () => {
    const request = transcriptRequest('arj7oStGLkU', 'en', '2.20261222.00.00')
    expect(request.params).toBe('qgkPCgthcmo3b1N0R0xrVRgE')
    expect(request.panelId).toBe('PAmodern_transcript_view')
  })
  test('names the language and version, and nothing about the viewer', () => {
    expect(transcriptRequest(id, 'de', '2.1').context).toEqual({
      client: { clientName: 'WEB', clientVersion: '2.1', hl: 'de' },
    })
  })
  test('finds the version in the page', () => {
    expect(clientVersionIn('ytcfg.set({"INNERTUBE_CLIENT_VERSION":"2.3","X":1})')).toBe('2.3')
    expect(clientVersionIn('nothing here')).toBeNull()
  })
})

describe('transcript answer', () => {
  test('gives chapters without YouTube’s numbering, and their lines', () => {
    const chapters = chaptersIn(answerWith(canal))
    expect(chapters.map(({ title }) => title)).toEqual([
      'The problem with hills',
      'Two gates and a box',
    ])
    expect(chapters[1]!.lines[0]).toEqual({ at: '0:41', text: canal[1]!.lines[0]![1] })
  })
  test('keeps a chapter name that has its own number', () => {
    const [first] = chaptersIn(
      answerWith([{ title: 'Step 3: Paint', lines: [['0:00', 'Paint.']] }]),
    )
    expect(first!.title).toBe('Step 3: Paint')
  })
  test.each([emptyAnswer, null, {}, { content: {} }, []])('is empty for %j', (answer) => {
    expect(chaptersIn(answer)).toEqual([])
  })
})

describe('video data in the page', () => {
  test('reads the title, even with braces and quotes in it', () => {
    const video = videoIn('x;' + videoScript(id, 'Why "}" matters \\ {', []))
    expect(video).toEqual({ id, title: 'Why "}" matters \\ {', languages: [], spoken: null })
  })
  test('lists the languages by name and finds the spoken one', () => {
    const video = videoIn(
      videoScript(id, 'Canal', [
        { languageCode: 'de', name: 'German' },
        { languageCode: 'pt-BR', name: 'Portuguese (Brazil)' },
        { languageCode: 'en', name: 'English (auto-generated)', kind: 'asr' },
      ]),
    )!
    // Each language has a single version here, so its full name is certain.
    expect(video.languages).toEqual([
      { code: 'en', name: 'English (auto-generated)' },
      { code: 'de', name: 'German' },
      { code: 'pt-BR', name: 'Portuguese (Brazil)' },
    ])
    expect(video.spoken).toBe('en')
  })
  test('never names a version when a language has several', () => {
    const video = videoIn(
      videoScript(id, 'Canal', [
        { languageCode: 'en', name: 'English (auto-generated)', kind: 'asr' },
        { languageCode: 'en-GB', name: 'English (United Kingdom)' },
        { languageCode: 'zh-CN', name: 'Chinese (China)' },
        { languageCode: 'zh-TW', name: 'Chinese (Taiwan)' },
        { languageCode: 'fr-CA', name: 'French (Canada)' },
        { languageCode: 'fr', name: 'French' },
        { languageCode: 'iw', name: 'Hebrew - Classroom' },
        { languageCode: 'he', name: 'Hebrew' },
      ]),
    )!
    expect(video.languages).toEqual([
      { code: 'zh-CN', name: 'Chinese' },
      { code: 'en', name: 'English' },
      { code: 'fr', name: 'French' },
      { code: 'iw', name: 'Hebrew' },
    ])
    expect(video.spoken).toBe('en')
  })
  test('finds the spoken language when it only has a regional code', () => {
    const video = videoIn(
      videoScript(id, 'Canal', [
        { languageCode: 'en-US', name: 'English (United States)' },
        { languageCode: 'en-GB', name: 'English (United Kingdom)' },
      ]),
    )!
    expect(video.languages).toEqual([{ code: 'en-US', name: 'English' }])
    expect(video.spoken).toBe('en-US')
  })
  test('is null in other scripts', () => {
    expect(videoIn('var ytInitialData = {};')).toBeNull()
    expect(videoIn('var ytInitialPlayerResponse = null;')).toBeNull()
  })
})
