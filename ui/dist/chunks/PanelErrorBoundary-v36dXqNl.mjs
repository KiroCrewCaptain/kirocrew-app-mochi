import { f as i18nT } from "./builtinPacks-DJRSko--.mjs";
import { Component } from "react";
import { PawPrint } from "lucide-react";
import { jsx, jsxs } from "react/jsx-runtime";
// src/PanelErrorBoundary.tsx
/**
* Catches a render error in a Mochi window, logs it, and offers to load the
* content again in place of an empty window.
*/
function Fallback({ onRetry }) {
	return /* @__PURE__ */ jsxs("div", {
		role: "alert",
		style: {
			height: "100%",
			display: "flex",
			flexDirection: "column",
			alignItems: "center",
			justifyContent: "center",
			gap: 10,
			padding: 24,
			textAlign: "center",
			background: "var(--bg, #16161e)",
			color: "var(--text, #e6e6ef)"
		},
		children: [
			/* @__PURE__ */ jsx("div", {
				style: { color: "var(--text-muted, #9a9aa8)" },
				"aria-hidden": "true",
				children: /* @__PURE__ */ jsx(PawPrint, { size: 22 })
			}),
			/* @__PURE__ */ jsx("div", {
				style: { fontWeight: 600 },
				children: i18nT("apps.mochi.error.panel_title")
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 12,
					color: "var(--text-muted, #9a9aa8)",
					maxWidth: 260
				},
				children: i18nT("apps.mochi.error.panel_body")
			}),
			/* @__PURE__ */ jsx("button", {
				onClick: onRetry,
				style: {
					marginTop: 4,
					background: "var(--accent, #7c6cff)",
					color: "var(--accent-text, #fff)",
					border: "none",
					borderRadius: 6,
					padding: "5px 14px",
					fontSize: 12,
					fontWeight: 600,
					cursor: "pointer"
				},
				children: i18nT("apps.mochi.error.panel_retry")
			})
		]
	});
}
var PanelErrorBoundary = class extends Component {
	state = {
		attempt: 0,
		error: null
	};
	static getDerivedStateFromError(error) {
		return { error };
	}
	componentDidCatch(error, info) {
		console.error("[mochi] panel render crashed:", error, info.componentStack);
	}
	handleRetry = () => {
		this.setState((s) => ({
			attempt: s.attempt + 1,
			error: null
		}));
	};
	render() {
		if (this.state.error) return /* @__PURE__ */ jsx(Fallback, { onRetry: this.handleRetry });
		return /* @__PURE__ */ jsx("div", {
			style: { display: "contents" },
			children: this.props.children
		}, this.state.attempt);
	}
};
export { PanelErrorBoundary as t };
