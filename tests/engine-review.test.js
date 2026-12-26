import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ingredients,recipes} from '../public/recipes.js';
import {buildBasket,normalizeProducts,optimizePacks,metrics,recipeRequirements,scaledQuantity,localDate,addDays,defaultSettings,generatePlan,PRICE_MAPPING_VERSION,recipeById} from '../public/planner.js';
import {freshState,availablePrices,requirementsFor,reconcileOnHand,todayDinner,clearHistory} from '../public/state.js';

const date='2026-12-26';
const pack=(id,size,price,source='REMA regular',extra={})=>({id,ingredientId:'salmon',product:'Laksefilet',size,unit:'g',price,source,from:date,until:date,...extra});
const rate={price:15,is_advertised:true,starting_at:date,ending_at:date,max_quantity:6,price_over_max_quantity:34.95};
const product=(id,name,underline,department='Frost')=>({id,name,underline,department:{name:department},prices:[rate]});

test('verified breaded plaice, shelled edamame and cooked prawn matching fail closed for ambiguous SKUs',()=>{
  const breaded=product(43005,'RØDSPÆTTEFILETER','300 GR. / REMA 1000, DANSKE');
  const plain=product(440038,'RØDSPÆTTEFILETER','400 GR. / REMA 1000','Kød, fisk & fjerkræ');
  const pods=product(41600,'EDAMAME BØNNER','300 GR. / REMA 1000');
  const shrimp=product(43047,'EKSTRA STORE REJER','200 GR. / REMA 1000');
  const shelled=product(42,'EDAMAME BØNNER','300 GR. / UDEN BÆLG');
  const result=normalizeProducts([breaded,plain,pods,shrimp,shelled],date);
  assert.deepEqual(result.map(o=>o.ingredientId),['breadedPlaice','plaice','edamamePods','shrimp','edamame']);
  assert.match(result[0].product,/paneret/);
  assert.deepEqual(normalizeProducts([{...breaded,id:999},{...breaded,underline:'400 GR.'},{...shrimp,id:999},{...pods,id:999}],date),[]);
  assert.equal(normalizeProducts([product(10,'RØDSPÆTTEFILETER','300 GR. / UPANERET')],date)[0]?.ingredientId,'plaice');
  assert.equal(normalizeProducts([product(11,'RØDSPÆTTEFILETER','300 GR. / PANERET')],date)[0]?.ingredientId,'breadedPlaice');
  assert.equal(normalizeProducts([product(12,'PANEREDE RØDSPÆTTEFILETER','300 GR.')],date)[0]?.ingredientId,'breadedPlaice');
  const old={...result[0],ingredientId:'plaice',product:'RØDSPÆTTEFILETER'};
  const oldPods={...result[2],ingredientId:'edamame',product:'EDAMAME BØNNER'};
  const state=freshState();state.snapshot={offers:[old,oldPods]};
  assert.deepEqual(availablePrices(state,date).map(o=>o.ingredientId),['breadedPlaice','edamamePods']);
  const plainBasket=buildBasket(['plaice-pea-rice'],4,[old,...result.slice(1)],date);
  assert.ok(plainBasket.find(b=>b.ingredientId==='plaice').purchase.every(p=>!p.id.startsWith('rema-43005')));
  for(const id of ['rosti-fish-greens','plaice-avocado-burger']){
    const r=recipeById(id);assert.ok(r.convenience);
    assert.ok(r.steps.some(s=>s.includes('panerede rødspættefileter')));
    const item=buildBasket([id],4,[old],date).find(b=>b.ingredientId==='breadedPlaice');
    assert.equal(item.qty,600);assert.equal(item.cost,30);
  }
  assert.equal(recipes.length,250);
  const withPods=recipes.filter(r=>r.items.some(i=>i.id==='edamamePods'));
  assert.equal(withPods.length,2);
  for(const r of withPods){
    assert.ok(r.steps.some(step=>step.includes('kassér bælgene')));
    assert.equal(buildBasket([r.id],4,[oldPods],date).find(b=>b.ingredientId==='edamamePods').packs,2);
  }
  assert.equal(buildBasket(['chicken-edamame-wok'],4,[oldPods],date).find(b=>b.ingredientId==='edamame').source,'Estimate');
  assert.equal(normalizeProducts([product(44,'EDAMAME BØNNER','300 GR. / MED BÆLG')],date)[0]?.ingredientId,'edamamePods');
});

