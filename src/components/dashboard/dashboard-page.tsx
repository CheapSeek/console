"use client";

import { useQuery } from "@tanstack/react-query";
import {
	Activity,
	ArrowDownToLine,
	ArrowUpFromLine,
	BarChart3,
	BookOpen,
	CircleDollarSign,
	CreditCard,
	ExternalLink,
	Gauge,
	Key,
	Layers,
	MessageSquare,
	Plus,
	Receipt,
	Server,
	Settings,
	Wallet,
	Zap,
	type LucideIcon,
} from "lucide-react";
import dynamic from "next/dynamic";

import { sitePath } from "@/cheapseek/config";
import {
	alertsOptions,
	balanceOptions,
	limitsOptions,
	meOptions,
	usageOptions,
	useAccount,
	useApi,
} from "@/cheapseek/context";
import {
	currency,
	dollars,
	integer,
	passState,
	shortNumber,
} from "@/cheapseek/format";
import { pass } from "@/cheapseek/plans";
import {
	cacheShare,
	change,
	chartRanges,
	groupPoints,
	periodLabel,
	previousPoints,
	ranges,
	shortDay,
	tokens,
	total,
	widerRange,
	type Grain,
	type Point,
} from "@/cheapseek/usage";
import {
	ConsoleLink,
	EmptyState,
	ErrorState,
	Loading,
	PageHeader,
	Segmented,
	useAddressValue,
} from "@/components/common";
import { BuyButton, PaymentsNotice } from "@/components/billing/payments";
import { seatText } from "@/components/team/team-page";
import { useOpen } from "@/components/shell/actions";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import { Skeleton } from "@/lib/components/skeleton";
import { cn } from "@/lib/utils";

import { MetricCard } from "./metric-card";
import { QuickStart } from "./quick-start";

const UsageChart = dynamic(() =>
	import("@/components/usage/usage-charts").then((module) => module.UsageChart),
);

const quickActions = [
	{ href: "/keys/", icon: Key, label: "API Keys" },
	{ href: "/activity/", icon: Activity, label: "Activity" },
	{ href: "/usage/", icon: BarChart3, label: "Usage & Metrics" },
	{ href: "/transactions/", icon: Receipt, label: "Transactions" },
	{ href: "/models/", icon: MessageSquare, label: "Models" },
	{ href: "/settings/", icon: Settings, label: "Preferences" },
] as const;

function QuickActionsCard({ className }: { className?: string }) {
	return (
		<Card className={className}>
			<CardHeader>
				<CardTitle>Quick Actions</CardTitle>
				<CardDescription>Jump straight to common tasks</CardDescription>
			</CardHeader>
			<CardContent className="flex-1">
				<div className="grid h-full gap-2 sm:grid-cols-2">
					{quickActions.map((action) => (
						<ConsoleLink
							key={action.href}
							href={action.href}
							className="hover:bg-accent flex items-center gap-3 rounded-lg border p-3 transition-colors"
						>
							<span className="bg-muted/40 text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md border">
								<action.icon className="size-4" />
							</span>
							<span className="text-sm font-medium leading-tight">
								{action.label}
							</span>
						</ConsoleLink>
					))}
				</div>
			</CardContent>
		</Card>
	);
}

function StatCell({
	icon: Icon,
	label,
	value,
	sub,
}: {
	icon: LucideIcon;
	label: string;
	value?: string;
	sub?: string;
}) {
	return (
		<div className="min-w-0 xl:px-6 xl:first:pl-0 xl:last:pr-0">
			<div className="text-muted-foreground flex items-center gap-1.5 font-sans text-xs font-medium">
				<Icon className="size-3.5 shrink-0" />
				<span className="truncate">{label}</span>
			</div>
			{value === undefined ? (
				<Skeleton className="mt-2 h-6 w-20" />
			) : (
				<p className="font-display mt-1 truncate text-xl font-semibold tabular-nums">
					{value}
				</p>
			)}
			<p className="text-muted-foreground mt-0.5 min-h-4 text-xs">{sub}</p>
		</div>
	);
}

