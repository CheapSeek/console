"use client";

import { ClerkProvider, useAuth, useClerk } from "@clerk/react";
import { useEffect, useState, type ReactNode } from "react";

import { clerkKey, consolePath, sitePath } from "@/cheapseek/config";
import { holdInvite } from "@/cheapseek/remembered";
import { Button } from "@/lib/components/button";

import { ConsoleRoot } from "./providers";
import { Standalone } from "./shell/standalone";

function SignedIn({ children }: { children: ReactNode }) {
	const auth = useAuth();
	const clerk = useClerk();
	// Waited long enough to offer a reload. Sign-in can still finish on its own after that.
	const [slow, setSlow] = useState(false);
	useEffect(() => {
		if (auth.isLoaded) return;
		const timer = setTimeout(() => setSlow(true), 15000);
		return () => clearTimeout(timer);
	}, [auth.isLoaded]);
	// An invite link opened while signed out: keep its token for after sign-in.
	const [invite] = useState(() => {
		const token = new URLSearchParams(location.search).get("token");
		if (!location.pathname.endsWith("/join/") || !token) return null;
		holdInvite(token);
		return token;
	});
	if (!auth.isLoaded)
		return slow || clerk.status === "error" ? (
			<Standalone
				title="Sign-in couldn’t load"
				text="Check your connection, then reload the page. An ad blocker can also stop it."
			>
				<Button onClick={() => location.reload()}>Reload</Button>
			</Standalone>
		) : (
			<Standalone title="Opening your console" />
		);
	if (!auth.isSignedIn && invite)
		return (
			<Standalone
				title="Sign in to join the team"
				text="Use the email the invite was sent to. Then you can accept it here."
			>
				<div className="flex flex-wrap justify-center gap-2">
					<Button asChild>
						<a href={sitePath("sign-in/")}>Sign in</a>
					</Button>
					<Button asChild variant="outline">
						<a href={sitePath("sign-up/")}>Create an account</a>
					</Button>
				</div>
			</Standalone>
		);
	if (!auth.isSignedIn)
		return (
			<Standalone
				title="Sign in to open the console"
				text="Manage your balance, usage and API keys."
			>
				<Button asChild>
					<a href={sitePath("sign-in/")}>Sign in</a>
				</Button>
			</Standalone>
		);
	return (
		<ConsoleRoot
			key={auth.userId}
			token={auth.getToken}
			signOut={() => void clerk.signOut({ redirectUrl: sitePath() })}
			leave={() => {
				// The sign-in is gone with the account, so ending the session may fail: leave either way.
				const goodbye = () => location.replace(consolePath("/goodbye/"));
				clerk.signOut(goodbye).then(goodbye, goodbye);
			}}
			manage={() =>
				clerk.openUserProfile({
					// Its own delete button would skip ours, which stops the keys and cancels the passes.
					appearance: { elements: { profileSection__danger: { display: "none" } } },
				})
			}
		>
			{children}
		</ConsoleRoot>
	);
}

/** A real account. Used only when the build has a sign-in key. */
export default function AccountSession({ children }: { children: ReactNode }) {
	return (
		<ClerkProvider
			publishableKey={clerkKey!}
			signInUrl={sitePath("sign-in/")}
			signUpUrl={sitePath("sign-up/")}
			telemetry={false}
		>
			<SignedIn>{children}</SignedIn>
		</ClerkProvider>
	);
}
