"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";

import { ConsoleError, type TopUp } from "@/cheapseek/api";
import { meOptions, topUpsOptions, useApi, useOnSale } from "@/cheapseek/context";
import { paymentsClosed } from "@/cheapseek/errors";
import { charged, currency, date } from "@/cheapseek/format";
import { pass } from "@/cheapseek/plans";
import {
	EmptyState,
	ErrorState,
	Loading,
	LoadMore,
	PageHeader,
} from "@/components/common";
import { useOpen } from "@/components/shell/actions";
import { Badge } from "@/lib/components/badge";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";
import { cn } from "@/lib/utils";

import { describeTopUp } from "./checkout-status";
import { BuyButton, PaymentsNotice } from "./payments";

const tones: Partial<Record<TopUp["status"], string>> = {
	paid: "border-positive/40 text-positive",
	pending: "border-warning/40 text-warning",
	failed: "border-destructive/40 text-destructive",
	disputed: "border-destructive/40 text-destructive",
};

const StatusBadge = ({ row }: { row: TopUp }) => (
	<Badge
		variant="outline"
		className={cn("text-muted-foreground", tones[row.status])}
	>
		{describeTopUp(row)}
	</Badge>
);
const paid = (row: TopUp) =>
	row.chargedMinor != null && row.currency
		? charged(row.chargedMinor, row.currency)
		: "—";

function Receipt({ row }: { row: TopUp }) {
	// Only a secure address from the API becomes a link.
	if (!row.receiptUrl?.startsWith("https://")) return null;
	return (
		<Button asChild variant="outline" size="sm">
			<a
				href={row.receiptUrl}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={`Receipt for ${date(row.createdAt)}`}
			>
				<Download />
				Receipt
			</a>
		</Button>
	);
}

export function TransactionsPage() {
	const api = useApi();
	const open = useOpen();
	const me = useQuery(meOptions(api));
	const history = useInfiniteQuery(topUpsOptions(api));
	const rows = history.data?.pages.flatMap((page) => page.data) ?? [];
	// With payments switched off, the API has no history to give: that is an empty list, not a fault.
	const closed =
		useOnSale("topUp") === false &&
		history.error instanceof ConsoleError &&
		paymentsClosed.has(history.error.code);
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader title="Transactions">
				<BuyButton product="topUp" onClick={() => open({ kind: "top-up" })}>
					<Plus />
					Top up
				</BuyButton>
			</PageHeader>
			<PaymentsNotice />
			<Card>
				<CardHeader>
					<CardTitle>Transaction History</CardTitle>
					<CardDescription>
						Every top-up of your balance.
						{me.data?.membership?.source === "subscription" &&
							` ${pass.name} invoices are in Billing, under Manage.`}
					</CardDescription>
				</CardHeader>
				<CardContent>
					{!history.data && !closed ? (
						history.isError ? (
							<ErrorState
								error={history.error}
								retry={() => void history.refetch()}
							/>
						) : (
							<Loading label="Loading your transactions" rows={4} />
						)
					) : rows.length ? (
						<>
							<div className="hidden overflow-hidden rounded-md border md:block">
								<Table>
									<TableHeader className="bg-muted/50">
										<TableRow>
											<TableHead className="px-4">Date</TableHead>
											<TableHead className="px-4">Type</TableHead>
											<TableHead className="px-4 text-right">Credit</TableHead>
											<TableHead className="px-4 text-right">Total Paid</TableHead>
											<TableHead className="px-4">Status</TableHead>
											<TableHead className="px-4 text-right">Receipt</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{rows.map((row) => (
											<TableRow key={row.id}>
												<TableCell className="p-4 font-mono">{date(row.createdAt)}</TableCell>
												<TableCell className="p-4">Top-up</TableCell>
												<TableCell className="p-4 text-right tabular-nums">
													{currency(row.amountCents)}
												</TableCell>
												<TableCell className="p-4 text-right tabular-nums">
													{paid(row)}
												</TableCell>
												<TableCell className="p-4">
													<StatusBadge row={row} />
												</TableCell>
												<TableCell className="p-4 text-right">
													<Receipt row={row} />
													{!row.receiptUrl && "—"}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
							<ul className="space-y-3 md:hidden">
								{rows.map((row) => (
									<li key={row.id} className="space-y-3 rounded-lg border p-4">
										<div className="flex items-start justify-between gap-3">
											<div>
												<p className="text-sm font-medium">Top-up</p>
												<p className="text-muted-foreground text-xs">
													{date(row.createdAt)}
												</p>
											</div>
											<StatusBadge row={row} />
										</div>
										<div className="grid grid-cols-2 gap-4 text-sm tabular-nums">
											<div>
												<p className="text-muted-foreground font-sans text-xs">Credit</p>
												<p className="font-medium">{currency(row.amountCents)}</p>
											</div>
											<div>
												<p className="text-muted-foreground font-sans text-xs">Total paid</p>
												<p className="font-medium">{paid(row)}</p>
											</div>
										</div>
										<Receipt row={row} />
									</li>
								))}
							</ul>
							{history.hasNextPage && (
								<LoadMore
									pending={history.isFetchingNextPage}
									error={history.isFetchNextPageError ? history.error : undefined}
									onClick={() => void history.fetchNextPage()}
								/>
							)}
						</>
					) : (
						<EmptyState
							title="No transactions yet"
							action={
								<BuyButton
									product="topUp"
									variant="outline"
									onClick={() => open({ kind: "top-up" })}
								>
									<Plus />
									Top up
								</BuyButton>
							}
						>
							Each payment shows up here with its receipt.
						</EmptyState>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
