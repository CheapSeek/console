"use client";

import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { Clock, CreditCard, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import type { Me, Schema } from "@/cheapseek/api";
import { openCheckout } from "@/cheapseek/checkout";
import {
	alertsOptions,
	balanceOptions,
	meOptions,
	topUpsOptions,
	usageOptions,
	useAccount,
	useApi,
	useSession,
} from "@/cheapseek/context";
import {
	date,
	dollars,
	passState,
	toCents,
	wholeCurrency,
} from "@/cheapseek/format";
import { className, pass, priceClasses } from "@/cheapseek/plans";
import {
	BusyButton,
	ConsoleLink,
	ErrorState,
	Facts,
	FormError,
	Loading,
	Notice,
	PageHeader,
	useConsoleHref,
} from "@/components/common";
import { Field } from "@/components/field";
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
import { Input } from "@/lib/components/input";
import { Label } from "@/lib/components/label";
import { Switch } from "@/lib/components/switch";
import { toast } from "@/lib/components/use-toast";
import { cn } from "@/lib/utils";

import { PassCard } from "@/components/team/team-page";

import { CheckoutStatus } from "./checkout-status";
import { FreeAllowance } from "./free-allowance";
import { BuyButton, PaymentsNotice, useRefusal } from "./payments";
import { SampleCheckout } from "./sample-checkout";

function Health({ balance }: { balance: Schema["Balance"] }) {
	const open = useOpen();
	const { manages } = useAccount();
	const topUp = manages ? (
		<BuyButton product="topUp" size="sm" onClick={() => open({ kind: "top-up" })}>
			Top up now
		</BuyButton>
	) : undefined;
	if (balance.grace.used)
		return (
			<Notice tone="error" title="Requests are paused" action={topUp}>
				Your one request past a zero balance is used. Your next top-up covers
				the {dollars(balance.owedMicroUsd)} first.
			</Notice>
		);
	if (balance.availableMicroUsd <= 0)
		return (
			<Notice
				tone={
					balance.grace.eligible
						? "warning"
						: balance.lifetimeTopUpMicroUsd
							? "error"
							: "info"
				}
				title={
					balance.lifetimeTopUpMicroUsd
						? "Your balance is used up"
						: "No credit yet"
				}
				action={topUp}
			>
				{balance.grace.eligible
					? "One more request still goes through. Top up to keep going after it."
					: "Top up to send requests."}
			</Notice>
		);
	if (balance.lowBalance)
		return (
			<Notice tone="warning" title="Your balance is low" action={topUp}>
				Top up soon to keep your requests running.
			</Notice>
		);
	return null;
}

function BalanceCard() {
	const api = useApi();
	const open = useOpen();
	const { teamId, manages } = useAccount();
	const balance = useQuery(balanceOptions(api));
	const week = useQuery(usageOptions(api, "7d"));
	const data = balance.data;
	const dailySpend = (week.data?.totals.spendMicroUsd ?? 0) / 7;
	const days =
		data && data.availableMicroUsd > 0 && dailySpend > 0
			? Math.floor(data.availableMicroUsd / dailySpend)
			: undefined;
	const credits = data?.freeCredits;
	return (
		<Card className="lg:col-span-2">
			<CardHeader>
				<CardTitle>Balance</CardTitle>
				<CardDescription>
					{teamId
						? "The team’s prepaid credit. Every team key takes its cost from here."
						: "Prepaid credit. Each request takes its cost from here."}
				</CardDescription>
				{manages && (
					<CardAction>
						<BuyButton product="topUp" onClick={() => open({ kind: "top-up" })}>
							<Plus />
							Top up
						</BuyButton>
					</CardAction>
				)}
			</CardHeader>
			<CardContent className="space-y-4">
				{!data ? (
					balance.isError ? (
						<ErrorState
							title="Couldn’t load your balance"
							error={balance.error}
							retry={() => void balance.refetch()}
						/>
					) : (
						<Loading label="Loading your balance" rows={3} />
					)
				) : (
					<>
						<div className="bg-muted/40 grid gap-6 rounded-lg border p-5 md:grid-cols-2 md:items-center">
							<div className="flex items-center gap-4">
								<div className="bg-background hidden rounded-full border p-3 sm:block">
									<CreditCard className="text-muted-foreground size-6" />
								</div>
								<div>
									<p className="text-muted-foreground text-sm">
										Available balance
									</p>
									<p
										className={cn(
											"font-display text-4xl font-semibold tabular-nums",
											data.availableMicroUsd < 0 && "text-destructive",
										)}
									>
										{dollars(data.availableMicroUsd)}
									</p>
									{days !== undefined && (
										<p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
											<Clock className="size-3.5 shrink-0" />
											{days > 30
												? "More than 30 days at this week’s pace"
												: days < 1
													? "Less than a day at this week’s pace"
													: `About ${days} ${days === 1 ? "day" : "days"} at this week’s pace`}
										</p>
									)}
								</div>
							</div>
							<Facts
								rows={[
									data.freeMicroUsd > 0 && [
										"Paid balance",
										dollars(data.paidMicroUsd),
									],
									data.freeMicroUsd > 0 && [
										"Free credit today",
										dollars(data.freeMicroUsd),
									],
									["Topped up in total", dollars(data.lifetimeTopUpMicroUsd)],
									["Spent in total", dollars(data.lifetimeSpendMicroUsd)],
								]}
							/>
						</div>
						{credits && <FreeAllowance credits={credits} team={!!teamId} />}
						<Health balance={data} />
					</>
				)}
			</CardContent>
		</Card>
	);
}

function MembershipCard({ me }: { me: Me }) {
	const api = useApi();
	const open = useOpen();
	const { scenario } = useSession();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>(null);
	const waiting = useRefusal(error);
	const { membership } = me;
	const state = passState(membership);
	const subscribed =
		membership?.source === "subscription" && state !== "Expired";
	const readonly = me.account.status !== "active";
	const price = [pass.monthly, pass.annual].find(
		(item) => item.id === membership?.priceId,
	);
	const ends = state === "Renewal off" || state === "Granted";
	// A reseller account holds no pass (plans.json reseller.passes).
	if (me.priceClass === "reseller")
		return (
			<Card>
				<CardHeader>
					<CardTitle>Membership</CardTitle>
					<CardDescription>A reseller account pays reseller prices and holds no pass</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-1 flex-col gap-4">
					<p className="font-display text-2xl font-semibold">{className("reseller")}</p>
					<div className="mt-auto">
						<Button asChild variant="outline">
							<ConsoleLink href="/reseller/">Open Reseller</ConsoleLink>
						</Button>
					</div>
				</CardContent>
			</Card>
		);

	async function manage() {
		if (busy) return;
		setBusy(true);
		setError(null);
		try {
			openCheckout((await api.portal()).url, !!scenario);
		} catch (cause) {
			setError(cause);
			setBusy(false);
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Membership</CardTitle>
				<CardDescription>
					{membership
						? "Lower token rates and more requests at once"
						: `${pass.name} members pay lower token rates and can run more requests at once`}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<p className="font-display text-2xl font-semibold">
						{membership ? pass.name : priceClasses.payg.displayName}
					</p>
					{membership && (
						<Badge
							variant="outline"
							className={cn(
								state === "Active" && "border-positive/40 text-positive",
								state === "Renewal off" && "border-warning/40 text-warning",
								state === "Past due" && "border-destructive/40 text-destructive",
							)}
						>
							{state}
						</Badge>
					)}
				</div>
				{membership && (
					<Facts
						rows={[
							price && [
								"Price",
								`${wholeCurrency(price.amountCents)} a ${price.interval}`,
							],
							[
								state === "Expired" ? "Expired" : ends ? "Ends" : "Renews",
								date(membership.activeUntil),
							],
						]}
					/>
				)}
				{state === "Past due" && (
					<Notice tone="error" title="The last payment failed">
						Update your payment method under Manage to keep your member rates.
					</Notice>
				)}
				{error !== null && <FormError error={error} />}
				<div className="mt-auto">
					{subscribed ? (
						<BusyButton
							variant="outline"
							busy={busy}
							disabled={readonly || waiting}
							onClick={() => void manage()}
						>
							Manage
						</BusyButton>
					) : (
						<Button
							variant="outline"
							disabled={readonly}
							onClick={() => open({ kind: "membership" })}
						>
							See {pass.name}
						</Button>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

function AlertForm({
	initial,
	disabled,
}: {
	initial: Schema["Alerts"];
	disabled: boolean;
}) {
	const api = useApi();
	const client = useQueryClient();
	const [enabled, setEnabled] = useState(initial.lowBalanceEnabled);
	const [amount, setAmount] = useState(
		String(initial.lowBalanceThresholdCents / 100),
	);
	const [checked, setChecked] = useState(false);
	const field = useRef<HTMLInputElement>(null);
	const cents = toCents(amount.trim());
	const valid = Number.isSafeInteger(cents) && cents >= 0;
	const changed =
		enabled !== initial.lowBalanceEnabled ||
		cents !== initial.lowBalanceThresholdCents;
	const save = useMutation({
		mutationFn: () =>
			api.saveAlerts({
				lowBalanceEnabled: enabled,
				lowBalanceThresholdCents: cents,
			}),
		onSuccess: (data) => {
			client.setQueryData(["alerts"], data);
			void client.invalidateQueries({ queryKey: ["balance"] });
			toast({
				title: data.lowBalanceEnabled ? "Alert saved" : "Alert turned off",
			});
		},
	});
	const locked = disabled || save.isPending;
	function submit(event: FormEvent) {
		event.preventDefault();
		setChecked(true);
		if (!valid) field.current?.focus();
		else if (!locked) save.mutate();
	}
	return (
		<form noValidate onSubmit={submit} className="space-y-5">
			<div className="flex items-center justify-between gap-4">
				<Label htmlFor="low-balance" className="leading-normal">
					Email me when my balance is low
				</Label>
				<Switch
					id="low-balance"
					checked={enabled}
					disabled={locked}
					onCheckedChange={setEnabled}
				/>
			</div>
			<Field
				label="Send it below (USD)"
				error={
					checked && !valid
						? "Enter an amount in dollars, such as 5."
						: undefined
				}
			>
				{(props) => (
					<div className="flex gap-2">
						<Input
							{...props}
							ref={field}
							inputMode="decimal"
							autoComplete="off"
							value={amount}
							disabled={locked || !enabled}
							onBlur={() => setChecked(true)}
							onChange={(event) => setAmount(event.target.value)}
						/>
						<BusyButton
							type="submit"
							variant="outline"
							busy={save.isPending}
							disabled={disabled || !changed}
						>
							Save
						</BusyButton>
					</div>
				)}
			</Field>
			{save.isError && <FormError error={save.error} />}
		</form>
	);
}

export function BillingPage() {
	const api = useApi();
	const open = useOpen();
	const account = useAccount();
	const { team } = account;
	const { scenario } = useSession();
	const router = useRouter();
	const pathname = usePathname();
	const toHref = useConsoleHref();
	const params = useSearchParams();
	const me = useQuery(meOptions(api));
	const alerts = useQuery({ ...alertsOptions(api), enabled: !team });
	const history = useInfiniteQuery({
		...topUpsOptions(api),
		enabled: account.manages,
	});
	const rows = history.data?.pages.flatMap((page) => page.data) ?? [];
	const asked = params.get("price");
	const handled = useRef(false);

	// The website links here with #top-up, or with the membership price someone chose.
	useEffect(() => {
		if (handled.current || !me.data) return;
		const topUp = location.hash === "#top-up";
		if (!topUp && !asked) return;
		// The website's links are for the personal account: show it first, then act.
		if (account.teamId) return account.switchTo(null);
		handled.current = true;
		const { membership } = me.data;
		const member =
			membership?.source === "subscription" &&
			passState(membership) !== "Expired";
		// While payments are closed the page says so; a top-up has nothing more to show.
		if (topUp) {
			if (me.data.checkout?.topUp) open({ kind: "top-up" });
		}
		else if (member) toast({ title: `You already have ${pass.name}` });
		else open({ kind: "membership", priceId: asked! });
		router.replace(toHref(pathname), { scroll: false });
	}, [account, asked, me.data, open, pathname, router, toHref]);

	const kind = params.get("sampleCheckout");
	const id = params.get("sampleId");
	if (!process.env.NEXT_PUBLIC_CLERK_KEY && scenario && kind && id)
		return me.data ? (
			<SampleCheckout kind={kind} id={id} accountId={team?.id ?? me.data.account.id} />
		) : null;

	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Billing"
				description={
					team
						? `${team.name}: the team’s balance and TeamPass`
						: "Your balance, membership and alerts"
				}
			>
				{account.manages && (
					<Button asChild variant="outline">
						<ConsoleLink href="/transactions/">Transactions</ConsoleLink>
					</Button>
				)}
			</PageHeader>
			<PaymentsNotice />
			{me.data && (
				<CheckoutStatus accountId={team?.id ?? me.data.account.id} rows={rows} />
			)}
			<div className="grid gap-4 lg:grid-cols-2">
				<BalanceCard />
				{team ? (
					<PassCard team={team} />
				) : me.data ? (
					<MembershipCard me={me.data} />
				) : (
					<Card>
						<CardHeader>
							<CardTitle>Membership</CardTitle>
						</CardHeader>
						<CardContent>
							{me.isError ? (
								<ErrorState
									error={me.error}
									retry={() => void me.refetch()}
								/>
							) : (
								<Loading label="Loading your membership" />
							)}
						</CardContent>
					</Card>
				)}
				{!team && (
				<Card>
					<CardHeader>
						<CardTitle>Low-Balance Alert</CardTitle>
						<CardDescription>
							An email when your balance falls below an amount you choose
						</CardDescription>
					</CardHeader>
					<CardContent>
						{alerts.data ? (
							<AlertForm
								initial={alerts.data}
								disabled={me.data?.account.status !== "active"}
							/>
						) : alerts.isError ? (
							<ErrorState
								error={alerts.error}
								retry={() => void alerts.refetch()}
							/>
						) : (
							<Loading label="Loading your alert" />
						)}
					</CardContent>
				</Card>
				)}
			</div>
		</div>
	);
}
