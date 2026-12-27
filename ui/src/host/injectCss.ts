/**
 * Put a stylesheet into the document once. An app bundle is one ES module with
 * no stylesheet beside it, so a `.css` file is read as text and added here.
 */
export function injectCss(id: string, css: string): void {
  const elementId = `mochi-style-${id}`
  if (document.getElementById(elementId)) return
  const style = document.createElement('style')
  style.id = elementId
  style.textContent = css
  document.head.appendChild(style)
}
