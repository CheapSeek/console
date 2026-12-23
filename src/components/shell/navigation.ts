import {
	Activity,
	BarChart3,
	BotMessageSquare,
	Bug,
	ChartPie,
	Code,
	CreditCard,
	FileText,
	Gauge,
	Key,
	LayoutDashboard,
	Percent,
	Receipt,
	Settings,
	Store,
	Terminal,
	Users,
	type LucideIcon,
} from "lucide-react";

import { consolePath, sitePath, sourceDownload, sourceUrl } from "@/cheapseek/config";

export interface NavItem {
	href: string;
	label: string;
	icon: LucideIcon;
	/** A page of the public website. */
	external?: boolean;
	/** Adds the page it is opened from to the address: the path only, never the query. */
	addsPage?: boolean;
	/** A file to download, such as this console’s source code. */
	download?: boolean;
	/** Shown with sample data only, until the Console API can fill the page. */
	sampleOnly?: boolean;
	/** personal: the personal account only. managers: also a team owner or admin. */
	for?: "personal" | "managers";
}

/** The address to open, from the page at `pathname` (without the console's base). */
export const addressOf = (item: NavItem, pathname: string) =>
	item.addsPage ? `${item.href}=${consolePath(pathname)}` : item.href;

export const home: NavItem = {
	href: "/",
	label: "Dashboard",
	icon: LayoutDashboard,
};

/** The sidebar, in order: each title with its pages, all at one level. */
export const sections: readonly { title: string; items: readonly NavItem[] }[] = [
	{
		title: "Inference",
		items: [
			{ href: "/models/", label: "Models", icon: BotMessageSquare },
			{ href: "/keys/", label: "API Keys", icon: Key },
			{ href: "/activity/", label: "Activity", icon: Activity },
			{ href: "/usage/", label: "Usage & Metrics", icon: BarChart3 },
			{
				href: "/analytics/",
				label: "Analytics",
				icon: ChartPie,
				sampleOnly: true,
			},
			{ href: "/limits/", label: "Limits", icon: Gauge, for: "personal" },
		],
	},
	{
		title: "Account",
		items: [
			{ href: "/team/", label: "Team", icon: Users },
			{ href: "/billing/", label: "Billing", icon: CreditCard },
			{
				href: "/transactions/",
				label: "Transactions",
				icon: Receipt,
				for: "managers",
			},
			{ href: "/reseller/", label: "Reseller", icon: Store, for: "personal" },
			{ href: "/settings/", label: "Preferences", icon: Settings },
		],
	},
	{
		title: "Resources",
		items: [
			{
				href: sitePath("docs/"),
				label: "Documentation",
				icon: FileText,
				external: true,
			},
			{
				href: sitePath("contact/#problem"),
				label: "Report a problem",
				icon: Bug,
				external: true,
				addsPage: true,
			},
			{
				href: sitePath("agents/"),
				label: "Connect an agent",
				icon: Terminal,
				external: true,
			},
			{
				href: sitePath("pricing/"),
				label: "Pricing",
				icon: Percent,
				external: true,
			},
			// LLM Gateway’s dashboard is AGPLv3: everyone who uses this console can get its source, from
			// the public repository or, without one, the exact copy packed with each build of the site.
			sourceUrl
				? { href: sourceUrl, label: "Source code", icon: Code, external: true }
				: { href: sourceDownload, label: "Source code", icon: Code, download: true },
		],
	},
];
