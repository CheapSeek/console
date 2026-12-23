"use client";

import {
	AlertCircle,
	Check,
	Copy,
	Info,
	Loader2,
	RotateCw,
	TriangleAlert,
	X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
	useEffect,
	useRef,
	useState,
	type ComponentProps,
	type ReactNode,
} from "react";

import { ConsoleError } from "@/cheapseek/api";
import { sitePath } from "@/cheapseek/config";
import { useSession } from "@/cheapseek/context";
import { paymentsClosed, teamErrors } from "@/cheapseek/errors";
import { dateTime } from "@/cheapseek/format";
import { logoFor } from "@/cheapseek/model-logos";
import { Button } from "@/lib/components/button";
import { Skeleton } from "@/lib/components/skeleton";
import { cn } from "@/lib/utils";

/** Adds the sample state on show to a console address, so moving around keeps it. */
export function useConsoleHref() {
	const { scenario } = useSession();
	return (href: string) => {
		if (!scenario || scenario === "active") return href;
		const [path, query] = href.split("?");
		const params = new URLSearchParams(query);
		params.set("demo", scenario);
		return `${path}?${params}`;
	};
}

export function ConsoleLink({
	href,
	...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
	return <Link href={useConsoleHref()(href)} {...props} />;
}

/** One value kept in the address, so a view can be reloaded or shared. */
export function useAddressValue<Value extends string>(
	name: string,
	fallback: Value,
	allowed?: readonly Value[],
) {
	const params = useSearchParams();
	const pathname = usePathname();
	const router = useRouter();
	const found = params.get(name) as Value | null;
	const value = found && (!allowed || allowed.includes(found)) ? found : fallback;
	const setValue = (next: Value) => {
		const changed = new URLSearchParams(window.location.search);
		if (next === fallback) changed.delete(name);
		else changed.set(name, next);
		router.replace(changed.size ? `${pathname}?${changed}` : pathname, {
			scroll: false,
		});
	};
	return [value, setValue] as const;
}

export function PageHeader({
	title,
	description,
	children,
	wide,
}: {
	title: string;
	description?: ReactNode;
	children?: ReactNode;
	/** What is beside the title needs room, so on a tablet it goes under it. */
	wide?: boolean;
}) {
	return (
		<div
			className={cn(
				"flex flex-col items-start justify-between gap-3",
				wide ? "lg:flex-row lg:items-center" : "md:flex-row md:items-center",
			)}
		>
			<div>
				<h1 className="font-display text-3xl font-semibold tracking-tight">
					{title}
				</h1>
				{description && (
					<p className="text-muted-foreground mt-1 max-w-prose text-sm">
						{description}
					</p>
				)}
			</div>
			{children && (
				<div className="flex flex-wrap items-center gap-2">{children}</div>
			)}
		</div>
	);
}

/** A button that shows it is working and cannot be pressed twice. */
export function BusyButton({
	busy,
	disabled,
	children,
	...props
}: ComponentProps<typeof Button> & { busy: boolean }) {
	return (
		<Button disabled={disabled || busy} aria-busy={busy} {...props}>
			{busy && <Loader2 className="animate-spin" aria-hidden="true" />}
			{children}
		</Button>
	);
}

/** Two to four choices in one row, such as Day or Week. */
export function Segmented<Value extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: Value;
	options: readonly { value: Value; label: string }[];
	onChange: (value: Value) => void;
}) {
	return (
		<div
			role="group"
			aria-label={label}
			className="border-border/60 bg-muted/40 inline-flex items-center rounded-lg border p-0.5"
		>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={value === option.value}
					onClick={() => onChange(option.value)}
					className={cn(
						"cursor-pointer rounded-md px-3 py-1 max-[23rem]:px-2 font-sans text-xs font-medium transition-colors max-md:py-2",
						value === option.value
							? "bg-foreground text-background"
							: "text-muted-foreground hover:text-foreground",
					)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

export function useCopy() {
	const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	async function copy(text: string) {
		clearTimeout(timer.current);
		try {
			await navigator.clipboard.writeText(text);
			setState("copied");
			timer.current = setTimeout(() => setState("idle"), 2000);
		} catch {
			setState("failed");
		}
	}
	return { state, copy, reset: () => setState("idle") };
}

export function CopyButton({
	value,
	label,
	className,
}: {
	value: string;
	label: string;
	className?: string;
}) {
	const { state, copy } = useCopy();
	return (
		<button
			type="button"
			aria-label={state === "failed" ? `Couldn’t copy. ${label}` : label}
			title={state === "failed" ? "Couldn’t copy" : label}
			onClick={() => void copy(value)}
			className={cn(
				"text-muted-foreground hover:text-foreground inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm transition-colors",
				className,
				state === "failed" && "text-destructive w-auto gap-1 px-1.5 max-md:w-auto",
			)}
		>
			{state === "copied" ? (
				<Check className="text-positive size-3.5" />
			) : state === "failed" ? (
				<X className="size-3.5" />
			) : (
				<Copy className="size-3.5" />
			)}
			<span
				role="status"
				className={state === "failed" ? "font-sans text-xs whitespace-nowrap" : "sr-only"}
			>
				{state === "copied" ? "Copied" : state === "failed" ? "Couldn’t copy" : ""}
			</span>
		</button>
	);
}

/** The maker's mark in one ink, as on the website. */
export function ModelMark({ id, className }: { id: string; className?: string }) {
	const mark = logoFor(id);
	return (
		mark && (
			<svg
				aria-hidden="true"
				viewBox={mark.viewBox}
				className={cn("size-4 shrink-0", className)}
			>
				<path fill="currentColor" fillRule="evenodd" d={mark.d} />
			</svg>
		)
	);
}

function describe(error: unknown) {
	const problem = error instanceof ConsoleError ? error : undefined;
	const wait = problem?.retryAfter;
	let message =
		problem?.message ??
		"Couldn’t reach the console service. Check your connection and try again.";
	if (problem?.status === 429)
		message = wait
			? "That’s a lot of tries in a short time."
			: "That’s a lot of tries in a short time. Try again shortly.";
	if (problem && paymentsClosed.has(problem.code))
		message = "Payments aren’t available right now. Nothing was charged. Try again later.";
	if (problem && teamErrors[problem.code]) message = teamErrors[problem.code]!;
	if (problem?.code === "account_suspended")
		message = "This account is read-only. Contact support for help.";
	// Only a limit's wait is worth showing: an outage names one second just to be polite.
	if (problem?.status !== 429 || !wait) return { problem, message };
	if (/^\d+$/.test(wait)) {
		const minutes = Math.ceil(Number(wait) / 60);
		message +=
			Number(wait) < 60
				? ` Try again in ${wait} ${wait === "1" ? "second" : "seconds"}.`
				: ` Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
	} else if (Number.isFinite(Date.parse(wait)))
		message += ` Try again after ${dateTime(wait)} UTC.`;
	return { problem, message };
}

/** A failed load: what happened, the request ID to quote, and the way forward. */
export function ErrorState({
	title = "Couldn’t load this",
	error,
	retry,
	className,
}: {
	title?: string;
	error: unknown;
	retry?: () => void;
	className?: string;
}) {
	const { problem, message } = describe(error);
	const signedOut = problem?.status === 401;
	return (
		<div
			role="alert"
			className={cn(
				"flex flex-col items-center justify-center gap-3 px-4 py-10 text-center",
				className,
			)}
		>
			<AlertCircle className="text-destructive size-6" aria-hidden="true" />
			<div className="space-y-1">
				<p className="font-medium">{signedOut ? "Your session ended" : title}</p>
				<p className="text-muted-foreground max-w-prose text-sm">{message}</p>
				{problem?.requestId && (
					<p className="text-muted-foreground text-xs">
						Request ID {problem.requestId}
					</p>
				)}
			</div>
			{signedOut ? (
				<Button asChild size="sm">
					<a href={sitePath("sign-in/")}>Sign in</a>
				</Button>
			) : (
				retry && (
					<Button size="sm" variant="outline" onClick={retry}>
						<RotateCw />
						Try again
					</Button>
				)
			)}
		</div>
	);
}

const notices = {
	info: { icon: Info, box: "bg-muted/40", ink: "text-muted-foreground" },
	good: { icon: Check, box: "border-positive/40 bg-positive/5", ink: "text-positive" },
	warning: {
		icon: TriangleAlert,
		box: "border-warning/40 bg-warning/5",
		ink: "text-warning",
	},
	error: {
		icon: AlertCircle,
		box: "border-destructive/40 bg-destructive/5",
		ink: "text-destructive",
	},
} as const;

export function Notice({
	tone = "info",
	title,
	action,
	children,
}: {
	tone?: keyof typeof notices;
	title?: ReactNode;
	action?: ReactNode;
	children?: ReactNode;
}) {
	const { icon: Icon, box, ink } = notices[tone];
	return (
		<div
			role={tone === "error" ? "alert" : "status"}
			className={cn("flex flex-wrap items-start gap-3 rounded-lg border p-4", box)}
		>
			<Icon className={cn("mt-0.5 size-5 shrink-0", ink)} aria-hidden="true" />
			<div className="min-w-0 flex-[1_1_14rem] space-y-1">
				{title && <p className="text-sm font-medium">{title}</p>}
				{children && (
					<div className="text-muted-foreground text-sm">{children}</div>
				)}
			</div>
			{action && <div className="flex gap-2">{action}</div>}
		</div>
	);
}

/** A failed change, shown beside the button that caused it. */
export function FormError({ error }: { error: unknown }) {
	const { problem, message } = describe(error);
	return (
		<Notice tone="error">
			{message}
			{problem?.requestId && (
				<span className="block text-xs">Request ID {problem.requestId}</span>
			)}
		</Notice>
	);
}

export function EmptyState({
	title,
	children,
	action,
	className,
}: {
	title: string;
	children?: ReactNode;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-col items-center justify-center gap-3 px-4 py-12 text-center",
				className,
			)}
		>
			<div className="space-y-1">
				<p className="font-medium">{title}</p>
				{children && (
					<p className="text-muted-foreground max-w-prose text-sm">{children}</p>
				)}
			</div>
			{action}
		</div>
	);
}

export function Loading({
	label,
	rows = 3,
	className,
}: {
	label: string;
	rows?: number;
	className?: string;
}) {
	return (
		<div role="status" className={cn("space-y-3", className)}>
			<span className="sr-only">{label}</span>
			{Array.from({ length: rows }, (_, index) => (
				<Skeleton key={index} className={index % 3 === 2 ? "h-8 w-4/5" : "h-8"} />
			))}
		</div>
	);
}

export function LoadMore({
	pending,
	error,
	onClick,
}: {
	pending: boolean;
	error?: unknown;
	onClick: () => void;
}) {
	return (
		<div className="grid justify-items-center gap-3 pt-2">
			{!!error && <FormError error={error} />}
			<BusyButton variant="outline" busy={pending} onClick={onClick}>
				{error ? "Try again" : "Load more"}
			</BusyButton>
		</div>
	);
}

/** Label and value rows. */
export function Facts({
	rows,
	className,
}: {
	rows: (readonly [label: ReactNode, value: ReactNode] | false | null | undefined)[];
	className?: string;
}) {
	return (
		<dl className={cn("space-y-2 text-sm", className)}>
			{rows.map(
				(row, index) =>
					row && (
						<div key={index} className="flex items-baseline justify-between gap-4">
							<dt className="text-muted-foreground">{row[0]}</dt>
							<dd className="min-w-0 text-right tabular-nums [overflow-wrap:anywhere]">
								{row[1]}
							</dd>
						</div>
					),
			)}
		</dl>
	);
}
