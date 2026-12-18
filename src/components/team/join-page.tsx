"use client";

// CheapSeek's own invite page (TeamPass). The invite email links to {console}/join/?token=...

import { useMutation, useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { ConsoleError } from "@/cheapseek/api";
import { meOptions, useAccount, useApi } from "@/cheapseek/context";
import { holdInvite, pendingInvite } from "@/cheapseek/remembered";
import { BusyButton, ConsoleLink, useConsoleHref } from "@/components/common";
import { Button } from "@/lib/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/lib/components/card";
import { toast } from "@/lib/components/use-toast";

/** Each refusal, said plainly, with what to do next. */
const refusals: Record<string, { title: string; text: string }> = {
	invite_invalid: {
		title: "This invite no longer works",
		text: "It has expired (invites last 7 days), was cancelled, or was already used. Ask the team for a new one.",
	},
	invite_email_mismatch: {
		title: "This invite is for another email",
		text: "It was sent to a different address from the one you signed in with. Sign in with that email, or ask the team to invite this one.",
	},
	team_seats_full: {
		title: "The team has no free seat",
		text: "Every seat is taken. Ask the team’s owner to add a seat or free one, then open the link again.",
	},
	already_member: {
		title: "You’re already in this team",
		text: "Choose it from the account menu at the top of the sidebar.",
	},
	team_pass_inactive: {
		title: "The team’s TeamPass has ended",
		text: "Ask the team’s owner to renew it, then open the link again.",
	},
};

function Frame({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-[70svh] items-center justify-center p-4 md:p-8">
			<Card className="w-full max-w-md">{children}</Card>
		</div>
	);
}

export function JoinPage() {
	const api = useApi();
	const account = useAccount();
	const router = useRouter();
	const toHref = useConsoleHref();
	const me = useQuery(meOptions(api));
	const [token] = useState(
		() => new URLSearchParams(location.search).get("token") ?? pendingInvite(),
	);
	// The token now lives in this page's link, so the console stops bringing people back here.
	useEffect(() => holdInvite(null), []);
	const accept = useMutation({
		mutationFn: () => api.acceptInvite(token!),
		onSuccess: async (team) => {
			await account.refreshTeams();
			account.switchTo(team.id);
			toast({ title: `You joined ${team.name}` });
			router.replace(toHref("/team/"));
		},
	});

	if (!token)
		return (
			<Frame>
				<CardHeader>
					<CardTitle>No invite here</CardTitle>
				</CardHeader>
				<CardContent className="text-muted-foreground space-y-4 text-sm">
					<p>Open the link in your invite email to join a team.</p>
					<Button asChild variant="outline">
						<ConsoleLink href="/">Go to the dashboard</ConsoleLink>
					</Button>
				</CardContent>
			</Frame>
		);

	const problem = accept.error instanceof ConsoleError ? accept.error : undefined;
	const refusal = problem && refusals[problem.code];
	if (accept.isError)
		return (
			<Frame>
				<CardHeader>
					<CardTitle>{refusal?.title ?? "Couldn’t join the team"}</CardTitle>
				</CardHeader>
				<CardContent className="text-muted-foreground space-y-4 text-sm">
					<p role="alert">{refusal?.text ?? accept.error.message}</p>
					{problem?.requestId && <p className="text-xs">Request ID {problem.requestId}</p>}
					<div className="flex flex-wrap gap-2">
						{!refusal && (
							<Button variant="outline" onClick={() => accept.reset()}>
								Try again
							</Button>
						)}
						<Button asChild variant={refusal ? "default" : "ghost"}>
							<ConsoleLink href="/">Go to the dashboard</ConsoleLink>
						</Button>
					</div>
				</CardContent>
			</Frame>
		);

	return (
		<Frame>
			<CardHeader>
				<div className="bg-muted mb-2 flex size-10 items-center justify-center rounded-lg">
					<Users className="size-5" aria-hidden="true" />
				</div>
				<CardTitle>Join a team</CardTitle>
			</CardHeader>
			<CardContent className="text-muted-foreground space-y-4 text-sm">
				<p>
					You’ve been invited to a team on CheapSeek. You’ll share its balance and use its keys,
					and your personal account stays as it is.
				</p>
				{me.data && (
					<p>
						Joining as <span className="text-foreground font-medium">{me.data.user.email}</span>.
					</p>
				)}
				<div className="flex flex-wrap gap-2">
					<BusyButton busy={accept.isPending} onClick={() => accept.mutate()}>
						Accept invite
					</BusyButton>
					<Button asChild variant="ghost" disabled={accept.isPending}>
						<ConsoleLink href="/">Not now</ConsoleLink>
					</Button>
				</div>
			</CardContent>
		</Frame>
	);
}
