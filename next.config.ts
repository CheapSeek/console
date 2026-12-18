import type { NextConfig } from "next";

/** Static files only: the build writes plain HTML, CSS and JavaScript to `out/`. */
const config: NextConfig = {
	output: "export",
	trailingSlash: true,
	basePath: process.env.CONSOLE_BASE_PATH || undefined,
	env: {
		NEXT_PUBLIC_BASE_PATH: process.env.CONSOLE_BASE_PATH ?? "",
		NEXT_PUBLIC_SITE_ORIGIN: process.env.SITE_ORIGIN ?? "",
		NEXT_PUBLIC_API_ORIGIN: process.env.API_ORIGIN ?? "",
		NEXT_PUBLIC_CLERK_KEY: process.env.PUBLIC_CLERK_PUBLISHABLE_KEY ?? "",
		NEXT_PUBLIC_SOURCE_URL: process.env.CONSOLE_SOURCE_URL ?? "",
	},
	turbopack: { root: import.meta.dirname },
	devIndicators: false,
	poweredByHeader: false,
};
export default config;