test('mixed salmon packs beat either pack alone; receipt retains size, count, product, SKU and exact amounts',()=>{
  const [big,small]=[pack('rema-43262-REMA-regular',400,63.96),pack('rema-440065-REMA-regular',225,43.95)];
  const result=optimizePacks([big,small],500);
  assert.equal(result.cents,10791);assert.equal(result.purchased,625);
  assert.deepEqual(result.purchase.map(({id,packs,cost})=>[id,packs,cost]),[[big.id,1,63.96],[small.id,1,43.95]]);
});

test('caps do not stack for the same SKU; mixed cap/normal prices and independent caps are itemized',()=>{
  const [a,b,c]=[
    pack('rema-10-REMA-2026-12-01',400,10,'REMA',{max:1,overPrice:50}),
    pack('rema-10-REMA-campaign-2026-12-02',400,11,'REMA campaign',{max:1,overPrice:50}),
    pack('rema-11-REMA-2026-12-01',400,20,'REMA',{max:1}),
  ];
  const result=optimizePacks([a,b,c],1200);
  assert.equal(result.cents,8000);assert.equal(result.purchased,1200);
  assert.equal(result.purchase.filter(p=>p.id.startsWith('rema-10')&&p.source!=='Above offer limit').reduce((n,p)=>n+p.packs,0),1);
  assert.ok(result.purchase.some(p=>p.source==='Above offer limit'&&p.price===50&&p.packs===1));
  assert.equal(optimizePacks([{...a,overPrice:null},{...b,overPrice:null}],800),null);
  const regular=pack('rema-10-REMA-regular-2026-12-01',400,30);
  assert.equal(optimizePacks([a,b,regular,c],1200).cents,6000);
  const two=normalizeProducts([product(30,'RØDSPÆTTEFILETER','300 GR. / PANERET'),product(31,'RØDSPÆTTEFILETER','300 GR. / PANERET')],date);
  assert.equal(two.length,2,'distinct capped SKUs must not be deduplicated');
});

test('purchase savings compare identical required quantities against real normal packs or published above-cap tiers only',()=>{
  const s={...defaultSettings(),date,firstDinnerDate:date};
  const real=pack('rema-1-REMA-regular',500,50),offer=pack('rema-2-REMA',300,14,'REMA',{max:2,overPrice:40});
  const m=metrics(['salmon-potatoes'],s,[real,offer]);
  const x=m.basket.find(b=>b.ingredientId==='salmon');
  assert.ok(x.qty>=400&&x.qty<=600);
  assert.equal(x.cost,28);assert.equal(x.regularCost,x.qty<=500?50:80);assert.equal(x.savings,x.regularCost-x.cost);
  assert.equal(metrics(['salmon-potatoes'],s,[{...offer,max:null,overPrice:null}]).basket.find(b=>b.ingredientId==='salmon').savings,null);
  assert.equal(metrics(['salmon-potatoes'],s,[{...offer,max:null,overPrice:null},{...real,from:'2026-12-27'}]).uncomparedOffers,1);
});

test('exact mixed-pack optimizer agrees with independent exhaustive enumeration across seeded small baskets',()=>{
  let seed=381;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  for(let trial=0;trial<180;trial++){
    const qty=100+random(700),opts=Array.from({length:1+random(4)},(_,i)=>pack('sku-'+i,50+random(300),1+random(60),'REMA',{max:random(3)||null,overPrice:random(2)?(61+random(50)):null}));
    let best=Infinity;
    function enumerate(index,amount,cost){
      if(index===opts.length){if(amount>=qty)best=Math.min(best,cost);return;}
      const o=opts[index];
      for(let n=0;n<=Math.ceil(qty/o.size);n++){
        const discounted=Math.min(o.max??n,n),above=n-discounted;
        if(above&&!o.overPrice)continue;
        enumerate(index+1,amount+n*o.size,cost+discounted*Math.round(o.price*100)+above*Math.round((o.overPrice??0)*100));
      }
    }
    enumerate(0,0,0);
    const actual=optimizePacks(opts,qty);
    assert.equal(actual?.cents??Infinity,best,'trial '+trial);
    if(actual){
      assert.ok(actual.purchased>=qty);
      assert.equal(actual.purchase.reduce((n,p)=>n+Math.round(p.cost*100),0),best);
      for(const o of opts){const copies=actual.purchase.filter(p=>p.id===o.id&&p.source!=='Above offer limit').reduce((n,p)=>n+p.packs,0);assert.ok(o.max==null||copies<=o.max);}
    }
  }
});

