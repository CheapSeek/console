import localFont from "next/font/local";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { Providers } from "@/components/providers";

import "./globals.css";

const overpass = localFont({
	src: "../fonts/overpass.woff2",
	weight: "100 900",
	variable: "--font-overpass",
});
const dmSans = localFont({
	src: "../fonts/dm-sans.woff2",
	weight: "100 1000",
	variable: "--font-dm",
});
const plexMono = localFont({
	src: [
		{ path: "../fonts/ibm-plex-mono.woff2", weight: "400" },
		{ path: "../fonts/ibm-plex-mono-500.woff2", weight: "500" },
	],
	variable: "--font-plex",
	adjustFontFallback: false,
	fallback: ["ui-monospace", "monospace"],
});

export const metadata: Metadata = {
	title: { default: "Console | CheapSeek", template: "%s · Console | CheapSeek" },
	robots: { index: false, follow: false },
	// Only the site address goes with links and requests: no console path in any visit count.
	referrer: "strict-origin",
	icons: { icon: `${process.env.NEXT_PUBLIC_BASE_PATH}/mark.svg` },
};
export const viewport: Viewport = {
	colorScheme: "dark light",
	themeColor: "#0e0d0b",
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html
			lang="en"
			className={`${overpass.variable} ${dmSans.variable} ${plexMono.variable}`}
			suppressHydrationWarning
		>
			<body>
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
