import type { Answer, Question } from '@/lib/messages'

/** Ask the page in front. A page without the content script does not answer. */
export async function askPage(language: string | null): Promise<Answer> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    const question: Question = { type: 'subtitles', language }
    const answer: Answer | undefined = await chrome.tabs.sendMessage(tab!.id!, question)
    return answer ?? { ok: false, problem: 'no-page' }
  } catch {
    return { ok: false, problem: 'no-page' }
  }
}
