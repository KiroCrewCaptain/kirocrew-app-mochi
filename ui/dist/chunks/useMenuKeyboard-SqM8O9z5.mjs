import { useEffect, useLayoutEffect, useRef } from "react";
// src/host/imeLatch.ts
/**
* Tells a key press apart from one an input method (Chinese, Japanese, Korean) is
* using to compose text, as the dashboard's guard does for document listeners.
*/
/** Some browsers send the key that commits a word just after the composition ends. */
var POST_COMPOSITION_MS = 50;
/** Korean has no candidate to pick, so the key after it is the person's own. */
var HANGUL = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]$/;
function createImeLatch() {
	let latched = false;
	let timer;
	const claimKey = (e) => {
		if (!(latched || e.isComposing || e.keyCode === 229)) return true;
		if (!e.isComposing && e.keyCode !== 229) e.preventDefault();
		e.stopPropagation();
		return false;
	};
	return {
		onCompositionStart() {
			clearTimeout(timer);
			latched = true;
		},
		onCompositionEnd(data) {
			if (data && HANGUL.test(data)) {
				clearTimeout(timer);
				latched = false;
				return;
			}
			latched = true;
			timer = setTimeout(() => {
				latched = false;
			}, POST_COMPOSITION_MS);
		},
		reset() {
			clearTimeout(timer);
			latched = false;
		},
		claimKey
	};
}
/** The latch, fed by every input in the document while *enabled*. */
function useDocumentImeLatch(enabled = true) {
	const latchRef = useRef();
	if (!latchRef.current) latchRef.current = createImeLatch();
	const latch = latchRef.current;
	useEffect(() => {
		if (!enabled) return;
		latch.reset();
		const onCompositionStart = () => latch.onCompositionStart();
		const onCompositionEnd = () => latch.onCompositionEnd();
		const onRecover = () => latch.reset();
		document.addEventListener("compositionstart", onCompositionStart, true);
		document.addEventListener("compositionend", onCompositionEnd, true);
		document.addEventListener("focusout", onRecover, true);
		return () => {
			document.removeEventListener("compositionstart", onCompositionStart, true);
			document.removeEventListener("compositionend", onCompositionEnd, true);
			document.removeEventListener("focusout", onRecover, true);
			latch.reset();
		};
	}, [enabled, latch]);
	return latch;
}
// src/host/useEscapeLayer.ts
/**
* One order for everything in a window that answers Escape, as the dashboard's
* hook of the same name: the layer on top answers, and one press closes one thing.
*/
/** Higher answers first; overlays are asked before every document listener. */
var ESCAPE_PRIORITY = {
	panel: -10,
	composer: 0,
	flyout: 10,
	menu: 20,
	dialog: 20,
	overlay: 30
};
var layers = [];
var nextSeq = 0;
/** Presses an overlay left alone: the other layers skip them too. */
var yielded = /* @__PURE__ */ new WeakSet();
var isOverlay = (layer) => layer.priority >= ESCAPE_PRIORITY.overlay;
function dispatch(e, overlays) {
	if (e.key !== "Escape" || e.defaultPrevented || yielded.has(e)) return;
	const ordered = layers.filter((l) => isOverlay(l) === overlays).sort((a, b) => b.priority - a.priority || b.seq - a.seq);
	for (const layer of ordered) {
		const verdict = layer.handle(e);
		if (verdict === "pass") continue;
		if (verdict === "take") {
			e.preventDefault();
			e.stopPropagation();
		} else yielded.add(e);
		return;
	}
}
var onKeyDown = (e) => dispatch(e, false);
var onOverlayKeyDown = (e) => dispatch(e, true);
function push(layer) {
	const overlay = isOverlay(layer);
	const target = overlay ? window : document;
	const listener = overlay ? onOverlayKeyDown : onKeyDown;
	const armed = () => layers.some((l) => isOverlay(l) === overlay);
	if (!armed()) target.addEventListener("keydown", listener, true);
	layers.push(layer);
	return () => {
		const i = layers.indexOf(layer);
		if (i >= 0) layers.splice(i, 1);
		if (!armed()) target.removeEventListener("keydown", listener, true);
	};
}
/** Answer Escape while *active*. Returning nothing means `take`. */
function useEscapeLayer(active, onEscape, priority = 0) {
	const handler = useRef(onEscape);
	handler.current = onEscape;
	useLayoutEffect(() => {
		if (!active) return;
		return push({
			seq: ++nextSeq,
			priority,
			handle: (e) => handler.current(e) ?? "take"
		});
	}, [active, priority]);
}
// src/host/editableTarget.ts
function asElement(node) {
	return node ? node : null;
}
/** Whether typing goes into *el*. */
function isEditableElement(el) {
	if (!el) return false;
	return [
		"INPUT",
		"TEXTAREA",
		"SELECT"
	].includes(el.tagName) || el.isContentEditable === true;
}
/** The element that holds focus, inside open shadow roots too. */
function deepActiveElement() {
	let active = asElement(document.activeElement);
	while (active?.shadowRoot?.activeElement) active = asElement(active.shadowRoot.activeElement);
	return active;
}
// src/host/useMenuKeyboard.ts
/**
* Keyboard handling of an open `role="menu"`, as the dashboard's hook of the same
* name: the arrows walk the rows and wrap, Home and End jump, Tab stays inside.
* Closing on Escape is the caller's.
*/
function menuItemsOf(container) {
	if (!container) return [];
	return Array.from(container.querySelectorAll("[role=\"menuitem\"],[role=\"menuitemradio\"],[role=\"menuitemcheckbox\"],[role=\"button\"],button")).filter((el) => !el.hasAttribute("disabled") && el.getAttribute("aria-disabled") !== "true");
}
/** Handle one key press; `true` when the menu used it. */
function handleMenuKeydown(e, getItems, imeLatch) {
	if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
		if (e.altKey || e.ctrlKey || e.metaKey) return false;
		const focusable = getItems();
		if (focusable.length === 0) return false;
		if (!imeLatch.claimKey(e)) return true;
		e.preventDefault();
		if (e.key === "Home") {
			focusable[0].focus();
			return true;
		}
		if (e.key === "End") {
			focusable[focusable.length - 1].focus();
			return true;
		}
		const idx = focusable.indexOf(document.activeElement);
		focusable[idx === -1 ? e.key === "ArrowDown" ? 0 : focusable.length - 1 : (idx + (e.key === "ArrowDown" ? 1 : -1) + focusable.length) % focusable.length].focus();
		return true;
	}
	if (e.key !== "Tab") return false;
	const focusable = getItems();
	if (focusable.length === 0) return false;
	const first = focusable[0];
	const last = focusable[focusable.length - 1];
	if (e.shiftKey && document.activeElement === first) {
		if (!imeLatch.claimKey(e)) return true;
		e.preventDefault();
		last.focus();
		return true;
	}
	if (!e.shiftKey && document.activeElement === last) {
		if (!imeLatch.claimKey(e)) return true;
		e.preventDefault();
		first.focus();
		return true;
	}
	return false;
}
function useMenuKeyboard(opts) {
	const { enabled, containerRef, focusFirstOnOpen = true } = opts;
	const imeLatch = useDocumentImeLatch(enabled);
	useEffect(() => {
		if (!enabled) return;
		const items = () => menuItemsOf(containerRef.current);
		if (focusFirstOnOpen) items()[0]?.focus();
		const onKey = (e) => {
			const active = deepActiveElement();
			if (active && !containerRef.current?.contains(active)) {
				if (isEditableElement(active)) return;
			}
			handleMenuKeydown(e, items, imeLatch);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [
		enabled,
		focusFirstOnOpen,
		containerRef,
		imeLatch
	]);
}
export { useDocumentImeLatch as i, ESCAPE_PRIORITY as n, useEscapeLayer as r, useMenuKeyboard as t };
