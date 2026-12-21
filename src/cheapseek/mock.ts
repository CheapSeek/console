import plans from "./generated/plans.json";
import { consolePath } from "./config";
import { pass, resellerTerms } from "./plans";
import {
  ConsoleError,
  type ActivityFilters,
  type InviteRole,
  type Me,
  type MemberChange,
  type Team,
  type TeamChange,
  type TeamInvite,
  type TeamMember,
  type TeamRole,
  type Key,
  type KeyInput,
  type Model,
  type Page,
  type PriceId,
  type ProductQuote,
  type Reseller,
  type Range,
  type Schema,
  type TopUp,
} from "./api";
import type { GroupBy, UsageBreakdown } from "./breakdown";
import type { Scenario } from "./scenarios";

const day = 86400000;
const hour = day / 24;
const ranges = {
  "1h": [hour, 60000, "minute"],
  "24h": [day, hour, "hour"],
  "7d": [7 * day, hour, "hour"],
  "30d": [30 * day, day, "day"],
  "90d": [90 * day, day, "day"],
} as const;
/** A made-up payment fee, so the sample checkout shows the line. Real ones come from the API. */
const sampleFee = (cents: number) => Math.round(cents * 0.05) + 40;
const iso = (time: number) => new Date(time).toISOString();
const models: Model[] = plans.models.map((model) => ({
  id: model.id,
  displayName: model.displayName,
  section: model.section === "cyber" ? "cyber" : "standard",
  status: model.status === "coming_soon" ? "coming_soon" : "available",
  disclosure: model.disclosure,
  quantization: model.quantization,
  contextTokens: model.contextTokens,
  maxOutputTokens: model.maxOutputTokens,
  inputModalities: model.inputModalities as Model["inputModalities"],
  speedTokensPerSecond: model.speedTokensPerSecond,
  prices: model.prices as Model["prices"],
}));

type Sample = {
  keys: Key[];
  topUps: TopUp[];
  alerts: Schema["Alerts"];
  profile: Schema["BillingProfile"];
  membership: Schema["Membership"] | null;
  keyAttempts: Record<string, string>;
  topUpAttempts: Record<string, string>;
  passAttempts: Record<string, PriceId>;
};

function checkoutUrl(scenario: Scenario, kind: string, id: string) {
  return `${consolePath("/billing/")}?${new URLSearchParams({ demo: scenario, sampleCheckout: kind, sampleId: id })}`;
}

function page<Row>(rows: Row[], limit: number, cursor?: string): Page<Row> {
  const start = cursor ? Number(cursor) : 0;
  return {
    data: rows.slice(start, start + limit),
    nextCursor: start + limit < rows.length ? String(start + limit) : null,
  };
}

function find<Row extends { id: string }>(rows: Row[], id: string) {
  const row = rows.find((item) => item.id === id);
  if (!row)
    throw new ConsoleError(
      404,
      "not_found",
      "This item is no longer available.",
    );
  return row;
}

