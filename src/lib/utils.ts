import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/** Formats a context size into a short string, e.g. "128k" or "1M". */
export function formatContextSize(contextSize?: number): string {
	if (!contextSize) {
		return "—";
	}
	if (contextSize >= 1000000) {
		return `${Math.round(contextSize / 100000) / 10}M`;
	}
	return contextSize >= 1000
		? `${Math.round(contextSize / 1000)}k`
		: contextSize.toString();
}
