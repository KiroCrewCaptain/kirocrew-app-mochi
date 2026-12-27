import { a as CHAT, i as useChatState, n as MenuLine, r as MenuRow, t as Menu } from "./chunks/Menu-CXyko0JM.mjs";
import { a as getMochiConfig, c as resolvePackDetail, f as onChange, i as colorMapOf, t as OverlayRoot } from "./chunks/WindowRoot-Z0hfpiAe.mjs";
import { n as LottieRenderer, r as AnimationResolver, t as SpriteRenderer } from "./chunks/SpriteRenderer-DUc6O-ME.mjs";
import { C as getPetState, E as getQuietUntil, F as appFetch, c as fmtDateFields, f as i18nT, n as DEFAULT_PET_NAME, o as resolveActivePackId, r as builtinPackDetail, s as resolvePetName, t as BUILTIN_MOCHI_ID } from "./chunks/builtinPacks-Cm4F5O0g.mjs";
import { n as formatShortcut } from "./chunks/shortcut-lD9bXeqF.mjs";
import { useAppEvents } from "@kirocrew/app-sdk";
import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bell, BellOff, EyeOff, LayoutDashboard, Palette, Settings } from "lucide-react";
import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";
/** Keeps a walk above the macOS Dock or the taskbar. */
var BOTTOM_MARGIN = 140;
/** This near a side, the pet tucks itself behind it. */
var EDGE_ZONE = 40;
/** A move shorter than this is not worth a walk. */
var DEAD_BAND = 20;
var clamp = (value, low, high) => Math.max(low, Math.min(high, value));
function edgeAt(x) {
	if (x <= EDGE_ZONE) return "left";
	return x >= window.innerWidth - 128 - EDGE_ZONE ? "right" : null;
}
/** While it is dragged, half of the pet may be over a side. */
function clampDragged({ x, y }) {
	return {
		x: clamp(x, -64, window.innerWidth - 64),
		y: clamp(y, 0, window.innerHeight - 128)
	};
}
/** Where a dropped pet comes to rest: at the side when it was let go near one. */
function settle(at) {
	const { x, y } = clampDragged(at);
	const edge = edgeAt(x);
	return {
		x: edge === null ? x : edge === "left" ? 0 : window.innerWidth - 128,
		y
	};
}
/** The bottom right, clear of the side and of the Dock. */
function startPoint() {
	return {
		x: Math.max(0, window.innerWidth - 128 - 80),
		y: Math.max(0, window.innerHeight - 128 - 120)
	};
}
var POSITION_KEY = "mochi:pet-position";
/** Where the pet was left on this computer, else where it starts. */
function savedPosition() {
	try {
		const { x, y } = JSON.parse(window.localStorage.getItem(POSITION_KEY) ?? "");
		if (Number.isFinite(x) && Number.isFinite(y)) return {
			x: clamp(x, 0, window.innerWidth - 128),
			y: clamp(y, 0, window.innerHeight - 128)
		};
	} catch {}
	return startPoint();
}
function savePosition({ x, y }) {
	try {
		window.localStorage.setItem(POSITION_KEY, JSON.stringify({
			x,
			y
		}));
	} catch {}
}
/** The points *action* walks through from *from*, or `null` when it goes nowhere. */
function planMove(action, from) {
	const area = {
		width: window.screen.availWidth,
		height: window.screen.availHeight
	};
	const inArea = ({ x, y }) => ({
		x: clamp(x, 0, area.width - 128),
		y: clamp(y, 0, area.height - 128 - BOTTOM_MARGIN)
	});
	if (action.waypoints?.length) return action.waypoints.map(inArea);
	if (action.behavior === "hide_left") return [{
		x: 0,
		y: from.y
	}];
	if (action.behavior === "hide_right") return [{
		x: area.width - 128,
		y: from.y
	}];
	if (action.behavior === "return") return [{
		x: Math.floor(area.width / 2),
		y: Math.floor((area.height - BOTTOM_MARGIN) / 2)
	}];
	if (action.x === void 0 || action.y === void 0) return null;
	const to = inArea({
		x: action.x,
		y: action.y
	});
	return Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > DEAD_BAND ? [to] : null;
}
// src/pet/petApi.ts
/** What the pet tells the app's backend. A report that is lost must not disturb the pet. */
async function post(path, body) {
	const res = await appFetch(`/api/apps/mochi${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(`${path} answered ${res.status}`);
}
var report = (path, body) => {
	post(path, body).catch(() => {});
};
/** The desktop app runs; *visible*: the pet can be seen. */
var reportPresence = (visible) => report("/presence", { visible });
var reportPeeking = (peeking) => report("/peeking", { peeking });
var reportDrag = () => report("/stat", { kind: "drag" });
var reportWalkDone = () => report("/walk-done", {});
var reportWalked = (pixels) => {
	if (pixels > 0) report("/walk-distance", { pixels });
};
var lastTurnEvent = Promise.resolve();
/** What the chat's turn does, in the order it happened: an end must not overtake its start. */
function reportTurn(event) {
	lastTurnEvent = lastTurnEvent.then(() => post("/pet-event", { event })).catch(() => {});
}
/** The display the pet is on, which only a page on it can see. Mochi asks for it before a move. */
function reportDisplay() {
	const { availLeft = 0, availTop = 0, availWidth, availHeight } = window.screen;
	const display = {
		id: 1,
		index: 1,
		primary: window.screenX === 0 && window.screenY === 0,
		x: window.screenX,
		y: window.screenY,
		width: window.innerWidth,
		height: window.innerHeight,
		workArea: {
			x: availLeft,
			y: availTop,
			width: availWidth,
			height: availHeight
		}
	};
	report("/displays", {
		displays: [display],
		activeId: display.id
	});
}
/** Hold back what is not critical for *minutes*; 0 ends it. */
var setQuiet = (minutes) => post("/quiet", { minutes });
// src/pet/PetBubble.tsx
/** What the pet says: one bubble, above it or below. */
var FADE_MS$1 = 300;
var SHOWN_MS = 6e3;
function useBubble() {
	const [bubble, setBubble] = useState(null);
	const timer = useRef(void 0);
	const dismiss = useCallback(() => {
		clearTimeout(timer.current);
		setBubble((b) => b && {
			...b,
			fading: true
		});
		timer.current = setTimeout(() => setBubble(null), FADE_MS$1);
	}, []);
	/** A *sticky* one stays until it is clicked. */
	const say = useCallback((text, { sticky = false, more = false } = {}) => {
		clearTimeout(timer.current);
		setBubble({
			text,
			fading: false,
			more
		});
		if (!sticky) timer.current = setTimeout(dismiss, SHOWN_MS);
	}, [dismiss]);
	useEffect(() => () => clearTimeout(timer.current), []);
	return {
		bubble,
		say,
		dismiss
	};
}
/**
* The bubble of a wait: it stays until the wait ends, or until it was read, on this
* display or another. *read* is the wait another copy already put away.
*/
function useWaitBubble(chat) {
	const wait = chat === "approval" || chat === "question" ? chat : null;
	const [read, setRead] = useState(null);
	const before = useRef(wait);
	useEffect(() => {
		const ended = before.current;
		before.current = wait;
		if (ended && ended !== wait) setRead((r) => r === ended ? null : r);
	}, [wait]);
	return {
		wait: wait === read ? null : wait,
		read,
		noteRead: setRead
	};
}
function waitText(wait, pet) {
	return wait === "approval" ? i18nT("apps.mochi.approval.bubble_needs_approval_bare", { pet }) : i18nT("apps.mochi.approval.bubble_needs_answer", { pet });
}
var MAX_WIDTH = 240;
/** Kept free at the sides of the display. */
var MARGIN = 12;
var TAIL = 8;
/** The tail stays off the rounded corners. */
var TAIL_INSET = 20;
var COLORS = {
	background: "rgba(33,29,37,0.95)",
	text: "#f2f1f4",
	shadow: "rgba(0,0,0,0.45)"
};
/** *pet* is where the pet is drawn. *onBox* hears the box the bubble takes. */
function PetBubble({ bubble, pet, label, onPress, onBox }) {
	const ref = useRef(null);
	const [size, setSize] = useState({
		width: MAX_WIDTH,
		height: 60
	});
	useLayoutEffect(() => {
		const el = ref.current;
		if (el?.offsetHeight) setSize({
			width: el.offsetWidth,
			height: el.offsetHeight
		});
	}, [bubble.text]);
	const { width, height } = size;
	const center = pet.x + 64;
	const above = pet.y > height + MARGIN + 20;
	const left = Math.max(MARGIN, Math.min(window.innerWidth - width - MARGIN, center - width / 2));
	const top = above ? Math.max(MARGIN, pet.y - height - 14) : Math.min(window.innerHeight - height - MARGIN, pet.y + 128 + 6);
	const tailLeft = Math.max(TAIL_INSET, Math.min(width - TAIL_INSET, center - left)) - 6;
	useEffect(() => onBox({
		x: left,
		y: top,
		width,
		height
	}), [
		left,
		top,
		width,
		height,
		onBox
	]);
	useEffect(() => () => onBox(null), [onBox]);
	const tail = /* @__PURE__ */ jsx("div", {
		style: {
			position: "relative",
			height: TAIL
		},
		children: /* @__PURE__ */ jsx("div", { style: {
			position: "absolute",
			left: tailLeft,
			width: 0,
			height: 0,
			borderLeft: "6px solid transparent",
			borderRight: "6px solid transparent",
			[above ? "borderTop" : "borderBottom"]: `${TAIL}px solid ${COLORS.background}`
		} })
	});
	return /* @__PURE__ */ jsxs("div", {
		ref,
		role: "button",
		tabIndex: 0,
		"aria-label": label,
		onClick: onPress,
		onKeyDown: (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				onPress();
			}
		},
		style: {
			position: "absolute",
			left,
			top,
			maxWidth: MAX_WIDTH,
			width: "max-content",
			zIndex: 10,
			cursor: "pointer",
			animation: bubble.fading ? "mochiBubbleOut 0.3s ease-in forwards" : "mochiBubbleIn 0.3s ease-out"
		},
		children: [
			!above && tail,
			/* @__PURE__ */ jsx("div", {
				style: {
					background: COLORS.background,
					borderRadius: 14,
					padding: "10px 14px",
					color: COLORS.text,
					font: "13px/1.5 -apple-system, BlinkMacSystemFont, sans-serif",
					wordBreak: "break-word",
					boxShadow: `0 4px 16px ${COLORS.shadow}`
				},
				children: bubble.text
			}),
			above && tail
		]
	});
}
// src/pet/useOverlay.ts
/**
* The pet's window: one copy covers each display, and the desktop app says which
* copy has the pet. Hiding it is this page's: the copies stay, and draw nothing.
*/
var PANEL = "panel";
/** The shortcut that hides Mochi's windows and brings them back. */
var HIDE_SHORTCUT = "hide-all";
function useActive(bridge) {
	const [state, setState] = useState({
		active: false,
		arrival: null
	});
	useEffect(() => bridge.onActive?.(({ active, x, y, dragging }) => {
		setState({
			active,
			arrival: active && x !== void 0 && y !== void 0 ? {
				x,
				y,
				dragging: dragging === true
			} : null
		});
	}), [bridge]);
	return state;
}
function useHidden(bridge) {
	const [hidden, setHidden] = useState(false);
	const now = useRef(hidden);
	now.current = hidden;
	const panelOpen = useRef(false);
	const reopenPanel = useRef(false);
	const toggle = useCallback(() => {
		const next = !now.current;
		if (next) {
			reopenPanel.current = panelOpen.current;
			bridge.close(PANEL);
		} else if (reopenPanel.current) bridge.open(PANEL);
		setHidden(next);
		bridge.broadcast?.({
			petHidden: next,
			reopenPanel: reopenPanel.current
		});
	}, [bridge]);
	const toggleChat = useCallback(() => {
		if (panelOpen.current) bridge.close(PANEL);
		else bridge.open(PANEL);
	}, [bridge]);
	useEffect(() => {
		let asked = false;
		const offs = [
			bridge.onActive?.(() => {
				if (!asked) bridge.broadcast?.({ petAsksHidden: true });
				asked = true;
			}),
			bridge.onShortcut((id) => {
				if (id === "hide-all") toggle();
				else if (id === "toggle-window") toggleChat();
			}),
			bridge.onWindowChange?.((id, open) => {
				if (id === "panel") panelOpen.current = open;
			}),
			bridge.onMessage?.((_from, message) => {
				const said = message;
				if (said?.petAsksHidden === true && now.current) bridge.broadcast?.({
					petHidden: true,
					reopenPanel: reopenPanel.current
				});
				if (typeof said?.petHidden !== "boolean") return;
				reopenPanel.current = said.reopenPanel === true;
				setHidden(said.petHidden);
			})
		];
		return () => {
			for (const off of offs) off?.();
		};
	}, [
		bridge,
		toggle,
		toggleChat
	]);
	return {
		hidden,
		toggle,
		toggleChat
	};
}
/**
* Tell the backend when a turn of the chat starts and ends: during one it holds back
* what Mochi would say on its own. One copy speaks for all, also while the pet is
* hidden. A copy that gets the pet in the middle of a turn says it once more, and one
* that gets it after a turn whose end nobody told says the end.
*/
function useTurnReport(bridge, speaks, chat) {
	const open = chat === "running" || chat === "approval" || chat === "question";
	const waits = open && chat !== "running";
	const now = useRef(chat);
	now.current = chat;
	/** The last word of any copy: a turn is open. */
	const toldOpen = useRef(false);
	useEffect(() => bridge.onMessage?.((_from, message) => {
		const said = message?.petTurnOpen;
		if (typeof said === "boolean") toldOpen.current = said;
	}), [bridge]);
	useEffect(() => {
		if (!speaks || !open && !toldOpen.current) return;
		reportTurn(open ? "user_input" : now.current === "error" ? "error" : "task_complete");
		toldOpen.current = open;
		bridge.broadcast?.({ petTurnOpen: open });
	}, [
		bridge,
		speaks,
		open
	]);
	useEffect(() => {
		if (speaks && waits) reportTurn("tool_call");
	}, [speaks, waits]);
}
var PRESENCE_MS = 3e4;
/**
* Say every 30 seconds that the desktop app runs, and whether the pet can be seen:
* Mochi does no work on its own without the first, and counts time together only
* with the second. One copy speaks for all.
*/
function usePresence(speaks, shown) {
	useEffect(() => {
		if (!speaks) return;
		const beat = () => reportPresence(shown && document.visibilityState === "visible");
		beat();
		const timer = setInterval(beat, PRESENCE_MS);
		document.addEventListener("visibilitychange", beat);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", beat);
		};
	}, [speaks, shown]);
}
// src/pet/PetMenu.tsx
/** The menu a right-click on the pet opens. */
function PetMenu({ at, bridge, onHide, onFailed, onClose }) {
	const [quietUntil, setQuietUntil] = useState(0);
	const [hideKeys, setHideKeys] = useState("");
	useEffect(() => {
		let alive = true;
		getQuietUntil().then((until) => {
			if (alive) setQuietUntil(until);
		}, () => {});
		bridge.shortcuts?.().then((list) => {
			const hide = list?.find((s) => s.id === HIDE_SHORTCUT);
			if (alive && hide?.registered) setHideKeys(formatShortcut(hide.accelerator));
		});
		return () => {
			alive = false;
		};
	}, [bridge]);
	const pick = (action) => () => {
		onClose();
		action();
	};
	const quiet = (minutes) => pick(() => {
		setQuiet(minutes).catch(onFailed);
	});
	return /* @__PURE__ */ jsxs(Menu, {
		at,
		onClose,
		children: [
			/* @__PURE__ */ jsx(MenuRow, {
				label: i18nT("apps.mochi.menu.gallery"),
				Icon: Palette,
				onPick: pick(() => bridge.open("avatar"))
			}),
			/* @__PURE__ */ jsx(MenuRow, {
				label: i18nT("apps.mochi.menu.settings"),
				Icon: Settings,
				onPick: pick(() => bridge.open("settings"))
			}),
			/* @__PURE__ */ jsx(MenuRow, {
				label: i18nT("apps.mochi.menu.dashboard"),
				Icon: LayoutDashboard,
				onPick: pick(() => {
					bridge.showSession?.(CHAT);
				})
			}),
			/* @__PURE__ */ jsx(MenuLine, {}),
			quietUntil > 0 ? /* @__PURE__ */ jsx(MenuRow, {
				label: i18nT("apps.mochi.menu.quiet_resume", { time: fmtDateFields(quietUntil, {
					hour: "2-digit",
					minute: "2-digit"
				}) }),
				Icon: Bell,
				onPick: quiet(0)
			}) : /* @__PURE__ */ jsx(MenuRow, {
				label: i18nT("apps.mochi.menu.quiet_1h"),
				Icon: BellOff,
				onPick: quiet(60)
			}),
			/* @__PURE__ */ jsx(MenuRow, {
				label: i18nT("apps.mochi.menu.hide"),
				Icon: EyeOff,
				shortcut: hideKeys,
				onPick: pick(onHide)
			})
		]
	});
}
// src/pet/useDrag.ts
/**
* Drag the pet with the mouse. The page moves it on its own display; the desktop
* app follows the pointer over the others and hands the pet to the copy there.
*/
/** A press whose release was lost ends when the mouse has not moved this long. */
var LOST_RELEASE_MS = 2e3;
function useDrag({ bridge, at, moveTo, onGrab, onMove, onDrop }) {
	/** Where the pet is held; `null` in a copy it was handed to, which the desktop app moves. */
	const grip = useRef(null);
	const dragging = useRef(false);
	const followed = useRef(false);
	const lost = useRef(void 0);
	const callbacks = useRef({
		moveTo,
		onGrab,
		onMove,
		onDrop
	});
	callbacks.current = {
		moveTo,
		onGrab,
		onMove,
		onDrop
	};
	const release = useCallback(() => {
		clearTimeout(lost.current);
		if (!dragging.current) return;
		dragging.current = false;
		if (!followed.current) return;
		followed.current = false;
		bridge.endDrag?.();
		callbacks.current.onDrop(at.current);
	}, [at, bridge]);
	const watchForLostRelease = useCallback(() => {
		clearTimeout(lost.current);
		lost.current = setTimeout(release, LOST_RELEASE_MS);
	}, [release]);
	const onMouseDown = useCallback((e) => {
		if (e.button !== 0) return;
		e.preventDefault();
		callbacks.current.onGrab();
		grip.current = {
			x: e.clientX - at.current.x,
			y: e.clientY - at.current.y
		};
		dragging.current = true;
		followed.current = false;
		watchForLostRelease();
	}, [at, watchForLostRelease]);
	useEffect(() => {
		const move = (e) => {
			if (!dragging.current || !grip.current) return;
			watchForLostRelease();
			if (!followed.current) {
				followed.current = true;
				callbacks.current.onMove();
				bridge.beginDrag?.({
					offsetX: grip.current.x,
					offsetY: grip.current.y,
					width: 128,
					height: 128
				});
			}
			callbacks.current.moveTo(clampDragged({
				x: e.clientX - grip.current.x,
				y: e.clientY - grip.current.y
			}));
		};
		window.addEventListener("mousemove", move);
		window.addEventListener("mouseup", release);
		return () => {
			window.removeEventListener("mousemove", move);
			window.removeEventListener("mouseup", release);
			clearTimeout(lost.current);
		};
	}, [
		bridge,
		release,
		watchForLostRelease
	]);
	useEffect(() => {
		const end = () => bridge.endDrag?.();
		const off = bridge.onDrag?.((phase, x, y) => {
			if (phase === "start") window.addEventListener("mouseup", end, {
				capture: true,
				once: true
			});
			else if (x === void 0 || y === void 0) return;
			else if (phase === "move") {
				if (dragging.current) callbacks.current.moveTo({
					x,
					y
				});
			} else {
				window.removeEventListener("mouseup", end, true);
				clearTimeout(lost.current);
				dragging.current = false;
				followed.current = false;
				reportDrag();
				callbacks.current.onDrop({
					x,
					y
				});
			}
		});
		return () => {
			window.removeEventListener("mouseup", end, true);
			off?.();
		};
	}, [bridge]);
	return {
		onMouseDown,
		handOver: useCallback((held) => {
			clearTimeout(lost.current);
			grip.current = null;
			dragging.current = held;
			followed.current = held;
		}, [])
	};
}
// src/pet/useLook.ts
/** The pet's name and the pack it is drawn from, followed while they change. */
function lookOf(packId, pack, colorMap) {
	return {
		packId,
		art: new AnimationResolver(pack, colorMap),
		sprite: pack.sprite,
		flipX: (pack.flipX ?? pack.sprite?.flipX) === true
	};
}
function useLook(change) {
	const [name, setName] = useState(DEFAULT_PET_NAME);
	const [look, setLook] = useState(() => lookOf(BUILTIN_MOCHI_ID, builtinPackDetail(BUILTIN_MOCHI_ID)));
	const drawn = useRef("");
	const failed = useRef("");
	const reads = useRef(0);
	const changeRef = useRef(change);
	changeRef.current = change;
	const lookRef = useRef(look);
	lookRef.current = look;
	/** The look on screen stays when the settings or the pack cannot be read. */
	const reread = useCallback(async () => {
		const read = ++reads.current;
		const config = await getMochiConfig();
		if (!config || read !== reads.current) return;
		setName(resolvePetName(config));
		const packId = resolveActivePackId(config);
		const colorMap = packId === "default-mochi" ? colorMapOf(config, packId) : void 0;
		const wanted = JSON.stringify([packId, colorMap]);
		if (wanted === drawn.current) return;
		const pack = await resolvePackDetail(packId).catch(() => null);
		if (read !== reads.current) return;
		if (!pack?.animations.idle?.content) {
			if (failed.current !== wanted) console.error("[mochi-pet] the chosen pack has no idle art to draw", packId);
			failed.current = wanted;
			return;
		}
		const apply = () => setLook(lookOf(packId, pack, colorMap));
		if (drawn.current && packId !== lookRef.current.packId) changeRef.current(apply);
		else apply();
		drawn.current = wanted;
	}, []);
	useEffect(() => {
		reread();
		const offs = [onChange("settings", () => void reread()), onChange("packs", () => {
			drawn.current = "";
			reread();
		})];
		return () => {
			reads.current = -1;
			for (const off of offs) off();
		};
	}, [reread]);
	return {
		name,
		look,
		reread
	};
}
// src/pet/usePetState.ts
/**
* What the pet is doing and how it feels: what the chat does first, else what
* Mochi's backend says. A walk is drawn over both by the widget.
*/
/** A state is shown at least this long, so that it can be seen. */
var MIN_SHOWN_MS = 2e3;
var MOOD_MS = 3e3;
var PASSING_MOODS = /* @__PURE__ */ new Set([
	"happy",
	"scared",
	"curious"
]);
/** While the chat waits for an answer the pet rests. */
var CHAT_FACE = {
	running: "working",
	approval: "working",
	question: "idle",
	error: "error"
};
var firstArg = (data) => {
	const args = data?.args;
	return Array.isArray(args) && typeof args[0] === "string" ? args[0] : "";
};
function usePetState(chat, change) {
	const [state, setState] = useState("idle");
	const [mood, setMood] = useState("neutral");
	const shown = useRef(state);
	shown.current = state;
	const latest = useRef({
		state: "idle",
		mood: ""
	});
	const chatFace = CHAT_FACE[chat];
	const face = useRef(chatFace);
	/** Awake although the backend still says `offline`, until it says something else. */
	const woken = useRef(false);
	/** What is on screen, or waits to be. */
	const aimed = useRef(state);
	const holdUntil = useRef(0);
	const waiting = useRef(void 0);
	const moodTimer = useRef(void 0);
	const changeRef = useRef(change);
	changeRef.current = change;
	/** A mood that lasts ends when the person or the work moves the pet on. */
	const endLastingMood = useCallback(() => setMood((m) => PASSING_MOODS.has(m) ? m : "neutral"), []);
	const aim = useCallback(() => {
		const { state: said } = latest.current;
		const next = face.current ?? (woken.current && said === "offline" ? "idle" : said);
		if (aimed.current === next) return;
		aimed.current = next;
		const show = () => {
			changeRef.current(() => setState(next), shown.current, next);
			if (next !== "idle" && next !== "walking") holdUntil.current = Date.now() + MIN_SHOWN_MS;
		};
		clearTimeout(waiting.current);
		const wait = holdUntil.current - Date.now();
		if (wait <= 0) show();
		else waiting.current = setTimeout(show, wait);
	}, []);
	const noteState = useCallback((next) => {
		if (!next || latest.current.state === next) return;
		latest.current.state = next;
		woken.current = false;
		if (next === "thinking" || next === "walking") endLastingMood();
		aim();
	}, [aim, endLastingMood]);
	useEffect(() => {
		face.current = chatFace;
		if (chatFace) {
			endLastingMood();
			woken.current = true;
		} else if (latest.current.state !== "offline") latest.current.state = "idle";
		aim();
	}, [
		chatFace,
		aim,
		endLastingMood
	]);
	const noteMood = useCallback((next) => {
		latest.current.mood = next;
		clearTimeout(moodTimer.current);
		setMood(next);
		if (PASSING_MOODS.has(next)) moodTimer.current = setTimeout(() => setMood("neutral"), MOOD_MS);
	}, []);
	useAppEvents("pet:state-change", (data) => noteState(firstArg(data)));
	useAppEvents("mochi:mood", (data) => noteMood(firstArg(data) || "neutral"));
	/** Read both again: an event is not kept for a window that did not hear it. */
	const reread = useCallback(async () => {
		const now = await getPetState().catch(() => null);
		if (!now) return;
		noteState(now.state);
		if (typeof now.mood === "string" && now.mood !== latest.current.mood) noteMood(now.mood);
	}, [noteState, noteMood]);
	useEffect(() => () => {
		clearTimeout(waiting.current);
		clearTimeout(moodTimer.current);
	}, []);
	return {
		state,
		mood,
		reread,
		wake: useCallback(() => {
			endLastingMood();
			woken.current = true;
			aim();
		}, [aim, endLastingMood])
	};
}
// src/pet/useWalking.ts
/** Walk the pet through points, one frame at a time. */
var distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
function gaitFor(from, to) {
	const angle = Math.atan2(to.y - from.y, to.x - from.x) * (180 / Math.PI);
	const slope = Math.abs(angle);
	const diagonal = slope > 30 && slope < 60 || slope > 120 && slope < 150;
	return {
		left: to.x < from.x,
		tilt: diagonal ? Math.max(-6, Math.min(6, angle * .07)) : 0
	};
}
/** *at* is where the pet is now; *onArrive* is told where a walk ended. */
function useWalking({ at, moveTo, onStart, onArrive }) {
	const [gait, setGait] = useState(null);
	const frame = useRef(0);
	const ahead = useRef([]);
	const walked = useRef(0);
	const callbacks = useRef({
		moveTo,
		onStart,
		onArrive
	});
	callbacks.current = {
		moveTo,
		onStart,
		onArrive
	};
	const stop = useCallback(() => {
		cancelAnimationFrame(frame.current);
		frame.current = 0;
		ahead.current = [];
		reportWalked(walked.current);
		walked.current = 0;
		setGait(null);
	}, []);
	const next = useCallback(() => {
		const from = { ...at.current };
		let to = ahead.current.shift();
		while (to && distance(from, to) < 5) to = ahead.current.shift();
		if (!to) {
			const moved = walked.current > 0;
			stop();
			if (moved) callbacks.current.onArrive();
			reportWalkDone();
			return;
		}
		const target = to;
		const length = distance(from, target);
		const duration = Math.max(800, length * 6);
		let began = null;
		let done = 0;
		callbacks.current.onStart();
		setGait(gaitFor(from, target));
		const step = (now) => {
			began ??= now;
			const t = Math.min(1, (now - began) / duration);
			walked.current += (t - done) * length;
			done = t;
			callbacks.current.moveTo({
				x: from.x + (target.x - from.x) * t,
				y: from.y + (target.y - from.y) * t
			});
			if (t < 1) frame.current = requestAnimationFrame(step);
			else next();
		};
		frame.current = requestAnimationFrame(step);
	}, [at, stop]);
	/** Walk now, or with *after* once the walk in progress ends. */
	const walk = useCallback((points, after = false) => {
		if (after && frame.current !== 0) {
			ahead.current.push(...points);
			return;
		}
		stop();
		ahead.current = [...points];
		next();
	}, [next, stop]);
	useEffect(() => stop, [stop]);
	return {
		gait,
		walk,
		stop
	};
}
// src/pet/PetWidget.tsx
/**
* The pet on one display's copy of its window: its art, its bubble and its menu.
* Every copy keeps up with what the pet does, so it can take it over at once; only
* the copy that has it draws it, moves it, and tells the backend about it.
*/
var FADE_MS = 150;
/** How often the state and the look are read again, in case an event was missed. */
var REREAD_MS = 6e4;
/** How far a pack without a peek of its own goes behind the side. */
var PEEK_SHIFT = 60;
function PetArt({ source, sprite, title }) {
	if (source.format === "sprite") return /* @__PURE__ */ jsx(SpriteRenderer, {
		src: source.uri,
		frameWidth: sprite?.frameWidth || 128,
		frameHeight: sprite?.frameHeight || 128,
		fps: sprite?.fps || 8,
		displaySize: 128
	});
	if (source.format === "lottie") return /* @__PURE__ */ jsx(LottieRenderer, {
		animationData: source.uri,
		width: 128,
		height: 128
	});
	return /* @__PURE__ */ jsx("img", {
		src: source.uri,
		alt: "",
		title,
		width: 128,
		height: 128,
		draggable: false
	});
}
function PetWidget({ bridge, chat, active, arrival, hidden, onHide, onChat }) {
	const shown = active && !hidden;
	const [pos, setPos] = useState(savedPosition);
	const at = useRef(pos);
	const moveTo = useCallback((p) => {
		at.current = p;
		setPos(p);
	}, []);
	const [edge, setEdge] = useState(null);
	/** What the backend was told; `undefined` in a copy that has not had the pet yet. */
	const tucked = useRef();
	const tuck = useCallback((next) => {
		if (tucked.current === void 0 || next === null !== (tucked.current === null)) reportPeeking(next !== null);
		tucked.current = next;
		setEdge(next);
	}, []);
	const [opacity, setOpacity] = useState(1);
	const fade = useCallback((apply) => {
		setOpacity(0);
		setTimeout(() => {
			apply();
			setOpacity(1);
		}, FADE_MS);
	}, []);
	const { name, look, reread: rereadLook } = useLook(fade);
	const { state, mood, reread: rereadState, wake } = usePetState(chat, (apply, from, to) => {
		const art = (s) => (edge ? look.art.resolvePeek(s) : look.art.resolve(s, mood)).uri;
		if (art(from) === art(to)) apply();
		else fade(apply);
	});
	const { bubble, say, dismiss } = useBubble();
	const { wait, read, noteRead } = useWaitBubble(chat);
	const [bubbleBox, setBubbleBox] = useState(null);
	const [menu, setMenu] = useState(null);
	const closeMenu = useCallback(() => setMenu(null), []);
	const rest = useCallback(() => {
		savePosition(at.current);
		tuck(edgeAt(at.current.x));
	}, [tuck]);
	const { gait, walk, stop } = useWalking({
		at,
		moveTo,
		onStart: () => tuck(null),
		onArrive: rest
	});
	const { onMouseDown, handOver } = useDrag({
		bridge,
		at,
		moveTo,
		onGrab: () => {
			stop();
			wake();
		},
		onMove: () => tuck(null),
		onDrop: (p) => {
			moveTo(settle(p));
			rest();
		}
	});
	useEffect(() => {
		if (!active) {
			tucked.current = void 0;
			setEdge(null);
			return;
		}
		handOver(arrival?.dragging === true);
		moveTo(arrival ?? savedPosition());
		tuck(arrival?.dragging ? null : edgeAt(at.current.x));
		reportDisplay();
		window.addEventListener("resize", reportDisplay);
		return () => {
			window.removeEventListener("resize", reportDisplay);
			handOver(false);
			stop();
			closeMenu();
		};
	}, [
		active,
		arrival,
		closeMenu,
		handOver,
		moveTo,
		stop,
		tuck
	]);
	useEffect(() => {
		if (!shown) return;
		rereadState();
		const timer = setInterval(() => {
			rereadState();
			rereadLook();
		}, REREAD_MS);
		return () => clearInterval(timer);
	}, [
		shown,
		rereadState,
		rereadLook
	]);
	useAppEvents("mochi:move", (data) => {
		if (!shown || !data) return;
		const action = data;
		const points = planMove(action, at.current);
		if (points) walk(points, action.interrupt === false);
	});
	useAppEvents("mochi:notify", (data) => {
		const said = data;
		if (typeof said?.summary !== "string" || !said.summary) return;
		say(said.summary, {
			sticky: said.sticky === true,
			more: said.pushToChat === true
		});
	});
	useEffect(() => bridge.onMessage?.((_from, message) => {
		const said = message;
		if (said?.petBubbleRead === true) dismiss();
		if (said?.petWaitRead === "approval" || said?.petWaitRead === "question") noteRead(said.petWaitRead);
		if (said?.petAsksHidden === true && read) bridge.broadcast?.({ petWaitRead: read });
	}), [
		bridge,
		dismiss,
		noteRead,
		read
	]);
	const readBubble = () => {
		dismiss();
		bridge.broadcast?.({ petBubbleRead: true });
		if (bubble?.more) bridge.open(PANEL);
	};
	const shift = edge && !look.art.hasPeek() ? edge === "left" ? -60 : PEEK_SHIFT : 0;
	const petX = pos.x + shift;
	useEffect(() => {
		if (!shown) bridge.setHitRegions([]);
		else if (menu) bridge.setHitRegions([{
			x: 0,
			y: 0,
			width: window.innerWidth,
			height: window.innerHeight
		}]);
		else {
			const pet = {
				x: petX,
				y: pos.y,
				width: 128,
				height: 128
			};
			bridge.setHitRegions(bubbleBox ? [pet, bubbleBox] : [pet]);
		}
	}, [
		bridge,
		shown,
		menu,
		petX,
		pos.y,
		bubbleBox
	]);
	if (!shown) return null;
	const openChat = () => {
		wake();
		onChat();
	};
	/** Its answer is given in the chat. */
	const answerWait = () => {
		noteRead(wait);
		bridge.broadcast?.({ petWaitRead: wait });
		bridge.open(PANEL);
	};
	const doing = gait ? "walking" : state;
	const source = edge && !gait ? look.art.resolvePeek(doing) : look.art.resolve(doing, gait ? "neutral" : mood);
	const left = gait ? gait.left : edge ? edge === "right" : pos.x > window.innerWidth / 2;
	const transform = [
		shift ? `translateX(${shift}px)` : "",
		left !== look.flipX ? "scaleX(-1)" : "",
		gait?.tilt ? `rotate(${gait.tilt}deg)` : ""
	].filter(Boolean).join(" ");
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [
		bubble ? /* @__PURE__ */ jsx(PetBubble, {
			bubble,
			pet: {
				x: petX,
				y: pos.y
			},
			label: bubble.more ? void 0 : i18nT("apps.mochi.petWidget.dismiss_bubble"),
			onPress: readBubble,
			onBox: setBubbleBox
		}, "said") : wait && /* @__PURE__ */ jsx(PetBubble, {
			bubble: {
				text: waitText(wait, name),
				fading: false
			},
			pet: {
				x: petX,
				y: pos.y
			},
			onPress: answerWait,
			onBox: setBubbleBox
		}, wait),
		/* @__PURE__ */ jsx("div", {
			role: "button",
			tabIndex: 0,
			"aria-label": i18nT("apps.mochi.petWidget.open_chat", { name }),
			onMouseDown,
			onDoubleClick: openChat,
			onContextMenu: (e) => {
				e.preventDefault();
				setMenu({
					x: e.clientX,
					y: e.clientY
				});
			},
			onKeyDown: (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					openChat();
				}
			},
			style: {
				position: "absolute",
				left: pos.x,
				top: pos.y,
				width: 128,
				height: 128,
				zIndex: 20,
				cursor: "grab",
				transition: "transform 0.3s ease",
				transform: transform || "none"
			},
			children: /* @__PURE__ */ jsx("div", {
				style: {
					width: 128,
					height: 128,
					opacity,
					transition: "opacity 200ms ease-in-out",
					pointerEvents: "none"
				},
				children: /* @__PURE__ */ jsx(PetArt, {
					source,
					sprite: look.sprite,
					title: `${name}: ${doing}`
				})
			})
		}),
		menu && /* @__PURE__ */ jsx(PetMenu, {
			at: menu,
			bridge,
			onHide,
			onClose: closeMenu,
			onFailed: () => say(i18nT("apps.mochi.errors.save"))
		})
	] });
}
// src/entries/pet.tsx
/**
* The pet's window: a transparent copy over each display, one of which has the pet.
*/
var RETRY_MS = 1e4;
/** An error card over the desktop would be worse than a pet that is gone for a moment. */
var PetErrorBoundary = class extends Component {
	state = { failed: false };
	timer;
	static getDerivedStateFromError() {
		return { failed: true };
	}
	componentDidCatch(error) {
		console.error("[mochi-pet] could not be drawn, trying again shortly:", error);
		this.timer = setTimeout(() => this.setState({ failed: false }), RETRY_MS);
	}
	componentWillUnmount() {
		clearTimeout(this.timer);
	}
	render() {
		return this.state.failed ? null : this.props.children;
	}
};
function PetHost({ bridge }) {
	const { active, arrival } = useActive(bridge);
	const { hidden, toggle, toggleChat } = useHidden(bridge);
	const chat = useChatState();
	usePresence(active, !hidden);
	useTurnReport(bridge, active, chat);
	return /* @__PURE__ */ jsx(PetErrorBoundary, { children: /* @__PURE__ */ jsx(PetWidget, {
		bridge,
		chat,
		active,
		arrival,
		hidden,
		onHide: toggle,
		onChat: toggleChat
	}) });
}
function PetWindow() {
	return /* @__PURE__ */ jsx(OverlayRoot, { children: (bridge) => /* @__PURE__ */ jsx(PetHost, { bridge }) });
}
export { PetWindow as default };
