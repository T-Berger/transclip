import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/assets/globals.css'

export function renderPage(title: string, page: ReactNode) {
  document.title = title
  document.documentElement.lang = chrome.i18n.getUILanguage()
  createRoot(document.getElementById('root')!).render(<StrictMode>{page}</StrictMode>)
}