/** A small repeatable random source, so the sample looks the same on every visit. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** About three months of requests: busier on weekdays, and growing over time. */
function sampleActivity(now: number, keys: Key[], low: boolean) {
  const random = randomFrom(1612);
  const pick = <Item>(items: readonly Item[]) =>
    items[Math.floor(random() * items.length)]!;
  const usual = [0, 0, 0, 0, 1, 3, 6, 8, 10].map((index) => models[index]!);
  const priceClass = low ? "payg" : "member";
  const rows: Schema["ActivityDetail"][] = [];
  for (let back = 0; back < 86; back += 1) {
    const weekday = new Date(now - back * day).getUTCDay();
    const quiet = weekday === 0 || weekday === 6;
    const amount = Math.round(
      (quiet ? 1.5 : 5) * (1.35 - back / 110) + random() * 3,
    );
    for (let index = 0; index < amount; index += 1) {
      const at = now - back * day - (90000 + random() * (day - 90000));
      const open = keys.filter(
        (key) =>
          Date.parse(key.createdAt) < at &&
          (!key.revokedAt || Date.parse(key.revokedAt) > at),
      );
      const key =
        random() < 0.6
          ? (open[0] ?? keys[0]!)
          : pick(open.length ? open : keys);
      const model = pick(usual);
      const prices = model.prices[priceClass];
      const chance = random();
      const status =
        chance > 0.975
          ? "rejected"
          : chance > 0.96
            ? "error"
            : chance > 0.94
              ? "cancelled"
              : "ok";
      const rejected = status === "rejected";
      const inputTokens = rejected ? 0 : Math.round(8000 + random() * 190000);
      const cachedInputTokens = rejected ? 0 : Math.round(random() * 620000);
      const outputTokens = rejected ? 0 : Math.round(400 + random() * 14000);
      rows.push({
        id: "",
        createdAt: iso(at),
        settledAt: iso(at),
        keyId: key.id,
        keyName: key.name,
        model: model.id,
        endpoint: pick(["messages", "chat.completions", "responses"] as const),
        status,
        errorCode: rejected
          ? "concurrency_limit"
          : status === "error"
            ? "upstream_unavailable"
            : null,
        inputTokens,
        cachedInputTokens,
        outputTokens,
        costMicroUsd: Math.round(
          (inputTokens * prices.inputNanoUsdPerToken +
            cachedInputTokens * prices.cachedInputNanoUsdPerToken +
            outputTokens * prices.outputNanoUsdPerToken) /
            1000,
        ),
        freeMicroUsd: 0,
        grace: false,
        ttftMs: rejected ? null : Math.round(240 + random() * 900),
        durationMs: rejected
          ? null
          : Math.round(1800 + outputTokens * (3 + random() * 5)),
        priceClass,
        prices: rejected ? null : prices,
      });
    }
  }
  return rows
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((row, index, all) => ({
      ...row,
      id: `req_demo_${4000 + all.length - index}`,
    }));
}

/** Top-ups, newest first, that together cover what was spent. The second one expired. */
function sampleTopUps(spentMicroUsd: number, low: boolean) {
  const preset = plans.topUp.presetsCents[low ? 0 : 1]!;
  const needed = Math.max(1, Math.ceil(spentMicroUsd / 10000 / preset));
  return Array.from({ length: needed + 2 }, () => preset);
}

