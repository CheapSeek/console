"use client";

import { infiniteQueryOptions, queryOptions, useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";

import type {
	ActivityFilters,
	ConsoleClient,
	Product,
	ProductQuote,
	Range,
	Team,
} from "./api";
import type { GroupBy } from "./breakdown";
import type { Scenario } from "./scenarios";

export const ApiContext = createContext<ConsoleClient | null>(null);
export interface Session {
	/** The sample state on show, or undefined with a real account. */
	scenario?: Scenario;
	signOut: () => void;
	/** Ends the session after the account was deleted, and shows the goodbye page. */
	leave: () => void;
	/** Opens the sign-in provider's own account settings. */
	manage: () => void;
}
export const SessionContext = createContext<Session>({
	signOut: () => {},
	leave: () => {},
	manage: () => {},
});
export const useSession = () => useContext(SessionContext);

/** Which account the console is showing: the personal one or a team. */
export interface Account {
	/** The team on show, or null for the personal account. */
	teamId: string | null;
	team?: Team;
	/** Every team the person belongs to, once loaded. */
	teams: Team[];
	/** True on the personal account, and for a team's owner and admins. */
	manages: boolean;
	switchTo: (teamId: string | null) => void;
	/** Reloads the team list after a change, such as a new team or leaving one. */
	refreshTeams: () => Promise<unknown>;
}
export const AccountContext = createContext<Account>({
	teamId: null,
	teams: [],
	manages: true,
	switchTo: () => {},
	refreshTeams: async () => {},
});
export const useAccount = () => useContext(AccountContext);

export function useApi() {
	const api = useContext(ApiContext);
	if (!api) throw new Error("Console client is missing");
	return api;
}

export const meOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["me"],
		queryFn: ({ signal }) => api.me(signal),
		staleTime: 15000,
		// While top-ups are closed, look again each minute: the buttons open by themselves.
		refetchInterval: (query) =>
			query.state.data && !query.state.data.checkout?.topUp ? 60000 : false,
	});
/**
 * Whether a product can be bought right now: the API says so in /console/me, and silence means
 * closed. Undefined until it has answered.
 */
export function useOnSale(product: Product) {
	const me = useQuery(meOptions(useApi()));
	return me.data && me.data.checkout?.[product] === true;
}
export const productQuoteOptions = (
	api: ConsoleClient,
	product: ProductQuote["product"],
) =>
	queryOptions({
		queryKey: ["product-quote", product],
		queryFn: ({ signal }) => api.productQuote(product, signal),
		staleTime: 60000,
	});
export const balanceOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["balance"],
		queryFn: ({ signal }) => api.balance(signal),
		staleTime: 15000,
		refetchInterval: 30000,
	});
export const keysOptions = (api: ConsoleClient) =>
	infiniteQueryOptions({
		queryKey: ["keys"],
		initialPageParam: undefined as string | undefined,
		queryFn: ({ signal, pageParam }) => api.keys(pageParam, signal),
		getNextPageParam: (page) => page.nextCursor ?? undefined,
		staleTime: 30000,
	});
export const usageOptions = (
	api: ConsoleClient,
	range: Range,
	keyId?: string,
) =>
	queryOptions({
		queryKey: ["usage", range, keyId],
		queryFn: ({ signal }) => api.usage(range, keyId, signal),
		staleTime: 30000,
	});
export const breakdownOptions = (
	api: ConsoleClient,
	range: Range,
	groupBy: GroupBy,
) =>
	queryOptions({
		queryKey: ["usage-breakdown", range, groupBy],
		queryFn: ({ signal }) => api.breakdown(range, groupBy, signal),
		staleTime: 30000,
	});
export const activityOptions = (api: ConsoleClient, filters: ActivityFilters) =>
	infiniteQueryOptions({
		queryKey: ["activity", filters],
		initialPageParam: undefined as string | undefined,
		queryFn: ({ signal, pageParam }) =>
			api.activity({ ...filters, cursor: pageParam }, signal),
		getNextPageParam: (page) => page.nextCursor ?? undefined,
		staleTime: 15000,
	});
export const resellerOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["reseller"],
		queryFn: ({ signal }) => api.reseller(signal),
		// While the fee is being paid, check again until the payment lands.
		refetchInterval: (query) => (query.state.data?.status === "pending_payment" ? 5000 : false),
	});
export const limitsOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["limits"],
		queryFn: ({ signal }) => api.limits(signal),
		staleTime: 15000,
		refetchInterval: 30000,
	});
export const modelsOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["models"],
		queryFn: ({ signal }) => api.models(signal),
		staleTime: 300000,
	});
export const alertsOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["alerts"],
		queryFn: ({ signal }) => api.alerts(signal),
	});
export const topUpsOptions = (api: ConsoleClient) =>
	infiniteQueryOptions({
		queryKey: ["top-ups"],
		initialPageParam: undefined as string | undefined,
		queryFn: ({ signal, pageParam }) => api.topUps(pageParam, signal),
		getNextPageParam: (page) => page.nextCursor ?? undefined,
		staleTime: 0,
	});
export const profileOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["billing-profile"],
		queryFn: ({ signal }) => api.profile(signal),
	});
export const teamsOptions = (api: ConsoleClient) =>
	queryOptions({
		queryKey: ["teams"],
		queryFn: ({ signal }) => api.teams(signal),
		staleTime: 15000,
	});
export const membersOptions = (api: ConsoleClient, teamId: string) =>
	queryOptions({
		queryKey: ["team-members", teamId],
		queryFn: ({ signal }) => api.members(teamId, signal),
		staleTime: 15000,
	});
export const invitesOptions = (api: ConsoleClient, teamId: string) =>
	queryOptions({
		queryKey: ["team-invites", teamId],
		queryFn: ({ signal }) => api.invites(teamId, signal),
		staleTime: 15000,
	});
