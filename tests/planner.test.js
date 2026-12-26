import {test} from 'node:test';import assert from 'node:assert/strict';
import {recipes,ingredients} from '../public/recipes.js';import {defaultSettings,parsePackage,normalizeProducts,buildBasket,generatePlan,metrics,validateOffer,inPeriod,packCost,alternatives,isOfferPrice,eligible,SHOPPING_CATEGORY_ORDER,recipeFamily,familyPreference,recentMealWeights,MAX_TOTAL_TIME} from '../public/planner.js';
const date='2026-12-25',s={...defaultSettings(),date};
const deal={id:'123',ingredientId:'chicken',product:'KYLLINGEBRYSTFILET',size:500,unit:'g',price:25,from:'2026-12-20',until:'2026-12-26',source:'REMA'};
test('all recipes refer to valid ingredients and have meaningful quantities',()=>{for(const r of recipes){assert.ok(r.active<=r.total);for(const x of r.items){assert.ok(ingredients[x.id]);assert.ok(x.qty>0);}assert.ok(r.steps.length);}});
test('parses Danish package sizes, rejects variable ranges',()=>{assert.deepEqual(parsePackage('1,5 KG. / REMA'),{size:1500,unit:'g'});assert.deepEqual(parsePackage('400 GR. / REMA'),{size:400,unit:'g'});assert.deepEqual(parsePackage('8 STK.'),{size:8,unit:'pcs'});assert.deepEqual(parsePackage('250 ML.'),{size:250,unit:'ml'});assert.equal(parsePackage('1-1,5 KG.'),null);});
test('matches both advertised and regular prices within their dated periods',()=>{const p={id:1,name:'KYLLINGEBRYSTFILET',underline:'500 GR.',department:{name:'Kød, fisk & fjerkræ'},prices:[{price:25,is_advertised:true,starting_at:'2026-12-20T00:00:00Z',ending_at:'2026-12-26T00:00:00Z'},{price:40,is_advertised:false,starting_at:'2026-12-27T00:00:00Z',ending_at:'2099-12-31T00:00:00Z'}]};assert.equal(normalizeProducts([p],date)[0].price,25);assert.equal(normalizeProducts([p],'2026-12-27')[0].price,40);assert.equal(normalizeProducts([p],'2026-12-27')[0].source,'REMA regular');assert.equal(normalizeProducts([p],'2026-12-19').length,0);assert.equal(normalizeProducts([{...p,is_weight_item:true}],date).length,0);});
test('merges quantities and rounds to full packages',()=>{const b=buildBasket(['lemon-chicken','chicken-wraps'],4,[deal],date);const x=b.find(x=>x.key==='chicken');assert.equal(x.qty,1000);assert.equal(x.packs,2);assert.equal(x.cost,50);assert.equal(b.filter(x=>x.key==='chicken').length,1);});
test('expired offers and max quantity are handled',()=>{assert.equal(inPeriod(deal,'2026-12-27'),false);assert.equal(packCost({...deal,max:1,overPrice:45},2),70);assert.equal(packCost({...deal,max:1},2),Infinity);assert.equal(buildBasket(['lemon-chicken'],4,[deal],'2026-12-27').find(x=>x.key==='chicken').source,'Estimate');});
test('manual offer validation',()=>{assert.equal(validateOffer(deal).source,'Manual');assert.throws(()=>validateOffer({...deal,price:-1}));assert.throws(()=>validateOffer({...deal,unit:'ml'}));assert.throws(()=>validateOffer({...deal,until:'2026-02-31'}));});
test('generates five distinct dinners with pin, time, favourite and exclusion support',()=>{const pref={...s,dinners:5,avoided:['chicken-wraps'],favorite:['tuna-pasta']};const ids=generatePlan(pref,[deal],42,['chicken-rice']);assert.equal(ids.length,5);assert.equal(new Set(ids).size,5);assert.ok(ids.includes('chicken-rice'));assert.ok(!ids.includes('chicken-wraps'));const types=ids.map(id=>recipes.find(r=>r.id===id).type);assert.ok(types.includes('Fish'));assert.ok(types.includes('Vegetarian'));assert.ok(ids.every(id=>{const r=recipes.find(r=>r.id===id);return r.active<=pref.active&&r.total<=pref.total;}));const m=metrics(ids,pref,[deal]);assert.ok(m.total>0);assert.equal(m.total,Math.round(m.basket.reduce((a,b)=>a+b.cost,0)*100)/100);assert.ok(alternatives(ids,ids[0],pref,[deal]).every(r=>!ids.includes(r.id)));});
test('plan can generate seven dinners, but cannot shrink portions to satisfy budget',()=>{const pref={...s,dinners:7,budget:150,people:6};const ids=generatePlan(pref,[],12);assert.equal(ids.length,7);assert.ok(metrics(ids,pref,[]).total>150);});

