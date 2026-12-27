import { d as desktopBridge, n as WindowRoot, p as onCloseRequest, u as announceChange } from "./chunks/WindowRoot-BDURuYOv.mjs";
import { A as updateSettings, M as appFetch, T as getStats, g as getMcpServers, h as getBgUsage, l as i18nT, w as getSettings, y as getModels } from "./chunks/builtinPacks-BQiUOSnO.mjs";
import { t as PanelErrorBoundary } from "./chunks/PanelErrorBoundary-DNmhcTkG.mjs";
import { r as fmtPercent } from "./chunks/format-BYxk-9J5.mjs";
import { n as moodLabel } from "./chunks/i18nKeys-BQxzIWk7.mjs";
import { a as formatDate, c as shouldShowStat, i as formatCompanionTime, n as MODIFIER_GLYPHS, o as formatThinkingTime, s as getTopMoods, t as ELECTRON_MAP } from "./chunks/config-DaaxiCmz.mjs";
import { t as IS_MAC } from "./chunks/shortcut-lD9bXeqF.mjs";
import { fmtNumber } from "@kirocrew/app-sdk";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell, BookOpen, Bot, Brain, Camera, Cat, ChevronDown, ChevronRight, Clock, EyeOff, Flame, Info, Keyboard, MessageCircle, MonitorSmartphone, Moon, MousePointer, Palette, PawPrint, Plug, Plus, Settings, Smile, Sun, X, Zap } from "lucide-react";
import { ErrorNotice } from "@kirocrew/app-sdk/ui";
import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";
// src/settings/settingsApi.ts
/**
* What the Settings window asks for beside the app's plain routes: a save of only
* what changed, a tool discovery, and the desktop app's shortcuts and Crews.
*/
/** The settings this window has a control for. It never writes another one. */
var EDITED = [
	"petName",
	"language",
	"mode",
	"silentSubagents",
	"chatAlwaysOnTop",
	"activityTier",
	"bgModel",
	"extraMcpServers"
];
/** The edited settings that differ, so a save leaves what another window changed. */
function changedSettings(from, to) {
	return Object.fromEntries(EDITED.filter((key) => JSON.stringify(from[key]) !== JSON.stringify(to[key])).map((key) => [key, to[key]]));
}
async function saveSettings(patch) {
	await updateSettings(patch);
	announceChange("settings");
}
/** Start one MCP server and list its tools. A failure is a code, never the server's text. */
async function discoverMcpTools(name) {
	try {
		const res = await appFetch(`/api/apps/mochi/mcp-tools/${encodeURIComponent(name)}`, { method: "POST" });
		const body = await res.json().catch(() => ({}));
		if (!res.ok) return {
			tools: [],
			fromCache: false,
			errorCode: body.code || "http_error"
		};
		const tools = body.tools ?? [];
		const fromCache = body.cached === true;
		if (body.status === "needs_auth") return {
			tools,
			fromCache,
			status: "needs_auth"
		};
		if (body.status && body.status !== "ok") return {
			tools,
			fromCache: false,
			errorCode: "probe_failed"
		};
		return {
			tools,
			fromCache
		};
	} catch {
		return {
			tools: [],
			fromCache: false,
			errorCode: "network"
		};
	}
}
/** Mochi's shortcuts on this computer; `null` when this desktop app cannot say. */
async function listShortcuts() {
	return await desktopBridge()?.shortcuts?.() ?? null;
}
/** Bind a shortcut to the keys just pressed. */
async function bindShortcut(id, accelerator) {
	const answer = await desktopBridge()?.setShortcut?.(id, accelerator);
	if (answer?.ok) return {
		result: "ok",
		shortcuts: answer.shortcuts
	};
	return {
		result: answer?.reason === "in-use" || answer?.reason === "unavailable" ? "taken" : "invalid",
		shortcuts: answer?.shortcuts
	};
}
/** Whether this desktop app lets the person choose a Crew at all. */
function canChooseCrew() {
	const bridge = desktopBridge();
	return bridge?.listGateways !== void 0 && bridge.chooseGateway !== void 0;
}
/** The person's Crews; `null` when they could not be read. */
async function listCrews() {
	return await desktopBridge()?.listGateways?.() ?? null;
}
/**
* Show the Mochi of Crew *id*. `waiting`: the choice is kept, and that Crew has not
* answered yet. `failed`: nothing was kept. When the windows move, the desktop app
* closes this one, so the call may never answer.
*/
async function chooseCrew(id) {
	const answer = await desktopBridge()?.chooseGateway?.(id);
	if (answer?.ok) return "moved";
	return answer?.chosen === id ? "waiting" : "failed";
}
// src/settings/CrewsList.tsx
/** Which Crew's Mochi the pet on this computer shows. */
var THIS_COMPUTER = "self";
/** A Crew that connects, or one where Mochi is turned on, shows without reopening the window. */
var REFRESH_MS = 5e3;
/** Only a connected Crew can be picked; the chosen one stays listed when it went away. */
function visibleCrews(crews, current) {
	return crews.filter((crew) => crew.connected || crew.id === current);
}
function stateText(crew) {
	if (crew.appEnabled === false) return i18nT("apps.mochi.instances.mochi_off");
	if (crew.connected) return "";
	if (crew.state === "connecting") return i18nT("apps.mochi.instances.connecting");
	if (crew.state === "error") return i18nT("apps.mochi.instances.errored");
	return i18nT("apps.mochi.instances.not_connected");
}
function Row({ label, sub, selected, disabled, onPick }) {
	return /* @__PURE__ */ jsxs("div", {
		role: "button",
		tabIndex: disabled ? -1 : 0,
		"aria-pressed": selected,
		"aria-disabled": disabled || void 0,
		onClick: disabled ? void 0 : onPick,
		onKeyDown: (e) => {
			if (!disabled && (e.key === "Enter" || e.key === " ")) {
				e.preventDefault();
				onPick();
			}
		},
		style: {
			display: "flex",
			alignItems: "center",
			gap: 8,
			padding: "7px 8px",
			marginBottom: 4,
			borderRadius: 6,
			background: selected ? "var(--accent-glow)" : "var(--bg-input)",
			border: `1px solid ${selected ? "var(--accent)" : "transparent"}`,
			opacity: disabled && !selected ? .55 : 1,
			cursor: disabled ? "default" : "pointer"
		},
		children: [/* @__PURE__ */ jsxs("div", {
			style: {
				flex: 1,
				minWidth: 0
			},
			children: [/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 12,
					color: "var(--text)",
					overflow: "hidden",
					textOverflow: "ellipsis",
					whiteSpace: "nowrap"
				},
				children: label
			}), sub && /* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 10,
					color: "var(--text-muted)",
					marginTop: 2
				},
				children: sub
			})]
		}), selected && /* @__PURE__ */ jsx("span", {
			style: {
				fontSize: 10,
				color: "var(--accent)"
			},
			children: i18nT("apps.mochi.instances.current")
		})]
	});
}
/** *value* is empty until the current choice is known. */
function CrewsList({ value, onChange }) {
	const [view, setView] = useState(null);
	useEffect(() => {
		let alive = true;
		const load = async () => {
			const next = await listCrews();
			if (alive) setView(next ?? {
				state: "error",
				gateways: []
			});
		};
		load();
		const timer = setInterval(() => void load(), REFRESH_MS);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, []);
	const note = {
		fontSize: 11,
		color: "var(--text-muted)",
		lineHeight: 1.6
	};
	const small = {
		...note,
		fontSize: 10
	};
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [
		/* @__PURE__ */ jsx("div", {
			style: {
				...note,
				marginBottom: 8
			},
			children: i18nT("apps.mochi.instances.blurb")
		}),
		/* @__PURE__ */ jsx(Row, {
			label: i18nT("apps.mochi.instances.this_computer"),
			sub: "",
			selected: value === THIS_COMPUTER,
			disabled: false,
			onPick: () => onChange(THIS_COMPUTER)
		}),
		view === null && /* @__PURE__ */ jsx("div", {
			style: note,
			children: i18nT("apps.mochi.instances.loading")
		}),
		view?.state === "disabled" && /* @__PURE__ */ jsx("div", {
			style: note,
			children: i18nT("apps.mochi.instances.feature_off")
		}),
		view?.state === "error" && /* @__PURE__ */ jsx("div", {
			style: note,
			children: i18nT("apps.mochi.instances.list_failed")
		}),
		view?.state === "inactive" && /* @__PURE__ */ jsx("div", {
			style: {
				...note,
				color: "var(--danger)"
			},
			children: i18nT("apps.mochi.instances.needs_restart")
		}),
		view && visibleCrews(view.gateways, value).map((crew) => {
			const selected = value === crew.id;
			const usable = crew.connected && crew.appEnabled !== false;
			return /* @__PURE__ */ jsx(Row, {
				label: crew.name,
				sub: stateText(crew),
				selected,
				disabled: !usable && !selected,
				onPick: () => onChange(crew.id)
			}, crew.id);
		}),
		/* @__PURE__ */ jsx("div", {
			style: {
				...small,
				marginTop: 8
			},
			children: i18nT("apps.mochi.instances.switch_note")
		}),
		value !== "" && value !== "self" && /* @__PURE__ */ jsx("div", {
			style: {
				...small,
				marginTop: 6
			},
			children: i18nT("apps.mochi.instances.host_disable_note")
		})
	] });
}
// src/settings/fields.tsx
/** The controls the Settings window's sections are built from. */
var Section = ({ title, children }) => /* @__PURE__ */ jsxs("div", {
	style: { marginBottom: 16 },
	children: [/* @__PURE__ */ jsx("div", {
		style: {
			fontSize: 11,
			color: "var(--text-muted)",
			textTransform: "uppercase",
			letterSpacing: 1,
			marginBottom: 8
		},
		children: title
	}), children]
});
var inputStyle = {
	width: "100%",
	background: "var(--bg-input)",
	border: "1px solid var(--border)",
	borderRadius: 6,
	padding: "5px 8px",
	color: "var(--text)",
	fontSize: 12,
	outline: "none"
};
/** A caption and its description over the control it names. */
var Captioned = ({ label, desc, children }) => {
	const labelId = useId();
	return /* @__PURE__ */ jsxs("div", {
		style: { marginBottom: 8 },
		children: [
			/* @__PURE__ */ jsx("div", {
				id: labelId,
				style: {
					fontSize: 12,
					color: "var(--text)",
					marginBottom: 1
				},
				children: label
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 10,
					color: "var(--text-muted)",
					marginBottom: 3
				},
				children: desc
			}),
			children(labelId)
		]
	});
};
var Field = ({ label, desc, value, onChange }) => /* @__PURE__ */ jsx(Captioned, {
	label,
	desc,
	children: (labelId) => /* @__PURE__ */ jsx("input", {
		value,
		onChange: (e) => onChange(e.target.value),
		"aria-labelledby": labelId,
		style: inputStyle
	})
});
var SelectField = ({ label, desc, value, options, onChange }) => /* @__PURE__ */ jsx(Captioned, {
	label,
	desc,
	children: (labelId) => /* @__PURE__ */ jsx("select", {
		value,
		onChange: (e) => onChange(e.target.value),
		"aria-labelledby": labelId,
		style: inputStyle,
		children: options.map((o) => /* @__PURE__ */ jsx("option", {
			value: o.value,
			children: o.label
		}, o.value))
	})
});
var Toggle = ({ label, desc, value, onChange }) => {
	const labelId = useId();
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "flex",
			alignItems: "flex-start",
			justifyContent: "space-between",
			marginBottom: 8,
			gap: 12
		},
		children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", {
			id: labelId,
			style: { fontSize: 12 },
			children: label
		}), /* @__PURE__ */ jsx("div", {
			style: {
				fontSize: 10,
				color: "var(--text-muted)",
				marginTop: 1
			},
			children: desc
		})] }), /* @__PURE__ */ jsx("div", {
			role: "switch",
			"aria-checked": value,
			tabIndex: 0,
			"aria-labelledby": labelId,
			onClick: () => onChange(!value),
			onKeyDown: (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					onChange(!value);
				}
			},
			style: {
				width: 36,
				height: 20,
				borderRadius: 10,
				cursor: "pointer",
				flexShrink: 0,
				background: value ? "var(--accent)" : "var(--bg-input)",
				border: value ? "none" : "1px solid var(--border)",
				position: "relative",
				transition: "background 200ms"
			},
			children: /* @__PURE__ */ jsx("div", { style: {
				width: 16,
				height: 16,
				borderRadius: "50%",
				background: "white",
				position: "absolute",
				top: 2,
				left: value ? 18 : 2,
				transition: "left 200ms"
			} })
		})]
	});
};
var MiniToggle = ({ on, onChange, label }) => /* @__PURE__ */ jsxs("div", {
	role: "switch",
	"aria-checked": on,
	tabIndex: 0,
	onClick: () => onChange(!on),
	onKeyDown: (e) => {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			onChange(!on);
		}
	},
	style: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		cursor: "pointer"
	},
	children: [/* @__PURE__ */ jsx("div", {
		style: {
			width: 28,
			height: 16,
			borderRadius: 8,
			position: "relative",
			transition: "background 200ms",
			background: on ? "var(--accent)" : "var(--bg)",
			border: on ? "none" : "1px solid var(--border)"
		},
		children: /* @__PURE__ */ jsx("div", { style: {
			width: 12,
			height: 12,
			borderRadius: "50%",
			background: "white",
			position: "absolute",
			top: 2,
			left: on ? 14 : 2,
			transition: "left 200ms"
		} })
	}), /* @__PURE__ */ jsx("span", {
		style: {
			fontSize: 11,
			color: "var(--text)"
		},
		children: label
	})]
});
/** One choice out of a few, each with its description. */
function OptionList({ value, options, onChange }) {
	const id = useId();
	return /* @__PURE__ */ jsx("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			gap: 6
		},
		children: options.map((opt) => {
			const on = value === opt.value;
			return /* @__PURE__ */ jsxs("div", {
				role: "radio",
				"aria-checked": on,
				tabIndex: 0,
				"aria-labelledby": `${id}-${opt.value}`,
				"aria-describedby": `${id}-${opt.value}-desc`,
				onClick: () => onChange(opt.value),
				onKeyDown: (e) => {
					if (e.key === " " || e.key === "Enter") {
						e.preventDefault();
						onChange(opt.value);
					}
				},
				style: {
					display: "flex",
					alignItems: "flex-start",
					gap: 8,
					cursor: "pointer",
					padding: "6px 8px",
					borderRadius: 6,
					background: on ? "var(--accent-glow)" : "transparent",
					border: on ? "1px solid var(--accent)" : "1px solid transparent"
				},
				children: [/* @__PURE__ */ jsx("div", { style: {
					width: 14,
					height: 14,
					borderRadius: "50%",
					flexShrink: 0,
					marginTop: 1,
					border: on ? "4px solid var(--accent)" : "2px solid var(--border)",
					background: "var(--bg)"
				} }), /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsxs("div", {
					id: `${id}-${opt.value}`,
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						fontSize: 12,
						color: "var(--text)",
						fontWeight: on ? 600 : 400
					},
					children: [
						opt.Icon && /* @__PURE__ */ jsx(opt.Icon, { size: 13 }),
						" ",
						opt.label
					]
				}), /* @__PURE__ */ jsx("div", {
					id: `${id}-${opt.value}-desc`,
					style: {
						fontSize: 10,
						color: "var(--text-muted)"
					},
					children: opt.desc
				})] })]
			}, opt.value);
		})
	});
}
/** Why something did not happen, where the person is looking. */
var Alert = ({ children }) => /* @__PURE__ */ jsx("div", {
	role: "alert",
	style: {
		fontSize: 10,
		color: "var(--danger)",
		marginBottom: 6,
		lineHeight: 1.4
	},
	children
});
// src/settings/McpSection.tsx
/** Which of the person's MCP servers Mochi may use, and the tools each has. */
/** Mochi's own server and Kiro Crew's are always granted, so they cannot be removed. */
function isCore(name) {
	return name.startsWith("mochi:") || name === "kirocrew-cron" || name === "kirocrew-core";
}
var NEW_ENTRY = {
	agents: ["chat"],
	autoApprove: [],
	disabledTools: []
};
/** A stored server: a bare name, or an object that may lack a list. */
var toEntry = (e) => {
	if (typeof e === "string") return {
		name: e,
		...NEW_ENTRY
	};
	const { agents = NEW_ENTRY.agents, autoApprove = [], disabledTools = [] } = e;
	return {
		...e,
		agents,
		autoApprove,
		disabledTools
	};
};
/** Where in the dashboard MCP servers are set up, in the dashboard's own words. */
var mcpServersPlace = () => ({
	capabilities: i18nT("nav.agent_capabilities"),
	tab: i18nT("nav.mcp_servers")
});
function errorText(code) {
	switch (code) {
		case "server_disabled": return i18nT("apps.mochi.settingsPanel.mcp_error_disabled", mcpServersPlace());
		case "probe_in_progress": return i18nT("apps.mochi.settingsPanel.mcp_error_in_progress");
		case "server_not_found": return i18nT("apps.mochi.settingsPanel.mcp_error_not_found");
		case "probe_failed": return i18nT("apps.mochi.settingsPanel.mcp_error_probe_failed", mcpServersPlace());
		default: return i18nT("apps.mochi.settingsPanel.mcp_error_generic");
	}
}
function agentLabel(agents) {
	if (!agents.includes("bg")) return i18nT("apps.mochi.settingsPanel.mcp_agent_chat_only");
	return agents.includes("chat") ? i18nT("apps.mochi.settingsPanel.mcp_agent_chat_bg") : i18nT("apps.mochi.settingsPanel.mcp_agent_bg_only");
}
var ToolGroup = ({ label, tools, color, stale = false }) => tools.length === 0 ? null : /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsxs("div", {
	style: {
		fontSize: 10,
		color: "var(--text-muted)",
		marginBottom: 2
	},
	children: [
		label,
		" ",
		/* @__PURE__ */ jsxs("span", {
			style: { opacity: .6 },
			children: [
				"(",
				tools.length,
				")"
			]
		})
	]
}), /* @__PURE__ */ jsx("div", {
	style: {
		display: "flex",
		flexWrap: "wrap",
		gap: 3
	},
	children: tools.map((t) => /* @__PURE__ */ jsx("span", {
		style: {
			fontSize: 10,
			padding: "1px 6px",
			borderRadius: 3,
			background: stale ? "var(--bg)" : "var(--bg-input)",
			border: `1px solid ${stale ? "var(--border)" : color}`,
			color,
			opacity: stale ? .5 : 1,
			textDecoration: stale ? "line-through" : "none"
		},
		children: t
	}, t))
})] });
/** The chat and background tabs of one server, over the panel of the selected one. */
var AgentTabs = ({ name, children }) => {
	const [selected, setSelected] = useState("chat");
	const id = useId();
	const refs = useRef({});
	const onKeyDown = (e) => {
		const next = e.key === "Home" ? "chat" : e.key === "End" ? "bg" : e.key === "ArrowLeft" || e.key === "ArrowRight" ? selected === "chat" ? "bg" : "chat" : null;
		if (!next) return;
		e.preventDefault();
		setSelected(next);
		refs.current[next]?.focus();
	};
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
		role: "tablist",
		"aria-label": name,
		onKeyDown,
		className: "isolate flex w-fit max-w-full items-center rounded-lg border border-border bg-bg-elevated p-0.5",
		style: { marginBottom: 6 },
		children: ["chat", "bg"].map((tab) => {
			const on = selected === tab;
			return /* @__PURE__ */ jsx("button", {
				type: "button",
				role: "tab",
				id: `${id}-${tab}`,
				ref: (el) => {
					refs.current[tab] = el;
				},
				"aria-selected": on,
				"aria-controls": on ? `${id}-panel` : void 0,
				tabIndex: on ? 0 : -1,
				onClick: () => setSelected(tab),
				className: "focus-ring whitespace-nowrap",
				style: {
					fontSize: 10,
					padding: "3px 10px",
					cursor: "pointer",
					border: "1px solid var(--border)",
					background: on ? "var(--accent-glow)" : "var(--bg)",
					color: on ? "var(--accent)" : "var(--text-muted)",
					fontWeight: on ? 600 : 400,
					borderRadius: tab === "chat" ? "4px 0 0 4px" : "0 4px 4px 0",
					borderLeft: tab === "bg" ? "none" : void 0
				},
				children: tab === "chat" ? i18nT("apps.mochi.settingsPanel.mcp_tab_chat") : i18nT("apps.mochi.settingsPanel.mcp_tab_bg")
			}, tab);
		})
	}), /* @__PURE__ */ jsx("div", {
		role: "tabpanel",
		id: `${id}-panel`,
		"aria-labelledby": `${id}-${selected}`,
		children
	})] });
};
/** One granted server, opened: who may use it, and its tools. */
var ServerDetail = ({ entry, core, tools, refreshing, onRefresh, onAgents }) => {
	const names = tools?.tools.map((t) => t.name) ?? [];
	const listed = [...entry.autoApprove, ...entry.disabledTools];
	const setAgent = (agent, on) => onAgents(on ? [...entry.agents, agent] : entry.agents.filter((a) => a !== agent));
	const needsAuth = tools?.status === "needs_auth";
	return /* @__PURE__ */ jsxs("div", {
		style: { padding: "6px 0 2px 0" },
		children: [!core && /* @__PURE__ */ jsxs("div", {
			style: {
				display: "flex",
				gap: 16,
				marginBottom: 8
			},
			children: [/* @__PURE__ */ jsx(MiniToggle, {
				on: entry.agents.includes("chat"),
				onChange: (on) => setAgent("chat", on),
				label: i18nT("apps.mochi.settingsPanel.mcp_agent_chat")
			}), /* @__PURE__ */ jsx(MiniToggle, {
				on: entry.agents.includes("bg"),
				onChange: (on) => setAgent("bg", on),
				label: i18nT("apps.mochi.settingsPanel.mcp_agent_bg")
			})]
		}), /* @__PURE__ */ jsxs(AgentTabs, {
			name: entry.name,
			children: [
				/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						marginBottom: 4
					},
					children: [
						/* @__PURE__ */ jsx("button", {
							onClick: () => {
								if (!refreshing) onRefresh();
							},
							"aria-disabled": refreshing || void 0,
							"aria-busy": refreshing || void 0,
							style: {
								fontSize: 10,
								padding: "3px 8px",
								borderRadius: 4,
								cursor: refreshing ? "default" : "pointer",
								background: "var(--bg)",
								border: "1px solid var(--border)",
								color: "var(--text)",
								opacity: refreshing ? .5 : 1
							},
							children: refreshing ? i18nT("apps.mochi.settingsPanel.mcp_refreshing") : i18nT("apps.mochi.settingsPanel.mcp_refresh_tools")
						}),
						tools?.fromCache && /* @__PURE__ */ jsx("span", {
							style: {
								fontSize: 11,
								color: "var(--text-muted)"
							},
							children: i18nT("apps.mochi.settingsPanel.mcp_from_cache")
						}),
						/* @__PURE__ */ jsx("span", {
							role: "status",
							"aria-live": "polite",
							style: {
								fontSize: 11,
								color: "var(--text-muted)"
							},
							title: needsAuth ? i18nT("pages.connectionsPage.not_verified_help", { provider: entry.name }) : void 0,
							children: needsAuth ? i18nT("pages.overview.mcpTab.not_verified") : ""
						}),
						!needsAuth && tools?.errorCode && /* @__PURE__ */ jsx("span", {
							style: {
								display: "inline-flex",
								alignItems: "center",
								color: "var(--danger)",
								fontSize: 11
							},
							children: /* @__PURE__ */ jsx(ErrorNotice, {
								variant: "inline",
								message: errorText(tools.errorCode)
							})
						})
					]
				}),
				!tools && /* @__PURE__ */ jsx("div", {
					style: {
						fontSize: 10,
						color: "var(--text-muted)",
						marginTop: 4
					},
					children: i18nT("apps.mochi.settingsPanel.mcp_no_tools")
				}),
				tools && /* @__PURE__ */ jsxs("div", {
					style: {
						marginTop: 2,
						display: "flex",
						flexDirection: "column",
						gap: 4
					},
					children: [
						/* @__PURE__ */ jsx(ToolGroup, {
							label: i18nT("apps.mochi.settingsPanel.mcp_auto_approved"),
							color: "#22c55e",
							tools: names.filter((t) => entry.autoApprove.includes(t))
						}),
						/* @__PURE__ */ jsx(ToolGroup, {
							label: i18nT("apps.mochi.settingsPanel.mcp_disabled"),
							color: "var(--danger)",
							tools: names.filter((t) => entry.disabledTools.includes(t))
						}),
						/* @__PURE__ */ jsx(ToolGroup, {
							label: i18nT("apps.mochi.settingsPanel.mcp_needs_approval"),
							color: "var(--text-muted)",
							tools: names.filter((t) => !listed.includes(t))
						}),
						/* @__PURE__ */ jsx(ToolGroup, {
							label: i18nT("apps.mochi.settingsPanel.mcp_stale"),
							color: "var(--text-muted)",
							stale: true,
							tools: names.length > 0 ? listed.filter((t) => !names.includes(t)) : []
						})
					]
				})
			]
		})]
	});
};
var McpSection = ({ config, edit }) => {
	const [servers, setServers] = useState(null);
	const [expanded, setExpanded] = useState(null);
	const [tools, setTools] = useState({});
	const [refreshing, setRefreshing] = useState(null);
	/** What a removed server was set to, for when it is added again. */
	const removed = useRef({});
	useEffect(() => {
		let alive = true;
		getMcpServers().then((body) => {
			if (alive) setServers(body.servers.map((s) => s.name));
		}, () => {
			if (alive) setServers("failed");
		});
		return () => {
			alive = false;
		};
	}, []);
	if (servers === null || servers === "failed" || servers.length === 0) return /* @__PURE__ */ jsx(Section, {
		title: i18nT("apps.mochi.settingsPanel.mcp_title"),
		children: /* @__PURE__ */ jsx("div", {
			role: servers === "failed" ? "alert" : void 0,
			style: {
				fontSize: 10,
				color: servers === "failed" ? "var(--danger)" : "var(--text-muted)"
			},
			children: servers === null ? i18nT("apps.mochi.settingsPanel.mcp_loading") : servers === "failed" ? i18nT("apps.mochi.error.panel_title") : i18nT("apps.mochi.settingsPanel.mcp_empty", mcpServersPlace())
		})
	});
	const granted = config.extraMcpServers;
	const entryOf = (name) => granted.map(toEntry).find((e) => e.name === name);
	const without = (name) => granted.filter((e) => toEntry(e).name !== name);
	const enabled = servers.filter((name) => isCore(name) || entryOf(name));
	const available = servers.filter((name) => !enabled.includes(name));
	const add = (name) => edit({ extraMcpServers: [...without(name), removed.current[name] ?? {
		name,
		...NEW_ENTRY
	}] });
	const remove = (name) => {
		const entry = entryOf(name);
		if (entry) removed.current[name] = entry;
		edit({ extraMcpServers: without(name) });
	};
	const setAgents = (name, agents) => edit({ extraMcpServers: granted.map((e) => toEntry(e).name === name ? {
		...toEntry(e),
		agents
	} : e) });
	const refresh = async (name) => {
		setRefreshing(name);
		const result = await discoverMcpTools(name);
		setTools((prev) => {
			const before = prev[name];
			const next = result.errorCode && before ? {
				...before,
				errorCode: result.errorCode,
				status: void 0
			} : result;
			return {
				...prev,
				[name]: next
			};
		});
		setRefreshing(null);
	};
	const toggle = (name) => {
		const opening = expanded !== name;
		setExpanded(opening ? name : null);
		if (opening && !tools[name]) refresh(name);
	};
	return /* @__PURE__ */ jsxs(Section, {
		title: i18nT("apps.mochi.settingsPanel.mcp_title"),
		children: [/* @__PURE__ */ jsx("div", {
			style: {
				fontSize: 10,
				color: "var(--text-muted)",
				marginBottom: 6
			},
			children: i18nT("apps.mochi.settingsPanel.mcp_desc", { name: config.petName || "Mochi" })
		}), /* @__PURE__ */ jsxs("div", {
			style: {
				background: "var(--bg-input)",
				border: "1px solid var(--border)",
				borderRadius: 10,
				padding: "8px 10px",
				display: "flex",
				flexDirection: "column",
				gap: 4
			},
			children: [enabled.map((name) => {
				const entry = entryOf(name) ?? {
					name,
					...NEW_ENTRY
				};
				const open = expanded === name;
				return /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsxs("div", {
					style: {
						position: "relative",
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						padding: "4px 6px",
						borderRadius: 6
					},
					children: [/* @__PURE__ */ jsxs("button", {
						type: "button",
						"aria-expanded": open,
						onClick: () => toggle(name),
						style: {
							display: "flex",
							alignItems: "center",
							gap: 6,
							flex: 1,
							minWidth: 0,
							padding: 0,
							border: "none",
							borderRadius: 4,
							background: "none",
							color: "inherit",
							font: "inherit",
							textAlign: "left",
							cursor: "pointer"
						},
						children: [
							/* @__PURE__ */ jsx("span", { style: {
								width: 7,
								height: 7,
								borderRadius: "50%",
								background: "#22c55e",
								flexShrink: 0
							} }),
							/* @__PURE__ */ jsx("span", {
								style: {
									fontSize: 12,
									color: "var(--text)"
								},
								children: name
							}),
							isCore(name) && /* @__PURE__ */ jsx("span", {
								style: {
									fontSize: 10,
									color: "var(--text-muted)",
									fontStyle: "italic"
								},
								children: i18nT("apps.mochi.settingsPanel.core")
							}),
							/* @__PURE__ */ jsx("span", {
								style: {
									fontSize: 9,
									color: "var(--text-muted)"
								},
								children: agentLabel(entry.agents)
							}),
							/* @__PURE__ */ jsx("span", {
								"aria-hidden": "true",
								style: {
									position: "absolute",
									inset: 0,
									borderRadius: 6
								}
							})
						]
					}), /* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 4,
							position: "relative",
							pointerEvents: "none"
						},
						children: [!isCore(name) && /* @__PURE__ */ jsx("button", {
							type: "button",
							onClick: () => remove(name),
							"aria-label": i18nT("apps.mochi.settingsPanel.remove_server", { name }),
							style: {
								background: "none",
								border: "none",
								color: "var(--text-muted)",
								cursor: "pointer",
								fontSize: 11,
								padding: "2px 6px",
								borderRadius: 4,
								display: "inline-flex",
								alignItems: "center",
								pointerEvents: "auto"
							},
							children: /* @__PURE__ */ jsx(X, { size: 12 })
						}), /* @__PURE__ */ jsx("span", {
							style: {
								fontSize: 10,
								color: "var(--text-muted)"
							},
							children: open ? /* @__PURE__ */ jsx(ChevronDown, { size: 12 }) : /* @__PURE__ */ jsx(ChevronRight, { size: 12 })
						})]
					})]
				}), open && /* @__PURE__ */ jsx(ServerDetail, {
					entry,
					core: isCore(name),
					tools: tools[name],
					refreshing: refreshing === name,
					onRefresh: () => void refresh(name),
					onAgents: (agents) => setAgents(name, agents)
				})] }, name);
			}), available.length > 0 && /* @__PURE__ */ jsxs(Fragment$1, { children: [
				/* @__PURE__ */ jsx("div", { style: {
					height: 1,
					background: "var(--border)",
					margin: "4px 0"
				} }),
				/* @__PURE__ */ jsxs("div", {
					style: {
						fontSize: 10,
						color: "var(--text-muted)",
						padding: "2px 6px"
					},
					children: [i18nT("apps.mochi.settingsPanel.mcp_available"), ":"]
				}),
				available.map((name) => /* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						padding: "4px 6px",
						borderRadius: 6
					},
					children: [/* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 6
						},
						children: [/* @__PURE__ */ jsx("div", { style: {
							width: 7,
							height: 7,
							borderRadius: "50%",
							background: "var(--border)",
							flexShrink: 0
						} }), /* @__PURE__ */ jsx("span", {
							style: {
								fontSize: 12,
								color: "var(--text-muted)"
							},
							children: name
						})]
					}), /* @__PURE__ */ jsxs("button", {
						onClick: () => add(name),
						style: {
							background: "var(--accent-glow)",
							border: "1px solid var(--accent)",
							color: "var(--accent)",
							cursor: "pointer",
							fontSize: 10,
							padding: "2px 8px",
							borderRadius: 4,
							fontWeight: 600
						},
						children: [/* @__PURE__ */ jsx(Plus, {
							size: 10,
							style: {
								display: "inline",
								verticalAlign: "-1px",
								marginRight: 2
							}
						}), i18nT("apps.mochi.settingsPanel.mcp_add")]
					})]
				}, name))
			] })]
		})]
	});
};
// src/settings/MemoriesSection.tsx
var MOOD_COLORS = {
	happy: "#f0abfc",
	curious: "#93c5fd",
	sleepy: "#c4b5fd",
	busy: "#fbbf24",
	scared: "#fca5a5",
	neutral: "#a1a1aa"
};
function moodColor(mood) {
	return MOOD_COLORS[mood] ?? "var(--accent)";
}
var MemoriesSection = ({ stats, petName }) => {
	if (!stats) return null;
	const totalMessages = stats.messages.sent + stats.messages.received;
	const topMoods = getTopMoods(stats.moods, Infinity);
	const rows = [];
	if (shouldShowStat(stats.companionSeconds)) {
		let text = i18nT("apps.mochi.stats.companion_days", { time: formatCompanionTime(stats.companionSeconds) });
		if (shouldShowStat(stats.streak)) text += " " + i18nT("apps.mochi.stats.streak", { streak: fmtNumber(stats.streak) });
		rows.push({
			Icon: Clock,
			text
		});
	}
	if (shouldShowStat(totalMessages)) rows.push({
		Icon: MessageCircle,
		text: i18nT("apps.mochi.stats.messages", {
			total: fmtNumber(totalMessages),
			sent: fmtNumber(stats.messages.sent),
			received: fmtNumber(stats.messages.received),
			name: petName
		})
	});
	if (shouldShowStat(stats.walkSteps)) rows.push({
		Icon: PawPrint,
		text: i18nT("apps.mochi.stats.walks", {
			count: stats.walkSteps,
			n: fmtNumber(stats.walkSteps)
		})
	});
	if (shouldShowStat(stats.screenshots)) rows.push({
		Icon: Camera,
		text: i18nT("apps.mochi.stats.screenshots", {
			count: stats.screenshots,
			n: fmtNumber(stats.screenshots)
		})
	});
	if (shouldShowStat(stats.peeks)) rows.push({
		Icon: EyeOff,
		text: i18nT("apps.mochi.stats.peeks", {
			count: stats.peeks,
			n: fmtNumber(stats.peeks)
		})
	});
	if (shouldShowStat(stats.drags)) rows.push({
		Icon: MousePointer,
		text: i18nT("apps.mochi.stats.drags", {
			count: stats.drags,
			n: fmtNumber(stats.drags)
		})
	});
	if (shouldShowStat(stats.thinkingSeconds)) rows.push({
		Icon: Brain,
		text: formatThinkingTime(stats.thinkingSeconds)
	});
	if (shouldShowStat(stats.latestActiveTime)) rows.push({
		Icon: Moon,
		text: i18nT("apps.mochi.stats.latest_time", { time: stats.latestActiveTime })
	});
	if (shouldShowStat(stats.earliestActiveTime)) rows.push({
		Icon: Sun,
		text: i18nT("apps.mochi.stats.earliest_time", { time: stats.earliestActiveTime })
	});
	if (shouldShowStat(stats.busiestDay.messages)) rows.push({
		Icon: Flame,
		text: i18nT("apps.mochi.stats.busiest_day", {
			date: formatDate(stats.busiestDay.date),
			count: stats.busiestDay.messages,
			n: fmtNumber(stats.busiestDay.messages)
		})
	});
	if (shouldShowStat(stats.longestChat)) rows.push({
		Icon: MessageCircle,
		text: i18nT("apps.mochi.stats.longest_chat", {
			count: stats.longestChat,
			n: fmtNumber(stats.longestChat)
		})
	});
	const isFirstUse = rows.length <= 1 && topMoods.length === 0;
	if (rows.length === 0 && topMoods.length === 0) return null;
	return /* @__PURE__ */ jsx(Section, {
		title: /* @__PURE__ */ jsxs("span", {
			style: {
				display: "inline-flex",
				alignItems: "center",
				gap: 6
			},
			children: [
				/* @__PURE__ */ jsx(BookOpen, { size: 13 }),
				" ",
				i18nT("apps.mochi.stats.title")
			]
		}),
		children: /* @__PURE__ */ jsxs("div", {
			style: {
				background: "var(--bg-input)",
				border: "1px solid var(--border)",
				borderRadius: 10,
				padding: "10px 12px",
				display: "flex",
				flexDirection: "column",
				gap: 6
			},
			children: [
				rows.map((row, i) => /* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8,
						padding: "3px 4px",
						borderRadius: 6,
						transition: "background 150ms"
					},
					children: [/* @__PURE__ */ jsx("span", {
						style: {
							flexShrink: 0,
							width: 20,
							display: "flex",
							justifyContent: "center",
							color: "var(--text-muted)"
						},
						children: /* @__PURE__ */ jsx(row.Icon, { size: 13 })
					}), /* @__PURE__ */ jsx("span", {
						style: {
							fontSize: 12,
							color: "var(--text)",
							lineHeight: 1.4
						},
						children: row.text
					})]
				}, i)),
				topMoods.length > 0 && /* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8,
						padding: "3px 4px",
						borderRadius: 6
					},
					children: [
						/* @__PURE__ */ jsx("span", {
							style: {
								flexShrink: 0,
								width: 20,
								display: "flex",
								justifyContent: "center",
								color: "var(--text-muted)"
							},
							children: /* @__PURE__ */ jsx(Smile, { size: 13 })
						}),
						/* @__PURE__ */ jsxs("span", {
							style: {
								fontSize: 12,
								color: "var(--text)",
								marginRight: 4,
								flexShrink: 0,
								whiteSpace: "nowrap"
							},
							children: [i18nT("apps.mochi.stats.mood_top"), ":"]
						}),
						/* @__PURE__ */ jsx("div", {
							style: {
								display: "flex",
								gap: 4,
								flexWrap: "wrap"
							},
							children: topMoods.map((m) => {
								const label = moodLabel(m.mood);
								return /* @__PURE__ */ jsxs("span", {
									style: {
										display: "inline-flex",
										alignItems: "center",
										gap: 3,
										padding: "1px 8px",
										borderRadius: 10,
										fontSize: 11,
										fontWeight: 500,
										background: `${moodColor(m.mood)}22`,
										border: `1px solid ${moodColor(m.mood)}44`,
										color: "var(--text)"
									},
									children: [
										label,
										" ",
										fmtPercent(m.percent / 100)
									]
								}, m.mood);
							})
						})
					]
				}),
				isFirstUse && /* @__PURE__ */ jsx("div", {
					style: {
						padding: "4px 8px",
						fontSize: 11,
						color: "var(--text-muted)",
						fontStyle: "italic",
						textAlign: "center"
					},
					children: i18nT("apps.mochi.stats.first_use", { name: petName })
				})
			]
		})
	});
};
// src/settings/ShortcutsSection.tsx
/**
* Mochi's shortcuts on this computer. The desktop app takes a chord only right
* after the person pressed it, so one is bound when it is recorded, not on Save.
*/
var MODIFIER_KEYS = {
	Meta: IS_MAC ? "⌘" : "Win",
	Control: "Ctrl",
	Alt: "Alt",
	Shift: "Shift"
};
/** A pressed key as the desktop app names it, whatever Shift or Option turned it into. */
function keyName(e) {
	if (MODIFIER_KEYS[e.key]) return MODIFIER_KEYS[e.key];
	if (/^[A-Za-z0-9]$/.test(e.key)) return e.key.toUpperCase();
	if (e.key === " ") return "Space";
	const position = /^(?:Key([A-Z])|Digit([0-9])|Arrow(\w+))$/.exec(e.code ?? "");
	return position?.[1] ?? position?.[2] ?? position?.[3] ?? e.key;
}
/** `CommandOrControl` is ⌘ on macOS, so Ctrl there needs its own name. */
function accelerator(modifiers, key) {
	return [...MODIFIER_GLYPHS.filter((k) => modifiers.includes(k)).map((k) => IS_MAC && k === "Ctrl" ? "Control" : ELECTRON_MAP[k]), key].join("+");
}
function displayAccelerator(value) {
	return value.replace(/CommandOrControl/g, IS_MAC ? "⌘" : "Ctrl").replace(/Command/g, "⌘").replace(/Control/g, "Ctrl").replace(/Super|Meta/g, IS_MAC ? "⌘" : "Win").replace(/Option/g, "Alt").split("+");
}
var ShortcutField = ({ label, desc, value, invalid, onRecord }) => {
	const [listening, setListening] = useState(false);
	const [keys, setKeys] = useState([]);
	const [error, setError] = useState("");
	const pressed = useRef(/* @__PURE__ */ new Set());
	const reset = (next, message = "") => {
		pressed.current.clear();
		setKeys([]);
		setListening(next);
		setError(message);
	};
	useEffect(() => {
		if (!listening) return;
		const onDown = (e) => {
			e.preventDefault();
			e.stopPropagation();
			setError("");
			if (pressed.current.size >= 3) return;
			pressed.current.add(keyName(e));
			setKeys([...pressed.current]);
		};
		const onUp = () => {
			const modifiers = [...pressed.current].filter((k) => MODIFIER_GLYPHS.includes(k));
			const rest = [...pressed.current].filter((k) => !MODIFIER_GLYPHS.includes(k));
			if (modifiers.length > 0 && rest.length === 1) {
				reset(false);
				onRecord(accelerator(modifiers, rest[0]));
			} else if (pressed.current.size > 0) reset(true, rest.length === 0 ? i18nT("apps.mochi.settingsPanel.shortcut_need_key") : rest.length > 1 ? i18nT("apps.mochi.settingsPanel.shortcut_one_key") : i18nT("apps.mochi.settingsPanel.shortcut_invalid"));
		};
		window.addEventListener("keydown", onDown, true);
		window.addEventListener("keyup", onUp, true);
		return () => {
			window.removeEventListener("keydown", onDown, true);
			window.removeEventListener("keyup", onUp, true);
		};
	}, [listening, onRecord]);
	const shown = error || (invalid && !listening ? i18nT("apps.mochi.settingsPanel.shortcut_invalid") : "");
	return /* @__PURE__ */ jsxs("div", {
		style: { marginBottom: 8 },
		children: [
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 12,
					color: "var(--text)",
					marginBottom: 1
				},
				children: label
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 10,
					color: "var(--text-muted)",
					marginBottom: 3
				},
				children: desc
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 6,
					alignItems: "center"
				},
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 4,
						flex: 1
					},
					children: [(listening && keys.length > 0 ? keys : displayAccelerator(value)).map((k, i) => /* @__PURE__ */ jsx("span", {
						style: {
							padding: "3px 8px",
							borderRadius: 4,
							fontSize: 11,
							fontWeight: 600,
							background: listening ? "var(--accent-glow)" : "var(--bg-input)",
							border: `1px solid ${listening ? "var(--accent)" : "var(--border)"}`,
							color: "var(--text)",
							minWidth: 28,
							textAlign: "center"
						},
						children: k
					}, i)), listening && keys.length === 0 && /* @__PURE__ */ jsx("span", {
						style: {
							fontSize: 11,
							color: "var(--text-muted)",
							fontStyle: "italic"
						},
						children: i18nT("apps.mochi.settingsPanel.press_keys")
					})]
				}), /* @__PURE__ */ jsx("button", {
					onClick: () => reset(!listening),
					"aria-label": listening ? i18nT("apps.mochi.editor.cancel") : i18nT("apps.mochi.settingsPanel.record_shortcut"),
					style: {
						padding: "3px 10px",
						borderRadius: 6,
						fontSize: 11,
						cursor: "pointer",
						background: listening ? "var(--danger)" : "var(--bg-input)",
						border: `1px solid ${listening ? "var(--danger)" : "var(--border)"}`,
						color: listening ? "#fff" : "var(--text)",
						display: "inline-flex",
						alignItems: "center"
					},
					children: listening ? /* @__PURE__ */ jsx(X, { size: 13 }) : /* @__PURE__ */ jsx(Keyboard, { size: 13 })
				})]
			}),
			shown && /* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 10,
					color: "var(--danger)",
					marginTop: 2
				},
				children: shown
			})
		]
	});
};
var ShortcutsSection = () => {
	const [shortcuts, setShortcuts] = useState(void 0);
	const [refused, setRefused] = useState(null);
	useEffect(() => {
		let alive = true;
		listShortcuts().then((list) => {
			if (alive) setShortcuts(list);
		});
		return () => {
			alive = false;
		};
	}, []);
	const fields = [
		{
			id: "screen-capture",
			label: i18nT("apps.mochi.settingsPanel.screen_capture"),
			desc: i18nT("apps.mochi.settingsPanel.screen_capture_desc")
		},
		{
			id: "toggle-window",
			label: i18nT("apps.mochi.settingsPanel.toggle_window"),
			desc: i18nT("apps.mochi.settingsPanel.toggle_window_desc")
		},
		{
			id: "hide-all",
			label: i18nT("apps.mochi.settingsPanel.hide_all"),
			desc: i18nT("apps.mochi.settingsPanel.hide_all_desc")
		}
	].flatMap((field) => {
		const shortcut = shortcuts?.find((s) => s.id === field.id);
		return shortcut ? [{
			...field,
			shortcut
		}] : [];
	});
	const record = async (id, chord) => {
		const { result, shortcuts: next } = await bindShortcut(id, chord);
		if (next) setShortcuts(next);
		setRefused(result === "ok" ? null : {
			id,
			result
		});
	};
	const taken = fields.filter(({ id, shortcut }) => refused?.result === "taken" && refused.id === id || shortcut.accelerator !== "" && !shortcut.registered);
	return /* @__PURE__ */ jsxs(Section, {
		title: i18nT("apps.mochi.settingsPanel.shortcuts"),
		children: [
			shortcuts !== void 0 && fields.length === 0 && /* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 11,
					color: "var(--text-muted)",
					lineHeight: 1.6
				},
				children: i18nT("apps.mochi.settingsPanel.shortcuts_desktop_only")
			}),
			taken.length > 0 && /* @__PURE__ */ jsx(Alert, { children: i18nT("apps.mochi.settingsPanel.shortcut_taken", { actions: taken.map((f) => f.label).join(", ") }) }),
			fields.map(({ id, label, desc, shortcut }) => /* @__PURE__ */ jsx(ShortcutField, {
				label,
				desc,
				value: shortcut.accelerator,
				invalid: refused?.result === "invalid" && refused.id === id,
				onRecord: (chord) => void record(id, chord)
			}, id))
		]
	});
};
// src/settings/SettingsPanel.tsx
/**
* Mochi's settings. An edit is held here until Save; closing with one asks first.
*/
var SECTIONS = [
	{
		id: "general",
		Icon: Settings,
		labelKey: "apps.mochi.settingsPanel.general"
	},
	{
		id: "memories",
		Icon: Brain,
		labelKey: "apps.mochi.stats.title"
	},
	{
		id: "appearance",
		Icon: Palette,
		labelKey: "apps.mochi.settingsPanel.appearance"
	},
	{
		id: "behavior",
		Icon: PawPrint,
		labelKey: "apps.mochi.settingsPanel.behavior"
	},
	{
		id: "notifications",
		Icon: Bell,
		labelKey: "apps.mochi.settingsPanel.notifications"
	},
	{
		id: "background",
		Icon: Zap,
		labelKey: "apps.mochi.settingsPanel.bg_activity"
	},
	{
		id: "model",
		Icon: Bot,
		labelKey: "apps.mochi.settingsPanel.model"
	},
	{
		id: "mcp",
		Icon: Plug,
		labelKey: "apps.mochi.settingsPanel.mcp_title"
	},
	{
		id: "shortcuts",
		Icon: Keyboard,
		labelKey: "apps.mochi.settingsPanel.shortcuts"
	},
	{
		id: "instances",
		Icon: MonitorSmartphone,
		labelKey: "apps.mochi.settingsPanel.instances"
	},
	{
		id: "about",
		Icon: Info,
		labelKey: "apps.mochi.settingsPanel.about"
	}
];
/** The dashboard's languages, each under its own name, in the dashboard's order. */
var LANGUAGES = [
	["en", "English"],
	["zh-CN", "简体中文"],
	["hi", "हिन्दी"],
	["es", "Español"],
	["fr", "Français"],
	["bn", "বাংলা"],
	["pt", "Português"],
	["ru", "Русский"],
	["de", "Deutsch"],
	["ja", "日本語"],
	["tr", "Türkçe"],
	["ko", "한국어"],
	["it", "Italiano"]
].map(([value, label]) => ({
	value,
	label
}));
var AUTHOR = "buluoray";
var SettingsPanel = ({ onClose }) => {
	const [original, setOriginal] = useState(null);
	const [config, setConfig] = useState(null);
	const [loadError, setLoadError] = useState(null);
	const [stats, setStats] = useState(null);
	const [active, setActive] = useState("general");
	const [savedCrew, setSavedCrew] = useState("");
	const [crew, setCrew] = useState("");
	const [crewWaiting, setCrewWaiting] = useState(false);
	const [saveError, setSaveError] = useState(null);
	const [asking, setAsking] = useState(false);
	const patch = original && config ? changedSettings(original, config) : {};
	const isDirty = Object.keys(patch).length > 0 || crew !== savedCrew;
	/** The form as it is now, for a save that began on an earlier one. */
	const latest = useRef({
		config,
		crew
	});
	latest.current = {
		config,
		crew
	};
	const handleClose = useCallback(() => {
		if (isDirty) setAsking(true);
		else onClose();
	}, [isDirty, onClose]);
	useEffect(() => onCloseRequest(handleClose), [handleClose]);
	useEffect(() => {
		let alive = true;
		getSettings().then((stored) => {
			if (!alive) return;
			setOriginal(stored);
			setConfig(stored);
		}, (err) => {
			if (alive) setLoadError(err instanceof Error ? err : new Error(String(err)));
		});
		listCrews().then((view) => {
			if (!alive || !view) return;
			setSavedCrew(view.chosen);
			setCrew((picked) => picked || view.chosen);
		});
		return () => {
			alive = false;
		};
	}, []);
	useEffect(() => {
		let alive = true;
		const load = () => {
			getStats().then((s) => {
				if (alive) setStats(s);
			}, () => {});
		};
		load();
		window.addEventListener("focus", load);
		return () => {
			alive = false;
			window.removeEventListener("focus", load);
		};
	}, []);
	if (loadError) throw loadError;
	if (!config || !original) return /* @__PURE__ */ jsx("div", {
		style: {
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			height: "100%",
			background: "var(--bg)"
		},
		children: /* @__PURE__ */ jsx("div", { style: {
			width: 24,
			height: 24,
			border: "2.5px solid var(--border)",
			borderTopColor: "var(--accent)",
			borderRadius: "50%",
			animation: "spin 0.8s linear infinite"
		} })
	});
	const edit = (change) => setConfig((prev) => prev && {
		...prev,
		...change
	});
	const handleSave = async () => {
		setSaveError(null);
		setCrewWaiting(false);
		const editedSince = () => {
			const now = latest.current;
			return now.crew !== crew || now.config !== null && Object.keys(changedSettings(config, now.config)).length > 0;
		};
		if (Object.keys(patch).length > 0) {
			try {
				await saveSettings(patch);
			} catch (err) {
				setSaveError(err instanceof Error ? err.message : String(err));
				return;
			}
			setOriginal(config);
			if (editedSince()) return;
		}
		if (crew !== savedCrew) {
			const result = await chooseCrew(crew);
			if (result === "failed") {
				setSaveError("");
				return;
			}
			setSavedCrew(crew);
			if (result === "waiting") {
				setCrewWaiting(true);
				setActive("instances");
				return;
			}
		}
		if (!editedSince()) onClose();
	};
	const handleDiscard = () => {
		setConfig(original);
		setCrew(savedCrew);
		onClose();
	};
	const name = config.petName || "Mochi";
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			height: "100%",
			color: "var(--text)",
			background: "var(--bg)",
			position: "relative"
		},
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					padding: "12px 16px",
					borderBottom: "1px solid var(--border)",
					flexShrink: 0
				},
				children: [/* @__PURE__ */ jsxs("span", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						fontSize: 15,
						fontWeight: 600
					},
					children: [
						/* @__PURE__ */ jsx(Settings, { size: 15 }),
						" ",
						i18nT("apps.mochi.settingsPanel.title")
					]
				}), /* @__PURE__ */ jsx("button", {
					onClick: handleClose,
					"aria-label": i18nT("apps.mochi.watchPanel.close"),
					style: {
						marginLeft: "auto",
						background: "none",
						border: "none",
						color: "var(--text-muted)",
						cursor: "pointer",
						fontSize: 16,
						display: "flex",
						alignItems: "center"
					},
					children: /* @__PURE__ */ jsx(X, { size: 16 })
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					flex: 1,
					minHeight: 0
				},
				children: [/* @__PURE__ */ jsx("nav", {
					style: {
						width: 148,
						flexShrink: 0,
						overflowY: "auto",
						padding: "8px 6px",
						borderRight: "1px solid var(--border)",
						display: "flex",
						flexDirection: "column",
						gap: 2
					},
					children: SECTIONS.map(({ id, Icon, labelKey }) => {
						const on = active === id;
						return /* @__PURE__ */ jsxs("button", {
							onClick: () => setActive(id),
							"aria-current": on ? "page" : void 0,
							style: {
								display: "flex",
								alignItems: "center",
								gap: 7,
								textAlign: "left",
								padding: "6px 8px",
								borderRadius: 6,
								fontSize: 12,
								cursor: "pointer",
								border: `1px solid ${on ? "var(--accent)" : "transparent"}`,
								background: on ? "var(--accent-glow)" : "transparent",
								color: on ? "var(--text)" : "var(--text-muted)",
								fontWeight: on ? 600 : 400,
								transition: "background 120ms ease"
							},
							children: [/* @__PURE__ */ jsx(Icon, {
								size: 13,
								strokeWidth: 2,
								"aria-hidden": true,
								style: { flexShrink: 0 }
							}), /* @__PURE__ */ jsx("span", {
								style: { lineHeight: 1.25 },
								children: i18nT(labelKey)
							})]
						}, id);
					})
				}), /* @__PURE__ */ jsxs("div", {
					style: {
						flex: 1,
						minWidth: 280,
						overflow: "auto",
						padding: 16
					},
					children: [
						active === "general" && /* @__PURE__ */ jsxs(Section, {
							title: i18nT("apps.mochi.settingsPanel.general"),
							children: [/* @__PURE__ */ jsx(Field, {
								label: i18nT("apps.mochi.settingsPanel.pet_name"),
								desc: i18nT("apps.mochi.settingsPanel.pet_name_desc"),
								value: config.petName,
								onChange: (petName) => edit({ petName })
							}), /* @__PURE__ */ jsx(SelectField, {
								label: i18nT("apps.mochi.settingsPanel.language"),
								desc: i18nT("apps.mochi.settingsPanel.language_desc", { name }),
								value: config.language,
								options: [{
									value: "",
									label: i18nT("apps.mochi.settingsPanel.language_auto")
								}, ...LANGUAGES],
								onChange: (language) => edit({ language })
							})]
						}),
						active === "memories" && /* @__PURE__ */ jsx(MemoriesSection, {
							stats,
							petName: config.petName
						}),
						active === "appearance" && /* @__PURE__ */ jsx(Section, {
							title: i18nT("apps.mochi.settingsPanel.appearance"),
							children: /* @__PURE__ */ jsx("button", {
								onClick: () => desktopBridge()?.open("avatar"),
								style: {
									width: "100%",
									padding: "6px 0",
									borderRadius: 6,
									fontSize: 12,
									cursor: "pointer",
									border: "1px solid var(--border)",
									background: "var(--bg-input)",
									color: "var(--text)"
								},
								children: i18nT("apps.mochi.settingsPanel.gallery")
							})
						}),
						active === "behavior" && /* @__PURE__ */ jsx(Section, {
							title: i18nT("apps.mochi.settingsPanel.behavior"),
							children: /* @__PURE__ */ jsx(OptionList, {
								value: config.mode,
								onChange: (mode) => edit({ mode }),
								options: [
									{
										value: "active",
										Icon: Zap,
										label: i18nT("apps.mochi.settingsPanel.mode_active"),
										desc: i18nT("apps.mochi.settingsPanel.mode_active_desc")
									},
									{
										value: "normal",
										Icon: Cat,
										label: i18nT("apps.mochi.settingsPanel.mode_normal"),
										desc: i18nT("apps.mochi.settingsPanel.mode_normal_desc")
									},
									{
										value: "quiet",
										Icon: Moon,
										label: i18nT("apps.mochi.settingsPanel.mode_quiet"),
										desc: i18nT("apps.mochi.settingsPanel.mode_quiet_desc")
									}
								]
							})
						}),
						active === "notifications" && /* @__PURE__ */ jsxs(Section, {
							title: i18nT("apps.mochi.settingsPanel.notifications"),
							children: [/* @__PURE__ */ jsx(Toggle, {
								label: i18nT("apps.mochi.settingsPanel.silent_subagents"),
								desc: i18nT("apps.mochi.settingsPanel.silent_subagents_desc"),
								value: config.silentSubagents,
								onChange: (silentSubagents) => edit({ silentSubagents })
							}), /* @__PURE__ */ jsx(Toggle, {
								label: i18nT("apps.mochi.settingsPanel.chat_always_on_top"),
								desc: i18nT("apps.mochi.settingsPanel.chat_always_on_top_desc"),
								value: config.chatAlwaysOnTop,
								onChange: (chatAlwaysOnTop) => edit({ chatAlwaysOnTop })
							})]
						}),
						active === "background" && /* @__PURE__ */ jsx(BackgroundSection, {
							config,
							edit
						}),
						active === "model" && /* @__PURE__ */ jsx(ModelSection, {
							config,
							edit
						}),
						active === "mcp" && /* @__PURE__ */ jsx(McpSection, {
							config,
							edit
						}),
						active === "shortcuts" && /* @__PURE__ */ jsx(ShortcutsSection, {}),
						active === "instances" && /* @__PURE__ */ jsx(Section, {
							title: i18nT("apps.mochi.settingsPanel.instances"),
							children: canChooseCrew() ? /* @__PURE__ */ jsxs(Fragment$1, { children: [crewWaiting && /* @__PURE__ */ jsx(Alert, { children: i18nT("apps.mochi.instances.switch_failed") }), /* @__PURE__ */ jsx(CrewsList, {
								value: crew,
								onChange: setCrew
							})] }) : /* @__PURE__ */ jsx("div", {
								style: {
									fontSize: 11,
									color: "var(--text-muted)",
									lineHeight: 1.6
								},
								children: i18nT("apps.mochi.instances.desktop_only")
							})
						}),
						active === "about" && /* @__PURE__ */ jsx(AboutSection, { name })
					]
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					flexShrink: 0,
					padding: "10px 16px",
					borderTop: "1px solid var(--border)",
					background: "var(--bg)"
				},
				children: [saveError !== null && /* @__PURE__ */ jsxs(Alert, { children: [i18nT("apps.mochi.errors.save"), /* @__PURE__ */ jsx("div", { children: saveError })] }), /* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 8
					},
					children: [/* @__PURE__ */ jsx("button", {
						onClick: () => void handleSave(),
						disabled: !isDirty,
						style: {
							flex: 1,
							padding: "8px 0",
							borderRadius: 8,
							border: "none",
							background: isDirty ? "var(--accent)" : "var(--bg-input)",
							color: isDirty ? "var(--accent-text)" : "var(--text-muted)",
							fontSize: 12,
							fontWeight: 600,
							cursor: isDirty ? "pointer" : "default",
							opacity: isDirty ? 1 : .5
						},
						children: i18nT("apps.mochi.settingsPanel.save")
					}), /* @__PURE__ */ jsx("button", {
						onClick: handleClose,
						style: {
							flex: 1,
							padding: "8px 0",
							borderRadius: 8,
							border: "1px solid var(--border)",
							background: "transparent",
							color: "var(--text)",
							fontSize: 12,
							cursor: "pointer"
						},
						children: i18nT("apps.mochi.settingsPanel.cancel")
					})]
				})]
			}),
			asking && /* @__PURE__ */ jsx(UnsavedDialog, {
				onDiscard: () => {
					setAsking(false);
					handleDiscard();
				},
				onSave: () => {
					setAsking(false);
					handleSave();
				}
			})
		]
	});
};
var UnsavedDialog = ({ onDiscard, onSave }) => /* @__PURE__ */ jsx("div", {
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
		style: {
			background: "var(--bg)",
			borderRadius: 10,
			padding: "16px 20px",
			width: 260,
			border: "1px solid var(--border)",
			boxShadow: "0 8px 24px rgba(0,0,0,0.3)"
		},
		children: [
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 13,
					fontWeight: 600,
					color: "var(--text)",
					marginBottom: 8
				},
				children: i18nT("apps.mochi.settingsPanel.unsaved_title")
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 12,
					color: "var(--text-muted)",
					marginBottom: 16,
					lineHeight: 1.4
				},
				children: i18nT("apps.mochi.settingsPanel.unsaved_desc")
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					justifyContent: "flex-end"
				},
				children: [/* @__PURE__ */ jsx("button", {
					onClick: onDiscard,
					style: {
						background: "transparent",
						border: "1px solid var(--border)",
						borderRadius: 6,
						padding: "5px 12px",
						color: "var(--text)",
						fontSize: 12,
						cursor: "pointer"
					},
					children: i18nT("apps.mochi.settingsPanel.discard")
				}), /* @__PURE__ */ jsx("button", {
					onClick: onSave,
					style: {
						background: "var(--accent)",
						border: "none",
						borderRadius: 6,
						padding: "5px 12px",
						color: "var(--accent-text)",
						fontSize: 12,
						fontWeight: 600,
						cursor: "pointer"
					},
					children: i18nT("apps.mochi.settingsPanel.save")
				})]
			})
		]
	})
});
var AboutSection = ({ name }) => {
	const open = () => desktopBridge()?.openExternal?.(`https://github.com/${AUTHOR}`);
	return /* @__PURE__ */ jsxs(Section, {
		title: i18nT("apps.mochi.settingsPanel.about"),
		children: [/* @__PURE__ */ jsx("div", {
			style: {
				fontSize: 12,
				color: "var(--text)",
				marginBottom: 6
			},
			children: i18nT("apps.mochi.settingsPanel.about_blurb", { name })
		}), /* @__PURE__ */ jsxs("div", {
			style: {
				fontSize: 11,
				color: "var(--text-muted)",
				lineHeight: 1.7
			},
			children: [
				i18nT("apps.mochi.settingsPanel.about_author"),
				":",
				" ",
				/* @__PURE__ */ jsx("span", {
					role: "link",
					tabIndex: 0,
					onClick: open,
					onKeyDown: (e) => {
						if (e.key === "Enter") open();
					},
					style: {
						color: "var(--accent)",
						cursor: "pointer"
					},
					onMouseEnter: (e) => {
						e.currentTarget.style.textDecoration = "underline";
					},
					onMouseLeave: (e) => {
						e.currentTarget.style.textDecoration = "none";
					},
					children: AUTHOR
				})
			]
		})]
	});
};
var BackgroundSection = ({ config, edit }) => {
	const [usage, setUsage] = useState(null);
	useEffect(() => {
		let alive = true;
		const load = () => {
			getBgUsage().then((body) => {
				if (alive) setUsage(body.usage);
			}, () => {});
		};
		load();
		window.addEventListener("focus", load);
		return () => {
			alive = false;
			window.removeEventListener("focus", load);
		};
	}, []);
	return /* @__PURE__ */ jsxs(Section, {
		title: i18nT("apps.mochi.settingsPanel.bg_activity"),
		children: [
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 10,
					color: "var(--text-muted)",
					marginBottom: 6
				},
				children: i18nT("apps.mochi.settingsPanel.bg_activity_desc", { name: config.petName || "Mochi" })
			}),
			/* @__PURE__ */ jsx("div", {
				style: { marginBottom: 8 },
				children: /* @__PURE__ */ jsx(OptionList, {
					value: config.activityTier,
					onChange: (activityTier) => edit({ activityTier }),
					options: [
						{
							value: "economy",
							label: i18nT("apps.mochi.settingsPanel.tier_economy"),
							desc: i18nT("apps.mochi.settingsPanel.tier_economy_desc")
						},
						{
							value: "balanced",
							label: i18nT("apps.mochi.settingsPanel.tier_balanced"),
							desc: i18nT("apps.mochi.settingsPanel.tier_balanced_desc")
						},
						{
							value: "active",
							label: i18nT("apps.mochi.settingsPanel.tier_active"),
							desc: i18nT("apps.mochi.settingsPanel.tier_active_desc")
						},
						{
							value: "unlimited",
							label: i18nT("apps.mochi.settingsPanel.tier_unlimited"),
							desc: i18nT("apps.mochi.settingsPanel.tier_unlimited_desc")
						}
					]
				})
			}),
			usage && /* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 10,
					color: "var(--text-muted)"
				},
				children: i18nT("apps.mochi.settingsPanel.bg_usage", {
					hour: usage.runsThisHour,
					day: usage.runsToday,
					week: usage.runs7d
				})
			})
		]
	});
};
var ModelSection = ({ config, edit }) => {
	const [models, setModels] = useState([]);
	useEffect(() => {
		let alive = true;
		getModels().then((rows) => {
			if (alive) setModels(rows);
		}, () => {});
		return () => {
			alive = false;
		};
	}, []);
	const listed = models.map((m) => ({
		value: m.model_id || m.model_name,
		label: m.model_name
	}));
	if (config.bgModel && !listed.some((m) => m.value === config.bgModel)) listed.push({
		value: config.bgModel,
		label: config.bgModel
	});
	return /* @__PURE__ */ jsx(Section, {
		title: i18nT("apps.mochi.settingsPanel.model"),
		children: /* @__PURE__ */ jsx(SelectField, {
			label: i18nT("apps.mochi.settingsPanel.bg_model"),
			desc: i18nT("apps.mochi.settingsPanel.bg_model_desc"),
			value: config.bgModel,
			options: [{
				value: "",
				label: i18nT("apps.mochi.settingsPanel.bg_model_default")
			}, ...listed],
			onChange: (bgModel) => edit({ bgModel })
		})
	});
};
// src/entries/settings.tsx
/**
* The Settings window: Mochi's name, behaviour, tools, shortcuts and Crew.
*/
var close = () => desktopBridge()?.close();
function SettingsWindow() {
	return /* @__PURE__ */ jsx(WindowRoot, {
		title: () => i18nT("apps.mochi.settingsPanel.title"),
		children: () => /* @__PURE__ */ jsx(PanelErrorBoundary, { children: /* @__PURE__ */ jsx(SettingsPanel, { onClose: close }) })
	});
}
export { SettingsWindow as default };
