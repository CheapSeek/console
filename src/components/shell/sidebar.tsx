"use client";

import { useQuery } from "@tanstack/react-query";
import {
	ChevronUp,
	CreditCard,
	ExternalLink,
	Search,
	Shield,
	UserIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { consolePath } from "@/cheapseek/config";
import {
	balanceOptions,
	meOptions,
	useAccount,
	useApi,
	useOnSale,
	useSession,
} from "@/cheapseek/context";
import { dollars } from "@/cheapseek/format";
import { ConsoleLink, useConsoleHref } from "@/components/common";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/lib/components/dropdown-menu";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInput,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarRail,
	useSidebar,
} from "@/lib/components/sidebar";

import { AccountSwitcher } from "./account-switcher";
import { useOpen } from "./actions";
import { addressOf, home, sections, type NavItem } from "./navigation";

/** The logo: the mark with the lowercase wordmark and its orange dot. */
export function Brand() {
	return (
		<ConsoleLink
			href="/"
			aria-label="CheapSeek console"
			className="flex h-12 items-center gap-2.5 rounded-md px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
		>
			<img src={consolePath("/mark.svg")} className="size-6.5" alt="" />
			<span className="font-display text-xl font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
				cheap<span className="text-muted-foreground">seek</span>
				<span className="text-primary">.</span>
			</span>
		</ConsoleLink>
	);
}

function NavRow({
	item,
	onNavigate,
	children,
}: {
	item: NavItem;
	onNavigate: () => void;
	children?: ReactNode;
}) {
	const pathname = usePathname();
	const isActive = pathname === item.href;
	const content = (
		<>
			<item.icon />
			<span className="truncate">{item.label}</span>
			{children}
			{item.external && (
				<ExternalLink className="text-muted-foreground ml-auto !size-3 group-data-[collapsible=icon]:hidden" />
			)}
		</>
	);
	return (
		<SidebarMenuItem>
			<SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
				{item.download ? (
					<a href={item.href} download onClick={onNavigate}>
						{content}
					</a>
				) : item.external ? (
					<a
						href={addressOf(item, pathname)}
						target="_blank"
						rel="noopener noreferrer"
						onClick={onNavigate}
					>
						{content}
					</a>
				) : (
					<ConsoleLink
						href={item.href}
						onClick={onNavigate}
						aria-current={isActive ? "page" : undefined}
					>
						{content}
					</ConsoleLink>
				)}
			</SidebarMenuButton>
		</SidebarMenuItem>
	);
}

function Group({ label, children }: { label?: string; children: ReactNode }) {
	return (
		<SidebarGroup className="py-1">
			{label && (
				<SidebarGroupLabel className="text-muted-foreground px-2 font-sans text-xs font-medium">
					{label}
				</SidebarGroupLabel>
			)}
			<SidebarGroupContent>
				<SidebarMenu>{children}</SidebarMenu>
			</SidebarGroupContent>
		</SidebarGroup>
	);
}

function BalanceButton() {
	const balance = useQuery(balanceOptions(useApi()));
	const { teamId, manages } = useAccount();
	const onSale = useOnSale("topUp");
	const open = useOpen();
	const { isMobile, setOpenMobile } = useSidebar();
	return (
		<div className="px-2 py-1.5 group-data-[collapsible=icon]:hidden">
			<button
				type="button"
				onClick={() => {
					if (isMobile) setOpenMobile(false);
					open({ kind: "top-up" });
				}}
				disabled={!manages || !onSale}
				className="enabled:hover:bg-sidebar-accent flex w-full items-center enabled:cursor-pointer justify-between rounded-md p-2 text-left transition-colors"
			>
				<span className="flex items-center gap-2">
					<CreditCard className="text-muted-foreground size-4" />
					<span className="flex flex-col">
						<span className="text-sm font-medium">
							{teamId ? "Team balance" : "Balance"}
						</span>
						<span className="text-muted-foreground text-xs tabular-nums">
							{balance.data ? dollars(balance.data.availableMicroUsd) : "—"}
						</span>
					</span>
				</span>
				{manages && onSale && <span className="font-sans text-xs">Top up</span>}
			</button>
		</div>
	);
}

const userLinks = [
	{ href: "/settings/", label: "Account", icon: UserIcon },
	{ href: "/billing/", label: "Billing", icon: CreditCard },
] as const;

