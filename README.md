# Everyday Meals

A small mobile-first PWA for planning family dinners around REMA 1000 Denmark offers. English interface, Danish recipe titles, cooking instructions and grocery names. No paid AI service required.

## Features

- Generate 3–7 distinct dinners for 1–8 servings, with an editable basket budget and time limits. Default: 7 dinners, four servings, 550 DKK, at most 30 minutes active and 45 minutes total. Total time can be increased up to 120 minutes for slower, low-active-time meals such as a whole roast chicken.
- Separate the grocery shopping date from the first scheduled dinner. Move dinners between existing dates without altering the shopping basket or its checks.
- Choose New plan to archive the current plan, start from today (or choose different shopping and dinner dates), retrieve date-valid prices and generate fresh meals. Regenerate reworks the current plan without changing its dates or pins. Keep the 12 most recent previous plans and softly discourage repeated meals in the prior 14 days. Clear history (with confirmation) without changing the current plan; the recent-meal penalty resets for both household devices. Regenerating or rescheduling the current plan does not create history.
- 237 distinct original Danish family dinners plus 13 explicitly written ingredient variants (250 selectable recipe versions), built around 126 grocery ingredient groups. Includes 24 convenience meals using frozen pizza, rösti, fries, nuggets, fish fingers, breaded plaice, chilled lasagne, spring rolls, frozen soups and verified dinner kits; choose favourites, exclude meals, swap or pin a dinner.
- Consolidate ingredients in household shopping order (bread, produce, meat and fish, plant-based, pantry, frozen, chilled, dairy and eggs), combine compatible retail packs at the least available checkout cost, apply per-SKU offer limits, and check off or mark groceries already at home. Increased ingredient requirements reset the affected at-home marks. Today’s ingredients show the actual amounts for today’s Copenhagen-local dinner, not retail pack quantities.
- Retrieve regular prices and advertised/campaign offers from the public REMA product catalogue, using date-valid price periods and conservative ingredient/pack matching. Always prefer a usable catalogue or manual package over a rough fallback estimate, even if the actual price is higher. Compare full-package costs and list each selected product, SKU, pack size and price tier. Distinguish regular prices, offers, above-limit prices and estimates. Display savings only against date-valid non-offer price comparisons.
- Manual per-ingredient offer entry and JSON import. Falls back to the advertised-only catalogue if the full catalogue is unavailable. Cached valid prices, manual offers, and generic price estimates remain available if the catalogue cannot be reached. Catalogue prices and availability are not guaranteed in every store; select the date on which you intend to buy the groceries.
- Device-local persistence, an offline PWA shell, and optional shared household sync with a randomly generated 256-bit bearer key.

The meal generator is a scored recipe-catalogue search, not an LLM. Multiple starting baskets are refined by testing individual dinner replacements against the whole shopping basket; the score rewards distinct offer ingredients and known quantity-aware savings while penalizing high checkout cost, fallback prices, major vegetable repetition, repeated preparation styles and processed-meat repetition. It prefers a mix of fish, vegetarian and meat-based dinners, shared ingredients, suitable offers, lower basket cost and meal variety across recent weeks. Ingredient variants use their own quantities, cooking instructions, timing and IDs; the same dinner family cannot appear twice in a plan, and preferences and recent-meal penalties apply to the whole family. Convenience meals are visible in a separate recipe filter, and more than two such meals in a plan incur a soft variety penalty (not a hard limit). Changing the shopping date together with dinner count or time limits waits for the new date’s price response before recalculating. Date-only edits reschedule without generating. Prior meals are discouraged rather than forbidden, so tight constraints and pinned meals still work. A budget target does not reduce meal portions. There is no calorie or weight tracking.

## Local development

Node.js 22+; no npm runtime dependencies.

```sh
npm ci
npm test
npm run check
npm run dev
```

Open http://localhost:3000. The optional sync backend remains disabled without the environment variables below. The price endpoint (still named /api/offers for compatibility) needs internet access. Offline tests mock HTTP/storage responses.

## Vercel deployment

Import the repository as a new project (framework preset **Other**, Node 22+, output directory `public`). `vercel.json` configures static assets and two Node serverless functions under `api/`. No external AI keys are needed. Do not copy secrets from other apps or commit `.env.local`.

### Enable shared household state

Connect a persistent Upstash Redis database through the Vercel Marketplace or configure a direct Upstash REST connection. The integration normally injects the following server-only Production variables automatically:

- `KV_REST_API_URL`
- `KV_REST_API_TOKEN`

