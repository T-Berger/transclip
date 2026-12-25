import { expect, test } from '@playwright/test'

import { install, type Installed } from './youtube.ts'

/*
 * One test for each bug found so far. The comment above a test says what went wrong, so a failure
 * here means that bug is back. Problems with the messages themselves are in problems.spec.ts.
 */

let app: Installed
test.beforeEach(async () => {
  app = await install()
})
test.afterEach(() => app.context.close())

const chosen = 'document.querySelector("select").selectedOptions[0].text'
const listed = '[...document.querySelector("select").options].map((item) => item.text).join()'

/** A promise and the function that settles it. */
function gate() {
  let open = () => {}
  const closed = new Promise<void>((done) => (open = done))
  return { closed, open }
}

// Was: "Open a YouTube video first" on a video, because the page script had not started yet.
test('a click while the page is still loading waits for it, then copies', async () => {
  const page = gate()
  app.youtube.slow = page.closed
  await app.tab.goto('https://www.youtube.com/watch?v=canal000001', { waitUntil: 'commit' })
  const popup = await app.open()
  await app.tab.waitForTimeout(500)
  expect(await popup.headline()).toBe('Reading subtitles')
  expect(app.youtube.asked).toEqual([])
  page.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toMatch(/^Water runs/)
})

// Was: the popup showed the new format while the clipboard held the old one.
test('a format chosen while a language is on its way is the one that is copied', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const answer = gate()
  app.youtube.held = answer.closed
  await popup.choose('German')
  await expect.poll(popup.headline).toBe('Getting German')
  await popup.click('Timestamps')
  answer.open()
  await expect.poll(popup.marked).toBe('0:06 Wasser fließt bergab, und Boote fahren mit.')
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toBe('0:06 Wasser fließt bergab, und Boote fahren mit.')
})