test('catalogue has 250 unique Danish recipe options with practical time estimates',()=>{
  assert.equal(recipes.length,250);
  assert.equal(new Set(recipes.map(r=>recipeFamily(r.id))).size,237);
  assert.equal(new Set(recipes.map(r=>r.id)).size,250);
  assert.equal(new Set(recipes.map(r=>r.name)).size,250);
  const counts=Object.fromEntries(['Chicken','Pork','Beef','Fish','Vegetarian'].map(t=>[t,recipes.filter(r=>r.type===t).length]));
  assert.deepEqual(counts,{Chicken:50,Pork:40,Beef:36,Fish:57,Vegetarian:67});
  for(const r of recipes){assert.ok(r.active>=10&&r.active<=30&&r.total>=r.active&&r.total<=MAX_TOTAL_TIME&&r.active%5===0&&r.total%5===0,r.id);assert.ok(r.steps.length>=2,r.id);}
});
test('real regular prices supersede cheaper fallback estimates and do not count as offers',()=>{
  const regular={...deal,id:'normal',price:80,source:'REMA regular'};
  const basket=buildBasket(['lemon-chicken'],4,[regular],date);
  assert.equal(basket.find(x=>x.key==='chicken').cost,80);
  const m=metrics(['lemon-chicken'],s,[regular]);
  assert.equal(m.regularCount,1);assert.equal(m.offerCount,0);assert.equal(m.estimateCount,4);
  assert.equal(isOfferPrice(regular),false);
  assert.equal(metrics(['lemon-chicken'],s,[regular,deal]).offerCount,1);
});
test('lowest actual full-pack cost wins, with a price estimate only if no usable catalogue pack exists',()=>{
  const regular={...deal,id:'normal',size:500,price:45,source:'REMA regular'};
  const smaller={...deal,id:'small',size:300,price:24};
  assert.equal(buildBasket(['lemon-chicken'],4,[regular,smaller],date).find(x=>x.key==='chicken').id,'normal');
  const limited={...deal,max:1,overPrice:null};
  assert.equal(buildBasket(['lemon-chicken','chicken-wraps'],4,[regular,limited],date).find(x=>x.key==='chicken').cost,70);
  assert.equal(buildBasket(['lemon-chicken','chicken-wraps'],4,[limited],date).find(x=>x.key==='chicken').source,'Estimate');
});
test('matches produce, organic groceries and campaigns but rejects prepared, preserved, dry and mismatched packs',()=>{
  const price={price:10,is_advertised:false,is_campaign:false,starting_at:'2026-12-01',ending_at:'2027-01-01'};
  const p=(id,name,underline,department,extra={})=>({id,name,underline,department:{name:department},prices:[price],...extra});
  const list=[
    p(1,'ØKO. CHAMPIGNON','200 GR.','Frugt & grønt'),
    p(2,'RØD PEBER','1 STK.','Frugt & grønt'),
    p(3,'RØDKÅL','690 GR.','Kolonial'), // jarred cabbage is not fresh
    p(4,'FULDKORNSPASTA','200 GR. / MED GRØN PESTO OG KYLLING','Nemt & hurtigt'),
    p(5,'COUSCOUS SALAT','200 GR.','Nemt & hurtigt'),
    p(6,'KIKÆRTER','400 GR.','Kolonial'), // dry pulses
    p(7,'KIKÆRTER','240 GR.','Kolonial'),
    p(8,'FULDKORNSTORTILLAS','370 GR.','Kolonial'), // no confirmed piece count
    p(9,'SOLSIKKE RUGBRØDSBLA','1 KG.','Kolonial'),
    p(10,'BROCCOLIBLANDING','600 GR.','Frost'),
    p(11,'BASMATI RIS','1 KG.','Kolonial'),
    p(12,'KYLLINGEBRYSTFILET','450 GR.','Kød, fisk & fjerkræ',{prices:[{...price,is_campaign:true}]}),
    p(13,'HVIDKÅL','1 KG. / VEJ SELV','Frugt & grønt',{is_weight_item:true}),
    p(14,'RØDE SPLITLINSER','400 GR.','Kolonial')
  ];
  const matched=normalizeProducts(list,date);
  assert.deepEqual(matched.map(x=>x.ingredientId),['mushrooms','pepper','chickpeas','rice','chicken','lentils']);
  assert.equal(matched.find(x=>x.ingredientId==='chicken').source,'REMA campaign');
  assert.equal(matched.find(x=>x.ingredientId==='chickpeas').size,240);
});
test('rejects malformed or undated catalogue prices',()=>{
  const p={id:1,name:'KYLLINGEBRYSTFILET',underline:'500 GR.',department:{name:'Kød, fisk & fjerkræ'},prices:[null,{price:25,is_advertised:true,starting_at:123,ending_at:'2026-12-26'},{price:30,is_advertised:true,starting_at:'2026-12-20'},{price:0,is_advertised:false,starting_at:'2026-12-20',ending_at:'2026-12-25'}]};
  assert.deepEqual(normalizeProducts([p],date),[]);
});

