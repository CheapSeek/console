"use client";

import { Check, Copy } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";

import { apiBase, apiOrigin, sitePath } from "@/cheapseek/config";
import { CopyButton, useCopy } from "@/components/common";
import { QuickStart } from "@/components/dashboard/quick-start";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";

const link = "text-foreground underline underline-offset-4";

/** An address or header with its copy button. */
export function CopyValue({ label, value }: { label: string; value: string }) {
	return (
		<span className="bg-muted/40 flex min-w-0 items-center gap-1 rounded-md border py-1 pl-3 pr-1">
			<code className="min-w-0 flex-1 text-xs [overflow-wrap:anywhere]">{value}</code>
			<CopyButton
				value={value}
				label={`Copy ${label}`}
				className="size-7 max-md:size-10"
			/>
		</span>
	);
}

const addresses: { label: string; value: string; note: ReactNode }[] = [
	{
		label: "Base URL",
		value: apiBase,
		note: "For OpenAI libraries and most tools",
	},
	{
		label: "Anthropic format",
		value: apiOrigin,
		note: "Claude Code adds /v1 itself. If your tool doesn’t, add it.",
	},
	{
		label: "Sign-in header",
		value: "Authorization: Bearer $CHEAPSEEK_API_KEY",
		note: (
			<>
				Or send the key as <code>x-api-key</code>
			</>
		),
	},
	{
		label: "Models",
		value: `${apiBase}/models`,
		note: "Lists the models your key can use",
	},
];

/** The website shares this console's address, which only the browser knows. */
const useSiteOrigin = () =>
	useSyncExternalStore(
		() => () => {},
		() => location.origin,
		() => "",
	);

/** The website's own setup file: the agent finds its steps there, so none are repeated here. */
function AgentSetup() {
	const origin = useSiteOrigin();
	const { state, copy } = useCopy();
	const file = sitePath("connect.md");
	const prompt = `Read ${origin ? new URL(file, origin).href : file} and connect this agent to CheapSeek.`;
	return (
		<section className="space-y-3 border-t pt-6">
			<div>
				<h3 className="text-sm font-medium">Use It in a Coding Agent</h3>
				<p className="text-muted-foreground mt-1 max-w-prose text-sm">
					Paste this into your agent. It reads our setup file and shows you each
					change before making it. Never paste your key into the chat.
				</p>
			</div>
			<p className="bg-muted/40 rounded-md border p-4 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
				{prompt}
			</p>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button variant="outline" size="sm" onClick={() => void copy(prompt)}>
					{state === "copied" ? <Check /> : <Copy />}
					<span aria-live="polite">
						{state === "copied"
							? "Copied"
							: state === "failed"
								? "Select and copy it yourself"
								: "Copy prompt"}
					</span>
				</Button>
				<a
					href={sitePath("agents/")}
					target="_blank"
					rel="noopener noreferrer"
					className={`${link} text-sm`}
				>
					Setup for each agent
				</a>
			</div>
		</section>
	);
}

/** Everything an app needs besides the key itself. */
export function ConnectCard() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Connect</CardTitle>
				<CardDescription>
					The same addresses work with every key and every model
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				<dl className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
					{addresses.map(({ label, value, note }) => (
						<div key={label} className="min-w-0 space-y-1.5">
							<dt className="text-sm font-medium">{label}</dt>
							<dd className="space-y-1.5">
								<CopyValue label={label} value={value} />
								<p className="text-muted-foreground text-xs">{note}</p>
							</dd>
						</div>
					))}
				</dl>
				<section className="space-y-3 border-t pt-6">
					<h3 className="text-sm font-medium">Sample Request</h3>
					<QuickStart />
				</section>
				<AgentSetup />
			</CardContent>
		</Card>
	);
}
