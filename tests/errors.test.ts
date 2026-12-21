import assert from "node:assert/strict";
import { test } from "node:test";

import { deletionUnsure } from "../src/cheapseek/errors.ts";

test("a failed account deletion counts as unsure unless the API clearly refused it", () => {
	const check = (status: number, code: string, first: boolean, afterLost: boolean) => {
		assert.equal(deletionUnsure({ status, code }, false), first, `${status} ${code}`);
		assert.equal(deletionUnsure({ status, code }, true), afterLost, `${status} ${code} after a lost answer`);
	};
	assert.equal(deletionUnsure(undefined, false), true, "no answer");
	// The API got far enough to know the account is still there.
	check(409, "team_has_members", false, false);
	check(503, "deletion_unavailable", false, false);
	check(503, "payment_provider_unavailable", false, false);
	check(502, "some_provider_unavailable", false, false);
	// No answer from the API itself, or it broke half-way.
	check(502, "request_failed", true, true);
	check(500, "internal_error", true, true);
	// These say nothing about the account once an answer was lost.
	check(401, "unauthenticated", false, true);
	check(503, "profile_unavailable", false, true);
	check(429, "rate_limited", false, true);
	check(429, "request_failed", false, true);
});
