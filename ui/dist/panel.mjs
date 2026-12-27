import { D as markPinnedSeen, E as getWatchlist, M as appFetch, _ as getMochiMessages, b as getPetState, f as clearFinishedWatches, j as updateWatchlist, k as unpinFile, l as i18nT, n as DEFAULT_PET_NAME, s as resolvePetName, x as getPinned } from "./chunks/builtinPacks-BQiUOSnO.mjs";
import { a as CHAT, i as useChatState, n as MenuLine, o as useChatActions, r as MenuRow, t as Menu } from "./chunks/Menu-xbOxamEl.mjs";
import { a as getMochiConfig, d as desktopBridge, f as onChange, n as WindowRoot, u as announceChange } from "./chunks/WindowRoot-BDURuYOv.mjs";
import { a as watchKindLabel, i as stateLabel, n as moodLabel, o as watchPriorityLabel, s as watchStatusLabel } from "./chunks/i18nKeys-BQxzIWk7.mjs";
import { n as takePictures } from "./chunks/handOver-Bk3iR0Ab.mjs";
import { t as fmtDateFields } from "./chunks/format-BYxk-9J5.mjs";
import { t as PanelErrorBoundary } from "./chunks/PanelErrorBoundary-DNmhcTkG.mjs";
import { t as useDialogFocusTrap } from "./chunks/useDialogFocusTrap-8_C9Jc-M.mjs";
import { n as useEscapeLayer, t as ESCAPE_PRIORITY } from "./chunks/useEscapeLayer-BYJa4_Ne.mjs";
import { ChatPanel, useAppEvents } from "@kirocrew/app-sdk";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Ellipsis, Eye, File, LayoutDashboard, Palette, Pin, PinOff, RotateCcw, Settings, Trash2, X } from "lucide-react";
import { MarkdownRenderer } from "@kirocrew/app-sdk/ui";
import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";
// src/panel/Chat.tsx
/** The dashboard's own chat, on Mochi's. */
/** A web link goes to the browser: this window opens no other. */
function followLink(e) {
	if (e.defaultPrevented) return;
	const link = e.target.closest?.("a[href]");
	if (!(link instanceof HTMLAnchorElement) || link.protocol !== "https:" || link.origin === window.location.origin) return;
	e.preventDefault();
	desktopBridge()?.openExternal?.(link.href);
}
function Chat() {
	const { open } = useChatActions();
	const [state, setState] = useState({
		opened: 0,
		opening: false,
		error: null
	});
	const tried = useRef(false);
	/** Filled by the chat; it takes files from the time it is shown. */
	const attach = useRef(null);
	const shown = useRef(false);
	const pictures = useRef([]);
	const attachPictures = useCallback(() => {
		if (!shown.current || !attach.current || pictures.current.length === 0) return;
		const taken = pictures.current.splice(0);
		attach.current(taken.map(({ file }) => file));
		for (const { attached } of taken) attached();
	}, []);
	useEffect(() => takePictures((file, attached) => {
		pictures.current.push({
			file,
			attached
		});
		attachPictures();
	}), [attachPictures]);
	const onStatus = useCallback((status) => {
		shown.current = status.state === "shown";
		if (shown.current) {
			tried.current = false;
			attachPictures();
		}
		if (status.state !== "gone") return;
		if (tried.current) {
			setState((s) => ({
				...s,
				error: /* @__PURE__ */ new Error("the chat is gone")
			}));
			return;
		}
		tried.current = true;
		setState((s) => ({
			...s,
			opening: true
		}));
		open().then(() => setState((s) => ({
			opened: s.opened + 1,
			opening: false,
			error: null
		})), (error) => setState((s) => ({
			...s,
			error
		})));
	}, [open, attachPictures]);
	if (state.error) throw state.error;
	if (state.opening) return null;
	return /* @__PURE__ */ jsx("div", {
		role: "presentation",
		onClick: followLink,
		style: {
			height: "100%",
			isolation: "isolate"
		},
		children: /* @__PURE__ */ jsx(ChatPanel, {
			slotKey: CHAT,
			conversationOnly: true,
			onStatus,
			attachRef: attach
		}, state.opened)
	});
}
// src/panel/Messages.tsx
/**
* What Mochi wrote for the chat on its own (a briefing, the result of a watch), above
* the chat: an app cannot add a line to a chat of the person's. Newest last.
*/
/** The times of the messages that were put away, on this computer. */
var PUT_AWAY = "mochi:messages-put-away";
function readPutAway() {
	try {
		const stored = JSON.parse(window.localStorage.getItem(PUT_AWAY) ?? "[]");
		return Array.isArray(stored) ? stored.filter((t) => typeof t === "number") : [];
	} catch {
		return [];
	}
}
function writePutAway(times) {
	try {
		window.localStorage.setItem(PUT_AWAY, JSON.stringify(times));
	} catch {}
}
var isMessage = (m) => {
	const { content, timestamp } = m ?? {};
	return typeof content === "string" && content !== "" && typeof timestamp === "number";
};
function useMessages() {
	const [messages, setMessages] = useState([]);
	const add = useCallback((more) => setMessages((before) => {
		const away = readPutAway();
		const known = /* @__PURE__ */ new Set([...away, ...before.map((m) => m.timestamp)]);
		const fresh = more.filter((m) => !known.has(m.timestamp));
		return fresh.length > 0 ? [...before, ...fresh].sort((a, b) => a.timestamp - b.timestamp) : before;
	}), []);
	useEffect(() => {
		let alive = true;
		getMochiMessages().then(({ messages: kept }) => {
			if (!alive || !Array.isArray(kept)) return;
			add(kept.filter(isMessage));
			const listed = new Set(kept.map((m) => m.timestamp));
			writePutAway(readPutAway().filter((t) => listed.has(t)));
		}, () => {});
		return () => {
			alive = false;
		};
	}, [add]);
	useAppEvents("mochi:chat-push", (data) => {
		if (isMessage(data)) add([data]);
	});
	useEffect(() => onChange("settings", () => {
		getMochiMessages().then(({ messages: kept }) => {
			if (Array.isArray(kept) && kept.length === 0) setMessages([]);
		}, () => {});
	}), []);
	const putAway = (timestamp) => {
		writePutAway([...readPutAway(), timestamp]);
		setMessages((before) => before.filter((m) => m.timestamp !== timestamp));
	};
	return {
		messages,
		putAway
	};
}
function when(timestamp) {
	const today = new Date(timestamp).toDateString() === (/* @__PURE__ */ new Date()).toDateString();
	return fmtDateFields(timestamp, {
		hour: "2-digit",
		minute: "2-digit",
		...today ? {} : {
			month: "short",
			day: "numeric"
		}
	});
}
function Messages({ name }) {
	const { messages, putAway } = useMessages();
	const box = useRef(null);
	const newest = messages.at(-1)?.timestamp;
	useEffect(() => {
		if (box.current) box.current.scrollTop = box.current.scrollHeight;
	}, [newest]);
	if (messages.length === 0) return null;
	return /* @__PURE__ */ jsx("section", {
		ref: box,
		"aria-label": name,
		onClick: followLink,
		style: {
			flex: "none",
			maxHeight: "38%",
			overflowY: "auto",
			padding: "4px 12px",
			fontSize: 13,
			background: "var(--bg-elevated)",
			borderBottom: "1px solid var(--border)"
		},
		children: /* @__PURE__ */ jsx(PanelErrorBoundary, { children: messages.map(({ content, timestamp }) => /* @__PURE__ */ jsxs("article", {
			style: {
				padding: "6px 0",
				overflowWrap: "anywhere"
			},
			children: [/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 6,
					fontSize: 11,
					color: "var(--text-muted)"
				},
				children: [
					/* @__PURE__ */ jsx("b", {
						style: { color: "var(--text)" },
						children: name
					}),
					/* @__PURE__ */ jsx("time", {
						dateTime: new Date(timestamp).toISOString(),
						children: when(timestamp)
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						"aria-label": i18nT("apps.mochi.petWidget.dismiss_bubble"),
						onClick: () => putAway(timestamp),
						style: {
							marginInlineStart: "auto",
							display: "flex",
							padding: 2,
							border: "none",
							background: "none",
							color: "inherit",
							cursor: "pointer"
						},
						children: /* @__PURE__ */ jsx(X, { size: 12 })
					})
				]
			}), /* @__PURE__ */ jsx(MarkdownRenderer, { content })]
		}, timestamp)) })
	});
}
// src/panel/PinnedRail.tsx
/** The pinned files beside the chat, by folder. A press shows the file in the system's file manager. */
var EXTENSION_COLORS = {
	ts: "#3b82f6",
	tsx: "#3b82f6",
	js: "#eab308",
	jsx: "#eab308",
	py: "#22c55e",
	md: "#a78bfa",
	json: "#f97316",
	yaml: "#f97316",
	yml: "#f97316",
	css: "#ec4899",
	html: "#f43f5e",
	sh: "#6ee7b7",
	toml: "#fb923c"
};
/** Folder and name of a path. A Windows path is stored with its own separators. */
function splitPath(path) {
	const parts = (/^(?:[A-Za-z]:[\\/]|\\\\)/.test(path) ? path.replace(/\\/g, "/") : path).split("/");
	const name = parts.pop() ?? "";
	return {
		folder: parts.join("/") || "/",
		name
	};
}
function PinnedFile({ pin, onSeen, onUnpin }) {
	const name = pin.label || splitPath(pin.path).name;
	const extension = name.split(".").pop()?.toLowerCase() ?? "";
	const changed = pin.updatedAt !== void 0 && !pin.deleted;
	const show = () => {
		desktopBridge()?.revealFile?.(pin.path);
		if (changed) onSeen();
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "mochi-pin",
		style: {
			display: "flex",
			alignItems: "center",
			gap: 4,
			borderRadius: 8,
			opacity: pin.deleted ? .35 : 1
		},
		children: [/* @__PURE__ */ jsxs("button", {
			type: "button",
			onClick: show,
			disabled: pin.deleted,
			title: pin.path,
			"aria-label": pin.path,
			style: {
				flex: 1,
				minWidth: 0,
				display: "flex",
				alignItems: "center",
				gap: 6,
				padding: "5px 0 5px 8px",
				border: "none",
				background: "none",
				color: "var(--text)",
				fontSize: 11,
				textAlign: "start",
				cursor: pin.deleted ? "default" : "pointer"
			},
			children: [
				/* @__PURE__ */ jsx(File, {
					size: 14,
					color: pin.deleted ? "var(--text-muted)" : EXTENSION_COLORS[extension] ?? "var(--accent)",
					style: { flexShrink: 0 }
				}),
				/* @__PURE__ */ jsx("span", {
					style: {
						flex: 1,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap"
					},
					children: name
				}),
				changed && /* @__PURE__ */ jsx("span", {
					role: "img",
					"aria-label": i18nT("apps.mochi.mochiPage.changed"),
					style: {
						width: 6,
						height: 6,
						borderRadius: "50%",
						background: "var(--success)",
						flexShrink: 0
					}
				})
			]
		}), !pin.deleted && /* @__PURE__ */ jsxs("button", {
			type: "button",
			className: "mochi-pin-off",
			onClick: onUnpin,
			title: i18nT("apps.mochi.pinned.unpin"),
			"aria-label": i18nT("apps.mochi.pinned.unpin_named", { name }),
			style: {
				display: "flex",
				alignItems: "center",
				gap: 3,
				padding: "2px 6px",
				border: "none",
				background: "none",
				color: "var(--text-muted)",
				fontSize: 10,
				cursor: "pointer"
			},
			children: [
				/* @__PURE__ */ jsx(PinOff, { size: 12 }),
				" ",
				i18nT("apps.mochi.pinned.unpin")
			]
		})]
	});
}
function PinnedRail({ pins, name, onSeen, onUnpin }) {
	if (pins === null) return null;
	if (pins === "failed") return /* @__PURE__ */ jsx("div", {
		role: "alert",
		style: {
			padding: 16,
			fontSize: 11,
			color: "var(--danger)"
		},
		children: i18nT("apps.mochi.error.panel_title")
	});
	if (pins.length === 0) return /* @__PURE__ */ jsxs("div", {
		style: {
			height: "100%",
			display: "flex",
			flexDirection: "column",
			alignItems: "center",
			justifyContent: "center",
			gap: 8,
			padding: 16,
			textAlign: "center",
			fontSize: 11,
			lineHeight: 1.4,
			color: "var(--text-muted)"
		},
		children: [/* @__PURE__ */ jsx(Pin, {
			size: 24,
			strokeWidth: 1.5
		}), i18nT("apps.mochi.pinned.empty_hint", { name })]
	});
	const folders = /* @__PURE__ */ new Map();
	for (const pin of pins) {
		const { folder } = splitPath(pin.path);
		folders.set(folder, [...folders.get(folder) ?? [], pin]);
	}
	return /* @__PURE__ */ jsx("div", {
		style: { padding: "8px 6px" },
		children: [...folders].map(([folder, files]) => /* @__PURE__ */ jsxs("div", {
			style: { marginBottom: 4 },
			children: [/* @__PURE__ */ jsx("div", {
				title: folder,
				style: {
					padding: "4px 8px 2px",
					fontSize: 10,
					fontWeight: 600,
					letterSpacing: "0.03em",
					textTransform: "uppercase",
					color: "var(--text-muted)",
					overflow: "hidden",
					textOverflow: "ellipsis",
					whiteSpace: "nowrap"
				},
				children: folder.split("/").pop() || "/"
			}), files.map((pin) => /* @__PURE__ */ jsx(PinnedFile, {
				pin,
				onSeen: () => onSeen(pin.path),
				onUnpin: () => onUnpin(pin.path)
			}, pin.path))]
		}, folder))
	});
}
// src/panel/Question.tsx
/** A question over the whole window. */
var button = {
	borderRadius: 6,
	padding: "5px 12px",
	fontSize: 12,
	cursor: "pointer"
};
function Question({ title, text, problem, cancelLabel, confirmLabel, busy, onConfirm, onClose }) {
	const ref = useRef(null);
	useDialogFocusTrap(ref, onClose, { handleEscape: false });
	useEscapeLayer(true, () => {
		if (!busy) onClose();
	}, ESCAPE_PRIORITY.dialog);
	return /* @__PURE__ */ jsx("div", {
		style: {
			position: "fixed",
			inset: 0,
			zIndex: 1e3,
			background: "rgba(0,0,0,0.5)",
			display: "flex",
			alignItems: "center",
			justifyContent: "center"
		},
		children: /* @__PURE__ */ jsxs("div", {
			ref,
			role: "dialog",
			"aria-modal": "true",
			"aria-label": title,
			style: {
				background: "var(--bg-elevated)",
				borderRadius: 10,
				padding: "16px 20px",
				width: 260,
				border: "1px solid var(--border)",
				boxShadow: "0 8px 24px var(--shadow)"
			},
			children: [
				/* @__PURE__ */ jsx("div", {
					style: {
						fontSize: 13,
						fontWeight: 600,
						marginBottom: 8
					},
					children: title
				}),
				text && /* @__PURE__ */ jsx("div", {
					style: {
						fontSize: 12,
						color: "var(--text-muted)",
						marginBottom: 16,
						lineHeight: 1.4
					},
					children: text
				}),
				problem && /* @__PURE__ */ jsx("div", {
					role: "alert",
					style: {
						fontSize: 12,
						color: "var(--danger)",
						marginBottom: 12,
						lineHeight: 1.4
					},
					children: problem
				}),
				/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 8,
						justifyContent: "flex-end"
					},
					children: [/* @__PURE__ */ jsx("button", {
						type: "button",
						autoFocus: !confirmLabel,
						disabled: busy,
						onClick: onClose,
						style: {
							...button,
							background: "var(--bg-input)",
							border: "1px solid var(--border)",
							color: "var(--text)"
						},
						children: cancelLabel
					}), confirmLabel && /* @__PURE__ */ jsx("button", {
						type: "button",
						disabled: busy,
						onClick: onConfirm,
						style: {
							...button,
							background: "var(--danger)",
							border: "none",
							color: "var(--danger-fg, #fff)",
							fontWeight: 600,
							opacity: busy ? .6 : 1
						},
						children: confirmLabel
					})]
				})
			]
		})
	});
}
// src/panel/ResetDialog.tsx
/**
* Ask before a reset, then do it: first what Mochi keeps itself, which may be
* refused and then leaves the chat alone, then the chat, which the dashboard asks
* about in its own words.
*/
async function resetMochi() {
	try {
		const res = await appFetch("/api/apps/mochi/reset", { method: "POST" });
		if (res.ok) return "done";
		return (await res.json().catch(() => null))?.code === "owner_only" ? "owner_only" : "failed";
	} catch {
		return "failed";
	}
}
function ResetDialog({ name, onClose }) {
	const { remove } = useChatActions();
	const [step, setStep] = useState("ask");
	const [problem, setProblem] = useState(null);
	const reset = async () => {
		setStep("busy");
		setProblem(null);
		const done = await resetMochi();
		if (done !== "done") {
			setProblem(done);
			setStep("ask");
			return;
		}
		announceChange("settings");
		setStep("chat");
		if (await remove().catch(() => "kept") === "deleted") {
			onClose();
			return;
		}
		setProblem("history_kept");
		setStep("ask");
	};
	if (step === "chat") return null;
	const final = problem === "owner_only";
	return /* @__PURE__ */ jsx(Question, {
		title: i18nT("apps.mochi.reset.title", { name }),
		text: i18nT("apps.mochi.reset.desc", { name }),
		problem: problem === "owner_only" ? i18nT("apps.mochi.reset.owner_only", { name }) : problem === "history_kept" ? i18nT("apps.mochi.reset.history_kept") : problem === "failed" ? i18nT("apps.mochi.reset.failed", { name }) : void 0,
		cancelLabel: final ? i18nT("apps.mochi.watchPanel.close") : i18nT("apps.mochi.reset.cancel"),
		confirmLabel: final ? void 0 : i18nT("apps.mochi.reset.confirm"),
		busy: step === "busy",
		onConfirm: () => void reset(),
		onClose
	});
}
// src/panel/usePins.ts
/** The files Mochi pinned, followed while they change. */
var first = (data) => data?.args?.[0];
/** *onFailed* hears that a pin could not be taken away. */
function usePins(onFailed) {
	const [pins, setPins] = useState(null);
	const reread = useCallback(async () => {
		try {
			const { pins: read } = await getPinned();
			setPins(read);
		} catch {
			setPins((before) => Array.isArray(before) ? before : "failed");
		}
	}, []);
	useEffect(() => {
		reread();
	}, [reread]);
	useAppEvents("pinned:files-changed", (data) => {
		const next = first(data);
		if (!Array.isArray(next)) return;
		setPins((before) => next.map((pin) => {
			return (Array.isArray(before) ? before.find((p) => p.path === pin.path) : void 0)?.deleted ? {
				...pin,
				deleted: true
			} : pin;
		}));
	});
	const mark = (path, change) => {
		setPins((before) => Array.isArray(before) ? before.map((p) => p.path === path ? {
			...p,
			...change
		} : p) : before);
	};
	useAppEvents("pinned:file-updated", (data) => {
		const said = first(data);
		mark(said?.path, {
			updatedAt: said?.updatedAt,
			deleted: false
		});
	});
	useAppEvents("pinned:file-deleted", (data) => mark(first(data)?.path, { deleted: true }));
	/** The mark goes only when the backend took it. */
	const seen = (path) => {
		markPinnedSeen(path).then(() => mark(path, { updatedAt: void 0 }), () => {});
	};
	const unpin = (path) => {
		unpinFile(path).then(reread, onFailed);
	};
	return {
		pins,
		reread,
		seen,
		unpin
	};
}
// src/panel/useWatches.ts
/** What Mochi keeps an eye on, followed while it changes. A write that fails changes nothing on screen. */
function useWatches() {
	const [items, setItems] = useState(null);
	const reread = useCallback(async () => {
		try {
			const { items: read } = await getWatchlist();
			setItems(read);
		} catch {
			setItems((before) => Array.isArray(before) ? before : "failed");
		}
	}, []);
	useEffect(() => {
		reread();
	}, [reread]);
	useAppEvents("mochi:watchlist-changed", (data) => {
		const next = data?.items;
		if (Array.isArray(next)) setItems(next);
	});
	return {
		items,
		reread,
		update: useCallback(async (change) => {
			const { items: stored } = await updateWatchlist({ update: [change] });
			setItems(stored);
		}, []),
		clearFinished: useCallback(async () => {
			await clearFinishedWatches();
			await reread();
		}, [reread])
	};
}
// src/shared/watchlistTypes.ts
var TERMINAL_STATUSES = [
	"done",
	"cancelled",
	"failed",
	"expired"
];
// src/panel/watchText.ts
/** Times and results of a watched item, as the rail words them. */
var MINUTE = 6e4;
var isFinished = (item) => TERMINAL_STATUSES.includes(item.status);
/** A reminder or a meeting goes off at its time; the others are checked again and again. */
var isTimed = (item) => item.kind === "reminder" || item.kind === "meeting";
function countdown(until, now) {
	const left = new Date(until).getTime() - now;
	if (left <= 0) return {
		text: i18nT("apps.mochi.watchPanel.overdue"),
		overdue: true
	};
	const mins = Math.ceil(left / MINUTE);
	return {
		text: mins < 60 ? i18nT("apps.mochi.watchPanel.countdown.mins", { mins }) : i18nT("apps.mochi.watchPanel.countdown.hours", {
			hours: Math.floor(mins / 60),
			mins: mins % 60
		}),
		overdue: false
	};
}
function ago(at, now) {
	const mins = Math.floor((now - new Date(at).getTime()) / MINUTE);
	if (!(mins >= 1)) return i18nT("apps.mochi.relativeTime.just_now");
	if (mins < 60) return i18nT("apps.mochi.relativeTime.minutes", { count: mins });
	const hours = Math.floor(mins / 60);
	if (hours < 24) return i18nT("apps.mochi.relativeTime.hours", { count: hours });
	return i18nT("apps.mochi.relativeTime.days", { count: Math.floor(hours / 24) });
}
function statusLine(item) {
	const status = watchStatusLabel(item.status);
	return item.lastResult ? `${status} \u2014 ${item.lastResult}` : status;
}
// src/panel/WatchDetail.tsx
/** One watched item: what it is, what can be changed, and what the checks found. */
/** Finish an item, stop watching it, or watch a finished one again. */
function WatchActions({ item, onUpdate }) {
	const action = (label, color, status) => /* @__PURE__ */ jsx("button", {
		type: "button",
		onClick: () => onUpdate({
			id: item.id,
			status
		}),
		style: {
			padding: "3px 10px",
			border: "none",
			borderRadius: 4,
			fontSize: 11,
			fontWeight: 500,
			cursor: "pointer",
			color,
			background: `color-mix(in srgb, ${color} 12%, transparent)`
		},
		children: label
	});
	if (isFinished(item)) return isTimed(item) ? null : action(i18nT("apps.mochi.watchPanel.reopen"), "var(--accent)", "watching");
	return /* @__PURE__ */ jsxs("span", {
		style: {
			display: "flex",
			gap: 6
		},
		children: [action(i18nT("apps.mochi.watchPanel.complete"), "var(--success)", "done"), action(i18nT("apps.mochi.mochiPage.stop_watching"), "var(--danger)", "cancelled")]
	});
}
var UNITS = {
	min: 1,
	hr: 60,
	day: 1440
};
/** The largest unit that shows *mins* whole. */
var unitOf = (mins) => mins >= 1440 && mins % 1440 === 0 ? "day" : mins >= 60 && mins % 60 === 0 ? "hr" : "min";
var caption = {
	display: "block",
	marginBottom: 4,
	fontSize: 11,
	fontWeight: 500,
	color: "var(--text-muted)"
};
var box = {
	width: "100%",
	padding: "6px 8px",
	border: "1px solid var(--border)",
	borderRadius: 6,
	background: "var(--bg-input)",
	color: "var(--text)",
	fontSize: 12,
	fontFamily: "inherit",
	outline: "none"
};
var line = /* @__PURE__ */ jsx("div", { style: {
	height: 1,
	background: "var(--border)",
	margin: "10px 0"
} });
function When({ item, now }) {
	const at = isTimed(item) ? item.triggerAt : item.nextCheckAfter;
	if (isFinished(item) || !at) return null;
	const { text, overdue } = countdown(at, now);
	const day = new Date(at).toDateString() === new Date(now).toDateString() ? {} : {
		month: "short",
		day: "numeric"
	};
	return /* @__PURE__ */ jsxs("div", {
		style: {
			marginBottom: 12,
			padding: "10px 12px",
			borderRadius: 8,
			background: "var(--bg-input)",
			borderInlineStart: `3px solid ${overdue ? "var(--danger)" : "var(--accent)"}`
		},
		children: [
			/* @__PURE__ */ jsx("div", {
				style: caption,
				children: isTimed(item) ? i18nT("apps.mochi.watchPanel.field.trigger_at") : i18nT("apps.mochi.watchPanel.field.next_check")
			}),
			/* @__PURE__ */ jsx("span", {
				style: {
					fontSize: 14,
					fontWeight: 600,
					color: overdue ? "var(--danger)" : "var(--accent)"
				},
				children: text
			}),
			/* @__PURE__ */ jsx("span", {
				style: {
					marginInlineStart: 8,
					fontSize: 12,
					color: "var(--text-muted)"
				},
				children: fmtDateFields(at, {
					hour: "2-digit",
					minute: "2-digit",
					...day
				})
			})
		]
	});
}
function History({ item, now }) {
	const [all, setAll] = useState(false);
	const history = item.history ?? [];
	if (history.length === 0) return null;
	const changed = history.filter((entry) => entry.changed);
	const shown = [...all ? history : changed].reverse();
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [
		line,
		/* @__PURE__ */ jsxs("div", {
			style: {
				display: "flex",
				alignItems: "baseline",
				gap: 8
			},
			children: [/* @__PURE__ */ jsx("span", {
				style: caption,
				children: i18nT("apps.mochi.watchPanel.field.history")
			}), history.length > changed.length && /* @__PURE__ */ jsx("button", {
				type: "button",
				onClick: () => setAll((was) => !was),
				style: {
					padding: 0,
					border: "none",
					background: "none",
					color: "var(--accent)",
					fontSize: 10,
					cursor: "pointer"
				},
				children: all ? i18nT("apps.mochi.watchPanel.history.show_changes") : i18nT("apps.mochi.watchPanel.history.show_all", { count: history.length })
			})]
		}),
		shown.length === 0 && /* @__PURE__ */ jsx("div", {
			style: {
				fontSize: 11,
				color: "var(--text-muted)"
			},
			children: i18nT("apps.mochi.watchPanel.history.no_changes")
		}),
		shown.map((entry, i) => /* @__PURE__ */ jsxs("div", {
			style: {
				marginBottom: 3,
				padding: "6px 10px",
				borderRadius: 6,
				background: "var(--bg-input)",
				fontSize: 12,
				lineHeight: 1.5,
				overflowWrap: "anywhere"
			},
			children: [/* @__PURE__ */ jsx("span", {
				style: {
					marginInlineEnd: 8,
					fontSize: 11,
					color: "var(--text-muted)"
				},
				children: ago(entry.checkedAt, now)
			}), entry.result]
		}, i))
	] });
}
function Fact({ label, children }) {
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "flex",
			justifyContent: "space-between",
			gap: 12,
			padding: "6px 0",
			fontSize: 12
		},
		children: [/* @__PURE__ */ jsx("span", {
			style: {
				flexShrink: 0,
				color: "var(--text-muted)"
			},
			children: label
		}), /* @__PURE__ */ jsx("span", {
			style: {
				minWidth: 0,
				textAlign: "end",
				fontWeight: 500,
				overflowWrap: "anywhere"
			},
			children
		})]
	});
}
/** *onUpdate* answers whether the change was stored; an edit that was not stays in the form. */
function WatchDetail({ item, onBack, onUpdate }) {
	const id = useId();
	const [draft, setDraft] = useState({});
	const [unit, setUnit] = useState(() => unitOf(item.checkIntervalMins));
	const now = Date.now();
	const edited = Object.keys(draft).length > 0;
	const mins = draft.checkIntervalMins ?? item.checkIntervalMins;
	const save = async () => {
		const saving = draft;
		if (await onUpdate({
			id: item.id,
			...saving
		})) setDraft((typed) => typed === saving ? {} : typed);
	};
	return /* @__PURE__ */ jsxs("div", {
		style: { padding: "10px 14px" },
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					marginBottom: 10
				},
				children: [/* @__PURE__ */ jsxs("button", {
					type: "button",
					onClick: onBack,
					style: {
						display: "flex",
						alignItems: "center",
						gap: 4,
						padding: 0,
						border: "none",
						background: "none",
						color: "var(--text-muted)",
						fontSize: 12,
						cursor: "pointer"
					},
					children: [
						/* @__PURE__ */ jsx(ArrowLeft, { size: 13 }),
						" ",
						i18nT("apps.mochi.watchPanel.back")
					]
				}), /* @__PURE__ */ jsx(WatchActions, {
					item,
					onUpdate: (change) => {
						onUpdate(change).then((stored) => {
							if (stored) onBack();
						});
					}
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					marginBottom: 6,
					fontSize: 15,
					fontWeight: 600,
					lineHeight: 1.3
				},
				children: item.label
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					display: "flex",
					flexWrap: "wrap",
					gap: 6,
					marginBottom: 12
				},
				children: [
					watchKindLabel(item.kind),
					watchStatusLabel(item.status),
					watchPriorityLabel(item.priority)
				].map((text, i) => /* @__PURE__ */ jsx("span", {
					style: {
						padding: "2px 8px",
						borderRadius: 4,
						fontSize: 11,
						background: "var(--bg-input)",
						color: "var(--text-muted)"
					},
					children: text
				}, i))
			}),
			/* @__PURE__ */ jsx(When, {
				item,
				now
			}),
			/* @__PURE__ */ jsx("label", {
				htmlFor: `${id}-notes`,
				style: caption,
				children: i18nT("apps.mochi.watchPanel.field.notes")
			}),
			/* @__PURE__ */ jsx("textarea", {
				id: `${id}-notes`,
				value: draft.notes ?? item.notes ?? "",
				rows: 3,
				onChange: (e) => setDraft((d) => ({
					...d,
					notes: e.target.value
				})),
				style: {
					...box,
					resize: "vertical",
					marginBottom: 10
				}
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 10,
					marginBottom: 10
				},
				children: [/* @__PURE__ */ jsxs("div", {
					style: { flex: 1 },
					children: [/* @__PURE__ */ jsx("label", {
						htmlFor: `${id}-priority`,
						style: caption,
						children: i18nT("apps.mochi.watchPanel.field.priority")
					}), /* @__PURE__ */ jsx("select", {
						id: `${id}-priority`,
						value: draft.priority ?? item.priority,
						onChange: (e) => setDraft((d) => ({
							...d,
							priority: e.target.value
						})),
						style: box,
						children: [
							"high",
							"normal",
							"low"
						].map((p) => /* @__PURE__ */ jsx("option", {
							value: p,
							children: watchPriorityLabel(p)
						}, p))
					})]
				}), !isTimed(item) && /* @__PURE__ */ jsxs("div", {
					style: { flex: 1 },
					children: [/* @__PURE__ */ jsx("label", {
						htmlFor: `${id}-interval`,
						style: caption,
						children: i18nT("apps.mochi.watchPanel.field.interval")
					}), /* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							gap: 4
						},
						children: [/* @__PURE__ */ jsx("input", {
							id: `${id}-interval`,
							type: "number",
							min: unit === "min" ? 3 : 1,
							value: Math.round(mins / UNITS[unit]) || 1,
							onChange: (e) => {
								const typed = Math.max(1, parseInt(e.target.value, 10) || 1) * UNITS[unit];
								setDraft((d) => ({
									...d,
									checkIntervalMins: Math.max(3, typed)
								}));
							},
							style: {
								...box,
								width: 56
							}
						}), /* @__PURE__ */ jsx("div", {
							style: {
								display: "flex",
								borderRadius: 4,
								overflow: "hidden",
								border: "1px solid var(--border)"
							},
							children: Object.keys(UNITS).map((u) => /* @__PURE__ */ jsx("button", {
								type: "button",
								"aria-pressed": unit === u,
								onClick: () => setUnit(u),
								style: {
									padding: "4px 7px",
									border: "none",
									fontSize: 10,
									fontWeight: 600,
									cursor: "pointer",
									background: unit === u ? "var(--accent)" : "transparent",
									color: unit === u ? "var(--accent-text)" : "var(--text-muted)"
								},
								children: u
							}, u))
						})]
					})]
				})]
			}),
			/* @__PURE__ */ jsx("button", {
				type: "button",
				onClick: () => void save(),
				disabled: !edited,
				style: {
					width: "100%",
					padding: "7px 0",
					border: "none",
					borderRadius: 6,
					fontSize: 12,
					fontWeight: 600,
					cursor: edited ? "pointer" : "default",
					opacity: edited ? 1 : .5,
					background: edited ? "var(--accent)" : "var(--bg-input)",
					color: edited ? "var(--accent-text)" : "var(--text-muted)"
				},
				children: i18nT("apps.mochi.watchPanel.save")
			}),
			line,
			/* @__PURE__ */ jsx(Fact, {
				label: i18nT("apps.mochi.watchPanel.field.target"),
				children: item.target
			}),
			!isTimed(item) && /* @__PURE__ */ jsxs(Fragment$1, { children: [
				/* @__PURE__ */ jsx(Fact, {
					label: i18nT("apps.mochi.watchPanel.field.last_result"),
					children: item.lastResult || "-"
				}),
				/* @__PURE__ */ jsx(Fact, {
					label: i18nT("apps.mochi.watchPanel.field.last_checked"),
					children: item.lastChecked ? ago(item.lastChecked, now) : "-"
				}),
				/* @__PURE__ */ jsx(Fact, {
					label: i18nT("apps.mochi.watchPanel.field.check_count"),
					children: item.checkCount
				})
			] }),
			/* @__PURE__ */ jsx(History, {
				item,
				now
			})
		]
	});
}
// src/panel/WatchRail.tsx
/** The watch list beside the chat: the items, one of them opened, and clearing the finished ones. */
var DAY = 864e5;
function WatchRow({ item, now, onOpen, onUpdate }) {
	const left = !isFinished(item) && item.nextCheckAfter ? countdown(item.nextCheckAfter, now) : null;
	return /* @__PURE__ */ jsxs("div", {
		className: "mochi-watch",
		style: {
			borderBottom: "1px solid var(--border)",
			opacity: isFinished(item) ? .6 : 1
		},
		children: [/* @__PURE__ */ jsxs("button", {
			type: "button",
			onClick: onOpen,
			style: {
				display: "block",
				width: "100%",
				padding: "8px 12px 4px",
				border: "none",
				background: "none",
				color: "inherit",
				font: "inherit",
				textAlign: "start",
				cursor: "pointer"
			},
			children: [/* @__PURE__ */ jsxs("span", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 6,
					marginBottom: 4
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: {
						flex: 1,
						fontSize: 13,
						fontWeight: 500,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap"
					},
					children: item.label
				}), left && /* @__PURE__ */ jsx("span", {
					style: {
						fontSize: 11,
						flexShrink: 0,
						color: left.overdue ? "var(--danger)" : "var(--text-muted)"
					},
					children: left.text
				})]
			}), /* @__PURE__ */ jsxs("span", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 6,
					color: "var(--text-muted)"
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: {
						padding: "1px 6px",
						borderRadius: 4,
						fontSize: 10,
						fontWeight: 500,
						background: "var(--bg-input)"
					},
					children: watchKindLabel(item.kind)
				}), /* @__PURE__ */ jsx("span", {
					style: {
						flex: 1,
						fontSize: 11,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap"
					},
					children: statusLine(item)
				})]
			})]
		}), /* @__PURE__ */ jsx("div", {
			className: "mochi-watch-actions",
			style: { padding: "0 12px 6px" },
			children: /* @__PURE__ */ jsx(WatchActions, {
				item,
				onUpdate
			})
		})]
	});
}
var heading = {
	padding: "8px 12px 4px",
	fontSize: 10,
	fontWeight: 500,
	letterSpacing: .5,
	textTransform: "uppercase",
	color: "var(--text-muted)"
};
var quietButton = {
	display: "block",
	margin: "8px auto 4px",
	border: "none",
	background: "none",
	fontSize: 10,
	cursor: "pointer"
};
function WatchRail({ items, name, onUpdate, onClear, onFailed, onClose }) {
	const [openId, setOpenId] = useState(null);
	const [showFinished, setShowFinished] = useState(false);
	const [clearing, setClearing] = useState("no");
	const list = Array.isArray(items) ? items : [];
	const open = list.find((item) => item.id === openId);
	const back = useCallback(() => setOpenId(null), []);
	useEscapeLayer(true, (e) => {
		const at = e.target instanceof Element ? e.target : document.body;
		if (at !== document.body && !at.closest(".mochi-rail, .mochi-window-bar")) return "yield";
		if (open) back();
		else onClose();
	}, ESCAPE_PRIORITY.panel);
	const update = async (change) => {
		try {
			await onUpdate(change);
			return true;
		} catch {
			onFailed(i18nT("apps.mochi.errors.save"));
			return false;
		}
	};
	if (items === null) return /* @__PURE__ */ jsx("div", {
		style: {
			padding: 24,
			textAlign: "center",
			fontSize: 11,
			color: "var(--text-muted)"
		},
		children: i18nT("apps.mochi.gallery.loading")
	});
	if (items === "failed") return /* @__PURE__ */ jsx("div", {
		role: "alert",
		style: {
			padding: 16,
			fontSize: 11,
			color: "var(--danger)"
		},
		children: i18nT("apps.mochi.error.panel_title")
	});
	if (open) return /* @__PURE__ */ jsx(WatchDetail, {
		item: open,
		onBack: back,
		onUpdate: update
	}, open.id);
	const now = Date.now();
	const rows = (some) => some.map((item) => /* @__PURE__ */ jsx(WatchRow, {
		item,
		now,
		onOpen: () => setOpenId(item.id),
		onUpdate: (change) => void update(change)
	}, item.id));
	const finished = list.filter(isFinished);
	const isRecent = (item) => !!item.completedAt && now - new Date(item.completedAt).getTime() < DAY;
	const recent = finished.filter(isRecent);
	const older = finished.filter((item) => !isRecent(item));
	const clear = async () => {
		setClearing("busy");
		try {
			await onClear();
			setShowFinished(false);
			setClearing("no");
		} catch {
			setClearing("failed");
		}
	};
	return /* @__PURE__ */ jsxs("div", { children: [
		list.length === 0 && /* @__PURE__ */ jsxs("div", {
			style: {
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				gap: 10,
				padding: "48px 20px",
				textAlign: "center",
				fontSize: 12,
				lineHeight: 1.6,
				color: "var(--text-muted)"
			},
			children: [
				/* @__PURE__ */ jsx(Eye, { size: 28 }),
				/* @__PURE__ */ jsx("span", { children: i18nT("apps.mochi.watchPanel.empty") }),
				/* @__PURE__ */ jsx("span", {
					style: { fontSize: 11 },
					children: i18nT("apps.mochi.watchPanel.empty_hint", { name })
				})
			]
		}),
		rows(list.filter((item) => !isFinished(item))),
		showFinished && recent.length > 0 && /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
			style: heading,
			children: i18nT("apps.mochi.watchPanel.recent_completed")
		}), rows(recent)] }),
		showFinished && older.length > 0 && /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
			style: heading,
			children: i18nT("apps.mochi.watchPanel.older_completed")
		}), rows(older)] }),
		finished.length > 0 && /* @__PURE__ */ jsx("button", {
			type: "button",
			"aria-expanded": showFinished,
			onClick: () => setShowFinished((shown) => !shown),
			style: {
				...quietButton,
				color: "var(--text-muted)"
			},
			children: showFinished ? i18nT("apps.mochi.watchPanel.hide_completed") : i18nT("apps.mochi.watchPanel.show_completed", { count: finished.length })
		}),
		showFinished && finished.length > 0 && /* @__PURE__ */ jsx("button", {
			type: "button",
			onClick: () => setClearing("ask"),
			style: {
				...quietButton,
				color: "var(--danger)"
			},
			children: i18nT("apps.mochi.watchPanel.clear_completed")
		}),
		clearing !== "no" && /* @__PURE__ */ jsx(Question, {
			title: i18nT("apps.mochi.watchPanel.clear_confirm_title"),
			text: clearing === "failed" ? void 0 : i18nT("apps.mochi.watchPanel.clear_confirm_desc", { count: finished.length }),
			problem: clearing === "failed" ? i18nT("apps.mochi.watchPanel.clear_failed") : void 0,
			cancelLabel: clearing === "failed" ? i18nT("apps.mochi.watchPanel.clear_dismiss") : i18nT("apps.mochi.watchPanel.clear_cancel"),
			confirmLabel: clearing === "failed" ? void 0 : clearing === "busy" ? i18nT("apps.mochi.watchPanel.clear_working") : i18nT("apps.mochi.watchPanel.clear_confirm"),
			busy: clearing === "busy",
			onConfirm: () => void clear(),
			onClose: () => setClearing("no")
		})
	] });
}
// src/entries/panel.tsx
/**
* The chat window: the dashboard's own chat on Mochi's, under Mochi's title bar,
* with the pinned files and the watch list beside it.
*/
function usePetName() {
	const [name, setName] = useState(DEFAULT_PET_NAME);
	useEffect(() => {
		let alive = true;
		const read = async () => {
			const config = await getMochiConfig();
			if (alive && config) setName(resolvePetName(config));
		};
		read();
		const off = onChange("settings", () => void read());
		return () => {
			alive = false;
			off();
		};
	}, []);
	return name;
}
/** The chat's own state comes before the backend's, as on the pet. */
function chatWord(chat) {
	switch (chat) {
		case "running": return stateLabel("working");
		case "approval": return stateLabel("approval_pending");
		case "question": return i18nT("pages.chatSidebar.needs_your_answer");
		case "error": return stateLabel("error");
		default: return null;
	}
}
/** What the pet does and how it feels, in words. */
function usePetWords() {
	const chat = useChatState();
	const [pet, setPet] = useState({
		state: "offline",
		mood: "neutral",
		peeking: false
	});
	useEffect(() => {
		let alive = true;
		getPetState().then(({ state, mood }) => {
			if (alive) setPet((p) => ({
				...p,
				state,
				mood: mood || "neutral"
			}));
		}, () => {});
		return () => {
			alive = false;
		};
	}, []);
	const chatWas = useRef(chat);
	useEffect(() => {
		if (chat === "idle" && chatWas.current !== "idle") setPet((p) => p.state === "offline" ? p : {
			...p,
			state: "idle"
		});
		chatWas.current = chat;
	}, [chat]);
	const arg = (data) => String(data?.args?.[0] ?? "");
	useAppEvents("pet:state-change", (data) => {
		if (arg(data)) setPet((p) => ({
			...p,
			state: arg(data)
		}));
	});
	useAppEvents("mochi:mood", (data) => setPet((p) => ({
		...p,
		mood: arg(data) || "neutral"
	})));
	useAppEvents("mochi:peeking", (data) => setPet((p) => ({
		...p,
		peeking: data?.peeking === true
	})));
	return () => {
		const { state, mood, peeking } = pet;
		const shown = peeking && state === "idle" ? "peeking" : peeking && state === "thinking" ? "peekThinking" : state;
		return ` \u00b7 ${chatWord(chat) ?? stateLabel(shown)}${mood === "neutral" ? "" : ` \u00b7 ${moodLabel(mood)}`}`;
	};
}
function PanelWindow() {
	const name = usePetName();
	const petWords = usePetWords();
	const [rail, setRail] = useState(null);
	const [menu, setMenu] = useState(null);
	const [resetting, setResetting] = useState(false);
	/** What was not done, until it is put away. */
	const [notice, setNotice] = useState("");
	const pins = usePins(() => setNotice(i18nT("apps.mochi.errors.save")));
	const watches = useWatches();
	const { remove } = useChatActions();
	const closeMenu = useCallback(() => setMenu(null), []);
	const closeRail = useCallback(() => setRail(null), []);
	const show = (next) => {
		setRail((open) => open === next ? null : next);
		(next === "pins" ? pins : watches).reread();
	};
	const pick = (action) => () => {
		closeMenu();
		action();
	};
	const deleteChat = () => {
		remove().catch(() => setNotice(i18nT("apps.mochi.deleteHistory.failed")));
	};
	const toggle = (which, label, title, empty = false) => /* @__PURE__ */ jsx("button", {
		type: "button",
		className: "mochi-window-toggle",
		"aria-pressed": rail === which,
		"aria-label": title,
		title,
		style: { opacity: empty && rail !== which ? .5 : 1 },
		onClick: () => show(which),
		children: label
	});
	const watching = Array.isArray(watches.items) ? watches.items.filter((item) => !isFinished(item)).length : 0;
	const railTitle = rail === "pins" ? i18nT("apps.mochi.chatPanel.pinned_files") : i18nT("apps.mochi.watchPanel.title");
	return /* @__PURE__ */ jsx(WindowRoot, {
		title: () => /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("b", { children: name }), /* @__PURE__ */ jsx("span", {
			style: { color: "var(--text-muted)" },
			children: petWords()
		})] }),
		tools: () => /* @__PURE__ */ jsxs(Fragment$1, { children: [
			toggle("pins", i18nT("apps.mochi.chatPanel.pins"), i18nT("apps.mochi.chatPanel.pinned_files"), !(Array.isArray(pins.pins) && pins.pins.length > 0)),
			toggle("watches", i18nT("apps.mochi.chatPanel.watchlist"), i18nT("apps.mochi.watchPanel.title")),
			/* @__PURE__ */ jsx("button", {
				type: "button",
				"aria-haspopup": "menu",
				"aria-expanded": menu !== null,
				"aria-label": i18nT("components.chatInput.more_actions"),
				onClick: (e) => {
					const box = e.currentTarget.getBoundingClientRect();
					setMenu({
						x: box.right,
						y: box.bottom
					});
				},
				children: /* @__PURE__ */ jsx(Ellipsis, { size: 14 })
			})
		] }),
		children: () => /* @__PURE__ */ jsxs(Fragment$1, { children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					height: "100%",
					display: "flex",
					flexDirection: "column"
				},
				children: [/* @__PURE__ */ jsx(Messages, { name }), /* @__PURE__ */ jsx("div", {
					style: {
						flex: 1,
						minHeight: 0
					},
					children: /* @__PURE__ */ jsx(PanelErrorBoundary, { children: /* @__PURE__ */ jsx(Chat, {}) })
				})]
			}),
			rail && /* @__PURE__ */ jsxs("section", {
				className: "mochi-rail",
				"aria-label": railTitle,
				style: {
					position: "absolute",
					insetBlock: 0,
					insetInlineEnd: 0,
					zIndex: 10,
					width: rail === "pins" ? 200 : 300,
					maxWidth: "100%",
					display: "flex",
					flexDirection: "column",
					background: "var(--bg)",
					borderInlineStart: "1px solid var(--border)",
					boxShadow: "-8px 0 24px var(--shadow)"
				},
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						padding: "8px 14px",
						borderBottom: "1px solid var(--border)",
						fontSize: 12,
						fontWeight: 600
					},
					children: [
						railTitle,
						rail === "watches" && watching > 0 && /* @__PURE__ */ jsx("span", {
							style: {
								padding: "0 5px",
								borderRadius: 8,
								background: "var(--accent)",
								color: "var(--accent-text)",
								fontSize: 9,
								lineHeight: "16px"
							},
							children: watching
						}),
						/* @__PURE__ */ jsx("button", {
							type: "button",
							"aria-label": i18nT("apps.mochi.watchPanel.close"),
							onClick: closeRail,
							style: {
								marginInlineStart: "auto",
								display: "flex",
								padding: 2,
								border: "none",
								background: "none",
								color: "var(--text-muted)",
								cursor: "pointer"
							},
							children: /* @__PURE__ */ jsx(X, { size: 13 })
						})
					]
				}), /* @__PURE__ */ jsx("div", {
					style: {
						flex: 1,
						minHeight: 0,
						overflowY: "auto"
					},
					children: rail === "pins" ? /* @__PURE__ */ jsx(PinnedRail, {
						pins: pins.pins,
						name,
						onSeen: pins.seen,
						onUnpin: pins.unpin
					}) : /* @__PURE__ */ jsx(WatchRail, {
						items: watches.items,
						name,
						onUpdate: watches.update,
						onClear: watches.clearFinished,
						onFailed: setNotice,
						onClose: closeRail
					})
				})]
			}),
			notice && /* @__PURE__ */ jsxs("div", {
				role: "alert",
				style: {
					position: "absolute",
					insetInline: 8,
					top: 8,
					zIndex: 20,
					display: "flex",
					alignItems: "center",
					gap: 8,
					padding: "6px 10px",
					borderRadius: 8,
					border: "1px solid var(--danger)",
					background: "var(--bg-elevated)",
					color: "var(--danger)",
					fontSize: 12
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: { flex: 1 },
					children: notice
				}), /* @__PURE__ */ jsx("button", {
					type: "button",
					"aria-label": i18nT("apps.mochi.chatPanel.dismiss"),
					onClick: () => setNotice(""),
					style: {
						display: "flex",
						padding: 0,
						border: "none",
						background: "none",
						color: "inherit",
						cursor: "pointer"
					},
					children: /* @__PURE__ */ jsx(X, { size: 12 })
				})]
			}),
			menu && /* @__PURE__ */ jsxs(Menu, {
				at: menu,
				onClose: closeMenu,
				children: [
					/* @__PURE__ */ jsx(MenuRow, {
						label: i18nT("apps.mochi.menu.settings"),
						Icon: Settings,
						onPick: pick(() => desktopBridge()?.open("settings"))
					}),
					/* @__PURE__ */ jsx(MenuRow, {
						label: i18nT("apps.mochi.menu.gallery"),
						Icon: Palette,
						onPick: pick(() => desktopBridge()?.open("avatar"))
					}),
					/* @__PURE__ */ jsx(MenuRow, {
						label: i18nT("apps.mochi.menu.dashboard"),
						Icon: LayoutDashboard,
						onPick: pick(() => {
							desktopBridge()?.showSession?.("mochi");
						})
					}),
					/* @__PURE__ */ jsx(MenuLine, {}),
					/* @__PURE__ */ jsx(MenuRow, {
						label: i18nT("apps.mochi.menu.delete_history"),
						Icon: Trash2,
						danger: true,
						onPick: pick(deleteChat)
					}),
					/* @__PURE__ */ jsx(MenuRow, {
						label: i18nT("apps.mochi.menu.reset_mochi", { name }),
						Icon: RotateCcw,
						danger: true,
						onPick: pick(() => setResetting(true))
					})
				]
			}),
			resetting && /* @__PURE__ */ jsx(ResetDialog, {
				name,
				onClose: () => setResetting(false)
			})
		] })
	});
}
export { PanelWindow as default };
