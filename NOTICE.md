# Notices

This console is a modified version of the customer dashboard (`apps/ui`) of
[LLM Gateway](https://github.com/theopenco/llmgateway).

- Source commit: `62417ea4db402d9d9150ca5d0b772f822efac26f` (13 December 2026)
- Copyright (c) 2025-present Polar Lights LLC
- Licence: GNU Affero General Public License, version 3. See `LICENSE` (as published by LLM Gateway)
  and `licenses/AGPL-3.0.txt` (full text).
- Modified by CheapSeek from 14 December 2026.

Nothing was copied from LLM Gateway's `ee/` folder, which has a separate commercial licence.

## What was copied or adapted

| Here | From `apps/ui` | Changes |
|---|---|---|
| `src/lib/components/*` | `src/lib/components/*` | CheapSeek colours and fonts; sidebar state kept in the browser, not a cookie; menus no longer block the page |
| `src/hooks/use-mobile.ts` | `src/hooks/use-mobile.ts` | None, or formatting only |
| `src/components/shell/*` | Dashboard sidebar, top bar and model search | Rewritten for one account: no organisations, projects or providers |
| `src/components/dashboard/*` | Dashboard page, metric card, quick actions, recent activity, token mix | Rewritten for CheapSeek's Console API; parts without data left out |
| `src/components/activity/*` | Activity page and log card | Same |
| `src/components/api-keys/*` | API key list and dialogs | Same |
| `src/components/billing/*` | Billing, top-up dialog, transactions | Same; payment code is CheapSeek's own |
| `src/components/analytics/*` | Analytics page: cost by model or key over time, tokens over time, ranked totals | Rewritten; no providers or routing savings |
| `src/components/usage/*` | Usage and metrics charts | Same |
| `src/components/models/*`, `settings/*` | Models, limits and preferences pages | Same |

`src/cheapseek/` is CheapSeek's own code: the API connection, prices, sample data and checkout.
The team screens (`src/components/team/`, `src/components/shell/account-switcher.tsx`) are also
CheapSeek's own code, written for TeamPass; nothing in them comes from LLM Gateway's team or
organisation features. So is the reseller page (`src/components/reseller/`).
LLM Gateway's analytics, support chat, payment code, provider names and server calls were not copied.

## Other parts

- Overpass: SIL Open Font License 1.1, `licenses/overpass-LICENSE.txt`.
- DM Sans: SIL Open Font License 1.1, `licenses/dm-sans-LICENSE.txt`.
- IBM Plex Mono: SIL Open Font License 1.1, `licenses/ibm-plex-mono-LICENSE.txt`.
- Model makers' marks in `src/cheapseek/model-logos.ts`: LobeHub Icons, MIT licence, Copyright (c) 2023
  LobeHub. The marks are their makers' trademarks, used only to name their models. The MIT licence text is in `licenses/lobe-icons-LICENSE.txt`.