test('shopping list agrees with separately scaled recipes and at-home marks are removed on increased requirements',()=>{
  const ids=['hummus-wraps','shakshuka','lemon-chicken'];
  const needs=recipeRequirements(ids,3);
  assert.equal(needs.eggs,ids.reduce((sum,id)=>sum+recipeById(id).items.filter(i=>i.id==='eggs').reduce((n,i)=>n+Math.ceil(i.qty*3/4),0),0));
  const basket=buildBasket(ids,3,[],date);
  for(const b of basket)assert.equal(b.qty,needs[b.ingredientId]);
  assert.deepEqual(reconcileOnHand(['eggs','chicken','onion'],{eggs:10,chicken:500,onion:100},{eggs:20,chicken:500}),['chicken']);
  assert.deepEqual(reconcileOnHand(['eggs'],{eggs:10},{eggs:9}),['eggs']);
});

test('today is the Copenhagen dinner date, irrespective of shopping date; clearing history preserves household data',()=>{
  const state=freshState();state.settings={...state.settings,date:'2026-12-20',firstDinnerDate:'2026-12-25',people:3};
  state.plan=['hummus-wraps','shakshuka','lemon-chicken'];state.history=[{startDate:'2026-12-18',recipes:['pork-tacos']}];
  state.checked=['eggs'];state.onHand=['chicken'];state.pinned=['lemon-chicken'];
  assert.equal(todayDinner(state,localDate(new Date('2026-12-25T23:15:00Z'))).id,'shakshuka');
  assert.equal(todayDinner(state,'2026-12-24'),null);assert.equal(todayDinner(state,'2026-12-28'),null);
  const daily=todayDinner(state,date);
  assert.equal(scaledQuantity(daily.items.find(i=>i.id==='eggs'),3),Math.ceil(daily.items.find(i=>i.id==='eggs').qty*3/4));
  assert.deepEqual(clearHistory(state),{...state,history:[]});assert.equal(state.history.length,1);
});

test('all cabbage recipes explicitly explain compatible substitutions in Danish',()=>{
  for(const r of recipes.filter(r=>r.items.some(i=>i.id==='cabbage'))){
    assert.doesNotMatch(r.name,/spidskål/i);assert.ok(r.steps.some(s=>/spidskål, hvidkål eller rødkål/i.test(s)),r.id);
  }
});