function RecentActivityCard({
	points,
	grain,
}: {
	points: Point[];
	grain: Grain;
}) {
	const latest = points
		.filter((point) => point.requests)
		.slice(-5)
		.reverse();
	const top = Math.max(...latest.map((point) => point.spendMicroUsd));
	return (
		<Card>
			<CardHeader>
				<CardTitle>Recent Activity</CardTitle>
				<CardDescription>
					The last {grain === "hour" ? "hours" : "days"} with requests
				</CardDescription>
				<CardAction>
					<Button asChild variant="outline" size="sm">
						<ConsoleLink href="/activity/">View requests</ConsoleLink>
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>
				{latest.length ? (
					<ul className="space-y-2">
						{latest.map((point) => (
							<li key={point.t} className="rounded-lg border px-3 py-2 text-sm">
								<div className="flex items-center justify-between gap-3">
									<div className="min-w-0">
										<p className="font-mono font-medium">{periodLabel(point.t, grain)}</p>
										<p className="text-muted-foreground text-xs">
											{integer(point.requests)}{" "}
											{point.requests === 1 ? "request" : "requests"},{" "}
											{shortNumber(tokens(point))} tokens
										</p>
									</div>
									<p className="shrink-0 font-medium tabular-nums">
										{dollars(point.spendMicroUsd)}
									</p>
								</div>
								<div className="bg-muted mt-2 h-1 overflow-hidden rounded-full">
									<div
										className="bg-chart-1 h-full rounded-full"
										style={{
											width: top
												? `${Math.max((point.spendMicroUsd / top) * 100, 2)}%`
												: 0,
										}}
									/>
								</div>
							</li>
						))}
					</ul>
				) : (
					<EmptyState title="No requests in this period" />
				)}
			</CardContent>
		</Card>
	);
}

function ShareStat({
	label,
	share,
	detail,
	color,
}: {
	label: string;
	share: number;
	detail: string;
	color: string;
}) {
	return (
		<div className="rounded-lg border p-3">
			<div className="text-muted-foreground flex items-center gap-1.5 font-sans text-xs">
				<span className={cn("size-1.5 rounded-full", color)} />
				{label}
			</div>
			<p className="font-display mt-1 text-2xl font-semibold tabular-nums">
				{share.toFixed(1)}%
			</p>
			<div className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full">
				<div
					className={cn("h-full rounded-full", color)}
					style={{ width: `${share}%` }}
				/>
			</div>
			<p className="text-muted-foreground mt-2 text-xs">{detail}</p>
		</div>
	);
}

function TokenMixCard({ totals }: { totals: Point }) {
	const all = tokens(totals);
	const parts = [
		{ label: "Input", value: totals.inputTokens, color: "bg-chart-1" },
		{
			label: "Cached input",
			value: totals.cachedInputTokens,
			color: "bg-chart-2",
		},
		{ label: "Output", value: totals.outputTokens, color: "bg-foreground" },
	];
	return (
		<Card>
			<CardHeader>
				<CardTitle>Cache & Token Mix</CardTitle>
				<CardDescription>
					Cached input costs less than new input
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{all ? (
					<>
						<div className="grid gap-3 sm:grid-cols-2">
							<ShareStat
								label="Cache hit rate"
								share={cacheShare(totals)}
								detail={`${shortNumber(totals.cachedInputTokens)} of ${shortNumber(totals.inputTokens + totals.cachedInputTokens)} input tokens`}
								color="bg-chart-2"
							/>
							<ShareStat
								label="Output share"
								share={(totals.outputTokens / all) * 100}
								detail={`${shortNumber(totals.outputTokens)} of ${shortNumber(all)} tokens`}
								color="bg-foreground"
							/>
						</div>
						<div className="space-y-3 rounded-lg border p-3">
							<p className="text-muted-foreground font-sans text-xs">All tokens</p>
							<div className="bg-muted flex h-1.5 gap-px overflow-hidden rounded-full">
								{parts.map((part) => (
									<div
										key={part.label}
										className={part.color}
										style={{ width: `${(part.value / all) * 100}%` }}
									/>
								))}
							</div>
							<dl className="space-y-1.5 text-sm">
								{parts.map((part) => (
									<div key={part.label} className="flex justify-between gap-4">
										<dt className="text-muted-foreground flex items-center gap-2">
											<span className={cn("size-2 rounded-full", part.color)} />
											{part.label}
										</dt>
										<dd className="tabular-nums">{integer(part.value)}</dd>
									</div>
								))}
							</dl>
						</div>
					</>
				) : (
					<EmptyState title="No tokens used in this period" />
				)}
			</CardContent>
		</Card>
	);
}

