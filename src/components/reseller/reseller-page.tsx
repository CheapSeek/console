"use client";

// The reseller page. CheapSeek's own code. Terms come from plans.json
// (reseller), the account's progress from GET /console/reseller and prices from GET /public/models.

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import type { ComponentProps } from "react";

import { ConsoleError, type Model, type Reseller } from "@/cheapseek/api";
import { sitePath } from "@/cheapseek/config";
import {
	meOptions,
	modelsOptions,
	productQuoteOptions,
	resellerOptions,
	useAccount,
	useApi,
	useOnSale,
} from "@/cheapseek/context";
import { charged, date, tokenRate, wholeCurrency } from "@/cheapseek/format";
import { className, concurrencyFor, resellerTerms } from "@/cheapseek/plans";
import {
	ConsoleLink,
	EmptyState,
	ErrorState,
	Facts,
	Loading,
	ModelMark,
	Notice,
	PageHeader,
} from "@/components/common";
import { BuyButton, PaymentsNotice } from "@/components/billing/payments";
import { useOpen } from "@/components/shell/actions";
import { Badge } from "@/lib/components/badge";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import { Progress } from "@/lib/components/progress";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";
import { cn } from "@/lib/utils";

const statusNames: Record<Reseller["status"], string> = {
	none: "Not a reseller",
	pending_payment: "Waiting for the fee",
	active: "Active",
	revoked: "Ended",
};
const share = (part: number, whole: number) => (whole > 0 ? Math.min(100, (part / whole) * 100) : 0);

/** The way to the website's reseller sign-up, inactive until that opens. */
function SignUp({ children, ...props }: ComponentProps<typeof Button>) {
	return useOnSale("reseller") ? (
		<Button asChild {...props}>
			<a href={sitePath("resellers/sign-up/")}>{children}</a>
		</Button>
	) : (
		<Button disabled {...props}>
			Opening soon
		</Button>
	);
}

