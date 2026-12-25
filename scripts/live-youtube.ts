/*
 * Optional check against the real youtube.com. Run it before a release: npm run check:live
 * It loads the packaged extension in a clean, signed-out browser, opens a handful of videos,
 * clicks the toolbar button and pastes the result. YouTube changes often, and results differ by
 * country and day, so this is not part of npm run check:all.
 */
import { chromium } from '@playwright/test'
import { resolve } from 'node:path'

import { openPopup } from '../e2e/youtube.ts'
import { withoutSounds } from '../src/lib/shapes.ts'
import recipe from '../starter.config.json' with { type: 'json' }

const dir = resolve('dist')
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  locale: 'en-US',
  viewport: { width: 1280, height: 900 },
  args: [
    '--enable-unsafe-extension-debugging',
    '--disable-extensions-except=' + dir,
    '--load-extension=' + dir,
  ],
})
const results: { check: string; ok: boolean; detail: string }[] = []
const report = (check: string, ok: boolean, detail: unknown) =>
  results.push({ check, ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) })

let requests = 0
let cookies = 0
let own = false
context.on('request', async (request) => {
  // YouTube's panel sends the same request, but only while this script opens that panel.
  if (own || !request.url().includes('/youtubei/v1/get_panel')) return
  requests += 1
  if ((await request.allHeaders().catch(() => ({ cookie: '' }))).cookie) cookies += 1
})

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