/** One account's sample data: the personal account, or (with teamId) a team's own. */
export function createDemo(scenario: Scenario, teamId?: string) {
  const now = Date.now();
  const fresh = scenario === "new";
  const low = ["low", "used-up", "grace"].includes(scenario);
  const monthly = plans.superPass.prices.find(
    (price) => price.interval === "month",
  )!;
  const activePass = (priceId: PriceId): Schema["Membership"] => ({
    source: "subscription",
    activeUntil: iso(now + (priceId === monthly.id ? 30 : 365) * day),
    priceId,
    status: "active",
    cancelAtPeriodEnd: false,
  });
  const created = now - 88 * day;
  const names = teamId
    ? ["CI pipeline", "Support bot", "Staging", "Old prototype"]
    : ["Production", "Local development", "Nightly evals", "Old laptop"];
  const sampleKeys: Key[] = [
    {
      name: "Production",
      prefix: "zE2dA7cW",
      age: 86,
      cap: { amountMicroUsd: 25000000, period: "month" },
    },
    {
      name: "Local development",
      prefix: "kF9qU3mJ",
      age: 71,
      cap: { amountMicroUsd: 1000000, period: "day" },
    },
    {
      name: "Nightly evals",
      prefix: "bT5xH8pN",
      age: 40,
      cap: null,
      expiresIn: 50,
    },
    { name: "Old laptop", prefix: "rW4sY6vL", age: 88, cap: null, revoked: 34 },
  ].map((key, index) => ({
    id: `demo-key-${teamId ?? "personal"}-${index}`,
    name: names[index]!,
    prefix: key.prefix,
    createdAt: iso(now - key.age * day),
    lastUsedAt: null,
    revokedAt: key.revoked ? iso(now - key.revoked * day) : null,
    expiresAt: key.expiresIn ? iso(now + key.expiresIn * day) : null,
    spendCap: key.cap as Key["spendCap"],
    spentInPeriodMicroUsd: 0,
  }));
  const activity = fresh ? [] : sampleActivity(now, sampleKeys, low);
  const spent = activity.reduce((total, row) => total + row.costMicroUsd, 0);
  const startOf = {
    day: Math.floor(now / day) * day,
    month: Date.UTC(
      new Date(now).getUTCFullYear(),
      new Date(now).getUTCMonth(),
    ),
    total: 0,
  };
  for (const key of sampleKeys) {
    const own = activity.filter((row) => row.keyId === key.id);
    key.lastUsedAt =
      own.find((row) => row.status !== "rejected")?.createdAt ?? null;
    const since = startOf[key.spendCap?.period ?? "total"];
    key.spentInPeriodMicroUsd = own
      .filter((row) => Date.parse(row.createdAt) >= since)
      .reduce((total, row) => total + row.costMicroUsd, 0);
  }
  // Past top-ups cover past spend, so the balance is always their difference.
  const credits = fresh ? [] : sampleTopUps(spent, low);
  const state: Sample = {
    keys: fresh ? [] : sampleKeys,
    topUps: credits.map((amountCents, index) => {
      const at = iso(now - (6 + (80 * index) / credits.length) * day);
      const status = index === 1 ? "expired" : "paid";
      return {
        id: `topup_demo_${credits.length - index}`,
        createdAt: at,
        paidAt: status === "paid" ? at : null,
        amountCents,
        feeCents: 0,
        chargedMinor: status === "paid" ? amountCents : null,
        currency: plans.currency,
        status,
        paymentRail: "international",
      };
    }),
    alerts: {
      lowBalanceEnabled: plans.lowBalanceAlert.enabledByDefault,
      lowBalanceThresholdCents: plans.lowBalanceAlert.defaultThresholdCents,
    },
    profile: {},
    membership:
      fresh || low || teamId || scenario === "reseller" ? null : activePass(monthly.id as PriceId),
    keyAttempts: {},
    topUpAttempts: {},
    passAttempts: {},
  };
  const storageKey = `cheapseek-console-gateway-demo:${scenario}${teamId ? `:${teamId}` : ""}`;
  try {
    const previous = sessionStorage.getItem(storageKey);
    if (previous) Object.assign(state, JSON.parse(previous));
  } catch {
    /* The demo works in-memory when browser storage is unavailable. */
  }
  const save = () => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      /* Optional demo persistence. */
    }
  };

  // A reseller account: personal only, never with a pass.
  const reselling = scenario === "reseller" && !teamId && !!resellerTerms;
  const paid = () =>
    state.topUps
      .filter((row) => row.status === "paid")
      .reduce((total, row) => total + row.amountCents * 10000, 0);
  // What each low state has left of its first top-ups. "Grace" has spent one request more.
  const left =
    scenario === "low"
      ? plans.lowBalanceAlert.defaultThresholdCents * 4700
      : scenario === "grace"
        ? -142000
        : 0;
  const credited = credits.reduce(
    (total, cents, index) => total + (index === 1 ? 0 : cents * 10000),
    0,
  );
  const settled = low ? credited - left : spent;
  const available = () => paid() - (fresh ? 0 : settled);

  /** The chosen requests added up into the range's points. Refused ones don't count. */
  const series = (
    range: Range,
    wanted: (row: Schema["ActivityDetail"]) => boolean,
  ): Schema["UsageSeries"] & { rows: Schema["ActivityDetail"][] } => {
    const [period, step, bucket] = ranges[range];
    const start = Math.floor((now - period) / step) * step;
    const end = Math.floor(now / step) * step;
    const blank = (time: number) => ({
      t: iso(time),
      requests: 0,
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      spendMicroUsd: 0,
    });
    const points = Array.from(
      { length: (end - start) / step + 1 },
      (_, index) => blank(start + index * step),
    );
    const totals = blank(start);
    const rows = activity.filter((row) => {
      const point =
        points[Math.floor((Date.parse(row.createdAt) - start) / step)];
      if (!point || row.status === "rejected" || !wanted(row)) return false;
      for (const target of [point, totals]) {
        target.requests += 1;
        target.inputTokens += row.inputTokens;
        target.cachedInputTokens += row.cachedInputTokens;
        target.outputTokens += row.outputTokens;
        target.spendMicroUsd += row.costMicroUsd;
      }
      return true;
    });
    return { range, bucket, points, totals, rows };
  };

  return {
    async beforeRequest(method: string, signal?: AbortSignal) {
      if (scenario === "loading")
        await new Promise<void>((resolve, reject) => {
          const stop = () => {
            clearTimeout(timer);
            reject(signal?.reason);
          };
          const timer = setTimeout(() => {
            signal?.removeEventListener("abort", stop);
            resolve();
          }, 18000);
          if (signal?.aborted) stop();
          else signal?.addEventListener("abort", stop, { once: true });
        });
      signal?.throwIfAborted();
      if (
        scenario === "error" ||
        (scenario === "mutation-error" && method !== "GET")
      ) {
        throw new ConsoleError(
          503,
          "service_unavailable",
          "The sample service is unavailable.",
          "2",
        );
      }
    },
    me(): Me {
      return {
        user: {
          id: "demo",
          email: "developer@example.test",
          name: "Demo developer",
        },
        account: {
          id: "demo-personal",
          kind: "personal",
          status: "active",
          createdAt: iso(fresh ? now : created),
        },
        membership: state.membership,
        priceClass: reselling ? "reseller" : state.membership ? "member" : "payg",
        flags: {
          hasKey: state.keys.some((key) => !key.revokedAt),
          hasRequest: activity.length > 0,
          hasTopUp: paid() > 0,
        },
        checkout: {
          topUp: scenario !== "payments-soon",
          superPass: scenario !== "payments-soon",
          teamPass: scenario !== "payments-soon",
          reseller: scenario !== "payments-soon",
        },
      };
    },
    balance(): Schema["Balance"] {
      // Free tokens for SuperPass members, with the caps from plans.json. Since 2026-12-16 the
      // allowance is counted in tokens, so freeMicroUsd is always 0.
      const { freeCredits: free } = plans.superPass;
      const credits: Schema["Balance"]["freeCredits"] =
        scenario === "free-credits"
          ? {
              models: free.models,
              fiveHour: {
                inputTokens: 9400000,
                outputTokens: 310000,
                freshInputTokens: 1100000,
                inputCap: free.fiveHour.inputTokens,
                outputCap: free.fiveHour.outputTokens,
                freshInputCap: free.fiveHour.freshInputTokens,
                resetsAt: iso(now + 2.4 * 3600000),
              },
              week: {
                inputTokens: 61000000,
                outputTokens: 920000,
                freshInputTokens: 5200000,
                inputCap: free.weekly.inputTokens,
                outputCap: free.weekly.outputTokens,
                freshInputCap: free.weekly.freshInputTokens,
                resetsAt: iso(now + 3.6 * day),
              },
              fullSpeedRequestsLeft: 412,
              throttled: false,
              throttledRequestsPerMinute: free.throttledRequestsPerMinute,
            }
          : null;
      const freeMicroUsd = 0;
      const paidMicroUsd = available();
      const availableMicroUsd = paidMicroUsd + freeMicroUsd;
      return {
        availableMicroUsd,
        paidMicroUsd,
        freeMicroUsd,
        owedMicroUsd: Math.max(0, -availableMicroUsd),
        lifetimeTopUpMicroUsd: paid(),
        lifetimeSpendMicroUsd: paid() - paidMicroUsd,
        freeCredits: credits,
        lowBalance:
          availableMicroUsd < state.alerts.lowBalanceThresholdCents * 10000,
        grace: {
          eligible: scenario === "used-up" && availableMicroUsd <= 0,
          used: scenario === "grace" && availableMicroUsd <= 0,
        },
      };
    },
    reseller(): Reseller {
      const terms = resellerTerms;
      const tiers = terms?.topUpBonus.tiers ?? [];
      // Twelve days in, $320 topped up: no bonus yet, and the fee credit is part way.
      const topped = reselling ? 32000 : 0;
      const reached = tiers.filter((tier) => topped >= tier.fromCents).at(-1);
      const next = tiers.find((tier) => topped < tier.fromCents);
      const since = iso(now - 12 * day);
      return {
        status: reselling ? "active" : "none",
        since: reselling ? since : null,
        application: reselling
          ? { id: "rsa_demo", status: "paid", createdAt: since, paidAt: since }
          : null,
        fee: {
          amountCents: terms?.signupFeeCents ?? 0,
          paid: reselling,
          credited: false,
          creditedAt: null,
          progressCents: Math.min(topped, terms?.feeCredit.afterTopUpsCents ?? 0),
          targetCents: terms?.feeCredit.afterTopUpsCents ?? 0,
        },
        bonus: {
          windowDays: terms?.topUpBonus.windowDays ?? 0,
          windowTopUpCents: topped,
          bonusPercent: reached?.bonusPercent ?? 0,
          next: next
            ? { fromCents: next.fromCents, bonusPercent: next.bonusPercent, remainingCents: next.fromCents - topped }
            : null,
        },
      };
    },
    limits(): Schema["Limits"] {
      const tiers = plans.concurrency.tiers.map((tier, index, all) => ({
        ...tier,
        current:
          paid() >= tier.lifetimeTopUpCents * 10000 &&
          (!all[index + 1] ||
            paid() < all[index + 1]!.lifetimeTopUpCents * 10000),
      }));
      const current = tiers.find((tier) => tier.current)!;
      return {
        concurrency: {
          limit: current[state.membership || reselling ? "member" : "payg"],
          running: fresh || low ? 0 : 1,
        },
        tiers,
      };
    },
    keys(cursor?: string) {
      const revoked = state.keys.filter((key) => key.revokedAt).length;
      return {
        ...page(state.keys, 50, cursor),
        counts: { active: state.keys.length - revoked, revoked },
      };
    },
    createKey(body: KeyInput, attempt: string) {
      const existing = state.keyAttempts[attempt];
      if (existing) return find(state.keys, existing);
      const id = crypto.randomUUID();
      const prefix = id.slice(0, 8);
      const key: Key = {
        id,
        prefix,
        name: body.name ?? "",
        createdAt: iso(Date.now()),
        expiresAt: body.expiresAt ?? null,
        lastUsedAt: null,
        revokedAt: null,
        spendCap: body.spendCap ?? null,
        spentInPeriodMicroUsd: 0,
      };
      state.keys.unshift(key);
      state.keyAttempts[attempt] = id;
      save();
      return { ...key, secret: `demo_${id.replaceAll("-", "")}` };
    },
    patchKey(id: string, body: KeyInput) {
      const next = { ...find(state.keys, id), ...body };
      state.keys = state.keys.map((key) => (key.id === id ? next : key));
      save();
      return next;
    },
    revokeKey(id: string) {
      state.keys = state.keys.map((key) =>
        key.id === id ? { ...key, revokedAt: iso(Date.now()) } : key,
      );
      save();
    },
    usage(range: Range, keyId?: string): Schema["UsageSeries"] {
      const { rows: _, ...usage } = series(
        range,
        (row) => !keyId || row.keyId === keyId,
      );
      return usage;
    },
    breakdown(range: Range, groupBy: GroupBy): UsageBreakdown {
      const groups =
        groupBy === "model"
          ? models.map(({ id, displayName }) => ({ id, label: displayName }))
          : sampleKeys.map(({ id, name }) => ({ id, label: name }));
      return {
        range,
        groupBy,
        groups: groups.map((group) => {
          const { points, totals, rows } = series(
            range,
            (row) => (groupBy === "model" ? row.model : row.keyId) === group.id,
          );
          const part = (
            count: "inputTokens" | "cachedInputTokens",
            price: "inputNanoUsdPerToken" | "cachedInputNanoUsdPerToken",
          ) =>
            Math.round(
              rows.reduce(
                (sum, row) => sum + row[count] * (row.prices?.[price] ?? 0),
                0,
              ) / 1000,
            );
          const inputMicroUsd = part("inputTokens", "inputNanoUsdPerToken");
          const cachedInputMicroUsd = part(
            "cachedInputTokens",
            "cachedInputNanoUsdPerToken",
          );
          return {
            ...group,
            points,
            costs: {
              inputMicroUsd,
              cachedInputMicroUsd,
              outputMicroUsd:
                totals.spendMicroUsd - inputMicroUsd - cachedInputMicroUsd,
            },
          };
        }),
      };
    },
    activity(filters: ActivityFilters) {
      const rows = activity.filter(
        (row) =>
          (!filters.keyId || filters.keyId === row.keyId) &&
          (!filters.status || filters.status === row.status) &&
          (!filters.from || row.createdAt >= filters.from) &&
          (!filters.to || row.createdAt <= filters.to),
      );
      return page(rows, filters.limit ?? 50, filters.cursor);
    },
    request: (id: string) => find(activity, id),
    models: () => ({ data: models }),
    quote(amountCents: number) {
      return {
        amountCents,
        feeCents: sampleFee(amountCents),
        totalCents: amountCents + sampleFee(amountCents),
        currency: plans.currency,
        paymentRail: "international" as const,
      };
    },
    productQuote(product: ProductQuote["product"]): ProductQuote {
      const amountCents =
        product === "reseller-fee"
          ? (resellerTerms?.signupFeeCents ?? 0)
          : [pass.monthly, pass.annual].find((price) => price.id === product)!
              .amountCents;
      const feeCents = sampleFee(amountCents);
      return {
        product,
        amountCents,
        feeCents,
        totalCents: amountCents + feeCents,
        currency: plans.currency,
      };
    },
    deleteMe: () => ({ deletedAt: iso(Date.now()) }),
    topUps: (cursor?: string) => page(state.topUps, 25, cursor),
    topUp: (id: string) => find(state.topUps, id),
    startTopUp(amountCents: number, attempt: string) {
      const id = state.topUpAttempts[attempt] ?? crypto.randomUUID();
      if (!state.topUpAttempts[attempt]) {
        state.topUps.unshift({
          id,
          createdAt: iso(Date.now()),
          amountCents,
          feeCents: sampleFee(amountCents),
          paymentRail: "international",
          status: "pending",
        });
        state.topUpAttempts[attempt] = id;
        save();
      }
      return {
        topUp: find(state.topUps, id),
        checkoutUrl: checkoutUrl(scenario, "top-up", id),
      };
    },
    startMembership(priceId: PriceId, attempt: string) {
      state.passAttempts[attempt] ??= priceId;
      save();
      return { url: checkoutUrl(scenario, "membership", attempt) };
    },
    completeCheckout(kind: string, id: string, paid: boolean) {
      if (kind === "top-up") {
        const item = find(state.topUps, id);
        if (item.status !== "pending") return;
        state.topUps = state.topUps.map((row) =>
          row.id !== id
            ? row
            : {
                ...row,
                status: paid ? "paid" : "expired",
                ...(paid
                  ? {
                      paidAt: iso(Date.now()),
                      chargedMinor: row.amountCents + (row.feeCents ?? 0),
                      currency: plans.currency,
                    }
                  : {}),
              },
        );
      }
      if (kind === "membership" && paid && state.passAttempts[id])
        state.membership = activePass(state.passAttempts[id]);
      save();
    },
    portal: () => ({ url: checkoutUrl(scenario, "portal", "settings") }),
    alerts: () => state.alerts,
    saveAlerts(body: Schema["Alerts"]) {
      state.alerts = body;
      save();
      return body;
    },
    profile: () => state.profile,
    saveProfile(body: Schema["BillingProfile"]) {
      state.profile = body;
      save();
      return body;
    },
  };
}

