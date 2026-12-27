import { l as unreadSlots, n as WindowRoot, o as BUILT_IN_CAT_PRESETS, r as api, s as presetDisplayName } from "./chunks/WindowRoot-nKFMl5aw.mjs";
import { a as toDataUri, c as isValidHexColor, d as REQUIRED_STATES, f as ESCAPE_PRIORITY, l as ALL_MOODS, m as useDocumentImeLatch, n as SpriteRenderer, o as applySvgColorMap, p as useEscapeLayer, r as LottieRenderer, s as extractSvgColors, t as useMenuKeyboard, u as OPTIONAL_STATES } from "./chunks/useMenuKeyboard-CBnyJVhF.mjs";
import { f as i18nT, l as fmtList, o as resolveActivePackId } from "./chunks/builtinPacks-DJRSko--.mjs";
import { i as stateLabel, n as moodLabel, r as slotLabel } from "./chunks/i18nKeys-CMKVcPOm.mjs";
import { t as PanelErrorBoundary } from "./chunks/PanelErrorBoundary-v36dXqNl.mjs";
import { useImeGuard } from "@kirocrew/app-sdk";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Cat, Check, ChevronDown, CornerDownRight, Download, Film, FolderOpen, LoaderCircle, Package, Palette, Pencil, Plus, Save, Sparkles, Trash2, X } from "lucide-react";
import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";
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
// src/host/InlineStyledConfirm.tsx
/**
* A yes or no question over the window, styled inline as the dashboard's
* `InlineStyledConfirm` is.
*/
var NO_ESCAPE = () => {};
var btn = {
	padding: "6px 12px",
	borderRadius: 6,
	font: "inherit",
	fontSize: 13,
	cursor: "pointer"
};
function InlineConfirmDialog({ question, settle }) {
	const ref = useRef(null);
	const titleId = useId();
	const ime = useDocumentImeLatch(true);
	useDialogFocusTrap(ref, NO_ESCAPE, { handleEscape: false });
	useEscapeLayer(true, (e) => {
		if (!ime.claimKey(e)) return "yield";
		e.preventDefault();
		settle(false);
		return "yield";
	}, ESCAPE_PRIORITY.overlay);
	useEffect(() => {
		ref.current?.focus({ preventScroll: true });
	}, [question]);
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
		role: "presentation",
		"aria-hidden": "true",
		style: {
			position: "fixed",
			inset: 0,
			zIndex: 1e3,
			background: "color-mix(in srgb, var(--bg) 60%, transparent)"
		},
		onClick: () => settle(false)
	}), /* @__PURE__ */ jsx("div", {
		style: {
			position: "fixed",
			inset: 0,
			zIndex: 1001,
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			pointerEvents: "none"
		},
		children: /* @__PURE__ */ jsxs("div", {
			ref,
			role: "dialog",
			"aria-modal": "true",
			"aria-labelledby": titleId,
			tabIndex: -1,
			style: {
				pointerEvents: "auto",
				outline: "none",
				background: "var(--bg)",
				borderRadius: 10,
				padding: "16px 20px",
				width: 300,
				maxWidth: "calc(100vw - 32px)",
				border: "1px solid var(--border)",
				boxShadow: "var(--shadow-lg)"
			},
			children: [/* @__PURE__ */ jsx("div", {
				id: titleId,
				style: {
					fontSize: 13,
					fontWeight: 600,
					color: "var(--text)",
					marginBottom: 12,
					overflowWrap: "anywhere"
				},
				children: question.title
			}), /* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					justifyContent: "flex-end"
				},
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					onClick: () => settle(false),
					style: {
						...btn,
						border: "1px solid var(--border)",
						background: "transparent",
						color: "var(--text)"
					},
					children: i18nT("components.confirmDialog.cancel")
				}), /* @__PURE__ */ jsx("button", {
					type: "button",
					onClick: () => settle(true),
					style: {
						...btn,
						border: "1px solid var(--danger)",
						background: "var(--danger-subtle)",
						color: "var(--danger-text)",
						fontWeight: 600
					},
					children: question.confirmLabel
				})]
			})]
		})
	})] });
}
function useInlineStyledConfirm() {
	const [question, setQuestion] = useState(null);
	const pending = useRef(null);
	const settle = useCallback((ok) => {
		pending.current?.resolve(ok);
		pending.current = null;
		setQuestion(null);
	}, []);
	const confirm = useCallback((opts) => new Promise((resolve) => {
		pending.current?.resolve(false);
		const next = {
			...opts,
			resolve
		};
		pending.current = next;
		setQuestion(next);
	}), []);
	useEffect(() => () => {
		pending.current?.resolve(false);
		pending.current = null;
	}, []);
	return {
		confirm,
		confirmDialog: question ? /* @__PURE__ */ jsx(InlineConfirmDialog, {
			question,
			settle
		}) : null
	};
}
// src/PackInfoHeader.tsx
/**
* The pack editors' header: the title, name, author, description and flip switch.
*/
var S$4 = {
	header: {
		padding: "14px 20px",
		borderBottom: "1px solid var(--border)",
		background: "var(--header-bg)",
		flexShrink: 0
	},
	title: {
		fontSize: 15,
		fontWeight: 600,
		marginBottom: 10
	},
	row: {
		display: "flex",
		gap: 10,
		marginBottom: 6
	},
	group: {
		flex: 1,
		display: "flex",
		flexDirection: "column",
		gap: 2
	},
	label: {
		fontSize: 11,
		color: "var(--text-muted)"
	},
	input: {
		background: "var(--bg-input)",
		border: "1px solid var(--border)",
		borderRadius: 6,
		padding: "4px 8px",
		color: "var(--text)",
		fontSize: 12,
		outline: "none",
		width: "100%"
	}
};
var PackInfoHeader = ({ title, name, author, description, flipX, onNameChange, onAuthorChange, onDescriptionChange, onFlipXChange }) => {
	const base = useId();
	const ids = {
		name: `${base}-name`,
		author: `${base}-author`,
		description: `${base}-desc`
	};
	return /* @__PURE__ */ jsxs("div", {
		style: S$4.header,
		children: [
			/* @__PURE__ */ jsx("div", {
				style: S$4.title,
				children: title
			}),
			/* @__PURE__ */ jsxs("div", {
				style: S$4.row,
				children: [/* @__PURE__ */ jsxs("div", {
					style: S$4.group,
					children: [/* @__PURE__ */ jsx("label", {
						id: `${ids.name}-label`,
						htmlFor: ids.name,
						style: S$4.label,
						children: i18nT("apps.mochi.editor.name")
					}), /* @__PURE__ */ jsx("input", {
						id: ids.name,
						"aria-labelledby": `${ids.name}-label`,
						style: S$4.input,
						value: name,
						onChange: (e) => onNameChange(e.target.value),
						placeholder: i18nT("apps.mochi.editor.name_placeholder")
					})]
				}), /* @__PURE__ */ jsxs("div", {
					style: S$4.group,
					children: [/* @__PURE__ */ jsx("label", {
						id: `${ids.author}-label`,
						htmlFor: ids.author,
						style: S$4.label,
						children: i18nT("apps.mochi.editor.author")
					}), /* @__PURE__ */ jsx("input", {
						id: ids.author,
						"aria-labelledby": `${ids.author}-label`,
						style: S$4.input,
						value: author,
						onChange: (e) => onAuthorChange(e.target.value),
						placeholder: i18nT("apps.mochi.editor.author_placeholder")
					})]
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: { marginBottom: 6 },
				children: [/* @__PURE__ */ jsx("label", {
					id: `${ids.description}-label`,
					htmlFor: ids.description,
					style: S$4.label,
					children: i18nT("apps.mochi.editor.description")
				}), /* @__PURE__ */ jsx("input", {
					id: ids.description,
					"aria-labelledby": `${ids.description}-label`,
					style: S$4.input,
					value: description,
					onChange: (e) => onDescriptionChange(e.target.value),
					placeholder: i18nT("apps.mochi.editor.desc_placeholder")
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 8,
					marginTop: 2
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: {
						fontSize: 12,
						color: "var(--text)"
					},
					children: i18nT("apps.mochi.editor.flip_x")
				}), /* @__PURE__ */ jsx("div", {
					role: "switch",
					tabIndex: 0,
					"aria-checked": flipX,
					"aria-label": i18nT("apps.mochi.editor.flip_x"),
					onClick: () => onFlipXChange(!flipX),
					onKeyDown: (e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							onFlipXChange(!flipX);
						}
					},
					style: {
						width: 34,
						height: 20,
						borderRadius: 10,
						cursor: "pointer",
						background: flipX ? "var(--accent)" : "var(--border)",
						position: "relative",
						transition: "background 200ms"
					},
					children: /* @__PURE__ */ jsx("div", { style: {
						width: 16,
						height: 16,
						borderRadius: 8,
						background: "#fff",
						boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
						position: "absolute",
						top: 2,
						left: flipX ? 16 : 2,
						transition: "left 200ms"
					} })
				})]
			})
		]
	});
};
// src/SaveDialog.tsx
var SaveDialog = ({ visible, onOverwrite, onSaveNew, onCancel }) => {
	if (!visible) return null;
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
			style: {
				background: "var(--bg)",
				borderRadius: 10,
				padding: "16px 20px",
				width: 280,
				border: "1px solid var(--border)",
				boxShadow: "0 8px 24px rgba(0,0,0,0.3)"
			},
			children: [/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 13,
					fontWeight: 600,
					color: "var(--text)",
					marginBottom: 12
				},
				children: i18nT("apps.mochi.editor.save_as")
			}), /* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					justifyContent: "flex-end"
				},
				children: [
					/* @__PURE__ */ jsx("button", {
						onClick: onCancel,
						style: {
							padding: "6px 12px",
							borderRadius: 6,
							border: "1px solid var(--border)",
							background: "transparent",
							color: "var(--text)",
							fontSize: 12,
							cursor: "pointer"
						},
						children: i18nT("apps.mochi.editor.cancel")
					}),
					/* @__PURE__ */ jsx("button", {
						onClick: onOverwrite,
						style: {
							padding: "6px 12px",
							borderRadius: 6,
							border: "none",
							background: "var(--accent)",
							color: "var(--accent-text)",
							fontSize: 12,
							fontWeight: 600,
							cursor: "pointer"
						},
						children: i18nT("apps.mochi.editor.overwrite")
					}),
					/* @__PURE__ */ jsx("button", {
						onClick: onSaveNew,
						style: {
							padding: "6px 12px",
							borderRadius: 6,
							border: "1px solid var(--accent)",
							background: "transparent",
							color: "var(--accent)",
							fontSize: 12,
							cursor: "pointer"
						},
						children: i18nT("apps.mochi.editor.save_new")
					})
				]
			})]
		})
	});
};
// src/EditorFooter.tsx
/**
* The pack editors' footer: what is missing or went wrong, Cancel and Save.
*/
var S$3 = {
	footer: {
		padding: "12px 20px",
		borderTop: "1px solid var(--border)",
		display: "flex",
		alignItems: "center",
		gap: 12,
		flexShrink: 0
	},
	cancelBtn: {
		padding: "8px 20px",
		borderRadius: 8,
		border: "1px solid var(--border)",
		background: "transparent",
		color: "var(--text)",
		fontSize: 12,
		cursor: "pointer"
	}
};
var EditorFooter = ({ missingStates, canSave, saving, saveError, onCancel, onSave }) => {
	const disabled = !canSave || !!saving;
	const notice = saveError || (missingStates.length > 0 ? i18nT("apps.mochi.editor.missing", { states: fmtList(missingStates.map((s) => stateLabel(s))) }) : "");
	return /* @__PURE__ */ jsxs("div", {
		style: S$3.footer,
		children: [
			notice !== "" && /* @__PURE__ */ jsxs("span", {
				role: saveError ? "alert" : void 0,
				style: {
					fontSize: 11,
					color: "var(--danger)",
					flex: 1,
					display: "inline-flex",
					alignItems: "center",
					gap: 4
				},
				children: [/* @__PURE__ */ jsx(AlertTriangle, { size: 12 }), notice]
			}),
			/* @__PURE__ */ jsx("div", { style: { flex: notice !== "" ? void 0 : 1 } }),
			/* @__PURE__ */ jsx("button", {
				style: S$3.cancelBtn,
				onClick: onCancel,
				children: i18nT("apps.mochi.editor.cancel")
			}),
			/* @__PURE__ */ jsxs("button", {
				disabled,
				onClick: onSave,
				style: {
					padding: "8px 20px",
					borderRadius: 8,
					border: "none",
					fontSize: 12,
					fontWeight: 600,
					cursor: disabled ? "default" : "pointer",
					background: disabled ? "var(--bg-input)" : "var(--accent)",
					color: disabled ? "var(--text-muted)" : "var(--accent-text)",
					opacity: disabled ? .5 : 1
				},
				children: [/* @__PURE__ */ jsx(Save, {
					size: 12,
					style: {
						marginRight: 5,
						verticalAlign: "-2px"
					}
				}), saving ? i18nT("apps.mochi.editor.saving") : i18nT("apps.mochi.editor.save")]
			})
		]
	});
};
// src/editorHooks.ts
/**
* Saves a new or unchanged pack at once, and asks first for a changed one.
*/
function useSaveWithDialog(existingPack, isDirty) {
	const [showSaveDialog, setShowSaveDialog] = useState(false);
	return {
		showSaveDialog,
		triggerSave: useCallback((doSave) => {
			if (existingPack && isDirty) setShowSaveDialog(true);
			else doSave(false);
		}, [existingPack, isDirty]),
		confirmOverwrite: useCallback((doSave) => {
			setShowSaveDialog(false);
			doSave(false);
		}, []),
		confirmSaveNew: useCallback((doSave) => {
			setShowSaveDialog(false);
			doSave(true);
		}, []),
		cancelDialog: useCallback(() => setShowSaveDialog(false), [])
	};
}
// src/PackEditor.tsx
/**
* Draws a pack slot by slot from SVG or Lottie files.
*/
var STATE_KEYS = [...REQUIRED_STATES];
var OPTIONAL_KEYS = [...OPTIONAL_STATES];
var MOOD_KEYS = [...ALL_MOODS];
var ALL_SLOT_KEYS = [
	...STATE_KEYS,
	...OPTIONAL_KEYS,
	...MOOD_KEYS
];
var slotStyle = (filled) => ({
	display: "flex",
	flexDirection: "column",
	alignItems: "center",
	gap: 4,
	padding: 8,
	borderRadius: 10,
	border: `1px dashed ${filled ? "var(--accent)" : "var(--border)"}`,
	background: filled ? "var(--bg-elevated)" : "var(--bg-input)",
	cursor: "pointer",
	transition: "border-color 150ms, background 150ms",
	position: "relative",
	minHeight: 100
});
var S$2 = {
	root: {
		width: "100%",
		height: "100%",
		display: "flex",
		flexDirection: "column",
		background: "var(--bg)",
		color: "var(--text)",
		fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
		overflow: "hidden"
	},
	body: {
		flex: 1,
		overflowY: "auto",
		padding: 20
	},
	sectionLabel: {
		fontSize: 11,
		color: "var(--text-muted)",
		textTransform: "uppercase",
		letterSpacing: 1,
		marginBottom: 8,
		marginTop: 4
	},
	grid: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
		gap: 10,
		marginBottom: 16
	},
	slotThumb: {
		width: 56,
		height: 56,
		objectFit: "contain",
		borderRadius: 6
	},
	slotPlaceholder: {
		width: 56,
		height: 56,
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 6,
		background: "var(--bg)",
		color: "var(--text-faint)",
		fontSize: 20,
		border: "1px solid var(--border)"
	},
	slotLabel: {
		fontSize: 10,
		color: "var(--text-muted)",
		textAlign: "center",
		fontWeight: 500
	},
	optionalTag: {
		fontSize: 9,
		color: "var(--text-faint)",
		background: "var(--bg)",
		borderRadius: 4,
		padding: "1px 5px",
		border: "1px solid var(--border)"
	},
	popover: {
		position: "fixed",
		zIndex: 1e3,
		background: "var(--bg-elevated)",
		border: "1px solid var(--border)",
		borderRadius: 8,
		boxShadow: "0 4px 16px var(--shadow)",
		minWidth: 180,
		padding: 4,
		whiteSpace: "nowrap"
	},
	popoverItem: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		width: "100%",
		padding: "6px 12px",
		border: "none",
		background: "transparent",
		color: "var(--text)",
		fontSize: 12,
		textAlign: "left",
		cursor: "pointer",
		borderRadius: 4
	},
	popoverDivider: {
		height: 1,
		background: "var(--border)",
		margin: "4px 0"
	},
	popoverSub: {
		padding: "4px 12px",
		fontSize: 10,
		color: "var(--text-faint)"
	},
	error: {
		padding: "10px 14px",
		borderRadius: 8,
		background: "rgba(239,83,80,0.1)",
		border: "1px solid rgba(239,83,80,0.3)",
		color: "var(--danger)",
		fontSize: 12,
		marginBottom: 12
	}
};
function SlotThumbnail({ data }) {
	if (!data) return /* @__PURE__ */ jsx("div", {
		style: S$2.slotPlaceholder,
		children: /* @__PURE__ */ jsx(Plus, { size: 14 })
	});
	if (data.format === "svg") return /* @__PURE__ */ jsx("img", {
		src: toDataUri(data.content),
		alt: "",
		style: S$2.slotThumb
	});
	return /* @__PURE__ */ jsx("div", {
		style: {
			...S$2.slotPlaceholder,
			background: "var(--bg-elevated)",
			color: "var(--text-muted)"
		},
		children: /* @__PURE__ */ jsx(Film, { size: 18 })
	});
}
function SlotPopover({ slotKey, slots, filled, anchorRect, onSelectFile, onUseSameAs, onClear, onClose }) {
	const popoverRef = useRef(null);
	const opener = useRef(void 0);
	if (opener.current === void 0) opener.current = document.activeElement;
	useMenuKeyboard({
		enabled: true,
		containerRef: popoverRef
	});
	const closeToOpener = useCallback(() => {
		onClose();
		opener.current?.focus?.();
	}, [onClose]);
	useEscapeLayer(true, () => {
		closeToOpener();
	}, ESCAPE_PRIORITY.menu);
	useEffect(() => {
		const handler = (e) => {
			if (popoverRef.current && !popoverRef.current.contains(e.target)) onClose();
		};
		document.addEventListener("mousedown", handler);
		return () => document.removeEventListener("mousedown", handler);
	}, [onClose]);
	const filledOthers = ALL_SLOT_KEYS.filter((k) => k !== slotKey && slots[k] !== null);
	const flipUp = window.innerHeight - (anchorRect.top + anchorRect.height) < 200;
	const popW = 180;
	let left = anchorRect.left + anchorRect.width / 2 - popW / 2;
	left = Math.max(4, Math.min(left, window.innerWidth - popW - 4));
	const popStyle = {
		...S$2.popover,
		top: flipUp ? void 0 : anchorRect.top + anchorRect.height + 4,
		bottom: flipUp ? window.innerHeight - anchorRect.top + 4 : void 0,
		left
	};
	return /* @__PURE__ */ jsxs("div", {
		ref: popoverRef,
		role: "menu",
		tabIndex: -1,
		"aria-label": slotLabel(slotKey),
		style: popStyle,
		onClick: (e) => e.stopPropagation(),
		children: [
			/* @__PURE__ */ jsxs("button", {
				style: S$2.popoverItem,
				role: "menuitem",
				onMouseEnter: (e) => {
					e.target.style.background = "var(--bg-input)";
				},
				onMouseLeave: (e) => {
					e.target.style.background = "transparent";
				},
				onClick: () => {
					onSelectFile();
					closeToOpener();
				},
				children: [
					/* @__PURE__ */ jsx(FolderOpen, { size: 13 }),
					" ",
					i18nT("apps.mochi.editor.select_file")
				]
			}),
			filledOthers.length > 0 && /* @__PURE__ */ jsxs(Fragment$1, { children: [
				/* @__PURE__ */ jsx("div", {
					style: S$2.popoverDivider,
					role: "separator"
				}),
				/* @__PURE__ */ jsx("div", {
					style: S$2.popoverSub,
					children: i18nT("apps.mochi.editor.use_same_as")
				}),
				filledOthers.map((k) => /* @__PURE__ */ jsxs("button", {
					style: S$2.popoverItem,
					role: "menuitem",
					onMouseEnter: (e) => {
						e.target.style.background = "var(--bg-input)";
					},
					onMouseLeave: (e) => {
						e.target.style.background = "transparent";
					},
					onClick: () => {
						onUseSameAs(k);
						closeToOpener();
					},
					children: [
						/* @__PURE__ */ jsx(CornerDownRight, {
							size: 13,
							style: { flexShrink: 0 }
						}),
						" ",
						slotLabel(k)
					]
				}, k))
			] }),
			filled && /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
				style: S$2.popoverDivider,
				role: "separator"
			}), /* @__PURE__ */ jsxs("button", {
				style: {
					...S$2.popoverItem,
					color: "var(--danger)"
				},
				role: "menuitem",
				onMouseEnter: (e) => {
					e.target.style.background = "var(--bg-input)";
				},
				onMouseLeave: (e) => {
					e.target.style.background = "transparent";
				},
				onClick: () => {
					onClear();
					closeToOpener();
				},
				children: [/* @__PURE__ */ jsx(X, {
					size: 12,
					style: {
						marginRight: 4,
						verticalAlign: "-2px"
					}
				}), i18nT("apps.mochi.editor.clear")]
			})] })
		]
	});
}
var PackEditor = ({ existingPack, onSave, onCancel }) => {
	const [name, setName] = useState(existingPack?.name ?? "");
	const [author, setAuthor] = useState(existingPack?.author ?? "");
	const [description, setDescription] = useState(existingPack?.description ?? "");
	const [flipX, setFlipX] = useState(false);
	const [slots, setSlots] = useState(() => {
		const init = {};
		for (const k of ALL_SLOT_KEYS) init[k] = null;
		return init;
	});
	const originalSnapshot = useRef(null);
	const unread = useRef(existingPack ? null : []);
	const slotSnap = () => JSON.stringify({
		name,
		author,
		description,
		flipX,
		slots
	});
	const isDirty = !existingPack || originalSnapshot.current === null || slotSnap() !== originalSnapshot.current;
	const { showSaveDialog, triggerSave, confirmOverwrite, confirmSaveNew, cancelDialog } = useSaveWithDialog(existingPack, isDirty);
	const [activePopover, setActivePopover] = useState(null);
	const [popoverAnchor, setPopoverAnchor] = useState(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(null);
	const [loadingSlot, setLoadingSlot] = useState(null);
	useEffect(() => {
		if (!existingPack) return;
		let cancelled = false;
		(async () => {
			try {
				const detail = await api.galleryGetPackDetail(existingPack.id);
				if (cancelled || !detail?.animations) return;
				unread.current = unreadSlots(detail);
				const filled = {};
				for (const k of ALL_SLOT_KEYS) {
					const anim = detail.animations[k];
					if (anim && anim.format !== "sprite") filled[k] = {
						content: anim.content,
						format: anim.format,
						filename: `${k}.${anim.format === "lottie" ? "json" : "svg"}`
					};
					else filled[k] = null;
				}
				setSlots(filled);
				originalSnapshot.current = JSON.stringify({
					name: existingPack.name ?? "",
					author: existingPack.author ?? "",
					description: existingPack.description ?? "",
					flipX: false,
					slots: filled
				});
			} catch (err) {
				setError((err instanceof Error ? err.message : "") || i18nT("apps.mochi.errors.load_pack_data"));
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [existingPack]);
	const handleSlotClick = useCallback((key, e) => {
		if (activePopover === key) {
			setActivePopover(null);
			setPopoverAnchor(null);
		} else {
			const rect = e.currentTarget.getBoundingClientRect();
			setPopoverAnchor({
				top: rect.top,
				left: rect.left,
				width: rect.width,
				height: rect.height
			});
			setActivePopover(key);
		}
	}, [activePopover]);
	const handleSelectFile = useCallback(async (key) => {
		setLoadingSlot(key);
		setError(null);
		try {
			const result = await api.galleryImportFile();
			if (!result) {
				setLoadingSlot(null);
				return;
			}
			if (result.ok === false) {
				setError(result.error || i18nT("apps.mochi.errors.invalid_file"));
				setLoadingSlot(null);
				return;
			}
			const { content, filename, format } = result.value ?? result;
			setSlots((prev) => ({
				...prev,
				[key]: {
					content,
					filename,
					format
				}
			}));
		} catch (err) {
			setError((err instanceof Error ? err.message : "") || i18nT("apps.mochi.errors.import_file"));
		}
		setLoadingSlot(null);
	}, []);
	const handleUseSameAs = useCallback((targetKey, sourceKey) => {
		setSlots((prev) => {
			const source = prev[sourceKey];
			if (!source) return prev;
			return {
				...prev,
				[targetKey]: { ...source }
			};
		});
	}, []);
	const handleClear = useCallback((key) => {
		setSlots((prev) => ({
			...prev,
			[key]: null
		}));
	}, []);
	const missingStates = STATE_KEYS.filter((k) => !slots[k]);
	const canSave = missingStates.length === 0 && name.trim().length > 0 && isDirty;
	const doSave = useCallback(async (asNew) => {
		if (!canSave || saving) return;
		if (!unread.current || unread.current.some((k) => !slots[k])) {
			setError(i18nT("apps.mochi.errors.load_pack_data"));
			return;
		}
		setSaving(true);
		setError(null);
		try {
			const statesData = {};
			const moodsData = {};
			for (const k of STATE_KEYS) {
				const slot = slots[k];
				if (slot) statesData[k] = slot.content;
			}
			for (const k of OPTIONAL_KEYS) {
				const slot = slots[k];
				if (slot) statesData[k] = slot.content;
			}
			for (const k of MOOD_KEYS) {
				const slot = slots[k];
				if (slot) moodsData[k] = slot.content;
			}
			const format = slots["idle"]?.format ?? "svg";
			const packData = {
				meta: {
					id: asNew ? "" : existingPack?.id ?? "",
					name: name.trim(),
					author: author.trim() || i18nT("apps.mochi.editor.author_unknown"),
					description: description.trim(),
					format
				},
				states: statesData,
				moods: moodsData
			};
			const result = await api.gallerySavePack(packData);
			if (result && result.ok === false) {
				setError(result.error || i18nT("apps.mochi.errors.save"));
				setSaving(false);
				return;
			}
			onSave(result?.value ?? result);
		} catch (err) {
			setError((err instanceof Error ? err.message : "") || i18nT("apps.mochi.errors.save"));
		}
		setSaving(false);
	}, [
		canSave,
		saving,
		slots,
		name,
		author,
		description,
		existingPack,
		onSave
	]);
	return /* @__PURE__ */ jsxs("div", {
		style: S$2.root,
		children: [
			/* @__PURE__ */ jsx(PackInfoHeader, {
				title: /* @__PURE__ */ jsxs("span", {
					style: {
						display: "inline-flex",
						alignItems: "center",
						gap: 6
					},
					children: [existingPack ? /* @__PURE__ */ jsx(Pencil, { size: 13 }) : /* @__PURE__ */ jsx(Palette, { size: 13 }), existingPack ? i18nT("apps.mochi.editor.edit_title") : i18nT("apps.mochi.editor.create_title")]
				}),
				name,
				author,
				description,
				flipX,
				onNameChange: setName,
				onAuthorChange: setAuthor,
				onDescriptionChange: setDescription,
				onFlipXChange: setFlipX
			}),
			/* @__PURE__ */ jsxs("div", {
				style: S$2.body,
				children: [
					error && /* @__PURE__ */ jsxs("div", {
						style: S$2.error,
						children: [error, /* @__PURE__ */ jsx("button", {
							onClick: () => setError(null),
							"aria-label": i18nT("apps.mochi.chatPanel.dismiss"),
							style: {
								float: "right",
								background: "none",
								border: "none",
								color: "var(--danger)",
								cursor: "pointer",
								fontSize: 14
							},
							children: /* @__PURE__ */ jsx(X, { size: 13 })
						})]
					}),
					/* @__PURE__ */ jsx("div", {
						style: S$2.sectionLabel,
						children: i18nT("apps.mochi.editor.required_states")
					}),
					/* @__PURE__ */ jsx("div", {
						style: {
							fontSize: 10,
							color: "var(--text-muted)",
							marginBottom: 6,
							marginTop: -4
						},
						children: i18nT("apps.mochi.editor.size_hint")
					}),
					/* @__PURE__ */ jsx("div", {
						style: S$2.grid,
						children: STATE_KEYS.map((key) => /* @__PURE__ */ jsxs("div", {
							role: "button",
							tabIndex: 0,
							"aria-label": slotLabel(key),
							style: slotStyle(!!slots[key]),
							onClick: (e) => handleSlotClick(key, e),
							onKeyDown: (e) => {
								if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
									e.preventDefault();
									handleSlotClick(key, e);
								}
							},
							children: [loadingSlot === key ? /* @__PURE__ */ jsx("div", {
								style: S$2.slotPlaceholder,
								children: /* @__PURE__ */ jsx(LoaderCircle, {
									size: 16,
									className: "lucide-inline"
								})
							}) : /* @__PURE__ */ jsx(SlotThumbnail, { data: slots[key] }), /* @__PURE__ */ jsx("div", {
								style: S$2.slotLabel,
								children: stateLabel(key)
							})]
						}, key))
					}),
					/* @__PURE__ */ jsxs("div", {
						style: S$2.sectionLabel,
						children: [
							i18nT("apps.mochi.editor.optional_states"),
							" ",
							/* @__PURE__ */ jsx("span", {
								style: S$2.optionalTag,
								children: i18nT("apps.mochi.editor.optional")
							})
						]
					}),
					/* @__PURE__ */ jsx("div", {
						style: {
							fontSize: 10,
							color: "var(--text-muted)",
							marginBottom: 6,
							marginTop: -4
						},
						children: i18nT("apps.mochi.editor.peek_hint")
					}),
					/* @__PURE__ */ jsx("div", {
						style: S$2.grid,
						children: OPTIONAL_KEYS.map((key) => /* @__PURE__ */ jsxs("div", {
							role: "button",
							tabIndex: 0,
							"aria-label": slotLabel(key),
							style: slotStyle(!!slots[key]),
							onClick: (e) => handleSlotClick(key, e),
							onKeyDown: (e) => {
								if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
									e.preventDefault();
									handleSlotClick(key, e);
								}
							},
							children: [loadingSlot === key ? /* @__PURE__ */ jsx("div", {
								style: S$2.slotPlaceholder,
								children: /* @__PURE__ */ jsx(LoaderCircle, {
									size: 16,
									className: "lucide-inline"
								})
							}) : /* @__PURE__ */ jsx(SlotThumbnail, { data: slots[key] }), /* @__PURE__ */ jsxs("div", {
								style: S$2.slotLabel,
								children: [
									stateLabel(key),
									" ",
									/* @__PURE__ */ jsx("span", {
										style: S$2.optionalTag,
										children: i18nT("apps.mochi.editor.optional")
									})
								]
							})]
						}, key))
					}),
					/* @__PURE__ */ jsxs("div", {
						style: S$2.sectionLabel,
						children: [
							i18nT("apps.mochi.editor.moods"),
							" ",
							/* @__PURE__ */ jsx("span", {
								style: S$2.optionalTag,
								children: i18nT("apps.mochi.editor.optional")
							})
						]
					}),
					/* @__PURE__ */ jsx("div", {
						style: S$2.grid,
						children: MOOD_KEYS.map((key) => /* @__PURE__ */ jsxs("div", {
							role: "button",
							tabIndex: 0,
							"aria-label": slotLabel(key),
							style: slotStyle(!!slots[key]),
							onClick: (e) => handleSlotClick(key, e),
							onKeyDown: (e) => {
								if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
									e.preventDefault();
									handleSlotClick(key, e);
								}
							},
							children: [loadingSlot === key ? /* @__PURE__ */ jsx("div", {
								style: S$2.slotPlaceholder,
								children: /* @__PURE__ */ jsx(LoaderCircle, {
									size: 16,
									className: "lucide-inline"
								})
							}) : /* @__PURE__ */ jsx(SlotThumbnail, { data: slots[key] }), /* @__PURE__ */ jsxs("div", {
								style: S$2.slotLabel,
								children: [
									moodLabel(key),
									" ",
									/* @__PURE__ */ jsx("span", {
										style: S$2.optionalTag,
										children: i18nT("apps.mochi.editor.optional")
									})
								]
							})]
						}, key))
					})
				]
			}),
			activePopover && popoverAnchor && /* @__PURE__ */ jsx(SlotPopover, {
				slotKey: activePopover,
				slots,
				filled: !!slots[activePopover],
				anchorRect: popoverAnchor,
				onSelectFile: () => handleSelectFile(activePopover),
				onUseSameAs: (src) => handleUseSameAs(activePopover, src),
				onClear: () => handleClear(activePopover),
				onClose: () => {
					setActivePopover(null);
					setPopoverAnchor(null);
				}
			}),
			/* @__PURE__ */ jsx(EditorFooter, {
				missingStates,
				canSave,
				saving,
				onCancel,
				onSave: () => triggerSave(doSave)
			}),
			/* @__PURE__ */ jsx(SaveDialog, {
				visible: showSaveDialog,
				onOverwrite: () => confirmOverwrite(doSave),
				onSaveNew: () => confirmSaveNew(doSave),
				onCancel: cancelDialog
			})
		]
	});
};
/** The order of the rows, and how many of their columns are drawn. */
var PETDEX_ROWS = [
	{
		index: 0,
		id: "idle",
		frames: 6
	},
	{
		index: 1,
		id: "running-right",
		frames: 8
	},
	{
		index: 2,
		id: "running-left",
		frames: 8
	},
	{
		index: 3,
		id: "waving",
		frames: 4
	},
	{
		index: 4,
		id: "jumping",
		frames: 5
	},
	{
		index: 5,
		id: "failed",
		frames: 8
	},
	{
		index: 6,
		id: "waiting",
		frames: 6
	},
	{
		index: 7,
		id: "running",
		frames: 6
	},
	{
		index: 8,
		id: "review",
		frames: 6
	}
];
/**
* The row each of Mochi's animations starts from. `running-left` is left out:
* the pet mirrors `running-right` to walk the other way.
*/
var PETDEX_SLOT_ROWS = {
	idle: 0,
	walking: 1,
	thinking: 8,
	working: 7,
	error: 5,
	offline: 6,
	peeking: 3,
	peekThinking: 8,
	happy: 3,
	curious: 4,
	busy: 7,
	sleepy: 6,
	scared: 5
};
/** The grid of a sheet, and whether it is the documented one. */
function derivePetdexGrid(width, height) {
	const evenCols = width > 0 && width % 192 === 0;
	const evenRows = height > 0 && height % 208 === 0;
	const cols = evenCols ? width / 192 : 0;
	const rows = evenRows ? height / 208 : 0;
	return {
		frameWidth: 192,
		frameHeight: 208,
		cols,
		rows,
		matchesConvention: evenCols && evenRows && cols >= 8 && rows >= PETDEX_ROWS.length
	};
}
function petdexImageUri(pet) {
	return `data:${pet.imageMime};base64,${pet.imageBase64}`;
}
/**
* What the sprite importer starts from. A sheet with another grid gets no frame
* size and no rows, because rows from a wrong grid would show the wrong art.
*/
function petdexPrefill(pet, width, height) {
	const grid = derivePetdexGrid(width, height);
	const base = {
		name: pet.meta.displayName || pet.meta.id || pet.slug,
		author: "petdex.dev",
		description: pet.meta.description || i18nT("apps.mochi.petdex.imported_desc", { slug: pet.slug }),
		imageUri: petdexImageUri(pet),
		frameWidth: grid.frameWidth,
		frameHeight: grid.frameHeight,
		fps: 8,
		rowAssignments: {}
	};
	if (!grid.matchesConvention) return {
		...base,
		frameWidth: 0,
		frameHeight: 0
	};
	const rowAssignments = {};
	for (const [slot, row] of Object.entries(PETDEX_SLOT_ROWS)) if (row < grid.rows) rowAssignments[slot] = row;
	return {
		...base,
		rowAssignments
	};
}
// src/PetdexImporter.tsx
/**
* Gets a pet from PetDex: by name or link, from the ones already installed, or
* from a file. The sprite importer then maps its rows.
*/
var S$1 = {
	root: {
		display: "flex",
		flexDirection: "column",
		height: "100%",
		overflow: "hidden"
	},
	header: {
		display: "flex",
		alignItems: "center",
		gap: 8,
		padding: "10px 14px",
		borderBottom: "1px solid var(--border)",
		flexShrink: 0
	},
	title: {
		fontSize: 13,
		fontWeight: 600,
		flex: 1
	},
	body: {
		flex: 1,
		overflowY: "auto",
		padding: 14,
		display: "flex",
		flexDirection: "column",
		gap: 18
	},
	section: {
		display: "flex",
		flexDirection: "column",
		gap: 8
	},
	label: {
		fontSize: 11,
		textTransform: "uppercase",
		letterSpacing: .4,
		color: "var(--text-muted)"
	},
	hint: {
		fontSize: 11,
		color: "var(--text-muted)",
		lineHeight: 1.5
	},
	inputRow: {
		display: "flex",
		gap: 8
	},
	input: {
		flex: 1,
		background: "var(--bg-input)",
		border: "1px solid var(--border)",
		borderRadius: 6,
		padding: "6px 10px",
		color: "var(--text)",
		fontSize: 12,
		outline: "none"
	},
	btn: {
		padding: "6px 14px",
		borderRadius: 6,
		fontSize: 12,
		cursor: "pointer",
		border: "1px solid var(--border)",
		background: "var(--bg-input)",
		color: "var(--text)"
	},
	btnAccent: {
		padding: "6px 14px",
		borderRadius: 6,
		fontSize: 12,
		cursor: "pointer",
		border: "1px solid var(--accent)",
		background: "var(--accent)",
		color: "var(--accent-text)"
	},
	petRow: {
		display: "flex",
		alignItems: "center",
		gap: 10,
		padding: "8px 10px",
		borderRadius: 6,
		border: "1px solid var(--border)",
		background: "var(--bg-input)",
		cursor: "pointer",
		textAlign: "left",
		width: "100%",
		color: "var(--text)"
	},
	petName: {
		fontSize: 12,
		fontWeight: 600
	},
	petDesc: {
		fontSize: 11,
		color: "var(--text-muted)"
	},
	error: {
		fontSize: 11,
		color: "var(--danger, #e5534b)",
		background: "var(--bg-input)",
		border: "1px solid var(--danger, #e5534b)",
		borderRadius: 6,
		padding: "6px 10px"
	}
};
/** The pixel size of an image. */
function measure(uri) {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve({
			width: img.naturalWidth,
			height: img.naturalHeight
		});
		img.onerror = () => reject(/* @__PURE__ */ new Error("could not read that spritesheet"));
		img.src = uri;
	});
}
var PetdexImporter = ({ onReady, onUseFile, onCancel }) => {
	const ime = useImeGuard();
	const [slug, setSlug] = useState("");
	const byNameLabelId = useId();
	const [installed, setInstalled] = useState([]);
	const [busy, setBusy] = useState(null);
	const [error, setError] = useState(null);
	useEffect(() => {
		let alive = true;
		api?.petdexListInstalled?.().then((pets) => {
			if (alive) setInstalled(pets);
		});
		return () => {
			alive = false;
		};
	}, []);
	const take = useCallback(async (which, source) => {
		setError(null);
		setBusy(which);
		try {
			const result = await api?.petdexImport?.(which, source);
			if (!result) return setError(i18nT("apps.mochi.petdex.unavailable"));
			if (!result.ok) return setError(result.error);
			const pet = result.value;
			const { width, height } = await measure(`data:${pet.imageMime};base64,${pet.imageBase64}`);
			onReady(petdexPrefill(pet, width, height));
		} catch (err) {
			setError((err instanceof Error ? err.message : "") || i18nT("apps.mochi.petdex.failed"));
		} finally {
			setBusy(null);
		}
	}, [onReady]);
	const submitSlug = useCallback(() => {
		const value = slug.trim();
		if (value !== "") take(value, "remote");
	}, [slug, take]);
	return /* @__PURE__ */ jsxs("div", {
		style: S$1.root,
		children: [/* @__PURE__ */ jsxs("div", {
			style: S$1.header,
			children: [/* @__PURE__ */ jsx("span", {
				style: S$1.title,
				children: i18nT("apps.mochi.petdex.title")
			}), /* @__PURE__ */ jsx("button", {
				style: S$1.btn,
				onClick: onCancel,
				children: i18nT("apps.mochi.petdex.cancel")
			})]
		}), /* @__PURE__ */ jsxs("div", {
			style: S$1.body,
			children: [
				error && /* @__PURE__ */ jsx("div", {
					style: S$1.error,
					children: error
				}),
				/* @__PURE__ */ jsxs("div", {
					style: S$1.section,
					children: [
						/* @__PURE__ */ jsx("div", {
							id: byNameLabelId,
							style: S$1.label,
							children: i18nT("apps.mochi.petdex.by_name")
						}),
						/* @__PURE__ */ jsxs("div", {
							style: S$1.inputRow,
							children: [/* @__PURE__ */ jsx("input", {
								style: S$1.input,
								"aria-labelledby": byNameLabelId,
								value: slug,
								placeholder: i18nT("apps.mochi.petdex.name_placeholder"),
								onChange: (e) => setSlug(e.target.value),
								...ime.bindEnter({ onEnter: submitSlug }),
								disabled: busy !== null
							}), /* @__PURE__ */ jsx("button", {
								style: S$1.btnAccent,
								onClick: submitSlug,
								disabled: busy !== null || slug.trim() === "",
								children: busy !== null ? i18nT("apps.mochi.petdex.fetching") : i18nT("apps.mochi.petdex.fetch")
							})]
						}),
						/* @__PURE__ */ jsx("div", {
							style: S$1.hint,
							children: i18nT("apps.mochi.petdex.network_note")
						})
					]
				}),
				/* @__PURE__ */ jsxs("div", {
					style: S$1.section,
					children: [/* @__PURE__ */ jsx("div", {
						style: S$1.label,
						children: i18nT("apps.mochi.petdex.installed")
					}), installed.length === 0 ? /* @__PURE__ */ jsx("div", {
						style: S$1.hint,
						children: i18nT("apps.mochi.petdex.none_installed")
					}) : installed.map((pet) => /* @__PURE__ */ jsx("button", {
						style: S$1.petRow,
						onClick: () => void take(pet.slug, "local"),
						disabled: busy !== null,
						children: /* @__PURE__ */ jsxs("span", {
							style: {
								display: "flex",
								flexDirection: "column",
								gap: 2,
								flex: 1
							},
							children: [/* @__PURE__ */ jsx("span", {
								style: S$1.petName,
								children: pet.name
							}), pet.description && /* @__PURE__ */ jsx("span", {
								style: S$1.petDesc,
								children: pet.description
							})]
						})
					}, pet.slug))]
				}),
				/* @__PURE__ */ jsxs("div", {
					style: S$1.section,
					children: [
						/* @__PURE__ */ jsx("div", {
							style: S$1.label,
							children: i18nT("apps.mochi.petdex.own_file")
						}),
						/* @__PURE__ */ jsx("div", {
							style: S$1.hint,
							children: i18nT("apps.mochi.petdex.own_file_hint")
						}),
						/* @__PURE__ */ jsx("div", { children: /* @__PURE__ */ jsx("button", {
							style: S$1.btn,
							onClick: onUseFile,
							disabled: busy !== null,
							children: i18nT("apps.mochi.petdex.choose_file")
						}) })
					]
				})
			]
		})]
	});
};
// src/NumberField.tsx
/**
* A number input that keeps the typed text and applies its limits on blur.
*/
var inputStyle = {
	background: "var(--bg-input)",
	border: "1px solid var(--border)",
	borderRadius: 6,
	padding: "4px 8px",
	color: "var(--text)",
	fontSize: 12,
	outline: "none"
};
var NumberField = ({ label, value, min, max, onChange, width = 60, style }) => {
	const [text, setText] = useState(String(value));
	const fieldId = useId();
	const labelId = `${fieldId}-label`;
	useEffect(() => {
		setText(String(value));
	}, [value]);
	return /* @__PURE__ */ jsxs("div", {
		style,
		children: [label && /* @__PURE__ */ jsx("label", {
			id: labelId,
			htmlFor: fieldId,
			style: {
				fontSize: 11,
				color: "var(--text-muted)",
				marginBottom: 2,
				display: "block"
			},
			children: label
		}), /* @__PURE__ */ jsx("input", {
			id: fieldId,
			"aria-labelledby": label ? labelId : void 0,
			type: "number",
			value: text,
			min,
			max,
			onChange: (e) => {
				setText(e.target.value);
				const n = Number(e.target.value);
				if (!isNaN(n)) onChange(n);
			},
			onBlur: () => {
				const c = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, value));
				onChange(c);
				setText(String(c));
			},
			style: {
				...inputStyle,
				width
			}
		})]
	});
};
// src/spriteDetect.ts
/**
* Guesses a sprite sheet's frame size from its fully transparent lines.
*/
/** The most common distance between the empty lines. */
function bestInterval(positions, totalSize) {
	if (positions.length === 0) return totalSize;
	const gaps = [];
	let prev = 0;
	for (const p of positions) {
		if (p > prev) gaps.push(p - prev);
		prev = p + 1;
	}
	if (prev < totalSize) gaps.push(totalSize - prev);
	const freq = /* @__PURE__ */ new Map();
	for (const g of gaps) {
		const key = g;
		freq.set(key, (freq.get(key) || 0) + 1);
	}
	let best = totalSize;
	let bestCount = 0;
	for (const [size, count] of freq) if (count > bestCount || count === bestCount && size < best) {
		best = size;
		bestCount = count;
	}
	return best;
}
function detectFrameSize(imageData) {
	const { width, height, data } = imageData;
	const transparentCols = [];
	for (let x = 0; x < width; x++) {
		let allTransparent = true;
		for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3] > 10) {
			allTransparent = false;
			break;
		}
		if (allTransparent) transparentCols.push(x);
	}
	const transparentRows = [];
	for (let y = 0; y < height; y++) {
		let allTransparent = true;
		for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 10) {
			allTransparent = false;
			break;
		}
		if (allTransparent) transparentRows.push(y);
	}
	const colLines = findGridLines(transparentCols);
	const rowLines = findGridLines(transparentRows);
	const frameWidth = bestInterval(colLines, width);
	const frameHeight = bestInterval(rowLines, height);
	let offsetY = 0;
	for (let y = 0; y < height; y++) {
		if (!transparentRows.includes(y)) break;
		offsetY = y + 1;
	}
	return {
		frameWidth,
		frameHeight,
		offsetY
	};
}
/** The middle of each run of neighbouring positions. */
function findGridLines(positions) {
	if (positions.length === 0) return [];
	const lines = [];
	let start = positions[0];
	let end = positions[0];
	for (let i = 1; i < positions.length; i++) if (positions[i] === end + 1) end = positions[i];
	else {
		lines.push(Math.floor((start + end) / 2));
		start = positions[i];
		end = positions[i];
	}
	lines.push(Math.floor((start + end) / 2));
	return lines;
}
// src/SpriteImporter.tsx
/**
* Turns a sprite sheet into a pack: its frame size, and a row for each animation.
*/
var SpriteImporter = ({ existingPack, prefill, onDone, onCancel, saveError }) => {
	const [imgSrc, setImgSrc] = useState(prefill?.imageUri ?? null);
	const [imgW, setImgW] = useState(0);
	const [imgH, setImgH] = useState(0);
	const [frameW, setFrameW] = useState(prefill?.frameWidth || 32);
	const [frameH, setFrameH] = useState(prefill?.frameHeight || 32);
	const [fps, setFps] = useState(prefill?.fps || 8);
	const [flipX, setFlipX] = useState(false);
	const [offsetY, setOffsetY] = useState(0);
	const [rows, setRows] = useState([]);
	const slotIdBase = useId();
	const [petdexDetected, setPetdexDetected] = useState(false);
	const [assignments, setAssignments] = useState(() => {
		const init = {};
		for (const s of REQUIRED_STATES) init[s] = null;
		for (const s of OPTIONAL_STATES) init[s] = null;
		for (const m of ALL_MOODS) init[m] = null;
		for (const [slot, row] of Object.entries(prefill?.rowAssignments ?? {})) if (slot in init) init[slot] = row;
		return init;
	});
	const [name, setName] = useState(existingPack?.name || prefill?.name || "");
	const [author, setAuthor] = useState(existingPack?.author || prefill?.author || "");
	const [description, setDescription] = useState(existingPack?.description || prefill?.description || "");
	const pendingAssignments = useRef(null);
	const originalSnapshot = useRef(null);
	const readWhole = useRef(!existingPack);
	const [readError, setReadError] = useState(null);
	const snap = () => JSON.stringify({
		name,
		author,
		description,
		flipX,
		frameW,
		frameH,
		fps,
		offsetY,
		assignments
	});
	const isDirty = !existingPack || originalSnapshot.current === null || snap() !== originalSnapshot.current;
	useEffect(() => {
		if (!existingPack) return;
		api?.galleryGetPackDetail?.(existingPack.id).then(async (d) => {
			if (!d) return;
			readWhole.current = true;
			if (!d.sprite) return;
			setFrameW(d.sprite.frameWidth || 32);
			setFrameH(d.sprite.frameHeight || 32);
			setFps(d.sprite.fps || 8);
			if (d.sprite.flipX) setFlipX(true);
			if (d.sprite.offsetY) setOffsetY(d.sprite.offsetY);
			const loadedAssignments = {};
			for (const s of REQUIRED_STATES) loadedAssignments[s] = null;
			for (const s of OPTIONAL_STATES) loadedAssignments[s] = null;
			for (const m of ALL_MOODS) loadedAssignments[m] = null;
			if (d.sprite.rowAssignments) {
				const ra = d.sprite.rowAssignments;
				for (const [k, v] of Object.entries(ra)) loadedAssignments[k] = v;
			}
			pendingAssignments.current = loadedAssignments;
			originalSnapshot.current = JSON.stringify({
				name: existingPack.name || "",
				author: existingPack.author || "",
				description: existingPack.description || "",
				flipX: !!d.sprite.flipX,
				frameW: d.sprite.frameWidth || 32,
				frameH: d.sprite.frameHeight || 32,
				fps: d.sprite.fps || 8,
				offsetY: d.sprite.offsetY || 0,
				assignments: loadedAssignments
			});
			let sourceLoaded = false;
			if (d.sprite.source) {
				const b64 = await api?.galleryReadPackFile?.(existingPack.id, d.sprite.source);
				if (b64) {
					setImgSrc(`data:image/png;base64,${b64}`);
					sourceLoaded = true;
				}
			}
			if (!sourceLoaded) {
				readWhole.current = !d.sprite.source && unreadSlots(d).length === 0;
				const anims = d.animations;
				const rowMap = /* @__PURE__ */ new Map();
				const fallbackRows = [];
				const fa = {};
				for (const s of REQUIRED_STATES) fa[s] = null;
				for (const s of OPTIONAL_STATES) fa[s] = null;
				for (const m of ALL_MOODS) fa[m] = null;
				for (const [key, anim] of Object.entries(anims)) {
					const uri = anim.content.startsWith("data:") ? anim.content : `data:image/png;base64,${anim.content}`;
					if (!rowMap.has(uri)) {
						rowMap.set(uri, fallbackRows.length);
						fallbackRows.push({
							index: fallbackRows.length,
							dataUri: uri,
							frameCount: 0
						});
					}
					fa[key] = rowMap.get(uri);
				}
				setRows(fallbackRows);
				setAssignments(fa);
				pendingAssignments.current = null;
				originalSnapshot.current = JSON.stringify({
					name: existingPack.name || "",
					author: existingPack.author || "",
					description: existingPack.description || "",
					flipX: !!d.sprite.flipX,
					frameW: d.sprite.frameWidth || 32,
					frameH: d.sprite.frameHeight || 32,
					fps: d.sprite.fps || 8,
					offsetY: d.sprite.offsetY || 0,
					assignments: fa
				});
			}
		}).catch(() => {});
	}, []);
	const handleSelectFile = useCallback(async () => {
		const result = await api?.importSpriteFile?.();
		if (!result || result.ok === false) return;
		readWhole.current = true;
		setReadError(null);
		const { content, mime } = result.value ?? result;
		const uri = `data:${mime || "image/png"};base64,${content}`;
		const img = new Image();
		img.onload = () => {
			const canvas = document.createElement("canvas");
			canvas.width = img.naturalWidth;
			canvas.height = img.naturalHeight;
			const ctx = canvas.getContext("2d", { willReadFrequently: true });
			ctx.drawImage(img, 0, 0);
			const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
			const petdex = derivePetdexGrid(img.naturalWidth, img.naturalHeight);
			if (petdex.matchesConvention) {
				setFrameW(petdex.frameWidth);
				setFrameH(petdex.frameHeight);
				setFps(8);
				setOffsetY(0);
				setPetdexDetected(true);
				setAssignments((prev) => {
					const next = { ...prev };
					for (const [slot, row] of Object.entries(PETDEX_SLOT_ROWS)) if (slot in next && next[slot] == null && row < petdex.rows) next[slot] = row;
					return next;
				});
				setImgSrc(uri);
				return;
			}
			setPetdexDetected(false);
			const detected = detectFrameSize(imageData);
			if (detected.frameWidth > 0 && detected.frameWidth < img.naturalWidth) setFrameW(detected.frameWidth);
			if (detected.frameHeight > 0 && detected.frameHeight < img.naturalHeight) setFrameH(detected.frameHeight);
			if (detected.offsetY > 0) setOffsetY(detected.offsetY);
			setImgSrc(uri);
		};
		img.src = uri;
	}, []);
	useEffect(() => {
		if (!imgSrc) return;
		const img = new Image();
		const onLoad = () => {
			const iw = img.naturalWidth;
			const ih = img.naturalHeight;
			setImgW(iw);
			setImgH(ih);
			const fw = frameW || 32;
			const fh = frameH || 32;
			const effectiveH = ih - offsetY;
			const numRows = Math.ceil(effectiveH / fh);
			const cols = Math.floor(iw / fw);
			const newRows = [];
			const canvas = document.createElement("canvas");
			const ctx = canvas.getContext("2d", { willReadFrequently: true });
			for (let r = 0; r < numRows; r++) {
				const srcY = offsetY + r * fh;
				const rowH = Math.min(fh, ih - srcY);
				if (rowH <= 0) break;
				canvas.width = cols * fw;
				canvas.height = rowH;
				ctx.clearRect(0, 0, canvas.width, rowH);
				ctx.drawImage(img, 0, srcY, cols * fw, rowH, 0, 0, cols * fw, rowH);
				newRows.push({
					index: r,
					dataUri: canvas.toDataURL("image/png"),
					frameCount: cols
				});
			}
			setRows(newRows);
			if (pendingAssignments.current) {
				setAssignments(pendingAssignments.current);
				pendingAssignments.current = null;
			}
		};
		img.addEventListener("load", onLoad);
		img.src = imgSrc;
		return () => img.removeEventListener("load", onLoad);
	}, [
		imgSrc,
		frameW,
		frameH,
		offsetY
	]);
	const missingStates = REQUIRED_STATES.filter((s) => assignments[s] == null);
	const canSave = missingStates.length === 0 && name.trim().length > 0 && isDirty;
	const { showSaveDialog, triggerSave, confirmOverwrite, confirmSaveNew, cancelDialog } = useSaveWithDialog(existingPack, isDirty);
	const doSave = useCallback((asNew) => {
		if (!readWhole.current) {
			setReadError(i18nT("apps.mochi.errors.load_pack_data"));
			return;
		}
		const result = {};
		const rowAssignments = {};
		for (const [key, rowIdx] of Object.entries(assignments)) if (rowIdx != null && rows[rowIdx]) {
			result[key] = rows[rowIdx].dataUri;
			rowAssignments[key] = rowIdx;
		}
		const data = {
			name,
			author,
			description,
			frameWidth: frameW,
			frameHeight: frameH,
			fps,
			flipX,
			offsetY,
			sourceImage: imgSrc || void 0,
			assignments: result,
			rowAssignments
		};
		if (!asNew && existingPack) data.overwriteId = existingPack.id;
		onDone(data);
	}, [
		name,
		author,
		description,
		frameW,
		frameH,
		fps,
		flipX,
		offsetY,
		imgSrc,
		assignments,
		rows,
		existingPack,
		onDone
	]);
	const S = {
		container: {
			display: "flex",
			flexDirection: "column",
			height: "100%",
			color: "var(--text)",
			background: "var(--bg)"
		},
		body: {
			flex: 1,
			overflowY: "auto",
			padding: "12px 20px"
		},
		select: {
			background: "var(--bg-input)",
			border: "1px solid var(--border)",
			borderRadius: 6,
			padding: "4px 8px",
			color: "var(--text)",
			fontSize: 12,
			outline: "none"
		},
		section: { marginBottom: 12 },
		sectionLabel: {
			fontSize: 11,
			color: "var(--text-muted)",
			textTransform: "uppercase",
			letterSpacing: 1,
			marginBottom: 6
		}
	};
	const renderSlotCard = (slot, label, required) => {
		const rowIdx = assignments[slot];
		const row = rowIdx != null ? rows[rowIdx] : null;
		return /* @__PURE__ */ jsxs("div", {
			style: {
				background: "var(--bg-input)",
				borderRadius: 8,
				padding: 8,
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				gap: 4,
				border: required ? row ? "1.5px solid var(--accent)" : "1.5px dashed var(--border)" : row ? "1px solid var(--border)" : "1px dashed var(--border)"
			},
			children: [
				/* @__PURE__ */ jsx("div", {
					style: {
						width: 64,
						height: 64,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						overflow: "hidden",
						transform: flipX ? "scaleX(-1)" : "none"
					},
					children: row ? /* @__PURE__ */ jsx(SpriteRenderer, {
						src: row.dataUri,
						frameWidth: frameW,
						frameHeight: frameH,
						fps,
						displaySize: 64
					}) : /* @__PURE__ */ jsx("span", {
						style: {
							fontSize: 24,
							color: "var(--text-faint)"
						},
						children: /* @__PURE__ */ jsx(Plus, { size: 14 })
					})
				}),
				required ? /* @__PURE__ */ jsxs("label", {
					htmlFor: `${slotIdBase}-${slot}`,
					style: {
						fontSize: 11,
						fontWeight: 600,
						color: "var(--text)"
					},
					children: [label, " *"]
				}) : /* @__PURE__ */ jsx("label", {
					htmlFor: `${slotIdBase}-${slot}`,
					style: {
						fontSize: 11,
						color: "var(--text-muted)"
					},
					children: label
				}),
				/* @__PURE__ */ jsxs("select", {
					id: `${slotIdBase}-${slot}`,
					value: rowIdx ?? "",
					onChange: (e) => setAssignments((prev) => ({
						...prev,
						[slot]: e.target.value === "" ? null : Number(e.target.value)
					})),
					style: {
						...S.select,
						width: "100%",
						fontSize: 10
					},
					children: [/* @__PURE__ */ jsx("option", {
						value: "",
						children: "—"
					}), rows.map((r) => /* @__PURE__ */ jsx("option", {
						value: r.index,
						children: i18nT("apps.mochi.sprite.row_n", { n: r.index + 1 })
					}, r.index))]
				})
			]
		}, slot);
	};
	return /* @__PURE__ */ jsxs("div", {
		style: S.container,
		children: [
			/* @__PURE__ */ jsx(PackInfoHeader, {
				title: existingPack ? i18nT("apps.mochi.sprite.edit_title") : i18nT("apps.mochi.sprite.title"),
				name,
				author,
				description,
				flipX,
				onNameChange: setName,
				onAuthorChange: setAuthor,
				onDescriptionChange: setDescription,
				onFlipXChange: setFlipX
			}),
			/* @__PURE__ */ jsxs("div", {
				style: S.body,
				children: [
					/* @__PURE__ */ jsxs("div", {
						style: {
							...S.section,
							display: "flex",
							gap: 12,
							alignItems: "flex-end",
							flexWrap: "wrap"
						},
						children: [
							/* @__PURE__ */ jsxs("button", {
								onClick: handleSelectFile,
								style: {
									padding: "6px 14px",
									borderRadius: 6,
									fontSize: 12,
									cursor: "pointer",
									border: "1px solid var(--border)",
									background: "var(--bg-input)",
									color: "var(--text)",
									display: "inline-flex",
									alignItems: "center",
									gap: 6
								},
								children: [
									/* @__PURE__ */ jsx(FolderOpen, { size: 13 }),
									" ",
									imgSrc ? i18nT("apps.mochi.sprite.change_file") : i18nT("apps.mochi.sprite.select_file")
								]
							}),
							/* @__PURE__ */ jsx(NumberField, {
								label: i18nT("apps.mochi.sprite.frame_width"),
								value: frameW,
								min: 8,
								max: 512,
								onChange: setFrameW
							}),
							/* @__PURE__ */ jsx(NumberField, {
								label: i18nT("apps.mochi.sprite.frame_height"),
								value: frameH,
								min: 8,
								max: 512,
								onChange: setFrameH
							}),
							/* @__PURE__ */ jsx(NumberField, {
								label: i18nT("apps.mochi.sprite.fps"),
								value: fps,
								min: 1,
								max: 60,
								onChange: setFps
							}),
							/* @__PURE__ */ jsx(NumberField, {
								label: i18nT("apps.mochi.sprite.offset_y"),
								value: offsetY,
								onChange: setOffsetY
							})
						]
					}),
					imgSrc && /* @__PURE__ */ jsxs("div", {
						style: S.section,
						children: [/* @__PURE__ */ jsxs("div", {
							style: S.sectionLabel,
							children: [
								i18nT("apps.mochi.sprite.preview"),
								" ",
								i18nT("apps.mochi.sprite.dimensions", {
									w: imgW,
									h: imgH,
									cols: Math.floor(imgW / (frameW || 1)),
									rows: Math.floor(imgH / (frameH || 1))
								})
							]
						}), /* @__PURE__ */ jsx("div", {
							style: {
								background: "var(--bg-input)",
								borderRadius: 8,
								padding: 8,
								overflow: "auto",
								maxHeight: 250,
								position: "relative"
							},
							children: /* @__PURE__ */ jsxs("div", {
								style: {
									position: "relative",
									display: "inline-block"
								},
								children: [
									/* @__PURE__ */ jsx("img", {
										src: imgSrc,
										alt: "",
										style: {
											imageRendering: "pixelated",
											display: "block",
											maxWidth: "none",
											minWidth: 400
										}
									}),
									frameH > 0 && Array.from({ length: Math.ceil(imgH / frameH) }, (_, i) => i > 0 && /* @__PURE__ */ jsx("div", { style: {
										position: "absolute",
										left: 0,
										right: 0,
										top: `${(i * frameH + offsetY) / imgH * 100}%`,
										height: 1,
										background: "var(--accent)"
									} }, `h${i}`)),
									frameW > 0 && Array.from({ length: Math.floor(imgW / frameW) }, (_, i) => i > 0 && /* @__PURE__ */ jsx("div", { style: {
										position: "absolute",
										top: 0,
										bottom: 0,
										left: `${i * frameW / imgW * 100}%`,
										width: 1,
										background: "var(--accent)"
									} }, `v${i}`))
								]
							})
						})]
					}),
					(petdexDetected || prefill?.rowAssignments && Object.keys(prefill.rowAssignments).length > 0) && /* @__PURE__ */ jsx("div", {
						style: {
							fontSize: 11,
							color: "var(--text-muted)",
							background: "var(--bg-input)",
							border: "1px solid var(--border)",
							borderRadius: 6,
							padding: "6px 10px",
							margin: "0 0 8px"
						},
						children: i18nT("apps.mochi.sprite.petdex_prefilled")
					}),
					rows.length > 0 && /* @__PURE__ */ jsxs("div", {
						style: S.section,
						children: [/* @__PURE__ */ jsxs("div", {
							style: S.sectionLabel,
							children: [
								i18nT("apps.mochi.sprite.rows"),
								" (",
								rows.length,
								")"
							]
						}), /* @__PURE__ */ jsx("div", {
							style: {
								display: "grid",
								gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
								gap: 8
							},
							children: rows.map((row) => /* @__PURE__ */ jsxs("div", {
								style: {
									background: "var(--bg-input)",
									borderRadius: 8,
									padding: 8,
									display: "flex",
									flexDirection: "column",
									alignItems: "center",
									gap: 4
								},
								children: [
									/* @__PURE__ */ jsx("div", {
										style: {
											width: 80,
											height: 80,
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											overflow: "hidden",
											transform: flipX ? "scaleX(-1)" : "none"
										},
										children: /* @__PURE__ */ jsx(SpriteRenderer, {
											src: row.dataUri,
											frameWidth: frameW,
											frameHeight: frameH,
											fps,
											displaySize: 72
										})
									}),
									/* @__PURE__ */ jsx("span", {
										style: {
											fontSize: 11,
											color: "var(--text)",
											fontWeight: 600
										},
										children: i18nT("apps.mochi.sprite.row_n", { n: row.index + 1 })
									}),
									/* @__PURE__ */ jsx("span", {
										style: {
											fontSize: 10,
											color: "var(--text-faint)"
										},
										children: i18nT("apps.mochi.sprite.frames_short", { count: row.frameCount })
									})
								]
							}, row.index))
						})]
					}),
					rows.length > 0 && /* @__PURE__ */ jsxs("div", {
						style: S.section,
						children: [
							/* @__PURE__ */ jsx("div", {
								style: S.sectionLabel,
								children: i18nT("apps.mochi.editor.required_states")
							}),
							/* @__PURE__ */ jsx("div", {
								style: {
									display: "grid",
									gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
									gap: 8
								},
								children: REQUIRED_STATES.map((s) => renderSlotCard(s, stateLabel(s), true))
							}),
							/* @__PURE__ */ jsx("div", {
								style: {
									...S.sectionLabel,
									marginTop: 12
								},
								children: i18nT("apps.mochi.editor.optional_states")
							}),
							/* @__PURE__ */ jsx("div", {
								style: {
									fontSize: 10,
									color: "var(--text-muted)",
									marginBottom: 6,
									marginTop: -4
								},
								children: i18nT("apps.mochi.editor.peek_hint")
							}),
							/* @__PURE__ */ jsx("div", {
								style: {
									display: "grid",
									gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
									gap: 8
								},
								children: OPTIONAL_STATES.map((s) => renderSlotCard(s, stateLabel(s), false))
							}),
							/* @__PURE__ */ jsx("div", {
								style: {
									...S.sectionLabel,
									marginTop: 12
								},
								children: i18nT("apps.mochi.editor.moods")
							}),
							/* @__PURE__ */ jsx("div", {
								style: {
									display: "grid",
									gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
									gap: 8
								},
								children: ALL_MOODS.map((m) => renderSlotCard(m, moodLabel(m), false))
							})
						]
					})
				]
			}),
			/* @__PURE__ */ jsx(EditorFooter, {
				missingStates: rows.length > 0 ? missingStates : [],
				canSave,
				saveError: readError ?? saveError,
				onCancel,
				onSave: () => triggerSave(doSave)
			}),
			/* @__PURE__ */ jsx(SaveDialog, {
				visible: showSaveDialog,
				onOverwrite: () => confirmOverwrite(doSave),
				onSaveNew: () => confirmSaveNew(doSave),
				onCancel: cancelDialog
			})
		]
	});
};
// src/shared/catPresets.ts
/**
* Mochi - Cat Color Preset System
*
* Data model, validation, and registry for cat color presets.
* Pure logic — no Electron or DOM dependencies.
*/
function extractSwatches(colorMap) {
	const vals = Object.values(colorMap).filter(isValidHexColor);
	const seen = /* @__PURE__ */ new Set();
	const unique = [];
	for (const v of vals) if (!seen.has(v)) {
		seen.add(v);
		unique.push(v);
	}
	return unique.slice(0, 5);
}
function generatePresetId() {
	return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
var PresetRegistry = class {
	builtInPresets;
	customPresets;
	constructor(builtInPresets, customPresets) {
		this.builtInPresets = builtInPresets;
		this.customPresets = (customPresets ?? []).filter((p) => p && typeof p === "object" && typeof p.id === "string" && p.id);
	}
	getAllPresets() {
		return [...this.builtInPresets, ...this.customPresets];
	}
	getPresetById(id) {
		return this.getAllPresets().find((p) => p.id === id) ?? null;
	}
	getBuiltInPresets() {
		return [...this.builtInPresets];
	}
	getCustomPresets() {
		return [...this.customPresets];
	}
	addCustomPreset(preset) {
		const id = generatePresetId();
		this.customPresets.push({
			...preset,
			id,
			builtIn: false
		});
		return id;
	}
	removeCustomPreset(id) {
		if (this.builtInPresets.some((p) => p.id === id)) return false;
		const idx = this.customPresets.findIndex((p) => p.id === id);
		if (idx === -1) return false;
		this.customPresets.splice(idx, 1);
		return true;
	}
};
// src/ColorCustomizer.tsx
/**
* The cat's colours: ready-made and saved presets, and a picker for each part.
*/
/** The body part each of the cat's colours paints. */
var BODY_PART_KEYS = {
	"#F9A85F": "apps.mochi.color.body_fur",
	"#F18D50": "apps.mochi.color.ears_shadow",
	"#EB8849": "apps.mochi.color.chin_legs",
	"#E98649": "apps.mochi.color.belly",
	"#FCD9B3": "apps.mochi.color.tummy_paws",
	"#F49681": "apps.mochi.color.inner_ear",
	"#F5E6CB": "apps.mochi.color.paws",
	"#522210": "apps.mochi.color.outlines",
	"#522214": "apps.mochi.color.body_outline",
	"#391F19": "apps.mochi.color.shadows"
};
var CS = {
	root: { marginTop: 16 },
	error: {
		position: "sticky",
		top: 0,
		zIndex: 1,
		padding: "10px 14px",
		borderRadius: 8,
		fontSize: 12,
		background: "var(--bg-elevated)",
		border: "1px solid rgba(239,83,80,0.3)",
		color: "var(--danger)"
	},
	section: {
		fontSize: 11,
		color: "var(--text-muted)",
		textTransform: "uppercase",
		letterSpacing: 1,
		marginBottom: 8,
		marginTop: 12
	},
	presetGrid: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
		gap: 8,
		marginBottom: 12
	},
	presetCard: (active) => ({
		borderRadius: 8,
		textAlign: "center",
		border: active ? "2px solid var(--accent)" : "1px solid var(--border)",
		background: active ? "var(--accent-glow)" : "var(--bg-input)",
		transition: "border-color 150ms"
	}),
	presetSelect: (hasDelete) => ({
		display: "block",
		width: "100%",
		padding: hasDelete ? "6px 6px 0" : 6,
		border: "none",
		borderRadius: 7,
		background: "none",
		color: "inherit",
		font: "inherit",
		textAlign: "center",
		cursor: "pointer"
	}),
	presetThumb: {
		width: 56,
		height: 56,
		objectFit: "contain",
		borderRadius: 6,
		margin: "0 auto 4px"
	},
	presetName: {
		fontSize: 10,
		fontWeight: 500,
		lineHeight: 1.3
	},
	btnRow: {
		display: "flex",
		gap: 8,
		marginTop: 12,
		flexWrap: "wrap"
	},
	btn: {
		padding: "6px 14px",
		borderRadius: 8,
		border: "1px solid var(--border)",
		background: "var(--bg-input)",
		color: "var(--text)",
		cursor: "pointer",
		fontSize: 12
	},
	deleteBtn: {
		background: "none",
		border: "none",
		borderRadius: 4,
		color: "var(--danger)",
		cursor: "pointer",
		fontSize: 10,
		marginTop: 2,
		position: "relative"
	}
};
function PresetCard({ preset, active, svgContent, onClick, onDelete, deleteLabel }) {
	const previewUri = useMemo(() => {
		const cm = preset.colorMap;
		if (!cm || Object.keys(cm).length === 0) return toDataUri(svgContent);
		return toDataUri(applySvgColorMap(svgContent, cm));
	}, [preset.colorMap, svgContent]);
	const displayName = presetDisplayName(preset);
	return /* @__PURE__ */ jsxs("div", {
		style: {
			...CS.presetCard(active),
			paddingBottom: onDelete ? 6 : 0,
			position: "relative"
		},
		children: [/* @__PURE__ */ jsxs("button", {
			type: "button",
			"aria-pressed": active,
			style: CS.presetSelect(!!onDelete),
			onClick,
			children: [
				/* @__PURE__ */ jsx("img", {
					src: previewUri,
					alt: "",
					style: CS.presetThumb,
					draggable: false
				}),
				/* @__PURE__ */ jsx("span", {
					style: {
						...CS.presetName,
						display: "block"
					},
					children: displayName
				}),
				/* @__PURE__ */ jsx("span", {
					"aria-hidden": "true",
					style: {
						position: "absolute",
						inset: 0
					}
				})
			]
		}), onDelete && /* @__PURE__ */ jsx("button", {
			type: "button",
			style: CS.deleteBtn,
			onClick: onDelete,
			children: deleteLabel
		})]
	});
}
/** Every colour faded except one, to show the part it paints. */
function buildHighlightMap(allColors, highlightSrc, targetColor) {
	const faded = "#FAFAFA";
	const fadedDark = "#ECECEC";
	const darkColors = /* @__PURE__ */ new Set([
		"#522210",
		"#522214",
		"#391F19"
	]);
	const map = {};
	for (const c of allColors) map[c] = c === highlightSrc ? targetColor : darkColors.has(c) ? fadedDark : faded;
	return map;
}
function ColorEditorCard({ sourceColor, targetColor, bodyPart, svgContent, allColors, onChange }) {
	const highlightUri = useMemo(() => {
		return toDataUri(applySvgColorMap(svgContent, buildHighlightMap(allColors, sourceColor, targetColor)));
	}, [
		sourceColor,
		targetColor,
		svgContent,
		allColors
	]);
	const swatchId = useId();
	const labelId = `${swatchId}-label`;
	return /* @__PURE__ */ jsxs("div", {
		style: {
			padding: 6,
			borderRadius: 8,
			textAlign: "center",
			border: "1px solid var(--border)",
			background: "var(--bg-input)"
		},
		children: [
			/* @__PURE__ */ jsx("img", {
				src: highlightUri,
				alt: "",
				style: CS.presetThumb,
				draggable: false
			}),
			/* @__PURE__ */ jsx("label", {
				id: labelId,
				htmlFor: swatchId,
				style: {
					fontSize: 10,
					color: "var(--text-muted)",
					marginBottom: 4,
					display: "block"
				},
				children: bodyPart
			}),
			/* @__PURE__ */ jsx("input", {
				id: swatchId,
				"aria-labelledby": labelId,
				type: "color",
				value: targetColor,
				onChange: (e) => onChange(e.target.value),
				style: {
					width: 36,
					height: 20,
					border: "none",
					padding: 0,
					cursor: "pointer",
					borderRadius: 4
				}
			})
		]
	});
}
var ColorCustomizerPanel = ({ idleSvgContent }) => {
	const ime = useImeGuard();
	const [colorMap, setColorMap] = useState({});
	const [registry, setRegistry] = useState(() => new PresetRegistry(BUILT_IN_CAT_PRESETS));
	const [activePresetId, setActivePresetId] = useState(null);
	const [showSaveForm, setShowSaveForm] = useState(false);
	const saveTriggerRef = useRef(null);
	const restoreSaveFocusRef = useRef(false);
	const closeSaveForm = useCallback(() => {
		restoreSaveFocusRef.current = true;
		setShowSaveForm(false);
	}, []);
	useLayoutEffect(() => {
		if (showSaveForm || !restoreSaveFocusRef.current) return;
		restoreSaveFocusRef.current = false;
		const at = document.activeElement;
		if (at === null || at === document.body) saveTriggerRef.current?.focus({ preventScroll: true });
	}, [showSaveForm]);
	const [saveNameInput, setSaveNameInput] = useState("");
	const sourceColors = useMemo(() => extractSvgColors(idleSvgContent), [idleSvgContent]);
	const [error, setError] = useState(null);
	const report = (err) => setError((err instanceof Error ? err.message : "") || i18nT("apps.mochi.errors.save"));
	const stored = useRef({
		map: null,
		presets: null
	});
	const readMap = useCallback(async () => {
		const map = await api?.presetsGetColorMap?.("default-mochi") ?? {};
		if (stored.current.map === null) {
			stored.current.map = map;
			setColorMap(map);
		}
		return stored.current.map;
	}, []);
	const readPresets = useCallback(async () => {
		const presets = await api?.presetsLoadCustom?.() ?? [];
		if (stored.current.presets === null) {
			stored.current.presets = presets;
			setRegistry(new PresetRegistry(BUILT_IN_CAT_PRESETS, presets));
		}
		return stored.current.presets;
	}, []);
	useEffect(() => {
		readMap().catch(() => {});
		readPresets().catch(() => {});
	}, [readMap, readPresets]);
	const saveMap = useCallback(async (change, presetId) => {
		setError(null);
		try {
			const before = stored.current.map ?? await readMap();
			const next = change(before);
			stored.current.map = next;
			setColorMap(next);
			setActivePresetId(presetId);
			try {
				await api?.gallerySetColorMap?.("default-mochi", next);
			} catch (err) {
				if (stored.current.map === next) {
					stored.current.map = before;
					setColorMap(before);
					setActivePresetId(null);
				}
				throw err;
			}
		} catch (err) {
			report(err);
		}
	}, [readMap]);
	const savePresets = useCallback(async (change) => {
		setError(null);
		try {
			const next = new PresetRegistry(BUILT_IN_CAT_PRESETS, stored.current.presets ?? await readPresets());
			change(next);
			const presets = next.getCustomPresets();
			await api?.presetsSaveCustom?.(presets);
			stored.current.presets = presets;
			setRegistry(next);
			return true;
		} catch (err) {
			report(err);
			return false;
		}
	}, [readPresets]);
	const applyPreset = (preset) => saveMap(() => preset.colorMap, preset.id);
	const handleColorChange = (sourceColor, targetColor) => saveMap((map) => ({
		...map,
		[sourceColor]: targetColor
	}), null);
	const handleReset = () => saveMap(() => ({}), null);
	const handleSaveAsPreset = async () => {
		const name = saveNameInput.trim();
		if (!name) return;
		const swatches = extractSwatches(colorMap);
		if (swatches.length < 2) swatches.push(...Object.values(colorMap).slice(0, 2 - swatches.length));
		if (!await savePresets((next) => {
			next.addCustomPreset({
				name,
				description: "",
				colorMap,
				swatches
			});
		})) return;
		setSaveNameInput("");
		closeSaveForm();
	};
	const handleDeletePreset = async (id) => {
		if (!await savePresets((next) => {
			next.removeCustomPreset(id);
		})) return;
		setActivePresetId((active) => active === id ? null : active);
	};
	return /* @__PURE__ */ jsxs("div", {
		style: CS.root,
		children: [
			error && /* @__PURE__ */ jsx("div", {
				role: "alert",
				style: CS.error,
				children: error
			}),
			/* @__PURE__ */ jsx("div", {
				style: CS.section,
				children: i18nT("apps.mochi.color.presets")
			}),
			/* @__PURE__ */ jsx("div", {
				style: CS.presetGrid,
				children: registry.getAllPresets().map((p) => /* @__PURE__ */ jsx(PresetCard, {
					preset: p,
					active: activePresetId === p.id,
					svgContent: idleSvgContent,
					onClick: () => applyPreset(p),
					onDelete: !p.builtIn ? () => handleDeletePreset(p.id) : void 0,
					deleteLabel: i18nT("apps.mochi.color.delete")
				}, p.id))
			}),
			/* @__PURE__ */ jsx("div", {
				style: CS.section,
				children: i18nT("apps.mochi.color.manual")
			}),
			/* @__PURE__ */ jsxs("div", {
				style: CS.presetGrid,
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						padding: 6,
						borderRadius: 8,
						textAlign: "center",
						border: "2px solid var(--accent)",
						background: "var(--accent-glow)"
					},
					children: [/* @__PURE__ */ jsx("img", {
						src: Object.keys(colorMap).length > 0 ? toDataUri(applySvgColorMap(idleSvgContent, colorMap)) : toDataUri(idleSvgContent),
						alt: i18nT("apps.mochi.color.final"),
						style: CS.presetThumb,
						draggable: false
					}), /* @__PURE__ */ jsx("div", {
						style: {
							fontSize: 10,
							fontWeight: 600
						},
						children: i18nT("apps.mochi.color.current_effect")
					})]
				}), sourceColors.map((src) => /* @__PURE__ */ jsx(ColorEditorCard, {
					sourceColor: src,
					targetColor: colorMap[src] || src,
					bodyPart: BODY_PART_KEYS[src] ? i18nT(BODY_PART_KEYS[src]) : src,
					svgContent: idleSvgContent,
					allColors: sourceColors,
					onChange: (color) => handleColorChange(src, color)
				}, src))]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: CS.btnRow,
				children: [/* @__PURE__ */ jsx("button", {
					style: CS.btn,
					onClick: handleReset,
					children: i18nT("apps.mochi.color.reset")
				}), !showSaveForm ? /* @__PURE__ */ jsx("button", {
					ref: saveTriggerRef,
					style: CS.btn,
					onClick: () => setShowSaveForm(true),
					children: i18nT("apps.mochi.color.save_preset")
				}) : /* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 6,
						alignItems: "center"
					},
					children: [
						/* @__PURE__ */ jsx("input", {
							type: "text",
							value: saveNameInput,
							onChange: (e) => setSaveNameInput(e.target.value),
							...ime.bindEnter({
								onEnter: handleSaveAsPreset,
								onEscape: closeSaveForm
							}),
							"aria-label": i18nT("apps.mochi.color.prompt_name"),
							placeholder: i18nT("apps.mochi.color.prompt_name"),
							autoFocus: true,
							style: {
								padding: "5px 10px",
								borderRadius: 6,
								border: "1px solid var(--border)",
								background: "var(--bg-input)",
								color: "var(--text)",
								fontSize: 12,
								width: 140,
								outline: "none"
							}
						}),
						/* @__PURE__ */ jsx("button", {
							"aria-label": i18nT("apps.mochi.color.save_preset"),
							style: {
								...CS.btn,
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center"
							},
							onClick: handleSaveAsPreset,
							disabled: !saveNameInput.trim(),
							children: /* @__PURE__ */ jsx(Check, { size: 14 })
						}),
						/* @__PURE__ */ jsx("button", {
							"aria-label": i18nT("apps.mochi.editor.cancel"),
							style: {
								...CS.btn,
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center"
							},
							onClick: () => {
								setSaveNameInput("");
								closeSaveForm();
							},
							children: /* @__PURE__ */ jsx(X, { size: 14 })
						})
					]
				})]
			})
		]
	});
};
// src/GalleryPanel.tsx
/**
* The Avatars window: every pack with its art, its details, and the ways to
* choose, import, edit, export and delete one.
*/
var S = {
	root: {
		width: "100%",
		height: "100%",
		background: "var(--bg)",
		color: "var(--text)",
		display: "flex",
		flexDirection: "column",
		fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
		overflow: "hidden"
	},
	header: {
		display: "flex",
		alignItems: "center",
		gap: 10,
		padding: "14px 20px",
		borderBottom: "1px solid var(--border)",
		background: "var(--header-bg)",
		backdropFilter: "blur(12px)",
		flexShrink: 0
	},
	title: {
		fontSize: 15,
		fontWeight: 600,
		flex: 1
	},
	headerBtn: {
		padding: "6px 14px",
		borderRadius: 8,
		border: "1px solid var(--border)",
		background: "var(--bg-input)",
		color: "var(--text)",
		cursor: "pointer",
		fontSize: 12,
		whiteSpace: "nowrap",
		transition: "background 150ms"
	},
	headerBtnAccent: {
		padding: "6px 14px",
		borderRadius: 8,
		border: "none",
		background: "var(--accent)",
		color: "var(--accent-text)",
		cursor: "pointer",
		fontSize: 12,
		fontWeight: 600,
		whiteSpace: "nowrap",
		transition: "opacity 150ms"
	},
	body: {
		flex: 1,
		overflowY: "auto",
		padding: 20
	},
	grid: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
		gap: 14
	},
	card: (isActive, isSelected) => ({
		background: "var(--bg-elevated)",
		borderRadius: 12,
		border: isActive ? "2px solid var(--accent)" : isSelected ? "2px solid var(--border-focus)" : "1px solid var(--border)",
		padding: isActive || isSelected ? 11 : 12,
		cursor: "pointer",
		transition: "border-color 150ms, box-shadow 150ms",
		boxShadow: isActive ? "0 0 12px var(--accent-glow)" : "none",
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		gap: 8
	}),
	thumbnail: {
		width: 80,
		height: 80,
		objectFit: "contain",
		borderRadius: 8,
		background: "var(--bg-input)"
	},
	cardName: {
		fontSize: 13,
		fontWeight: 600,
		textAlign: "center",
		lineHeight: 1.3
	},
	cardAuthor: {
		fontSize: 11,
		color: "var(--text-muted)",
		textAlign: "center"
	},
	badge: (type) => ({
		fontSize: 10,
		padding: "2px 8px",
		borderRadius: 10,
		background: type === "built-in" ? "var(--accent-glow)" : "var(--bg-input)",
		color: type === "built-in" ? "var(--accent)" : "var(--text-muted)",
		border: `1px solid ${type === "built-in" ? "var(--accent)" : "var(--border)"}`,
		fontWeight: 500
	}),
	activeBadge: {
		fontSize: 10,
		padding: "2px 8px",
		borderRadius: 10,
		background: "var(--success)",
		color: "#000",
		fontWeight: 600,
		marginLeft: 6
	},
	detailOverlay: {
		position: "fixed",
		inset: 0,
		background: "rgba(0,0,0,0.5)",
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		zIndex: 100
	},
	detailPanel: {
		background: "var(--bg)",
		borderRadius: 16,
		border: "1px solid var(--border)",
		width: "90%",
		maxWidth: 680,
		maxHeight: "85vh",
		overflowY: "auto",
		padding: 24,
		boxShadow: "0 8px 32px var(--shadow)"
	},
	detailHeader: {
		display: "flex",
		alignItems: "center",
		gap: 12,
		marginBottom: 20
	},
	detailTitle: {
		fontSize: 16,
		fontWeight: 600,
		flex: 1
	},
	closeBtn: {
		background: "none",
		border: "none",
		color: "var(--text-muted)",
		cursor: "pointer",
		fontSize: 20,
		padding: "4px 8px",
		borderRadius: 6,
		lineHeight: 1
	},
	animGrid: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
		gap: 10,
		marginBottom: 20
	},
	animCell: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		gap: 4
	},
	animThumb: {
		width: 64,
		height: 64,
		objectFit: "contain",
		borderRadius: 8,
		background: "var(--bg-input)",
		border: "1px solid var(--border)"
	},
	animLabel: {
		fontSize: 10,
		color: "var(--text-muted)",
		textAlign: "center"
	},
	sectionLabel: {
		fontSize: 11,
		color: "var(--text-muted)",
		textTransform: "uppercase",
		letterSpacing: 1,
		marginBottom: 8,
		marginTop: 16
	},
	btnRow: {
		display: "flex",
		gap: 8,
		marginTop: 16,
		flexWrap: "wrap"
	},
	actionBtn: {
		padding: "8px 18px",
		borderRadius: 8,
		border: "1px solid var(--border)",
		background: "var(--bg-input)",
		color: "var(--text)",
		cursor: "pointer",
		fontSize: 12,
		transition: "background 150ms"
	},
	applyBtn: {
		padding: "8px 18px",
		borderRadius: 8,
		border: "none",
		background: "var(--accent)",
		color: "var(--accent-text)",
		cursor: "pointer",
		fontSize: 12,
		fontWeight: 600,
		transition: "opacity 150ms"
	},
	dangerBtn: {
		padding: "8px 18px",
		borderRadius: 8,
		border: "1px solid var(--danger)",
		background: "transparent",
		color: "var(--danger)",
		cursor: "pointer",
		fontSize: 12,
		transition: "background 150ms"
	},
	loading: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		height: "100%",
		color: "var(--text-muted)",
		fontSize: 13
	},
	error: {
		padding: "12px 16px",
		borderRadius: 8,
		background: "rgba(239,83,80,0.1)",
		border: "1px solid rgba(239,83,80,0.3)",
		color: "var(--danger)",
		fontSize: 12,
		marginBottom: 16
	}
};
function WithIcon({ icon: Icon, children, size = 13 }) {
	return /* @__PURE__ */ jsxs("span", {
		style: {
			display: "inline-flex",
			alignItems: "center",
			gap: 6
		},
		children: [/* @__PURE__ */ jsx(Icon, { size }), children]
	});
}
function AnimThumbnail({ content, format, size = 64, spriteConfig, colorMap, flipX }) {
	const mirror = flipX === true ? "scaleX(-1)" : "none";
	if (format === "svg" && content) {
		const processed = colorMap && Object.keys(colorMap).length > 0 ? applySvgColorMap(content, colorMap) : content;
		return /* @__PURE__ */ jsx("img", {
			src: toDataUri(processed),
			alt: "",
			style: {
				...S.animThumb,
				width: size,
				height: size,
				transform: mirror
			}
		});
	}
	if (format === "lottie" && content) return /* @__PURE__ */ jsx("div", {
		style: {
			...S.animThumb,
			width: size,
			height: size,
			overflow: "hidden",
			transform: mirror
		},
		children: /* @__PURE__ */ jsx(LottieRenderer, {
			animationData: content,
			width: size,
			height: size
		})
	});
	if (format === "sprite" && content) {
		const src = content.startsWith("data:") ? content : `data:image/png;base64,${content}`;
		const fw = spriteConfig?.frameWidth || 32;
		const fh = spriteConfig?.frameHeight || 32;
		return /* @__PURE__ */ jsx("div", {
			style: {
				...S.animThumb,
				width: size,
				height: size,
				overflow: "hidden",
				imageRendering: "pixelated",
				transform: mirror
			},
			children: /* @__PURE__ */ jsx(SpriteRenderer, {
				src,
				frameWidth: fw,
				frameHeight: fh,
				fps: spriteConfig?.fps || 6,
				displaySize: size
			})
		});
	}
	console.warn("[mochi] animation thumbnail has no usable art", {
		format,
		contentLength: content?.length ?? 0,
		contentHead: typeof content === "string" ? content.slice(0, 24) : String(content)
	});
	return /* @__PURE__ */ jsx("div", {
		style: {
			...S.animThumb,
			width: size,
			height: size,
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			fontSize: size * .35,
			color: "var(--text-faint)"
		},
		children: /* @__PURE__ */ jsx(Plus, { size: 16 })
	});
}
function PackCard({ pack, isActive, isSelected, onClick, thumbnailContent, spriteConfig, colorMap, flipX }) {
	return /* @__PURE__ */ jsxs("div", {
		role: "button",
		tabIndex: 0,
		"aria-pressed": isSelected,
		style: S.card(isActive, isSelected),
		onClick,
		onKeyDown: (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				onClick();
			}
		},
		children: [
			thumbnailContent ? /* @__PURE__ */ jsx(AnimThumbnail, {
				content: thumbnailContent,
				format: pack.format,
				size: 80,
				spriteConfig,
				colorMap: pack.id === "default-mochi" ? colorMap : null,
				flipX
			}) : /* @__PURE__ */ jsx("div", {
				style: {
					...S.thumbnail,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					color: "var(--text-muted)"
				},
				children: /* @__PURE__ */ jsx(Cat, { size: 28 })
			}),
			/* @__PURE__ */ jsx("div", {
				style: S.cardName,
				children: pack.name
			}),
			/* @__PURE__ */ jsx("div", {
				style: S.cardAuthor,
				children: pack.author
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 4
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: S.badge(pack.type),
					children: pack.type === "built-in" ? i18nT("apps.mochi.gallery.built_in") : i18nT("apps.mochi.gallery.custom")
				}), isActive && /* @__PURE__ */ jsx("span", {
					style: S.activeBadge,
					children: /* @__PURE__ */ jsx(WithIcon, {
						icon: Check,
						size: 11,
						children: i18nT("apps.mochi.gallery.active")
					})
				})]
			})
		]
	});
}
var NON_TEXT_INPUTS = /* @__PURE__ */ new Set([
	"button",
	"checkbox",
	"color",
	"file",
	"image",
	"radio",
	"range",
	"reset",
	"submit"
]);
/** A field where Escape belongs to the typing, not to the sheet. */
function isTextEntry(el) {
	if (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
	return el.tagName === "INPUT" && !NON_TEXT_INPUTS.has(el.type);
}
function DetailPanel({ detail, isActive, onClose, onApply, onExport, onEdit, onDelete, colorMap }) {
	const { meta, animations } = detail;
	const sc = detail.sprite;
	const mirror = detail.flipX ?? sc?.flipX;
	const [showColorCustomizer, setShowColorCustomizer] = useState(false);
	const titleId = useId();
	const dialogRef = useRef(null);
	useDialogFocusTrap(dialogRef, onClose, { handleEscape: false });
	const ime = useImeGuard();
	const onDialogKeyDown = (e) => {
		if (e.key !== "Escape" || ime.isComposing(e)) return;
		if (isTextEntry(e.target)) return;
		onClose();
	};
	const isDefaultMochi = meta.id === "default-mochi";
	const thumbColorMap = isDefaultMochi ? colorMap : null;
	const stateEntries = REQUIRED_STATES.map((s) => ({
		key: s,
		label: stateLabel(s),
		anim: animations[s],
		required: true
	}));
	const optionalEntries = OPTIONAL_STATES.filter((s) => animations[s]).map((s) => ({
		key: s,
		label: stateLabel(s),
		anim: animations[s],
		required: false
	}));
	const moodEntries = ALL_MOODS.filter((m) => animations[m]).map((m) => ({
		key: m,
		label: moodLabel(m),
		anim: animations[m],
		required: false
	}));
	return /* @__PURE__ */ jsx("div", {
		role: "presentation",
		style: S.detailOverlay,
		onClick: onClose,
		children: /* @__PURE__ */ jsxs("div", {
			ref: dialogRef,
			role: "dialog",
			"aria-modal": "true",
			"aria-labelledby": titleId,
			style: S.detailPanel,
			onClick: (e) => e.stopPropagation(),
			onKeyDown: onDialogKeyDown,
			children: [
				/* @__PURE__ */ jsxs("div", {
					style: S.detailHeader,
					children: [
						/* @__PURE__ */ jsxs("div", {
							style: { flex: 1 },
							children: [
								/* @__PURE__ */ jsx("div", {
									id: titleId,
									style: S.detailTitle,
									children: meta.name
								}),
								/* @__PURE__ */ jsxs("div", {
									style: {
										fontSize: 12,
										color: "var(--text-muted)",
										marginTop: 2
									},
									children: [
										meta.author,
										" · ",
										meta.format.toUpperCase()
									]
								}),
								meta.description && /* @__PURE__ */ jsx("div", {
									style: {
										fontSize: 12,
										color: "var(--text-muted)",
										marginTop: 4,
										fontStyle: "italic"
									},
									children: meta.description
								})
							]
						}),
						/* @__PURE__ */ jsx("span", {
							style: S.badge(meta.type),
							children: meta.type === "built-in" ? i18nT("apps.mochi.gallery.built_in") : i18nT("apps.mochi.gallery.custom")
						}),
						isActive && /* @__PURE__ */ jsx("span", {
							style: S.activeBadge,
							children: /* @__PURE__ */ jsx(WithIcon, {
								icon: Check,
								size: 11,
								children: i18nT("apps.mochi.gallery.active")
							})
						}),
						/* @__PURE__ */ jsx("button", {
							style: S.closeBtn,
							onClick: onClose,
							"aria-label": i18nT("apps.mochi.watchPanel.close"),
							children: /* @__PURE__ */ jsx(X, { size: 13 })
						})
					]
				}),
				isDefaultMochi && /* @__PURE__ */ jsxs("button", {
					onClick: () => setShowColorCustomizer(!showColorCustomizer),
					"aria-expanded": showColorCustomizer,
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						margin: "0 0 12px",
						padding: "6px 14px",
						borderRadius: 20,
						border: showColorCustomizer ? "1px solid var(--accent)" : "1px solid var(--border)",
						background: showColorCustomizer ? "var(--accent-glow)" : "var(--bg-input)",
						color: showColorCustomizer ? "var(--accent)" : "var(--text)",
						cursor: "pointer",
						fontSize: 12,
						fontWeight: 500,
						transition: "all 200ms ease"
					},
					children: [
						/* @__PURE__ */ jsx(Palette, { size: 13 }),
						/* @__PURE__ */ jsx(ChevronDown, {
							size: 13,
							style: {
								transition: "transform 200ms",
								transform: showColorCustomizer ? "rotate(180deg)" : "none"
							}
						}),
						showColorCustomizer ? i18nT("apps.mochi.color.hide_btn") : i18nT("apps.mochi.color.customize_btn")
					]
				}),
				isDefaultMochi && animations.idle && /* @__PURE__ */ jsx("div", {
					style: { display: showColorCustomizer ? void 0 : "none" },
					children: /* @__PURE__ */ jsx(ColorCustomizerPanel, { idleSvgContent: animations.idle.content })
				}),
				/* @__PURE__ */ jsx("div", {
					style: S.sectionLabel,
					children: i18nT("apps.mochi.gallery.states")
				}),
				/* @__PURE__ */ jsx("div", {
					style: S.animGrid,
					children: [...stateEntries, ...optionalEntries].map(({ key, label, anim }) => /* @__PURE__ */ jsxs("div", {
						style: S.animCell,
						children: [anim ? /* @__PURE__ */ jsx(AnimThumbnail, {
							content: anim.content,
							format: anim.format,
							spriteConfig: sc,
							colorMap: thumbColorMap,
							flipX: mirror
						}) : /* @__PURE__ */ jsx("div", {
							style: {
								...S.animThumb,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								color: "var(--text-faint)",
								fontSize: 11
							},
							children: "—"
						}), /* @__PURE__ */ jsx("div", {
							style: S.animLabel,
							children: label
						})]
					}, key))
				}),
				moodEntries.length > 0 && /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx("div", {
					style: S.sectionLabel,
					children: i18nT("apps.mochi.gallery.moods")
				}), /* @__PURE__ */ jsx("div", {
					style: S.animGrid,
					children: moodEntries.map(({ key, label, anim }) => /* @__PURE__ */ jsxs("div", {
						style: S.animCell,
						children: [anim ? /* @__PURE__ */ jsx(AnimThumbnail, {
							content: anim.content,
							format: anim.format,
							spriteConfig: sc,
							colorMap: thumbColorMap,
							flipX: mirror
						}) : /* @__PURE__ */ jsx("div", {
							style: {
								...S.animThumb,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								color: "var(--text-faint)",
								fontSize: 11
							},
							children: "—"
						}), /* @__PURE__ */ jsx("div", {
							style: S.animLabel,
							children: label
						})]
					}, key))
				})] }),
				/* @__PURE__ */ jsxs("div", {
					style: S.btnRow,
					children: [!isActive && /* @__PURE__ */ jsx("button", {
						style: S.applyBtn,
						onClick: onApply,
						children: /* @__PURE__ */ jsx(WithIcon, {
							icon: Sparkles,
							children: i18nT("apps.mochi.gallery.apply")
						})
					}), meta.type === "custom" && /* @__PURE__ */ jsxs(Fragment$1, { children: [
						/* @__PURE__ */ jsx("button", {
							style: S.actionBtn,
							onClick: onExport,
							children: /* @__PURE__ */ jsx(WithIcon, {
								icon: Package,
								children: i18nT("apps.mochi.gallery.export")
							})
						}),
						/* @__PURE__ */ jsx("button", {
							style: S.actionBtn,
							onClick: onEdit,
							children: /* @__PURE__ */ jsx(WithIcon, {
								icon: Pencil,
								children: i18nT("apps.mochi.gallery.edit")
							})
						}),
						/* @__PURE__ */ jsx("button", {
							style: S.dangerBtn,
							onClick: onDelete,
							children: /* @__PURE__ */ jsx(WithIcon, {
								icon: Trash2,
								children: i18nT("apps.mochi.gallery.delete")
							})
						})
					] })]
				})
			]
		})
	});
}
var GalleryPanel = () => {
	const { confirm: askConfirm, confirmDialog } = useInlineStyledConfirm();
	const [packs, setPacks] = useState([]);
	const [activePackId, setActivePackId] = useState("");
	const [selectedPackId, setSelectedPackId] = useState(null);
	const [detail, setDetail] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [packSaveError, setPackSaveError] = useState(null);
	const [mode, setMode] = useState("gallery");
	const [editingPack, setEditingPack] = useState(void 0);
	const [thumbs, setThumbs] = useState({});
	const [prefill, setPrefill] = useState(void 0);
	const [spriteConfigs, setSpriteConfigs] = useState({});
	const [flips, setFlips] = useState({});
	const [mochiColorMap, setMochiColorMap] = useState(null);
	const fetchPacks = useCallback(async () => {
		try {
			const list = await api.galleryListPacks();
			setPacks(list);
			const thumbMap = {};
			const scMap = {};
			const flipMap = {};
			for (const p of list) try {
				const d = await api.galleryGetPackDetail(p.id);
				if (d?.animations?.idle) thumbMap[p.id] = d.animations.idle.content;
				if (d?.sprite) scMap[p.id] = d.sprite;
				if ((d?.flipX ?? d?.sprite?.flipX) === true) flipMap[p.id] = true;
			} catch {}
			setThumbs(thumbMap);
			setSpriteConfigs(scMap);
			setFlips(flipMap);
		} catch (err) {
			setError(err?.message || i18nT("apps.mochi.errors.load_packs"));
		}
	}, []);
	const fetchActiveId = useCallback(async () => {
		try {
			const cfg = await api.getMochiConfig();
			setActivePackId(resolveActivePackId(cfg));
			const cm = await api?.presetsGetColorMap?.("default-mochi").catch(() => void 0);
			setMochiColorMap(cm && Object.keys(cm).length > 0 ? cm : null);
		} catch {
			setActivePackId("default-mochi");
		}
	}, []);
	useEffect(() => {
		let cancelled = false;
		(async () => {
			setLoading(true);
			await Promise.all([fetchPacks(), fetchActiveId()]);
			if (!cancelled) setLoading(false);
		})();
		return () => {
			cancelled = true;
		};
	}, [fetchPacks, fetchActiveId]);
	useEffect(() => {
		const offActive = api.onGalleryActiveChanged((data) => {
			if (data?.packId) setActivePackId(data.packId);
			else fetchActiveId();
		});
		const offPacks = api.onGalleryPacksChanged(() => {
			fetchPacks();
		});
		const offColor = api.onColorMapChanged?.((data) => {
			if (data.packId === "default-mochi") setMochiColorMap(data.colorMap && Object.keys(data.colorMap).length > 0 ? data.colorMap : null);
		});
		return () => {
			offActive();
			offPacks();
			offColor?.();
		};
	}, [fetchActiveId, fetchPacks]);
	const handleCardClick = useCallback(async (packId) => {
		if (selectedPackId === packId) {
			setSelectedPackId(null);
			setDetail(null);
			return;
		}
		setSelectedPackId(packId);
		setError(null);
		try {
			const d = await api.galleryGetPackDetail(packId);
			if (d === null) {
				setError(i18nT("apps.mochi.errors.load_pack_detail"));
				setDetail(null);
				return;
			}
			setDetail({
				meta: d.meta,
				animations: d.animations,
				sprite: d.sprite,
				flipX: d.flipX
			});
		} catch (err) {
			setError(err?.message || i18nT("apps.mochi.errors.load_pack_detail"));
			setDetail(null);
		}
	}, [selectedPackId]);
	const handleApply = useCallback(async () => {
		if (!detail) return;
		try {
			const result = await api.gallerySetActive(detail.meta.id);
			if (result && !result.ok) {
				setError(result.error || i18nT("apps.mochi.errors.apply_pack"));
				return;
			}
			setActivePackId(detail.meta.id);
		} catch (err) {
			setError(err?.message || i18nT("apps.mochi.errors.apply_pack"));
		}
	}, [detail]);
	const [toast, setToast] = useState(null);
	const [toastFading, setToastFading] = useState(false);
	const showToast = (msg) => {
		setToast(msg);
		setToastFading(false);
		setTimeout(() => setToastFading(true), 2e3);
		setTimeout(() => {
			setToast(null);
			setToastFading(false);
		}, 2500);
	};
	const handleExport = useCallback(async () => {
		if (!detail) return;
		try {
			const result = await api.galleryExport(detail.meta.id);
			if (!result) return;
			if (result.ok) showToast(i18nT("apps.mochi.gallery.export_success"));
			else setError(result.error || i18nT("apps.mochi.errors.export"));
		} catch (err) {
			setError(err?.message || i18nT("apps.mochi.errors.export"));
		}
	}, [detail]);
	const handleEdit = useCallback(() => {
		if (!detail) return;
		setEditingPack(detail.meta);
		setSelectedPackId(null);
		setDetail(null);
		setMode(detail.meta.format === "sprite" ? "sprite" : "editor");
	}, [detail]);
	const handleDelete = useCallback(async () => {
		if (!detail) return;
		const packId = detail.meta.id;
		if (!await askConfirm({
			title: i18nT("apps.mochi.gallery.delete_confirm", { name: detail.meta.name }),
			confirmLabel: i18nT("apps.mochi.gallery.delete")
		})) return;
		try {
			const result = await api.galleryDelete(packId);
			if (result && !result.ok) {
				setError(result.error || i18nT("apps.mochi.errors.delete"));
				return;
			}
			setSelectedPackId(null);
			setDetail(null);
			fetchPacks();
		} catch (err) {
			setError(err?.message || i18nT("apps.mochi.errors.delete"));
		}
	}, [
		askConfirm,
		detail,
		fetchPacks
	]);
	const handleImportBundle = useCallback(async () => {
		try {
			const result = await api.galleryImportBundle();
			if (!result) return;
			if (!result.ok) {
				setError(result.error || i18nT("apps.mochi.errors.import"));
				return;
			}
			showToast(i18nT("apps.mochi.gallery.import_success"));
		} catch (err) {
			setError(err?.message || i18nT("apps.mochi.errors.import"));
		}
	}, []);
	const handleCreateNew = useCallback(() => {
		setEditingPack(void 0);
		setMode("editor");
	}, []);
	if (mode === "editor") return /* @__PURE__ */ jsx(PackEditor, {
		existingPack: editingPack,
		onSave: () => {
			showToast(i18nT(editingPack ? "apps.mochi.editor.save_success" : "apps.mochi.editor.create_success"));
			setMode("gallery");
			setEditingPack(void 0);
			fetchPacks();
		},
		onCancel: () => {
			setMode("gallery");
			setEditingPack(void 0);
		}
	});
	if (mode === "petdex") return /* @__PURE__ */ jsx(PetdexImporter, {
		onReady: (next) => {
			setPrefill(next);
			setEditingPack(void 0);
			setMode("sprite");
		},
		onUseFile: () => {
			setPrefill(void 0);
			setEditingPack(void 0);
			setMode("sprite");
		},
		onCancel: () => setMode("gallery")
	});
	if (mode === "sprite") return /* @__PURE__ */ jsx(SpriteImporter, {
		existingPack: editingPack,
		prefill,
		saveError: packSaveError,
		onDone: async (result) => {
			setPackSaveError(null);
			const res = await api?.gallerySaveSpritePack?.(result);
			if (!res?.ok) {
				setPackSaveError(res?.error || i18nT("apps.mochi.errors.create_sprite_pack"));
				return;
			}
			showToast(i18nT(editingPack ? "apps.mochi.editor.save_success" : "apps.mochi.editor.create_success"));
			const packId = result.overwriteId || res.packId;
			if (packId && packId === activePackId) api?.gallerySetActive?.(packId);
			fetchPacks();
			setPrefill(void 0);
			setMode("gallery");
		},
		onCancel: () => {
			setPackSaveError(null);
			setPrefill(void 0);
			setMode("gallery");
		}
	});
	return /* @__PURE__ */ jsxs("div", {
		style: S.root,
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: S.header,
				children: [
					/* @__PURE__ */ jsx("span", {
						style: S.title,
						children: /* @__PURE__ */ jsx(WithIcon, {
							icon: Palette,
							size: 15,
							children: i18nT("apps.mochi.gallery.title")
						})
					}),
					/* @__PURE__ */ jsx("button", {
						style: S.headerBtn,
						onClick: handleImportBundle,
						children: /* @__PURE__ */ jsx(WithIcon, {
							icon: Download,
							children: i18nT("apps.mochi.gallery.import_bundle")
						})
					}),
					/* @__PURE__ */ jsx("button", {
						style: S.headerBtnAccent,
						onClick: () => setMode("petdex"),
						children: /* @__PURE__ */ jsx(WithIcon, {
							icon: Plus,
							children: i18nT("apps.mochi.petdex.title")
						})
					}),
					/* @__PURE__ */ jsx("button", {
						style: S.headerBtnAccent,
						onClick: () => {
							setEditingPack(void 0);
							setPrefill(void 0);
							setMode("sprite");
						},
						children: /* @__PURE__ */ jsx(WithIcon, {
							icon: Plus,
							children: i18nT("apps.mochi.sprite.title")
						})
					}),
					/* @__PURE__ */ jsx("button", {
						style: S.headerBtnAccent,
						onClick: handleCreateNew,
						children: /* @__PURE__ */ jsx(WithIcon, {
							icon: Plus,
							children: i18nT("apps.mochi.gallery.create_new")
						})
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: S.body,
				children: [
					toast && /* @__PURE__ */ jsx("div", {
						style: {
							padding: "8px 14px",
							borderRadius: 8,
							background: "rgba(76,175,80,0.15)",
							border: "1px solid rgba(76,175,80,0.3)",
							color: "var(--text)",
							fontSize: 12,
							marginBottom: 8,
							animation: toastFading ? "toastOut 0.5s forwards" : "toastIn 0.3s ease-out"
						},
						children: toast
					}),
					error && /* @__PURE__ */ jsxs("div", {
						style: S.error,
						children: [/* @__PURE__ */ jsx("span", { children: error }), /* @__PURE__ */ jsx("button", {
							onClick: () => setError(null),
							"aria-label": i18nT("apps.mochi.chatPanel.dismiss"),
							style: {
								float: "right",
								background: "none",
								border: "none",
								color: "var(--danger)",
								cursor: "pointer",
								fontSize: 14
							},
							children: /* @__PURE__ */ jsx(X, { size: 13 })
						})]
					}),
					loading ? /* @__PURE__ */ jsx("div", {
						style: S.loading,
						children: i18nT("apps.mochi.gallery.loading")
					}) : packs.length === 0 ? /* @__PURE__ */ jsx("div", {
						style: S.loading,
						children: i18nT("apps.mochi.gallery.empty")
					}) : /* @__PURE__ */ jsx("div", {
						style: S.grid,
						children: packs.map((pack) => /* @__PURE__ */ jsx(PackCard, {
							pack,
							isActive: pack.id === activePackId,
							isSelected: pack.id === selectedPackId,
							onClick: () => handleCardClick(pack.id),
							thumbnailContent: thumbs[pack.id],
							spriteConfig: spriteConfigs[pack.id],
							colorMap: mochiColorMap,
							flipX: flips[pack.id]
						}, pack.id))
					})
				]
			}),
			detail && selectedPackId && /* @__PURE__ */ jsx(DetailPanel, {
				detail,
				isActive: detail.meta.id === activePackId,
				onClose: () => {
					setSelectedPackId(null);
					setDetail(null);
				},
				onApply: handleApply,
				onExport: handleExport,
				onEdit: handleEdit,
				onDelete: handleDelete,
				colorMap: mochiColorMap
			}),
			confirmDialog
		]
	});
};
// src/entries/avatar.tsx
/**
* The Avatars window: choose, import, draw and recolour Mochi's appearance.
*/
function AvatarWindow() {
	return /* @__PURE__ */ jsx(WindowRoot, {
		title: "Choose your companion",
		children: /* @__PURE__ */ jsx(PanelErrorBoundary, { children: /* @__PURE__ */ jsx(GalleryPanel, {}) })
	});
}
export { AvatarWindow as default };
