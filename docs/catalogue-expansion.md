# Catalogue expansion and offer research (v0.4.0)

Reviewed 25 December 2026. Everyday Meals uses original family recipes rather than reproducing third-party recipes, and does not need a paid recipe-generation service.

## Whole-catalogue review

A one-time, read-only review of the public, unofficial REMA 1000 Denmark products endpoint returned 3,737 unique products across eight pages (including non-food, snacks, drinks, duplicate brands, and several pack sizes). This is a national catalogue, not a local stock guarantee. We concentrated on cookable dinner ingredients instead of treating every SKU as a separate ingredient. No catalogue dump or flyer images are stored in the repository.

The expansion preserves the original 100 recipe IDs, ingredients, quantities and instructions and adds 40 distinct dinners: 8 chicken, 7 pork, 5 beef, 8 fish and 12 vegetarian. These use 26 new ingredient groups (86 total), including boneless chicken thighs, diced pork, plaice, saithe, smoked salmon, plant mince, falafel, frozen kale, beetroot, pumpkin, pak choi, Brussels sprouts, aubergine, fennel, avocado, apples, lime, cottage cheese, fresh mozzarella, plain cream cheese, gnocchi, rice noodles, wholegrain pizza dough, naan, burger buns and red curry paste.

A date-valid match check against the live response found usable prices for 81 of 86 groups, including 25 of the 26 additions. In particular, plain cold-smoked salmon had a catalogue product flagged as a batch item, which our conservative price matcher excludes. Its price remains an estimate unless a sufficiently clear date-valid product or manual offer is available. The list continues to distinguish date-valid prices from estimates. No package price from this research is baked in as a confirmed ongoing offer.

All 140 meals satisfy the new-household 30-minute active and 45-minute total defaults; times are editorial estimates based on the [timing methodology](recipe-timings.md), normal raw preparation for one cook feeding four, and feasible overlap. Some ovens may require extra pizza batches and some ingredients may take longer. Follow package instructions and cook until done.

## Upcoming and historical promotions

The current full catalogue returned 194 advertised or campaign price periods, including 14 future campaign entries starting 27 December. The 14 were beverages, not useful dinner ingredients. The live API response did **not** contain a complete upcoming food flyer or a structured archive of expired promotions. Its dated periods are used only when valid on the selected grocery shopping date.

Independent published flyer sources, reviewed as inspiration:

