"use client";

import { useQuery } from "@tanstack/react-query";

import { limitsOptions, meOptions, useApi } from "@/cheapseek/context";
import { sitePath } from "@/cheapseek/config";
import { gatewayErrors } from "@/cheapseek/errors";
import { wholeCurrency } from "@/cheapseek/format";
import { className, pass, resellerTerms } from "@/cheapseek/plans";
import { ErrorState, Loading, PageHeader } from "@/components/common";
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

export function LimitsPage() {
	const api = useApi();
	const open = useOpen();
	const limits = useQuery(limitsOptions(api));
	const me = useQuery(meOptions(api));
	const data = limits.data;
	const waiting = limits.isError ? (
		<ErrorState error={limits.error} retry={() => void limits.refetch()} />
	) : (
		<Loading label="Loading your limits" />
	);
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Limits"
				description="How many requests can run at the same time, across all your keys and models"
			/>
			<div className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Running Now</CardTitle>
						<CardDescription>
							Requests over the limit are refused, not queued
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{data ? (
							<>
								<p className="flex items-baseline gap-2">
									<b className="font-display text-4xl font-semibold tabular-nums">
										{data.concurrency.running}
									</b>
									<span className="text-muted-foreground text-sm">
										of {data.concurrency.limit} requests
									</span>
								</p>
								<Progress
									aria-label="Requests running now"
									className="bg-muted"
									value={
										(data.concurrency.running / data.concurrency.limit) * 100
									}
								/>
								<p className="text-muted-foreground text-sm">
									{data.concurrency.running >= data.concurrency.limit
										? "All slots are in use. New requests are refused until one finishes."
										: "If one is refused, send it again when another finishes."}
								</p>
							</>
						) : (
							waiting
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Limit by Plan</CardTitle>
						<CardDescription>Requests at the same time</CardDescription>
						{me.data?.priceClass === "payg" && (
							<CardAction>
								<Button
									variant="outline"
									size="sm"
									onClick={() => open({ kind: "membership" })}
								>
									See {pass.name}
								</Button>
							</CardAction>
						)}
					</CardHeader>
					<CardContent>
						{data ? (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Plan</TableHead>
										{data.tiers.map((tier) => (
											<TableHead
												key={tier.lifetimeTopUpCents}
												className="text-right"
											>
												{data.tiers.length === 1
													? "Requests at once"
													: `From ${wholeCurrency(tier.lifetimeTopUpCents)} topped up`}
											</TableHead>
										))}
									</TableRow>
								</TableHeader>
								<TableBody>
									{(me.data?.priceClass === "reseller"
										? (["payg", "member", "reseller"] as const)
										: (["payg", "member"] as const)
									).map((plan) => (
										<TableRow key={plan}>
											<TableCell className="whitespace-normal">
												<span className="flex flex-wrap items-center gap-2">
													{className(plan)}
													{me.data?.priceClass === plan && (
														<Badge variant="secondary">Yours</Badge>
													)}
												</span>
											</TableCell>
											{data.tiers.map((tier) => (
												<TableCell
													key={tier.lifetimeTopUpCents}
													className="text-right tabular-nums"
												>
													{tier[plan === "reseller" ? (resellerTerms?.concurrency ?? "member") : plan]}
												</TableCell>
											))}
										</TableRow>
									))}
								</TableBody>
							</Table>
						) : (
							waiting
						)}
						{data && me.data && (
							<p className="text-muted-foreground mt-4 text-sm">
								Need more?{" "}
								{me.data.priceClass === "payg" &&
									`${pass.name} gives you ${(data.tiers.find((tier) => tier.current) ?? data.tiers[0]!).member} at once. For more than that, `}
								<a
									href={sitePath("contact/")}
									target="_blank"
									rel="noopener noreferrer"
									className="text-foreground underline underline-offset-4"
								>
									{me.data.priceClass === "payg" ? "write to us" : "Write to us"}
								</a>
								.
							</p>
						)}
					</CardContent>
				</Card>
			</div>
			<Card>
				<CardHeader>
					<CardTitle>API Errors</CardTitle>
					<CardDescription>
						What the API returns when a limit stops a request
					</CardDescription>
				</CardHeader>
				<CardContent>
					<dl className="divide-border divide-y">
						{Object.entries(gatewayErrors).map(([code, error]) => (
							<div
								key={code}
								className="grid gap-x-6 gap-y-1 py-3 text-sm first:pt-0 last:pb-0 md:grid-cols-[16rem_1fr]"
							>
								<dt className="font-mono">
									{code}{" "}
									<span className="text-muted-foreground">{error.status}</span>
								</dt>
								<dd className="text-muted-foreground max-w-prose">
									{error.message}
								</dd>
							</div>
						))}
					</dl>
				</CardContent>
			</Card>
		</div>
	);
}
