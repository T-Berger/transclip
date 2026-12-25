import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

import { install, type Installed } from './youtube.ts'

let app: Installed
test.beforeEach(async () => {
  app = await install()
})
test.afterEach(() => app.context.close())

for (const [name, video, title] of [
  ['no subtitles', 'silent00003', 'This video has no subtitles'],
  ['subtitles kept back', 'locked00004', 'YouTube did not send the subtitles'],
  ['only sounds', 'sounds00005', 'There are no words to copy'],
] as const) {
  test(`${name}: says so and leaves the clipboard alone`, async () => {
    await app.watch(video)
    await app.occupyClipboard()
    const popup = await app.open()
    await expect.poll(popup.headline).toBe(title)
    expect(await popup.text()).toContain('Your clipboard was not changed.')
    if (video === 'silent00003') await popup.pictures('none')
    await popup.close()
    expect(await app.paste()).toBe('Something else')
  })
}

test('pages without a video explain what to do', async () => {
  await app.tab.goto('https://www.youtube.com/results?search_query=canal')
  await app.occupyClipboard()
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('Open a YouTube video first')
  await popup.close()
  expect(await app.paste()).toBe('Something else')
  await app.tab.goto('about:blank')
  popup = await app.open()
  await expect.poll(popup.headline).toBe('Open a YouTube video first')
  expect(await popup.text()).toContain('reload the page once')
  expect(app.youtube.asked).toEqual([])
})

test('a refused request can be tried again', async () => {
  await app.watch('canal000001')
  await app.occupyClipboard()
  app.youtube.status = 429
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('YouTube refused the request')
  await popup.close()
  expect(await app.paste()).toBe('Something else')

  app.youtube.status = 0
  popup = await app.open()
  await expect.poll(popup.headline).toBe('YouTube could not be reached')
  app.youtube.status = 200
  await popup.click('Try again')
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toMatch(/^Water runs/)
})

test('a language that fails to arrive leaves the shown text and clipboard alone', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.choose('Kurdish')
  await expect.poll(popup.text).toContain('Kurdish: YouTube did not send these subtitles')
  app.youtube.status = 429
  await popup.choose('German')
  await expect.poll(popup.text).toContain('German: YouTube refused the request')
  expect(await popup.evaluate('document.querySelector("select").value')).toBe('en')
  expect(await popup.marked()).toMatch(/^Water runs/)
  await popup.close()
  expect(await app.paste()).toMatch(/^Water runs/)
})

test('subtitles are copied even when the page does not list them', async () => {
  await app.watch('hidden00006')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toBe('Still here.')
})

test('moving to another video without a page load copies the new one', async () => {
  await app.watch('canal000001')
  await app.tab.evaluate(() => history.pushState({}, '', '/watch?v=second00002'))
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  expect(await popup.text()).toContain('A second video')
  await popup.close()
  expect(await app.paste()).toBe('This is another video.')
  expect(app.youtube.pages).toEqual(['/watch?v=second00002'])
})

test('asks for little: few requests, no cookies, no other site, one permission', async () => {
  await app.watch('canal000001')
  await app.tab.waitForTimeout(500)
  expect(app.youtube.asked).toEqual([])
  for (let time = 0; time < 2; time += 1) {
    const popup = await app.open()
    await expect.poll(popup.headline).toBe('Copied')
    await popup.close()
  }
  expect(app.youtube.asked).toEqual([{ id: 'canal000001', language: 'en', cookie: false }])
  expect(app.youtube.pages).toEqual([])
  expect(app.youtube.elsewhere).toEqual([])
  const manifest = JSON.parse(readFileSync('dist/manifest.json', 'utf8'))
  expect(manifest.permissions).toEqual(['storage'])
  expect(manifest.host_permissions).toBeUndefined()
  expect(
    manifest.content_scripts.flatMap((script: { matches: string[] }) => script.matches),
  ).toEqual(['https://www.youtube.com/*'])
})
