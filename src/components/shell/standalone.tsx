import type { ReactNode } from "react";

import { consolePath } from "@/cheapseek/config";

/** One message on an empty page: signed out, or the console failed to start. */
export function Standalone({
	title,
	text,
	children,
}: {
	title: string;
	text?: string;
	children?: ReactNode;
}) {
	return (
		<main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center">
			<img src={consolePath("/mark.svg")} className="size-11" alt="" />
			<div className="grid gap-2">
				<h1 className="font-display text-3xl font-semibold tracking-tight">
					{title}
				</h1>
				{text && <p className="text-muted-foreground mx-auto max-w-lg text-sm text-pretty">{text}</p>}
			</div>
			{children}
		</main>
	);
}