test('recalibrated time estimates retain genuinely quick meals and exclude lengthy preparation from tight limits',()=>{
  const defaults=defaultSettings();
  assert.equal(defaults.active,30);assert.equal(defaults.total,45);assert.equal(defaults.dinners,7);
  const defaultPlan=generatePlan(defaults,[],42);
  assert.equal(defaultPlan.length,7);assert.equal(new Set(defaultPlan).size,7);
  assert.ok(defaultPlan.every(id=>recipes.some(r=>r.id===id&&r.active<=defaults.active&&r.total<=defaults.total)));
  const lookup=id=>recipes.find(r=>r.id===id);
  assert.deepEqual([lookup('lemon-chicken').active,lookup('lemon-chicken').total],[20,45]);
  assert.deepEqual([lookup('pork-meatballs').active,lookup('pork-meatballs').total],[30,45]);
  assert.deepEqual([lookup('salmon-potatoes').active,lookup('salmon-potatoes').total],[20,40]);
  assert.deepEqual([lookup('chicken-wok').active,lookup('chicken-wok').total],[15,25]);
  const quick={...defaults,active:15,total:30};
  const pool=recipes.filter(r=>r.active<=quick.active&&r.total<=quick.total);
  assert.ok(pool.length>=7);
  for(const t of ['Chicken','Pork','Beef','Fish','Vegetarian'])assert.ok(pool.some(r=>r.type===t),t);
  const ids=generatePlan({...quick,dinners:7},[],42,['lemon-chicken']);
  assert.ok(!ids.includes('lemon-chicken'));
  assert.ok(ids.every(id=>pool.some(r=>r.id===id)));
  assert.equal(eligible(defaults).length,249);
});

