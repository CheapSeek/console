"use client";

import { fullest, parts, share, type FreeWindow } from "@/cheapseek/allowance";
import type { Schema } from "@/cheapseek/api";
import { currency, dateTime, integer, shortNumber } from "@/cheapseek/format";
import { modelName, pass } from "@/cheapseek/plans";
import { Progress } from "@/lib/components/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/lib/components/tooltip";

type Credits = NonNullable<Schema["Balance"]["freeCredits"]>;

function Window({ label, window }: { label: string; window: FreeWindow }) {
	const top = fullest(window);
	const percent = Math.round(top.share);
	const resets = window.resetsAt
		? `Resets ${dateTime(window.resetsAt)} UTC`
		: "Starts with your next free request";
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				{/* Focusable, so the token counts can be read from the keyboard too. */}
				<div tabIndex={0} className="space-y-2 rounded-md outline-offset-4">
					<div className="flex items-baseline justify-between gap-3 text-sm">
						<span className="font-medium">{label}</span>
						<span className="tabular-nums">{percent}% used</span>
					</div>
					<Progress
						aria-label={`${label}: ${percent}% of the free allowance used`}
						className="bg-muted"
						value={top.share}
					/>
					<p className="text-muted-foreground text-xs">{resets}</p>
				</div>
			</TooltipTrigger>
			<TooltipContent side="bottom" className="space-y-1 font-mono">
				{parts(window).map((part) => (
					<p key={part.label} className="flex justify-between gap-6">
						<span>{part.label}</span>
						<span>
							{shortNumber(part.used)} of {shortNumber(part.cap)} ({Math.round(share(part))}%)
						</span>
					</p>
				))}
			</TooltipContent>
		</Tooltip>
	);
}

/**
 * SuperPass members, and each member of a team with an active TeamPass (their own windows, never
 * pooled): the balance endpoint sends null for everyone else.
 */
export function FreeAllowance({ credits, team = false }: { credits: Credits; team?: boolean }) {
	const models = credits.models.map(modelName).join(", ");
	return (
		<section aria-label="Free tokens" className="space-y-4 rounded-lg border p-5">
			<div className="space-y-1">
				<h3 className="font-display font-semibold">Free tokens</h3>
				<p className="text-muted-foreground text-sm">
					{team
						? `TeamPass gives each member their own free tokens on ${models}. These are yours. Past either limit, your requests are paid from the team balance at member prices.`
						: `${pass.name} includes free tokens on ${models}. Past either limit, requests are paid from your balance at member prices.`}
				</p>
			</div>
			<div className="grid gap-5 md:grid-cols-2">
				<Window label="This 5 hours" window={credits.fiveHour} />
				<Window label="This week" window={credits.week} />
			</div>
			{credits.throttled ? (
				<p className="text-warning text-sm">
					Free requests are limited to {credits.throttledRequestsPerMinute} a minute. Keep at least{" "}
					{currency(pass.freeSpeedBalanceCents)} in {team ? "the team balance" : "your balance"} for full speed.
				</p>
			) : (
				credits.fullSpeedRequestsLeft > 0 && (
					<p className="text-muted-foreground text-sm">
						<span className="tabular-nums">{integer(credits.fullSpeedRequestsLeft)}</span> free
						requests left at full speed. After that, full speed needs at least{" "}
						{currency(pass.freeSpeedBalanceCents)} in {team ? "the team balance" : "your balance"}.
					</p>
				)
			)}
		</section>
	);
}
