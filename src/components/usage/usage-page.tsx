"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";

import { keysOptions, usageOptions, useApi } from "@/cheapseek/context";
import { dollars, integer, shortNumber } from "@/cheapseek/format";
import {
	cacheShare,
	chartRanges,
	groupPoints,
	ranges,
	tokens,
	total,
	type Point,
} from "@/cheapseek/usage";
import {
	EmptyState,
	ErrorState,
	Loading,
	PageHeader,
	Segmented,
	useAddressValue,
} from "@/components/common";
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
import { Tabs, TabsList, TabsTrigger } from "@/lib/components/tabs";

import type { Measure } from "./usage-charts";

const UsageChart = dynamic(() =>
	import("./usage-charts").then((module) => module.UsageChart),
);

const views: Record<
	Measure,
	{ tab: string; title: string; text: string; sum: (point: Point) => string }
> = {
	requests: {
		tab: "Requests",
		title: "Request Volume",
		text: "Number of API requests over time",
		sum: (point) => integer(point.requests),
	},
	tokens: {
		tab: "Tokens",
		title: "Token Usage",
		text: "Input, cached input and output tokens over time",
		sum: (point) => shortNumber(tokens(point)),
	},
	cache: {
		tab: "Cache",
		title: "Cache Hit Rate",
		text: "Share of input tokens that came from the cache",
		sum: (point) => `${cacheShare(point).toFixed(1)}%`,
	},
	costs: {
		tab: "Costs",
		title: "Spend",
		text: "What your requests cost over time",
		sum: (point) => dollars(point.spendMicroUsd),
	},
};
const measures = Object.keys(views) as Measure[];

export function UsagePage() {
	const api = useApi();
	const [range, setRange] = useAddressValue("range", "30d", chartRanges);
	const [keyId, setKeyId] = useAddressValue<string>("keyId", "all");
	const [measure, setMeasure] = useAddressValue<Measure>(
		"view",
		"requests",
		measures,
	);
	const keys = useInfiniteQuery(keysOptions(api));
	const usage = useQuery(
		usageOptions(api, range, keyId === "all" ? undefined : keyId),
	);
	const view = views[measure];
	const grain = ranges[range].grains.includes("day") ? "day" : "hour";
	const points = usage.data?.points ?? [];
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Usage & Metrics"
				description="Requests, tokens, cache and cost over time, in UTC"
			/>
			<div className="flex flex-wrap items-center gap-3">
				<Segmented
					label="Period"
					value={range}
					options={chartRanges.map((value) => ({ value, label: value }))}
					onChange={setRange}
				/>
				<Select value={keyId} onValueChange={setKeyId}>
					<SelectTrigger aria-label="API key" className="w-full sm:w-64">
						<SelectValue placeholder="API key" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All API keys</SelectItem>
						{keys.data?.pages
							.flatMap((page) => page.data)
							.map((key) => (
								<SelectItem key={key.id} value={key.id}>
									{key.revokedAt ? `${key.name} (revoked)` : key.name}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
			</div>
			<Tabs
				value={measure}
				onValueChange={(value) => setMeasure(value as Measure)}
			>
				<TabsList className="max-md:h-11 max-md:w-full">
					{measures.map((value) => (
						<TabsTrigger key={value} value={value}>
							{views[value].tab}
						</TabsTrigger>
					))}
				</TabsList>
			</Tabs>
			<Card>
				<CardHeader>
					<CardTitle>{view.title}</CardTitle>
					<CardDescription>{view.text}</CardDescription>
					<CardAction className="font-display text-2xl font-semibold tabular-nums">
						{usage.data && view.sum(total(points))}
					</CardAction>
				</CardHeader>
				<CardContent>
					{usage.isError ? (
						<ErrorState
							title="Couldn’t load your usage"
							error={usage.error}
							retry={() => void usage.refetch()}
						/>
					) : !usage.data ? (
						<Loading label="Loading your usage" rows={7} />
					) : usage.data.totals.requests ? (
						<UsageChart
							label={`${view.title} over time`}
							points={groupPoints(points, grain)}
							measure={measure}
							grain={grain}
							height="h-95"
						/>
					) : (
						<EmptyState title="No requests in this period">
							Pick a longer period or another key.
						</EmptyState>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
