/** An Electron accelerator as the keys on the person's keyboard: `⌘⇧H`, or `Ctrl+Shift+H`. */
export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function formatShortcut(accelerator: string): string {
  if (IS_MAC) {
    return accelerator
      .replace(/CommandOrControl|Command|Super|Meta/g, '\u2318')
      .replace(/Option|Alt/g, '\u2325')
      .replace(/Control|Ctrl/g, '\u2303')
      .replace(/Shift/g, '\u21e7')
      .replace(/\+/g, '')
  }
  return accelerator
    .replace(/CommandOrControl/g, 'Ctrl')
    .replace(/Command|Super|Meta/g, 'Win')
    .replace(/Option/g, 'Alt')
}
