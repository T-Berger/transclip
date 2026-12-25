import { chromium, expect, type BrowserContext, type CDPSession } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import recipe from '../starter.config.json' with { type: 'json' }
import { answerWith, canal, emptyAnswer, kanal, videoScript, type Track } from '../tests/samples.ts'

const english: Track = { languageCode: 'en', name: 'English' }
const german: Track = { languageCode: 'de', name: 'German' }

type Sample = { title: string; tracks: Track[]; answers: Record<string, object> }
/** Small stand-ins for YouTube videos. `answers` holds the transcript for each language. */
export const videos: Record<string, Sample> = {
  canal000001: {
    title: 'How a canal lock lifts a boat',
    tracks: [
      german,
      english,
      { languageCode: 'ku', name: 'Kurdish' },
      { languageCode: 'en', name: 'English (auto-generated)', kind: 'asr' },
    ],
    answers: { en: answerWith(canal), de: answerWith(kanal) },
  },
  second00002: {
    title: 'A second video',
    tracks: [english],
    answers: { en: answerWith([{ lines: [['0:01', 'This is another video.']] }]) },
  },
  austria0007: {
    title: 'A lock in Austria',
    tracks: [english, { languageCode: 'de-AT', name: 'German (Austria)' }],
    answers: { en: answerWith(canal), 'de-AT': answerWith(kanal) },
  },
  silent00003: { title: 'Rain on a window', tracks: [], answers: {} },
  locked00004: { title: 'For members', tracks: [english], answers: {} },
  sounds00005: {
    title: 'Only music',
    tracks: [english],
    answers: { en: answerWith([{ lines: [['0:01', '[music]']] }]) },
  },
  // Text shown in the video, a hidden word and a speaker's name look like sounds but are not.
  bracket0008: {
    title: 'Brackets',
    tracks: [english],
    answers: {
      en: answerWith([
        {
          lines: [
            ['0:01', '[Nope!]'],
            ['0:03', 'I said, "Never." (Laughter) (Applause) Then what the [ __ ] happened?'],
            ['0:07', '[upbeat music] [Anna]: Good morning.'],
          ],
        },
      ]),
    },
  },
  // Written British and automatic English. YouTube decides which one it sends and does not say.
  variant0009: {
    title: 'Several versions',
    tracks: [
      { languageCode: 'en', name: 'English (auto-generated)', kind: 'asr' },
      { languageCode: 'en-GB', name: 'English (United Kingdom)' },
      { languageCode: 'zh-TW', name: 'Chinese (Taiwan)' },
      { languageCode: 'zh-CN', name: 'Chinese (China)' },
      { languageCode: 'pt-BR', name: 'Portuguese (Brazil)' },
    ],
    answers: { en: answerWith(canal) },
  },
  kurdish0010: {
    title: 'Only in Kurdish',
    tracks: [{ languageCode: 'ku', name: 'Kurdish' }],
    answers: {},
  },
  // Seen with Burmese and Central Kurdish: YouTube lists the language, then sends no lines.
  missing0011: {
    title: 'German is listed but empty',
    tracks: [english, german],
    answers: { en: answerWith(canal), de: emptyAnswer },
  },
  // YouTube sends subtitles that the page does not list. They must still be copied.
  hidden00006: {
    title: 'Unlisted subtitles',
    tracks: [],
    answers: { en: answerWith([{ lines: [['0:01', 'Still here.']] }]) },
  },
}

const page = (id: string | null, slow: boolean) => `<!doctype html><html lang="en">
  ${slow ? '<script src="/slow.js"></script>' : ''}
  <title>${(id && videos[id]?.title) ?? 'Search'} - YouTube</title>
  <style>body { font: 16px sans-serif; margin: 24px } textarea { width: 600px; height: 300px }</style>
  <script>var ytcfg = {"INNERTUBE_CLIENT_VERSION":"2.20261222.00.00"}</script>
  <script>${id && videos[id] ? videoScript(id, videos[id].title, videos[id].tracks) : ''}</script>
  <p>A page in place of YouTube</p><textarea></textarea>`

export type Asked = { id: string; language: string; cookie: boolean }

