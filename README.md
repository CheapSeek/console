# CheapSeek console

The account console of [CheapSeek](https://cheapseek.ai): API keys, usage, activity, billing and limits.
It is a modified version of the customer dashboard of
[LLM Gateway](https://github.com/theopenco/llmgateway), © 2025-present Polar Lights LLC, and is free
software under the GNU Affero General Public License, version 3, with no warranty. See `LICENSE`,
`licenses/AGPL-3.0.txt` and `NOTICE.md`.

## Build

Node 22 or later and pnpm.

```sh
pnpm install --ignore-workspace
SITE_ORIGIN=https://example.com node scripts/console.mjs build
node scripts/console.mjs start   # serves out/ on http://localhost:3400/, this computer only
```

The build is a folder of plain files (`out/`) and needs no server of its own.

## Settings, read when it is built

| Name | What it does |
|---|---|
| `SITE_ORIGIN` | The website that the docs, agents and pricing links open |
| `API_ORIGIN` | The API. Defaults to `apiOrigin` in `apps/web/site.config.json` |
| `CONSOLE_BASE_PATH` | The folder it is served from, such as `/console` |
| `PUBLIC_CLERK_PUBLISHABLE_KEY` | Turns on real sign-in. Without it the console shows sample data |
| `CONSOLE_SOURCE_URL` | Where the "Source code" link points. Defaults to this repository |

The prices come from `packages/contracts/plans.json` and the addresses from `apps/web/site.config.json`.
Inside CheapSeek's repository they are two folders up; in the public copy they are in `shared/`.
`src/cheapseek/api-schema.ts` is generated from `contract/console-api.openapi.yaml`
(`npx openapi-typescript@7 contract/console-api.openapi.yaml -o src/cheapseek/api-schema.ts`).

## Not connected yet

- Analytics needs totals per model and per key, which the console API does not have yet. It runs on
  sample data, and the sidebar hides it for a real account (`sampleOnly` in
  `src/components/shell/navigation.ts`). The shape it needs is in `src/cheapseek/breakdown.ts`.
- Buying opens by itself: `GET /console/me` carries `checkout` (`topUp`, `superPass`, `teamPass`,
  `reseller`), and anything missing or false shows as opening soon. Buying TeamPass seats is not built
  yet, so `teamPass` must stay false until it is.
- A model is shown as usable when `GET /public/models` gives it the status `available`.

## Releasing (CheapSeek)

- `node scripts/console.mjs source <file.tar.gz>` packs the complete source served at `/console/source/`.
- `node scripts/console.mjs public <folder> [tag]` updates the local copy of the public repository with
  one commit by a neutral author and a tag. Push it on every deploy.
