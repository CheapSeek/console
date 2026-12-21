import type { components, paths } from "./api-schema";
import type { GroupBy, UsageBreakdown } from "./breakdown";
import { clearToSend, deletionLost, deletionStep, onHold, rememberLost } from "./deletion";
import { deletionUnsure } from "./errors";
import type { Demo, SampleWorld } from "./mock";
import type { Scenario } from "./scenarios";

type Schema = components["schemas"];
export type { Schema };
export type Range = Schema["UsageSeries"]["range"];
export type Key = Schema["ApiKey"];
export type KeyInput = Schema["ApiKeyInput"];
type Prices = Schema["Model"]["prices"];
/** A model. Reseller prices are optional: the live API may not send them yet. */
export type Model = Omit<Schema["Model"], "prices"> & {
  prices: Omit<Prices, "reseller"> & { reseller?: Prices["reseller"] };
};
export type Reseller = Schema["Reseller"];
export type TopUp = Schema["TopUp"];
export type Activity = Schema["ActivityEntry"];
export type ActivityFilters = NonNullable<
  paths["/console/activity"]["get"]["parameters"]["query"]
>;
/** What can be bought right now (`checkout` in /console/me). An API that doesn't send it yet sells nothing. */
export type Product = keyof Schema["Me"]["checkout"];
export type Me = Omit<Schema["Me"], "checkout"> & Partial<Pick<Schema["Me"], "checkout">>;
export type ProductQuote =
  paths["/console/billing/product-quote"]["get"]["responses"][200]["content"]["application/json"];
export type Quote =
  paths["/console/billing/quote"]["get"]["responses"][200]["content"]["application/json"];
export type CreateTopUp =
  paths["/console/billing/topups"]["post"]["responses"][201]["content"]["application/json"];
export type PriceId =
  paths["/console/billing/membership/checkout"]["post"]["requestBody"]["content"]["application/json"]["priceId"];
export type KeyList =
  paths["/console/api-keys"]["get"]["responses"][200]["content"]["application/json"];
export type CreatedKey = Key & { secret?: string };
export type Team = Schema["Team"];
export type TeamRole = Team["role"];
export type InviteRole = Schema["TeamInvite"]["role"];
export type TeamInvite = Schema["TeamInvite"];
export type TeamMember = Schema["TeamMember"];
export type SpendCap = Schema["MemberSpendCap"];
export type TeamChange = { name?: string; stopUseWithoutPass?: boolean };
export type MemberChange = { role?: InviteRole; spendCap?: SpendCap | null };
export type Page<Row> = { data: Row[]; nextCursor: string | null };

export class ConsoleError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter?: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

type Request = {
  method?: string;
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
  /** Longest wait for an answer, in milliseconds. */
  timeout?: number;
};

function url(path: string, query: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.size ? `${path}?${params}` : path;
}

const team = (teamId: string, rest = "") =>
  `/console/teams/${encodeURIComponent(teamId)}${rest}`;

/**
 * One account's view of the Console API. A team's client sends the account's own calls (keys,
 * balance, usage, activity, top-ups) to /console/teams/{teamId}/...; everything else, such as the
 * person's profile and membership, stays personal.
 */
export class ConsoleClient {
  private readonly world: Promise<SampleWorld> | undefined;
  private readonly sample: Promise<Demo> | undefined;

  constructor(
    private readonly origin: string,
    private readonly getToken: () => Promise<string | null>,
    scenario?: Scenario,
    /** The team this client works for, or undefined for the personal account. */
    readonly teamId?: string,
    world?: Promise<SampleWorld>,
  ) {
    this.world =
      world ??
      // A build with a sign-in key has no sample data in it at all.
      (!process.env.NEXT_PUBLIC_CLERK_KEY && scenario
        ? import("./mock").then(({ createWorld }) => createWorld(scenario))
        : undefined);
    this.sample = this.world?.then((sample) => sample.demo(teamId));
  }

