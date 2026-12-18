import assert from "node:assert/strict";
import test from "node:test";

import {
	cacheShare,
	change,
	groupPoints,
	previousPoints,
	total,
	type Point,
} from "../src/cheapseek/usage.ts";

const point = (t: string, requests = 1): Point => ({
	t: new Date(t).toISOString(),
	requests,
	spendMicroUsd: requests * 10,
	inputTokens: 25,
	cachedInputTokens: 75,
	outputTokens: 5,
});
const days = (from: string, count: number) =>
	Array.from({ length: count }, (_, index) =>
		point(new Date(Date.parse(from) + index * 86400000).toISOString(), index + 1),
	);
const series = (points: Point[], bucket: "hour" | "day" = "day") => ({
	range: "30d" as const,
	bucket,
	points,
	totals: total(points),
});

test("weeks start on Monday and keep every request", () => {
	// 13 December 2026 is a Sunday.
	const weeks = groupPoints(days("2026-12-12T00:00Z", 4), "week");
	assert.deepEqual(
		weeks.map(({ t, requests }) => [t.slice(0, 10), requests]),
		[
			["2026-12-07", 3],
			["2026-12-14", 7],
		],
	);
});

test("the period before has the same length and ends where this one starts", () => {
	const all = days("2026-12-01T00:00Z", 9);
	const before = previousPoints(series(all.slice(6)), series(all));
	assert.deepEqual(before, all.slice(3, 6));
});

test("no comparison when the period before is incomplete or measured differently", () => {
	const all = days("2026-12-01T00:00Z", 5);
	assert.equal(previousPoints(series(all.slice(2)), series(all)), null);
	assert.equal(previousPoints(series(all.slice(3)), series(all, "hour")), null);
	assert.equal(previousPoints(undefined, series(all)), null);
});

test("shares and changes never divide by zero", () => {
	assert.equal(cacheShare(point("2026-12-01")), 75);
	assert.equal(cacheShare(total([])), 0);
	assert.equal(change(5, 0), null);
	assert.equal(change(15, 10), 50);
});
