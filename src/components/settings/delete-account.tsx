"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";

import { ConsoleError } from "@/cheapseek/api";
import { sitePath, supportEmail } from "@/cheapseek/config";
import { meOptions, useAccount, useApi, useSession } from "@/cheapseek/context";
import { paymentsClosed } from "@/cheapseek/errors";
import { holdInvite, rememberAccount } from "@/cheapseek/remembered";
import { BusyButton, FormError, Notice } from "@/components/common";
import { Field } from "@/components/field";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/lib/components/dialog";
import { Input } from "@/lib/components/input";

const phrase = "delete my account";

/** Why nothing was deleted, or that we can't tell. */
function Refused({ error }: { error: unknown }) {
	const { teams } = useAccount();
	if (!(error instanceof ConsoleError))
		return (
			<Notice tone="warning" title="We couldn’t confirm the deletion">
				The connection broke off before an answer came. Reload this page: if you are signed
				out, your account is deleted and a confirmation is in your email.
			</Notice>
		);
	if (error.code === "team_has_members") {
		const owned = teams.filter((team) => team.role === "owner" && team.membersUsed > 1);
		return (
			<Notice tone="error" title="Your team still has other people in it">
				Nothing was deleted. You are the only owner
				{owned.length ? ` of ${owned.map((team) => team.name).join(", ")}` : ""}, so first open
				Team and remove the other members.
				{supportEmail && (
					<>
						{" "}
						To hand a team to someone else instead, write to{" "}
						<a
							className="text-foreground underline underline-offset-4"
							href={`mailto:${supportEmail}`}
						>
							{supportEmail}
						</a>
						.
					</>
				)}
			</Notice>
		);
	}
	if (paymentsClosed.has(error.code))
		return (
			<Notice tone="error" title="Nothing was deleted">
				Your pass couldn’t be cancelled because the payment service isn’t answering. Your account
				is unchanged. Try again later.
			</Notice>
		);
	return <FormError error={error} />;
}

function DeleteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
	const api = useApi();
	const session = useSession();
	const me = useQuery(meOptions(api));
	const [typed, setTyped] = useState("");
	const [checked, setChecked] = useState(false);
	const field = useRef<HTMLInputElement>(null);
	// One key for this dialog: pressing again after a lost answer is the same request.
	const [attempt] = useState(() => crypto.randomUUID());
	const remove = useMutation({
		mutationFn: () => api.deleteMe(attempt),
		onSuccess: () => {
			rememberAccount(null);
			holdInvite(null);
			session.leave();
		},
	});
	const matches = typed.trim().toLowerCase() === phrase;
	// After a success the page is already leaving.
	const busy = remove.isPending || remove.isSuccess;
	function submit(event: FormEvent) {
		event.preventDefault();
		setChecked(true);
		if (!matches) field.current?.focus();
		else if (!busy) remove.mutate();
	}
	return (
		<Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
			<DialogContent
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					field.current?.focus();
				}}
			>
				<DialogHeader>
					<DialogTitle>Delete your account?</DialogTitle>
					<DialogDescription>
						{me.data ? `This deletes ${me.data.user.email} for good. ` : ""}It can’t be undone.
					</DialogDescription>
				</DialogHeader>
				<form noValidate onSubmit={submit} className="space-y-5">
					<ul className="text-muted-foreground list-disc space-y-2 pl-5 text-sm">
						<li>All your API keys stop working at once.</li>
						<li>Your passes are cancelled.</li>
						<li>Unused balance is not refunded.</li>
						<li>Teams that only you use are closed, and you leave any others.</li>
						<li>
							Billing records are kept as our{" "}
							<a
								className="text-foreground underline underline-offset-4"
								href={sitePath("legal/privacy/")}
								target="_blank"
								rel="noopener noreferrer"
							>
								privacy policy
							</a>{" "}
							says.
						</li>
					</ul>
					<Field
						label={`Type “${phrase}” to confirm`}
						error={checked && !matches ? `Type “${phrase}” exactly.` : undefined}
					>
						{(props) => (
							<Input
								{...props}
								ref={field}
								value={typed}
								disabled={busy}
								autoComplete="off"
								autoCapitalize="none"
								spellCheck={false}
								onChange={(event) => setTyped(event.target.value)}
							/>
						)}
					</Field>
					{remove.isError && <Refused error={remove.error} />}
					<DialogFooter>
						<Button type="button" variant="outline" disabled={busy} onClick={onClose}>
							Keep my account
						</Button>
						<BusyButton type="submit" variant="destructive" busy={busy} disabled={!matches}>
							{busy ? "Deleting…" : "Delete my account"}
						</BusyButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Open to suspended accounts too: anyone may delete their own account. */
export function DeleteAccount() {
	const [opened, setOpened] = useState(0);
	const [open, setOpen] = useState(false);
	return (
		<Card>
			<CardHeader>
				<CardTitle>Delete Account</CardTitle>
				<CardDescription>
					Stops your API keys, cancels your passes and removes your personal details for good
				</CardDescription>
			</CardHeader>
			<CardContent>
				<Button
					variant="outline"
					className="text-destructive hover:text-destructive"
					onClick={() => {
						setOpened((count) => count + 1);
						setOpen(true);
					}}
				>
					Delete my account
				</Button>
				{opened > 0 && <DeleteDialog key={opened} open={open} onClose={() => setOpen(false)} />}
			</CardContent>
		</Card>
	);
}
