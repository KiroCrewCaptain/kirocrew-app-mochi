import { A as updateSettings, M as appFetch, N as setTransport, a as isBuiltinPack, c as currentLocale, i as builtinPackMetas, l as i18nT, o as resolveActivePackId, r as builtinPackDetail, u as setLanguageOverride, w as getSettings } from "./builtinPacks-BQiUOSnO.mjs";
import { useAppApi, useAppEvents, useLanguageGeneration } from "@kirocrew/app-sdk";
import { Fragment, useEffect, useState } from "react";
import { X } from "lucide-react";
import { jsx, jsxs } from "react/jsx-runtime";
// src/host/injectCss.ts
/**
* Put a stylesheet into the document once. An app bundle is one ES module with
* no stylesheet beside it, so a `.css` file is read as text and added here.
*/
function injectCss(id, css) {
	const elementId = `mochi-style-${id}`;
	if (document.getElementById(elementId)) return;
	const style = document.createElement("style");
	style.id = elementId;
	style.textContent = css;
	document.head.appendChild(style);
}
// src/desktop/bridge.ts
/** The host's bridge, or `null` outside a window the desktop app hosts. */
function desktopBridge() {
	const raw = window.kirocrewDesktopWindow;
	if (!raw || typeof raw !== "object") return null;
	return typeof raw.level === "number" ? raw : null;
}
var listeners = {
	settings: /* @__PURE__ */ new Set(),
	packs: /* @__PURE__ */ new Set()
};
function onChange(change, cb) {
	listeners[change].add(cb);
	return () => {
		listeners[change].delete(cb);
	};
}
/** Tell this window's listeners alone. */
function noteChange(change) {
	for (const cb of [...listeners[change]]) cb();
}
function announceChange(change) {
	noteChange(change);
	desktopBridge()?.broadcast?.({ changed: change });
}
/** Hear the other windows' changes over *bridge*. */
function listenForChanges(bridge) {
	return bridge.onMessage?.((_from, message) => {
		const changed = message?.changed;
		if (changed === "settings" || changed === "packs") noteChange(changed);
	}) ?? (() => {});
}
var closeRequest = null;
/** Decide what the title bar's close button does, until the returned call. */
function onCloseRequest(cb) {
	closeRequest = cb;
	return () => {
		if (closeRequest === cb) closeRequest = null;
	};
}
/** Close this window, or ask the page first when it has something to say. */
function requestClose() {
	if (closeRequest) closeRequest();
	else desktopBridge()?.close();
}
// src/packDetail.ts
/**
* An appearance pack with its art, in the shape every window draws from: a
* stored manifest names files, and here each slot carries the file's content.
*/
var SPRITE_MIME = {
	png: "image/png",
	webp: "image/webp",
	gif: "image/gif",
	jpg: "image/jpeg",
	jpeg: "image/jpeg"
};
function packFileUrl(packId, filename) {
	return `/api/apps/mochi/packs/${encodeURIComponent(packId)}/file/${encodeURIComponent(filename)}`;
}
function extension(filename) {
	return filename.split(".").pop()?.toLowerCase() ?? "";
}
function packFileFormat(filename) {
	const ext = extension(filename);
	if (ext === "json") return "lottie";
	return ext in SPRITE_MIME ? "sprite" : "svg";
}
/** Bytes as base64, in chunks so a large sheet stays within the argument limit. */
function toBase64(buffer) {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
	return btoa(binary);
}
/** Text for an SVG or a Lottie clip, a `data:` URI for a sprite sheet. */
async function packFileContent(res, filename) {
	if (packFileFormat(filename) !== "sprite") return res.text();
	return `data:${SPRITE_MIME[extension(filename)]};base64,${toBase64(await res.arrayBuffer())}`;
}
/** The slots the pack names a file for whose art could not be read. */
function unreadSlots(detail) {
	return Object.entries({
		...detail.states,
		...detail.moods
	}).filter(([slot, filename]) => filename && !(slot in detail.animations)).map(([slot]) => slot);
}
/** `null` when the pack has no readable manifest. */
async function resolvePackDetail(packId) {
	const builtin = builtinPackDetail(packId);
	if (builtin !== null) return builtin;
	const res = await appFetch(`/api/apps/mochi/packs/${encodeURIComponent(packId)}`);
	const manifest = res.ok ? await res.json() : null;
	if (!manifest) return null;
	const slots = {
		...manifest.states,
		...manifest.moods
	};
	const animations = {};
	await Promise.all(Object.entries(slots).map(async ([slot, filename]) => {
		if (typeof filename !== "string" || filename === "") return;
		try {
			const file = await appFetch(packFileUrl(packId, filename));
			if (!file.ok) return;
			animations[slot] = {
				content: await packFileContent(file, filename),
				format: packFileFormat(filename)
			};
		} catch {}
	}));
	return {
		...manifest,
		animations
	};
}
// src/shared/builtInCatPresets.ts
/**
* The ten cat coats the colour panel offers.
*/
var BUILT_IN_PRESET_NAME_KEY = {
	"orange-tabby": "apps.mochi.preset.orange_tabby",
	tuxedo: "apps.mochi.preset.tuxedo",
	calico: "apps.mochi.preset.calico",
	"russian-blue": "apps.mochi.preset.russian_blue",
	siamese: "apps.mochi.preset.siamese",
	"british-shorthair": "apps.mochi.preset.british_shorthair",
	white: "apps.mochi.preset.white",
	black: "apps.mochi.preset.black",
	tabby: "apps.mochi.preset.tabby",
	ragdoll: "apps.mochi.preset.ragdoll"
};
function preset(id, description, colorMap, swatches) {
	return {
		id,
		name: BUILT_IN_PRESET_NAME_KEY[id],
		description,
		colorMap,
		swatches,
		builtIn: true
	};
}
/** A built-in preset's translated name, or the name the person gave their own. */
function presetDisplayName(preset) {
	const k = preset.id;
	return preset.builtIn && BUILT_IN_PRESET_NAME_KEY[k] ? i18nT(BUILT_IN_PRESET_NAME_KEY[k]) : preset.name;
}
var BUILT_IN_CAT_PRESETS = [
	preset("orange-tabby", "", {
		"#F9A85F": "#F9A85F",
		"#F18D50": "#F18D50",
		"#EB8849": "#EB8849",
		"#E98649": "#E98649",
		"#FCD9B3": "#FCD9B3",
		"#F49681": "#F49681",
		"#F5E6CB": "#F5E6CB",
		"#522210": "#522210",
		"#522214": "#522214",
		"#391F19": "#391F19"
	}, [
		"#F9A85F",
		"#F18D50",
		"#FCD9B3"
	]),
	preset("tuxedo", "", {
		"#F9A85F": "#2C2C2C",
		"#F18D50": "#1A1A1A",
		"#EB8849": "#1A1A1A",
		"#E98649": "#1A1A1A",
		"#FCD9B3": "#F5F5F5",
		"#F49681": "#FFB6C1",
		"#F5E6CB": "#FFFFFF",
		"#522210": "#0D0D0D",
		"#522214": "#0D0D0D",
		"#391F19": "#000000"
	}, [
		"#2C2C2C",
		"#F5F5F5",
		"#FFFFFF"
	]),
	preset("calico", "", {
		"#F9A85F": "#F5F0E8",
		"#F18D50": "#E8943A",
		"#EB8849": "#3D3D3D",
		"#E98649": "#E8943A",
		"#FCD9B3": "#FFFAF5",
		"#F49681": "#FFB6C1",
		"#F5E6CB": "#FFFAF5",
		"#522210": "#2B1810",
		"#522214": "#2B1810",
		"#391F19": "#1A0F0A"
	}, [
		"#F5F0E8",
		"#E8943A",
		"#3D3D3D"
	]),
	preset("russian-blue", "", {
		"#F9A85F": "#8BA4B8",
		"#F18D50": "#7090A8",
		"#EB8849": "#607E96",
		"#E98649": "#7090A8",
		"#FCD9B3": "#C0D4E4",
		"#F49681": "#B8A0B0",
		"#F5E6CB": "#D0E0EC",
		"#522210": "#283848",
		"#522214": "#283848",
		"#391F19": "#182830"
	}, [
		"#8BA4B8",
		"#C0D4E4",
		"#283848"
	]),
	preset("siamese", "", {
		"#F9A85F": "#F5E8D0",
		"#F18D50": "#6B4832",
		"#EB8849": "#4A3020",
		"#E98649": "#6B4832",
		"#FCD9B3": "#FFF5E8",
		"#F49681": "#D4A0A0",
		"#F5E6CB": "#FFF8F0",
		"#522210": "#2A1810",
		"#522214": "#2A1810",
		"#391F19": "#1A0E08"
	}, [
		"#F5E8D0",
		"#6B4832",
		"#2A1810"
	]),
	preset("british-shorthair", "", {
		"#F9A85F": "#9898A8",
		"#F18D50": "#808090",
		"#EB8849": "#707080",
		"#E98649": "#808090",
		"#FCD9B3": "#C8C8D4",
		"#F49681": "#C0A8B0",
		"#F5E6CB": "#D4D4DE",
		"#522210": "#383840",
		"#522214": "#383840",
		"#391F19": "#282830"
	}, [
		"#9898A8",
		"#C8C8D4",
		"#383840"
	]),
	preset("white", "", {
		"#F9A85F": "#F8F8F8",
		"#F18D50": "#EFEFEF",
		"#EB8849": "#E8E8E8",
		"#E98649": "#EFEFEF",
		"#FCD9B3": "#FFFFFF",
		"#F49681": "#FFD0D0",
		"#F5E6CB": "#FFFFFF",
		"#522210": "#8A7A7A",
		"#522214": "#8A7A7A",
		"#391F19": "#6B5B5B"
	}, [
		"#F8F8F8",
		"#FFFFFF",
		"#8A7A7A"
	]),
	preset("black", "", {
		"#F9A85F": "#2A2A2A",
		"#F18D50": "#1E1E1E",
		"#EB8849": "#151515",
		"#E98649": "#1E1E1E",
		"#FCD9B3": "#3D3D3D",
		"#F49681": "#8B5A5A",
		"#F5E6CB": "#4A4A4A",
		"#522210": "#0A0A0A",
		"#522214": "#0A0A0A",
		"#391F19": "#000000"
	}, [
		"#2A2A2A",
		"#3D3D3D",
		"#0A0A0A"
	]),
	preset("tabby", "", {
		"#F9A85F": "#8C6840",
		"#F18D50": "#785830",
		"#EB8849": "#684828",
		"#E98649": "#785830",
		"#FCD9B3": "#C8A878",
		"#F49681": "#C09080",
		"#F5E6CB": "#D4B890",
		"#522210": "#2E1808",
		"#522214": "#2E1808",
		"#391F19": "#1E1004"
	}, [
		"#8C6840",
		"#C8A878",
		"#2E1808"
	]),
	preset("ragdoll", "", {
		"#F9A85F": "#EDE0D4",
		"#F18D50": "#A08068",
		"#EB8849": "#886850",
		"#E98649": "#A08068",
		"#FCD9B3": "#FFF0E0",
		"#F49681": "#E0A8B0",
		"#F5E6CB": "#FFF5EA",
		"#522210": "#4A3428",
		"#522214": "#4A3428",
		"#391F19": "#342018"
	}, [
		"#EDE0D4",
		"#A08068",
		"#4A3428"
	])
];
// src/mochiApi.ts
/**
* What Mochi's windows ask for, in one place: the packs, colours and settings
* behind the app's own routes, the file pickers, and the changes other windows
* announce. A call a button waits on answers a `Result`, so a refusal has a
* reason to show.
*/
var API = "/api/apps/mochi";
function postJson(path, body) {
	return appFetch(`${API}${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body)
	});
}
function reason(err, fallback) {
	return {
		ok: false,
		error: err instanceof Error ? err.message : fallback
	};
}
/** The stored settings, or `undefined` when they cannot be read. */
async function getMochiConfig() {
	return getSettings().catch(() => void 0);
}
/** The colours of *packId*: its own map, else the cat preset chosen for it. */
async function presetsGetColorMap(packId) {
	return colorMapOf(await getSettings(), packId);
}
function colorMapOf(config, packId) {
	const maps = config.colorMaps;
	const own = maps?.[packId] ?? maps?.["default-mochi"];
	if (own !== void 0 && Object.keys(own).length > 0) return own;
	return BUILT_IN_CAT_PRESETS.find((preset) => preset.id === config.catPreset)?.colorMap;
}
/** Save one pack's colours and keep the others'. */
async function gallerySetColorMap(packId, map) {
	const { colorMaps } = await getSettings();
	await updateSettings({ colorMaps: {
		...colorMaps,
		[packId]: map
	} });
	announceChange("settings");
}
async function presetsLoadCustom() {
	return (await getSettings()).customPresets ?? [];
}
/** Replace the person's presets. *presets* starts from a list that was read. */
async function presetsSaveCustom(presets) {
	await updateSettings({ customPresets: presets });
}
/** Make *packId* the pet's appearance, and check in the answer that it was stored. */
async function gallerySetActive(packId) {
	try {
		const res = await postJson("/settings", { activeAppearance: packId });
		if (!res.ok) return {
			ok: false,
			error: `could not apply the appearance (${res.status})`
		};
		const saved = await res.json().catch(() => null);
		if (saved !== null && saved.activeAppearance !== packId) return {
			ok: false,
			error: `the appearance did not stick \u2014 stored value is ${String(saved.activeAppearance)}`
		};
		announceChange("settings");
		return {
			ok: true,
			value: null
		};
	} catch (err) {
		return reason(err, "Failed to apply pack");
	}
}
/** The built-in packs first, then the person's own. */
async function galleryListPacks() {
	const res = await appFetch(`${API}/packs`);
	const body = res.ok ? await res.json() : null;
	const own = Array.isArray(body?.packs) ? body.packs : [];
	return [...builtinPackMetas(), ...own.filter((pack) => !isBuiltinPack(pack.id))];
}
/** One file of a pack as base64, or `null` when it cannot be read. */
async function galleryReadPackFile(packId, filename) {
	try {
		const res = await appFetch(packFileUrl(packId, filename));
		return res.ok ? toBase64(await res.arrayBuffer()) : null;
	} catch {
		return null;
	}
}
async function galleryDelete(packId) {
	if (!(await appFetch(`${API}/packs/${encodeURIComponent(packId)}`, { method: "DELETE" })).ok) return {
		ok: false,
		error: "Delete failed"
	};
	announceChange("packs");
	announceChange("settings");
	return {
		ok: true,
		value: null
	};
}
/** Save a sprite sheet with its row mapping. */
async function gallerySaveSpritePack(data) {
	const res = await postJson("/packs", data);
	const body = await res.json().catch(() => ({}));
	if (!res.ok) return {
		ok: false,
		error: body?.error ?? `save failed (${res.status})`
	};
	announceChange("packs");
	return {
		ok: true,
		packId: body?.packId
	};
}
/** A pack a route stored, from its answer. */
async function storedPack(res, action) {
	const body = await res.json().catch(() => ({}));
	if (!res.ok || body.meta === void 0) return {
		ok: false,
		error: body.error ?? `${action} failed (${res.status})`
	};
	announceChange("packs");
	return {
		ok: true,
		value: body.meta
	};
}
/** Save a pack drawn slot by slot. */
async function gallerySavePack(pack) {
	try {
		return await storedPack(await postJson("/packs/content", pack), "Save");
	} catch (err) {
		return reason(err, "Save failed");
	}
}
/** Download a pack as `<id>.mochipack.zip`. */
async function galleryExport(packId) {
	try {
		const res = await appFetch(`${API}/packs/${encodeURIComponent(packId)}/export`);
		if (!res.ok) return {
			ok: false,
			error: (await res.json().catch(() => ({}))).error ?? `Export failed (${res.status})`
		};
		const url = URL.createObjectURL(await res.blob());
		const link = document.createElement("a");
		link.href = url;
		link.download = `${packId}.mochipack.zip`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 6e4);
		return {
			ok: true,
			value: null
		};
	} catch (err) {
		return reason(err, "Export failed");
	}
}
/** Ask for a file; `null` when the person cancels. */
function pickFile(accept) {
	return new Promise((resolve) => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = accept;
		input.style.display = "none";
		const finish = () => {
			input.remove();
			resolve(input.files?.[0] ?? null);
		};
		input.addEventListener("cancel", finish);
		input.addEventListener("change", finish);
		document.body.appendChild(input);
		input.click();
	});
}
/** Import a `.mochipack.zip`; `null` when the person cancels. */
async function galleryImportBundle() {
	const file = await pickFile(".zip,.mochipack.zip,application/zip");
	if (file === null) return null;
	try {
		return await storedPack(await appFetch(`${API}/packs/import`, {
			method: "POST",
			headers: { "Content-Type": "application/zip" },
			body: file
		}), "Import");
	} catch (err) {
		return reason(err, "Import failed");
	}
}
/** Pick a sprite sheet: its base64 content and its real type. */
async function importSpriteFile() {
	const file = await pickFile("image/png,image/webp,image/gif,image/jpeg");
	if (file === null) return null;
	try {
		return {
			ok: true,
			value: {
				content: toBase64(await file.arrayBuffer()),
				mime: file.type || "image/png"
			}
		};
	} catch {
		return {
			ok: false,
			error: "Could not read that file"
		};
	}
}
/** The pack editor's "Select file". Kiro Crew's own window answers it the same way. */
async function galleryImportFile() {
	return {
		ok: false,
		error: "Not available in this build"
	};
}
/** Pets the PetDex tool already installed on this computer; empty when unknown. */
async function petdexListInstalled() {
	try {
		const res = await appFetch(`${API}/petdex/installed`);
		if (!res.ok) return [];
		const body = await res.json();
		return Array.isArray(body?.pets) ? body.pets : [];
	} catch {
		return [];
	}
}
/** Get one pet: `remote` downloads it from petdex.dev, `local` reads the installed one. */
async function petdexImport(slug, source) {
	try {
		const res = await postJson("/petdex/import", {
			slug,
			source
		});
		const body = await res.json().catch(() => null);
		if (!res.ok || !body || body.ok !== true) return {
			ok: false,
			error: body?.error || `Import failed (HTTP ${res.status})`
		};
		return {
			ok: true,
			value: body
		};
	} catch (err) {
		return reason(err, "Import failed");
	}
}
/** The pet's appearance may have changed. */
function onGalleryActiveChanged(cb) {
	return onChange("settings", () => {
		getMochiConfig().then((config) => {
			if (config) cb({ packId: resolveActivePackId(config) });
		});
	});
}
/** The active pack's colours may have changed. Only the cat has any. */
function onColorMapChanged(cb) {
	return onChange("settings", () => {
		getMochiConfig().then(async (config) => {
			if (!config) return;
			const packId = resolveActivePackId(config);
			cb({
				packId,
				colorMap: await presetsGetColorMap(packId) ?? {}
			});
		}).catch(() => {});
	});
}
function onGalleryPacksChanged(cb) {
	return onChange("packs", cb);
}
var api = {
	getMochiConfig,
	presetsGetColorMap,
	gallerySetColorMap,
	presetsLoadCustom,
	presetsSaveCustom,
	gallerySetActive,
	galleryListPacks,
	galleryGetPackDetail: resolvePackDetail,
	galleryReadPackFile,
	galleryDelete,
	gallerySaveSpritePack,
	gallerySavePack,
	galleryExport,
	galleryImportBundle,
	galleryImportFile,
	importSpriteFile,
	petdexListInstalled,
	petdexImport,
	onGalleryActiveChanged,
	onColorMapChanged,
	onGalleryPacksChanged
};
// src/desktop/window.css?inline
var window_default = "/*\n * The document styles of Mochi's windows. The desktop app hosts a window in the\n * dashboard's document, so its stylesheet and theme are already there.\n */\n.mochi-window {\n  display: flex;\n  flex-direction: column;\n  height: 100vh;\n  overflow: hidden;\n  background: var(--bg);\n}\n/* Over a whole display: nothing but the pet may be drawn. */\n.mochi-overlay {\n  position: fixed;\n  inset: 0;\n  overflow: hidden;\n  user-select: none;\n}\nbody:has(.mochi-overlay),\nbody:has(.mochi-overlay)::before {\n  background: transparent !important;\n}\n.mochi-window,\n.mochi-overlay {\n  color: var(--text);\n  font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif;\n\n  /* Names Mochi's components use, taken from the dashboard's theme. */\n  --bg-input: var(--bg-hover);\n  --border-focus: color-mix(in srgb, var(--accent) 40%, transparent);\n  --text-muted: var(--muted);\n  --text-faint: var(--muted-strong);\n  --accent-text: var(--accent-fg);\n  --success: var(--ok);\n  --header-bg: color-mix(in srgb, var(--bg) 95%, transparent);\n  --shadow: rgba(0, 0, 0, 0.45);\n  --scrollbar: color-mix(in srgb, var(--text) 8%, transparent);\n  --scrollbar-hover: color-mix(in srgb, var(--text) 15%, transparent);\n}\n.mochi-window ::-webkit-scrollbar {\n  width: 5px;\n}\n.mochi-window ::-webkit-scrollbar-track {\n  background: transparent;\n}\n.mochi-window ::-webkit-scrollbar-thumb {\n  background: var(--scrollbar);\n  border-radius: 3px;\n}\n.mochi-window ::-webkit-scrollbar-thumb:hover {\n  background: var(--scrollbar-hover);\n}\n\n/* The window has no native frame. Its title bar stays above the dialogs a page\n   opens, so the window can be moved and closed at any time. */\n.mochi-window-bar {\n  position: relative;\n  z-index: 2000;\n  flex: none;\n  display: flex;\n  align-items: center;\n  height: 28px;\n  padding: 0 4px 0 28px;\n  background: var(--bg-elevated);\n  border-bottom: 1px solid var(--border);\n  -webkit-app-region: drag;\n}\n.mochi-window-bar > span {\n  flex: 1;\n  overflow: hidden;\n  text-align: center;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  font-size: 13px;\n  font-weight: 600;\n}\n.mochi-window-bar > button {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  width: 24px;\n  height: 22px;\n  border: none;\n  border-radius: 4px;\n  background: none;\n  color: var(--text-muted);\n  cursor: pointer;\n  -webkit-app-region: no-drag;\n}\n.mochi-window-bar > button:hover {\n  background: var(--bg-input);\n  color: var(--text);\n}\n.mochi-window-bar-tools {\n  gap: 6px;\n  height: 32px;\n  padding: 0 6px 0 14px;\n}\n.mochi-window-bar-tools > span {\n  text-align: start;\n  font-size: 12px;\n  font-weight: 400;\n}\n.mochi-window-bar > .mochi-window-toggle {\n  width: auto;\n  height: auto;\n  padding: 1px 6px;\n  border: 1px solid var(--border);\n  font-size: 10px;\n  font-weight: 600;\n}\n.mochi-window-bar > .mochi-window-toggle[aria-pressed='true'] {\n  border-color: var(--accent);\n  background: var(--accent);\n  color: var(--accent-text);\n}\n.mochi-window-body {\n  position: relative;\n  flex: 1;\n  min-height: 0;\n}\n\n@keyframes toastIn {\n  from { opacity: 0; transform: translateY(-8px); }\n  to { opacity: 1; transform: translateY(0); }\n}\n@keyframes toastOut {\n  from { opacity: 1; }\n  to { opacity: 0; }\n}\n@keyframes spin {\n  to { transform: rotate(360deg); }\n}\n@keyframes mochiBubbleIn {\n  from { opacity: 0; transform: translateY(8px); }\n  to { opacity: 1; transform: translateY(0); }\n}\n@keyframes mochiBubbleOut {\n  from { opacity: 1; transform: translateY(0); }\n  to { opacity: 0; transform: translateY(-8px); }\n}\n/* A row's own buttons show when the pointer or the focus is in it. */\n.mochi-pin:hover, .mochi-pin:focus-within, .mochi-watch:hover {\n  background: var(--bg-input);\n}\n.mochi-pin-off, .mochi-watch-actions {\n  opacity: 0;\n}\n.mochi-watch-actions {\n  max-height: 0;\n  overflow: hidden;\n}\n.mochi-pin:hover .mochi-pin-off, .mochi-pin:focus-within .mochi-pin-off,\n.mochi-watch:hover .mochi-watch-actions, .mochi-watch:focus-within .mochi-watch-actions {\n  opacity: 1;\n  max-height: 32px;\n}\n";
// src/desktop/WindowRoot.tsx
/**
* The roots of the Mochi windows the desktop app hosts: styles, the scoped client
* requests go through, the language, and for a panel its title bar. Without the
* host's bridge (a browser tab on the same path) they render nothing.
*/
/**
* Follow the language set in Mochi's own settings, or the dashboard's when none
* is, and return the one in use. `i18nT` reads it when called, so the caller
* mounts its content again when it changes.
*/
function useWindowLanguage() {
	useLanguageGeneration();
	const [, setOverride] = useState("");
	useEffect(() => {
		let alive = true;
		const read = async () => {
			const config = await getMochiConfig();
			if (!alive || !config) return;
			const next = typeof config.language === "string" ? config.language : "";
			setLanguageOverride(next);
			setOverride(next);
		};
		read();
		const off = onChange("settings", () => void read());
		return () => {
			alive = false;
			off();
		};
	}, []);
	return currentLocale();
}
/**
* What every window does on its first draw; the bridge is `null` outside the desktop
* app. Without *ready* the page says itself when the window can be shown.
*/
function useDesktopWindow(ready = true) {
	const [bridge] = useState(() => {
		injectCss("window", window_default);
		return desktopBridge();
	});
	setTransport(useAppApi());
	const language = useWindowLanguage();
	useAppEvents("mochi:color-map-changed", () => noteChange("settings"));
	useAppEvents("mochi:gallery-packs-changed", () => noteChange("packs"));
	useEffect(() => {
		if (!bridge) return;
		const off = listenForChanges(bridge);
		const frame = ready ? requestAnimationFrame(() => bridge.ready()) : 0;
		return () => {
			cancelAnimationFrame(frame);
			off();
		};
	}, [bridge, ready]);
	return {
		bridge,
		language
	};
}
/** The root of the transparent window over a whole display. It has no frame of its own. */
function OverlayRoot({ ready, children }) {
	const { bridge } = useDesktopWindow(ready);
	return bridge && /* @__PURE__ */ jsx("div", {
		className: "mochi-overlay",
		children: children(bridge)
	});
}
/**
* Children given as a function are drawn again on a language change, not mounted
* again: what the person typed stays.
*/
function WindowRoot({ title, tools, children }) {
	const { bridge, language } = useDesktopWindow();
	if (!bridge) return null;
	return /* @__PURE__ */ jsxs("div", {
		className: "mochi-window",
		children: [/* @__PURE__ */ jsxs("div", {
			className: tools ? "mochi-window-bar mochi-window-bar-tools" : "mochi-window-bar",
			children: [
				/* @__PURE__ */ jsx("span", { children: typeof title === "function" ? title() : title }),
				tools?.(),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					"aria-label": i18nT("apps.mochi.watchPanel.close"),
					onClick: requestClose,
					children: /* @__PURE__ */ jsx(X, { size: 14 })
				})
			]
		}), /* @__PURE__ */ jsx("div", {
			className: "mochi-window-body",
			children: typeof children === "function" ? children() : /* @__PURE__ */ jsx(Fragment, { children }, language)
		})]
	});
}
export { getMochiConfig as a, resolvePackDetail as c, desktopBridge as d, onChange as f, colorMapOf as i, unreadSlots as l, WindowRoot as n, BUILT_IN_CAT_PRESETS as o, onCloseRequest as p, api as r, presetDisplayName as s, OverlayRoot as t, announceChange as u };
