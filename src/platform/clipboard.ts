/** Chrome refuses the clipboard until the popup has focus, which can follow just after it opens. */
export async function writeClipboard(text: string): Promise<boolean> {
  if (!document.hasFocus()) {
    await new Promise<void>((resolve) => {
      window.addEventListener('focus', () => resolve(), { once: true })
      setTimeout(resolve, 1000)
    })
  }
  return navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  )
}