async function serve(context: BrowserContext) {
  const state = {
    asked: [] as Asked[],
    pages: [] as string[],
    status: 200,
    elsewhere: [] as string[],
    /** Set this to keep pages from loading any further until it settles. */
    slow: null as Promise<void> | null,
    /** Set this to hold back transcripts until it settles. */
    held: null as Promise<void> | null,
  }
  await context.route(/^https?:/, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'https://www.youtube.com') {
      state.elsewhere.push(url.href)
      return route.abort()
    }
    if (url.pathname === '/youtubei/v1/get_panel') {
      const { params, context: sent } = request.postDataJSON()
      const id = Buffer.from(params, 'base64').toString('latin1').slice(5, 16)
      const language: string = sent.client.hl
      state.asked.push({ id, language, cookie: 'cookie' in (await request.allHeaders()) })
      await state.held
      if (state.status === 0) return route.abort()
      if (state.status !== 200) return route.fulfill({ status: state.status, body: '' })
      // YouTube rejects languages that it does not use for its own pages.
      if (language === 'ku') return route.fulfill({ status: 400, json: { error: { code: 400 } } })
      const answers = videos[id]?.answers ?? {}
      return route.fulfill({ json: answers[language] ?? Object.values(answers)[0] ?? emptyAnswer })
    }
    if (url.pathname === '/slow.js') {
      await state.slow
      return route.fulfill({ contentType: 'text/javascript', body: '' })
    }
    if (request.resourceType() === 'fetch') state.pages.push(url.pathname + url.search)
    const id = url.searchParams.get('v') ?? /^\/shorts\/(.+)/.exec(url.pathname)?.[1] ?? null
    const body = page(id, state.slow !== null)
    return route.fulfill({ contentType: 'text/html', body })
  })
  return state
}

export type Installed = Awaited<ReturnType<typeof install>>

/** Load the packaged extension with sample pages in place of YouTube. */
export async function install() {
  const dir = resolve('dist')
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1000, height: 700 },
    args: [
      '--enable-unsafe-extension-debugging',
      '--disable-extensions-except=' + dir,
      '--load-extension=' + dir,
    ],
  })
  const browser = await context.browser()!.newBrowserCDPSession()
  const { extensions } = await browser.send('Extensions.getExtensions')
  const { id } = extensions.find((item) => item.name === recipe.title)!
  const youtube = await serve(context)
  await context.addCookies([
    { name: 'account', value: 'signed-in', domain: '.youtube.com', path: '/', secure: true },
  ])
  const tab = context.pages()[0]!

  const watch = (video: string) => tab.goto('https://www.youtube.com/watch?v=' + video)

  /** What a person gets: paste into an empty field with the keyboard. */
  async function paste() {
    await tab.bringToFront()
    const field = tab.locator('textarea')
    await field.fill('')
    await field.press('ControlOrMeta+V')
    return field.inputValue()
  }
  /** Put something else on the clipboard first, to notice whether it is replaced. */
  async function occupyClipboard() {
    const field = tab.locator('textarea')
    await field.fill('Something else')
    await field.press('ControlOrMeta+A')
    await field.press('ControlOrMeta+C')
  }
  return {
    context,
    tab,
    youtube,
    watch,
    paste,
    occupyClipboard,
    open: () => openPopup(browser, id),
    /** What Chrome does with an open YouTube tab when the extension is updated. */
    update: () => browser.send('Extensions.loadUnpacked', { path: dir }),
  }
}