test('catalogue expansion uses all 26 new ingredient groups and keeps recipes eligible by default',()=>{
  const keys=Object.keys(ingredients);assert.equal(keys.length,126);
  const expanded=recipes.slice(100,140);assert.equal(expanded.length,40);
  for(const id of keys.slice(60,86))assert.ok(expanded.some(r=>r.items.some(i=>i.id===id)),id);
  for(const r of expanded)assert.ok(r.active<=30&&r.total<=45,r.id);
});
test('new ingredient groups match observed fixed packages, not prepared or incompatible products',()=>{
  const price={price:20,is_advertised:true,is_campaign:false,starting_at:'2026-12-27',ending_at:'2026-12-31'};
  const p=(id,name,underline,department,extra={})=>({id,name,underline,department:{name:department},prices:[price],...extra});
  const products=[
    p(1,'KYLLINGELÅRFILET','400 GR. / REMA 1000','Kød, fisk & fjerkræ'),
    p(2,'SKINKE I TERN','300 GR. / FRILANDSGRIS','Kød, fisk & fjerkræ'),
    p(3,'RØDSPÆTTEFILETER','300 GR. / NATUREL','Frost'),
    p(4,'FERSK MØRKSEJFILET','225 GR. / SÆSONFISK, DANSK','Kød, fisk & fjerkræ'),
    p(5,'HAKKET GRØNKÅL','500 GR. / SØNDERJYDSK, ØKO','Frost'),
    p(6,'ØKO PLANTEHAK','300 GR. / NATURLI','Kød, fisk & fjerkræ'),
    p(7,'ØKO. HOKKAIDO','1 STK. / DANMARK KL. 1','Frugt & grønt'),
    p(8,'GNOCCHI','500 GR. / DI MARIA','Køl'),
    p(9,'FULDKORN PIZZADEJ','400 GR. / HUMLUM','Køl'),
    p(10,'HYTTEOST 1,5%','450 GR. / MAMMEN','Ost m.v.'),
    p(11,'MOZZARELLA','125 GR.','Ost m.v.'),
    p(12,'MOZZARELLA','400 GR. / KAROLINES KØKKEN, REVET','Ost m.v.'),
    p(13,'KOLDRØGET LAKS','180 GR.','Køl',{is_batch_item:true}),
    p(14,'KYLLINGELÅRFILET','400 GR. / MARINERET','Kød, fisk & fjerkræ'),
    p(15,'RØDSPÆTTEFILETER','300 GR. / PANERET','Frost'),
    p(16,'GNOCCHI','500 GR.','Nemt & hurtigt'),
    p(17,'ØKO. RØDBEDER','100 GR. / VEJ SELV','Frugt & grønt',{is_weight_item:true}),
    p(18,'FALAFEL','300 GR. / HÄLSANS KÖK, VEGANSK','Frost'),
    p(19,'NATUREL FLØDEOST','150 GR. / BUKO','Ost m.v.')
  ];
  assert.equal(normalizeProducts(products,'2026-12-25').length,0);
  assert.equal(normalizeProducts(products,'2027-01-01').length,0);
  assert.deepEqual(normalizeProducts(products,'2026-12-28').map(o=>o.ingredientId),
    ['chickenThigh','dicedPork','plaice','saithe','kaleFrozen','plantMince','pumpkin','gnocchi','pizzaDough','cottage','mozzarella','breadedPlaice','falafel','creamCheese']);
});
test('shopping basket follows household route, with alphabetic names within each category',()=>{
  const plan=['chicken-naan-pizza','plant-mince-gnocchi','falafel-naan-cauliflower','chicken-pakchoi-soup'];
  const basket=buildBasket(plan,4,[],date);
  assert.deepEqual([...new Set(basket.map(x=>x.category))],SHOPPING_CATEGORY_ORDER);
  assert.deepEqual(SHOPPING_CATEGORY_ORDER,['Bread','Produce','Meat & fish','Plant-based','Pantry','Frozen','Chilled','Dairy & eggs']);
  for(const category of SHOPPING_CATEGORY_ORDER){
    const names=basket.filter(b=>b.category===category).map(b=>b.name);
    assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'da')));
  }
});

