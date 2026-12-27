import { M as appFetch } from "./builtinPacks-BQiUOSnO.mjs";
import { useCallback, useEffect, useRef, useState } from "react";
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
var reportScreenshot = () => report("/stat", { kind: "screenshot" });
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
var CHAT_SHOWN = "mochi:chat-shown";
/** The first time the pet is on this computer, its chat opens beside it, once. */
function useFirstChat(bridge, active) {
	useEffect(() => {
		if (!active) return;
		try {
			if (window.localStorage.getItem(CHAT_SHOWN)) return;
			window.localStorage.setItem(CHAT_SHOWN, "1");
		} catch {
			return;
		}
		bridge.open(PANEL);
	}, [bridge, active]);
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
export { useHidden as a, reportDisplay as c, reportScreenshot as d, reportWalkDone as f, useFirstChat as i, reportDrag as l, setQuiet as m, PANEL as n, usePresence as o, reportWalked as p, useActive as r, useTurnReport as s, HIDE_SHORTCUT as t, reportPeeking as u };
