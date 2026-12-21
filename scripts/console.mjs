// One entry for dev, build and start. Prepares the prices file, turns Next.js telemetry off,
// and serves the finished build on this computer only.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// Inside CheapSeek's repository the shared prices and addresses are two folders up. The public
// copy of this console carries them in shared/ instead (see packSource).
const repo = existsSync(join(root, "shared", "packages")) ? join(root, "shared") : join(root, "..", "..");
const port = Number(process.env.PORT ?? 3400);
const command = process.argv[2];

/** Copies the shared prices without their internal notes (`$comment`, and `...Status` remarks). */
function preparePlans() {
	const plans = JSON.parse(readFileSync(join(repo, "packages/contracts/plans.json"), "utf8"));
	const folder = join(root, "src/cheapseek/generated");
	mkdirSync(folder, { recursive: true });
	writeFileSync(
		join(folder, "plans.json"),
		JSON.stringify(
			plans,
			// The fee rules name payment providers, and the API quotes every fee anyway.
			(key, value) => (key === "$comment" || key === "paymentFees" || (/.Status$/.test(key) && typeof value === "string") ? undefined : value),
			"\t",
		),
	);
}

function next(...args) {
	const site = JSON.parse(readFileSync(join(repo, "apps/web/site.config.json"), "utf8"));
	// Same rule as the website (apps/web/astro.config.mjs): the live sign-in key only on the
	// production build of main. Without a key the console runs on sample data.
	const clerkKey =
		process.env.PUBLIC_CLERK_PUBLISHABLE_KEY ||
		(process.env.CF_PAGES_BRANCH === "main" ? site.clerkPublishableKey : "") ||
		"";
	// Never put sample data online: the live site without a sign-in key is a mistake, not a preview.
	if (process.env.CF_PAGES_BRANCH === "main" && !clerkKey)
		throw Error("The production build needs the sign-in key (clerkPublishableKey in site.config.json).");
	const bin = createRequire(import.meta.url).resolve("next/dist/bin/next");
	const { status } = spawnSync(process.execPath, [bin, ...args], {
		cwd: root,
		stdio: "inherit",
		env: {
			API_ORIGIN: site.apiOrigin,
			// The public repository of this console's code (AGPLv3), created 2026-12-18.
			CONSOLE_SOURCE_URL: "https://github.com/CheapSeek/console",
			...process.env,
			PUBLIC_CLERK_PUBLISHABLE_KEY: clerkKey,
			NEXT_TELEMETRY_DISABLED: "1",
		},
	});
	process.exitCode = status ?? 1;
}

/**
 * The app asks for `__next.keys.__PAGE__.txt`. A build on Windows writes `__next.keys/__PAGE__.txt`
 * instead, so preloading a page would fail. Elsewhere there is nothing to rename.
 */
function flattenPreloads(folder) {
	for (const entry of readdirSync(folder, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const path = join(folder, entry.name);
		flattenPreloads(path);
		if (!entry.name.startsWith("__next.")) continue;
		for (const name of readdirSync(path)) renameSync(join(path, name), `${path}.${name}`);
		rmSync(path, { recursive: true });
	}
}

const types = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".svg": "image/svg+xml",
	".woff2": "font/woff2",
	".json": "application/json",
	".txt": "text/plain; charset=utf-8",
};

function start() {
	const out = join(root, "out");
	if (!existsSync(join(out, "index.html"))) {
		console.error("Build the console first: pnpm build");
		process.exit(1);
	}
	const address = `http://localhost:${port}/`;
	const show = () =>
		spawn("cmd", ["/c", "start", "", address], { stdio: "ignore" }).on("error", () => {});
	createServer((request, response) => {
		const { pathname, search } = new URL(request.url ?? "/", "http://localhost");
		let file;
		try {
			file = normalize(join(out, decodeURIComponent(pathname)));
		} catch {
			file = out;
		}
		let status = 200;
		if (file !== out && !file.startsWith(out + sep)) file = join(out, "404.html");
		if (existsSync(file) && statSync(file).isDirectory()) {
			if (!pathname.endsWith("/")) {
				response.writeHead(308, { Location: pathname + "/" + search }).end();
				return;
			}
			file = join(file, "index.html");
		}
		if (!existsSync(file)) {
			status = 404;
			file = join(out, "404.html");
		}
		response.writeHead(status, {
			"Content-Type": types[extname(file)] ?? "application/octet-stream",
			"Cache-Control": "no-cache",
		});
		createReadStream(file).pipe(response);
		// Only this computer can reach it.
	})
		.on("error", (error) => {
			// Already running, so showing it is enough.
			if (error.code === "EADDRINUSE" && process.argv.includes("--open")) return show();
			throw error;
		})
		.listen(port, "127.0.0.1", () => {
			console.log(`Console: ${address}  (keep this window open)`);
			if (process.argv.includes("--open")) show();
		});
}

