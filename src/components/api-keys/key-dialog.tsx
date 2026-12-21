"use client";

import {
	useQuery,
	useQueryClient,
	type InfiniteData,
} from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { ConsoleError, type Key, type KeyInput, type KeyList } from "@/cheapseek/api";
import { keysOptions, modelsOptions, useApi } from "@/cheapseek/context";
import { date, toCents } from "@/cheapseek/format";
import { BusyButton, FormError, Notice, useCopy } from "@/components/common";
import { Field } from "@/components/field";
import { Button } from "@/lib/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/lib/components/dialog";
import { Input } from "@/lib/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/lib/components/select";
import { toast } from "@/lib/components/use-toast";

const day = 86400000;
const lifetimes = [7, 30, 90, 365];
type Period = NonNullable<Key["spendCap"]>["period"];
const periods: { value: Period; label: string }[] = [
	{ value: "day", label: "Every day (UTC)" },
	{ value: "month", label: "Every month (UTC)" },
	{ value: "total", label: "Never" },
];

/** Creates a key and shows its secret once, or edits a key's name, limit and expiry. */
export default function KeyDialog({
	open,
	onClose,
	editing,
}: {
	open: boolean;
	onClose: () => void;
	editing?: Key;
}) {
	const api = useApi();
	const client = useQueryClient();
	const models = useQuery(modelsOptions(api));
	const savedCap = editing?.spendCap
		? String(editing.spendCap.amountMicroUsd / 1000000)
		: "";
	const [name, setName] = useState(editing?.name ?? "");
	const [cap, setCap] = useState(savedCap);
	const [period, setPeriod] = useState<Period>(
		editing?.spendCap?.period ?? "month",
	);
	const [expiry, setExpiry] = useState(editing?.expiresAt ? "keep" : "never");
	const [customDay, setCustomDay] = useState("");
	const [checked, setChecked] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>(null);
	const [issued, setIssued] = useState<{ name: string; secret: string }>();
	const [replayed, setReplayed] = useState(false);
	const { state: copied, copy } = useCopy();
	const inFlight = useRef(false);
	const form = useRef<HTMLFormElement>(null);
	// A retry must send the same body with the same key, so both are kept per choice.
	const attempts = useRef(new Map<string, { id: string; body: KeyInput }>());
	const queryKey = keysOptions(api).queryKey;

	// The secret is shown once, so nothing but its own button may close that step.
	const locked = busy || !!issued;
	useEffect(() => {
		if (!open || !locked) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [open, locked]);

	const capChanged =
		cap.trim() !== savedCap || period !== editing?.spendCap?.period;
	const capMicro = toCents(cap.trim()) * 10000;
	const lastMoment = new Date(`${customDay}T23:59:59.999`);
	const problems = {
		name: name.trim() ? undefined : "Enter a name for this key.",
		cap:
			!cap.trim() ||
			!capChanged ||
			(Number.isSafeInteger(capMicro) && capMicro > 0)
				? undefined
				: "Enter an amount in dollars, such as 25 or 7.50.",
		expiry:
			expiry === "custom" && !(lastMoment.getTime() > Date.now())
				? "Pick the last day this key works, today or later."
				: undefined,
	};

	function input(): KeyInput {
		const expiresAt =
			expiry === "never"
				? null
				: expiry === "custom"
					? lastMoment.toISOString()
					: new Date(Date.now() + Number(expiry) * day).toISOString();
		return {
			name: name.trim(),
			...((!editing || (capChanged && (cap.trim() || savedCap))) && {
				spendCap: cap.trim() ? { period, amountMicroUsd: capMicro } : null,
			}),
			...(expiry !== "keep" &&
				!(editing && expiry === "never" && !editing.expiresAt) && { expiresAt }),
		};
	}

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (inFlight.current) return;
		setError(null);
		setChecked(true);
		const first = (["name", "cap", "expiry"] as const).find(
			(field) => problems[field],
		);
		if (first) {
			form.current
				?.querySelector<HTMLElement>(`[name=${first}]`)
				?.focus();
			return;
		}
		inFlight.current = true;
		setBusy(true);
		let previous: InfiniteData<KeyList> | undefined;
		try {
			if (editing) {
				const body = input();
				await client.cancelQueries({ queryKey });
				previous = client.getQueryData<InfiniteData<KeyList>>(queryKey);
				client.setQueryData<InfiniteData<KeyList>>(
					queryKey,
					(current) =>
						current && {
							...current,
							pages: current.pages.map((page) => ({
								...page,
								data: page.data.map((row) =>
									row.id === editing.id ? { ...row, ...body } : row,
								),
							})),
						},
				);
				await api.patchKey(editing.id, body);
				toast({ title: "API key saved" });
				onClose();
			} else {
				const choice = JSON.stringify([name, cap, period, expiry, customDay]);
				const attempt = attempts.current.get(choice) ?? {
					id: crypto.randomUUID(),
					body: input(),
				};
				attempts.current.set(choice, attempt);
				const created = await api.createKey(attempt.body, attempt.id);
				if (created.secret)
					setIssued({ name: created.name, secret: created.secret });
				else setReplayed(true);
			}
			void client.invalidateQueries({ queryKey });
			void client.invalidateQueries({ queryKey: ["me"] });
		} catch (cause) {
			if (previous) client.setQueryData(queryKey, previous);
			// The key may exist even though its answer was lost, so the list behind has to show it.
			else if (!editing) void client.invalidateQueries({ queryKey });
			setError(cause);
		} finally {
			inFlight.current = false;
			setBusy(false);
		}
	}

	// No answer, or a failure on the API's side: the key may have been created all the same.
	const answered = error instanceof ConsoleError;
	const unsure = error !== null && !editing && (!answered || error.status >= 500);

	const step = issued
		? {
				title: "Copy your new key",
				text: "This is the only time the full key is shown.",
			}
		: replayed
			? {
					title: "This key already exists",
					text: "Your first try created the key, and its secret can only be shown once. If you didn’t save it, revoke the key and create another.",
				}
			: editing
				? {
						title: "Edit API key",
						text: "Changes apply within a minute.",
					}
				: {
						title: "Create API Key",
						text: "The full key is shown once, right after you create it.",
					};

	return (
		<Dialog open={open} onOpenChange={(next) => !next && !locked && onClose()}>
			<DialogContent
				// The close button would lose the only copy of the secret.
				className={locked ? "[&>button:last-child]:hidden" : undefined}
			>
				<DialogHeader>
					<DialogTitle>{step.title}</DialogTitle>
					<DialogDescription>{step.text}</DialogDescription>
				</DialogHeader>
				{issued ? (
					<>
						<Field
							label={issued.name}
							hint={
								models.data &&
								`It works with all ${models.data.data.filter((model) => model.status === "available").length} models on offer.`
							}
							error={
								copied === "failed"
									? "Couldn’t copy. Select the key and copy it yourself."
									: undefined
							}
						>
							{(props) => (
								<Input
									{...props}
									readOnly
									autoComplete="off"
									spellCheck={false}
									value={issued.secret}
									className="font-mono"
									onFocus={(event) => event.target.select()}
								/>
							)}
						</Field>
						<DialogFooter>
							<Button variant="outline" onClick={onClose}>
								I’ve saved it
							</Button>
							<Button autoFocus onClick={() => void copy(issued.secret)}>
								{copied === "copied" ? <Check /> : <Copy />}
								<span aria-live="polite">
									{copied === "copied" ? "Copied" : "Copy key"}
								</span>
							</Button>
						</DialogFooter>
					</>
				) : replayed ? (
					<DialogFooter>
						<Button onClick={onClose}>Done</Button>
					</DialogFooter>
				) : (
					<form ref={form} noValidate onSubmit={submit} className="space-y-5">
						<Field label="Name" error={checked ? problems.name : undefined}>
							{(props) => (
								<Input
									{...props}
									name="name"
									maxLength={64}
									autoComplete="off"
									placeholder="e.g. Local dev"
									value={name}
									disabled={busy}
									onChange={(event) => setName(event.target.value)}
								/>
							)}
						</Field>
						<div className="grid items-start gap-5 sm:grid-cols-2 sm:gap-4">
							<Field
								label="Spend limit (USD)"
								error={checked ? problems.cap : undefined}
							>
								{(props) => (
									<Input
										{...props}
										name="cap"
										inputMode="decimal"
										autoComplete="off"
										placeholder="No limit"
										value={cap}
										disabled={busy}
										onChange={(event) => setCap(event.target.value)}
									/>
								)}
							</Field>
							<Field label="Limit resets">
								{(props) => (
									<Select
										value={period}
										disabled={busy || !cap.trim()}
										onValueChange={(value) => setPeriod(value as Period)}
									>
										<SelectTrigger {...props} className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{periods.map((option) => (
												<SelectItem key={option.value} value={option.value}>
													{option.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								)}
							</Field>
							<Field label="Expires">
								{(props) => (
									<Select value={expiry} disabled={busy} onValueChange={setExpiry}>
										<SelectTrigger {...props} className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{editing?.expiresAt && (
												<SelectItem value="keep">
													On {date(editing.expiresAt)}
												</SelectItem>
											)}
											<SelectItem value="never">Never</SelectItem>
											{lifetimes.map((days) => (
												<SelectItem key={days} value={String(days)}>
													{days === 365 ? "In 1 year" : `In ${days} days`}
												</SelectItem>
											))}
											<SelectItem value="custom">On a date…</SelectItem>
										</SelectContent>
									</Select>
								)}
							</Field>
							{expiry === "custom" && (
								<Field
									label="Last day"
									error={checked ? problems.expiry : undefined}
								>
									{(props) => (
										<Input
											{...props}
											name="expiry"
											type="date"
											value={customDay}
											disabled={busy}
											onChange={(event) => setCustomDay(event.target.value)}
										/>
									)}
								</Field>
							)}
						</div>
						{error !== null && (answered || editing) && <FormError error={error} />}
						{unsure && (
							<Notice tone="warning" title="We couldn’t confirm your key">
								{answered ? "" : "The connection broke off before an answer came. "}
								The key may have been created without you seeing it. Check your key list: if it’s
								there, revoke it and create another. Trying again here won’t make a second key.
							</Notice>
						)}
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={busy}
								onClick={onClose}
							>
								Cancel
							</Button>
							<BusyButton type="submit" busy={busy}>
								{editing ? "Save" : "Create API Key"}
							</BusyButton>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
