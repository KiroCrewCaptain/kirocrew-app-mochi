import { c as currentLocale } from "./builtinPacks-BQiUOSnO.mjs";
import { fmtNumber } from "@kirocrew/app-sdk";
// src/host/format.ts
/**
* The dashboard formatters Mochi uses that the App Kit SDK does not export
* (`fmtDateFields`, `fmtPercent`, `fmtList`), with the dashboard's own behaviour
* (`website/src/i18n/format.ts` in Kiro Crew): the language in use,
* `localeMatcher: 'lookup'`, and a dash for a value that cannot be shown. The
* SDK's `fmtNumber`, `fmtDate` and `activeLocale` are the host's own.
*/
/** What the dashboard shows for a value it cannot format (U+2014). */
var NO_VALUE = "—";
/** A millisecond timestamp below this is read as seconds, as the dashboard does. */
var SECONDS_CEILING = 1e11;
var formatters = /* @__PURE__ */ new Map();
function memo(kind, lng, options, build) {
	const key = `${kind}|${lng}|${JSON.stringify(options ?? null)}`;
	const hit = formatters.get(key);
	if (hit !== void 0) return hit;
	const made = build();
	formatters.set(key, made);
	return made;
}
function toDate(value) {
	if (value === null || value === void 0 || value === "") return null;
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
	if (typeof value === "number") {
		if (!Number.isFinite(value) || value <= 0) return null;
		const d = new Date(value < SECONDS_CEILING ? value * 1e3 : value);
		return Number.isNaN(d.getTime()) ? null : d;
	}
	const d = new Date(value);
	return Number.isNaN(d.getTime()) ? null : d;
}
function dateTime(value, options) {
	const d = toDate(value);
	if (!d) return NO_VALUE;
	const lng = currentLocale();
	return memo("datetime", lng, options, () => new Intl.DateTimeFormat(lng, {
		localeMatcher: "lookup",
		...options
	})).format(d);
}
/** A ratio as a percentage (`0.5` reads `50%`), whole percents unless *options* say otherwise. */
function fmtPercent(ratio, options) {
	if (!Number.isFinite(ratio)) return NO_VALUE;
	return fmtNumber(ratio, {
		style: "percent",
		maximumFractionDigits: 0,
		...options
	});
}
/** A date from explicit components (`weekday`, `hour`, ...), never a style preset. */
function fmtDateFields(value, options) {
	return dateTime(value, options);
}
/** A list in the language's own form (`a, b, and c`), without its empty items. */
function fmtList(items) {
	const lng = currentLocale();
	return memo("list", lng, null, () => new Intl.ListFormat(lng, { localeMatcher: "lookup" })).format(items.filter((item) => item !== ""));
}
export { fmtList as n, fmtPercent as r, fmtDateFields as t };