/**
 * The console's complete source, for everyone who uses it (AGPL sections 5d and 13): every committed file of this folder, plus what the build reads from the rest of
 * CheapSeek's repository (the prices without internal notes, the public addresses) in shared/.
 * No git history, so no author details. The copy builds on its own.
 */
function stageSource(top) {
	const files = execFileSync("git", ["ls-files", "-z", "."], { cwd: root, encoding: "utf8" })
		.split("\0")
		.filter(Boolean);
	for (const file of files) {
		mkdirSync(dirname(join(top, file)), { recursive: true });
		copyFileSync(join(root, file), join(top, file));
	}
	mkdirSync(join(top, "shared/packages/contracts"), { recursive: true });
	mkdirSync(join(top, "shared/apps/web"), { recursive: true });
	copyFileSync(join(root, "src/cheapseek/generated/plans.json"), join(top, "shared/packages/contracts/plans.json"));
	// Only the address: our own sign-in key is of no use to anyone else's copy.
	const { apiOrigin } = JSON.parse(readFileSync(join(repo, "apps/web/site.config.json"), "utf8"));
	writeFileSync(join(top, "shared/apps/web/site.config.json"), JSON.stringify({ apiOrigin }, null, 2) + "\n");
	writeFileSync(
		join(top, "shared/README.md"),
		"Files the build reads from the rest of CheapSeek's repository: the prices (internal notes removed) and the public addresses. `scripts/console.mjs` uses them when this folder is present.\n",
	);
}

/** Usage: node scripts/console.mjs source <output.tar.gz> */
function packSource(output) {
	const stage = join(root, ".source");
	rmSync(stage, { recursive: true, force: true });
	stageSource(join(stage, "cheapseek-console"));
	// A relative archive name: GNU tar reads "C:" in a Windows path as a remote host.
	execFileSync("tar", ["-czf", "source.tar.gz", "cheapseek-console"], { cwd: stage, stdio: "inherit" });
	mkdirSync(dirname(output), { recursive: true });
	copyFileSync(join(stage, "source.tar.gz"), output);
	rmSync(stage, { recursive: true, force: true });
}

/**
 * Builds or updates the local folder of the public repository (cheapseek/console): the same files
 * as the download, one new commit per deploy by a neutral author, and a tag. It never pushes.
 * Usage: node scripts/console.mjs public <folder> [tag]
 */
function exportPublic(folder, tag) {
	if (!folder) throw Error("Usage: node scripts/console.mjs public <folder> [tag]");
	mkdirSync(folder, { recursive: true });
	const author = { name: process.env.CONSOLE_AUTHOR_NAME ?? "CheapSeek", email: process.env.CONSOLE_AUTHOR_EMAIL ?? "noreply@cheapseek.ai" };
	const env = {
		...process.env,
		GIT_AUTHOR_NAME: author.name,
		GIT_AUTHOR_EMAIL: author.email,
		GIT_COMMITTER_NAME: author.name,
		GIT_COMMITTER_EMAIL: author.email,
		// UTC, so the public history shows no local time zone.
		GIT_AUTHOR_DATE: `${Math.floor(Date.now() / 1000)} +0000`,
		GIT_COMMITTER_DATE: `${Math.floor(Date.now() / 1000)} +0000`,
	};
	const git = (...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd: folder, env, encoding: "utf8" });
	if (!existsSync(join(folder, ".git"))) git("init", "-q", "-b", "main");
	git("config", "user.name", author.name);
	git("config", "user.email", author.email);
	for (const entry of readdirSync(folder)) if (entry !== ".git") rmSync(join(folder, entry), { recursive: true, force: true });
	stageSource(folder);
	git("add", "-A");
	const day = new Date().toISOString().slice(0, 10);
	if (git("status", "--porcelain").trim()) git("commit", "-q", "-m", `CheapSeek console, ${day}`);
	const name = tag ?? `deploy-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}`;
	git("tag", name);
	console.log(`${folder}: ${git("log", "--oneline", "-1").trim()}, tag ${name}. Not pushed.`);
}

if (command !== "start") preparePlans();
if (command === "source") packSource(process.argv[3]);
if (command === "public") exportPublic(process.argv[3], process.argv[4]);
if (command === "dev") next("dev", "--port", String(port), "--hostname", "127.0.0.1");
if (command === "build") {
	next("build");
	if (!process.exitCode) flattenPreloads(join(root, "out"));
}
if (command === "start") start();
