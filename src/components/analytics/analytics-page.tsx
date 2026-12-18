"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleDollarSign, Layers, Zap } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import {
	addCosts,
	addGroups,
	chartSeries,
	rankGroups,
	read,
	seriesLimit,
	type BreakdownMeasure,
	type GroupBy,
	type RankedGroup,
} from "@/cheapseek/breakdown";
import { breakdownOptions, useApi } from "@/cheapseek/context";
import { dollars, integer, shortNumber } from "@/cheapseek/format";
import {
	chartRanges,
	groupPoints,
	ranges,
	tokens,
	total,
	type Grain,
	type Point,
} from "@/cheapseek/usage";
import { ConsoleError } from "@/cheapseek/api";
import { Button } from "@/lib/components/button";
import {
	ConsoleLink,
	EmptyState,
	ErrorState,
	Loading,
	ModelMark,
	PageHeader,
	Segmented,
	useAddressValue,
} from "@/components/common";
import { MetricCard } from "@/components/dashboard/metric-card";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/lib/components/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";

import { type ChartStyle } from "./breakdown-chart";

const BreakdownChart = dynamic(() =>
	import("./breakdown-chart").then((module) => module.BreakdownChart),
);
const UsageChart = dynamic(() =>
	import("@/components/usage/usage-charts").then((module) => module.UsageChart),
);

const groupings = ["model", "key"] as const;
const copy: Record<
	GroupBy,
	{ option: string; noun: string; column: string; all: string; text: string }
> = {
	model: {
		option: "By model",
		noun: "model",
		column: "Model",
		all: "All models",
		text: "Cost and usage broken down by model, in UTC",
	},
	key: {
		option: "By API key",
		noun: "API key",
		column: "API Key",
		all: "All API keys",
		text: "Cost and usage broken down by API key, in UTC",
	},
};

const measures: Record<
	BreakdownMeasure,
	{ label: string; show: (value: number) => string }
> = {
	costs: { label: "Cost", show: dollars },
	requests: { label: "Requests", show: integer },
	tokens: { label: "Tokens", show: shortNumber },
};
const measureOptions = (Object.keys(measures) as BreakdownMeasure[]).map(
	(value) => ({ value, label: measures[value].label }),
);
const styleOptions = [
	{ value: "bars", label: "Bars" },
	{ value: "lines", label: "Lines" },
] as const;

function OverTimeCard({
	ranked,
	groupBy,
	grain,
}: {
	ranked: RankedGroup[];
	groupBy: GroupBy;
	grain: Grain;
}) {
	const [measure, setMeasure] = useState<BreakdownMeasure>("costs");
	const [style, setStyle] = useState<ChartStyle>("bars");
	const { noun } = copy[groupBy];
	const title = `${measures[measure].label} by ${noun} over time`;
	return (
		<Card>
			<CardHeader className="max-md:has-data-[slot=card-action]:grid-cols-1">
				<CardTitle>{title}</CardTitle>
				<CardDescription>
					{ranked.length > seriesLimit
						? `The ${seriesLimit - 1} with the highest cost, and the rest as Other`
						: `Every ${noun} used in this period`}
				</CardDescription>
				<CardAction className="flex flex-wrap justify-end gap-2 max-md:col-span-full max-md:col-start-1 max-md:row-start-3 max-md:mt-2 max-md:justify-start max-md:justify-self-start">
					<Segmented
						label="Measure"
						value={measure}
						options={measureOptions}
						onChange={setMeasure}
					/>
					<Segmented<ChartStyle>
						label="Chart style"
						value={style}
						options={styleOptions}
						onChange={setStyle}
					/>
				</CardAction>
			</CardHeader>
			<CardContent>
				<BreakdownChart
					series={chartSeries(ranked, grain, seriesLimit)}
					measure={measure}
					grain={grain}
					style={style}
					label={title}
				/>
			</CardContent>
		</Card>
	);
}

const tokenKinds = [
	{
		label: "Input",
		color: "bg-chart-1",
		count: "inputTokens",
		cost: "inputMicroUsd",
	},
	{
		label: "Cached input",
		color: "bg-chart-2",
		count: "cachedInputTokens",
		cost: "cachedInputMicroUsd",
	},
	{
		label: "Output",
		color: "bg-foreground",
		count: "outputTokens",
		cost: "outputMicroUsd",
	},
] as const;

