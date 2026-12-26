// Reproduce the engine-review comparison against one fixed, normalized price list.
// Usage: node scripts/benchmark.mjs [snapshot.json] [baseline-public-directory] [runs]
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import * as current from '../public/planner.js';
import {recipes as currentRecipes} from '../public/recipes.js';

const [snapshotFile='tests/fixtures/price-review-2026-12-26.json',baselineDir,runs='30']=process.argv.slice(2);
const snapshot=JSON.parse(fs.readFileSync(snapshotFile,'utf8'));
const trials=Number(runs);assert.ok(Number.isInteger(trials)&&trials>0&&trials<=1000);
const processed=new Set(['medister','sausages','baconSlices','pizzaPepperoni','pizzaHam','chickenNuggets','chilledLasagne']);
const cents=n=>Math.round(n*100),average=(rows,key)=>+(rows.reduce((n,x)=>n+x[key],0)/rows.length).toFixed(2);
const normalized=snapshot.offers.map(current.compatiblePrice).filter(Boolean);
const reference=(offers,ingredientId,qty)=>current.optimizePacks(offers.filter(o=>o.ingredientId===ingredientId).flatMap(o=>o.source==='REMA regular'?[o]:o.max!=null&&Number.isFinite(o.overPrice)&&o.overPrice>o.price?[{...o,price:o.overPrice,max:null,overPrice:null,source:'Above offer limit'}]:[]),qty);

function verifyBasket(basket,ids,recipeList,settings,offers){
  // Recompute the required amounts from recipe data, not from the basket itself.
  const needed=new Map();
  for(const id of ids)for(const item of recipeList.find(r=>r.id===id).items){
    const amount=item.qty*settings.people/4;
    const qty=basket.find(b=>b.ingredientId===item.id).unit==='pcs'?Math.ceil(amount):Math.ceil(amount/5)*5;
    needed.set(item.id,(needed.get(item.id)||0)+qty);
  }
  assert.equal(needed.size,basket.length);
  for(const item of basket){
    assert.equal(item.qty,needed.get(item.ingredientId));
    let amount=0,cost=0;const caps=new Map();
    for(const p of item.purchase){
      amount+=p.packs*p.size;cost+=p.packs*cents(p.price);
      assert.equal(cents(p.cost),p.packs*cents(p.price));
      if(p.source==='Estimate')continue;
      const source=offers.find(o=>o.id===p.id&&o.ingredientId===item.ingredientId&&o.size===p.size&&o.unit===p.unit);
      assert.ok(source,'Unknown selected SKU '+p.id);
      assert.ok(current.inPeriod(source,settings.date));
      if(p.source==='Above offer limit')assert.equal(p.price,source.overPrice);
      else {
        assert.equal(p.price,source.price);
        if(source.max!=null){
          const sku=current.skuFor(source)||source.id;
          caps.set(sku,(caps.get(sku)||0)+p.packs);
          assert.ok(caps.get(sku)<=source.max);
        }
      }
    }
    assert.ok(amount>=item.qty);assert.equal(amount,item.purchased);assert.equal(cost,cents(item.cost));
  }
}

function run(label,engine,recipeList,offers,verify=false){
  const settings={...engine.defaultSettings(),date:snapshot.date,firstDinnerDate:snapshot.date},rows=[],counts=new Map();
  for(let seed=1;seed<=trials;seed++){
    const ids=engine.generatePlan(settings,offers,seed);
    const m=engine.metrics(ids,settings,offers),plan=ids.map(id=>recipeList.find(r=>r.id===id));
    assert.equal(ids.length,settings.dinners);assert.equal(new Set(ids.map(engine.recipeFamily)).size,ids.length);
    assert.ok(plan.every(r=>r.active<=settings.active&&r.total<=settings.total));
    assert.equal(cents(m.total),m.basket.reduce((n,b)=>n+cents(b.cost),0));
    if(verify)verifyBasket(m.basket,ids,recipeList,settings,normalized);
    let knownSavings=0,uncompared=0;
    for(const b of m.basket.filter(engine.isOfferPrice)){
      // For the old engine, compare the cost of its actual chosen purchase to the
      // same quantity using the new optimizer with only known non-offer tiers.
      const regular=reference(verify?normalized:offers,b.ingredientId,b.qty);
      if(regular)knownSavings+=Math.max(0,regular.cents-cents(b.cost))/100;else uncompared++;
    }
    if(verify)assert.equal(cents(knownSavings),cents(m.offerSavings));
    for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
    rows.push({checkout:m.total,offers:m.offerCount,knownSavings,uncompared,estimates:m.estimateCount,
      fishVeg:plan.some(r=>r.type==='Fish')&&plan.some(r=>r.type==='Vegetarian'),
      cabbage3:plan.filter(r=>r.items.some(i=>i.id==='cabbage')).length>=3,
      processed2:plan.filter(r=>r.items.some(i=>processed.has(i.id))).length>=2,
      breaded:plan.some(r=>r.items.some(i=>i.id==='breadedPlaice'))});
  }
  return {label,runs:trials,meanCheckout:average(rows,'checkout'),minCheckout:Math.min(...rows.map(r=>r.checkout)),maxCheckout:Math.max(...rows.map(r=>r.checkout)),
    meanOfferGroups:average(rows,'offers'),meanKnownSavings:average(rows,'knownSavings'),meanUncomparedOffers:average(rows,'uncompared'),
    meanEstimates:average(rows,'estimates'),overBudget:rows.filter(r=>r.checkout>settings.budget).length,fishAndVegetarian:rows.filter(r=>r.fishVeg).length,
    cabbageHeavyWeeks:rows.filter(r=>r.cabbage3).length,processedMeatHeavyWeeks:rows.filter(r=>r.processed2).length,
    breadedPlaiceWeeks:rows.filter(r=>r.breaded).length,distinctRecipes:counts.size,mostFrequent:[...counts].sort((a,b)=>b[1]-a[1]).slice(0,3)};
}
const results=[];
if(baselineDir){
  const baseline=await import(pathToFileURL(path.resolve(baselineDir,'planner.js')));
  const {recipes}=await import(pathToFileURL(path.resolve(baselineDir,'recipes.js')));
  results.push(run('v0.5.4 original (known incorrect matching)',baseline,recipes,snapshot.offers));
  results.push(run('v0.5.4 corrected (remove two misclassified SKUs)',baseline,recipes,snapshot.offers.filter(o=>!['43005','41600'].includes(current.skuFor(o)))));
}
results.push(run('v0.6.0',current,currentRecipes,normalized,true));
console.log(JSON.stringify({date:snapshot.date,fetchedAt:snapshot.fetchedAt,priceRows:snapshot.offers.length,results},null,2));