For a direct connection, the alternative pair is `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Use a full write REST token, not a read-only token. The app prefers a complete direct Upstash pair if both are configured. It never mixes URL and token from different pairs. Existing Redis resources can be shared with another app; household records use the project-specific `everyday-meals:v1:` namespace. Redeploy after connecting storage or changing environment variables.

Use Settings → Create household on the first phone, then Copy household key and Join household on the second. Anyone who has that key can read and modify this household; keep it private. The server hashes the key before using it as a Redis record ID. A compare-and-set revision prevents concurrent devices silently overwriting one another. If a collision happens, the server version is presented and the local user is asked to repeat their last change. Offline edits stay local and are sent when connected. If a device receives recipe IDs from a newer release than its cached catalogue, it preserves the full household state and asks the user to reload the app before showing totals or making edits. Reloading does not disconnect the household or clear shopping checks. The versioned app shell and module URLs revalidate online and retain a complete offline release. There is no account, analytics, or household identity data. Redis retains the shared record until it is deleted by the database owner. The app does not currently provide key rotation or remote record deletion. Meal history and schedule changes use the same shared record and revision protections.

Do **not** enter Upstash tokens into the app. Only the household key belongs in the browser. Until storage is configured, the app clearly indicates local mode/sync unavailable.

## Manual offer import

In Settings → Offers → Import JSON, paste an array like:

```json
[
  {"ingredientId":"chicken","product":"Kyllingebrystfilet","size":450,"unit":"g","price":35,"from":"2026-12-27","until":"2026-12-31"}
]
```

This is an illustrative schema, not a confirmed offer. Use g, ml or pcs according to the supported ingredient. The import form lists all supported IDs. Optional `max` and `overPrice` describe a promotion's purchase limit and subsequent unit price. Dates are inclusive; source is marked Manual. Regular catalogue prices and manually confirmed offers are preferred over estimates. For canned chickpeas, kidney beans and black beans, enter the drained weight (typically around 240 g per tin, not the gross weight including liquid). Prices are approximate for unmatched ingredients; the displayed basket is not a guaranteed checkout price.

## Catalogue growth

See [catalogue expansion and offer history research](docs/catalogue-expansion.md) and [the v0.6 engine review, matching evidence and benchmark](docs/engine-review.md). The catalogue expansion uses original recipes, verified grocery types and dated promotions as inspiration, not old prices as checkout estimates.

## Acknowledgements and limitations

This independent project follows structural patterns from the author's `know-her-cycle`, `flow-state-chores-pwa`, and `dnd-encounter-generator` repositories. Per-project GitHub Copilot conventions come from `copilot-project-template`.

REMA's product catalogue integration is community-documented and unofficial: see [mgjuhler/rema1000-dk/API.md](https://github.com/mgjuhler/rema1000-dk/blob/main/API.md). It uses the public, unauthenticated, read-only products endpoint, with 500-product pages, bounded concurrency and caching; the advertised-only filter is used as a fallback. Prices are matched by ingredient, appropriate department, package unit, and dated price period. Explicit weigh-yourself produce can use a verified catalogue price per kilogram and a rounded approximate purchase weight, and fixed-size batch products are accepted when the comparison price corroborates the pack. A verified tenderloin SKU has a 600 g reference pack and corroborated DKK/kg rate; it is marked approximate because the actual pack weight varies. Two verified Knorr dinner kits are matched as retail boxes, and milk, meat and cheese are separately priced. Other variable weights and ambiguous piece counts remain estimates rather than guessed. The regular-price catalogue cache is one hour in a warm server instance; API responses are CDN-cached, and clients retain their latest snapshot. It neither accesses REMA accounts nor submits orders. No third-party keys are embedded. The endpoint can change, and the app falls back to manual entry and explicitly estimated prices when it does. Verify the shop's actual offers before shopping.

Recipes have not been individually kitchen-tested. The original 100 timing estimates were reviewed against comparable published Danish recipes. New recipes follow the same method for their own quantities and preparation tasks; see [recipe timing methodology and benchmarks](docs/recipe-timings.md). Active includes washing, peeling/cutting, assembly and hands-on cooking; total includes equipment heat-up and passive cooking. Estimates assume one cook making four portions, exclude thawing and cleanup, and do not assume pre-cut vegetables unless specified. The revised 30/45-minute defaults apply to new households; existing stored time preferences are not overwritten. Meal descriptions and times are approximate; check labels for allergens and dietary needs. No medical or dietary claims are made. Use appropriately sized portions and follow package cooking instructions and safe food handling.
