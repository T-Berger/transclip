# Transclipped privacy and permissions

Updated 26 December 2026

**Check the name in Chrome’s extension settings.** Two builds use version 0.1.0.
The [earlier GitHub release](https://github.com/T-Berger/transclip/releases/tag/v0.1.0)
is called **Transclip**. The rest of this page describes the full **Transclipped** build with
the copy button at the bottom of the popup. The separate formatter for user-supplied captions
is outside the scope of this policy.

## If you use Transclip

The earlier release copies automatically on opening, on a successful retry **and when you
change the format or successfully load a different language**. It stores format and language
preferences locally. Subtitles can stay in tab memory after navigating within YouTube until
you request another video’s transcript or close or reload the tab. Transcript and watch-page
requests omit cookies but use browser defaults for redirects and referrers, so requests can
follow redirects and may include information about the referring page.

## Transclipped

Transclipped copies available subtitles from the video you open on desktop YouTube. It has no
account system, analytics, advertising or developer-operated server.

## Page access and network requests

The content script runs only in the top-level page at `https://www.youtube.com/*`. It waits for
the extension popup before requesting subtitles. It uses the current video ID, title, caption
languages, page language and YouTube web client version to request and format your transcript.

Opening the popup, choosing **Try again** after a loading error or selecting a language can send
the video ID, language and client version to YouTube’s internal transcript endpoint.
If the current video's metadata is missing, Transclipped may also request its watch
page using the video ID. If a saved language is unavailable, it may try the spoken language.

These requests use HTTPS, omit cookies and the referring page URL, and reject redirects.
YouTube still receives your IP address and normal network information and may be able to
associate requests with you. See [Google’s privacy policy](https://policies.google.com/privacy).
The extension sends no data to the developer or other services.

## Clipboard and storage

**Opening the popup or choosing Try again automatically replaces your clipboard on success.**
Choosing another format or language previews the result without changing your clipboard.
Copying that preview, a chapter or a paragraph replaces the clipboard again. If you have
selected Markdown, copied text can include the video title and a link to the video.
Transclipped writes plain text and never reads your clipboard. Your operating system,
clipboard history or clipboard sync may keep copies independently. Clear those separately
if needed.

The `storage` permission saves only your preferred format and language in your local Chrome
profile. Those settings are shared with incognito windows if you enable the extension there.
The extension does not save transcripts or video history to Chrome storage. It holds subtitles
and video details in tab memory to avoid repeating requests for the same video. It clears that
cache when you leave the video. The popup holds the displayed copy until you close it.

Removing Transclipped deletes its extension settings. It does not clear the system clipboard,
browser history or data YouTube may retain.

## Limited Use

Transclipped’s use of the information described here follows the
[Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use),
including the Limited Use requirements. The extension uses this information only to display and
copy the requested subtitles and remember your choices. The developer does not sell it, use it
for advertising or read it.

## Privacy questions

For general questions, use the [project issue tracker](https://github.com/T-Berger/transclip/issues).
Issues are public. Keep transcripts, clipboard contents, private links and credentials out of reports.
