import { A as probeEnabled, C as getPetState, D as getStats, E as getSettings, F as setTransport, N as updateWatchlist, O as getWatchlist, S as getMochiVersion, T as getPlan, _ as i18nT, a as watchKindLabel, b as enableMochi, g as currentLocale, h as fmtPercent, i as stateLabel, j as unpinFile, k as markPinnedSeen, n as moodLabel, o as watchStatusLabel, p as fmtDateFields, t as activityTypeLabel, w as getPinned, x as getActivity, y as TERMINAL_STATUSES } from "./chunks/i18nKeys-Bt_JMapc.mjs";
import { fmtDate, fmtNumber, useAppApi, useLanguageGeneration } from "@kirocrew/app-sdk";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Brain, CalendarClock, Camera, Cat, ChevronDown, ChevronRight, ClipboardList, Clock, Eye, Flame, Footprints, MessageSquare, MessagesSquare, Moon, MousePointer2, Pin, Plus, RefreshCw, RotateCcw, ScrollText, Smile, Sun, XCircle } from "lucide-react";
import * as ui from "@kirocrew/app-sdk/ui";
import { Badge, Btn, Card, CardTitle, Clickable, EmptyState, ErrorNotice, PageHeader, StatCard } from "@kirocrew/app-sdk/ui";
import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";
var isElectron = !!window.kirocrew?.isElectron;
// src/mochiHelpers.ts
function addToWatchlist(params) {
	return updateWatchlist({ add: [params] });
}
// src/host/codePoints.ts
var isHighSurrogate = (code) => code >= 55296 && code <= 56319;
var isLowSurrogate = (code) => code >= 56320 && code <= 57343;
/** `s.slice(start, end)` with both edges moved off a surrogate pair. A plain
*  UTF-16 slice through an astral character (an emoji) leaves a lone
*  surrogate in the text sent to the agent, which is not valid Unicode and
*  wedges the turn. Edges only ever move inward. */
function sliceCodePoints(s, start, end = s.length) {
	const from = snapOffPair(s, Math.max(0, start), 1);
	const to = snapOffPair(s, Math.min(s.length, end), -1);
	return from < to ? s.slice(from, to) : "";
}
/** Move UTF-16 index `i` off the middle of a surrogate pair: `dir` is +1 for
*  a start edge, -1 for an end edge, so the edge always moves inward. */
function snapOffPair(s, i, dir) {
	return i > 0 && i < s.length && isHighSurrogate(s.charCodeAt(i - 1)) && isLowSurrogate(s.charCodeAt(i)) ? i + dir : i;
}
// src/dashboardData.ts
/**
* Pure shaping helpers for the Mochi dashboard page.
*
* Extracted from the original dashboard's inline logic (the render body did all
* of this in place) for one reason: the plan-task type switch below is the kind
* of code that fails INVISIBLY — a missed task type renders a blank or a raw
* `[object Object]` row instead of throwing, so only a test that enumerates the
* types can hold it.
*/
/**
* Render any value as a string.
*
* The original wrapped every field in this before rendering because plan and
* watch payloads are agent-authored: a nested object reaching JSX throws React
* error #31 and takes the whole page down. The queue is a structural type over
* parsed JSON (see queue_file.py), so the guarantee is still only "valid JSON",
* and the wrapper is still load-bearing.
*/
function str(v) {
	if (v == null) return "—";
	if (typeof v === "string") return v;
	if (typeof v === "number" || typeof v === "boolean") return String(v);
	return JSON.stringify(v);
}
function hhmm(iso) {
	if (!iso) return "";
	const d = new Date(iso);
	if (isNaN(d.getTime())) return "";
	return fmtDateFields(d, {
		hour: "2-digit",
		minute: "2-digit"
	});
}
/** Describe one queued task in a single line. Mirrors the original's switch. */
function describeTask(task) {
	const type = str(task.type ?? "");
	const action = task.action ?? {};
	const isObj = typeof task.action === "object" && task.action !== null;
	if (type === "notify" || type === "reminder") return str(action.message ?? action.title ?? (isObj ? type : task.action));
	if (type === "mood") return i18nT("apps.mochi.mochiPage.mood_change", { value: str(action.value ?? (isObj ? "?" : task.action)) });
	if (type === "move") {
		if (action.behavior !== void 0) return str(action.behavior).replace(/_/g, " ");
		if (action.x !== void 0) return "wander";
		return str(type);
	}
	if (type === "watch" || type === "check") return str(action.label ?? (isObj ? type : task.action));
	return str(action.message ?? action.label ?? type ?? "?");
}
/**
* The planner's queue as a timeline.
*
* Only tasks carrying `execute_after` appear — an untimed task has no place on a
* time-ordered list, and the original filtered the same way.
*/
function formatPlanTasks(plan) {
	return (Array.isArray(plan?.tasks) ? plan.tasks : []).filter((t) => Boolean(t?.execute_after)).map((t) => ({
		time: hhmm(t.execute_after),
		action: describeTask(t),
		done: Boolean(t.done)
	}));
}
/** Entry types that are bookkeeping rather than something the user did. */
var NOISE = /* @__PURE__ */ new Set(["session_restore"]);
/**
* Activity entries as display rows, newest first.
*
* The narrative is prepended as a synthetic `plan` row so the card leads with
* what Mochi believes it is currently doing — the original did this because the
* narrative is the single most current line available and would otherwise only
* appear buried in the Plan card.
*/
function formatActivity(entries, narrative) {
	const rows = (entries ?? []).filter((e) => !NOISE.has(e.type)).sort((a, b) => (a.ts || "") < (b.ts || "") ? 1 : (a.ts || "") > (b.ts || "") ? -1 : 0).map((e) => ({
		time: hhmm(e.ts),
		type: str(e.type),
		content: sliceCodePoints(str(e.content), 0, 150)
	}));
	if (narrative && narrative !== "—" && narrative !== "Active") rows.unshift({
		time: "now",
		type: "plan",
		content: narrative
	});
	return rows;
}
/**
* Watch items as the expandable rows the original's Watchlist card renders.
*
* The dashboard is a "currently watching" surface, so items that reached a natural
* end (done, failed, expired) are dropped here — the panel window still lists them.
*
* CANCELLED is deliberately NOT dropped. Cancelling is one unconfirmed click on a
* row, and dropping the item made that click unrecoverable for anyone without the
* desktop panel: no undo, no reopen, no feedback that anything happened. Keeping the
* row (marked, with Reopen) is what makes the action reversible on this surface.
*/
function formatWatchItems(items) {
	return (items ?? []).filter((w) => w.status === "cancelled" || !TERMINAL_STATUSES.includes(w.status)).map((w, i) => ({
		id: str(w.id || `wl-${i}`),
		type: str(w.kind),
		label: str(w.label || w.id),
		status: str(w.status),
		notes: str(w.notes || ""),
		trigger: str(w.triggerCondition || ""),
		created: w.createdAt ? fmtDate(w.createdAt) : "",
		checks: w.checkCount != null ? `${w.checkCount} checks` : "",
		nextCheck: w.nextCheckAfter ? fmtDateFields(w.nextCheckAfter, {
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		}) : "",
		cancelled: str(w.status) === "cancelled"
	}));
}
/** Badge tone for a watch status. Terminal-good vs failed vs in-flight. */
function statusTone(status) {
	if ([
		"ok",
		"done",
		"merged",
		"succeeded",
		"watching"
	].includes(status)) return "ok";
	if (["failed", "error"].includes(status)) return "err";
	return "warn";
}
// src/shared/statsFormatters.ts
/**
* The active UI locale as a BCP-47 tag.
*
* Read at call time rather than passed in: these helpers used to take a `lang`
* argument threaded down from a component, which existed only to feed a
* `lang === 'zh' ? … : …` ternary — so every duration and date in this file knew
* exactly two languages and silently fell back to English for the other eight.
*/
function locale() {
	return currentLocale();
}
/**
* A count with its unit, localized.
*
* `Intl` rather than catalog keys on purpose: unit names, their placement, and
* whether a space precedes them are locale data, not copy. Hard-coding one
* language's unit against English gets those two right and the other eight
* wrong, and
* adding `unit_second`-style keys per locale would re-derive, by hand, a table
* the platform already ships.
*/
function unit(value, name) {
	return new Intl.NumberFormat(locale(), {
		style: "unit",
		unit: name,
		unitDisplay: "narrow"
	}).format(value);
}
/** Format thinking time as a human-readable string (floor-rounded) */
function formatThinkingTime(seconds) {
	let time;
	if (seconds < 60) time = unit(seconds, "second");
	else if (seconds < 3600) time = unit(Math.floor(seconds / 60), "minute");
	else {
		const hours = Math.floor(seconds / 3600);
		const mins = Math.floor(seconds % 3600 / 60);
		time = mins > 0 ? `${unit(hours, "hour")} ${unit(mins, "minute")}` : unit(hours, "hour");
	}
	return i18nT("apps.mochi.stats.thinking_time", { time });
}
/** Get top N moods sorted by count with percentages */
function getTopMoods(moods, limit = 3) {
	const entries = Object.entries(moods).filter(([, c]) => c > 0);
	if (entries.length === 0) return [];
	const total = entries.reduce((sum, [, c]) => sum + c, 0);
	return entries.sort((a, b) => b[1] - a[1]).slice(0, limit).map(([mood, count]) => ({
		mood,
		count,
		percent: Math.round(count / total * 100)
	}));
}
/** Format companionSeconds as a human-readable duration */
function formatCompanionTime(seconds) {
	if (seconds < 3600) return unit(Math.max(1, Math.floor(seconds / 60)), "minute");
	const hours = Math.floor(seconds / 3600);
	const mins = Math.floor(seconds % 3600 / 60);
	if (mins === 0) return unit(hours, "hour");
	return `${unit(hours, "hour")} ${unit(mins, "minute")}`;
}
/** Check if a stat value should be displayed (non-zero, non-empty) */
function shouldShowStat(value) {
	if (typeof value === "number") return value > 0;
	return value !== "";
}
/** Format a YYYY-MM-DD date string for display (localized) */
function formatDate(dateStr) {
	if (!dateStr) return "";
	const parts = dateStr.split("-");
	if (parts.length !== 3) return dateStr;
	const [year, month, day] = parts.map((p) => parseInt(p, 10));
	if ([
		year,
		month,
		day
	].some(Number.isNaN)) return dateStr;
	return new Intl.DateTimeFormat(locale(), {
		month: "numeric",
		day: "numeric"
	}).format(new Date(year, month - 1, day));
}
// src/shared/config.ts
/** The pet's product/brand name. Not translatable; mirrors backend soul_loader.DEFAULT_PET_NAME. */
var PRODUCT_NAME = "Mochi";
// src/host/NativeSelect.tsx
/**
* The fallback for `Select` on a host that does not export one: a plain native
* `<select>` with the same props, so the call sites do not branch.
*/
function NativeSelect({ options, optionLabels, value, onChange, clearLabel, disabled, "aria-label": ariaLabel, title, className }) {
	const emptyRow = clearLabel !== void 0 || !options.includes(value);
	return /* @__PURE__ */ jsxs("select", {
		value,
		onChange: (e) => onChange(e.target.value),
		disabled,
		"aria-label": ariaLabel,
		title,
		className: "text-sm px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text)]" + (className ? ` ${className}` : ""),
		children: [emptyRow && /* @__PURE__ */ jsx("option", {
			value: "",
			children: clearLabel ?? ""
		}), options.map((option, index) => /* @__PURE__ */ jsx("option", {
			value: option,
			children: optionLabels?.[index] ?? option
		}, option))]
	});
}
// src/host/Select.tsx
var Select = ("Select" in ui ? ui.Select : void 0) ?? NativeSelect;
// src/MochiPage.tsx
/**
* MochiPage — the Mochi builtin's dashboard page (route /mochi).
*
* PORT of the original `src/dashboard/index.tsx`: same information architecture
* (status stat row → Activity | Memories → Watchlist | Plan → offline landing)
* and the same primitives, which happen to carry the same names and signatures
* here as in the original's UI kit — so the markup is a near-verbatim carry-over
* with only the import path changed.
*
* Three deliberate divergences, all forced by the builtin architecture:
*
* 1. DATA SOURCE. The original reached a separate Electron backend process
*    through the gateway's reverse proxy and spoke MCP JSON-RPC to it
*    (`/apps/mochi/api/mcp`, `tools/call`). Here the backend is in-process,
*    so every panel reads a plain same-origin route (see backend/routes.py).
*    The MCP shim still exists for the AGENT; the page must not be a second
*    client of it.
*
* 2. "ONLINE" MEANS "ENABLED". The original probed whether its app process was
*    reachable. There is no such process now — the runtime is up whenever the
*    app is enabled — so the landing state keys off the enable flag, which the
*    backend guard already reports distinctly (403 disabled / 503 starting).
*    That also makes the landing's CTA real: the original's "Launch Mochi"
*    POSTed an openCommand this manifest does not declare, whereas enabling is
*    something the page can genuinely do.
*
* 3. ICONS, NOT EMOJI. The original used emoji for every decorative glyph. The
*    repo convention is lucide components (see AGENTS.md), which EmptyState's
*    `icon: React.ReactNode` accepts directly. The one emoji kept is the mood
*    glyph, because that is DATA the state machine produces, not decoration.
*
* Panels the original page did not have — the add-watch form, pinned files, and
* the avatar/instance controls — are kept below the ported grid rather than
* dropped, since they are the only dashboard-side access to those features.
*/
/**
* The app's own name, as shown in the page header.
*
* A constant rather than a catalog key: a product name is a proper noun and has
* no translation, so a key would only add ten identical catalog entries. Also
* deliberately NOT `DEFAULT_PET_NAME` — the pet can be renamed by the user, the
* product cannot, and conflating them would retitle this page when someone
* renames their pet.
*/
var POLL_LIVE_MS = 1e4;
var POLL_WAITING_MS = 5e3;
var PER_PAGE = 10;
function MochiPage() {
	const qc = useQueryClient();
	const { data: status, isLoading } = useQuery({
		queryKey: ["mochi", "enabled"],
		queryFn: probeEnabled,
		refetchInterval: (q) => q.state.data === "enabled" ? POLL_LIVE_MS : POLL_WAITING_MS
	});
	const enableMut = useMutation({
		mutationFn: enableMochi,
		onSuccess: () => qc.invalidateQueries({ queryKey: ["mochi"] })
	});
	if (isLoading || status === void 0) return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx(PageHeader, {
		title: PRODUCT_NAME,
		subtitle: i18nT("apps.mochi.instances.connecting")
	}), /* @__PURE__ */ jsx("div", {
		className: "px-4 md:px-6 pb-8",
		children: /* @__PURE__ */ jsx("div", {
			className: "space-y-4 animate-pulse",
			children: [
				1,
				2,
				3
			].map((i) => /* @__PURE__ */ jsx("div", { className: "h-16 rounded bg-bg-elevated" }, i))
		})
	})] });
	if (status !== "enabled") return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx(PageHeader, {
		title: PRODUCT_NAME,
		subtitle: i18nT("apps.mochi.mochiPage.desktop_pet_companion")
	}), /* @__PURE__ */ jsx(OfflineLanding, {
		starting: status === "starting",
		pending: enableMut.isPending,
		error: enableMut.isError ? enableMut.error.message : null,
		onEnable: () => enableMut.mutate(),
		onRetry: () => qc.invalidateQueries({ queryKey: ["mochi", "enabled"] })
	})] });
	return /* @__PURE__ */ jsx(LiveView, {});
}
var features = () => [
	[/* @__PURE__ */ jsx(Cat, { className: "w-4 h-4" }), i18nT("apps.mochi.mochiPage.feat_pet")],
	[/* @__PURE__ */ jsx(Eye, { className: "w-4 h-4" }), i18nT("apps.mochi.mochiPage.feat_watch")],
	[/* @__PURE__ */ jsx(MessageSquare, { className: "w-4 h-4" }), i18nT("apps.mochi.mochiPage.feat_chat")],
	[/* @__PURE__ */ jsx(Camera, { className: "w-4 h-4" }), i18nT("apps.mochi.mochiPage.feat_screenshot")],
	[/* @__PURE__ */ jsx(CalendarClock, { className: "w-4 h-4" }), i18nT("apps.mochi.mochiPage.feat_briefing")],
	[/* @__PURE__ */ jsx(Bot, { className: "w-4 h-4" }), i18nT("apps.mochi.mochiPage.feat_subagent")]
];
function OfflineLanding({ starting, pending, error, onEnable, onRetry }) {
	return /* @__PURE__ */ jsx("div", {
		className: "flex items-center justify-center py-16",
		children: /* @__PURE__ */ jsxs("div", {
			className: "text-center max-w-md",
			children: [
				/* @__PURE__ */ jsx(Cat, { className: "w-16 h-16 mx-auto mb-4 opacity-40" }),
				/* @__PURE__ */ jsx("div", {
					className: "text-xl font-bold text-text-strong mb-2",
					children: i18nT("apps.mochi.mochiPage.mochi_is_sleeping")
				}),
				/* @__PURE__ */ jsx("div", {
					className: "text-sm text-muted mb-6",
					children: starting ? i18nT("apps.mochi.mochiPage.landing_starting") : i18nT("apps.mochi.mochiPage.landing_enable_hint")
				}),
				/* @__PURE__ */ jsxs("div", {
					className: "flex gap-2 justify-center mb-8",
					children: [!starting && /* @__PURE__ */ jsx(Btn, {
						primary: true,
						onClick: onEnable,
						disabled: pending,
						children: pending ? i18nT("apps.mochi.mochiPage.enabling") : i18nT("apps.mochi.mochiPage.enable_mochi")
					}), /* @__PURE__ */ jsxs(Btn, {
						onClick: onRetry,
						children: [
							/* @__PURE__ */ jsx(RefreshCw, { className: "w-3.5 h-3.5 lucide-inline" }),
							" ",
							i18nT("apps.mochi.mochiPage.check_again")
						]
					})]
				}),
				/* @__PURE__ */ jsx(ErrorNotice, {
					className: "text-left mb-4",
					message: error,
					askAgent: true
				}),
				/* @__PURE__ */ jsxs(Card, {
					className: "text-left mt-4",
					children: [/* @__PURE__ */ jsx(CardTitle, { children: i18nT("apps.mochi.mochiPage.what_mochi_can_do") }), /* @__PURE__ */ jsx("div", {
						className: "space-y-3 px-1 pt-1",
						children: features().map(([icon, text], i) => /* @__PURE__ */ jsxs("div", {
							className: "flex items-center gap-3 text-[13px] text-muted",
							children: [/* @__PURE__ */ jsx("span", {
								className: "shrink-0",
								children: icon
							}), /* @__PURE__ */ jsx("span", { children: text })]
						}, i))
					})]
				})
			]
		})
	});
}
function LiveView() {
	const qc = useQueryClient();
	const petState = useQuery({
		queryKey: ["mochi", "pet-state"],
		queryFn: getPetState,
		refetchInterval: POLL_LIVE_MS
	});
	const plan = useQuery({
		queryKey: ["mochi", "plan"],
		queryFn: getPlan,
		refetchInterval: POLL_LIVE_MS
	});
	const activity = useQuery({
		queryKey: ["mochi", "activity"],
		queryFn: getActivity,
		refetchInterval: POLL_LIVE_MS
	});
	const version = useQuery({
		queryKey: ["mochi", "version"],
		queryFn: getMochiVersion,
		staleTime: Infinity
	});
	const narrative = str(plan.data?.narrative ?? "—");
	const liveMood = petState.data?.mood;
	const rawMood = str((typeof liveMood === "string" && liveMood !== "" ? liveMood : void 0) ?? plan.data?.mood ?? "—");
	const mood = rawMood === "—" ? rawMood : moodLabel(rawMood);
	const state = petState.data?.state ?? "offline";
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx(PageHeader, {
		title: PRODUCT_NAME,
		subtitle: i18nT("apps.mochi.mochiPage.desktop_pet_companion")
	}), /* @__PURE__ */ jsxs("div", {
		className: "px-4 md:px-6 pb-8 overflow-y-auto flex-1 min-h-0",
		children: [
			!isElectron && /* @__PURE__ */ jsx("div", {
				role: "note",
				className: "mb-4 text-[13px] text-muted",
				children: i18nT("apps.mochi.mochiPage.this_is_the_browser_view_everything_here_is_live")
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6",
				children: [
					/* @__PURE__ */ jsx(StatCard, {
						label: i18nT("apps.mochi.mochiPage.status"),
						value: stateLabel(state),
						accent: state !== "offline"
					}),
					/* @__PURE__ */ jsx(StatCard, {
						label: i18nT("apps.mochi.mochiPage.mood"),
						value: mood
					}),
					/* @__PURE__ */ jsx(StatCard, {
						label: i18nT("apps.mochi.mochiPage.version"),
						value: version.data || "—"
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "grid grid-cols-2 gap-4 mb-4",
				children: [/* @__PURE__ */ jsxs(Card, { children: [/* @__PURE__ */ jsx(CardTitle, { children: i18nT("apps.mochi.mochiPage.recent_activity") }), /* @__PURE__ */ jsx(ActivityList, { rows: formatActivity(activity.data?.entries, narrative) })] }), /* @__PURE__ */ jsxs(Card, { children: [/* @__PURE__ */ jsx(CardTitle, { children: i18nT("apps.mochi.stats.title") }), /* @__PURE__ */ jsx(MemoriesCard, {})] })]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "grid grid-cols-2 gap-4 mb-4",
				children: [/* @__PURE__ */ jsxs(Card, { children: [/* @__PURE__ */ jsx(CardTitle, { children: i18nT("apps.mochi.watchPanel.title") }), /* @__PURE__ */ jsx(WatchlistCard, {})] }), /* @__PURE__ */ jsxs(Card, { children: [
					/* @__PURE__ */ jsx(CardTitle, { children: i18nT("apps.mochi.mochiPage.mochi_s_plan") }),
					narrative !== "—" && narrative !== "Active" && /* @__PURE__ */ jsx("div", {
						className: "text-[13px] text-muted mb-3 leading-relaxed",
						children: narrative
					}),
					/* @__PURE__ */ jsx(PlanTimeline, { tasks: formatPlanTasks(plan.data) })
				] })]
			}),
			/* @__PURE__ */ jsx("div", {
				className: "mb-4",
				children: /* @__PURE__ */ jsxs(Card, { children: [/* @__PURE__ */ jsx(CardTitle, { children: i18nT("apps.mochi.mochiPage.pinned_files") }), /* @__PURE__ */ jsx(PinnedCard, {})] })
			}),
			/* @__PURE__ */ jsxs(Btn, {
				onClick: () => qc.invalidateQueries({ queryKey: ["mochi"] }),
				children: [
					/* @__PURE__ */ jsx(RefreshCw, { className: "w-3.5 h-3.5 lucide-inline" }),
					" ",
					i18nT("apps.mochi.mochiPage.refresh")
				]
			})
		]
	})] });
}
function Pager({ page, total, onPage }) {
	if (total <= PER_PAGE) return null;
	const last = (page + 1) * PER_PAGE >= total;
	return /* @__PURE__ */ jsxs("div", {
		className: "flex items-center justify-between mt-3 pt-2 border-t border-border text-[13px] text-muted",
		children: [/* @__PURE__ */ jsx("span", { children: i18nT("apps.mochi.mochiPage.page_range", {
			from: page * PER_PAGE + 1,
			to: Math.min((page + 1) * PER_PAGE, total),
			total
		}) }), /* @__PURE__ */ jsxs("div", {
			className: "flex gap-1.5",
			children: [/* @__PURE__ */ jsx(Btn, {
				disabled: page === 0,
				onClick: () => onPage(page - 1),
				children: i18nT("apps.mochi.mochiPage.prev")
			}), /* @__PURE__ */ jsx(Btn, {
				disabled: last,
				onClick: () => onPage(page + 1),
				children: i18nT("apps.mochi.mochiPage.next")
			})]
		})]
	});
}
/** Tone per activity kind. Keys are the kinds in `ACTIVITY_TYPE_KEY`; anything
*  unlisted falls back to the neutral tone, so a new kind degrades rather than
*  throwing. `sleep`/`wake` used to be listed here and are not kinds the backend
*  ever writes — `budget`/`spawn`/`system` are. */
var ACTIVITY_TONES = {
	budget: "bg-warn-subtle text-warn-text",
	memory: "bg-aim-subtle text-aim",
	notification: "bg-accent-subtle text-accent",
	plan: "bg-accent-subtle text-accent",
	presence: "bg-bg-elevated text-muted",
	sleep: "bg-warn-subtle text-warn-text",
	spawn: "bg-accent-subtle text-accent",
	system: "bg-warn-subtle text-warn-text"
};
function ActivityList({ rows }) {
	const [page, setPage] = useState(0);
	if (rows.length === 0) return /* @__PURE__ */ jsx(EmptyState, {
		icon: /* @__PURE__ */ jsx(ScrollText, { className: "w-5 h-5" }),
		title: i18nT("apps.mochi.mochiPage.no_activity_yet"),
		subtitle: i18nT("apps.mochi.mochiPage.mochi_logs_events_here_as_they_happen")
	});
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
		className: "space-y-1 max-h-64 overflow-y-auto",
		children: rows.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((e, i) => /* @__PURE__ */ jsxs("div", {
			className: "flex items-start gap-3 px-2.5 py-1.5 text-[13px]",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "text-muted font-mono w-16 shrink-0 whitespace-nowrap",
					children: e.time
				}),
				/* @__PURE__ */ jsx("span", {
					className: `px-1.5 py-[1px] rounded text-[11px] font-medium shrink-0 ${ACTIVITY_TONES[e.type] ?? "bg-bg-elevated text-muted"}`,
					children: activityTypeLabel(e.type)
				}),
				/* @__PURE__ */ jsx("span", {
					className: "text-text",
					children: e.content
				})
			]
		}, i))
	}), /* @__PURE__ */ jsx(Pager, {
		page,
		total: rows.length,
		onPage: setPage
	})] });
}
function PlanTimeline({ tasks }) {
	const [page, setPage] = useState(0);
	if (tasks.length === 0) return /* @__PURE__ */ jsx(EmptyState, {
		icon: /* @__PURE__ */ jsx(ClipboardList, { className: "w-5 h-5" }),
		title: i18nT("apps.mochi.mochiPage.no_plan_yet"),
		subtitle: i18nT("apps.mochi.mochiPage.mochi_writes_a_plan_when_it_next_wakes_up")
	});
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
		className: "space-y-1.5",
		children: tasks.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((t, i) => /* @__PURE__ */ jsxs("div", {
			className: `flex items-center gap-3 px-2.5 py-1.5 rounded-md text-[13px] ${t.done ? "text-muted line-through" : "text-text"}`,
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "text-muted font-mono w-16 shrink-0 whitespace-nowrap",
					children: t.time
				}),
				/* @__PURE__ */ jsx("span", { className: `w-2 h-2 rounded-full shrink-0 ${t.done ? "bg-ok" : "bg-border"}` }),
				/* @__PURE__ */ jsx("span", { children: t.action })
			]
		}, i))
	}), /* @__PURE__ */ jsx(Pager, {
		page,
		total: tasks.length,
		onPage: setPage
	})] });
}
function WatchlistCard() {
	const qc = useQueryClient();
	const invalidate = () => qc.invalidateQueries({ queryKey: ["mochi", "watchlist"] });
	const { data } = useQuery({
		queryKey: ["mochi", "watchlist"],
		queryFn: getWatchlist,
		refetchInterval: POLL_LIVE_MS
	});
	const cancelMut = useMutation({
		mutationFn: (id) => updateWatchlist({ cancel: [id] }),
		onSuccess: invalidate
	});
	const reopenMut = useMutation({
		mutationFn: (id) => updateWatchlist({ update: [{
			id,
			status: "watching"
		}] }),
		onSuccess: invalidate
	});
	const addMut = useMutation({
		mutationFn: addToWatchlist,
		onSuccess: invalidate
	});
	const items = data?.items ?? [];
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [
		/* @__PURE__ */ jsx(AddWatchForm, {
			existingKinds: items.map((i) => i.kind).filter(Boolean),
			failed: addMut.isError,
			onAdd: (label, kind, target, done) => addMut.mutate({
				label,
				kind,
				target
			}, { onSuccess: done })
		}),
		cancelMut.isError ? /* @__PURE__ */ jsx(ErrorNotice, {
			className: "mt-3",
			message: cancelMut.error.message
		}) : null,
		reopenMut.isError ? /* @__PURE__ */ jsx(ErrorNotice, {
			className: "mt-3",
			message: reopenMut.error.message
		}) : null,
		/* @__PURE__ */ jsx("div", {
			className: "mt-3",
			children: /* @__PURE__ */ jsx(WatchRows, {
				rows: formatWatchItems(items),
				onCancel: (id) => cancelMut.mutate(id),
				onReopen: (id) => reopenMut.mutate(id)
			})
		})
	] });
}
function WatchRows({ rows, onCancel, onReopen }) {
	const [expanded, setExpanded] = useState(null);
	if (rows.length === 0) return /* @__PURE__ */ jsx(EmptyState, {
		icon: /* @__PURE__ */ jsx(Eye, { className: "w-5 h-5" }),
		title: i18nT("apps.mochi.mochiPage.nothing_being_watched"),
		subtitle: i18nT("apps.mochi.mochiPage.add_something_above_or_ask_mochi_to_keep_an_eye")
	});
	return /* @__PURE__ */ jsx("div", {
		className: "space-y-1",
		children: rows.map((item) => {
			const isOpen = expanded === item.id;
			const Chevron = isOpen ? ChevronDown : ChevronRight;
			return /* @__PURE__ */ jsxs("div", {
				className: "border border-border rounded-md overflow-hidden",
				children: [/* @__PURE__ */ jsxs(Clickable, {
					className: "flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-bg-hover transition-colors",
					"aria-expanded": isOpen,
					onClick: () => setExpanded(isOpen ? null : item.id),
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "text-[13px] text-muted w-24 shrink-0 truncate",
							children: watchKindLabel(item.type)
						}),
						/* @__PURE__ */ jsx("span", {
							className: "text-[13px] text-text flex-1 truncate",
							children: item.label
						}),
						/* @__PURE__ */ jsx(Badge, {
							variant: statusTone(item.status),
							children: watchStatusLabel(item.status)
						}),
						/* @__PURE__ */ jsx("button", {
							title: i18nT(item.cancelled ? "apps.mochi.watchPanel.reopen" : "apps.mochi.mochiPage.stop_watching"),
							"aria-label": i18nT(item.cancelled ? "apps.mochi.watchPanel.reopen" : "apps.mochi.mochiPage.stop_watching"),
							className: "opacity-50 hover:opacity-100 shrink-0",
							onClick: (e) => {
								e.stopPropagation();
								if (item.cancelled) onReopen(item.id);
								else onCancel(item.id);
							},
							children: item.cancelled ? /* @__PURE__ */ jsx(RotateCcw, { className: "w-4 h-4" }) : /* @__PURE__ */ jsx(XCircle, { className: "w-4 h-4" })
						}),
						/* @__PURE__ */ jsx(Chevron, { className: "w-3.5 h-3.5 text-muted shrink-0" })
					]
				}), isOpen && /* @__PURE__ */ jsxs("div", {
					className: "px-3 pb-3 pt-1 border-t border-border bg-bg-elevated/50 space-y-1.5 text-[13px]",
					children: [
						item.notes && /* @__PURE__ */ jsxs("div", { children: [
							/* @__PURE__ */ jsxs("span", {
								className: "text-muted",
								children: [i18nT("apps.mochi.mochiPage.notes"), ":"]
							}),
							" ",
							/* @__PURE__ */ jsx("span", {
								className: "text-text",
								children: item.notes
							})
						] }),
						item.trigger && /* @__PURE__ */ jsxs("div", { children: [
							/* @__PURE__ */ jsxs("span", {
								className: "text-muted",
								children: [i18nT("apps.mochi.mochiPage.trigger"), ":"]
							}),
							" ",
							/* @__PURE__ */ jsx("span", {
								className: "text-text",
								children: item.trigger
							})
						] }),
						/* @__PURE__ */ jsxs("div", {
							className: "flex gap-4 text-muted",
							children: [
								item.created && /* @__PURE__ */ jsxs("span", { children: [
									i18nT("apps.mochi.mochiPage.created"),
									" ",
									item.created
								] }),
								item.checks && /* @__PURE__ */ jsx("span", { children: item.checks }),
								item.nextCheck && /* @__PURE__ */ jsx("span", { children: i18nT("apps.mochi.mochiPage.next_check", { when: item.nextCheck }) })
							]
						})
					]
				})]
			}, item.id);
		})
	});
}
function AddWatchForm({ existingKinds, onAdd, failed }) {
	const [label, setLabel] = useState("");
	const [kind, setKind] = useState("url");
	const [target, setTarget] = useState("");
	const [newKind, setNewKind] = useState("");
	const creating = kind === NEW_KIND;
	const kinds = Array.from(/* @__PURE__ */ new Set([
		"url",
		"custom",
		...existingKinds
	]));
	return /* @__PURE__ */ jsxs("form", {
		className: "flex gap-2 items-end flex-wrap",
		onSubmit: (e) => {
			e.preventDefault();
			const finalKind = creating ? newKind.trim().toLowerCase() : kind;
			if (!label.trim() || !target.trim() || !finalKind) return;
			onAdd(label.trim(), finalKind, target.trim(), () => {
				setLabel("");
				setTarget("");
				setNewKind("");
			});
			if (creating && finalKind) setKind(finalKind);
		},
		children: [
			/* @__PURE__ */ jsxs("label", {
				className: "flex flex-col gap-1",
				children: [/* @__PURE__ */ jsx("span", {
					className: "text-[10px] text-muted",
					children: i18nT("apps.mochi.mochiPage.field_name")
				}), /* @__PURE__ */ jsx("input", {
					value: label,
					onChange: (e) => setLabel(e.target.value),
					"aria-label": i18nT("apps.mochi.mochiPage.field_name"),
					placeholder: i18nT("apps.mochi.mochiPage.what_to_call_it"),
					className: "rounded-md border border-border bg-transparent px-2 py-1.5 text-sm w-32"
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "flex flex-col gap-1",
				children: [/* @__PURE__ */ jsx("span", {
					className: "text-[10px] text-muted",
					children: i18nT("apps.mochi.mochiPage.field_category")
				}), /* @__PURE__ */ jsx(Select, {
					options: categoryOptions(kinds, kind),
					optionLabels: categoryOptions(kinds, kind).map((k) => k === NEW_KIND ? i18nT("apps.mochi.mochiPage.new_category") : watchKindLabel(k)),
					value: kind,
					onChange: setKind,
					"aria-label": i18nT("apps.mochi.mochiPage.field_category")
				})]
			}),
			creating && /* @__PURE__ */ jsxs("label", {
				className: "flex flex-col gap-1",
				children: [/* @__PURE__ */ jsx("span", {
					className: "text-[10px] text-muted",
					children: i18nT("apps.mochi.mochiPage.category_name")
				}), /* @__PURE__ */ jsx("input", {
					value: newKind,
					onChange: (e) => setNewKind(e.target.value),
					"aria-label": i18nT("apps.mochi.mochiPage.category_name"),
					placeholder: i18nT("apps.mochi.mochiPage.category_name"),
					autoFocus: true,
					className: "rounded-md border border-border bg-transparent px-2 py-1.5 text-sm w-28"
				})]
			}),
			/* @__PURE__ */ jsxs("label", {
				className: "flex flex-col gap-1 flex-1 min-w-32",
				children: [/* @__PURE__ */ jsx("span", {
					className: "text-[10px] text-muted",
					children: i18nT("apps.mochi.mochiPage.field_target")
				}), /* @__PURE__ */ jsx("input", {
					value: target,
					onChange: (e) => setTarget(e.target.value),
					"aria-label": i18nT("apps.mochi.mochiPage.field_target"),
					placeholder: i18nT("apps.mochi.mochiPage.url_or_what_to_watch"),
					className: "w-full rounded-md border border-border bg-transparent px-2 py-1.5 text-sm"
				})]
			}),
			/* @__PURE__ */ jsxs(Btn, {
				primary: true,
				type: "submit",
				children: [
					/* @__PURE__ */ jsx(Plus, { className: "w-3.5 h-3.5 lucide-inline" }),
					" ",
					i18nT("apps.mochi.mochiPage.watch")
				]
			}),
			failed && /* @__PURE__ */ jsx(ErrorNotice, {
				className: "w-full",
				message: i18nT("apps.mochi.mochiPage.add_failed")
			})
		]
	});
}
/** The "New category…" choice of the category picker (see AddWatchForm). */
var NEW_KIND = "__new__";
/** The picker's choices: the seed and stored kinds, the chosen one if the list lacks it, then "New category…". */
function categoryOptions(kinds, chosen) {
	const extra = chosen && chosen !== NEW_KIND && !kinds.includes(chosen) ? [chosen] : [];
	return [
		...kinds,
		...extra,
		NEW_KIND
	];
}
/**
* Build the memory rows.
*
* The arithmetic comes from `panel/statsFormatters` — the very module the panel's
* MemoriesView uses — so the two surfaces cannot drift on what "6 days together"
* means. Only the icon and layout are dashboard-flavoured. (MemoriesView itself
* is not reusable here: it fetches over the panel bridge and is styled inline for
* the frameless window.)
*/
function memoryRows(s, petName) {
	const rows = [];
	const totalMsgs = s.messages.sent + s.messages.received;
	if (shouldShowStat(s.companionSeconds)) {
		const streak = s.streak > 1 ? ` ${i18nT("apps.mochi.stats.streak", { streak: s.streak })}` : "";
		rows.push([/* @__PURE__ */ jsx(Clock, { className: "w-4 h-4" }), `${i18nT("apps.mochi.stats.companion_days", { time: formatCompanionTime(s.companionSeconds) })}${streak}`]);
	}
	if (shouldShowStat(totalMsgs)) rows.push([/* @__PURE__ */ jsx(MessageSquare, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.messages", {
		total: fmtNumber(totalMsgs),
		sent: fmtNumber(s.messages.sent),
		received: fmtNumber(s.messages.received),
		name: petName
	})]);
	if (shouldShowStat(s.walkSteps)) rows.push([/* @__PURE__ */ jsx(Footprints, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.walks", {
		count: s.walkSteps,
		n: fmtNumber(s.walkSteps)
	})]);
	if (shouldShowStat(s.screenshots)) rows.push([/* @__PURE__ */ jsx(Camera, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.screenshots", {
		count: s.screenshots,
		n: fmtNumber(s.screenshots)
	})]);
	if (shouldShowStat(s.peeks)) rows.push([/* @__PURE__ */ jsx(Eye, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.peeks", {
		count: s.peeks,
		n: fmtNumber(s.peeks)
	})]);
	if (shouldShowStat(s.drags)) rows.push([/* @__PURE__ */ jsx(MousePointer2, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.drags", {
		count: s.drags,
		n: fmtNumber(s.drags)
	})]);
	if (shouldShowStat(s.thinkingSeconds)) rows.push([/* @__PURE__ */ jsx(Brain, { className: "w-4 h-4" }), formatThinkingTime(s.thinkingSeconds)]);
	if (s.latestActiveTime) rows.push([/* @__PURE__ */ jsx(Moon, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.latest_time", { time: s.latestActiveTime })]);
	if (s.earliestActiveTime) rows.push([/* @__PURE__ */ jsx(Sun, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.earliest_time", { time: s.earliestActiveTime })]);
	if (s.busiestDay && s.busiestDay.messages > 0) rows.push([/* @__PURE__ */ jsx(Flame, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.busiest_day", {
		date: formatDate(s.busiestDay.date),
		count: s.busiestDay.messages,
		n: fmtNumber(s.busiestDay.messages)
	})]);
	if (shouldShowStat(s.longestChat)) rows.push([/* @__PURE__ */ jsx(MessagesSquare, { className: "w-4 h-4" }), i18nT("apps.mochi.stats.longest_chat", {
		count: s.longestChat,
		n: fmtNumber(s.longestChat)
	})]);
	return rows;
}
function MemoriesCard() {
	const { data } = useQuery({
		queryKey: ["mochi", "stats"],
		queryFn: getStats,
		refetchInterval: 6e4
	});
	const { data: settings } = useQuery({
		queryKey: ["mochi", "settings"],
		queryFn: getSettings
	});
	const petName = settings?.petName || "Mochi";
	if (!data) return /* @__PURE__ */ jsx(EmptyState, {
		icon: /* @__PURE__ */ jsx(Brain, { className: "w-5 h-5" }),
		title: i18nT("apps.mochi.mochiPage.no_memories_yet"),
		subtitle: i18nT("apps.mochi.mochiPage.spend_time_with_mochi_to_build_memories")
	});
	const rows = memoryRows(data, petName);
	const topMoods = getTopMoods(data.moods, 3);
	return /* @__PURE__ */ jsxs("div", {
		className: "space-y-1",
		children: [rows.map(([icon, text], i) => /* @__PURE__ */ jsxs("div", {
			className: "flex items-center gap-2.5 px-1 py-1 rounded-md text-[13px]",
			children: [/* @__PURE__ */ jsx("span", {
				className: "shrink-0 text-muted",
				children: icon
			}), /* @__PURE__ */ jsx("span", {
				className: "text-text",
				children: text
			})]
		}, i)), topMoods.length > 0 && /* @__PURE__ */ jsxs("div", {
			className: "flex items-center gap-2.5 px-1 py-1 text-[13px]",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "shrink-0 text-muted",
					children: /* @__PURE__ */ jsx(Smile, { className: "w-4 h-4" })
				}),
				/* @__PURE__ */ jsxs("span", {
					className: "text-text shrink-0",
					children: [i18nT("apps.mochi.mochiPage.top_moods"), ":"]
				}),
				/* @__PURE__ */ jsx("div", {
					className: "flex gap-1.5 flex-wrap",
					children: topMoods.map((m) => /* @__PURE__ */ jsxs("span", {
						className: "px-2 py-[1px] rounded-full text-[11px] font-medium bg-bg-elevated border border-border text-text",
						children: [
							moodLabel(m.mood),
							" ",
							fmtPercent(m.percent / 100)
						]
					}, m.mood))
				})
			]
		})]
	});
}
function PinnedCard() {
	const qc = useQueryClient();
	const invalidate = () => qc.invalidateQueries({ queryKey: ["mochi", "pinned"] });
	const { data } = useQuery({
		queryKey: ["mochi", "pinned"],
		queryFn: getPinned,
		refetchInterval: POLL_LIVE_MS
	});
	const unpinMut = useMutation({
		mutationFn: unpinFile,
		onSuccess: invalidate
	});
	const seenMut = useMutation({
		mutationFn: markPinnedSeen,
		onSuccess: invalidate
	});
	const pins = data?.pins ?? [];
	const pinErrors = /* @__PURE__ */ jsxs(Fragment$1, { children: [unpinMut.isError ? /* @__PURE__ */ jsx(ErrorNotice, {
		className: "mb-2",
		message: unpinMut.error.message
	}) : null, seenMut.isError ? /* @__PURE__ */ jsx(ErrorNotice, {
		className: "mb-2",
		message: seenMut.error.message
	}) : null] });
	if (pins.length === 0) return /* @__PURE__ */ jsxs(Fragment$1, { children: [pinErrors, /* @__PURE__ */ jsx(EmptyState, {
		icon: /* @__PURE__ */ jsx(Pin, { className: "w-5 h-5" }),
		title: i18nT("apps.mochi.mochiPage.no_pinned_files"),
		subtitle: i18nT("apps.mochi.mochiPage.mochi_pins_files_here_when_you_ask_it_to_watch_o")
	})] });
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [pinErrors, /* @__PURE__ */ jsx("ul", {
		className: "space-y-2",
		children: pins.map((pin) => /* @__PURE__ */ jsxs("li", {
			className: "flex items-center justify-between rounded-md border border-border px-3 py-2",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "min-w-0",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "text-[13px] text-text truncate",
					children: [pin.label, pin.updatedAt !== void 0 && /* @__PURE__ */ jsx("span", {
						className: "ml-2 text-[11px] rounded bg-accent-subtle text-accent px-1.5 py-[1px]",
						children: i18nT("apps.mochi.mochiPage.changed")
					})]
				}), /* @__PURE__ */ jsx("div", {
					className: "text-[12px] text-muted truncate",
					children: pin.path
				})]
			}), /* @__PURE__ */ jsxs("div", {
				className: "flex gap-2 shrink-0 ml-3 items-center",
				children: [pin.updatedAt !== void 0 && /* @__PURE__ */ jsx("button", {
					onClick: () => seenMut.mutate(pin.path),
					className: "text-[12px] text-muted hover:text-text",
					children: i18nT("apps.mochi.mochiPage.mark_seen")
				}), /* @__PURE__ */ jsx("button", {
					onClick: () => unpinMut.mutate(pin.path),
					title: i18nT("apps.mochi.pinned.unpin"),
					"aria-label": i18nT("apps.mochi.pinned.unpin"),
					className: "opacity-50 hover:opacity-100",
					children: /* @__PURE__ */ jsx(XCircle, { className: "w-4 h-4" })
				})]
			})]
		}, pin.path))
	})] });
}
// src/entries/index.tsx
/**
* The dashboard page (`ui.entry`): Mochi's status, watch list, plan, memories
* and pinned files, the built-in's `/mochi` page.
*/
function MochiRoot() {
	setTransport(useAppApi());
	useLanguageGeneration();
	return /* @__PURE__ */ jsx(MochiPage, {});
}
export { MochiRoot as default };