  /** The same session, working for a team or (with null) the personal account. */
  forAccount(teamId: string | null) {
    return new ConsoleClient(
      this.origin,
      this.getToken,
      undefined,
      teamId ?? undefined,
      this.world,
    );
  }

  /** The path for this account: the team's own route, or the personal one. */
  private own(path: string) {
    return this.teamId
      ? team(this.teamId, path.slice("/console".length))
      : path;
  }

  /** Team management, which the sample answers from its list of teams. */
  private async manage<T>(
    path: string,
    sample: (world: SampleWorld) => T,
    request: Request = {},
  ): Promise<T> {
    const world = this.world && (await this.world);
    return this.run(
      path,
      () => (world ? sample(world) : (undefined as T)),
      request,
    );
  }

  teams(signal?: AbortSignal) {
    return this.manage<{ data: Team[] }>(
      "/console/teams",
      (world) => world.teams(),
      { signal },
    );
  }
  createTeam(name: string) {
    return this.manage<Team>(
      "/console/teams",
      (world) => world.createTeam(name),
      { method: "POST", body: { name } },
    );
  }
  /** Rename a team or change its after-the-pass setting (owner or admin). */
  updateTeam(teamId: string, change: TeamChange) {
    return this.manage<Team>(
      team(teamId),
      (world) => world.updateTeam(teamId, change),
      { method: "PATCH", body: change },
    );
  }
  invites(teamId: string, signal?: AbortSignal) {
    return this.manage<{ data: TeamInvite[] }>(
      team(teamId, "/invites"),
      (world) => world.invites(teamId),
      { signal },
    );
  }
  invite(teamId: string, email: string, role: InviteRole) {
    return this.manage<TeamInvite>(
      team(teamId, "/invites"),
      (world) => world.invite(teamId, email, role),
      { method: "POST", body: { email, role } },
    );
  }
  revokeInvite(teamId: string, inviteId: string) {
    return this.manage<void>(
      team(teamId, `/invites/${encodeURIComponent(inviteId)}`),
      (world) => world.revokeInvite(teamId, inviteId),
      { method: "DELETE" },
    );
  }
  members(teamId: string, signal?: AbortSignal) {
    return this.manage<{ data: TeamMember[] }>(
      team(teamId, "/members"),
      (world) => world.members(teamId),
      { signal },
    );
  }
  changeMember(teamId: string, userId: string, body: MemberChange) {
    return this.manage<TeamMember>(
      team(teamId, `/members/${encodeURIComponent(userId)}`),
      (world) => world.changeMember(teamId, userId, body),
      { method: "PATCH", body },
    );
  }
  /** Removes someone from the team, or with your own id leaves it. Their team keys stop at once. */
  removeMember(teamId: string, userId: string) {
    return this.manage<void>(
      team(teamId, `/members/${encodeURIComponent(userId)}`),
      (world) => world.removeMember(teamId, userId),
      { method: "DELETE" },
    );
  }
  acceptInvite(token: string) {
    return this.manage<Team>(
      "/console/team-invites/accept",
      (world) => world.acceptInvite(token),
      { method: "POST", body: { token } },
    );
  }

