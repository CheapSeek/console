"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import type { PriceId } from "@/cheapseek/api";
import {
	checkoutAttempt,
	openCheckout,
	rememberCheckout,
} from "@/cheapseek/checkout";
import {
	limitsOptions,
	meOptions,
	modelsOptions,
	productQuoteOptions,
	useApi,
	useOnSale,
	useSession,
} from "@/cheapseek/context";
import { supportEmail } from "@/cheapseek/config";
import { charged, tokenRate, wholeCurrency } from "@/cheapseek/format";
import {
	leadModel,
	pass,
	priceClasses,
	sectionName,
	yearlySavingCents,
} from "@/cheapseek/plans";
import { BusyButton, Facts, FormError, Segmented } from "@/components/common";
import { Field } from "@/components/field";
import { Badge } from "@/lib/components/badge";
import { Button } from "@/lib/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/lib/components/dialog";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from "@/lib/components/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";

import { PaymentsNotice, useRefusal } from "./payments";

const rates = [
	["Input", "inputNanoUsdPerToken"],
	["Cached input", "cachedInputNanoUsdPerToken"],
	["Output", "outputNanoUsdPerToken"],
] as const;

/** Compares the pass with pay as you go, then opens the payment page. */
export default function MembershipDialog({
	open,
	onClose,
	selection,
}: {
	open: boolean;
	onClose: () => void;
	selection?: string;
}) {
	const api = useApi();
	const { scenario } = useSession();
	const me = useQuery(meOptions(api));
	const models = useQuery(modelsOptions(api));
	const limits = useQuery(limitsOptions(api));
	const [priceId, setPriceId] = useState(
		(selection === pass.monthly.id ? pass.monthly.id : pass.annual.id) as PriceId,
	);
	const [modelId, setModelId] = useState(leadModel.id);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>(null);
	const waiting = useRefusal(error);
	const onSale = useOnSale("superPass");
	const quote = useQuery({
		...productQuoteOptions(api, priceId),
		enabled: onSale === true,
	});
	const inFlight = useRef(false);
	const attempts = useRef(new Map<string | number, string>());
	const yearly = priceId === pass.annual.id;
	const list = (models.data?.data ?? []).filter((item) => item.status === "available");
	const model = list.find((item) => item.id === modelId) ?? list[0];
	const tier = limits.data?.tiers.find((row) => row.current);

	async function buy() {
		if (inFlight.current || !me.data || !quote.data) return;
		inFlight.current = true;
		setBusy(true);
		setError(null);
		try {
			const { account, membership } = me.data;
			const { url } = await api.startMembership(
				priceId,
				checkoutAttempt(attempts.current, priceId),
			);
			openCheckout(url, !!scenario, () =>
				rememberCheckout(account.id, {
					kind: "membership",
					priceId,
					previousEnd: membership?.activeUntil ?? null,
					startedAt: Date.now(),
				}),
			);
		} catch (cause) {
			setError(cause);
			setBusy(false);
			inFlight.current = false;
		}
	}

	return (
		<Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{pass.name}</DialogTitle>
					<DialogDescription>
						Lower token rates. Usage still draws from your prepaid balance.
					</DialogDescription>
				</DialogHeader>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<Segmented<PriceId>
						label="Billing period"
						value={priceId}
						options={[
							{ value: pass.monthly.id as PriceId, label: "Monthly" },
							{ value: pass.annual.id as PriceId, label: "Yearly" },
						]}
						onChange={(value) => {
							setPriceId(value);
							setError(null);
						}}
					/>
					{yearly && (
						<Badge variant="outline" className="border-positive/40 text-positive">
							Save {wholeCurrency(yearlySavingCents)} a year
						</Badge>
					)}
				</div>
				<p className="flex flex-wrap items-baseline gap-x-2">
					<b className="font-display text-4xl font-semibold tabular-nums">
						{wholeCurrency(
							yearly ? pass.annual.amountCents / 12 : pass.monthly.amountCents,
						)}
					</b>
					<span className="text-muted-foreground text-sm">
						a month,{" "}
						{yearly
							? `${wholeCurrency(pass.annual.amountCents)} billed yearly`
							: "billed monthly"}
					</span>
				</p>
				{model && (
					<div className="space-y-3">
						<Field label="Compare rates for">
							{(props) => (
								<Select value={model.id} onValueChange={setModelId}>
									<SelectTrigger {...props} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent className="max-h-72">
										{(["standard", "cyber"] as const).map((section) => (
											<SelectGroup key={section}>
												<SelectLabel>{sectionName[section]}</SelectLabel>
												{list
													.filter((item) => item.section === section)
													.map((item) => (
														<SelectItem key={item.id} value={item.id}>
															{item.displayName}
														</SelectItem>
													))}
											</SelectGroup>
										))}
									</SelectContent>
								</Select>
							)}
						</Field>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Per 1M tokens</TableHead>
									<TableHead className="text-right">
										{priceClasses.payg.displayName}
									</TableHead>
									<TableHead className="text-right">{pass.name}</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rates.map(([label, field]) => (
									<TableRow key={field}>
										<TableCell>{label}</TableCell>
										<TableCell className="text-muted-foreground text-right tabular-nums">
											{tokenRate(model.prices.payg[field])}
										</TableCell>
										<TableCell className="text-right font-medium tabular-nums">
											{tokenRate(model.prices.member[field])}
										</TableCell>
									</TableRow>
								))}
								{tier && (
									<TableRow>
										<TableCell>Requests at once</TableCell>
										<TableCell className="text-muted-foreground text-right tabular-nums">
											{tier.payg}
										</TableCell>
										<TableCell className="text-right font-medium tabular-nums">
											{tier.member}
										</TableCell>
									</TableRow>
								)}
							</TableBody>
						</Table>
					</div>
				)}
				{onSale &&
					(quote.isError ? (
						<FormError error={quote.error} />
					) : (
						<div
							aria-live="polite"
							aria-busy={!quote.data}
							className="bg-muted/40 space-y-3 rounded-lg border p-4"
						>
							<Facts
								rows={(
									[
										[yearly ? "Yearly pass" : "Monthly pass", "amountCents"],
										["Payment fee", "feeCents"],
										["Total before tax", "totalCents"],
									] as const
								).map(([label, field]) => [
									label,
									quote.data ? charged(quote.data[field], quote.data.currency) : "—",
								])}
							/>
							<p className="text-muted-foreground text-xs">
								The same on every renewal. Any tax is added at checkout.
							</p>
						</div>
					))}
				<p className="text-muted-foreground text-xs">
					{yearly ? (
						<>
							Renews yearly. To cancel for a refund, write to{" "}
							{supportEmail ? (
								<a
									className="text-foreground underline underline-offset-4"
									href={`mailto:${supportEmail}`}
								>
									{supportEmail}
								</a>
							) : (
								"support"
							)}
							: the pass ends, we keep {wholeCurrency(pass.refund.deductCents)} for each month started
							and, where the law allows, the payment costs, and refund the rest. Not used it yet? Cancel
							within {pass.refund.fullRefundDays} days for a full refund.
						</>
					) : (
						"Renews monthly. Cancel any time and the pass stays active to the end of the paid month. Monthly payments aren’t refunded, except where the law requires it."
					)}
				</p>
				<PaymentsNotice />
				{error !== null && <FormError error={error} />}
				<DialogFooter>
					<Button variant="outline" disabled={busy} onClick={onClose}>
						Cancel
					</Button>
					<BusyButton
						busy={busy}
						disabled={
							me.data?.account.status !== "active" ||
							!onSale ||
							waiting ||
							!quote.data
						}
						onClick={() => void buy()}
					>
						{busy ? "Opening checkout…" : "Continue to checkout"}
					</BusyButton>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
