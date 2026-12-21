/** The API's error codes in plain words (packages/contracts gateway.md, section 4). */
export const gatewayErrors: Record<
  string,
  { status: number; message: string }
> = {
  insufficient_balance: {
    status: 402,
    message:
      "Your balance is zero or lower and the grace request is used. Top up to continue.",
  },
  team_pass_inactive: {
    status: 402,
    message:
      "The team’s TeamPass has ended and the team is set to stop all use. Renew the pass to continue.",
  },
  member_spend_cap: {
    status: 402,
    message:
      "You reached the spend cap the team set for you. Ask a team admin to raise it, or wait for it to reset.",
  },
  key_spend_cap: {
    status: 402,
    message:
      "This key reached its spend cap. Raise the cap or wait for it to reset.",
  },
  concurrency_limit: {
    status: 429,
    message:
      "All your request slots are in use. Retry when a running request finishes.",
  },
  free_rate_limit: {
    status: 429,
    message:
      "Free requests are slowed down now. Top up to bring back full speed.",
  },
  team_seat_required: {
    status: 403,
    message: "This key belongs to a team you no longer have a seat in.",
  },
  invalid_api_key: {
    status: 401,
    message: "The key is wrong or was revoked. Check it or create a new one.",
  },
  api_key_expired: {
    status: 401,
    message: "The key passed its expiry date. Use another key.",
  },
  account_suspended: {
    status: 403,
    message: "This account can’t send requests. Contact support for help.",
  },
};

/** Answers that mean no payment can be taken right now. */
export const paymentsClosed = new Set([
  "billing_unavailable",
  "payment_provider_unavailable",
  "billing_not_configured",
  "topup_provider_disabled",
  "subscription_provider_disabled",
]);

type Problem = { status: number; code: string };

/** "Delete my account" stopped because the payment provider didn't cancel a pass. Nothing is deleted then. */
export const passNotCancelled = ({ status, code }: Problem) =>
  paymentsClosed.has(code) ||
  // Each provider has a code of its own for this; the gateway's is about keys.
  (status === 502 && code.endsWith("_unavailable") && code !== "gateway_unavailable");

/**
 * Whether a failed "delete my account" may have gone through all the same. `lost`: an earlier try
 * already ended without a clear answer, so only an answer that needs the account to exist counts as
 * a refusal. A 401 or a 429 says nothing about it.
 */
export function deletionUnsure(problem: Problem | undefined, lost: boolean) {
  if (!problem) return true;
  const { status, code } = problem;
  if (code === "team_has_members" || code === "deletion_unavailable" || passNotCancelled(problem))
    return false;
  return lost || (status >= 500 && (code === "request_failed" || code === "internal_error"));
}

/** The Console API's other refusals in plain words (Problem codes in contract/console-api.openapi.yaml). */
export const teamErrors: Record<string, string> = {
  reseller_signup_closed:
    "Reseller sign-up isn’t open yet. Nothing was sent or charged.",
  team_limit_reached:
    "You already own as many teams as one person can. Leave or close one first.",
  team_pass_inactive:
    "This team has no active TeamPass, so no one can be invited or join. Ask the team’s owner to renew it.",
  team_seats_full:
    "Every seat is taken or has an open invite. Free a seat or revoke an invite first.",
  invite_invalid:
    "This invite has expired, was cancelled, or was already used. Ask the team for a new one.",
  invite_email_mismatch:
    "This invite was sent to a different email. Sign in with that email, or ask the team to invite this one.",
  invite_exists: "This email already has an open invite.",
  already_member: "This person is already in the team.",
  team_has_members:
    "You’re the only owner of a team that still has other people in it.",
};
