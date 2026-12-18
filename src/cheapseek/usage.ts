import type { Range, Schema } from "./api";

export type Point = Schema["UsagePoint"];
export type Grain = "hour" | "day" | "week" | "month";

const hour = 3600000;
const day = 24 * hour;

/** Each range with its length and the bar widths that suit it. All periods are in UTC. */
export const ranges: Record<
	Range,
	{ label: string; length: number; grains: Grain[] }
> = {
	"1h": { label: "Last hour", length: hour, grains: ["hour"] },
	"24h": { label: "Last 24 hours", length: day, grains: ["hour"] },
	"7d": { label: "Last 7 days", length: 7 * day, grains: ["day"] },
	"30d": { label: "Last 30 days", length: 30 * day, grains: ["day", "week"] },
	"90d": {
		label: "Last 90 days",
		length: 90 * day,
		grains: ["week", "day", "month"],
	},
};
/** The ranges the charts offer. One hour is only for the activity list. */
export const chartRanges = ["24h", "7d", "30d", "90d"] as const;
export const activityRanges = ["1h", ...chartRanges] as const;

/**
 * The wider range that also holds the period before this one. Only pairs whose points have
 * the same width are listed, so a comparison never mixes part of a day with a whole one.
 */
export const widerRange: Partial<Record<Range, Range>> = {
	"24h": "7d",
	"30d": "90d",
};

export const tokens = (point: Point) =>
	point.inputTokens + point.cachedInputTokens + point.outputTokens;
/** The share of input tokens that came from the cache, from 0 to 100. */
export const cacheShare = (point: Point) => {
	const input = point.inputTokens + point.cachedInputTokens;
	return input ? (point.cachedInputTokens / input) * 100 : 0;
};

const empty = (t: string): Point => ({
	t,
	requests: 0,
	spendMicroUsd: 0,
	inputTokens: 0,
	cachedInputTokens: 0,
	outputTokens: 0,
});
export const total = (points: Point[]): Point =>
	points.reduce(
		(sum, point) => ({
			t: sum.t,
			requests: sum.requests + point.requests,
			spendMicroUsd: sum.spendMicroUsd + point.spendMicroUsd,
			inputTokens: sum.inputTokens + point.inputTokens,
			cachedInputTokens: sum.cachedInputTokens + point.cachedInputTokens,
			outputTokens: sum.outputTokens + point.outputTokens,
		}),
		empty(points[0]?.t ?? ""),
	);

function startOf(t: string, grain: Grain) {
	const at = new Date(t);
	if (grain === "hour") at.setUTCMinutes(0, 0, 0);
	else at.setUTCHours(0, 0, 0, 0);
	// Weeks start on Monday.
	if (grain === "week") at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7));
	if (grain === "month") at.setUTCDate(1);
	return at.toISOString();
}

/** Adds points up into hours, days, weeks or months. */
export function groupPoints(points: Point[], grain: Grain): Point[] {
	const groups = new Map<string, Point[]>();
	for (const point of points) {
		const start = startOf(point.t, grain);
		const group = groups.get(start);
		if (group) group.push(point);
		else groups.set(start, [point]);
	}
	return [...groups].map(([t, group]) => ({ ...total(group), t }));
}

/** The same number of points just before `series`, or null if the wider series lacks them. */
export function previousPoints(
	series: Schema["UsageSeries"] | undefined,
	wider: Schema["UsageSeries"] | undefined,
): Point[] | null {
	if (!series?.points.length || !wider || series.bucket !== wider.bucket)
		return null;
	const start = Date.parse(series.points[0]!.t);
	const end = wider.points.findIndex((point) => Date.parse(point.t) === start);
	const before = end - series.points.length;
	return end < 0 || before < 0 ? null : wider.points.slice(before, end);
}

/** Percent change, or null when there is nothing to compare with. */
export const change = (now: number, before: number | undefined) =>
	before ? ((now - before) / before) * 100 : null;

const clock = new Intl.DateTimeFormat("en-US", {
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
	timeZone: "UTC",
});
const calendar = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});
const months = new Intl.DateTimeFormat("en-US", {
	month: "long",
	year: "numeric",
	timeZone: "UTC",
});

export const shortDay = (t: string) => calendar.format(new Date(t));
export const axisLabel = (t: string, grain: Grain) =>
	grain === "hour"
		? clock.format(new Date(t))
		: grain === "month"
			? months.format(new Date(t)).slice(0, 3)
			: shortDay(t);
export const periodLabel = (t: string, grain: Grain) =>
	grain === "hour"
		? `${shortDay(t)}, ${clock.format(new Date(t))} UTC`
		: grain === "week"
			? `Week of ${shortDay(t)}`
			: grain === "month"
				? months.format(new Date(t))
				: shortDay(t);

/** Where a range starts, rounded down so repeated visits ask for the same list. */
export function rangeStart(range: Range) {
	const step = range === "1h" ? 60000 : range === "30d" || range === "90d" ? day : hour;
	return new Date(
		Math.floor((Date.now() - ranges[range].length) / step) * step,
	).toISOString();
}
