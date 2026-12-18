import type { Schema } from "./api";

const count = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", {
	notation: "compact",
	maximumFractionDigits: 1,
});
const dates = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const dateTimes = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
	timeZone: "UTC",
});

export const integer = (value: number) => count.format(value);
export const shortNumber = (value: number) => compact.format(value);
export const date = (value: string) => dates.format(new Date(value));
/** "Dec 14, 09:30", always in UTC. */
export const dateTime = (value: string) => dateTimes.format(new Date(value));
export const currency = (cents: number, code = "USD") =>
	new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(
		cents / 100,
	);
/** "$25" for whole dollars, "$7.50" otherwise. */
export const wholeCurrency = (cents: number) =>
	currency(cents).replace(/\.00$/, "");
/** An amount in a currency's smallest unit, such as paise. */
export const charged = (minor: number, code: string) => {
	const formatter = new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: code,
	});
	return formatter.format(
		minor / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2),
	);
};
export const dollars = (micro: number) =>
	new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
		maximumFractionDigits: micro !== 0 && Math.abs(micro) < 10000 ? 6 : 2,
	}).format(micro / 1000000);
/** One request's cost, always to six places so a column lines up. */
export const cost = (micro: number) => `$${(micro / 1000000).toFixed(6)}`;
/** USD per 1M tokens, never rounded: $0.225 stays $0.225. */
export const tokenRate = (nanoPerToken: number) =>
	new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
		minimumFractionDigits: 2,
		maximumFractionDigits: 6,
	}).format(nanoPerToken / 1000);
export const toCents = (value: string) =>
	/^(?:\d+|\d*\.\d{1,2})$/.test(value) ? Math.round(Number(value) * 100) : NaN;
export const seconds = (ms: number | null | undefined) =>
	ms == null ? "—" : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)}s`;

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
/** "3 hours ago". */
export function ago(value: string) {
	const minutes = (Date.parse(value) - Date.now()) / 60000;
	if (minutes > -60) return relative.format(Math.round(minutes), "minute");
	if (minutes > -1440) return relative.format(Math.round(minutes / 60), "hour");
	return relative.format(Math.round(minutes / 1440), "day");
}

/** Where a membership stands, from the API's status and end date. */
export function passState(membership: Schema["Me"]["membership"]) {
	if (!membership) return "None";
	if (Date.parse(membership.activeUntil) <= Date.now()) return "Expired";
	if (membership.status === "past_due") return "Past due";
	if (membership.cancelAtPeriodEnd || membership.status === "canceled")
		return "Renewal off";
	return membership.source === "admin" ? "Granted" : "Active";
}