test('confirmed weigh-yourself produce and fixed-size batch packs use catalogue rates without inventing weight or pack sizes',()=>{
  const price={price:4,is_advertised:true,starting_at:'2026-12-17',ending_at:'2026-12-26',compare_unit:'kg',compare_unit_price:4};
  const cabbage={id:306516,name:'RØDKÅL',underline:'1 KG. / "VEJ SELV" DANMARK KL.1',department:{name:'Frugt & grønt'},is_weight_item:true,prices:[price]};
  const salmon={id:412498,name:'KOLDRØGET LAKS',underline:'180 GR.',department:{name:'Køl'},is_batch_item:true,prices:[{...price,price:30,compare_unit_price:166.67,max_quantity:6,price_over_max_quantity:49.95}]};
  const wraps={id:102831,name:'FULDKORNSTORTILLAS',underline:'370 GR. / TEX MEX',department:{name:'Kolonial'},prices:[{...price,price:12.45,is_advertised:false,compare_unit_price:33.65}]};
  const matched=normalizeProducts([cabbage,salmon,wraps],date);
  assert.deepEqual(matched.map(x=>x.ingredientId),['cabbage','smokedSalmon','wraps']);
  assert.equal(matched[0].weightBased,true);
  assert.equal(matched[1].size,180);assert.equal(matched[1].max,6);
  assert.equal(matched[2].size,6);assert.equal(matched[2].unit,'pcs');
  const basket=buildBasket(['chicken-wraps','pork-tacos'],4,matched,date);
  const c=basket.find(x=>x.ingredientId==='cabbage'),w=basket.find(x=>x.ingredientId==='wraps');
  assert.equal(c.qty,600);assert.equal(c.cost,4);assert.equal(c.packs,1);assert.equal(c.weightBased,true);
  assert.equal(w.qty,16);assert.equal(w.packs,3);assert.equal(w.cost,37.35);
  assert.equal(normalizeProducts([cabbage,salmon], '2026-12-27').length,0);
  assert.equal(normalizeProducts([{...wraps,underline:'320 GR.'},{...wraps,id:12},{...cabbage,prices:[{...price,compare_unit_price:5}]},{...cabbage,underline:'1 KG.'},{...salmon,prices:[{...salmon.prices[0],compare_unit_price:99}]}],date).length,0);
  assert.throws(()=>validateOffer({...deal,weightBased:true}));
});

test('targeted basket refinement uses more distinct real offers, avoids fallback items and honors constraints',()=>{
  const offerIds=['eggs','cabbage','potato','onion','pork','kaleFrozen','chickenMince','chicken','smokedSalmon','plaice','shrimp','rye'];
  const priceList=Object.entries(ingredients).filter(([id])=>!['sweetpotato','pita','wraps'].includes(id)).map(([id,i])=>({id:'fixture-'+id,ingredientId:id,product:i.name,size:i.size,unit:i.unit,price:offerIds.includes(id)?i.price*0.65:i.price,source:offerIds.includes(id)?'REMA':'REMA regular',from:date,until:date}));
  // Give each advertised pack a known non-offer comparison, rather than
  // requiring high offer counts even when savings cannot be verified.
  for(const id of offerIds){const i=ingredients[id];priceList.push({id:'regular-'+id,ingredientId:id,product:i.name,size:i.size,unit:i.unit,price:i.price,source:'REMA regular',from:date,until:date});}
  const prefs={...s,firstDinnerDate:date,avoided:['chicken-wraps']};
  const plan=generatePlan(prefs,priceList,42,['pork-meatballs']);
  const m=metrics(plan,prefs,priceList);
  assert.equal(plan.length,7);assert.equal(new Set(plan).size,7);assert.ok(plan.includes('pork-meatballs'));assert.ok(!plan.includes('chicken-wraps'));
  assert.ok(m.offerCount>=7,`only ${m.offerCount} distinct offers`);assert.ok(m.offerSavings>0);
  assert.equal(m.estimateCount,0);
  assert.ok(m.total<=prefs.budget);
  assert.ok(plan.some(id=>recipes.find(r=>r.id===id).type==='Fish'));assert.ok(plan.some(id=>recipes.find(r=>r.id===id).type==='Vegetarian'));
  assert.deepEqual(generatePlan(prefs,priceList,42,['pork-meatballs']),plan);
});

