import { n as ESCAPE_PRIORITY, r as useEscapeLayer, t as useMenuKeyboard } from "./useMenuKeyboard-SqM8O9z5.mjs";
import { useChatLauncher } from "@kirocrew/app-sdk";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
// src/Menu.tsx
/** A menu at the pointer, or under a button. */
function MenuRow({ label, Icon, shortcut, danger = false, onPick }) {
	return /* @__PURE__ */ jsx("div", {
		role: "menuitem",
		tabIndex: 0,
		onClick: onPick,
		onKeyDown: (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				e.stopPropagation();
				onPick();
			}
		},
		style: {
			padding: "6px 16px",
			fontSize: 12,
			cursor: "pointer",
			color: danger ? "var(--danger)" : "var(--text)"
		},
		onMouseEnter: (e) => {
			e.currentTarget.style.background = "rgba(255,255,255,0.1)";
		},
		onMouseLeave: (e) => {
			e.currentTarget.style.background = "transparent";
		},
		children: /* @__PURE__ */ jsxs("span", {
			style: {
				display: "flex",
				alignItems: "center",
				gap: 8
			},
			children: [
				/* @__PURE__ */ jsx("span", {
					style: {
						width: 14,
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "center",
						flexShrink: 0,
						opacity: .85
					},
					children: /* @__PURE__ */ jsx(Icon, { size: 13 })
				}),
				label,
				shortcut && /* @__PURE__ */ jsx("span", {
					style: {
						marginLeft: "auto",
						paddingLeft: 16,
						fontSize: 11,
						color: "var(--text-muted)",
						flexShrink: 0
					},
					children: shortcut
				})
			]
		})
	});
}
function MenuLine() {
	return /* @__PURE__ */ jsx("div", {
		role: "separator",
		style: {
			height: 1,
			background: "var(--border)",
			margin: "2px 0"
		}
	});
}
/** Its rows close it before they act. */
function Menu({ at, onClose, children }) {
	const ref = useRef(null);
	const [place, setPlace] = useState(at);
	const [opener] = useState(() => document.activeElement);
	useMenuKeyboard({
		enabled: true,
		containerRef: ref
	});
	useEscapeLayer(true, onClose, ESCAPE_PRIORITY.menu);
	useLayoutEffect(() => {
		const menu = ref.current;
		return () => {
			if (menu?.contains(document.activeElement)) opener?.focus?.();
		};
	}, [opener]);
	useLayoutEffect(() => {
		const box = ref.current?.getBoundingClientRect();
		if (!box) return;
		const x = at.x + box.width > window.innerWidth ? Math.max(0, at.x - box.width) : at.x;
		const y = at.y + box.height > window.innerHeight ? Math.max(0, at.y - box.height) : at.y;
		if (x !== place.x || y !== place.y) setPlace({
			x,
			y
		});
	});
	useEffect(() => {
		const outside = (e) => {
			if (!ref.current?.contains(e.target)) onClose();
		};
		window.addEventListener("mousedown", outside, true);
		window.addEventListener("blur", onClose);
		return () => {
			window.removeEventListener("mousedown", outside, true);
			window.removeEventListener("blur", onClose);
		};
	}, [onClose]);
	return /* @__PURE__ */ jsx("div", {
		ref,
		role: "menu",
		style: {
			position: "fixed",
			left: place.x,
			top: place.y,
			zIndex: 99999,
			minWidth: 160,
			padding: "4px 0",
			background: "var(--bg-elevated)",
			border: "1px solid var(--border)",
			borderRadius: 6,
			boxShadow: "0 4px 12px var(--shadow)",
			whiteSpace: "nowrap"
		},
		children
	});
}
// src/panel/chat.ts
/** Mochi's chat: one of the person's own, kept under one key, that Mochi's agent answers. */
var CHAT = "mochi";
var AGENT = "mochi";
/** What the App Kit lets this app do to that chat besides showing it. */
function useChatActions() {
	const { createChat, requestDelete } = useChatLauncher();
	return {
		open: useCallback(async () => {
			if (!createChat) throw new Error("this Kiro Crew cannot open the chat");
			await createChat({
				slotKey: CHAT,
				agent: AGENT
			});
		}, [createChat]),
		remove: useCallback(async () => {
			if (!requestDelete) throw new Error("this Kiro Crew cannot delete the chat");
			return requestDelete({ slotKey: CHAT });
		}, [requestDelete])
	};
}
export { MenuRow as a, MenuLine as i, useChatActions as n, Menu as r, CHAT as t };
