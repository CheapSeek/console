"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { useMemo } from "react";

import type { Activity } from "@/cheapseek/api";
import { activityOptions, keysOptions, useApi } from "@/cheapseek/context";
import { activityRanges, ranges, rangeStart } from "@/cheapseek/usage";
import {
	ConsoleLink,
	EmptyState,
	ErrorState,
	Loading,
	LoadMore,
	PageHeader,
	useAddressValue,
} from "@/components/common";
import { Badge } from "@/lib/components/badge";
import { Button } from "@/lib/components/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/lib/components/select";
import { cn } from "@/lib/utils";

import { LogCard, statuses } from "./log-card";

function FilterSelect({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: string;
	options: { value: string; label: string }[];
	onChange: (value: string) => void;
}) {
	return (
		<Select value={value} onValueChange={onChange}>
			<SelectTrigger aria-label={label} className="w-full max-sm:!h-11">
				<SelectValue placeholder={label} />
			</SelectTrigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function ActivityPage() {
	const api = useApi();
	const [range, setRange] = useAddressValue("range", "7d", activityRanges);
	const [keyId, setKeyId] = useAddressValue<string>("keyId", "all");
	const [status, setStatus] = useAddressValue<Activity["status"] | "all">(
		"status",
		"all",
		["all", "ok", "error", "cancelled", "rejected"],
	);
	const keys = useInfiniteQuery(keysOptions(api));
	const rowsOfKeys = keys.data?.pages.flatMap((page) => page.data) ?? [];

	// Fixed until a filter changes, so loading more keeps the same list.
	const filters = useMemo(
		() => ({
			limit: 25,
			from: rangeStart(range),
			keyId: keyId === "all" ? undefined : keyId,
			status: status === "all" ? undefined : status,
		}),
		[range, keyId, status],
	);
	const list = useInfiniteQuery(activityOptions(api, filters));
	const rows = list.data?.pages.flatMap((page) => page.data) ?? [];
	const active = [range !== "7d", keyId !== "all", status !== "all"].filter(
		Boolean,
	).length;

	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Activity"
				description="Every request, newest first. Prompts and answers aren’t stored, so they aren’t shown."
			>
				<Button
					variant="outline"
					disabled={list.isFetching}
					onClick={() => void list.refetch()}
				>
					<RefreshCw className={cn(list.isRefetching && "animate-spin")} />
					Refresh
				</Button>
			</PageHeader>
			<section
				aria-label="Filters"
				className="bg-card rounded-xl border p-3 shadow-sm"
			>
				<div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
					<div className="flex items-center gap-2">
						<SlidersHorizontal className="text-muted-foreground size-4" />
						<h2 className="text-sm font-medium">Filters</h2>
						{active > 0 && <Badge variant="secondary">{active} active</Badge>}
					</div>
					{active > 0 && (
						<Button asChild variant="ghost" size="sm">
							<ConsoleLink href="/activity/" scroll={false} replace>
								<X />
								Clear all
							</ConsoleLink>
						</Button>
					)}
				</div>
				<div className="grid gap-2 sm:grid-cols-3">
					<FilterSelect
						label="Period"
						value={range}
						onChange={(value) => setRange(value as typeof range)}
						options={activityRanges.map((value) => ({
							value,
							label: ranges[value].label,
						}))}
					/>
					<FilterSelect
						label="API key"
						value={keyId}
						onChange={setKeyId}
						options={[
							{ value: "all", label: "All API keys" },
							...rowsOfKeys.map((key) => ({
								value: key.id,
								label: key.revokedAt ? `${key.name} (revoked)` : key.name,
							})),
						]}
					/>
					<FilterSelect
						label="Status"
						value={status}
						onChange={(value) => setStatus(value as typeof status)}
						options={[
							{ value: "all", label: "All statuses" },
							...Object.entries(statuses).map(([value, { label }]) => ({
								value,
								label,
							})),
						]}
					/>
				</div>
			</section>
			{list.isError && !list.data ? (
				<ErrorState
					title="Couldn’t load your activity"
					error={list.error}
					retry={() => void list.refetch()}
				/>
			) : !list.data ? (
				<Loading label="Loading your activity" rows={7} />
			) : rows.length ? (
				<>
					<ul className="space-y-3">
						{rows.map((row) => (
							<li key={row.id}>
								<LogCard entry={row} />
							</li>
						))}
					</ul>
					{list.hasNextPage && (
						<LoadMore
							pending={list.isFetchingNextPage}
							error={list.isFetchNextPageError ? list.error : undefined}
							onClick={() => void list.fetchNextPage()}
						/>
					)}
				</>
			) : (
				<EmptyState title="No requests found">
					{active
						? "Nothing matches these filters."
						: "Requests show up here a moment after you send them."}
				</EmptyState>
			)}
		</div>
	);
}
