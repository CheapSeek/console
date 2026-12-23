"use client";

import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import {
	Activity,
	MoreHorizontal,
	Pencil,
	Plus,
	SearchIcon,
	Trash2,
} from "lucide-react";
import { useState } from "react";

import type { Key } from "@/cheapseek/api";
import { keysOptions, meOptions, useApi } from "@/cheapseek/context";
import { ago, currency, date, dollars } from "@/cheapseek/format";
import {
	BusyButton,
	ConsoleLink,
	EmptyState,
	ErrorState,
	Facts,
	FormError,
	Loading,
	LoadMore,
	PageHeader,
} from "@/components/common";
import { ConnectCard } from "@/components/connect";
import { useOpen } from "@/components/shell/actions";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/lib/components/alert-dialog";
import { Badge } from "@/lib/components/badge";
import { Button } from "@/lib/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/lib/components/dropdown-menu";
import { Input } from "@/lib/components/input";
import { Progress } from "@/lib/components/progress";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";
import { Tabs, TabsList, TabsTrigger } from "@/lib/components/tabs";
import { toast } from "@/lib/components/use-toast";
import { cn } from "@/lib/utils";

const filters = ["all", "active", "revoked"] as const;
type Filter = (typeof filters)[number];
const filterNames: Record<Filter, string> = {
	all: "All",
	active: "Active",
	revoked: "Revoked",
};

/** The API counts from the start of the limit's day or month, or everything when there is no limit. */
const spentSince = {
	day: "today (UTC)",
	month: "this month (UTC)",
	total: "all time",
} as const;

function state(row: Key) {
	if (row.revokedAt) return "Revoked";
	if (row.expiresAt && Date.parse(row.expiresAt) <= Date.now()) return "Expired";
	return "Active";
}

function StatusBadge({ row }: { row: Key }) {
	const status = state(row);
	return (
		<Badge
			variant="outline"
			className={cn(
				status === "Active" && "border-positive/40 text-positive",
				status === "Expired" && "border-warning/40 text-warning",
				status === "Revoked" && "text-muted-foreground",
			)}
		>
			{status}
		</Badge>
	);
}

function Spent({ row }: { row: Key }) {
	if (!row.spendCap)
		return (
			<div className="text-xs tabular-nums">
				<p>
					{dollars(row.spentInPeriodMicroUsd)} {spentSince.total}
				</p>
				<p className="text-muted-foreground mt-0.5">No limit</p>
			</div>
		);
	const { amountMicroUsd, period } = row.spendCap;
	const share = (row.spentInPeriodMicroUsd / amountMicroUsd) * 100;
	return (
		<div className="max-w-56 space-y-1.5 whitespace-normal">
			<p
				className={cn(
					"text-xs tabular-nums",
					share >= 100 ? "text-destructive" : share >= 80 && "text-warning",
				)}
			>
				{dollars(row.spentInPeriodMicroUsd)} of{" "}
				{currency(amountMicroUsd / 10000)} {spentSince[period]}
			</p>
			<Progress
				aria-label={`${row.name} spend limit used`}
				value={Math.min(share, 100)}
				className={cn(
					"bg-muted h-1.5",
					share >= 100
						? "[&>div]:bg-destructive"
						: share >= 80 && "[&>div]:bg-warning",
				)}
			/>
		</div>
	);
}