  private async run<T>(
    path: string,
    sample: (demo: Demo) => T,
    request: Request = {},
  ): Promise<T> {
    const { method = "GET", body, idempotencyKey, signal, timeout: wait = 12000 } = request;
    if (this.sample) {
      const demo = await this.sample;
      await demo.beforeRequest(method, signal);
      return sample(demo);
    }

    const deletes = method === "DELETE" && path === "/console/me";
    const headers = new Headers();
    let token: string | null = null;
    // A deletion can start while the token is on its way: then wait, and get a new one.
    do {
      if (!deletes) await clearToSend();
      if (path.startsWith("/console/")) token = await this.getToken();
    } while (!deletes && onHold());
    if (path.startsWith("/console/")) {
      if (!token)
        throw new ConsoleError(
          401,
          "unauthenticated",
          "Your session expired. Sign in again.",
        );
      headers.set("Authorization", `Bearer ${token}`);
    }
    if (body !== undefined) headers.set("Content-Type", "application/json");
    if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
    const timeout = AbortSignal.timeout(wait);
    const response = await fetch(`${this.origin}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: path.startsWith("/console/") ? "no-store" : "default",
    });
    if (!response.ok) {
      const problem: Partial<Schema["Problem"]> | null = await response
        .json()
        .catch(() => null);
      throw new ConsoleError(
        response.status,
        problem?.code ?? "request_failed",
        problem?.detail ||
          problem?.title ||
          `Request failed (${response.status}).`,
        response.headers.get("Retry-After") ?? undefined,
        response.headers.get("X-Request-Id") ?? problem?.requestId,
      );
    }
    return response.status === 204
      ? (undefined as T)
      : ((await response.json()) as T);
  }

  me(signal?: AbortSignal) {
    return this.run<Me>("/console/me", (demo) => demo.me(), {
      signal,
    });
  }
  /**
   * Deletes the person's account for good. Slow: it also stops renewals at the payment provider.
   * Fails with "deletion_unconfirmed" when it may have gone through all the same.
   */
  async deleteMe(idempotencyKey: string) {
    deletionStep("started");
    try {
      const deleted = await this.run<{ deletedAt: string }>(
        "/console/me",
        (demo) => demo.deleteMe(),
        { method: "DELETE", idempotencyKey, timeout: 60000 },
      );
      rememberLost(false);
      deletionStep("done");
      return deleted;
    } catch (error) {
      const unsure = deletionUnsure(error instanceof ConsoleError ? error : undefined, deletionLost());
      rememberLost(unsure);
      deletionStep(unsure ? "unsure" : "refused");
      if (unsure)
        throw new ConsoleError(0, "deletion_unconfirmed", "We couldn’t confirm the deletion.");
      throw error;
    }
  }
  balance(signal?: AbortSignal) {
    return this.run<Schema["Balance"]>(
      this.own("/console/balance"),
      (demo) => demo.balance(),
      { signal },
    );
  }
  limits(signal?: AbortSignal) {
    return this.run<Schema["Limits"]>(
      "/console/limits",
      (demo) => demo.limits(),
      { signal },
    );
  }
  keys(cursor?: string, signal?: AbortSignal) {
    return this.run<KeyList>(
      url(this.own("/console/api-keys"), { status: "all", cursor }),
      (demo) => demo.keys(cursor),
      { signal },
    );
  }
  createKey(body: KeyInput, idempotencyKey: string) {
    return this.run<CreatedKey>(
      this.own("/console/api-keys"),
      (demo) => demo.createKey(body, idempotencyKey),
      { method: "POST", body, idempotencyKey },
    );
  }
  patchKey(id: string, body: KeyInput) {
    return this.run<Key>(
      this.own(`/console/api-keys/${encodeURIComponent(id)}`),
      (demo) => demo.patchKey(id, body),
      { method: "PATCH", body },
    );
  }
  revokeKey(id: string) {
    return this.run<void>(
      this.own(`/console/api-keys/${encodeURIComponent(id)}`),
      (demo) => demo.revokeKey(id),
      { method: "DELETE" },
    );
  }
  usage(range: Range, keyId?: string, signal?: AbortSignal) {
    return this.run<Schema["UsageSeries"]>(
      url(this.own("/console/usage"), { range, keyId }),
      (demo) => demo.usage(range, keyId),
      { signal },
    );
  }
  /** Not in Console API v2 yet, so the sidebar offers Analytics with sample data only. */
  breakdown(range: Range, groupBy: GroupBy, signal?: AbortSignal) {
    return this.run<UsageBreakdown>(
      url("/console/usage/breakdown", { range, groupBy }),
      (demo) => demo.breakdown(range, groupBy),
      { signal },
    );
  }
  activity(filters: ActivityFilters, signal?: AbortSignal) {
    return this.run<Page<Activity>>(
      url(this.own("/console/activity"), filters),
      (demo) => demo.activity(filters),
      { signal },
    );
  }
  request(id: string, signal?: AbortSignal) {
    return this.run<Schema["ActivityDetail"]>(
      this.own(`/console/activity/${encodeURIComponent(id)}`),
      (demo) => demo.request(id),
      { signal },
    );
  }
  models(signal?: AbortSignal) {
    return this.run<{ data: Model[] }>(
      "/public/models",
      (demo) => demo.models(),
      { signal },
    );
  }
  /** The personal quote, also used to preview a team top-up: the team route has none of its own. */
  quote(amountCents: number, signal?: AbortSignal) {
    return this.run<Quote>(
      url("/console/billing/quote", { amountCents }),
      (demo) => demo.quote(amountCents),
      { signal },
    );
  }
  /** What checkout charges for a pass or the reseller fee, before tax. */
  productQuote(product: ProductQuote["product"], signal?: AbortSignal) {
    return this.run<ProductQuote>(
      url("/console/billing/product-quote", { product }),
      (demo) => demo.productQuote(product),
      { signal },
    );
  }
  topUps(cursor?: string, signal?: AbortSignal) {
    return this.run<Page<TopUp>>(
      url(this.own("/console/billing/topups"), { cursor }),
      (demo) => demo.topUps(cursor),
      { signal },
    );
  }
  topUp(id: string, signal?: AbortSignal) {
    return this.run<TopUp>(
      this.own(`/console/billing/topups/${encodeURIComponent(id)}`),
      (demo) => demo.topUp(id),
      { signal },
    );
  }
  startTopUp(amountCents: number, idempotencyKey: string) {
    return this.run<CreateTopUp>(
      this.own("/console/billing/topups"),
      (demo) => demo.startTopUp(amountCents, idempotencyKey),
      {
        method: "POST",
        body: { amountCents },
        idempotencyKey,
      },
    );
  }
  startMembership(priceId: PriceId, idempotencyKey: string) {
    return this.run<{ url: string }>(
      "/console/billing/membership/checkout",
      (demo) => demo.startMembership(priceId, idempotencyKey),
      {
        method: "POST",
        body: { priceId },
        idempotencyKey,
      },
    );
  }
  portal() {
    return this.run<{ url: string }>(
      "/console/billing/portal",
      (demo) => demo.portal(),
      { method: "POST" },
    );
  }
  async completeSampleCheckout(kind: string, id: string, paid: boolean) {
    const demo = await this.sample;
    demo?.completeCheckout(kind, id, paid);
  }
  /** GET /console/reseller: reselling status, fee credit and bonus. Personal only. */
  reseller(signal?: AbortSignal) {
    return this.run<Reseller>("/console/reseller", (demo) => demo.reseller(), { signal });
  }
  alerts(signal?: AbortSignal) {
    return this.run<Schema["Alerts"]>(
      "/console/billing/alerts",
      (demo) => demo.alerts(),
      { signal },
    );
  }
  saveAlerts(body: Schema["Alerts"]) {
    return this.run<Schema["Alerts"]>(
      "/console/billing/alerts",
      (demo) => demo.saveAlerts(body),
      { method: "PUT", body },
    );
  }
  profile(signal?: AbortSignal) {
    return this.run<Schema["BillingProfile"]>(
      "/console/billing/profile",
      (demo) => demo.profile(),
      { signal },
    );
  }
  saveProfile(body: Schema["BillingProfile"]) {
    return this.run<Schema["BillingProfile"]>(
      "/console/billing/profile",
      (demo) => demo.saveProfile(body),
      { method: "PUT", body },
    );
  }
}
