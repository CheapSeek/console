"use client";

import dynamic from "next/dynamic";
import {
	createContext,
	useContext,
	useMemo,
	useState,
	type ReactNode,
} from "react";

import type { Key } from "@/cheapseek/api";

const KeyDialog = dynamic(() => import("@/components/api-keys/key-dialog"));
const TopUpDialog = dynamic(() => import("@/components/billing/top-up-dialog"));
const MembershipDialog = dynamic(
	() => import("@/components/billing/membership-dialog"),
);

type Request =
	| { kind: "top-up" }
	| { kind: "key"; editing?: Key }
	| { kind: "membership"; priceId?: string };

const ActionsContext = createContext<(request: Request) => void>(() => {});

/** Opens one of the dialogs every page shares. */
export const useOpen = () => useContext(ActionsContext);

/**
 * The shared dialogs live beside the pages, not inside them, so moving to another page never
 * drops one that is still showing a new key's secret.
 */
export function ActionsProvider({ children }: { children: ReactNode }) {
	const [current, setCurrent] = useState<{
		id: number;
		open: boolean;
		request: Request;
	}>();
	const open = useMemo(
		() => (request: Request) =>
			setCurrent((now) => ({ id: (now?.id ?? 0) + 1, open: true, request })),
		[],
	);
	const shared = {
		open: current?.open ?? false,
		onClose: () => setCurrent((now) => now && { ...now, open: false }),
	};
	return (
		<ActionsContext.Provider value={open}>
			{children}
			{current?.request.kind === "top-up" && (
				<TopUpDialog key={current.id} {...shared} />
			)}
			{current?.request.kind === "key" && (
				<KeyDialog
					key={current.id}
					editing={current.request.editing}
					{...shared}
				/>
			)}
			{current?.request.kind === "membership" && (
				<MembershipDialog
					key={current.id}
					selection={current.request.priceId}
					{...shared}
				/>
			)}
		</ActionsContext.Provider>
	);
}
