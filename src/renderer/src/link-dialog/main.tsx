// F-028: the link question's page, in its own view with its own preload (`window.linkQuestion`
// only; no `window.bookReader`). It asks main for the address and the theme, then draws the
// dialog. Nothing here can open a link: main does, after a valid "Open".
import '@fontsource-variable/atkinson-hyperlegible-mono'
import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource-variable/nunito'
import '../styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LinkDialog } from './link-dialog'

async function start(): Promise<void> {
  // The view is transparent: the book shows through the dimmed backdrop.
  document.body.style.background = 'transparent'
  // Nothing may be dropped here, and Ctrl + wheel never zooms this page.
  window.addEventListener('dragover', (event) => event.preventDefault())
  window.addEventListener('drop', (event) => event.preventDefault())
  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey) event.preventDefault()
    },
    { passive: false }
  )

  const api = window.linkQuestion
  if (api === undefined) return
  const question = await api.getLinkQuestion().catch(() => null)
  if (question === null) {
    // No question (or not ours to show): close this view at once.
    void api.answerLinkQuestion('cancel').catch(() => undefined)
    return
  }
  document.documentElement.setAttribute('data-theme', question.theme)
  document.documentElement.setAttribute('data-look', question.look)

  const root = document.getElementById('root')
  if (root === null) return
  createRoot(root).render(
    <StrictMode>
      <LinkDialog api={api} question={question} />
    </StrictMode>
  )
}

void start()
