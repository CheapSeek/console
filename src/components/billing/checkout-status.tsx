"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import type { TopUp } from "@/cheapseek/api";
import {
	readCheckout,
	rememberCheckout,
	type CheckoutReturn,
} from "@/cheapseek/checkout";
import { meOptions, useApi } from "@/cheapseek/context";
import { currency } from "@/cheapseek/format";
import { BusyButton, ErrorState, Notice } from "@/components/common";
import { Button } from "@/lib/components/button";

const topUpStates: Record<TopUp["status"], string> = {
	pending: "Waiting for confirmation",
	paid: "Paid",
	failed: "Payment failed",
	expired: "Checkout expired",
	refunded: "Refunded",
	partially_refunded: "Partially refunded",
	disputed: "Disputed",
};
export const describeTopUp = (topUp: TopUp) => topUpStates[topUp.status];

/** Asks every 4 seconds for 2 minutes. After that the customer checks by hand. */
function usePollWindow() {
	const [until, setUntil] = useState(() => Date.now() + 120000);
	return {
		isOpen: () => Date.now() < until,
		restart: () => setUntil(Date.now() + 120000),
	};
}

/** A remembered checkout that can't be read must still be dismissible. */
function StatusError({
	error,
	check,
	clear,
}: {
	error: unknown;
	check: () => void;
	clear: () => void;
}) {
	return (
		<div className="bg-card rounded-lg border pb-6 text-center">
			<ErrorState
				title="Couldn’t check your payment"
				error={error}
				retry={check}
				className="pb-3 pt-6"
			/>
			<Button variant="ghost" size="sm" onClick={clear}>
				Dismiss
			</Button>
		</div>
	);
}

function TopUpStatus({ id, clear }: { id: string; clear: () => void }) {
	const api = useApi();
	const client = useQueryClient();
	const poll = usePollWindow();
	const result = useQuery({
		queryKey: ["top-up", id],
		queryFn: ({ signal }) => api.topUp(id, signal),
		refetchInterval: (query) =>
			poll.isOpen() &&
			(!query.state.data || query.state.data.status === "pending") &&
			!query.state.error
				? 4000
				: false,
	});
	const status = result.data?.status;
	useEffect(() => {
		if (!status || status === "pending") return;
		for (const key of ["balance", "top-ups", "me"])
			void client.invalidateQueries({ queryKey: [key] });
	}, [client, status]);

	const check = () => {
		poll.restart();
		void result.refetch();
	};
	if (result.isError)
		return <StatusError error={result.error} check={check} clear={clear} />;
	if (!result.data) return <Notice title="Checking your top-up…" />;
	if (status === "pending")
		return (
			<Notice
				title="Waiting for payment confirmation"
				action={
					<BusyButton
						variant="outline"
						size="sm"
						busy={result.isFetching}
						onClick={check}
					>
						Check status
					</BusyButton>
				}
			>
				Your balance updates as soon as the payment is confirmed. You can leave
				this page.
			</Notice>
		);
	const stopped = status === "failed" || status === "expired";
	return (
		<Notice
			tone={
				status === "paid"
					? "good"
					: status === "failed" || status === "disputed"
						? "warning"
						: "info"
			}
			title={
				status === "paid"
					? `${currency(result.data.amountCents)} added to your balance`
					: describeTopUp(result.data)
			}
			action={
				<Button variant="outline" size="sm" onClick={clear}>
					Dismiss
				</Button>
			}
		>
			{stopped &&
				"Nothing was added to your balance. If you did pay, it still arrives once the payment is confirmed."}
		</Notice>
	);
}

function MembershipStatus({
	checkout,
	clear,
}: {
	checkout: Extract<CheckoutReturn, { kind: "membership" }>;
	clear: () => void;
}) {
	const api = useApi();
	const client = useQueryClient();
	const poll = usePollWindow();
	const confirmed = (
		membership: Awaited<ReturnType<typeof api.me>>["membership"] | undefined,
	) =>
		membership?.priceId === checkout.priceId &&
		membership.status === "active" &&
		Date.parse(membership.activeUntil) > checkout.startedAt &&
		membership.activeUntil !== checkout.previousEnd;
	const me = useQuery({
		...meOptions(api),
		staleTime: 0,
		refetchInterval: (query) =>
			poll.isOpen() &&
			!confirmed(query.state.data?.membership) &&
			!query.state.error
				? 4000
				: false,
	});
	const active = confirmed(me.data?.membership);
	useEffect(() => {
		if (!active) return;
		for (const key of ["balance", "limits"])
			void client.invalidateQueries({ queryKey: [key] });
	}, [active, client]);
	const check = () => {
		poll.restart();
		void me.refetch();
	};
	if (me.isError)
		return <StatusError error={me.error} check={check} clear={clear} />;
	return (
		<Notice
			tone={active ? "good" : "info"}
			title={
				active
					? "Your membership is active"
					: "Waiting for payment confirmation"
			}
			action={
				<>
					{!active && (
						<BusyButton
							variant="outline"
							size="sm"
							busy={me.isFetching}
							onClick={check}
						>
							Check status
						</BusyButton>
					)}
					<Button variant="outline" size="sm" onClick={clear}>
						Dismiss
					</Button>
				</>
			}
		>
			{active
				? "Member rates apply to your next request."
				: "Your pass starts as soon as the payment is confirmed. You can leave this page."}
		</Notice>
	);
}

/** What became of the last checkout. Only the API's answer counts, never the return itself. */
export function CheckoutStatus({
	accountId,
	rows,
}: {
	accountId: string;
	rows: TopUp[];
}) {
	const [checkout, setCheckout] = useState(() => readCheckout(accountId));
	const [dismissed, setDismissed] = useState(false);
	// An older one was left at checkout, not paid: Transactions still lists it.
	const pendingId = rows.find(
		(row) => row.status === "pending" && Date.now() - Date.parse(row.createdAt) < 3600000,
	)?.id;
	useEffect(() => {
		if (!checkout && pendingId && !dismissed)
			setCheckout({ kind: "top-up", id: pendingId });
	}, [checkout, pendingId, dismissed]);
	const clear = () => {
		rememberCheckout(accountId, null);
		setCheckout(null);
		setDismissed(true);
	};
	if (dismissed || !checkout) return null;
	return checkout.kind === "membership" ? (
		<MembershipStatus checkout={checkout} clear={clear} />
	) : (
		<TopUpStatus key={checkout.id} id={checkout.id} clear={clear} />
	);
}