// Exercise the actual browser entrypoint with deterministic network responses.
// No real household or REMA request is used by these regression tests.
test('app renders today, confirms and syncs history clearing, waits for date-valid prices, and rejects concurrent edits',async()=>{
  const state=freshState(),key='b'.repeat(64),nodes=new Map(),handlers={},requests=[];
  const today=localDate(),tomorrow=addDays(today,1);
  state.settings={...state.settings,dinners:3,date:addDays(today,-1),firstDinnerDate:today,avoided:['whole-chicken-roast']};
  state.plan=['shakshuka','fish-fingers-fries','lemon-chicken'];
  state.history=[{startDate:addDays(today,-7),recipes:['pork-tacos','chicken-wraps']}];
  state.pinned=['lemon-chicken'];state.checked=['tomato'];state.onHand=['eggs'];
  const eggPrice={ingredientId:'eggs',product:'Æg',size:10,unit:'pcs',from:state.settings.date,until:state.settings.date};
  state.snapshot={date:state.settings.date,fetchedAt:new Date().toISOString(),mappingVersion:PRICE_MAPPING_VERSION,catalogueMode:'full',offers:[
    {...eggPrice,id:'egg-offer',price:15,source:'REMA'},
    {...eggPrice,id:'egg-regular',price:25,source:'REMA regular'},
    {...eggPrice,id:'passata-offer',ingredientId:'passata',product:'Passata',size:500,unit:'g',price:40,source:'REMA'},
    {...eggPrice,id:'passata-regular',ingredientId:'passata',product:'Passata',size:500,unit:'g',price:10,source:'REMA regular'}
  ]};
  const node=selector=>{
    if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',open:false,dataset:{},classList:{toggle(){},add(){},remove(){}},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});
    return nodes.get(selector);
  };
  let saved=JSON.stringify({data:state,key,revision:1,pending:false}),shared=structuredClone(state),revision=1,answer=false;
  let formValues={},priceResolver=null,priceRejecter=null;
  const mocks={
    localStorage:{getItem(){return saved},setItem(_,v){saved=v}},
    document:{querySelector:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>handlers[name]=fn,visibilityState:'visible'},
    window:{addEventListener(){},scrollTo(){}},
    location:{hash:'#plan',protocol:'http:',href:'http://localhost/#plan',replace(){}},
    FormData:class{get(n){return formValues[n]??null}},
    confirm:()=>answer,
    fetch:async(url,options)=>{
      requests.push({url,method:options?.method});
      if(url.startsWith('/api/offers'))return new Promise((resolve,reject)=>{priceResolver=resolve;priceRejecter=reject;});
      if(options?.method==='PUT'){const body=JSON.parse(options.body);assert.equal(body.revision,revision);shared=structuredClone(body.data);revision++;}
      return {status:200,ok:true,json:async()=>({revision,data:shared})};
    },
    setInterval:()=>0,setTimeout:()=>0,clearTimeout:()=>{}
  };
  const old=Object.fromEntries(Object.keys(mocks).map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  for(const [name,value] of Object.entries(mocks))Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const click=(act,value='')=>handlers.click({target:{closest:()=>({dataset:{act,value}})}});
  const read=()=>JSON.parse(saved).data;
  const submit=values=>{formValues={...read().settings,...values};handlers.submit({target:{id:'preferences'},preventDefault(){}});};
  const resolvePrices=async(date,offers=[])=>{const snap={date,fetchedAt:new Date().toISOString(),mappingVersion:PRICE_MAPPING_VERSION,offers,catalogueMode:'full'};priceResolver({ok:true,json:async()=>snap});await settle();await settle();return snap;};
  try{
    await import('../public/app.js?test=engine-review');
    await settle();
    let todayPanel=node('#main').innerHTML.split('class="aside-card today-card"')[1].split('Simple by design')[0];
    assert.match(todayPanel,/Today’s ingredients/);
    assert.ok(!todayPanel.includes(recipeById('shakshuka').name));
    assert.doesNotMatch(todayPanel,/today-recipe/);
    assert.match(todayPanel,/servings · quantities needed/);
    assert.ok(!todayPanel.includes(recipeById('fish-fingers-fries').name));
    assert.match(todayPanel,/Open shopping list/);
    const html=node('#main').innerHTML;
    assert.ok(html.indexOf('Dinner plan')<html.indexOf('Today’s ingredients'));
    const dailyRows=[...todayPanel.matchAll(/<div class="aside-item"><span class="today-ingredient-name">([^<]+?)(?: <span class="tag">([^<]+)<\/span>)?<\/span>/g)];
    assert.deepEqual(dailyRows.map(m=>m[1]),buildBasket(['shakshuka'],state.settings.people,[],state.settings.date).map(b=>b.name));
    // Only the offer actually selected for the weekly basket is shown, not every available promotion.
    assert.deepEqual(dailyRows.filter(m=>m[2]).map(m=>[m[1],m[2]]),[[ingredients.eggs.name,'Offer']]);
    assert.ok(dailyRows.find(m=>m[1]===ingredients.passata.name&&!m[2]));
    assert.ok(html.includes(recipeById('fish-fingers-fries').name));
    assert.doesNotMatch(html,/>Convenience<\/span>/);
    const top=html.split('plan-price-notice')[1].split('</div>')[0],details=html.split('Simple by design')[1];
    const [year,month,day]=localDate(new Date(state.snapshot.fetchedAt)).split('-');
    assert.ok(top.includes(`${day}.${month}.${year.slice(-2)} · 2 matches · 2 offers`));
    assert.doesNotMatch(top,/REMA:|on offer/);
    assert.match(top,/Refresh prices/);
    assert.doesNotMatch(top,/fallback estimates|Savings vs known/);
    assert.match(details,/fallback estimates/);assert.match(details,/Savings vs known non-offer packs/);
    click('tab','recipes');assert.doesNotMatch(node('#main').innerHTML,/ · Convenience/);
    assert.match(node('#main').innerHTML,/Convenience meals/); // filter stays available
    click('tab','settings');assert.match(node('#main').innerHTML,/REMA catalogue: 2 ingredient matches for/);
    assert.match(node('#main').innerHTML,/Savings vs known non-offer packs/);
    assert.match(node('#main').innerHTML,/fallback estimates/);
    click('tab','plan');
    // Recommended swaps retain their priority; the manual catalogue includes all recipes.
    click('swap','shakshuka');
    const swapHtml=node('#modal-content').innerHTML;
    assert.ok(swapHtml.indexOf('Recommended swaps')<swapHtml.indexOf('Search all recipes'));
    assert.match(swapHtml,/Search 250 recipes/);
    const search=value=>handlers.input({target:{id:'swap-search',value}});
    const results=()=>node('#swap-results').innerHTML;
    assert.equal(node('#swap-count').textContent,'250 recipes · showing 12');
    click('swap-more');assert.equal(node('#swap-count').textContent,'250 recipes · showing 24');
    search(recipeById('shakshuka').name);assert.match(results(),/Current dinner/);assert.match(results(),/disabled>Choose/);
    search(recipeById('fish-fingers-fries').name);assert.match(results(),/Already planned/);
    click('swap-select','shakshuka|fish-fingers-fries');assert.deepEqual(read(),state);
    search('HEL OVNSTEGT KYLLING');assert.match(results(),/whole-chicken-roast/);
    assert.match(results(),/Exceeds your time limits · Excluded from automatic plans/);
    click('swap-select','shakshuka|whole-chicken-roast');assert.deepEqual(read(),state); // declined override
    search('grønne bønner');assert.match(results(),/recipe|swap-item/);
    search('xyz-no-recipe');assert.match(results(),/No recipes match/);assert.equal(node('#swap-more').hidden,true);
    click('close');
    // History cancellation is a no-op; confirmation persists/syncs only history.
    click('history');assert.match(node('#modal-content').innerHTML,/Clear history/);
    assert.match(node('#modal-content').innerHTML,/history-meal/);
    click('clear-history');assert.equal(read().history.length,1);
    answer=true;click('clear-history');await settle();
    assert.deepEqual(read(),{...state,history:[]});assert.deepEqual(shared.history,[]);assert.equal(JSON.parse(saved).key,key);
    assert.match(node('#modal-content').innerHTML,/No previous plans yet/);click('close');
    // Raising servings alone clears an inadequate at-home acknowledgment, but preserves the plan.
    click('tab','settings');submit({people:8});await settle();
    assert.deepEqual(read().plan,state.plan);assert.deepEqual(read().onHand,[]);assert.equal(read().settings.people,8);
    // Changing date plus plan-generating limits must not save/generate before the date-valid snapshot.
    const before=read();
    submit({date:tomorrow,firstDinnerDate:tomorrow,dinners:4});await settle();
    assert.deepEqual(read(),before);assert.ok(requests.some(r=>r.url.includes('date='+tomorrow)));
    const offer=pack('new-date',500,5,'Manual',{ingredientId:'chicken',product:'Kylling',from:tomorrow,until:tomorrow});
    const snapshot=await resolvePrices(tomorrow,[offer]);assert.equal(read().settings.date,tomorrow);assert.equal(read().plan.length,4);assert.deepEqual(read().snapshot,snapshot);assert.ok(read().plan.includes('lemon-chicken'));
    click('tab','plan');assert.match(node('#main').innerHTML,/No dinner scheduled for today/);
    // Date-only update reschedules and refreshes but does not choose new dinners.
    const nextDate=addDays(tomorrow,1),beforeReschedule=read().plan;
    click('tab','settings');submit({date:nextDate,firstDinnerDate:nextDate});await settle();assert.deepEqual(read().plan,beforeReschedule);
    await resolvePrices(nextDate);assert.deepEqual(read().plan,beforeReschedule);
    // A concurrent edit (same-device or an arriving household revision) invalidates a delayed generation.
    const delayed=addDays(nextDate,1);submit({date:delayed,firstDinnerDate:delayed,dinners:5});await settle();
    click('tab','plan');click('pin',read().plan.find(id=>!read().pinned.includes(id)));await settle();
    const afterPin=read();await resolvePrices(delayed);assert.deepEqual(read(),afterPin);
    assert.match(node('#toast').textContent,/changed while prices were loading/);
    // Explicit failure uses only date-valid cached/manual prices and shows fallback status.
    click('tab','settings');submit({date:delayed,firstDinnerDate:delayed,dinners:5});await settle();
    priceRejecter(Error('offline'));await settle();await settle();
    assert.equal(read().settings.date,delayed);assert.equal(read().plan.length,5);assert.match(node('#main').innerHTML,/Could not refresh REMA prices/);
    // An intentional override updates the actual household dinner and shopping basket.
    click('tab','plan');const replaced=read().pinned[0],beforeSwap=read();
    click('swap',replaced);search('hel ovnstegt kylling');
    assert.match(results(),/whole-chicken-roast/);
    answer=true;click('swap-select',replaced+'|whole-chicken-roast');await settle();
    const afterSwap=read();
    assert.deepEqual(afterSwap.plan,beforeSwap.plan.map(id=>id===replaced?'whole-chicken-roast':id));
    assert.deepEqual(afterSwap.pinned,beforeSwap.pinned.filter(id=>id!==replaced));
    assert.deepEqual(afterSwap.checked,[]);assert.deepEqual(afterSwap.settings,beforeSwap.settings);
    assert.deepEqual(shared,afterSwap);assert.equal(node('#modal').open,false);
    assert.match(node('#main').innerHTML,/Some planned meals exceed your time limits/);
    click('tab','shopping');assert.ok(node('#main').innerHTML.includes(ingredients.wholeChicken.name));
    // Regenerate keeps dates, pins and history. New plan defaults to today and saves chosen dates.
    click('tab','plan');assert.match(node('#main').innerHTML,/>Regenerate<\/button>/);
    assert.match(node('#main').innerHTML,/>New plan<\/button>/);
    click('regenerate');await settle();
    const regenerated=read();
    assert.deepEqual(regenerated.settings,afterSwap.settings);
    assert.deepEqual(regenerated.history,afterSwap.history);
    assert.deepEqual(regenerated.pinned,afterSwap.pinned);
    assert.ok(regenerated.pinned.every(id=>regenerated.plan.includes(id)));
    click('new-plan');const newPlanModal=node('#modal-content').innerHTML;
    assert.equal((newPlanModal.match(new RegExp('value="'+today+'"','g'))||[]).length,2);
    assert.match(newPlanModal,/including any remaining dinners/);
    click('close');assert.deepEqual(read(),regenerated);
    click('new-plan');formValues={date:today,firstDinnerDate:tomorrow};
    handlers.submit({target:{id:'new-plan-form'},preventDefault(){}});await settle();
    assert.deepEqual(read(),regenerated);
    const newSnapshot=await resolvePrices(today);
    const newPlan=read();
    assert.equal(newPlan.settings.date,today);assert.equal(newPlan.settings.firstDinnerDate,tomorrow);
    assert.deepEqual(newPlan.snapshot,newSnapshot);
    assert.deepEqual(newPlan.history[0],{startDate:regenerated.settings.firstDinnerDate,recipes:regenerated.plan});
    assert.deepEqual(newPlan.pinned,[]);assert.deepEqual(newPlan.checked,[]);assert.deepEqual(newPlan.onHand,[]);
    assert.deepEqual(shared,newPlan);
    click('tab','settings');const settingsHtml=node('#main').innerHTML;
    assert.match(settingsHtml,new RegExp('name="date" value="'+today+'"'));
    assert.match(settingsHtml,new RegExp('name="firstDinnerDate" value="'+tomorrow+'"'));


  }finally{
    for(const [name,descriptor] of Object.entries(old)){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});

// The mobile nav must include safe-area clearance, and the daily card must follow the plan.
test('mobile layout keeps bottom clearance and does not reorder the daily card',()=>{
  const css=fs.readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(css,/\.shell\{padding:25px 14px calc\(112px \+ env\(safe-area-inset-bottom,0px\)\)\}/);
  assert.doesNotMatch(css,/today-card\{order:-/);
  assert.match(css,/\.swap-item>div\{flex:1;min-width:0;overflow-wrap:anywhere\}/);
  assert.match(css,/\.swap-item>\.btn\{flex:none;white-space:nowrap;overflow-wrap:normal\}/);
});