test('v0.5 catalogue covers new, convenience and seasonal grocery groups',()=>{
  const keys=Object.keys(ingredients).slice(86);
  assert.equal(keys.length,40);
  assert.equal(recipes.filter(r=>r.convenience).length,24);
  for(const id of keys)assert.ok(recipes.slice(140).some(r=>r.items.some(i=>i.id===id)),id);
  for(const r of recipes.slice(140)){assert.ok(r.active<=30&&(r.id==='whole-chicken-roast'||r.total<=45),r.id);assert.ok(r.items.length>=3,r.id);}
  for(const id of ['fishMince','shrimp','pumpkin'])assert.ok(recipes.filter(r=>r.items.some(i=>i.id===id)).length>=5,id);
});
test('substitutions have stable identities, changed shopping ingredients and family preferences',()=>{
  const variants=recipes.filter(r=>r.variantOf);
  assert.equal(variants.length,13);
  for(const v of variants){
    const base=recipes.find(r=>r.id===v.variantOf);assert.ok(base&&!base.variantOf,v.id);
    assert.equal(v.type,base.type);
    assert.notDeepEqual(v.items,base.items);
    assert.notDeepEqual(v.steps,base.steps);
  }
  const base='cod-tray',variant='haddock-cod-tray-variant';
  assert.equal(recipeFamily(variant),base);assert.equal(familyPreference([base],variant),true);
  assert.equal(eligible({...s,avoided:[variant]}).some(r=>recipeFamily(r.id)===base),false);
  assert.ok(buildBasket([variant],4,[],date).some(x=>x.key==='haddock'));
  assert.ok(!buildBasket([variant],4,[],date).some(x=>x.key==='cod'));
  assert.equal(recentMealWeights([{startDate:'2026-12-20',recipes:[variant]}],date).get(base),48);
});
test('generation, pinning and swaps never schedule two versions of the same family',()=>{
  const base='cod-tray',variant='haddock-cod-tray-variant';
  const variantOffer={id:'haddock',ingredientId:'haddock',product:'KULLERFILET',size:500,unit:'g',price:5,source:'REMA',from:date,until:date};
  const pref={...s,dinners:3};
  const selected=generatePlan(pref,[variantOffer],5,[variant,base]);
  assert.ok(selected.includes(variant));assert.ok(!selected.includes(base));
  assert.equal(new Set(selected.map(recipeFamily)).size,selected.length);
  const other=selected.find(id=>id!==variant);
  assert.ok(alternatives(selected,other,pref,[variantOffer]).every(r=>recipeFamily(r.id)!==base));
  const onlyTwoFamilies={...s,dinners:3,avoided:recipes.filter(r=>!['cod-tray','haddock-cod-tray-variant','lemon-chicken'].includes(r.id)).map(r=>r.id)};
  assert.throws(()=>generatePlan(onlyTwoFamilies,[],9),/Only 2 distinct meals/);
  const variantFamily=[base,variant],onlyVariantFamily={...s,dinners:3,avoided:recipes.filter(r=>!variantFamily.includes(r.id)&&!['lemon-chicken','tuna-pasta'].includes(r.id)).map(r=>r.id)};
  const selectedFromOffer=generatePlan(onlyVariantFamily,[variantOffer],42);
  assert.ok(selectedFromOffer.includes(variant));
  assert.ok(!selectedFromOffer.includes(base));
});
test('v0.5 catalogue matches convenience and fresh items conservatively, with real kit counts',()=>{
  const price={price:20,is_advertised:true,starting_at:date,ending_at:date};
  const p=(id,name,underline,department,extra={})=>({id,name,underline,department:{name:department},prices:[price],...extra});
  const products=[
    p(1,'BROCCOLI','1 STK.','Frugt & grønt'),p(2,'BROCCOLI','400 GR.','Frost'),
    p(3,'ØKO. GRØNKÅL','400 GR.','Frugt & grønt'),p(4,'GRØNKÅL','450 GR.','Frost'),
    p(5,'VANNAMEI REJER RÅ','200 GR.','Frost'),p(6,'VANNAMEI REJER KOGTE','200 GR.','Frost'),
    p(7,'POMMES FRITES','1000 GR.','Frost'),p(8,'PIZZA MARGHERITA','640 GR.','Frost'),
    p(9,'KARTOFFEL RØSTI','600 GR.','Frost'),p(10,'PIZZADEJ','275 GR.','Frost'),
    p(11,'KYLLINGENUGGETS','600 GR.','Frost'),p(12,'NUGGETS','270 GR. / VEGANSK','Frost'),
    p(102515,'ITALIAN LASAGNE','262 GR. / KNORR DINNER KIT','Kolonial'),
    p(102520,'ITALIAN LASAGNETTE','273 GR. / KNORR DINNER KIT','Kolonial'),
    p(13,'ITALIAN LASAGNE','1 STK. / UNKNOWN','Kolonial'),
    p(14,'LASAGNE','400 GR.','Frost'),p(15,'LASAGNEPLADER','500 GR.','Kolonial'),
    p(16,'LETMÆLK 1,5% FEDT','1 LTR.','Mejeri'),
    p(17,'LASAGNE BOLOGNESE','1000 GR.','Køl'),p(18,'MEDISTER','500 GR.','Kød, fisk & fjerkræ'),
    p(19,'RØGET MEDISTER','345 GR.','Køl'),p(20,'FINTHAKKET FISKEFARS','400 GR.','Kød, fisk & fjerkræ')
  ];
  const matched=normalizeProducts(products,date);
  const ids=new Set(matched.map(x=>x.ingredientId));
  for(const id of ['broccoliFresh','broccoli','kaleFresh','kaleFrozen','shrimpRaw','shrimp','fries','pizzaMargherita','rosti','chickenNuggets','knorrLasagne','knorrLasagnette','lasagneSheets','milk','chilledLasagne','medister','fishMince'])assert.ok(ids.has(id),id);
  assert.ok(!matched.some(x=>/rema-(10|12|13|14|19)-/.test(x.id)));
  const kit=matched.find(x=>x.ingredientId==='knorrLasagne');assert.deepEqual([kit.size,kit.unit],[1,'pcs']);
  const basket=buildBasket(['knorr-lasagne-cabbage'],4,matched,date);
  assert.equal(basket.find(x=>x.ingredientId==='knorrLasagne').packs,1);
  assert.equal(basket.find(x=>x.ingredientId==='milk').qty,300);
  assert.ok(basket.some(x=>x.ingredientId==='beef'));assert.ok(basket.some(x=>x.ingredientId==='cheese'));
});
test('variable-weight tenderloin uses a verified reference pack and rate, not a fictional fixed pack',()=>{
  const price={price:47.94,is_advertised:false,starting_at:date,ending_at:date,compare_unit:'kg',compare_unit_price:79.9};
  const p={id:400610,name:'GRISEMØRBRAD',underline:'0.6 KG. / REMA 1000',department:{name:'Kød, fisk & fjerkræ'},prices:[price],is_weight_item:true};
  const [offer]=normalizeProducts([p],date);
  assert.deepEqual([offer.ingredientId,offer.size,offer.weightBased],['tenderloin',600,true]);
  assert.equal(validateOffer(offer).weightBased,true);
  assert.equal(buildBasket(['tenderloin-mushroom-rice'],4,[offer],date).find(x=>x.ingredientId==='tenderloin').cost,47.94);
  assert.equal(normalizeProducts([{...p,id:42}],date).length,0);
  assert.equal(normalizeProducts([{...p,prices:[{...price,compare_unit_price:82}]}],date).length,0);
});