export type Demo = ReturnType<typeof createDemo>;

type SampleTeam = {
  team: Team;
  members: TeamMember[];
  invites: TeamInvite[];
  /** Which sample data the team's own pages show. */
  flavour: Scenario;
};

const you = { userId: "demo", name: "Demo developer", email: "developer@example.test" };
const refuse = (status: number, code: string, message: string) =>
  new ConsoleError(status, code, message);

/** Two sample teams: one you own and one you joined as a member. */
function sampleTeams(now: number): SampleTeam[] {
  const person = (
    userId: string,
    name: string | null,
    email: string,
    role: TeamRole,
    daysAgo: number,
    extra: Partial<TeamMember> = {},
  ): TeamMember => ({ userId, name, email, role, createdAt: iso(now - daysAgo * day), ...extra });
  const pass = iso(now + 23 * day);
  const northwind: SampleTeam = {
    flavour: "active",
    team: {
      id: "team_demo_northwind",
      name: "Northwind Labs",
      status: "active",
      role: "owner",
      seats: 10,
      membersUsed: 4,
      openInvites: 2,
      passActiveUntil: pass,
      stopUseWithoutPass: false,
      createdAt: iso(now - 40 * day),
    },
    members: [
      person(you.userId, you.name, you.email, "owner", 40, { spendCap: null, monthSpendMicroUsd: 4210000 }),
      person("demo_priya", "Priya Raman", "priya@northwind.example", "admin", 38, { spendCap: null, monthSpendMicroUsd: 2960000 }),
      person("demo_tomas", "Tomás Ortega", "tomas@northwind.example", "member", 21, {
        spendCap: { amountCents: 5000, period: "month" },
        monthSpendMicroUsd: 1830000,
      }),
      person("demo_jun", null, "jun@northwind.example", "member", 6, { spendCap: null, monthSpendMicroUsd: 0 }),
    ],
    invites: [
      {
        id: "inv_demo_lena",
        email: "lena@northwind.example",
        role: "member",
        createdAt: iso(now - 2 * day),
        expiresAt: iso(now + 5 * day),
        invitedBy: you,
      },
      {
        id: "inv_demo_ops",
        email: "ops@northwind.example",
        role: "admin",
        createdAt: iso(now - 5 * day),
        expiresAt: iso(now + 2 * day),
        invitedBy: you,
      },
    ],
  };
  const harbor: SampleTeam = {
    flavour: "low",
    team: {
      id: "team_demo_harbor",
      name: "Harbor Analytics",
      status: "active",
      role: "member",
      seats: 5,
      membersUsed: 3,
      openInvites: 0,
      passActiveUntil: iso(now + 9 * day),
      stopUseWithoutPass: true,
      createdAt: iso(now - 70 * day),
    },
    members: [
      person("demo_sam", "Sam Okafor", "sam@harbor.example", "owner", 70),
      person("demo_ana", "Ana Lima", "ana@harbor.example", "admin", 64),
      person(you.userId, you.name, you.email, "member", 15),
    ],
    invites: [],
  };
  return [northwind, harbor];
}

