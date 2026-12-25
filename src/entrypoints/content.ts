import { defineContentScript } from 'wxt/utils/define-content-script'

import product from '../../starter.config.json'
import type { Answer, Question } from '@/lib/messages'
import { readSubtitles } from '@/page/read'

/** Does nothing until the popup asks. */
export default defineContentScript({
  matches: [product.site + '/*'],
  // Later, a click while the page is still loading would find nobody to answer.
  runAt: 'document_start',
  main() {
    chrome.runtime.onMessage.addListener(
      (question: Question, _sender, reply: (answer: Answer) => void) => {
        if (question.type !== 'subtitles') return false
        readSubtitles(question.language)
          .then(reply)
          .catch(() => reply({ ok: false, problem: 'changed' }))
        return true
      },
    )
  },
})
