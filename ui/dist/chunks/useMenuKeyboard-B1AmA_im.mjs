import { r as useDocumentImeLatch } from "./useEscapeLayer-BYJa4_Ne.mjs";
import { useEffect } from "react";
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
export { useMenuKeyboard as t };
