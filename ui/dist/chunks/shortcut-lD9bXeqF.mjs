// src/shared/shortcut.ts
/** An Electron accelerator as the keys on the person's keyboard: `⌘⇧H`, or `Ctrl+Shift+H`. */
var IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
function formatShortcut(accelerator) {
	if (IS_MAC) return accelerator.replace(/CommandOrControl|Command|Super|Meta/g, "⌘").replace(/Option|Alt/g, "⌥").replace(/Control|Ctrl/g, "⌃").replace(/Shift/g, "⇧").replace(/\+/g, "");
	return accelerator.replace(/CommandOrControl/g, "Ctrl").replace(/Command|Super|Meta/g, "Win").replace(/Option/g, "Alt");
}
export { formatShortcut as n, IS_MAC as t };
