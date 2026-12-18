// Every address comes from the build's environment (next.config.ts), never from this code.
export const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** A page of this console, for real browser navigations. Next.js links add the base themselves. */
export const consolePath = (path = "/") => `${base}${path}`;
/** A page of the public website. Without an origin, the website shares this console's address. */
export const sitePath = (path = "") =>
	`${process.env.NEXT_PUBLIC_SITE_ORIGIN ?? ""}/${path}`;
export const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN as string;
export const apiBase = `${apiOrigin}/v1`;
/** The support inbox, on the API's own domain: the website's rule (apps/web/src/lib/config.ts). */
export const supportEmail = apiOrigin
	? `support@${new URL(apiOrigin).hostname.replace(/^api\./, "")}`
	: "";
/** The public repository of this console's code; empty means only the download below. */
export const sourceUrl = process.env.NEXT_PUBLIC_SOURCE_URL || "";
/** The exact source of this build, packed by scripts/build-site.mjs. */
export const sourceDownload = consolePath("/source/cheapseek-console.tar.gz");
export const clerkKey = process.env.NEXT_PUBLIC_CLERK_KEY || undefined;
