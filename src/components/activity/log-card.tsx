"use client";

import { useQuery } from "@tanstack/react-query";
import {
	AlertCircle,
	Ban,
	CheckCircle2,
	ChevronDown,
	Clock,
	Coins,
	Hash,
	Key,
	Timer,
	Zap,
	type LucideIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import type { Activity } from "@/cheapseek/api";
import { useApi } from "@/cheapseek/context";
import { gatewayErrors } from "@/cheapseek/errors";
import {
	ago,
	cost,
	dateTime,
	integer,
	seconds,
	shortNumber,
	tokenRate,
} from "@/cheapseek/format";
import { modelName } from "@/cheapseek/plans";
import { CopyButton, Facts, ModelMark, Notice } from "@/components/common";
import { Badge } from "@/lib/components/badge";
import { cn } from "@/lib/utils";

export const statuses: Record<
	Activity["status"],
	{ label: string; icon: LucideIcon; ink: string }
> = {
	ok: { label: "Completed", icon: CheckCircle2, ink: "text-positive" },
	error: { label: "Failed", icon: AlertCircle, ink: "text-destructive" },
	cancelled: { label: "Cancelled", icon: Ban, ink: "text-muted-foreground" },
	rejected: { label: "Rejected", icon: AlertCircle, ink: "text-warning" },
};
const endpoints: Record<Activity["endpoint"], string> = {
	"chat.completions": "Chat Completions",
	messages: "Messages",
	responses: "Responses",
};

function Meta({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
	return (
		<span className="flex items-center gap-1.5">
			<Icon className="size-3.5 shrink-0" aria-hidden="true" />
			<span>{children}</span>
		</span>
	);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="min-w-0 space-y-2">
			<h3 className="text-sm font-medium">{title}</h3>
			<div className="rounded-md border p-3">{children}</div>
		</section>
	);
}

function Details({ entry }: { entry: Activity }) {
	const api = useApi();
	const detail = useQuery({
		queryKey: ["request", entry.id],
		queryFn: ({ signal }) => api.request(entry.id, signal),
		staleTime: 60000,
	});
	const prices = detail.data?.prices;
	const problem = entry.errorCode ? gatewayErrors[entry.errorCode] : undefined;
	const line = (label: string, tokens: number, rate?: number) => {
		return [
			<>
				{label}
				{rate !== undefined && (
					<span className="block text-xs">{tokenRate(rate)} per 1M</span>
				)}
			</>,
			integer(tokens),
		] as const;
	};
	return (
		<div className="space-y-4 p-4">
			{entry.errorCode && (
				<Notice
				tone="warning"
				title={<span className="font-mono">{entry.errorCode}</span>}
			>
					{problem?.message ?? "The request didn’t finish. Try it again."}
				</Notice>
			)}
			<div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
				<Section title="Request Details">
					<Facts
						rows={[
							[
								"Request ID",
								<span key="id" className="inline-flex items-center gap-1">
									{entry.id}
									<CopyButton value={entry.id} label="Copy request ID" />
								</span>,
							],
							["Time", `${dateTime(entry.createdAt)} UTC`],
							["API key", entry.keyName],
							["Model ID", entry.model],
							["Format", endpoints[entry.endpoint] ?? entry.endpoint],
						]}
					/>
				</Section>
				<Section title="Timing">
					<Facts
						rows={[
							["First token", seconds(entry.ttftMs)],
							["Duration", seconds(entry.durationMs)],
							[
								"Output speed",
								entry.ttftMs != null &&
								entry.durationMs != null &&
								entry.outputTokens > 0 &&
								entry.durationMs > entry.ttftMs
									? `${Math.round(entry.outputTokens / ((entry.durationMs - entry.ttftMs) / 1000))} tokens/s`
									: "—",
							],
						]}
					/>
				</Section>
				<Section title="Tokens & Cost">
					<Facts
						rows={[
							line("Input", entry.inputTokens, prices?.inputNanoUsdPerToken),
							line(
								"Cached input",
								entry.cachedInputTokens,
								prices?.cachedInputNanoUsdPerToken,
							),
							line("Output", entry.outputTokens, prices?.outputNanoUsdPerToken),
							entry.freeMicroUsd > 0 && [
								"Paid with free credit",
								cost(entry.freeMicroUsd),
							],
							[
								<strong key="cost" className="text-foreground font-medium">
									Cost
								</strong>,
								<strong key="value" className="font-medium">
									{cost(entry.costMicroUsd)}
								</strong>,
							],
						]}
					/>
					{entry.grace && (
						<p className="text-muted-foreground mt-3 text-xs">
							This was the one request served past your balance. Your next top-up
							covers it.
						</p>
					)}
					{detail.isError && (
						<p className="text-muted-foreground mt-3 text-xs">
							The rates for this request couldn’t be loaded.
						</p>
					)}
				</Section>
			</div>
		</div>
	);
}

/** One request: a summary line that opens into its details. */
export function LogCard({ entry }: { entry: Activity }) {
	const [isExpanded, setIsExpanded] = useState(false);
	const id = useId();
	const { label, icon: StatusIcon, ink } = statuses[entry.status];
	const all = entry.inputTokens + entry.cachedInputTokens + entry.outputTokens;
	const sent = entry.status !== "rejected";
	return (
		<article className="bg-card text-card-foreground overflow-hidden rounded-lg border shadow-sm">
			<button
				type="button"
				aria-expanded={isExpanded}
				aria-controls={id}
				onClick={() => setIsExpanded(!isExpanded)}
				className={cn(
					"hover:bg-accent/40 flex w-full cursor-pointer items-start gap-3 p-4 text-left transition-colors focus-visible:-outline-offset-2 sm:gap-4",
					isExpanded && "border-b",
				)}
			>
				<StatusIcon className={cn("mt-0.5 size-5 shrink-0", ink)} aria-hidden="true" />
				<span className="min-w-0 flex-1 space-y-1.5">
					<span className="flex items-start justify-between gap-3">
						<span className="flex min-w-0 items-center gap-2 font-medium">
							<ModelMark id={entry.model} />
							<span>{modelName(entry.model)}</span>
						</span>
						<span className="flex shrink-0 items-center gap-2">
							<Badge
								variant="outline"
								className={cn(entry.status !== "ok" && ink, "max-sm:hidden")}
							>
								{label}
							</Badge>
							<ChevronDown
								className={cn(
									"text-muted-foreground size-4 transition-transform",
									isExpanded && "rotate-180",
								)}
								aria-hidden="true"
							/>
						</span>
					</span>
					<span className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
						{entry.status !== "ok" && (
							<span className={cn("sm:hidden", ink)}>{label}</span>
						)}
						{sent && (
							<>
								<Meta icon={Hash}>{shortNumber(all)} tokens</Meta>
								<Meta icon={Zap}>
									{entry.cachedInputTokens
										? `${shortNumber(entry.cachedInputTokens)} cached`
										: "Not cached"}
								</Meta>
								<Meta icon={Timer}>{seconds(entry.durationMs)}</Meta>
								<Meta icon={Coins}>{cost(entry.costMicroUsd)}</Meta>
							</>
						)}
						<Meta icon={Key}>
							{/* A name, so DM Sans like other names; the figures around it stay in IBM Plex Mono. */}
							<span className="font-sans">{entry.keyName}</span>
						</Meta>
						<Meta icon={Clock}>
							<time dateTime={entry.createdAt}>{ago(entry.createdAt)}</time>
						</Meta>
					</span>
				</span>
			</button>
			<div id={id} hidden={!isExpanded}>
				{isExpanded && <Details entry={entry} />}
			</div>
		</article>
	);
}