// Was: the new format stood under "Copied" a moment before it was on the clipboard.
test('a format is not shown as copied before it is on the clipboard', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.evaluate(`(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard)
    navigator.clipboard.writeText = async (text) => {
      await new Promise((done) => (window.finish = done))
      return write(text)
    }
  })()`)
  await popup.click('Markdown')
  await app.tab.waitForTimeout(300)
  expect(await popup.marked()).toMatch(/^Water runs/)
  await popup.evaluate('window.finish()')
  await expect.poll(popup.marked).toMatch(/^# How/)
  await popup.close()
  expect(await app.paste()).toMatch(/^# How/)
})

// Was: an error without a way out, although the video had subtitles in its own language.
test('a remembered language that YouTube does not send gives way to the spoken one', async () => {
  await app.watch('canal000001')
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.choose('German')
  await expect.poll(popup.marked).toMatch(/^Wasser/)
  await popup.close()

  await app.watch('missing0011')
  popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  expect(await popup.evaluate(chosen)).toBe('English')
  await popup.close()
  expect(await app.paste()).toMatch(/^Water runs/)

  // German is still the choice for the next video that has it.
  await app.watch('austria0007')
  popup = await app.open()
  await expect.poll(popup.marked).toMatch(/^Wasser/)
})

// Was: "[Nope!]" disappeared, and "(Laughter) (Applause)" stayed when both stood together.
test('sounds go, and words that only look like sounds stay', async () => {
  await app.watch('bracket0008')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toBe(
    '[Nope!] I said, "Never." Then what the [ __ ] happened? [Anna]: Good morning.',
  )
})

// Was: "English (auto-generated)" above subtitles that a person had written.
test('a language with several versions is never named as one of them', async () => {
  await app.watch('variant0009')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  expect(await popup.evaluate(chosen)).toBe('English')
  expect(await popup.evaluate(listed)).toBe('Chinese,English,Portuguese (Brazil)')
})

// Was: "Wait a few minutes", which never helps with a language YouTube does not send.
test('a video only in a language YouTube does not send says so', async () => {
  await app.watch('kurdish0010')
  await app.occupyClipboard()
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('YouTube did not send these subtitles')
  expect(await popup.text()).not.toContain('Wait a few minutes')
  await popup.close()
  expect(await app.paste()).toBe('Something else')
})

// YouTube leaves the first video's data in the page, so later videos could get its text or title.
test('going to another video and back copies the right one each time', async () => {
  await app.watch('canal000001')
  for (const [id, title, start] of [
    ['canal000001', 'How a canal lock lifts a boat', /^Water runs/],
    ['second00002', 'A second video', /^This is another video\.$/],
    ['canal000001', 'How a canal lock lifts a boat', /^Water runs/],
  ] as const) {
    await app.tab.evaluate((to) => history.pushState({}, '', '/watch?v=' + to), id)
    const popup = await app.open()
    await expect.poll(popup.headline).toBe('Copied')
    expect(await popup.text()).toContain(title)
    await popup.close()
    expect(await app.paste()).toMatch(start)
  }
})

test('a Short is copied, and its link opens the normal player', async () => {
  await app.tab.goto('https://www.youtube.com/shorts/canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.click('Markdown')
  await expect.poll(popup.marked).toMatch(/^# How/)
  await popup.close()
  expect(await app.paste()).toMatch(/\nhttps:\/\/www\.youtube\.com\/watch\?v=canal000001\n/)
})

// Chrome cuts open tabs off from an updated extension until they are reloaded.
test('after an update an open tab asks for a reload, and then works', async () => {
  await app.watch('canal000001')
  await app.occupyClipboard()
  await app.update()
  let popup = await app.open()
  await expect.poll(popup.headline).toBe('Open a YouTube video first')
  expect(await popup.text()).toContain('reload the page once')
  await popup.close()
  expect(await app.paste()).toBe('Something else')

  await app.tab.reload()
  popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  await popup.close()
  expect(await app.paste()).toMatch(/^Water runs/)
})

// Was: the "Copy this" tag lay over the paragraph under the pointer, or over "Copy chapter".
test('the tag on a paragraph covers no words', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const paragraphs = ['Water runs', 'Nobody enjoyed', 'A lock is a box', 'Is it pumped?']
  for (const words of [...paragraphs, 'Markdown', '# How', '## The', ...paragraphs]) {
    if (words === 'Markdown') {
      await popup.click(words)
      await expect.poll(popup.marked).toMatch(/^# How/)
      continue
    }
    await popup.hover(words)
    // The tag fades in.
    await app.tab.waitForTimeout(250)
    const covered = await popup.evaluate<string[]>(`(() => {
      const tag = [...document.querySelectorAll('[data-label]')]
        .find((item) => getComputedStyle(item).opacity === '1')
      if (!tag) throw new Error('No tag is shown')
      const over = tag.getBoundingClientRect()
      const texts = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT)
      const found = []
      while (texts.nextNode()) {
        const range = document.createRange()
        range.selectNodeContents(texts.currentNode)
        for (const text of range.getClientRects()) {
          const wide = Math.min(text.right, over.right) - Math.max(text.left, over.left)
          const high = Math.min(text.bottom, over.bottom) - Math.max(text.top, over.top)
          // Letters have a little empty room above and below them.
          if (wide > 0 && high > 3) found.push(texts.currentNode.data.slice(0, 30))
        }
      }
      return found
    })()`)
    expect(covered, 'under the tag of: ' + words).toEqual([])
  }
})

// Was: the arrow of the language list touched the last letter.
test('the language name ends before its arrow', async () => {
  await app.watch('canal000001')
  const popup = await app.open()
  await expect.poll(popup.headline).toBe('Copied')
  const room = await popup.evaluate<number>(`(() => {
    const list = document.querySelector('select')
    const end = list.getBoundingClientRect().right - parseFloat(getComputedStyle(list).paddingRight)
    return list.parentElement.querySelector('svg').getBoundingClientRect().left - end
  })()`)
  expect(room).toBeGreaterThanOrEqual(3)
})