- [Upcoming week 53 flyer, 27–31 December 2026](https://tilbudslup.dk/rema-1000/tilbudsavis-27-12-2026), including [peppers and cream cheese](https://tilbudslup.dk/rema-1000/tilbudsavis-27-12-2026/side-14). These encouraged vegetable and cream-cheese combinations rather than relying on a New Year's luxury menu.
- [Historical offer list, 13–19 December 2026](https://www.tilbudsugen.dk/single/11445617) included minced chicken. The chicken burgers and naan pizzas give that versatile ingredient additional uses.
- [Historical flyer, from 6 December 2026](https://nytilbudsavis.dk/rema-1000-tilbudsavis-fra-06-12-2026-aktuelle-tilbud-fra-sondag-1/) included minced pork. This encouraged more pork, vegetable and bean combinations.
- [Archive listing of past flyers](https://tilbudslup.dk/rema-1000/arkiv) confirms that published flyer history exists, but does not itself supply a reliable machine-readable historical price dataset.
- Current catalogue fruit, vegetable, meat, fish, frozen, dairy, bread and pantry departments informed the remaining combinations, including advertised plaice and frozen kale and ordinary-price pumpkin, pak choi, gnocchi and other ingredients.

Third-party flyer prices are **not** imported as current confirmed catalogue prices. The catalogue refresh already uses dated periods, so future entries appear when their date is chosen and expired entries cannot affect new plans. Manual import remains available if a flyer is published before its offers reach the catalogue feed.

Further growth can be iterative: review the catalogue for unrepresented ingredient families, add original practical meals with the missing groups, then test pack/department matches and planning coverage. If a durable historical promotion dataset becomes useful, periodic small snapshots of date-valid offers could be saved in the existing Redis store, under a separate namespace and a retention limit. This release does not add a background job or require additional hosting/storage.

## Offer-led planning and price coverage (v0.4.1)

The 25 December 2026 catalogue snapshot (3,737 products) contained twelve distinct offer ingredient groups after the updated matching rules. The generator now refines three distinct promising starting plans with up to three passes of full-basket dinner replacements. More weight is given to distinct offers and avoiding fallback prices, without rewarding extra pack purchases or discarding budget, variety, time limits, pins, exclusions, or recent meal history.

Across twenty identical seeds, with four servings, seven dinners, 30 min active/45 min total, 550 DKK budget, no history or pins:

- v0.4.0: 3–6 distinct offer ingredients (mean 5.3).
- v0.4.1: 9–10 distinct offer ingredients (mean 9.6), zero fallback-priced lines in these twenty samples, average estimated checkout 394.95 DKK.
- 84/86 ingredient groups are now matched, up from 81. These figures are specific to the catalogue snapshot, not promised future results.

Verified additions:
- Weigh-yourself red/white cabbage: the catalogue confirms DKK/kg, so use the rate with a rounded approximate purchase weight rather than treating it as a guaranteed fixed pack.
- Fixed-size batch offers: accept only when the comparison price corroborates the package and there is no indicated variable range. Cold-smoked salmon SKU 412498 is an example.
- Wholegrain tortilla SKU 102831: official [product page](https://shop.rema1000.dk/varer/kolonial/tex-mex/102831-fuldkornstortillas) and [product packaging](https://rema-product-images.digital.rema1000.dk/102831/1-large-01q23V7897.webp) confirm 370 g / 6 pieces. The override is restricted to that ID, name and weight.
- Wholegrain pita SKU 46341 is catalogued as 375 g, but its product photo says 400 g / 5 pieces. Do not assume a count. Sweet potatoes are priced per piece but recipes use grams. Both remain fallback estimates unless an appropriate package or manual price becomes available.

Offer counts refer to distinct ingredient groups, not individual packages or every SKU in the flyer. A regular pack can be cheaper than an advertised package for the quantity needed. E.g. frozen kale at 13.95 DKK/450 g is cheaper than an offer at 15 DKK/500 g when a recipe needs 300 g. No expired or future offer is counted for the selected shopping date.

## Targeted catalogue expansion and convenience meals (v0.5.0)

The original 140 recipes and their IDs remain unchanged. This release adds 83 independent dinners and 12 manually authored ingredient variants: 235 selectable recipe versions, 223 unique families. Every new version fits the 30-minute active / 45-minute total defaults under normal four-serving conditions. The 28 additional ingredient groups bring the catalogue to 114. They target recurring gaps in earlier flyer reviews rather than adding arbitrary combinations:

- Fresh celeriac, broccoli, spinach, kale, salad mix, corn on the cob, frozen soup vegetables and root vegetables; additional fish mince, cooked shrimp and Hokkaido recipes.
- Pork tenderloin and medister; haddock and tuna steaks when available; raw shrimp handled separately from cooked shrimp.
- Ricotta, wholegrain flutes and dry lasagne sheets.
- Convenience groceries and 18 labelled meals: frozen margherita, ham/Hawaii and pepperoni/salami pizzas; fries, wedges, rösti, fish fingers, chicken nuggets, Knorr lasagne/lasagnette dinner kits, fresh milk, and chilled lasagne bolognese. These are paired with suitable vegetables or salad. The planner softly penalizes more than two convenience meals, but does not prohibit them.

The December 25 full national product dataset supplies date-valid prices for 109 of the 114 ingredient groups after these additions. Haddock, corn cobs and tuna steaks are seasonal/not present in that snapshot; pita and sweet potatoes remain unmatched for the previously documented incompatible unit/count issues. Do not invent regular prices or substitute older flyer prices. The catalogue can differ by store and date. The new price mapping version triggers a refresh without resetting household plans or settings.

The variable-weight raw tenderloin exception is restricted to SKU 400610, name and 600 g reference pack, with a matching DKK/kg comparison rate and no promotion quantity cap. Display approximate purchase weight and actual per-kg rate, not a fictional fixed pack. Exact raw and ready-to-heat food types are kept separate. The dinner kit box-count exceptions are restricted to verified Knorr SKU/name/weight/brand combinations: lasagne 102515 (262 g) and lasagnette 102520 (273 g; manufacturer also lists 270 g). A four-serving kit recipe explicitly includes milk, ground beef, cheese and a vegetable side. See the [manufacturer's lasagne product](https://www.knorr.com/dk/p/dinner-kit-italian-lasagne.html/08720182570499), [lasagnette product](https://www.knorr.com/dk/p/dinner-kit-italian-lasagnette.html/08720182572905), and [45-minute four-serving preparation reference](https://www.knorr.com/dk/r/klassisk-lasagne.html/162746). The recipes use separately authored instructions and direct the cook to the package for its specific temperature, liquid quantities and oven time. Processed frozen products likewise follow package directions; multiple oven trays or sequential batches may require extra time.

Variants are not arbitrary runtime ingredient replacements. Every variant has a stable ID, linked base family, its own ingredient quantities and adjusted method/timing. The generator scores the exact variant's consolidated basket, permits only one version of a family in a week, respects existing pins, and uses the family for favourites, exclusions and recent-meal weighting. Other versions of a recipe are visible in the recipe modal and eligible versions can be selected in Swap. Actual IDs are stored in the existing schema, so exact selection, groceries, and instructions sync between devices; refresh both devices before generating or sharing plans with new recipe IDs. Existing recipes and preferences are preserved. No new hosting, snapshot collection or historical benchmark service is added.

### Household-requested additions (v0.5.2)

Seven new entries, including a nuggets-and-fries variant of the existing nuggets-with-wedges family, a whole roasted chicken dinner, and five other frozen-green-bean dinners. This increases the collection to 242 selectable recipes (229 families, 13 variants, 19 convenience meals); frozen green beans are used in 16 dishes. The new whole chicken group matches the explicit HEL KYLLING name in the raw meat department (SKU 404969, 1,350 g fixed pack in the 25 December catalogue), never a pack of legs or fillets. In that snapshot 110 of 115 ingredient groups had usable date-valid prices. A whole roast chicken takes approximately 25 minutes active and 95 minutes total including heating, roasting and resting, consistent with comparable [REMA roast chicken timing](https://madogdrikke.rema1000.dk/opskrifter/hel-kylling-med-timian-og-honning) and the [Danish food authority's safe cooking guidance](https://www.foedevarestyrelsen.dk/kost-og-foedevarer/alt-om-mad/god-koekkenhygiejne/fem-raad-til-god-koekkenhygiejne/varm-mad-ordentligt-op). It is deliberately excluded from the unchanged default 45-minute total limit; the setting can now be increased to 120 minutes. The meal generation and price mapping logic otherwise remain unchanged.

Versioned browser module imports introduced in v0.5.1 require an explicit inclusion of public/recipes.js in the Vercel Node function bundles because the automatic file tracer does not follow query-suffixed imports. This keeps the browser cache protection without breaking the live price function.

### Everyday staples and frozen soup dinners (v0.5.4)

250 selectable recipes: 237 independent meal families plus the existing 13 variants. The eight additions are independent recipes, not relabelled variants. Five introduce bacon, hotdog/bayerske sausages, fresh burrata ravioli, Daloon beef spring rolls and raw chicken drumsticks. Three add distinct ready-made frozen-soup dinners (23 convenience meals in total):

- Clear beef soup with separately purchased meat/flour dumplings, extra soup vegetables and bread. [REMA 41160](https://shop.rema1000.dk/varer/frost/suppe-suppefyld/41160-oksekoedssuppe) and [Mou 41120](https://shop.rema1000.dk/varer/frost/suppe-suppefyld/41120-oksekoedsuppe) are compatible one-kilogram soup bases, with matching one- and two-s Danish spelling variants. The [REMA dumpling mix](https://shop.rema1000.dk/varer/frost/suppe-suppefyld/41165-koed-og-melboller) contains pork and beef as stated in the recipe tip; Mou 41116 also matches the combined mix, not individual meatballs or flour dumplings.
- Chicken soup with egg noodles, eggs, edamame, carrots and lime. Both REMA 41161 and Mou 41125 match the clear chicken soup group.
- Creamy tomato soup with separately purchased chicken, spinach and bread. [Mou tomato soup](https://www.danishcrown.com/da-dk/vores-brands/mou/produkter/suppe/mou-tomatsuppe/) contains animal stock and noodles, so it is not misclassified as vegetarian. Each soup recipe uses 1 kg of ready-made soup plus substantial separate ingredients for four servings and follows the packaging's heating instructions.

Nine new ingredient groups (124 total) are included in price mapping version 5; the 25 December full catalogue provides date-valid prices for all nine, for 119 matched groups overall. Generic ravioli requires a verified cheese filling (burrata and lemon, SKU 412377); generic spring rolls require the specific [Daloon pan-prepared beef version](https://daloon.dk/classicforarsruller-til-pande/) present in the catalogue. Exact names and compatible departments distinguish raw drumsticks, refrigerated bacon and sausages, and frozen soup bases/dumplings from prepared or incompatible products. Existing dated offer/regular-package selection is unchanged, so brand substitutions within the same ingredient group need no extra recipe. The three soup meals and spring rolls are flagged as convenience options; simple use of sausages, bacon, or fresh filled pasta as ingredients does not flag the entire dish as ready-made.

All eight new options meet the standard 30 active/45 total limits for eligibility. The drumstick stew allows a full 30-minute covered simmer after browning with rice cooked in parallel, consistent with the [comparable Skagenfood 25–30-minute simmer](https://skagenfood.dk/da-dk/opskrifter/grydestegt-kyllingelaar-i-tomat-med-loeg-savoykaal-og-sedanini-9460). The Swedish sausage dish allows 45 minutes for raw potatoes and sauce, more than the [published 30-minute comparison](https://www.bilkatogo.dk/inspiration/opskrifter/aftensmad/gryderetter/svensk-poelseret/). These are editorial estimates rather than timed household trials.
