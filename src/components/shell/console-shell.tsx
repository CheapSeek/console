"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { useSession } from "@/cheapseek/context";
import { scenarioLabels, scenarios } from "@/cheapseek/scenarios";
import { Button } from "@/lib/components/button";
import { Separator } from "@/lib/components/separator";
import { SidebarProvider, SidebarTrigger } from "@/lib/components/sidebar";

import { ActionsProvider } from "./actions";
import { ModelSearch } from "./model-search";
import { Brand, ConsoleSidebar } from "./sidebar";

/** Only with sample data: switches between the example accounts. */
function SampleSwitch() {
	const { scenario } = useSession();
	// The key is inlined at build time, so a build with sign-in has no switch in it at all.
	if (process.env.NEXT_PUBLIC_CLERK_KEY || !scenario) return null;
	return (
		<label className="hidden items-center gap-2 text-sm md:flex" title="Sample data">
			<span className="text-muted-foreground">Show</span>
			<select
				value={scenario}
				onChange={(event) => {
					const params = new URLSearchParams(location.search);
					params.set("demo", event.target.value);
					location.search = params.toString();
				}}
				className="border-input bg-background h-8 cursor-pointer rounded-md border px-2"
			>
				{scenarios.map((state) => (
					<option key={state} value={state}>
						{scenarioLabels[state]}
					</option>
				))}
			</select>
		</label>
	);
}

export function ConsoleShell({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const main = useRef<HTMLElement>(null);
	const previous = useRef(pathname);
	// Moves focus to the new page, so keyboard and screen reader users start at its top.
	useEffect(() => {
		if (previous.current === pathname) return;
		previous.current = pathname;
		main.current?.focus({ preventScroll: true });
	}, [pathname]);

	return (
		<SidebarProvider>
			<ActionsProvider>
				<a
					href="#console-content"
					onClick={(event) => {
						event.preventDefault();
						main.current?.focus();
					}}
					className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
				>
					Skip to content
				</a>
				<ConsoleSidebar />
				<div className="flex min-w-0 flex-1 flex-col">
					<header className="bg-page sticky top-0 z-40 flex h-14 shrink-0 items-center gap-2 border-b px-4 sm:px-6 md:h-[calc(4rem/var(--page-scale))]">
						<SidebarTrigger className="max-md:size-10" />
						<Separator
							orientation="vertical"
							className="mr-2 hidden !h-4 md:block"
						/>
						<div className="md:hidden">
							<Brand />
						</div>
						<div className="ml-auto flex items-center gap-1 sm:gap-2">
							<SampleSwitch />
							<div className="hidden w-56 sm:block">
								<ModelSearch />
							</div>
						</div>
					</header>
					<main
						ref={main}
						id="console-content"
						tabIndex={-1}
						className="mx-auto w-full max-w-[100rem] flex-1 !outline-none"
					>
						{children}
					</main>
				</div>
			</ActionsProvider>
		</SidebarProvider>
	);
}
