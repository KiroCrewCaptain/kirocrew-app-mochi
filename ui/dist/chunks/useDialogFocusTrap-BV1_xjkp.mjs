import { i as useDocumentImeLatch } from "./useMenuKeyboard-SqM8O9z5.mjs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
// src/host/useDialogFocusTrap.ts
/**
* Keyboard handling of a modal dialog, as the dashboard's hook of the same name:
* focus moves in when it opens and back when it closes, and Tab stays inside.
*/
var FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex=\"-1\"])";
/** What Tab can land on, in DOM order. */
var tabStops = (container) => Array.from(container?.querySelectorAll(FOCUSABLE) ?? []).filter((el) => el.tabIndex >= 0 && !el.matches(":disabled"));
var nextTrapOrder = 0;
var armedTabTraps = /* @__PURE__ */ new Set();
var newestArmedTrap = () => Math.max(-1, ...armedTabTraps);
function useDialogFocusTrap(containerRef, onEscape, { enabled = true, handleEscape = true, restoreFocus = true } = {}) {
	const [opener] = useState(() => document.activeElement);
	useEffect(() => {
		const active = document.activeElement;
		const target = containerRef.current?.contains(active) ? opener : active;
		const restoreTo = restoreFocus ? target : null;
		(tabStops(containerRef.current)[0] ?? containerRef.current)?.focus({ preventScroll: true });
		return () => restoreTo?.focus?.({ preventScroll: true });
	}, [
		containerRef,
		restoreFocus,
		opener
	]);
	const imeLatch = useDocumentImeLatch(enabled);
	const mountOrderRef = useRef(0);
	useLayoutEffect(() => {
		mountOrderRef.current = ++nextTrapOrder;
	}, []);
	useLayoutEffect(() => {
		if (!enabled) return;
		const order = mountOrderRef.current;
		armedTabTraps.add(order);
		const onKey = (e) => {
			if (e.key === "Escape" && handleEscape) {
				if (!imeLatch.claimKey(e)) return;
				onEscape();
				return;
			}
			const container = containerRef.current;
			if (e.key !== "Tab" || !container) return;
			if (newestArmedTrap() !== order) return;
			const items = tabStops(container).filter((el) => el.offsetParent !== null);
			if (!items.length) return;
			const firstEl = items[0];
			const lastEl = items[items.length - 1];
			const active = document.activeElement;
			const wrapsForward = !e.shiftKey && active === lastEl;
			const wrapsBackward = e.shiftKey && (active === firstEl || active === container);
			const refocuses = !wrapsForward && !wrapsBackward && !container.contains(active);
			if (!wrapsForward && !wrapsBackward && !refocuses) return;
			if (!imeLatch.claimKey(e)) return;
			e.preventDefault();
			(wrapsBackward ? lastEl : firstEl).focus();
		};
		window.addEventListener("keydown", onKey, true);
		return () => {
			window.removeEventListener("keydown", onKey, true);
			armedTabTraps.delete(order);
		};
	}, [
		containerRef,
		onEscape,
		enabled,
		handleEscape,
		imeLatch
	]);
}
export { useDialogFocusTrap as t };
