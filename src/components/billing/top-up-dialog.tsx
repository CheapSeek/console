"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import {
	checkoutAttempt,
	openCheckout,
	rememberCheckout,
} from "@/cheapseek/checkout";
import {
	balanceOptions,
	meOptions,
	useApi,
	useAccount,
	useOnSale,
	useSession,
} from "@/cheapseek/context";
import {
	charged,
	currency,
	dollars,
	toCents,
	wholeCurrency,
} from "@/cheapseek/format";
import { topUp } from "@/cheapseek/plans";
import { BusyButton, Facts, FormError } from "@/components/common";
import { Button } from "@/lib/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/lib/components/dialog";
import { Label } from "@/lib/components/label";
import { cn } from "@/lib/utils";

import { PaymentsNotice, useRefusal } from "./payments";

const initial = topUp.presetsCents[1] ?? topUp.minCents;
const range = `Whole dollars, from ${wholeCurrency(topUp.minCents)} to ${wholeCurrency(topUp.maxCents)}`;

/** Picks an amount, shows the API's quote for it, then opens the payment page. */
export default function TopUpDialog({
	open,
	onClose,
}: {
	open: boolean;
	onClose: () => void;
}) {
	const api = useApi();
	const id = useId();
	const { scenario } = useSession();
	const account = useAccount();
	const me = useQuery(meOptions(api));
	const balance = useQuery(balanceOptions(api));
	const [amount, setAmount] = useState(String(initial / 100));
	const [quoteAmount, setQuoteAmount] = useState(initial);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<unknown>(null);
	const attempts = useRef(new Map<string | number, string>());
	const waiting = useRefusal(error);
	const onSale = useOnSale("topUp");
	const submitting = useRef(false);
	const field = useRef<HTMLInputElement>(null);

	const cents = toCents(amount.trim());
	const valid =
		Number.isSafeInteger(cents) &&
		cents >= topUp.minCents &&
		cents <= topUp.maxCents &&
		cents % topUp.stepCents === 0;
	useEffect(() => {
		if (!valid) return;
		const delay = setTimeout(() => setQuoteAmount(cents), 250);
		return () => clearTimeout(delay);
	}, [cents, valid]);
	const current = valid && quoteAmount === cents;
	const quote = useQuery({
		queryKey: ["quote", quoteAmount],
		queryFn: ({ signal }) => api.quote(quoteAmount, signal),
		enabled: current,
		staleTime: 15000,
	});
	const shown = current ? quote.data : undefined;
	const owedCents = (balance.data?.owedMicroUsd ?? 0) / 10000;

	async function start(event: FormEvent) {
		event.preventDefault();
		if (!valid) {
			field.current?.focus();
			return;
		}
		if (submitting.current || !shown || !me.data) return;
		submitting.current = true;
		setPending(true);
		setError(null);
		try {
			const result = await api.startTopUp(
				cents,
				checkoutAttempt(attempts.current, cents),
			);
			const accountId = account.teamId ?? me.data.account.id;
			openCheckout(result.checkoutUrl, !!scenario, () =>
				rememberCheckout(accountId, { kind: "top-up", id: result.topUp.id }),
			);
		} catch (cause) {
			setError(cause);
			setPending(false);
			submitting.current = false;
		}
	}

	return (
		<Dialog open={open} onOpenChange={(next) => !next && !pending && onClose()}>
			<DialogContent
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					field.current?.focus();
				}}
			>
				<DialogHeader>
					<DialogTitle>Top up balance</DialogTitle>
					<DialogDescription>
						{account.team
							? `Prepaid credit for ${account.team.name}, shared by the team. It never expires.`
							: "Prepaid credit for token usage. It never expires."}
					</DialogDescription>
				</DialogHeader>
				{!account.manages ? (
					<div className="space-y-4">
						<p className="text-muted-foreground text-sm">
							Only the team’s owner and admins can top up its balance. Ask one of them,
							or switch to your personal account to top up your own.
						</p>
						<DialogFooter>
							<Button type="button" onClick={onClose}>
								OK
							</Button>
						</DialogFooter>
					</div>
				) : (
				<form noValidate onSubmit={start} className="space-y-5">
					<div className="flex flex-col items-center gap-2">
						<Label htmlFor={id} className="text-muted-foreground font-sans text-xs">
							Amount in USD
						</Label>
						<div
							className={cn(
								"bg-background focus-within:border-ring focus-within:ring-ring/30 flex w-full max-w-[18rem] items-center justify-center gap-1 rounded-xl border-2 px-4 py-2 transition-colors focus-within:ring-4",
								amount && !valid ? "border-destructive" : "border-input",
							)}
							onClick={() => field.current?.focus()}
						>
							<span
								className="font-display text-muted-foreground text-3xl"
								aria-hidden="true"
							>
								$
							</span>
							<input
								ref={field}
								id={id}
								inputMode="numeric"
								autoComplete="off"
								maxLength={8}
								value={amount}
								disabled={pending}
								aria-invalid={!valid}
								aria-describedby={`${id}-hint`}
								onFocus={(event) => event.target.select()}
								onChange={(event) => {
									// Keeps the point, so "12.5" is refused and never read as 125.
									setAmount(event.target.value.replace(/[^\d.]/g, ""));
									setError(null);
								}}
								style={{ width: `${Math.max(amount.length, 1) + 0.5}ch` }}
								className="font-display border-0 bg-transparent p-0 text-center text-5xl font-semibold tabular-nums outline-none"
							/>
						</div>
						<p
							id={`${id}-hint`}
							className={cn(
								"text-xs",
								amount && !valid ? "text-destructive" : "text-muted-foreground",
							)}
						>
							{range}
						</p>
					</div>
					<div
						role="group"
						aria-label="Common amounts"
						className="grid grid-cols-5 gap-1.5 sm:gap-2"
					>
						{topUp.presetsCents.map((preset) => (
							<button
								key={preset}
								type="button"
								aria-pressed={cents === preset}
								disabled={pending}
								onClick={() => {
									setAmount(String(preset / 100));
									setError(null);
								}}
								className={cn(
									"h-11 cursor-pointer rounded-lg border text-sm font-medium transition-colors disabled:opacity-50",
									cents === preset
										? "border-foreground bg-foreground text-background"
										: "hover:bg-accent",
								)}
							>
								{wholeCurrency(preset)}
							</button>
						))}
					</div>
					{current && quote.isError ? (
						<FormError error={quote.error} />
					) : (
						<div
							aria-live="polite"
							aria-busy={current && !shown}
							className="bg-muted/40 rounded-lg border p-4"
						>
							<Facts
								rows={[
									["Credit added", shown ? currency(shown.amountCents) : "—"],
									!!shown &&
										owedCents > 0 && [
											"Covers what you owe first",
											dollars(Math.min(owedCents, shown.amountCents) * 10000),
										],
									[
										"Payment fee",
										shown ? charged(shown.feeCents, shown.currency) : "—",
									],
									[
										<strong key="total" className="text-foreground font-medium">
											Total before tax
										</strong>,
										<strong key="value" className="font-medium">
											{shown ? charged(shown.totalCents, shown.currency) : "—"}
										</strong>,
									],
								]}
							/>
						</div>
					)}
					<p className="text-muted-foreground text-xs">
						The payment fee is added to what you pay, and your balance gets the full
						credit. Any tax or currency conversion is added at checkout.
					</p>
					<PaymentsNotice />
					{error !== null && <FormError error={error} />}
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							disabled={pending}
							onClick={onClose}
						>
							Cancel
						</Button>
						<BusyButton
							type="submit"
							busy={pending}
							disabled={
								me.data?.account.status !== "active" ||
								!onSale ||
								waiting ||
								(valid && !shown)
							}
						>
							{pending ? "Opening checkout…" : "Continue to checkout"}
						</BusyButton>
					</DialogFooter>
				</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