/**
 * Everything the sample answers: the personal account, each team's own data, and the teams with
 * their members and invites. The rules follow the Console API contract, so the screens meet the
 * same refusals as on a real account. Invite tokens to try on the join page: "expired",
 * "other-email", "full", "joined", or anything else to join a new sample team.
 */
export function createWorld(scenario: Scenario) {
  const now = Date.now();
  const personal = createDemo(scenario);
  const storageKey = `cheapseek-console-gateway-demo:${scenario}:teams`;
  let teams: SampleTeam[] = scenario === "new" ? [] : sampleTeams(now);
  try {
    const previous = sessionStorage.getItem(storageKey);
    if (previous) teams = JSON.parse(previous);
  } catch {
    /* In memory only. */
  }
  const save = () => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(teams));
    } catch {
      /* Optional. */
    }
  };
  const demos = new Map<string, Demo>();
  const entry = (teamId: string) => {
    const found = teams.find((item) => item.team.id === teamId);
    if (!found) throw refuse(404, "not_found", "This team is no longer available.");
    return found;
  };
  const counted = (item: SampleTeam) => {
    item.team.membersUsed = item.members.length;
    item.team.openInvites = item.invites.length;
    return item.team;
  };
  const manager = (item: SampleTeam) => {
    if (item.team.role === "member")
      throw refuse(403, "forbidden", "Only the team’s owner and admins can do this.");
  };
  const ownerOnly = (item: SampleTeam) => {
    if (item.team.role !== "owner")
      throw refuse(403, "forbidden", "Only the team’s owner can change an admin.");
  };
  const join = (team: Team, members: TeamMember[]) => {
    teams.push({ team, members, invites: [], flavour: "new" });
    save();
    return team;
  };

  return {
    /** The data behind an account's own pages. A team shares the person's profile and membership. */
    demo(teamId?: string): Demo {
      if (!teamId) return personal;
      let demo = demos.get(teamId);
      if (!demo) {
        const flavour = teams.find((item) => item.team.id === teamId)?.flavour ?? "new";
        const own = createDemo(flavour, teamId);
        demo = {
          ...own,
          beforeRequest: personal.beforeRequest,
          me: personal.me,
          limits: personal.limits,
          quote: personal.quote,
          alerts: personal.alerts,
          saveAlerts: personal.saveAlerts,
          profile: personal.profile,
          saveProfile: personal.saveProfile,
          startMembership: personal.startMembership,
          portal: personal.portal,
        };
        demos.set(teamId, demo);
      }
      return demo;
    },
    teams: () => ({ data: teams.map(counted) }),
    createTeam(name: string) {
      if (teams.filter((item) => item.team.role === "owner").length >= 5)
        throw refuse(409, "team_limit_reached", "You can own up to 5 teams.");
      return join(
        {
          id: `team_demo_${crypto.randomUUID().slice(0, 8)}`,
          name,
          status: "active",
          role: "owner",
          seats: 0,
          membersUsed: 1,
          openInvites: 0,
          passActiveUntil: null,
          stopUseWithoutPass: false,
          createdAt: iso(Date.now()),
        },
        [{ ...you, role: "owner", createdAt: iso(Date.now()), spendCap: null, monthSpendMicroUsd: 0 }],
      );
    },
    updateTeam(teamId: string, change: TeamChange) {
      const item = entry(teamId);
      manager(item);
      if (change.name !== undefined) item.team.name = change.name;
      if (change.stopUseWithoutPass !== undefined)
        item.team.stopUseWithoutPass = change.stopUseWithoutPass;
      save();
      return counted(item);
    },
    invites(teamId: string) {
      const item = entry(teamId);
      manager(item);
      return { data: item.invites };
    },
    invite(teamId: string, email: string, role: InviteRole) {
      const item = entry(teamId);
      manager(item);
      if (role === "admin") ownerOnly(item);
      const lower = email.toLowerCase();
      if (item.members.some((member) => member.email.toLowerCase() === lower))
        throw refuse(409, "already_member", "This person is already in the team.");
      if (item.invites.some((invite) => invite.email.toLowerCase() === lower))
        throw refuse(409, "invite_exists", "This email already has an open invite.");
      if (item.members.length + item.invites.length >= item.team.seats)
        throw refuse(409, "team_seats_full", "Every seat is taken or invited.");
      const invite: TeamInvite = {
        id: `inv_demo_${crypto.randomUUID().slice(0, 8)}`,
        email,
        role,
        createdAt: iso(Date.now()),
        expiresAt: iso(Date.now() + 7 * day),
        invitedBy: you,
      };
      item.invites.unshift(invite);
      save();
      return invite;
    },
    revokeInvite(teamId: string, inviteId: string) {
      const item = entry(teamId);
      manager(item);
      item.invites = item.invites.filter((invite) => invite.id !== inviteId);
      save();
    },
    members(teamId: string) {
      const item = entry(teamId);
      // Only the owner and admins see caps and spend.
      return {
        data:
          item.team.role === "member"
            ? item.members.map(({ spendCap: _, monthSpendMicroUsd: __, ...member }) => member)
            : item.members,
      };
    },
    changeMember(teamId: string, userId: string, body: MemberChange) {
      const item = entry(teamId);
      manager(item);
      const member = item.members.find((row) => row.userId === userId);
      if (!member) throw refuse(404, "not_found", "This person is no longer in the team.");
      if (member.role === "owner")
        throw refuse(403, "forbidden", "The owner’s role can’t be changed.");
      if (body.role && (member.role === "admin" || body.role === "admin")) ownerOnly(item);
      if (member.role === "admin" && body.spendCap !== undefined) ownerOnly(item);
      if (body.role) member.role = body.role;
      if (body.spendCap !== undefined) member.spendCap = body.spendCap;
      save();
      return member;
    },
    removeMember(teamId: string, userId: string) {
      const item = entry(teamId);
      const member = item.members.find((row) => row.userId === userId);
      if (!member) throw refuse(404, "not_found", "This person is no longer in the team.");
      if (member.role === "owner")
        throw refuse(403, "forbidden", "The owner can’t leave or be removed.");
      if (userId === you.userId) {
        teams = teams.filter((row) => row !== item);
        save();
        return;
      }
      manager(item);
      if (member.role === "admin") ownerOnly(item);
      item.members = item.members.filter((row) => row !== member);
      save();
    },
    acceptInvite(token: string) {
      if (token === "expired")
        throw refuse(410, "invite_invalid", "This invite has expired or is no longer valid.");
      if (token === "other-email")
        throw refuse(403, "invite_email_mismatch", "This invite was sent to another email.");
      if (token === "full")
        throw refuse(409, "team_seats_full", "The team has no free seats.");
      const joined = teams.find((item) => item.team.id === "team_demo_lakeside");
      if (token === "joined" || joined)
        throw refuse(409, "already_member", "You are already in this team.");
      return join(
        {
          id: "team_demo_lakeside",
          name: "Lakeside Studio",
          status: "active",
          role: "member",
          seats: 8,
          membersUsed: 4,
          openInvites: 1,
          passActiveUntil: iso(Date.now() + 18 * day),
          stopUseWithoutPass: false,
          createdAt: iso(Date.now() - 30 * day),
        },
        [
          { userId: "demo_kai", name: "Kai Moreno", email: "kai@lakeside.example", role: "owner", createdAt: iso(Date.now() - 30 * day) },
          { ...you, role: "member", createdAt: iso(Date.now()) },
        ],
      );
    },
  };
}

export type SampleWorld = ReturnType<typeof createWorld>;
