<img src="docs/icon.png" alt="" width="96" align="left">

# Transclip

Transcript, clipboard, done.

<br clear="left">

![The popup with a video's transcript, already copied](docs/screenshot.png)

A Chrome extension that copies the subtitles of a YouTube video as clean text. Click the toolbar
button, then paste.

Transclip is free, open source and independent. YouTube is a trademark of Google LLC, which neither
made nor endorses this extension.

## Install

It is not in the Chrome Web Store yet, so you load it yourself:

1. Download the file ending in `-chrome.zip` from the
   [latest release](https://github.com/T-Berger/transclip/releases/latest) and unzip it.
2. Move the folder to a place where it can stay. Chrome runs the extension from there.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Choose **Load unpacked** and select the folder.
5. Pin the button: click the puzzle piece in the toolbar, then the pin beside the name.
6. Reload any YouTube tabs that were already open.

Chrome does not update it for you. To update, replace the files in that folder with the new ones and
click the reload arrow on `chrome://extensions`. Your settings stay.

To build it yourself, run `npm ci` and `npm run build`, then select this project's `dist/` folder in
step 4.

## Use it

- **Copy everything:** open a video and click the button. The text is on your clipboard as soon as
  the popup says **Copied**. This replaces what was there before.
- **Copy a part:** click a paragraph, or **Copy chapter**. You can also select words with the mouse
  and copy them as usual. Marked text is what the clipboard holds.
- **Change the format:** **Text** has words only. **Timestamps** puts the time before each
  paragraph. **Markdown** adds the title, the link and chapter headings.
- **Change the language:** the list shows the subtitles this video offers.

The last format and language are used again next time. Without a chosen language you get the one
spoken in the video. To open the popup with keys, set a shortcut on `chrome://extensions/shortcuts`.

## What to expect

- Sound tags such as [music] and (Laughter) are removed. Words that YouTube hides stay as [ __ ].
- Automatic subtitles are copied as YouTube wrote them, mistakes included.
- A video can have several versions of one language, such as French (Canada) and French (France), or
  written and automatic English. YouTube chooses one and does not say which, so the list shows only
  **French** or **English**. You cannot choose the version.
- A few languages, such as Kurdish and Esperanto, are listed by YouTube but not sent, and so are the
  automatic subtitles of some Shorts. The popup says so.
- Private, members-only and age-restricted videos may not work, because requests are sent without
  your account.
- YouTube's mobile site, YouTube Music and videos inside other websites are not supported.

## How it gets the text

When you open the popup, the extension sends the request that YouTube's own **Show transcript**
panel sends, once for each video and language. If you came to the video from another one, it also
loads the video's page once, to read its title and languages.

YouTube's terms restrict automated requests. That is why nothing is sent until you open the popup.

## Build and test

| Command              | What it does                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| `npm run dev`        | Open a development browser that reloads changes                         |
| `npm run test:unit`  | Test reading YouTube's answers and shaping the text                     |
| `npm run check:all`  | Format, lint, unit tests, packaging and browser tests with sample pages |
| `npm run check:live` | Copy from real YouTube videos with the built extension                  |

The browser tests open the real popup, paste with the keyboard and compare. They run in a hidden
browser with its own clipboard and save pictures in `test-results/pictures/`.

Run `check:live` before a release, and whenever subtitles stop arriving. Most repairs belong in
`src/lib/youtube.ts`.

See [PRIVACY.md](PRIVACY.md) for what is stored and sent.

## Report a problem

Open an issue and include a link to the video. Issues are public.

## Licence

[MIT](LICENSE)
