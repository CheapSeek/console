import assert from "node:assert/strict";
import test from "node:test";

import {
	addCosts,
	addGroups,
	chartSeries,
	rankGroups,
	type UsageGroup,
} from "../src/cheapseek/breakdown.ts";

/** A group with the given spend on two days, and one request for each day with spend. */
const group = (id: string, first: number, second: number): UsageGroup => ({
	id,
	label: id.toUpperCase(),
	points: [first, second].map((spend, index) => ({
		t: new Date(Date.UTC(2026, 11, 1 + index)).toISOString(),
		requests: spend ? 1 : 0,
		spendMicroUsd: spend,
		inputTokens: 10,
		cachedInputTokens: 20,
		outputTokens: 5,
	})),
	costs: {
		inputMicroUsd: first,
		cachedInputMicroUsd: 0,
		outputMicroUsd: second,
	},
});

test("groups rank by spend, and those without requests are left out", () => {
	const ranked = rankGroups([group("a", 1, 2), group("b", 5, 5), group("c", 0, 0)]);
	assert.deepEqual(
		ranked.map(({ id, total }) => [id, total.spendMicroUsd, total.requests]),
		[
			["b", 10, 2],
			["a", 3, 2],
		],
	);
});

test("groups past the limit become Other, and the chart keeps every dollar", () => {
	const ranked = rankGroups(
		["a", "b", "c", "d"].map((id, index) => group(id, 8 - index, 1)),
	);
	const series = chartSeries(ranked, "day", 3);
	assert.deepEqual(
		series.map(({ id, points }) => [id, ...points.map((p) => p.spendMicroUsd)]),
		[
			["a", 8, 1],
			["b", 7, 1],
			["other", 11, 2],
		],
	);
});

test("no Other when every group has its own colour", () => {
	const ranked = rankGroups([group("a", 1, 2), group("b", 5, 5)]);
	assert.deepEqual(
		chartSeries(ranked, "day", 2).map(({ id }) => id),
		["b", "a"],
	);
});

test("adding groups works with none", () => {
	assert.deepEqual(addGroups([]), []);
	assert.deepEqual(addCosts([]), {
		inputMicroUsd: 0,
		cachedInputMicroUsd: 0,
		outputMicroUsd: 0,
	});
	assert.equal(addCosts([group("a", 1, 2), group("b", 5, 5)]).outputMicroUsd, 7);
});
