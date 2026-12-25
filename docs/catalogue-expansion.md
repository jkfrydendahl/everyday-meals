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
