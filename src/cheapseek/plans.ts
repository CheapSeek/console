// This console's one door to packages/contracts/plans.json. Prices, limits and plan names
// are never typed by hand. scripts/console.mjs writes the copy used here without the
// contract's internal notes.
import raw from "./generated/plans.json";

const [first] = raw.models;
export const leadModel = { id: first!.id, name: first!.displayName };
export const sectionName = {
	standard: raw.sections.standard.displayName,
	cyber: raw.sections.cyber.displayName,
};
export const modelName = (id: string) =>
	raw.models.find((model) => model.id === id)?.displayName ?? id;
export const topUp = {
	...raw.topUp,
	/** Top-ups are whole dollars, also before plans.json names the step. */
	stepCents: (raw.topUp as { stepCents?: number }).stepCents ?? 100,
};
export const priceClasses = raw.priceClasses;

const { superPass } = raw;
export const pass = {
	name: superPass.shortName,
	monthly: superPass.prices.find((price) => price.interval === "month")!,
	annual: superPass.prices.find((price) => price.interval === "year")!,
	/** The yearly refund rule: the monthly price is kept for each month
	 *  started, and the payment costs where the law allows; the rest is refunded. Unused within fullRefundDays, all of it. */
	refund: {
		fullRefundDays: superPass.annualRefund.fullRefundDays,
		deductCents: superPass.prices.find(
			(price) => price.id === superPass.annualRefund.deductPriceId,
		)!.amountCents,
	},
	/** Free requests run at full speed while the paid balance is at least this. */
	freeSpeedBalanceCents: superPass.freeCredits.fullSpeedMinBalanceCents,
};
/** Most seats a team can have; null until plans.json has it. Above it: talk to us. */
export const teamMaxSeats =
	(raw.teamPass as { maxSeats?: number } | undefined)?.maxSeats ?? null;
export const yearlySavingCents =
	pass.monthly.amountCents * 12 - pass.annual.amountCents;

/** Price classes the API can return. A reseller class exists once plans.json has the reseller terms. */
export type PriceClass = "payg" | "member" | "reseller";
const classes = priceClasses as Partial<Record<PriceClass, { displayName: string }>>;
/** The name of a price class, from plans.json; the member class is named after the pass. */
export const className = (priceClass: PriceClass) =>
	priceClass === "member" ? pass.name : (classes[priceClass]?.displayName ?? priceClass);

type ResellerTerms = {
	signupFeeCents: number;
	feeCredit: { afterTopUpsCents: number; creditCents: number };
	topUpBonus: { windowDays: number; tiers: { fromCents: number; bonusPercent: number }[] };
	concurrency: "payg" | "member";
};
/** Reseller terms; null until plans.json has them. */
export const resellerTerms = (raw as { reseller?: ResellerTerms }).reseller ?? null;

/** Requests at the same time per price class, from the first tier (tiers rise with lifetime top-ups). */
const [firstTier] = raw.concurrency.tiers;
export const concurrencyFor = (priceClass: PriceClass) =>
	firstTier![priceClass === "reseller" ? (resellerTerms?.concurrency ?? "member") : priceClass];
export const concurrencyRises = raw.concurrency.tiers.length > 1;
