// The SuperPass free allowance, as the console shows it. Two windows, "This 5 hours" and
// "This week". Each bar shows whichever of input, uncached input and output is fullest
// so the bar fills up at the same moment the allowance runs out.
import type { components } from "./api-schema";

export type FreeWindow = components["schemas"]["FreeWindow"];

export type Part = { label: string; used: number; cap: number };

/** The parts of one window that have a cap, in the order the console lists them. */
export function parts(window: FreeWindow): Part[] {
	const all: (Part | null)[] = [
		{ label: "Input", used: window.inputTokens, cap: window.inputCap },
		window.freshInputCap === null
			? null
			: { label: "Uncached input", used: window.freshInputTokens, cap: window.freshInputCap },
		{ label: "Output", used: window.outputTokens, cap: window.outputCap },
	];
	return all.filter((part): part is Part => part !== null);
}

/** How full a part is, from 0 to 100. A cap of 0 counts as full, so nothing is shown as free. */
export const share = ({ used, cap }: Part) =>
	cap > 0 ? Math.min(100, Math.max(0, (used / cap) * 100)) : 100;

/** The fullest part of a window: what its bar shows. */
export function fullest(window: FreeWindow): Part & { share: number } {
	return parts(window)
		.map((part) => ({ ...part, share: share(part) }))
		.reduce((top, part) => (part.share > top.share ? part : top));
}
