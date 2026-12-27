function asElement(node: Element | null | undefined): HTMLElement | null {
  return node ? (node as HTMLElement) : null
}

/** Whether typing goes into *el*. */
export function isEditableElement(el: HTMLElement | null): boolean {
  if (!el) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable === true
}

/** The element that holds focus, inside open shadow roots too. */
export function deepActiveElement(): HTMLElement | null {
  let active = asElement(document.activeElement)
  while (active?.shadowRoot?.activeElement) active = asElement(active.shadowRoot.activeElement)
  return active
}
