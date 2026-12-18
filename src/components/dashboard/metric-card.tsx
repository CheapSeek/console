"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";

import { Skeleton } from "@/lib/components/skeleton";
import { cn } from "@/lib/utils";

const Sparkline = dynamic(() =>
	import("@/components/usage/usage-charts").then((module) => module.Sparkline),
);

export function MetricCard({
	label,
	value,
	subtitle,
	icon,
	delta,
	trend,
	tone,
}: {
	label: string;
	/** Undefined while loading. */
	value?: string;
	subtitle?: ReactNode;
	icon: ReactNode;
	/** Percent change against the period before; null when it can't be worked out. */
	delta?: number | null;
	/** Daily values for the chosen period, drawn as a small line. */
	trend?: number[];
	tone?: "bad";
}) {
	const isLoading = value === undefined;
	const showTrend = trend && trend.length > 1 && trend.some(Boolean);
	return (
		<div className="bg-card text-card-foreground flex flex-col justify-between overflow-hidden rounded-xl border shadow-sm">
			<div className="flex items-start justify-between gap-3 p-4 pb-0 sm:p-5 sm:pb-0">
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground font-sans text-xs font-medium">{label}</p>
					{isLoading ? (
						<Skeleton className="mt-2 h-8 w-24" />
					) : (
						<div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
							<p
								className={cn(
									"font-display break-all text-2xl font-semibold tabular-nums sm:text-3xl",
									tone === "bad" && "text-destructive",
								)}
							>
								{value}
							</p>
							{typeof delta === "number" && (
								<span className="bg-muted text-muted-foreground inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs tabular-nums">
									{delta >= 0 ? (
										<ArrowUpRight className="size-3" aria-hidden="true" />
									) : (
										<ArrowDownRight className="size-3" aria-hidden="true" />
									)}
									<span className="sr-only">{delta >= 0 ? "Up" : "Down"}</span>
									{Math.abs(delta) >= 1000 ? ">999" : Math.abs(delta).toFixed(1)}%
									<span className="sr-only">against the period before</span>
								</span>
							)}
						</div>
					)}
					{isLoading ? (
						<Skeleton className="mt-2 h-3 w-32" />
					) : (
						subtitle && (
							<p className="text-muted-foreground mt-1 text-xs">{subtitle}</p>
						)
					)}
				</div>
				<div className="text-muted-foreground hidden size-9 shrink-0 items-center justify-center rounded-full border sm:inline-flex [&_svg]:size-4">
					{icon}
				</div>
			</div>
			<div className={showTrend && !isLoading ? "mt-2 h-10" : "h-4 sm:h-5"}>
				{showTrend && !isLoading && <Sparkline trend={trend} />}
			</div>
		</div>
	);
}
