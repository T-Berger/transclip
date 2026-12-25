import { expect, test } from '@playwright/test'

import { install, type Installed } from './youtube.ts'

let app: Installed
test.beforeEach(async () => {
  app = await install()
})
test.afterEach(() => app.context.close())

const water = 'Water runs downhill, and boats go with it.'

test('one click on the toolbar button puts clean text on the clipboard', async () => {
  await app.watch('canal000001')
  await app.occupyClipboard()
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const marked = await popup.marked()
  expect(await popup.text()).toMatch(/\d+ words from “How a canal lock lifts a boat”/)
  await popup.pictures('copied')
  await popup.close()

  const pasted = await app.paste()
  expect(pasted).toBe(marked)
  expect(pasted.startsWith(water)).toBe(true)
  expect(pasted.endsWith('No, the water comes from uphill because it wants to.')).toBe(true)
  expect(pasted.split('\n\n')).toHaveLength(5)
  expect(pasted).not.toMatch(/\d:\d\d|\[|Laughter|sighs|>>/)
})

test('one paragraph, one chapter, then everything again', async () => {
  await app.watch('canal000001')
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')

  await popup.click('Nobody enjoyed it')
  await expect.poll(popup.headline).toBe('Copied 1 paragraph')
  expect(await popup.marked()).toBe('Nobody enjoyed it, least of all the oxen.')
  await popup.pictures('paragraph')
  await popup.close()
  expect(await app.paste()).toBe('Nobody enjoyed it, least of all the oxen.')

  popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.click('Copy chapter: Two gates and a box')
  await expect.poll(popup.headline).toBe('Copied 1 chapter')
  const chapter = await popup.marked()
  await popup.close()
  expect(await app.paste()).toBe(chapter)
  expect(chapter).toMatch(/^A lock is a box[^]*Is it pumped\?\n\nNo, the water/)

  popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.click('Is it pumped?')
  await expect.poll(popup.headline).toBe('Copied 1 paragraph')
  await popup.click('Copy all')
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect((await app.paste()).split('\n\n')).toHaveLength(5)
})

test('each format is copied when chosen and remembered', async () => {
  await app.watch('canal000001')
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.click('Timestamps')
  await expect.poll(popup.marked).toMatch(/^0:06 Water/)
  await popup.pictures('timestamps')
  const timed = await popup.marked()
  await popup.close()
  expect(await app.paste()).toBe(timed)

  popup = await app.open()
  await expect.poll(popup.marked).toMatch(/^0:06 Water/)
  await popup.click('Markdown')
  await expect.poll(popup.marked).toMatch(/^# How/)
  await popup.pictures('markdown')
  await popup.close()
  expect(await app.paste()).toMatch(
    /^# How a canal lock lifts a boat\nhttps:\/\/www\.youtube\.com\/watch\?v=canal000001\n\n## The problem with hills\n\nWater[^]*\n\n## Two gates and a box\n\nA lock/,
  )

  await app.watch('second00002')
  popup = await app.open()
  await expect.poll(popup.marked).toMatch(/^# A second video/)
  await popup.close()
})

test('another language is copied and remembered', async () => {
  await app.watch('canal000001')
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const names = 'document.querySelector("select").innerText.trim().split(/\\s*\\n\\s*/).join()'
  expect(await popup.evaluate(names)).toBe('English,German,Kurdish')
  await popup.choose('German')
  await expect.poll(popup.marked).toBe('Wasser fließt bergab, und Boote fahren mit.')
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toBe('Wasser fließt bergab, und Boote fahren mit.')

  popup = await app.open()
  await expect.poll(popup.marked).toMatch(/^Wasser/)
  await popup.close()

  // This video has no German subtitles, so it falls back to its own language.
  await app.watch('second00002')
  popup = await app.open()
  await expect.poll(popup.marked).toBe('This is another video.')
  await popup.close()

  // A remembered language also finds its regional version.
  await app.watch('austria0007')
  popup = await app.open()
  await expect.poll(popup.marked).toMatch(/^Wasser/)
  expect(await popup.evaluate('document.querySelector("select").selectedOptions[0].text')).toBe(
    'German (Austria)',
  )
  await popup.close()

  // German was asked for once, although the popup showed it twice for the first video.
  expect(app.youtube.asked.map(({ language }) => language)).toEqual(['en', 'de', 'en', 'de-AT'])
})

test('a selection made with the mouse can be copied and does not trigger a click', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const start = await popup.middle('Water runs')
  await popup.drag({ x: 22, y: start.y }, { x: 180, y: start.y })
  const selected = await popup.evaluate<string>('String(getSelection())')
  expect(water).toContain(selected)
  expect(selected.length).toBeGreaterThan(8)
  expect(await popup.headline()).toBe('Copied')
  await popup.evaluate("document.execCommand('copy')")
  await expect.poll(popup.headline).toBe('Copied your selection')
  expect(await popup.marked()).toBe('')
  await popup.close()
  expect(await app.paste()).toBe(selected)
})

test('the keyboard reaches every control', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const seen: string[] = []
  const name = `(document.activeElement.ariaLabel ?? document.activeElement.textContent).slice(0, 24)`
  for (let step = 0; step < 7; step += 1) {
    await popup.press('Tab')
    seen.push(await popup.evaluate<string>(name))
  }
  expect(seen.slice(0, 6)).toEqual([
    'Copy again',
    'Text',
    'Timestamps',
    'Markdown',
    'Subtitle language',
    'Copy chapter: The proble',
  ])
  expect(seen[6]).toMatch(/^Water runs/)
  await popup.press('Enter')
  await expect.poll(popup.headline).toBe('Copied 1 paragraph')
  await popup.close()
  expect(await app.paste()).toMatch(/^Water runs[^]*on the way\.$/)
})