/** For accounts that aren't resellers: what reselling is, with the terms from plans.json. */
function Explainer({ hasPass }: { hasPass: boolean }) {
	const terms = resellerTerms;
	const tiers = terms?.topUpBonus.tiers ?? [];
	const onSale = useOnSale("reseller");
	const quote = useQuery({
		...productQuoteOptions(useApi(), "reseller-fee"),
		enabled: onSale === true && !hasPass,
	}).data;
	return (
		<Card className="max-w-3xl">
			<CardHeader>
				<CardTitle>Resell CheapSeek</CardTitle>
				<CardDescription>Sell our models to your own customers, at reseller prices.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				{terms && (
					<ul className="text-muted-foreground list-disc space-y-2 pl-5 text-sm">
						<li>
							A one-time sign-up fee of {wholeCurrency(terms.signupFeeCents)}. It comes back as credit once
							your top-ups as a reseller reach {wholeCurrency(terms.feeCredit.afterTopUpsCents)}.
						</li>
						{!!tiers.length && (
							<li>
								A bonus on every top-up, by what you top up in {terms.topUpBonus.windowDays} days:{" "}
								{tiers
									.map((tier) => `${tier.bonusPercent}% from ${wholeCurrency(tier.fromCents)}`)
									.join(", ")}
								.
							</li>
						)}
						<li>
							Reseller prices on every model, and {concurrencyFor("reseller")} requests at the same time.
						</li>
						<li>A reseller account holds no SuperPass or TeamPass, and gets no free tokens.</li>
						<li>Listing our models on a marketplace needs a written agreement with us.</li>
					</ul>
				)}
				{hasPass && (
					<Notice title="Your account has a SuperPass">
						An account with a pass can’t become a reseller account.
					</Notice>
				)}
				{quote && (
					<div className="bg-muted/40 max-w-sm rounded-lg border p-4">
						<Facts
							rows={[
								["Sign-up fee", charged(quote.amountCents, quote.currency)],
								["Payment fee", charged(quote.feeCents, quote.currency)],
								["Total before tax", charged(quote.totalCents, quote.currency)],
							]}
						/>
					</div>
				)}
				{!hasPass && onSale === false && (
					<Notice title="Reseller sign-up opens soon">You’ll be able to sign up from here.</Notice>
				)}
				<div className="flex flex-wrap gap-2">
					{!hasPass && <SignUp>Become a reseller</SignUp>}
					<Button asChild variant="outline">
						<a href={sitePath("resellers/")}>About reselling</a>
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}

function StatusCard({ reseller }: { reseller: Reseller }) {
	const active = reseller.status === "active";
	return (
		<Card>
			<CardHeader>
				<CardTitle>Status</CardTitle>
				<CardDescription>Your reseller account</CardDescription>
				<CardAction>
					<Badge
						variant="outline"
						className={cn(active ? "border-positive/40 text-positive" : "border-warning/40 text-warning")}
					>
						{statusNames[reseller.status]}
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent>
				<Facts
					rows={[
						!!reseller.since && ["Reseller since", date(reseller.since)],
						["Sign-up fee", `${wholeCurrency(reseller.fee.amountCents)}${reseller.fee.paid ? ", paid" : ""}`],
						["Prices", active ? className("reseller") : className("payg")],
						["Requests at the same time", String(concurrencyFor(active ? "reseller" : "payg"))],
					]}
				/>
			</CardContent>
		</Card>
	);
}

function BonusCard({ reseller }: { reseller: Reseller }) {
	const { bonus } = reseller;
	const tiers = resellerTerms?.topUpBonus.tiers ?? [];
	return (
		<Card className="lg:col-span-2">
			<CardHeader>
				<CardTitle>Top-up Bonus</CardTitle>
				<CardDescription>
					Each top-up earns a bonus by what you topped up in the last {bonus.windowDays} days, counting itself
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				<div className="flex items-baseline gap-3">
					<span className="font-display text-4xl font-semibold tabular-nums">{bonus.bonusPercent}%</span>
					<span className="text-muted-foreground text-sm">
						{bonus.bonusPercent ? "bonus on your top-ups now" : "no bonus yet"}
					</span>
				</div>
				{bonus.next ? (
					<div className="space-y-2">
						<div className="flex items-baseline justify-between gap-3 text-sm">
							<span>
								{wholeCurrency(bonus.windowTopUpCents)} topped up in {bonus.windowDays} days
							</span>
							<span className="text-muted-foreground tabular-nums">
								{wholeCurrency(bonus.next.fromCents)} for {bonus.next.bonusPercent}%
							</span>
						</div>
						<Progress
							aria-label={`${wholeCurrency(bonus.windowTopUpCents)} of ${wholeCurrency(bonus.next.fromCents)} toward a ${bonus.next.bonusPercent}% bonus`}
							className="bg-muted"
							value={share(bonus.windowTopUpCents, bonus.next.fromCents)}
						/>
						<p className="text-muted-foreground text-sm">
							Top up {wholeCurrency(bonus.next.remainingCents)} more within {bonus.windowDays} days to get{" "}
							{bonus.next.bonusPercent}% on that top-up and the ones after it.
						</p>
					</div>
				) : (
					<p className="text-muted-foreground text-sm">You’re on the highest bonus.</p>
				)}
				{!!tiers.length && (
					<ol className="grid gap-2 sm:grid-cols-3">
						{tiers.map((tier) => {
							const current = tier.bonusPercent === bonus.bonusPercent;
							return (
								<li
									key={tier.fromCents}
									className={cn(
										"rounded-lg border p-3 text-sm",
										current ? "border-primary/50 bg-primary/5" : "bg-muted/30",
									)}
								>
									<span className="font-display text-lg font-semibold">{tier.bonusPercent}%</span>
									<span className="text-muted-foreground block">
										from {wholeCurrency(tier.fromCents)} in {bonus.windowDays} days
									</span>
								</li>
							);
						})}
					</ol>
				)}
			</CardContent>
		</Card>
	);
}

function FeeCard({ reseller }: { reseller: Reseller }) {
	const { fee } = reseller;
	return (
		<Card>
			<CardHeader>
				<CardTitle>Fee Credit</CardTitle>
				<CardDescription>
					Your {wholeCurrency(fee.amountCents)} sign-up fee comes back as credit once your top-ups as a
					reseller reach {wholeCurrency(fee.targetCents)}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-2">
				{fee.credited ? (
					<p className="text-positive text-sm">
						{wholeCurrency(fee.amountCents)} credited{fee.creditedAt ? ` on ${date(fee.creditedAt)}` : ""}.
					</p>
				) : (
					<>
						<div className="flex items-baseline justify-between gap-3 text-sm">
							<span className="tabular-nums">{wholeCurrency(fee.progressCents)}</span>
							<span className="text-muted-foreground tabular-nums">of {wholeCurrency(fee.targetCents)}</span>
						</div>
						<Progress
							aria-label={`${wholeCurrency(fee.progressCents)} of ${wholeCurrency(fee.targetCents)} toward the fee credit`}
							className="bg-muted"
							value={share(fee.progressCents, fee.targetCents)}
						/>
						<p className="text-muted-foreground text-sm">
							{wholeCurrency(Math.max(0, fee.targetCents - fee.progressCents))} to go. Refunded top-ups
							don’t count.
						</p>
					</>
				)}
			</CardContent>
		</Card>
	);
}

function PriceList({ models }: { models?: Model[] }) {
	const priced = models?.filter((model) => model.prices.reseller);
	return (
		<Card className="lg:col-span-3">
			<CardHeader>
				<CardTitle>Your Prices</CardTitle>
				<CardDescription>Reseller prices per 1M tokens, on every key of this account</CardDescription>
				<CardAction>
					<Button asChild variant="outline">
						<ConsoleLink href="/models/">All model details</ConsoleLink>
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>
				{!models ? (
					<Loading label="Loading the prices" rows={5} />
				) : !priced?.length ? (
					<EmptyState title="Reseller prices aren’t out yet">They’ll show here as soon as they’re live.</EmptyState>
				) : (
					<div className="overflow-x-auto">
						<Table className="min-w-[36rem]">
							<TableHeader>
								<TableRow>
									<TableHead>Model</TableHead>
									<TableHead className="text-right">Input</TableHead>
									<TableHead className="text-right">Cached input</TableHead>
									<TableHead className="text-right">Output</TableHead>
									<TableHead className="text-right">{className("payg")} input</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{priced.map((model) => (
									<TableRow key={model.id}>
										<TableCell>
											<span className="flex items-center gap-2 font-medium">
												<ModelMark id={model.id} />
												{model.displayName}
											</span>
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{tokenRate(model.prices.reseller!.inputNanoUsdPerToken)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{tokenRate(model.prices.reseller!.cachedInputNanoUsdPerToken)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{tokenRate(model.prices.reseller!.outputNanoUsdPerToken)}
										</TableCell>
										<TableCell className="text-muted-foreground text-right tabular-nums">
											{tokenRate(model.prices.payg.inputNanoUsdPerToken)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</CardContent>
		</Card>
	);
}

export function ResellerPage() {
	const api = useApi();
	const open = useOpen();
	const { teamId } = useAccount();
	const me = useQuery(meOptions(api));
	const reseller = useQuery({ ...resellerOptions(api), enabled: !teamId });
	const models = useQuery(modelsOptions(api));
	// An API without the reseller route answers 404: nobody is a reseller there.
	const notYet = reseller.error instanceof ConsoleError && reseller.error.status === 404;
	const data = reseller.data;
	const hasPass = !!me.data?.membership;
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader title="Reseller" description="Your reseller prices, top-up bonus and fee credit">
				{data?.status === "active" && (
					<BuyButton product="topUp" onClick={() => open({ kind: "top-up" })}>
						<Plus />
						Top up
					</BuyButton>
				)}
			</PageHeader>
			{data?.status === "active" && <PaymentsNotice />}
			{teamId ? (
				<Notice title="Reselling is for personal accounts">
					Switch to your personal account to see reselling.
				</Notice>
			) : notYet || data?.status === "none" ? (
				<Explainer hasPass={hasPass} />
			) : reseller.isError ? (
				<ErrorState
					title="Couldn’t load your reseller account"
					error={reseller.error}
					retry={() => void reseller.refetch()}
				/>
			) : !data ? (
				<Loading label="Loading your reseller account" rows={6} />
			) : (
				<>
					{data.status === "pending_payment" && (
						<Notice
							tone="warning"
							title="Waiting for the sign-up fee"
							action={
								<SignUp variant="outline">Finish signing up</SignUp>
							}
						>
							Your reseller prices start once the {wholeCurrency(data.fee.amountCents)} fee is paid. If you
							just paid, this page updates in a moment.
						</Notice>
					)}
					{data.status === "revoked" && (
						<Notice
							tone="warning"
							title="Your reseller account has ended"
							action={
								<Button asChild variant="outline">
									<a href={sitePath("resellers/")}>About reselling</a>
								</Button>
							}
						>
							Your keys still work, at {className("payg").toLowerCase()} prices.
						</Notice>
					)}
					<div className="grid gap-4 lg:grid-cols-3">
						<div className="flex flex-col gap-4">
							<StatusCard reseller={data} />
							{data.status === "active" && <FeeCard reseller={data} />}
						</div>
						{data.status === "active" && <BonusCard reseller={data} />}
						{data.status === "active" && <PriceList models={models.data?.data} />}
					</div>
				</>
			)}
		</div>
	);
}