function RevokeDialog({
	row,
	open,
	onClose,
}: {
	row: Key;
	open: boolean;
	onClose: () => void;
}) {
	const api = useApi();
	const client = useQueryClient();
	const revoke = useMutation({
		mutationFn: () => api.revokeKey(row.id),
		onSuccess: () => {
			void client.invalidateQueries({ queryKey: ["keys"] });
			void client.invalidateQueries({ queryKey: ["me"] });
			toast({ title: `${row.name} revoked` });
			onClose();
		},
	});
	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => !next && !revoke.isPending && onClose()}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Revoke {row.name}?</AlertDialogTitle>
					<AlertDialogDescription>
						Anything using this key stops working within a minute. This can’t be
						undone.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<Facts
					rows={[
						["Key", `${row.prefix}…`],
						["Last used", row.lastUsedAt ? ago(row.lastUsedAt) : "Never"],
					]}
				/>
				{revoke.isError && <FormError error={revoke.error} />}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={revoke.isPending}>
						Keep key
					</AlertDialogCancel>
					<BusyButton
						variant="destructive"
						busy={revoke.isPending}
						onClick={() => revoke.mutate()}
					>
						Revoke key
					</BusyButton>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

export function ApiKeysPage() {
	const api = useApi();
	const open = useOpen();
	const me = useQuery(meOptions(api));
	const list = useInfiniteQuery(keysOptions(api));
	const [filter, setFilter] = useState<Filter>("active");
	const [search, setSearch] = useState("");
	const [revoking, setRevoking] = useState<{ row: Key; open: boolean }>();

	const rows = list.data?.pages.flatMap((page) => page.data) ?? [];
	const counts = list.data?.pages[0]?.counts;
	const count: Record<Filter, number> = {
		all: (counts?.active ?? 0) + (counts?.revoked ?? 0),
		active: counts?.active ?? 0,
		revoked: counts?.revoked ?? 0,
	};
	const asked = search.trim().toLowerCase();
	const shown = rows.filter(
		(row) =>
			(filter === "all" || !!row.revokedAt === (filter === "revoked")) &&
			(!asked ||
				row.name.toLowerCase().includes(asked) ||
				row.prefix.toLowerCase().includes(asked)),
	);
	const readonly = !!me.data && me.data.account.status !== "active";

	const menu = (row: Key) => (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="ghost" size="icon" className="max-md:size-10">
					<MoreHorizontal />
					<span className="sr-only">Actions for {row.name}</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem asChild>
					<ConsoleLink href={`/activity/?keyId=${encodeURIComponent(row.id)}`}>
						<Activity className="mr-2 size-4" />
						View activity
					</ConsoleLink>
				</DropdownMenuItem>
				{!row.revokedAt && (
					<>
						<DropdownMenuItem
							disabled={readonly}
							onSelect={() => open({ kind: "key", editing: row })}
						>
							<Pencil className="mr-2 size-4" />
							Edit name, limit and expiry
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							disabled={readonly}
							className="text-destructive focus:text-destructive"
							onSelect={() => setRevoking({ row, open: true })}
						>
							<Trash2 className="text-destructive mr-2 size-4" />
							Revoke
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
	const expiry = (row: Key) =>
		row.expiresAt && !row.revokedAt ? (
			<span className="text-muted-foreground block text-xs">
				{state(row) === "Expired" ? "Expired" : "Expires"} {date(row.expiresAt)}
			</span>
		) : null;

	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="API Keys"
				description="Create and manage the keys your apps use to send requests"
			>
				<Button disabled={readonly} onClick={() => open({ kind: "key" })}>
					<Plus />
					Create API Key
				</Button>
			</PageHeader>
			<div className="md:bg-card md:rounded-xl md:border md:p-4 md:shadow-sm">
				{list.isError && !list.data ? (
					<ErrorState
						title="Couldn’t load your keys"
						error={list.error}
						retry={() => void list.refetch()}
					/>
				) : !list.data ? (
					<Loading label="Loading your keys" rows={5} />
				) : !count.all ? (
					<EmptyState
						title="No API keys yet"
						action={
							<Button disabled={readonly} onClick={() => open({ kind: "key" })}>
								<Plus />
								Create API Key
							</Button>
						}
					>
						Create one key for each app, so you can limit or revoke it on its own.
					</EmptyState>
				) : (
					<div className="space-y-4">
						<div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
							<Tabs
								value={filter}
								onValueChange={(value) => setFilter(value as Filter)}
							>
								<TabsList className="max-md:h-11 max-md:w-full">
									{filters.map((value) => (
										<TabsTrigger key={value} value={value}>
											{filterNames[value]}{" "}
											<span className="text-muted-foreground tabular-nums">
												{count[value]}
											</span>
										</TabsTrigger>
									))}
								</TabsList>
							</Tabs>
							<div className="relative">
								<SearchIcon className="text-muted-foreground absolute left-2.5 top-1/2 size-4 -translate-y-1/2" />
								<Input
									value={search}
									onChange={(event) => setSearch(event.target.value)}
									placeholder="Search keys"
									aria-label="Search API keys"
									className="pl-8 max-md:h-11 md:w-56"
								/>
							</div>
						</div>
						{!shown.length && (
							<EmptyState
								title={
									asked
										? "No key matches your search"
										: `No ${filter === "revoked" ? "revoked" : "active"} keys`
								}
							/>
						)}
						{!!shown.length && (
							<>
								<div className="hidden lg:block">
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead>Name</TableHead>
												<TableHead>API Key</TableHead>
												<TableHead>Status</TableHead>
												<TableHead className="hidden xl:table-cell">Created</TableHead>
												<TableHead>Last Used</TableHead>
												<TableHead>Spent</TableHead>
												<TableHead>
													<span className="sr-only">Actions</span>
												</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{shown.map((row) => (
												<TableRow key={row.id}>
													<TableCell className="max-w-56">
														<span className="block truncate font-medium">
															{row.name}
														</span>
														{expiry(row)}
													</TableCell>
													<TableCell className="text-xs">{row.prefix}…</TableCell>
													<TableCell>
														<StatusBadge row={row} />
													</TableCell>
													<TableCell className="hidden font-mono xl:table-cell">
														{date(row.createdAt)}
													</TableCell>
													<TableCell className="font-mono">
														{row.lastUsedAt ? ago(row.lastUsedAt) : "Never"}
													</TableCell>
													<TableCell>
														<Spent row={row} />
													</TableCell>
													<TableCell className="text-right">{menu(row)}</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
								<ul className="space-y-3 lg:hidden">
									{shown.map((row) => (
										<li key={row.id} className="bg-card rounded-lg border p-4">
											<div className="flex items-start justify-between gap-3">
												<div className="min-w-0">
													<p className="truncate font-medium">{row.name}</p>
													<p className="text-muted-foreground text-xs">
														{row.prefix}…
													</p>
												</div>
												<div className="-mr-2 -mt-2 flex items-center gap-1">
													<StatusBadge row={row} />
													{menu(row)}
												</div>
											</div>
											<div className="mt-3 grid grid-cols-2 gap-4 text-sm">
												<div>
													<p className="text-muted-foreground font-sans text-xs">Created</p>
													<p className="font-mono">{date(row.createdAt)}</p>
												</div>
												<div>
													<p className="text-muted-foreground font-sans text-xs">Last used</p>
													<p className="font-mono">{row.lastUsedAt ? ago(row.lastUsedAt) : "Never"}</p>
												</div>
											</div>
											<div className="mt-3 text-sm">
												<p className="text-muted-foreground mb-1 font-sans text-xs">
													Spent
												</p>
												<Spent row={row} />
												<div className="mt-2">{expiry(row)}</div>
											</div>
										</li>
									))}
								</ul>
							</>
						)}
						{list.hasNextPage && (
							<LoadMore
								pending={list.isFetchingNextPage}
								error={list.isFetchNextPageError ? list.error : undefined}
								onClick={() => void list.fetchNextPage()}
							/>
						)}
					</div>
				)}
			</div>
			<ConnectCard />
			{revoking && (
				<RevokeDialog
					key={revoking.row.id}
					row={revoking.row}
					open={revoking.open}
					onClose={() => setRevoking((now) => now && { ...now, open: false })}
				/>
			)}
		</div>
	);
}
