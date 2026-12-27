import { d as currentLocale, f as i18nT } from "./builtinPacks-mM3HCszt.mjs";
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
/**
* Keyboard-accelerator constants for the shortcut recorder. These hold Electron
* accelerator IDENTIFIERS (`CommandOrControl`, `Super`) and glyphs, not
* translatable copy — they live here (an i18n-gate-ignored module) so the
* strict gate does not read them as untranslated UI strings.
*/
/** Recorder glyph -> Electron accelerator token. `Alt` is portable; `Option` is not. */
var ELECTRON_MAP = {
	"⌘": "CommandOrControl",
	Ctrl: "CommandOrControl",
	Win: "Super",
	Alt: "Alt",
	Shift: "Shift"
};
var MODIFIER_GLYPHS = [
	"⌘",
	"Win",
	"Ctrl",
	"Alt",
	"Shift"
];
/** The pet's product/brand name. Not translatable; mirrors backend soul_loader.DEFAULT_PET_NAME. */
var PRODUCT_NAME = "Mochi";
export { formatDate as a, shouldShowStat as c, formatCompanionTime as i, MODIFIER_GLYPHS as n, formatThinkingTime as o, PRODUCT_NAME as r, getTopMoods as s, ELECTRON_MAP as t };