function GetStartedCard({ needsTopUp }: { needsTopUp: boolean }) {
	const open = useOpen();
	return (
		<Card className="min-w-0 lg:col-span-4">
			<CardHeader>
				<CardTitle>
					{needsTopUp ? "Top up to start making requests" : "Get Started"}
				</CardTitle>
				<CardDescription>
					{needsTopUp
						? "Add prepaid credit, create an API key, then send your first request."
						: "Create an API key, then send your first request."}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				<div className="flex flex-wrap gap-2">
					{needsTopUp && (
						<BuyButton product="topUp" onClick={() => open({ kind: "top-up" })}>
							<Wallet />
							Top up balance
						</BuyButton>
					)}
					<Button
						variant={needsTopUp ? "outline" : "default"}
						onClick={() => open({ kind: "key" })}
					>
						<Key />
						Create API Key
					</Button>
					<Button asChild variant="outline">
						<a href={sitePath("docs/")} target="_blank" rel="noopener noreferrer">
							<BookOpen />
							Documentation
							<ExternalLink className="!size-3" />
						</a>
					</Button>
				</div>
				<QuickStart />
			</CardContent>
		</Card>
	);
}

const grainNames: Record<Grain, string> = {
	hour: "Hour",
	day: "Day",
	week: "Week",
	month: "Month",
};
const measureOptions = [
	{ value: "costs", label: "Costs" },
	{ value: "requests", label: "Requests" },
] as const;

