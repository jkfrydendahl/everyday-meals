# Engine review follow-ups — v0.6.1

This release addresses [issue #1](https://github.com/jkfrydendahl/everyday-meals/issues/1). There are still 250 recipe options, 237 independent meal families and 13 variants. All stored recipe IDs, household keys and schema-1 preferences remain valid. No external service, nutrition tracker, or historical snapshot collection was added.

## Product evidence and recipe changes

- [SKU 43005](https://shop.rema1000.dk/varer/frost/fisk-skaldyr/43005-roedspaettefileter) is the generically named frozen 300 g *breaded* plaice, 64% fish. It is not interchangeable gram-for-gram with uncoated fish. Map only the verified name, weight and frozen department to the new breaded plaice group; explicitly breaded generic products also match. Generic frozen plaice with no preparation information fails closed. [SKU 440038](https://shop.rema1000.dk/varer/kod-fisk-fjerkrae/fisk-skaldyr/440038-roedspaettefileter) and [SKU 440066](https://shop.rema1000.dk/varer/kod-fisk-fjerkrae/fisk-skaldyr/440066-danske-roedspaettefileter) are confirmed plain refrigerated fillets. Two existing recipe IDs (the avocado fish burger and rösti fish dinner) now call for 600 g breaded plaice and package-directed preparation. Other plaice recipes still require plain fish.
- [SKU 41600](https://shop.rema1000.dk/varer/frost/grontsager-frugt-baer/41600-edamame-boenner) is a 300 g pack of soybeans **with pods**. Match it to a new in-pod group; the shelled group now requires explicit shelled/without-pod information. The spring rolls with rice and shrimp/broccoli/rice dinners now use 600 g edamame in pods as a separate side; only the beans are eaten. Other edamame dinners continue to use shelled beans. This is a separate side-dish quantity, not an assumed edible-yield conversion.
- [SKU 43047](https://shop.rema1000.dk/varer/43047) has a generic prawn name; its package photo shows peeled prawns and describes them as ready to use after thawing. Keep that specific frozen 200 g Greenlandic product compatible (the verified SKU, name, weight and department are sufficient; the API description does not always contain the marketing text) with cooked peeled prawns. Other generic large prawns are not assumed to be cooked/peeled; explicitly named cooked and raw products stay separate.
- [SKU 401024](https://shop.rema1000.dk/varer/kod-fisk-fjerkrae/gris/401024-skinke-i-tern) is raw diced ham, not cooked ham. [SKU 404993](https://shop.rema1000.dk/varer/kod-fisk-fjerkrae/kylling/404993-kyllingeinderfilet) is tenderloin cut from chicken breast, a compatible substitution. [SKU 306903](https://shop.rema1000.dk/varer/frugt-gront/kartofler-log/306903-skraelle-kartofler) is raw potatoes for peeling, not pre-cooked potatoes. These reviewed matches remain supported.
- Compatible cabbage recipes now name and explain pointed, white or red cabbage, with fine slicing and longer cooking as needed. Chicken breast/tenderloin and pork/pork-and-veal alternatives are also named more accurately.

Old cached snapshots are corrected on read for 43005 and 41600 instead of preserving incorrect mappings offline. Price mapping version 7 triggers a refresh. This is a targeted audit of ambiguous products, not a claim that every catalogue product or ingredient label has been verified.

## Price minimization and generation

The checkout solver chooses the cheapest combination of eligible products for each required quantity, using integer øre and whole fixed packages. Different promotional periods for the same SKU cannot stack; capped packs and the available normal/above-limit price tiers are itemized separately. Independent SKU caps are retained during catalogue compaction. The public data does not always identify shared multi-product offer limits, actual variable weight or store inventory. Weight-based products continue to use confirmed reference weights/rates, with actual scale weight explicitly approximate. If no complete real-price combination exists, use a clearly marked estimate for the ingredient rather than claiming an invented price for missing packs.

The comparison for offer savings uses the least expensive full-pack basket for the same needed quantity, using only date-valid regular prices and published price-above-limit tiers. The latter is a known undiscounted price, not necessarily the store's usual shelf price. No fallback estimate or future sticker price is treated as a regular-price comparison. Unknown comparisons are counted separately. The score weighs actual checkout more strongly, credits distinct selected offer ingredients less aggressively than v0.5.4, and rewards known savings (capped by the ingredient checkout cost for scoring only). The full calculated known savings remain visible; this is a comparison estimate, not guaranteed cash savings. Dominant vegetables, similar meal formats, multiple processed meats and protein-type repetition have soft penalties. Seeded variation is greater; recent meal avoidance is stronger relative to the higher checkout weight. No hard nutrition thresholds were added; pins, exclusions, favourites, budget and time preferences retain their established behavior.

A 500 g salmon requirement illustrates why lowest single-pack cost is insufficient: two 400 g packs at 63.96 DKK cost 127.92; three 225 g packs at 43.95 cost 131.85; buying 400 g + 225 g costs **107.91 DKK**. The mixed pack receipts include both SKUs 43262 and 440065.

Recipe ingredients are scaled and rounded once per dinner, including whole pieces, before consolidating the weekly basket. An at-home mark is retained only while the matching required quantity is unchanged or reduced; a larger requirement must be re-confirmed. If earlier versions already saved an incorrect at-home mark, the app cannot retrospectively know how much food the household has, so check existing marks once.

## Calendar and history

Today uses the Europe/Copenhagen calendar date and the scheduled first dinner date, irrespective of shopping date; it shows actual ingredient requirements for that dinner, plus access to the consolidated shopping list. No scheduled dinner displays an empty state. A date-plus-dinner-count/time preference change obtains date-valid prices before regeneration; on failure it uses only still-valid prices and estimates, with an explicit notice. If a local change, household switch or incoming shared revision happened during fetching, the delayed generation stops instead of overwriting it. Date-only changes still reschedule and refresh pricing without generating new dinners.

History can be cleared with confirmation, resetting history penalties and syncing the change through the existing compare-and-set household implementation. Current plan, current checks and valid at-home marks, pins, settings and connection are retained. The history entries use a wrapping, single-column mobile layout and a scrollable region with header and clear control outside it.

## Reproducible benchmark

The [one fixed regression fixture](../tests/fixtures/price-review-2026-12-26.json) is the 201 normalized price rows returned by production v0.5.4 on December 26 at 10:37:41 UTC. It contains only public grocery-price data, no household information. It is not used by the app or automatically collected. The comparison uses the identical 30 seeds (1–30), four servings, seven dinners, 550 DKK, 30 min active and 45 min total. The corrected baseline excludes *both* wrongly classified SKUs from the old engine. The revised engine maps both to the appropriate separate grocery groups and recipes. All prices are for this Christmas-period date; results are not a guarantee of other weeks' prices or availability.

| Metric | Original v0.5.4 (invalid matches) | Corrected v0.5.4 | v0.6.1 |
|---|---:|---:|---:|
| Mean checkout (DKK) | 352.89 | 381.61 | 370.74 |
| Mean distinct promotional ingredient groups | 9.67 | 9.73 | 8.77 |
| Mean savings vs known non-offer packs (DKK) | 138.28* | 131.01 | 122.44 |
| Mean offers without comparison | 1 | 1 | 1 |
| Mean estimated ingredients | 0 | 0 | 0 |
| Over-budget weeks | 0 | 0 | 0 |
| Weeks containing fish and vegetarian dinners | 30 | 30 | 30 |
| Weeks with 3+ cabbage dinners | 12 | 14 | 1 |
| Weeks with 2+ processed-meat dinners | 0 | 1 | 0 |
| Distinct recipe versions selected across 30 weeks | 33 | 33 | 42 |
| Most frequent individual dinner, appearances | 27 | 30 | 23 |

*The original price and savings figures are not valid checkout comparisons because of the bad product mapping. New plans are less dependent on cabbage and a single recipe; offer coverage is deliberately lower when the competing basket is cheaper or more varied. The most common dinner remains relatively frequent, and no global optimality over recipe combinations is claimed. The exact pack optimizer, by contrast, is tested against 180 independent exhaustive small basket cases, and the benchmark independently audits each expanded receipt's required quantity, selected SKU, dated price, cap and sum.

Run from repository root:

```sh
npm test
npm run check
node scripts/benchmark.mjs
# For the full comparison, use a separate worktree of the baseline:
git worktree add --detach /tmp/everyday-meals-baseline c212a1526e0a7ad7978cdbe67b0a60c2e64b4b06
node scripts/benchmark.mjs tests/fixtures/price-review-2026-12-26.json /tmp/everyday-meals-baseline/public 30
```

The test suite includes application-entrypoint tests for both date-change flows, delayed concurrent changes, offline fallback, clearing synced history, and the daily-ingredients panel. The tests use mock household storage, not the user's real state.