test('whole chicken uses its own verified product and realistic oven time; defaults still exclude it',()=>{
  const r=recipes.find(r=>r.id==='whole-chicken-roast');
  assert.equal(r.active,25);assert.equal(r.total,95);
  assert.ok(!eligible(s).some(x=>x.id===r.id));
  assert.ok(eligible({...s,total:95}).some(x=>x.id===r.id));
  const price={price:39,is_advertised:true,starting_at:date,ending_at:date};
  const p={id:404969,name:'HEL KYLLING',underline:'1350 GR. / REMA 1000',department:{name:'Kød, fisk & fjerkræ'},prices:[price]};
  const offers=normalizeProducts([p,{...p,id:250055,name:'HELE KYLLINGELÅR'}],date);
  assert.equal(offers.length,1);assert.equal(offers[0].ingredientId,'wholeChicken');
  const basket=buildBasket([r.id],4,offers,date);
  const item=basket.find(b=>b.ingredientId==='wholeChicken');
  assert.equal(item.packs,1);assert.equal(item.cost,39);assert.equal(item.source,'REMA');
  assert.equal(buildBasket([r.id],8,offers,date).find(b=>b.ingredientId==='wholeChicken').packs,2);
});
test('nuggets with fries is a convenience variant and frozen green beans have expanded coverage',()=>{
  const r=recipes.find(x=>x.id==='nuggets-fries-green-beans');
  assert.ok(r.convenience);assert.equal(recipeFamily(r.id),'nuggets-wedges-slaw');
  assert.ok(['chickenNuggets','fries','greenBeans'].every(id=>r.items.some(i=>i.id===id)));
  assert.equal(recipes.filter(r=>r.items.some(i=>i.id==='greenBeans')).length,16);
  assert.ok(eligible(s).some(x=>x.id===r.id));
});

