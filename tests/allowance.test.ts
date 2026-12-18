import assert from "node:assert/strict";
import { test } from "node:test";

import { fullest, parts, type FreeWindow } from "../src/cheapseek/allowance.ts";

const window = (change: Partial<FreeWindow> = {}): FreeWindow => ({
	inputTokens: 0,
	outputTokens: 0,
	freshInputTokens: 0,
	inputCap: 25000000,
	outputCap: 500000,
	freshInputCap: 2500000,
	resetsAt: null,
	...change,
});

test("the bar shows whichever part is fullest", () => {
	const top = fullest(window({ inputTokens: 5000000, outputTokens: 250000, freshInputTokens: 500000 }));
	assert.equal(top.label, "Output");
	assert.equal(top.share, 50);
});

test("uncached input counts when it is the tightest limit", () => {
	const top = fullest(window({ inputTokens: 5000000, freshInputTokens: 2000000 }));
	assert.equal(top.label, "Uncached input");
	assert.equal(top.share, 80);
});

test("no uncached-input cap leaves that part out", () => {
	assert.deepEqual(
		parts(window({ freshInputCap: null })).map((part) => part.label),
		["Input", "Output"],
	);
});

test("the bar never passes 100%, and a zero cap counts as used up", () => {
	assert.equal(fullest(window({ inputTokens: 30000000 })).share, 100);
	assert.equal(fullest(window({ outputCap: 0 })).share, 100);
});

test("an empty window shows 0%", () => {
	assert.equal(fullest(window()).share, 0);
});