function TokensCard({
	ranked,
	groupBy,
	grain,
}: {
	ranked: RankedGroup[];
	groupBy: GroupBy;
	grain: Grain;
}) {
	const [asked, setAsked] = useState("all");
	// A model drops out when the period changes, so the choice falls back to all of them.
	const chosen = ranked.find((group) => group.id === asked);
	const groups = chosen ? [chosen] : ranked;
	const points = addGroups(groups);
	const sum = total(points);
	const costs = addCosts(groups);
	return (
		<Card>
			<CardHeader className="max-md:has-data-[slot=card-action]:grid-cols-1">
				<CardTitle>Tokens over time</CardTitle>
				<CardDescription>
					{chosen
						? `Tokens and cost by type for ${chosen.label}`
						: "Tokens and cost by type, across all requests"}
				</CardDescription>
				<CardAction className="max-md:col-span-full max-md:col-start-1 max-md:row-start-3 max-md:mt-2 max-md:w-full max-md:justify-self-start">
					<Select value={chosen?.id ?? "all"} onValueChange={setAsked}>
						<SelectTrigger
							aria-label={copy[groupBy].column}
							className="w-full md:w-60"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">{copy[groupBy].all}</SelectItem>
							{ranked.map(({ id, label }) => (
								<SelectItem key={id} value={id}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-5">
				<dl className="grid grid-cols-3 gap-4">
					{tokenKinds.map(({ label, color, count, cost }) => (
						<div key={count} className="min-w-0">
							<dt className="text-muted-foreground flex items-center gap-1.5 font-sans text-xs">
								<span className={`size-1.5 shrink-0 rounded-full ${color}`} />
								<span className="truncate">{label}</span>
							</dt>
							<dd
								className="font-display mt-1 text-xl font-semibold tabular-nums"
								title={integer(sum[count])}
							>
								{shortNumber(sum[count])}
							</dd>
							<dd className="text-muted-foreground text-xs">
								{dollars(costs[cost])}
							</dd>
						</div>
					))}
				</dl>
				<UsageChart
					label="Tokens over time"
					points={groupPoints(points, grain)}
					measure="tokens"
					grain={grain}
					height="h-60"
					legend={false}
				/>
			</CardContent>
		</Card>
	);
}

const tableColumns = [
	["Requests", (sum: Point) => integer(sum.requests)],
	["Tokens", (sum: Point) => shortNumber(tokens(sum))],
	["Cost", (sum: Point) => dollars(sum.spendMicroUsd)],
] as const;

function RankedCard({
	ranked,
	groupBy,
}: {
	ranked: RankedGroup[];
	groupBy: GroupBy;
}) {
	const [measure, setMeasure] = useState<BreakdownMeasure>("costs");
	const { noun, column } = copy[groupBy];
	const value = (group: RankedGroup) => read[measure](group.total);
	const rows = [...ranked].sort((a, b) => value(b) - value(a));
	const all = rows.reduce((sum, group) => sum + value(group), 0);
	const share = (group: RankedGroup) =>
		all ? `${((value(group) / all) * 100).toFixed(1)}%` : "—";
	const bar = (group: RankedGroup) => (
		<div className="bg-muted h-1.5 overflow-hidden rounded-full">
			<div
				className="bg-chart-1 h-full rounded-full"
				style={{ width: `${all ? (value(group) / all) * 100 : 0}%` }}
			/>
		</div>
	);
	const name = (group: RankedGroup) => (
		<span className="flex min-w-0 items-center gap-2 font-medium">
			{groupBy === "model" && <ModelMark id={group.id} />}
			<span className="truncate">{group.label}</span>
		</span>
	);
	return (
		<Card>
			<CardHeader className="max-md:has-data-[slot=card-action]:grid-cols-1">
				<CardTitle>
					{measures[measure].label} by {noun}
				</CardTitle>
				<CardDescription>
					Every {noun} used in this period, the highest first
				</CardDescription>
				<CardAction className="max-md:col-span-full max-md:col-start-1 max-md:row-start-3 max-md:mt-2 max-md:justify-self-start">
					<Segmented
						label="Rank by"
						value={measure}
						options={measureOptions}
						onChange={setMeasure}
					/>
				</CardAction>
			</CardHeader>
			<CardContent>
				<Table className="table-fixed max-md:hidden">
					<TableHeader>
						<TableRow>
							<TableHead className="w-[26%]">{column}</TableHead>
							<TableHead className="w-[26%]">
								Share of {measures[measure].label.toLowerCase()}
							</TableHead>
							<TableHead>
								<span className="sr-only">Percent</span>
							</TableHead>
							{tableColumns.map(([label]) => (
								<TableHead key={label} className="text-right">
									{label}
								</TableHead>
							))}
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map((group) => (
							<TableRow key={group.id}>
								<TableCell className="py-3">{name(group)}</TableCell>
								<TableCell>{bar(group)}</TableCell>
								<TableCell className="text-muted-foreground tabular-nums">
									{share(group)}
								</TableCell>
								{tableColumns.map(([label, show]) => (
									<TableCell key={label} className="text-right tabular-nums">
										{show(group.total)}
									</TableCell>
								))}
							</TableRow>
						))}
					</TableBody>
				</Table>
				<ul className="space-y-4 md:hidden">
					{rows.map((group) => (
						<li key={group.id} className="space-y-2 text-sm">
							<div className="flex items-center justify-between gap-3">
								{name(group)}
								<span className="shrink-0 tabular-nums">
									{measures[measure].show(value(group))}
								</span>
							</div>
							{bar(group)}
							<p className="text-muted-foreground text-xs">
								{share(group)} of {measures[measure].label.toLowerCase()}
							</p>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	);
}

export function AnalyticsPage() {
	const api = useApi();
	const [range, setRange] = useAddressValue("range", "30d", chartRanges);
	const [groupBy, setGroupBy] = useAddressValue<GroupBy>(
		"by",
		"model",
		groupings,
	);
	const breakdown = useQuery(breakdownOptions(api, range, groupBy));
	const grain = ranges[range].grains.includes("day") ? "day" : "hour";
	const ranked = rankGroups(breakdown.data?.groups ?? []);
	const points = groupPoints(addGroups(breakdown.data?.groups ?? []), grain);
	const sum = total(points);
	const figure = (value: string) =>
		breakdown.data ? value : breakdown.isError ? "—" : undefined;
	const cards = { ranked, groupBy, grain } as const;
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader title="Analytics" description={copy[groupBy].text} />
			<div className="flex flex-wrap items-center gap-3">
				<Segmented
					label="Period"
					value={range}
					options={chartRanges.map((value) => ({ value, label: value }))}
					onChange={setRange}
				/>
				<Segmented<GroupBy>
					label="Break down"
					value={groupBy}
					options={groupings.map((value) => ({
						value,
						label: copy[value].option,
					}))}
					onChange={setGroupBy}
				/>
			</div>
			<div className="grid gap-4 sm:grid-cols-3">
				<MetricCard
					label="Total Spend"
					value={figure(dollars(sum.spendMicroUsd))}
					icon={<CircleDollarSign />}
					trend={points.map((point) => point.spendMicroUsd)}
				/>
				<MetricCard
					label="Total Requests"
					value={figure(integer(sum.requests))}
					icon={<Zap />}
					trend={points.map((point) => point.requests)}
				/>
				<MetricCard
					label="Total Tokens"
					value={figure(shortNumber(tokens(sum)))}
					icon={<Layers />}
					trend={points.map(tokens)}
				/>
			</div>
			{ranked.length ? (
				<>
					<OverTimeCard {...cards} />
					<TokensCard key={groupBy} {...cards} />
					<RankedCard ranked={ranked} groupBy={groupBy} />
				</>
			) : (
				<Card>
					<CardContent>
						{breakdown.error instanceof ConsoleError &&
						breakdown.error.status === 404 ? (
							// The live API doesn't have the breakdown route yet (see breakdown.ts).
							<EmptyState
								title="Analytics is on its way"
								action={
									<Button asChild variant="outline">
										<ConsoleLink href="/usage/">Open Usage</ConsoleLink>
									</Button>
								}
							>
								Cost and usage by model and by key will show here soon. Usage has your totals now.
							</EmptyState>
						) : breakdown.isError ? (
							<ErrorState
								title="Couldn’t load your analytics"
								error={breakdown.error}
								retry={() => void breakdown.refetch()}
							/>
						) : breakdown.data ? (
							<EmptyState title="No requests in this period">
								Pick a longer period to see earlier ones.
							</EmptyState>
						) : (
							<Loading label="Loading your analytics" rows={7} />
						)}
					</CardContent>
				</Card>
			)}
		</div>
	);
}
