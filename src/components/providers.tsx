"use client";

import {
	QueryClient,
	QueryClientProvider,
	useQuery,
} from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
	Component,
	Fragment,
	Suspense,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";

import { ConsoleClient } from "@/cheapseek/api";
import { apiOrigin, clerkKey, consolePath } from "@/cheapseek/config";
import {
	AccountContext,
	ApiContext,
	SessionContext,
	teamsOptions,
} from "@/cheapseek/context";
import {
	pendingInvite,
	rememberAccount,
	rememberedAccount,
} from "@/cheapseek/remembered";
import { scenarios, type Scenario } from "@/cheapseek/scenarios";
import { useConsoleHref } from "@/components/common";
import { ConsoleShell } from "@/components/shell/console-shell";
import { Standalone } from "@/components/shell/standalone";
import { useToast } from "@/lib/components/use-toast";
import { Toaster } from "@/lib/components/toaster";
import { TooltipProvider } from "@/lib/components/tooltip";
import { Button } from "@/lib/components/button";

const AccountSession = dynamic(() => import("./account-session"), {
	ssr: false,
});

/** The signed-in console: one API client, one cache, and the frame around every page. */
export function ConsoleRoot({
	token,
	scenario,
	signOut,
	leave,
	manage,
	children,
}: {
	token: () => Promise<string | null>;
	scenario?: Scenario;
	signOut: () => void;
	leave: () => void;
	manage: () => void;
	children: ReactNode;
}) {
	const tokenRef = useRef(token);
	useEffect(() => {
		tokenRef.current = token;
	}, [token]);
	// One client and one cache per account, so a team's keys, balance and activity never mix
	// with the personal account's, and switching back shows the last data at once.
	const [{ personal, home, caches }] = useState(() => {
		const home = cache();
		return {
			personal: new ConsoleClient(apiOrigin, () => tokenRef.current(), scenario),
			home,
			caches: new Map([["personal", home]]),
		};
	});
	const [teamId, setTeamId] = useState<string | null>(rememberedAccount);
	const scope = teamId ?? "personal";
	let client = caches.get(scope);
	if (!client) {
		client = cache();
		caches.set(scope, client);
	}
	const api = useMemo(
		() => (teamId ? personal.forAccount(teamId) : personal),
		[personal, teamId],
	);

	// The team list belongs to the person, so it lives in the personal cache.
	const teams = useQuery(teamsOptions(personal), home);
	const list = teams.data?.data;
	const team = list?.find((item) => item.id === teamId);
	const switchedAt = useRef(0);
	const switchTo = useCallback((next: string | null) => {
		switchedAt.current = Date.now();
		rememberAccount(next);
		setTeamId(next);
	}, []);
	// A team that is gone (left, removed, closed) falls back to the personal account. Only a list
	// fetched after the switch counts, as an older one can't know about a team just created.
	useEffect(() => {
		if (teamId && list && !team && teams.dataUpdatedAt >= switchedAt.current)
			switchTo(null);
	}, [list, switchTo, team, teamId, teams.dataUpdatedAt]);
	const account = useMemo(
		() => ({
			teamId,
			team,
			teams: list ?? [],
			manages: !teamId || (team !== undefined && team.role !== "member"),
			switchTo,
			refreshTeams: () => home.invalidateQueries({ queryKey: ["teams"] }),
		}),
		[home, list, switchTo, team, teamId],
	);

	return (
		<ApiContext.Provider value={api}>
			<SessionContext.Provider value={{ scenario, signOut, leave, manage }}>
				<AccountContext.Provider value={account}>
					<QueryClientProvider client={client}>
						<TooltipProvider delayDuration={200}>
							<InviteReturn />
							<ConsoleShell>
								<Fragment key={scope}>{children}</Fragment>
							</ConsoleShell>
						</TooltipProvider>
					</QueryClientProvider>
				</AccountContext.Provider>
			</SessionContext.Provider>
		</ApiContext.Provider>
	);
}

function cache() {
	return new QueryClient({
		defaultOptions: {
			queries: { retry: false, refetchOnWindowFocus: false },
			mutations: { retry: false, gcTime: 0 },
		},
	});
}

/** After signing in from an invite link, the website sends people to the console's home. */
function InviteReturn() {
	const router = useRouter();
	const pathname = usePathname();
	const toHref = useConsoleHref();
	useEffect(() => {
		const token = pendingInvite();
		if (token && pathname !== "/join/")
			router.replace(toHref(`/join/?token=${encodeURIComponent(token)}`));
	}, [pathname, router, toHref]);
	return null;
}

/** Without a sign-in key the console runs on sample data and never calls the API. */
function SampleSession({ children }: { children: ReactNode }) {
	const { toast } = useToast();
	const [scenario] = useState(() => {
		const asked = new URLSearchParams(location.search).get("demo");
		return scenarios.find((state) => state === asked) ?? "active";
	});
	const explain = (what: string) => () =>
		void toast({ title: `${what} works on a real account` });
	return (
		<ConsoleRoot
			token={async () => null}
			scenario={scenario}
			signOut={explain("Logging out")}
			leave={() => location.replace(consolePath("/goodbye/"))}
			manage={explain("Changing your sign-in")}
		>
			{children}
		</ConsoleRoot>
	);
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
	state = { failed: false };
	static getDerivedStateFromError() {
		return { failed: true };
	}
	render() {
		if (!this.state.failed) return this.props.children;
		return (
			<Standalone title="Couldn’t open the console">
				<Button onClick={() => location.reload()}>Reload</Button>
			</Standalone>
		);
	}
}

/** Account data only exists in the browser, so the exported pages hold just this frame. */
function Frame() {
	return (
		<div className="flex min-h-svh" aria-busy="true">
			<div className="full-size bg-sidebar hidden w-64 md:block" />
			<p role="status" className="sr-only">
				Opening your console
			</p>
		</div>
	);
}

export function Providers({ children }: { children: ReactNode }) {
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	// Inlined at build time, so a build with a sign-in key contains no sample session.
	const Session = process.env.NEXT_PUBLIC_CLERK_KEY ? AccountSession : SampleSession;
	// The goodbye page comes after the session has ended.
	const open = usePathname() === "/goodbye/";
	return (
		<ThemeProvider
			// Dark only, like the rest of the V18 site.
			attribute={["class", "data-theme"]}
			forcedTheme="dark"
			themes={["dark"]}
			defaultTheme="dark"
			enableSystem={false}
			disableTransitionOnChange
		>
			{open ? (
				children
			) : mounted ? (
				<Boundary>
					<Suspense fallback={<Frame />}>
						<Session>{children}</Session>
					</Suspense>
				</Boundary>
			) : (
				<Frame />
			)}
			<Toaster />
		</ThemeProvider>
	);
}
