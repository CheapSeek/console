import type { Range } from "./api";
import { groupPoints, tokens, total, type Grain, type Point } from "./usage.ts";

export type GroupBy = "model" | "key";
export type BreakdownMeasure = "costs" | "requests" | "tokens";

/** What each kind of token cost. The three add up to the group's spend. */
export interface TokenCosts {
	inputMicroUsd: number;
	cachedInputMicroUsd: number;
	outputMicroUsd: number;
}
export interface UsageGroup {
	/** A model ID or an API key's ID. */
	id: string;
	label: string;
	/** Every group has the same points, so they can be stacked. */
	points: Point[];
	costs: TokenCosts;
}
/**
 * Usage split by model or by key. Console API v2 doesn't have this yet: it is the shape this
 * page needs, proposed as GET /console/usage/breakdown?range=30d&groupBy=model.
 */
export interface UsageBreakdown {
	range: Range;
	groupBy: GroupBy;
	groups: UsageGroup[];
}

export const read: Record<BreakdownMeasure, (point: Point) => number> = {
	costs: (point) => point.spendMicroUsd,
	requests: (point) => point.requests,
	tokens,
};

export interface RankedGroup extends UsageGroup {
	total: Point;
}

/** Groups with any requests, the highest spend first. */
export function rankGroups(groups: UsageGroup[]): RankedGroup[] {
	return groups
		.map((group) => ({ ...group, total: total(group.points) }))
		.filter((group) => group.total.requests)
		.sort(
			(a, b) =>
				b.total.spendMicroUsd - a.total.spendMicroUsd ||
				b.total.requests - a.total.requests,
		);
}

/** One point for every moment, holding all groups added together. */
export function addGroups(groups: UsageGroup[]): Point[] {
	return (groups[0]?.points ?? []).map((point, index) => ({
		...total(groups.map((group) => group.points[index]!)),
		t: point.t,
	}));
}

export function addCosts(groups: UsageGroup[]): TokenCosts {
	const sum = { inputMicroUsd: 0, cachedInputMicroUsd: 0, outputMicroUsd: 0 };
	for (const { costs } of groups) {
		sum.inputMicroUsd += costs.inputMicroUsd;
		sum.cachedInputMicroUsd += costs.cachedInputMicroUsd;
		sum.outputMicroUsd += costs.outputMicroUsd;
	}
	return sum;
}

/** How many colours the charts have for models or keys (--series-1 to --series-6). */
export const seriesLimit = 6;

export interface ChartSeries {
	id: string;
	label: string;
	points: Point[];
}

/**
 * The biggest groups, each with its own colour, and the rest together as "Other". They are
 * chosen by spend for every measure, so a colour always means the same model or key.
 */
export function chartSeries(
	ranked: UsageGroup[],
	grain: Grain,
	limit: number,
): ChartSeries[] {
	const rest = ranked.length > limit ? ranked.slice(limit - 1) : [];
	const own = rest.length ? ranked.slice(0, limit - 1) : ranked;
	return [
		...own,
		...(rest.length
			? [{ id: "other", label: "Other", points: addGroups(rest) }]
			: []),
	].map(({ id, label, points }) => ({
		id,
		label,
		points: groupPoints(points, grain),
	}));
}