/** Chrome opens the toolbar popup outside Playwright's tabs, so it is driven through CDP. */
export async function openPopup(browser: CDPSession, id: string) {
  const tabs = await browser.send('Target.getTargets', { filter: [{ type: 'tab' }] })
  expect(tabs.targetInfos).toHaveLength(1)
  await browser.send('Extensions.triggerAction', { id, targetId: tabs.targetInfos[0]!.targetId })
  const find = async () =>
    (await browser.send('Target.getTargets')).targetInfos.find(
      (target) => target.url === 'chrome-extension://' + id + '/popup.html',
    )?.targetId
  await expect.poll(find).toBeTruthy()
  const targetId = (await find())!
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId })
  let last = 0
  function send(method: string, params: object) {
    const id = ++last
    return new Promise<{ data?: string; result?: { value: unknown } }>((resolve, reject) => {
      function receive(event: { sessionId: string; message: string }) {
        if (event.sessionId !== sessionId) return
        const message = JSON.parse(event.message)
        if (message.id !== id) return
        browser.off('Target.receivedMessageFromTarget', receive)
        if (message.error || message.result.exceptionDetails) {
          reject(new Error(JSON.stringify(message)))
        } else resolve(message.result)
      }
      browser.on('Target.receivedMessageFromTarget', receive)
      browser
        .send('Target.sendMessageToTarget', {
          sessionId,
          message: JSON.stringify({ id, method, params }),
        })
        .catch(reject)
    })
  }
  const evaluate = async <T>(expression: string) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))
      .result!.value as T
  const text = () => evaluate<string>("document.body?.innerText ?? ''")
  const headline = () => evaluate<string>("document.querySelector('h1')?.innerText ?? ''")
  /** The pieces shown as being on the clipboard, joined the way they are copied. */
  const marked = () =>
    evaluate<string>(
      "[...document.querySelectorAll('[data-marked]')].map((item) => item.textContent).join('\\n\\n')",
    )
  /** The middle of the first control or paragraph whose text or name starts with these words. */
  const middle = (words: string) =>
    evaluate<{ x: number; y: number }>(`(() => {
      const items = [...document.querySelectorAll('button, [role=button], select')]
      const found = items.find((item) =>
        [item.ariaLabel, item.textContent].some((name) => name?.trim().startsWith(${JSON.stringify(words)})))
      if (!found) throw new Error('Nothing named ' + ${JSON.stringify(words)})
      found.scrollIntoView({ block: 'nearest' })
      const { x, y, width, height } = found.getBoundingClientRect()
      return { x: x + width / 2, y: y + Math.min(height / 2, 16) }
    })()`)
  const mouse = (type: string, at: { x: number; y: number }, buttons = 0) =>
    send('Input.dispatchMouseEvent', {
      type,
      ...at,
      buttons,
      button: type === 'mouseMoved' && !buttons ? 'none' : 'left',
      clickCount: type === 'mouseMoved' ? 0 : 1,
    })
  /** A real mouse click, so Chrome's rules about clicks and the clipboard apply. */
  async function click(words: string) {
    const at = await middle(words)
    await mouse('mouseMoved', at)
    await mouse('mousePressed', at, 1)
    await mouse('mouseReleased', at)
  }
  const hover = async (words: string) => mouse('mouseMoved', await middle(words))
  async function drag(from: { x: number; y: number }, to: { x: number; y: number }) {
    await mouse('mouseMoved', from)
    await mouse('mousePressed', from, 1)
    await mouse('mouseMoved', to, 1)
    await mouse('mouseReleased', to)
  }
  async function press(key: 'Tab' | 'Enter' | ' ') {
    const code = { Tab: 9, Enter: 13, ' ': 32 }[key]
    const typed = { Tab: undefined, Enter: '\r', ' ': ' ' }[key]
    const event = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code }
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, text: typed })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
  }
  const choose = (language: string) =>
    evaluate(`(() => {
      const list = document.querySelector('select')
      const option = [...list.options].find((item) => item.text === ${JSON.stringify(language)})
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(list, option.value)
      list.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
  /** Save the popup in light and dark, for a look by a person. */
  async function pictures(name: string) {
    mkdirSync('test-results/pictures', { recursive: true })
    for (const value of ['light', 'dark']) {
      const features = [{ name: 'prefers-color-scheme', value }]
      await send('Emulation.setEmulatedMedia', { features })
      // Buttons fade to their new colour.
      await new Promise((done) => setTimeout(done, 300))
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(`test-results/pictures/${name}-${value}.png`, data!, 'base64')
    }
  }
  async function close() {
    await browser.send('Target.closeTarget', { targetId })
    await expect.poll(find).toBeUndefined()
  }
  return {
    evaluate,
    text,
    headline,
    marked,
    middle,
    click,
    hover,
    drag,
    press,
    choose,
    pictures,
    close,
  }
}