test('new everyday staples and three frozen soups match compatible products only',()=>{
  const price={price:20,is_advertised:true,starting_at:date,ending_at:date};
  const p=(id,name,underline,department='Frost')=>({id,name,underline,department:{name:department},prices:[price]});
  const products=[
    p(410873,'BACON I SKIVER','150 GR. / REMA 1000','Køl'),
    p(410962,'HOTDOG PØLSER','500 GR. / REMA 1000','Køl'),
    p(414548,'BAYERSKE PØLSER','375 GR. / STEFF HOULBERG','Køl'),
    p(412377,'RAVIOLI','200 GR. / PASTA DI MARIA, BURRATA & CITRONSKAL','Køl'),
    p(44206,'FORÅRSRULLER','800 GR. / DALOON, TIL PANDE'),
    p(404983,'KYLLINGEUNDERLÅR','700 GR. / REMA 1000','Kød, fisk & fjerkræ'),
    p(41160,'OKSEKØDSSUPPE','1000 GR. / REMA 1000'),
    p(41120,'OKSEKØDSUPPE','1000 GR. / MOU'),
    p(41161,'HØNSEKØDSSUPPE','1000 GR. / REMA 1000'),
    p(41125,'HØNSEKØDSUPPE','1000 GR. / MOU'),
    p(41165,'KØD- OG MELBOLLER','1000 GR. / REMA 1000'),
    p(41116,'KØD OG MELBOLLER','900 GR. / MOU'),
    p(41140,'TOMATSUPPE','1000 GR. / MOU'),
    p(41157,'TOMATSUPPE','800 GR. / MOU, ØKO.'),
  ];
  const matched=normalizeProducts(products,date);
  assert.deepEqual(new Set(matched.map(x=>x.ingredientId)),new Set(['baconSlices','sausages','cheeseRavioli','springRolls','chickenDrumsticks','beefSoupFrozen','chickenSoupFrozen','soupDumplings','tomatoSoupFrozen']));
  for(const [product,group] of [[products[6],'beefSoupFrozen'],[products[7],'beefSoupFrozen'],[products[8],'chickenSoupFrozen'],[products[9],'chickenSoupFrozen'],[products[10],'soupDumplings'],[products[11],'soupDumplings']]){
    assert.equal(normalizeProducts([product],date)[0]?.ingredientId,group);
  }
  const rejected=[
    p(1,'BACON I SKIVER','150 GR. / FÆRDIGSTEGT','Køl'),
    p(2,'HOTDOG PØLSER','300 GR. / KYLLING','Køl'),
    p(3,'RAVIOLI','200 GR. / MED OKSEKØD','Køl'),
    p(4,'RAVIOLI','200 GR. / PASTA DI MARIA','Køl'),
    p(5,'FORÅRSRULLER','800 GR. / DALOON, TIL PANDE, VEGETARISK'),
    p(6,'FORÅRSRULLER','800 GR. / UKENDT'),
    p(7,'KYLLINGEUNDERLÅR','700 GR. / BBQ','Kød, fisk & fjerkræ'),
    p(8,'TOMATSUPPE','1000 GR. / PULVER','Kolonial'),
    p(9,'HØNSEKØDSSUPPE','1000 GR.','Køl'),
    p(10,'OKSEKØDSSUPPE','1000 GR. / MED KØD- OG MELBOLLER'),
    p(11,'KØDBOLLER','700 GR. / MOU')
  ];
  assert.deepEqual(normalizeProducts(rejected,date),[]);
  for(const [id,group] of [['frozen-beef-soup-dumplings','beefSoupFrozen'],['frozen-chicken-soup-egg-noodles','chickenSoupFrozen'],['frozen-tomato-soup-chicken','tomatoSoupFrozen']]){
    const r=recipes.find(x=>x.id===id);
    assert.ok(r.convenience&&r.type!=='Vegetarian'&&!r.variantOf);
    assert.ok(eligible(s).some(x=>x.id===id));
    const item=buildBasket([id],4,matched,date).find(x=>x.key===group);
    assert.equal(item.qty,1000);assert.equal(item.packs,1);assert.equal(item.source,'REMA');
  }
  const newRecipes=recipes.slice(-8);
  assert.ok(newRecipes.every(r=>!r.variantOf&&eligible(s).some(x=>x.id===r.id)));
});