function UserMenu({ onNavigate }: { onNavigate: () => void }) {
	const me = useQuery(meOptions(useApi()));
	const session = useSession();
	const { isMobile } = useSidebar();
	// The phone sidebar holds the focus and the taps until it has slid away.
	function manage() {
		if (!isMobile) return session.manage();
		onNavigate();
		setTimeout(session.manage, 400);
	}
	const user = me.data?.user;
	const name = user?.name || user?.email || "Account";
	const initials = name
		.split(/\s+/)
		.map((part) => part[0])
		.join("")
		.toUpperCase()
		.slice(0, 2);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<SidebarMenuButton
					size="lg"
					aria-label="Account menu"
					className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
				>
					<span className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg font-sans text-xs font-medium">
						{initials}
					</span>
					<span className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
						<span className="truncate font-medium">{name}</span>
						<span className="text-muted-foreground truncate text-xs">
							{user?.email}
						</span>
					</span>
					<ChevronUp className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
				</SidebarMenuButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				className="full-size min-w-56 rounded-lg"
				side="top"
				align="end"
				sideOffset={4}
			>
				{userLinks.map((item) => (
					<DropdownMenuItem key={item.href} asChild>
						<ConsoleLink href={item.href} onClick={onNavigate}>
							<item.icon className="mr-2 size-4" />
							{item.label}
						</ConsoleLink>
					</DropdownMenuItem>
				))}
				<DropdownMenuItem onSelect={manage}>
					<Shield className="mr-2 size-4" />
					Sign-in and security
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem onSelect={session.signOut}>Log out</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

const typing = (target: EventTarget | null) =>
	target instanceof HTMLElement &&
	(["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
		target.isContentEditable);

export function ConsoleSidebar() {
	const { isMobile, setOpenMobile, open, setOpen } = useSidebar();
	const { scenario } = useSession();
	const account = useAccount();
	const router = useRouter();
	const toHref = useConsoleHref();
	const pathname = usePathname();
	const [query, setQuery] = useState("");
	const search = useRef<HTMLInputElement>(null);

	const shown = sections.map(({ title, items }) => ({
		title,
		items: items.filter(
			(item) =>
				(scenario || !item.sampleOnly) &&
				(!item.for ||
					!account.teamId ||
					(item.for === "managers" && account.manages)),
		),
	}));
	const asked = query.trim().toLowerCase();
	const matches = asked
		? [
				{ ...home, section: "" },
				...shown.flatMap(({ title, items }) =>
					items.map((item) => ({ ...item, section: title })),
				),
			].filter((link) =>
				`${link.label} ${link.section}`.toLowerCase().includes(asked),
			)
		: [];
	const leave = () => {
		setQuery("");
		if (isMobile) setOpenMobile(false);
	};

	// "/" focuses the search from anywhere, unless something is being typed.
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (
				event.key !== "/" ||
				event.metaKey ||
				event.ctrlKey ||
				event.altKey ||
				isMobile ||
				typing(event.target) ||
				document.querySelector("[role=dialog], [role=alertdialog]")
			)
				return;
			event.preventDefault();
			if (!open) setOpen(true);
			requestAnimationFrame(() => search.current?.focus());
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [isMobile, open, setOpen]);

	return (
		<Sidebar variant="sidebar" collapsible="icon">
			<SidebarHeader>
				<Brand />
				<AccountSwitcher />
				<div className="relative px-2 pb-1 group-data-[collapsible=icon]:hidden">
					<Search className="text-muted-foreground pointer-events-none absolute left-4 top-2 size-4" />
					<SidebarInput
						ref={search}
						placeholder="Search links"
						aria-label="Search sidebar links"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Escape") setQuery("");
							const [first] = matches;
							if (event.key !== "Enter" || !first) return;
							event.preventDefault();
							if (first.external)
								window.open(
									addressOf(first, pathname),
									"_blank",
									"noopener,noreferrer",
								);
							else router.push(toHref(first.href));
							leave();
							search.current?.blur();
						}}
						className="pl-8 pr-8"
					/>
					{!query && (
						<kbd className="border-border bg-muted text-muted-foreground pointer-events-none absolute right-4 top-1.5 hidden rounded border px-1.5 font-mono text-xs md:block">
							/
						</kbd>
					)}
				</div>
			</SidebarHeader>
			<SidebarContent>
				{asked ? (
					<Group label="Search results">
						{matches.length ? (
							matches.map((link) => (
								<NavRow
									key={link.href}
									item={link}
									onNavigate={leave}
								>
									<span className="text-muted-foreground ml-auto text-xs">
										{link.section}
									</span>
								</NavRow>
							))
						) : (
							<p className="text-muted-foreground px-2 py-1.5 text-sm">
								No links match your search.
							</p>
						)}
					</Group>
				) : (
					<nav aria-label="Console">
						<Group>
							<NavRow item={home} onNavigate={leave} />
						</Group>
						{shown.map(({ title, items }) => (
							<Group key={title} label={title}>
								{items.map((item) => (
									<NavRow key={item.href} item={item} onNavigate={leave} />
								))}
							</Group>
						))}
					</nav>
				)}
			</SidebarContent>
			<SidebarFooter>
				<BalanceButton />
				<SidebarMenu>
					<SidebarMenuItem>
						<UserMenu onNavigate={leave} />
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarFooter>
			<SidebarRail />
		</Sidebar>
	);
}