try {
  const browser = await context.browser()!.newBrowserCDPSession()
  const { extensions } = await browser.send('Extensions.getExtensions')
  const { id } = extensions.find((item) => item.name === recipe.title)!
  const tab = context.pages()[0]!

  async function settled(popup: Awaited<ReturnType<typeof openPopup>>) {
    for (let turn = 0; turn < 60; turn += 1) {
      const headline = await popup.headline()
      if (headline && !/^(Reading|Copying|Getting)/.test(headline)) return headline
      await new Promise((done) => setTimeout(done, 100))
    }
    return 'Nothing after 6 seconds'
  }
  /** Click the toolbar button, note what the popup says, then paste into an empty page. */
  async function copy(language?: string, picture?: string) {
    const started = Date.now()
    const popup = await openPopup(browser, id)
    let headline = await settled(popup)
    const took = Date.now() - started
    if (language) {
      await popup.choose(language)
      await new Promise((done) => setTimeout(done, 300))
      headline = await settled(popup)
    }
    const said = (await popup.text()).split('\n').slice(0, 3).join(' / ')
    if (picture) await popup.pictures(picture)
    await popup.close()
    const back = tab.url()
    await tab.goto('about:blank')
    await tab.setContent('<textarea></textarea>')
    await tab.locator('textarea').press('ControlOrMeta+V')
    return { headline, said, took, back, pasted: await tab.locator('textarea').inputValue() }
  }
  const watch = (video: string) =>
    tab.goto('https://www.youtube.com/watch?v=' + video, { waitUntil: 'domcontentloaded' })

  // Choose the most private option if YouTube asks about cookies. Some countries are not asked.
  await watch('jNQXAC9IVRw')
  const reject = tab.getByRole('button', { name: /^Reject/ }).first()
  await reject.click({ timeout: 6000 }).catch(() => {})
  await tab.waitForTimeout(1000)

  const zoo = await copy()
  report('Subtitles written by a person', /^All right, so here we are/.test(zoo.pasted), zoo.said)

  await tab.goto('https://www.youtube.com/watch?v=jNQXAC9IVRw', { waitUntil: 'commit' })
  const early = await tab.evaluate(() => document.readyState)
  const eager = await copy()
  report(
    'A click while the page is still loading',
    early === 'loading' && /^All right, so here we are/.test(eager.pasted),
    `page was "${early}": ${eager.said} (${eager.took} ms)`,
  )

  await watch('jNQXAC9IVRw')
  const german = await copy('German')
  report('Another language', /^Also hier sind wir/.test(german.pasted), german.said)

  // The same talk in YouTube's own panel must have the same words in the same order.
  await watch('arj7oStGLkU')
  own = true
  const show = tab.locator('ytd-video-description-transcript-section-renderer button').first()
  await show.waitFor({ state: 'attached', timeout: 15_000 })
  await show.evaluate((button: HTMLElement) => button.click())
  const line = tab.locator('transcript-segment-view-model [role=text]')
  await line.first().waitFor({ timeout: 10_000 })
  const panel = await line.allTextContents()
  own = false
  const talk = await copy('English', 'live-talk')
  const expected = words(panel.map(withoutSounds).join(' '))
  const got = words(talk.pasted)
  const differs = expected.findIndex((word, index) => word !== got[index])
  report(
    'A 14-minute talk matches YouTube’s panel word for word',
    got.length > 1000 && expected.length === got.length && differs === -1,
    `${got.length} words pasted, ${expected.length} in the panel, ` +
      `${talk.pasted.split('\n\n').length} paragraphs, first difference ${differs}`,
  )

  await watch('jJ4kgUCM3lY')
  const automatic = await copy(undefined, 'live-automatic')
  report(
    'Automatic subtitles',
    automatic.headline === 'Copied' && words(automatic.pasted).length > 500,
    `${automatic.said} (${automatic.took} ms)`,
  )

  // This video has written British and automatic English, and up to four versions of a language.
  await watch('h6fcK_fRYaI')
  const popup = await openPopup(browser, id)
  await settled(popup)
  const list = await popup.evaluate<{ now: string; all: string[] }>(`(() => {
    const list = document.querySelector('select')
    return { now: list.selectedOptions[0].text, all: [...list.options].map((item) => item.text) }
  })()`)
  const versions = list.all.filter((name) =>
    /^(English|French|Spanish|Portuguese|Chinese)/.test(name),
  )
  report(
    'Languages with several versions are named without one',
    list.now === 'English' && versions.join() === 'Chinese,English,French,Portuguese,Spanish',
    `${list.now} of ${versions.join(', ')}`,
  )
  await popup.choose('Kurdish')
  await new Promise((done) => setTimeout(done, 1500))
  const kurdish = /Kurdish: .*/.exec(await popup.text())?.[0] ?? 'no message'
  report('A language YouTube does not send', kurdish.includes('did not send'), kurdish)
  await popup.close()

  await watch('Gh8DvEtyB0Q')
  const none = await copy()
  report('No subtitles', none.headline === 'This video has no subtitles', none.said)

  // Follow a link inside YouTube, so the address changes without a page load.
  await watch('jNQXAC9IVRw')
  const next = tab.locator('yt-lockup-view-model a[href^="/watch?v="]').first()
  await next.waitFor({ timeout: 15_000 })
  await next.evaluate((link: HTMLElement) => link.click())
  await tab.waitForURL((url) => !url.href.includes('jNQXAC9IVRw'), { timeout: 10_000 })
  const moved = await copy()
  report(
    'The next video, opened inside YouTube',
    !moved.said.includes('Me at the zoo') && !moved.pasted.startsWith('All right, so here we are'),
    `${moved.back.slice(-11)}: ${moved.said} (${moved.took} ms)`,
  )

  // Not every Short has subtitles, so this one is fixed. Choose another if it is ever removed.
  await tab.goto('https://www.youtube.com/shorts/lnWS7hckYdE', { waitUntil: 'domcontentloaded' })
  const short = await copy()
  report(
    'A Short',
    short.headline === 'Copied' && short.pasted.length > 100,
    `${short.back.slice(-19)}: ${short.said}`,
  )
  report(
    'No cookies were sent',
    requests > 0 && cookies === 0,
    `${cookies} of ${requests} requests`,
  )
} catch (error) {
  report('The check could finish', false, String(error).split('\n').slice(0, 3).join(' '))
} finally {
  await context.close()
}

for (const { check, ok, detail } of results) {
  console.log((ok ? 'ok    ' : 'FAIL  ') + check.padEnd(56) + detail)
}
process.exitCode = results.every(({ ok }) => ok) ? 0 : 1