export function DashboardPage() {
	const api = useApi();
	const open = useOpen();
	const [range, setRange] = useAddressValue("range", "30d", chartRanges);
	const [measure, setMeasure] = useAddressValue("metric", "costs", [
		"costs",
		"requests",
	] as const);
	const [askedGrain, setGrain] = useAddressValue<Grain>("grain", "day");
	const { grains } = ranges[range];
	const grain = grains.includes(askedGrain) ? askedGrain : grains[0]!;

	const account = useAccount();
	const { team } = account;
	const me = useQuery(meOptions(api));
	const balance = useQuery(balanceOptions(api));
	// The alert and the limits belong to the person, so a team shows neither.
	const alerts = useQuery({
		...alertsOptions(api),
		enabled: !!balance.data?.lowBalance && !account.teamId,
	});
	const limits = useQuery({ ...limitsOptions(api), enabled: !account.teamId });
	const usage = useQuery(usageOptions(api, range));
	const wider = widerRange[range];
	const widerUsage = useQuery({
		...usageOptions(api, wider ?? range),
		enabled: !!wider,
	});

	const points = usage.data?.points ?? [];
	const before = wider ? previousPoints(usage.data, widerUsage.data) : null;
	const now = total(points);
	const then = before ? total(before) : undefined;
	const trendGrain = range === "24h" ? "hour" : "day";
	const trend = groupPoints(points, trendGrain);
	const ready = !!usage.data;
	const figure = (value: string) =>
		ready ? value : usage.isError ? "—" : undefined;

	const funds = balance.data;
	const isNew = !account.teamId && me.data && !me.data.flags.hasRequest;
	const membership = me.data?.membership;
	const span = ready
		? `${shortDay(points[0]!.t)} – ${shortDay(points.at(-1)!.t)}`
		: "";

	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Dashboard"
				description={
					team
						? `${team.name} · team`
						: me.data &&
					(membership
						? `${pass.name} member${passState(membership) === "Active" ? "" : `, ${passState(membership).toLowerCase()}`}`
						: "Pay as you go")
				}
			>
				<Button variant="outline" onClick={() => open({ kind: "key" })}>
					<Key />
					Create API Key
				</Button>
				{account.manages && (
					<BuyButton product="topUp" onClick={() => open({ kind: "top-up" })}>
						<Plus />
						Top up
					</BuyButton>
				)}
			</PageHeader>
			<PaymentsNotice />

			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Segmented
					label="Period"
					value={range}
					options={chartRanges.map((value) => ({ value, label: value }))}
					onChange={setRange}
				/>
				{before && !!then?.requests && (
					<p className="text-muted-foreground text-xs">
						Trends compare to {shortDay(before[0]!.t)} –{" "}
						{shortDay(before.at(-1)!.t)}
					</p>
				)}
			</div>

			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
				<MetricCard
					label="Balance"
					value={
						funds
							? dollars(funds.availableMicroUsd)
							: balance.isError
								? "—"
								: undefined
					}
					tone={funds && funds.availableMicroUsd < 0 ? "bad" : undefined}
					subtitle={
						balance.isError
							? "Couldn’t load your balance"
							: funds && funds.owedMicroUsd > 0
								? "Taken from your next top-up"
								: funds && funds.availableMicroUsd === 0
									? "Top up to send requests"
									: funds?.lowBalance && alerts.data
										? `Below your ${currency(alerts.data.lowBalanceThresholdCents)} alert`
										: funds && funds.freeMicroUsd > 0
											? `Includes ${dollars(funds.freeMicroUsd)} free credit today`
											: "Available now"
					}
					icon={<CreditCard />}
				/>
				<MetricCard
					label="Total Requests"
					value={figure(integer(now.requests))}
					subtitle={span}
					icon={<Zap />}
					delta={change(now.requests, then?.requests)}
					trend={trend.map((point) => point.requests)}
				/>
				<MetricCard
					label="Total Spend"
					value={figure(dollars(now.spendMicroUsd))}
					subtitle={
						now.requests
							? `${dollars(Math.round(now.spendMicroUsd / now.requests))} per request`
							: span
					}
					icon={<CircleDollarSign />}
					delta={change(now.spendMicroUsd, then?.spendMicroUsd)}
					trend={trend.map((point) => point.spendMicroUsd)}
				/>
				<MetricCard
					label="Total Tokens"
					value={figure(shortNumber(tokens(now)))}
					subtitle={
						now.requests
							? `${shortNumber(tokens(now) / now.requests)} per request`
							: span
					}
					icon={<Layers />}
					delta={change(tokens(now), then && tokens(then))}
					trend={trend.map(tokens)}
				/>
			</div>

			<Card>
				<CardContent className="xl:divide-border grid grid-cols-2 gap-x-4 gap-y-5 xl:grid-cols-4 xl:gap-0 xl:divide-x">
					<StatCell
						icon={ArrowDownToLine}
						label="Input tokens"
						value={figure(shortNumber(now.inputTokens))}
						sub="Not from cache"
					/>
					<StatCell
						icon={Server}
						label="Cached tokens"
						value={figure(shortNumber(now.cachedInputTokens))}
						sub={
							tokens(now)
								? `${cacheShare(now).toFixed(0)}% of all input`
								: "Cheaper than new input"
						}
					/>
					<StatCell
						icon={ArrowUpFromLine}
						label="Output tokens"
						value={figure(shortNumber(now.outputTokens))}
						sub="Written by the model"
					/>
					{team ? (
						<StatCell
							icon={Gauge}
							label="Seats used"
							value={seatText(team)}
							sub="People in this team"
						/>
					) : (
					<StatCell
						icon={Gauge}
						label="Running now"
						value={
							limits.data
								? `${limits.data.concurrency.running} of ${limits.data.concurrency.limit}`
								: limits.isError
									? "—"
									: undefined
						}
						sub="Requests at the same time"
					/>
					)}
				</CardContent>
			</Card>

			{usage.isError ? (
				<Card>
					<ErrorState
						title="Couldn’t load your usage"
						error={usage.error}
						retry={() => void usage.refetch()}
					/>
				</Card>
			) : isNew ? (
				<div className="grid gap-4 lg:grid-cols-7">
					<GetStartedCard needsTopUp={!me.data.flags.hasTopUp} />
					<QuickActionsCard className="min-w-0 self-start lg:col-span-3" />
				</div>
			) : (
				<>
					<div className="grid gap-4 lg:grid-cols-7">
						<Card className="min-w-0 lg:col-span-4">
							<CardHeader>
								<div className="flex flex-wrap items-start justify-between gap-3">
									<div className="space-y-1.5">
										<CardTitle>Usage Overview</CardTitle>
										<CardDescription>
											{measure === "costs" ? "Spend" : "Requests"} per{" "}
											{grainNames[grain].toLowerCase()}, in UTC
										</CardDescription>
									</div>
									<div className="flex flex-wrap items-center gap-2">
										<Segmented
											label="Measure"
											value={measure}
											options={measureOptions}
											onChange={setMeasure}
										/>
										{grains.length > 1 && (
											<Segmented
												label="Bar width"
												value={grain}
												options={(["day", "week", "month"] as const)
													.filter((value) => grains.includes(value))
													.map((value) => ({
														value,
														label: grainNames[value],
													}))}
												onChange={setGrain}
											/>
										)}
									</div>
								</div>
							</CardHeader>
							<CardContent>
								{!ready ? (
									<Loading label="Loading your usage" rows={6} />
								) : now.requests || then?.requests ? (
									<UsageChart
										label={`${measure === "costs" ? "Spend" : "Requests"} over time`}
										points={groupPoints(points, grain)}
										before={before && groupPoints(before, grain)}
										measure={measure}
										grain={grain}
										height="h-65"
									/>
								) : (
									<EmptyState title="No requests in this period">
										Pick a longer period to see earlier ones.
									</EmptyState>
								)}
							</CardContent>
						</Card>
						<QuickActionsCard className="min-w-0 lg:col-span-3" />
					</div>
					{ready && (
						<div className="grid gap-4 lg:grid-cols-2">
							<RecentActivityCard points={trend} grain={trendGrain} />
							<TokenMixCard totals={now} />
						</div>
					)}
				</>
			)}
		</div>
	);
}
