"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, User } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import type { Team } from "@/cheapseek/api";
import { meOptions, useAccount, useApi, useOnSale } from "@/cheapseek/context";
import { useConsoleHref } from "@/components/common";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/lib/components/dropdown-menu";
import {
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from "@/lib/components/sidebar";
import { cn } from "@/lib/utils";

import { sections } from "./navigation";

export const roleNames: Record<Team["role"], string> = {
	owner: "Owner",
	admin: "Admin",
	member: "Member",
};

const initials = (name: string) =>
	name
		.split(/\s+/)
		.map((part) => part[0])
		.join("")
		.toUpperCase()
		.slice(0, 2);

function Badge({ team }: { team?: Team }) {
	return (
		<span
			className={cn(
				"flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg font-sans text-xs font-medium",
				team
					? "bg-primary text-primary-foreground"
					: "bg-sidebar-accent text-sidebar-accent-foreground",
			)}
			aria-hidden="true"
		>
			{team ? initials(team.name) : <User className="size-4" />}
		</span>
	);
}

/**
 * Chooses the account the console shows: the personal one or a team. Each has its own keys,
 * balance, usage, activity and top-ups. Shown only to people who belong to a team.
 */
export function AccountSwitcher() {
	const account = useAccount();
	const me = useQuery(meOptions(useApi()));
	const teamPass = useOnSale("teamPass");
	const router = useRouter();
	const pathname = usePathname();
	const toHref = useConsoleHref();
	const { isMobile, setOpenMobile } = useSidebar();
	if (!account.teams.length) return null;
	const current = account.team;
	const name = current?.name ?? me.data?.user.name ?? "Personal account";

	function choose(team: Team | null) {
		if (isMobile) setOpenMobile(false);
		if ((team?.id ?? null) === account.teamId) return;
		account.switchTo(team?.id ?? null);
		// A page the new account doesn't have goes back to the dashboard.
		const page = sections
			.flatMap((section) => section.items)
			.find((item) => item.href === pathname);
		const fits =
			!page?.for ||
			!team ||
			(page.for === "managers" && team.role !== "member");
		if (!fits) router.push(toHref("/"));
	}

	return (
		<SidebarMenu className="px-0 pb-1">
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<SidebarMenuButton
							size="lg"
							aria-label={`Account: ${name}. Switch account`}
							tooltip={name}
							className="data-[state=open]:bg-sidebar-accent border"
						>
							<Badge team={current} />
							<span className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
								<span className="truncate font-medium">{name}</span>
								<span className="text-muted-foreground truncate text-xs">
									{current
										? `Team · ${roleNames[current.role]}`
										: "Personal account"}
								</span>
							</span>
							<ChevronsUpDown className="text-muted-foreground ml-auto size-4 group-data-[collapsible=icon]:hidden" />
						</SidebarMenuButton>
					</DropdownMenuTrigger>
					<DropdownMenuContent
						className="min-w-64 rounded-lg"
						align="start"
						side={isMobile ? "bottom" : "right"}
						sideOffset={4}
					>
						<DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
							Accounts
						</DropdownMenuLabel>
						<DropdownMenuItem onSelect={() => choose(null)} className="gap-2">
							<Badge />
							<span className="flex-1">
								<span className="block">Personal account</span>
								<span className="text-muted-foreground block truncate text-xs">
									{me.data?.user.email}
								</span>
							</span>
							{!account.teamId && <Check className="size-4" aria-label="Current" />}
						</DropdownMenuItem>
						{account.teams.map((team) => (
							<DropdownMenuItem
								key={team.id}
								onSelect={() => choose(team)}
								className="gap-2"
							>
								<Badge team={team} />
								<span className="min-w-0 flex-1">
									<span className="block truncate">{team.name}</span>
									<span className="text-muted-foreground block text-xs">
										{roleNames[team.role]}
									</span>
								</span>
								{team.id === account.teamId && (
									<Check className="size-4" aria-label="Current" />
								)}
							</DropdownMenuItem>
						))}
						{teamPass && <DropdownMenuSeparator />}
						{teamPass && <DropdownMenuItem
							onSelect={() => {
								choose(null);
								router.push(toHref("/team/#create"));
							}}
							className="gap-2"
						>
							<Plus className="text-muted-foreground size-4" />
							Create a team
						</DropdownMenuItem>}
					</DropdownMenuContent>
				</DropdownMenu>
			</SidebarMenuItem>
		</SidebarMenu>
	);
}
