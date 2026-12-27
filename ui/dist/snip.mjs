import { t as OverlayRoot } from "./chunks/WindowRoot-BDURuYOv.mjs";
import { n as PANEL, u as reportScreenshot } from "./chunks/useOverlay-D8TFebrZ.mjs";
import { t as offerPicture } from "./chunks/handOver-NkD9DyTE.mjs";
import { l as i18nT } from "./chunks/builtinPacks-BQiUOSnO.mjs";
import { t as useDialogFocusTrap } from "./chunks/useDialogFocusTrap-8_C9Jc-M.mjs";
import { n as useEscapeLayer, t as ESCAPE_PRIORITY } from "./chunks/useEscapeLayer-BYJa4_Ne.mjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
// src/snip/capture.ts
var clamp = (v, max) => Math.min(Math.max(v, 0), max);
/** The whole pixels a drag from one point to the other touches, inside *bounds*. */
function dragBox(from, to, bounds) {
	const x = clamp(Math.floor(Math.min(from.x, to.x)), bounds.width);
	const y = clamp(Math.floor(Math.min(from.y, to.y)), bounds.height);
	return {
		x,
		y,
		width: clamp(Math.ceil(Math.max(from.x, to.x)), bounds.width) - x,
		height: clamp(Math.ceil(Math.max(from.y, to.y)), bounds.height) - y
	};
}
/** `null` when the person said no, the system refused, or no frame came. */
async function captureScreen() {
	const scale = window.devicePixelRatio || 1;
	let stream;
	try {
		stream = await navigator.mediaDevices.getDisplayMedia({ video: {
			width: { ideal: Math.round(window.screen.width * scale) },
			height: { ideal: Math.round(window.screen.height * scale) },
			frameRate: { ideal: 5 }
		} });
	} catch {
		return null;
	}
	try {
		const video = document.createElement("video");
		video.muted = true;
		video.srcObject = stream;
		await video.play();
		const canvas = document.createElement("canvas");
		canvas.width = video.videoWidth;
		canvas.height = video.videoHeight;
		canvas.getContext("2d")?.drawImage(video, 0, 0);
		return canvas;
	} catch {
		return null;
	} finally {
		for (const track of stream.getTracks()) track.stop();
	}
}
/** Rejects when it could not be encoded. */
function cutOut(frame, { x, y, width, height }) {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	canvas.getContext("2d")?.drawImage(frame, x, y, width, height, 0, 0, width, height);
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (blob) resolve(blob);
			else reject(/* @__PURE__ */ new Error("the picture could not be encoded"));
		}, "image/png");
	});
}
// src/snip/SnipSurface.tsx
/** The captured frame over the whole display: the area dragged over it is the picture, on release. */
/** A smaller drag is a slip of the hand. */
var MIN_PX = 6;
var fit = {
	maxWidth: "90vw",
	maxHeight: "80vh"
};
function SnipSurface({ frame, onPicture, onCancel }) {
	const dialog = useRef(null);
	const surface = useRef(null);
	const [from, setFrom] = useState(null);
	const [box, setBox] = useState(null);
	const latest = useRef(box);
	const draw = (next) => {
		latest.current = next;
		setBox(next);
	};
	const src = useMemo(() => frame.toDataURL(), [frame]);
	useDialogFocusTrap(dialog, onCancel, { handleEscape: false });
	useEscapeLayer(true, () => onCancel(), ESCAPE_PRIORITY.dialog);
	const point = (e) => {
		const at = surface.current.getBoundingClientRect();
		return {
			x: e.clientX - at.left,
			y: e.clientY - at.top,
			width: at.width,
			height: at.height
		};
	};
	const release = useCallback(() => {
		setFrom(null);
		const dragged = latest.current;
		latest.current = null;
		const shown = surface.current?.getBoundingClientRect();
		if (!shown || !dragged || dragged.width < MIN_PX || dragged.height < MIN_PX) {
			setBox(null);
			return;
		}
		const scale = frame.width / (shown.width || frame.width);
		cutOut(frame, {
			x: Math.round(dragged.x * scale),
			y: Math.round(dragged.y * scale),
			width: Math.round(dragged.width * scale),
			height: Math.round(dragged.height * scale)
		}).then(onPicture, onCancel);
	}, [
		frame,
		onPicture,
		onCancel
	]);
	useEffect(() => {
		if (!from) return;
		window.addEventListener("mouseup", release);
		return () => window.removeEventListener("mouseup", release);
	}, [from, release]);
	return /* @__PURE__ */ jsxs("div", {
		ref: dialog,
		role: "dialog",
		"aria-modal": "true",
		"aria-label": i18nT("components.snipOverlay.crop_screen_capture"),
		style: {
			position: "fixed",
			inset: 0,
			display: "flex",
			flexDirection: "column",
			alignItems: "center",
			justifyContent: "center",
			gap: 16,
			background: "rgba(0,0,0,0.5)",
			cursor: "crosshair"
		},
		children: [/* @__PURE__ */ jsxs("div", {
			ref: surface,
			"data-testid": "snip-surface",
			"aria-label": i18nT("components.snipOverlay.drag_to_select_the_screen_region_to_capture"),
			onMouseDown: (e) => {
				setFrom(point(e));
				draw(null);
			},
			onMouseMove: (e) => {
				if (!from) return;
				const to = point(e);
				draw(dragBox(from, to, to));
			},
			style: {
				position: "relative",
				...fit
			},
			children: [/* @__PURE__ */ jsx("img", {
				src,
				alt: i18nT("components.snipOverlay.screen_capture_drag_the_area_you_want_it_attache"),
				draggable: false,
				style: {
					display: "block",
					pointerEvents: "none",
					...fit
				}
			}), box && box.width > 0 && box.height > 0 && /* @__PURE__ */ jsx("div", {
				"data-testid": "snip-box",
				style: {
					position: "absolute",
					left: box.x,
					top: box.y,
					width: box.width,
					height: box.height,
					pointerEvents: "none",
					border: "2px solid var(--accent)",
					background: "color-mix(in srgb, var(--accent) 10%, transparent)"
				}
			})]
		}), /* @__PURE__ */ jsxs("div", {
			style: {
				display: "flex",
				alignItems: "center",
				gap: 12,
				fontSize: 12,
				color: "#e0e0e0"
			},
			children: [i18nT("components.snipOverlay.drag_to_capture_an_area_release_to_attach_esc_to"), /* @__PURE__ */ jsx("button", {
				type: "button",
				onClick: onCancel,
				"aria-label": i18nT("components.snipOverlay.cancel_screen_snip"),
				style: {
					height: 32,
					padding: "0 12px",
					borderRadius: 8,
					fontSize: 13,
					cursor: "pointer",
					color: "inherit",
					background: "none",
					border: "1px solid rgba(255,255,255,0.3)"
				},
				children: i18nT("components.snipOverlay.cancel")
			})]
		})]
	});
}
// src/entries/snip.tsx
/**
* The snip window: it takes a picture of the screen as it opens, shows itself once it
* has one, and gives the dragged area to the chat window. Every way out closes it.
*/
/** It covers the screen, so it never stays longer than this. */
var LIFETIME_MS = 9e4;
function Snip({ bridge }) {
	const [frame, setFrame] = useState(null);
	const endOffer = useRef(() => {});
	const close = useCallback(() => bridge.close(), [bridge]);
	useEffect(() => {
		let alive = true;
		const timer = setTimeout(close, LIFETIME_MS);
		captureScreen().then((taken) => {
			if (!alive) return;
			if (taken) setFrame(taken);
			else close();
		});
		return () => {
			alive = false;
			clearTimeout(timer);
			endOffer.current();
		};
	}, [close]);
	useEffect(() => {
		if (!frame) {
			bridge.setHitRegions([]);
			return;
		}
		bridge.setHitRegions([{
			x: 0,
			y: 0,
			width: window.innerWidth,
			height: window.innerHeight
		}]);
		bridge.ready();
		bridge.setFocusable(true);
	}, [bridge, frame]);
	const give = useCallback((picture) => {
		setFrame(null);
		bridge.setFocusable(false);
		bridge.open(PANEL);
		endOffer.current = offerPicture(picture, () => {
			reportScreenshot();
			close();
		});
	}, [bridge, close]);
	return frame && /* @__PURE__ */ jsx(SnipSurface, {
		frame,
		onPicture: give,
		onCancel: close
	});
}
function SnipWindow() {
	return /* @__PURE__ */ jsx(OverlayRoot, {
		ready: false,
		children: (bridge) => /* @__PURE__ */ jsx(Snip, { bridge })
	});
}
export { SnipWindow as default };
