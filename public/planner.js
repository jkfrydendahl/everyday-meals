import { ingredients, recipes } from './recipes.js?v=0.6.2';
export const PRICE_MAPPING_VERSION=7;
export const MAX_TOTAL_TIME=120;
export const defaultSettings = () => {const date=localDate();return {people:4,dinners:7,budget:550,active:30,total:45,date,firstDinnerDate:date,favorite:[],avoided:[]};};
export function localDate(d=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
export const money = n => new Intl.NumberFormat('da-DK',{maximumFractionDigits:2,minimumFractionDigits:0}).format(n)+' kr.';
const recipeIndex=new Map(recipes.map(r=>[r.id,r]));
export const recipeById = id => recipeIndex.get(id);
export const missingRecipeIds = ids => [...new Set(ids.filter(id=>!recipeById(id)))];
export const recipeFamily = id => recipeById(id)?.variantOf || id;
export const familyPreference = (ids,id) => ids.some(x=>recipeFamily(x)===recipeFamily(id));
export function validDate(d) { return typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d; }
export function addDays(date,days){
  if(!validDate(date)||!Number.isInteger(days))throw Error('Invalid calendar date');
  const value=new Date(date+'T12:00:00Z');value.setUTCDate(value.getUTCDate()+days);
  return value.toISOString().slice(0,10);
}
export function daysBetween(earlier,later){
  if(!validDate(earlier)||!validDate(later))return NaN;
  return (Date.parse(later+'T00:00:00Z')-Date.parse(earlier+'T00:00:00Z'))/86400000;
}
// History contains previously planned dinners, not a claim that they were eaten.
export const HISTORY_LIMIT=12;
export function archivePlan(history,startDate,plan){
  if(!plan.length)return history;
  return [{startDate,recipes:[...plan]},...history.filter(w=>w.startDate!==startDate)]
    .sort((a,b)=>b.startDate.localeCompare(a.startDate)).slice(0,HISTORY_LIMIT);
}
export function recentMealWeights(history,startDate){
  const weights=new Map();
  for(const week of history){
    for(const [index,id] of week.recipes.entries()){
      const age=daysBetween(addDays(week.startDate,index),startDate);
      if(age>=1&&age<=14)weights.set(recipeFamily(id),Math.max(weights.get(recipeFamily(id))||0,age<=7?48:28));
    }
  }
  return weights;
}
export function swapScheduledMeals(plan,from,to){
  const a=plan.indexOf(from),b=plan.indexOf(to);
  if(a<0||b<0||a===b)throw Error('Choose a different scheduled dinner.');
  const result=[...plan];[result[a],result[b]]=[result[b],result[a]];
  return result;
}
export const inPeriod = (o,date) => validDate(date) && (!o.from || date>=o.from) && (!o.until || date<=o.until);
export function parsePackage(underline='',name='') {
  // Product package, not arbitrary numbers elsewhere in brand name. Reject weight ranges.
  const t=String(underline).toLowerCase().trim().replace(/,/g,'.');
  if (/^\d+(?:\.\d+)?\s*[-–]\s*\d/.test(t)) return null;
  const m=t.match(/^(\d+(?:\.\d+)?)\s*(kg|gr\.?|g\b|ml\.?|l(?:tr\.?|iter)?\b|stk\.?|st\b)/i);
  if(!m) return null;
  const n=Number(m[1]); if(!(n>0))return null;
  let u=m[2].replace(/\./g,'');
  return u==='kg'?{size:n*1000,unit:'g'}:u==='gr'||u==='g'?{size:n,unit:'g'}:['l','ltr','liter'].includes(u)?{size:n*1000,unit:'ml'}:u==='ml'?{size:n,unit:'ml'}:{size:n,unit:'pcs'};
}
// Keep raw groceries separate from prepared dishes and other departments.
const departments={
  'Meat & fish':/^(kød, fisk & fjerkræ|frost|køl)$/i,
  'Produce':/^frugt & grønt$/i,
  'Frozen':/^frost$/i,
  'Pantry':/^kolonial$/i,
  'Dairy & eggs':/^(mejeri|ost m\.v\.|køl|kolonial)$/i,
  'Bread':/^(brød & bavinchi|frost|kolonial)$/i,
  'Chilled':/^køl$/i,
  'Plant-based':/^(kød, fisk & fjerkræ|frost|køl)$/i
};
const detailRequirements={cheeseRavioli:/burrata & citronskal/i,springRolls:/daloon.*til pande/i,edamame:/uden bælg|bælgede/i,edamamePods:/med bælg|i bælg/i};
const matchers=Object.entries(ingredients).map(([id,i])=>({id,i,pattern:new RegExp(i.match,'i'),reject:i.reject?new RegExp(i.reject,'i'):null}));
export function matchIngredient(name,unit,department='',underline='',packSize) {
  const n=String(name).toLowerCase().trim().replace(/^(økologisk[e]?|øko\.?) +/,'');
  const details=n+' '+String(underline).toLowerCase();
  const d=String(department).trim();
  return matchers.find(({id,i,pattern,reject})=>
    i.unit===unit && departments[i.category]?.test(d) && pattern.test(n) &&
    !(reject&&reject.test(details)) &&
    (!detailRequirements[id]||detailRequirements[id].test(details)) &&
    // The catalogue includes dried pulses (400 g) and canned drained weights (240–252 g).
    // Only confidently match the latter; do not treat dried pulses as ready to eat.
    (!['chickpeas','beans','blackBeans'].includes(id)||(packSize>=150&&packSize<=300))
  )?.id??null;
}
export function isOfferPrice(o){return o?.source==='REMA'||o?.source==='REMA campaign'||o?.source==='Manual'||o?.source==='Mixed offers';}
export const skuFor=o=>String(o?.id||'').match(/^rema-(\d+)-/)?.[1]??null;
// Only this exact frozen 300 g SKU is verified as breaded despite its generic name.
// Also repair old/offline snapshots rather than letting them price plain fish incorrectly.
export function compatiblePrice(o){
  if(skuFor(o)==='41600'){
    // This 300 g pack includes pods. Never price it as 300 g of edible beans.
    return ['edamame','edamamePods'].includes(o.ingredientId)&&o.size===300&&o.unit==='g'&&/^edamame\s?bønner(?: \(med bælg\))?$/i.test(o.product)?{...o,ingredientId:'edamamePods',product:'EDAMAME BØNNER (med bælg)'}:null;
  }
  if(skuFor(o)!=='43005')return o;
  if(o.ingredientId==='plaice'||o.ingredientId==='breadedPlaice'){
    if(o.size===300&&o.unit==='g'&&/^rødspættefileter(?: \(paneret\))?$/i.test(o.product))return {...o,ingredientId:'breadedPlaice',product:'RØDSPÆTTEFILETER (paneret)'};
  }
  return null;
}
export function normalizeProducts(products,date) {
  const result=[];
  for(const p of products) {
    if(p.age_limit || typeof p.name!=='string'||!p.name.trim()||p.name.length>100)continue;
    let pack=parsePackage(p.underline,p.name);
    // Verified against REMA's own 370 g product photo, SKU 102831: six tortillas.
    // Keep this narrow, and fail closed if the product or its weight changes.
    if(p.id===102831&&/^fuldkornstortillas$/i.test(p.name.trim())&&pack?.unit==='g'&&pack.size===370&&!p.is_batch_item&&!p.is_weight_item&&!p.is_self_scale_item)pack={size:6,unit:'pcs'};
    // Identified four-serving Knorr dinner kits: one retail box, not loose pasta.
    // REMA lists the box by weight; match only the confirmed name, SKU, brand, and pack.
    const kit=(p.id===102515&&/^italian lasagne$/i.test(p.name.trim())&&pack?.size===262)||(p.id===102520&&/^italian lasagnette$/i.test(p.name.trim())&&[270,273].includes(pack?.size));
    if(kit&&pack.unit==='g'&&/knorr dinner kit/i.test(p.underline)&&!p.is_weight_item&&!p.is_batch_item&&!p.is_self_scale_item)pack={size:1,unit:'pcs'};
    if(!pack||pack.size>50000||(pack.unit==='pcs'&&!Number.isInteger(pack.size)))continue;
    let id=matchIngredient(p.name,pack.unit,p.department?.name,p.underline,pack.size);
    // Verified label: SKU 41600 contains pods, not 300 g edible shelled beans.
    if(String(p.id)==='41600'){
      if(pack.size!==300||pack.unit!=='g'||p.department?.name!=='Frost'||!/^edamame\s?bønner$/i.test(p.name.trim()))continue;
      id='edamamePods';
    }
    // 43047 package photo shows peeled prawns ready to eat after thawing.
    if(String(p.id)==='43047'){
      if(pack.size!==200||pack.unit!=='g'||!/^frost$/i.test(p.department?.name||'')||!/^ekstra store rejer$/i.test(p.name.trim()))continue;
      id='shrimp';
    }
    if(String(p.id)==='43005'){
      if(id!=='plaice'||pack.size!==300||pack.unit!=='g'||p.department?.name!=='Frost'||!/^rødspættefileter$/i.test(p.name.trim()))continue;
      id='breadedPlaice';
    }else if(id==='plaice'&&p.department?.name==='Frost'){
      // Generic frozen plaice does not establish whether the weight includes breading.
      if(/\bpaneret\b/i.test(p.name+' '+p.underline))id='breadedPlaice';
      else if(!/naturel|upaneret/i.test(p.name+' '+p.underline))continue;
    }
    // Explicit breading in the description is sufficient even if the display name is generic.
    if(!id&&p.department?.name==='Frost'&&pack.unit==='g'&&/^(danske )?rødspættefileter?$/i.test(p.name.trim())&&/\bpaneret\b/i.test(p.underline))id='breadedPlaice';
    if(!id||(['knorrLasagne','knorrLasagnette'].includes(id)&&!kit))continue;
    const weightBased=Boolean(p.is_weight_item||p.is_self_scale_item);
    // Explicit produce sold by weight: a price for a reference kilogram is not a fixed pack.
    // Budget in whole reference kilograms for whole vegetables; the actual scale weight will vary.
    const produceWeight=ingredients[id].category==='Produce'&&pack.unit==='g'&&pack.size===1000&&/vej selv/i.test(p.underline);
    // SKU 400610 supplies a 600 g reference and a corroborated price/kg. Actual tenderloin weight varies.
    const tenderloinWeight=p.id===400610&&id==='tenderloin'&&pack.unit==='g'&&pack.size===600&&!p.is_self_scale_item&&!p.is_batch_item;
    if(weightBased&&!(produceWeight||tenderloinWeight))continue;
    // Campaign/batch products can be fixed packs, but a weight range in the name is ambiguous.
    if((p.is_batch_item||id==='tenderloin')&&/\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?\s*(?:kg|g)\b/i.test(p.name))continue;
    const periods=Array.isArray(p.prices)?p.prices:[];
    for(const period of periods){
      if(!period||typeof period.is_advertised!=='boolean')continue;
      const from=typeof period.starting_at==='string'?period.starting_at.slice(0,10):null,until=typeof period.ending_at==='string'?period.ending_at.slice(0,10):null;
      if(!validDate(from)||!validDate(until)||!inPeriod({from,until},date)||
        !Number.isFinite(period.price)||period.price<=0||period.price>2000||period.deposit>0)continue;
      if(period.max_quantity!=null&&(!Number.isInteger(period.max_quantity)||period.max_quantity<1))continue;
      if(weightBased||p.is_batch_item){
        // Confirm the catalogue's comparison price agrees with the declared unit/weight.
        // Never infer that a variable-weight meat product is a fixed package.
        const compareUnit=pack.unit==='g'?'kg':pack.unit==='ml'?'l':'stk';
        const expected=period.price*(pack.unit==='pcs'?1:1000)/pack.size;
        if(period.compare_unit!==compareUnit||!Number.isFinite(period.compare_unit_price)||Math.abs(period.compare_unit_price-expected)>0.02)continue;
        if(weightBased&&period.max_quantity!=null)continue; // unclear weight-based promotion limit
      }
      const source=period.is_advertised===true?'REMA':period.is_campaign===true?'REMA campaign':'REMA regular';
      const overPrice=Number.isFinite(period.price_over_max_quantity)&&period.price_over_max_quantity>0?period.price_over_max_quantity:null;
      result.push({id:`rema-${p.id}-${source.replaceAll(' ','-')}-${from}`,ingredientId:id,product:String(p.id)==='43005'?'RØDSPÆTTEFILETER (paneret)':String(p.id)==='41600'?'EDAMAME BØNNER (med bælg)':p.name,size:pack.size,unit:pack.unit,price:period.price,from,until,max:period.max_quantity??null,overPrice,source,...(weightBased?{weightBased:true}:{})});
    }
  }
  // Compact equivalent pack choices without throwing away larger packs or quantity-limited offers.
  const unique=new Map(),limitedSkus=new Set(result.filter(o=>o.max!=null).map(skuFor));
  for(const o of result){
    // A cap applies to a SKU, not a whole ingredient group; don't collapse different capped SKUs.
    const key=[o.ingredientId,o.size,o.source,o.max,o.overPrice,Boolean(o.weightBased),limitedSkus.has(skuFor(o))?skuFor(o):''].join('|');
    const prev=unique.get(key);
    if(!prev||o.price<prev.price)unique.set(key,o);
  }
  return [...unique.values()];
}
export function validateOffer(o) {
  if(!o || typeof o!=='object' || !ingredients[o.ingredientId])throw Error('Unknown ingredient ID. Choose an ingredient from the manual offer form.');
  const i=ingredients[o.ingredientId];
  if(typeof o.product!=='string'||!o.product.trim()||o.product.length>100)throw Error('Product name must be 1–100 characters.');
  if(o.unit!==i.unit||!Number.isFinite(o.size)||o.size<=0||o.size>50000||(i.unit==='pcs'&&!Number.isInteger(o.size)))throw Error('Invalid pack size or unit.');
  if(!Number.isFinite(o.price)||o.price<=0||o.price>2000)throw Error('Invalid package price.');
  if(o.from&&!validDate(o.from)||o.until&&!validDate(o.until)||o.from&&o.until&&o.from>o.until)throw Error('Invalid offer dates.');
  if(o.max!=null&&(!Number.isInteger(o.max)||o.max<1))throw Error('Invalid maximum offer quantity.');
  if(o.weightBased!==undefined&&(o.weightBased!==true||o.unit!=='g'||!((i.category==='Produce'&&o.size===1000)||(o.ingredientId==='tenderloin'&&o.size===600))||o.max!=null))throw Error('Invalid weight-based price');
  if(o.overPrice!=null&&(!Number.isFinite(o.overPrice)||o.overPrice<0))throw Error('Invalid price above offer limit.');
  return {...o,id:String(o.id||`manual-${o.ingredientId}-${o.product}-${o.size}`),source:'Manual'};
}
export function packCost(offer,count){
  if(offer.max!=null&&count>offer.max){if(!Number.isFinite(offer.overPrice)||offer.overPrice<=0)return Infinity; return offer.max*offer.price+(count-offer.max)*offer.overPrice;}
  return count*offer.price;
}
// Household shopping route: bread first, chilled extras just before dairy.
export const SHOPPING_CATEGORY_ORDER=['Bread','Produce','Meat & fish','Plant-based','Pantry','Frozen','Chilled','Dairy & eggs'];
const categoryRank=category=>{const rank=SHOPPING_CATEGORY_ORDER.indexOf(category);return rank<0?SHOPPING_CATEGORY_ORDER.length:rank;};
// Reuse this route and Danish alphabetical order in every grocery list.
export const compareShoppingItems=(a,b)=>categoryRank(a.category)-categoryRank(b.category)||a.category.localeCompare(b.category)||a.name.localeCompare(b.name,'da');
// Round the amount for each dinner once. The recipe and daily/weekly lists agree,
// including whole items (eggs, tortillas, kits) at non-four-person serving counts.
export function scaledQuantity(item,people){
  const qty=item.qty*people/4;
  return ingredients[item.id].unit==='pcs'?Math.ceil(qty):Math.ceil(qty/5)*5;
}
export function recipeRequirements(ids,people){
  const needed={};
  for(const id of ids){const r=recipeById(id);if(!r)continue;for(const item of r.items)needed[item.id]=(needed[item.id]||0)+scaledQuantity(item,people);}
  return needed;
}
const cents=n=>Math.round(n*100);
const better=(a,b)=>!b||a.cents<b.cents||a.cents===b.cents&&(a.purchased<b.purchased||a.purchased===b.purchased&&a.dealPacks>b.dealPacks);
const emptyPurchase=()=>({cents:0,purchased:0,dealPacks:0,purchase:[]});
function addPurchase(b,o,packs,price=o.price,source=o.source){
  if(!packs)return b;
  const cost=cents(price)*packs;
  return {cents:b.cents+cost,purchased:b.purchased+packs*o.size,dealPacks:b.dealPacks+(isOfferPrice({source})?packs:0),
    purchase:[...b.purchase,{...o,price,source,packs,cost:cost/100}]};
}
// Each sku may have overlapping dated periods. Evaluate one promotion schedule
// at a time; a cheaper simultaneous regular price can supply the excess, but
// separate promotional periods for the same SKU must never stack their caps.
function skuChoices(group,qty){
  const cap=Math.ceil(qty/group[0].size),choices=[emptyPurchase()];
  const regular=group.filter(o=>!isOfferPrice(o)&&o.max==null).sort((a,b)=>a.price-b.price)[0];
  for(let n=1;n<=cap;n++){
    let best;
    for(const o of group){
      const promo=Math.min(n,o.max??n),remaining=n-promo;
      let part=addPurchase(emptyPurchase(),o,promo);
      if(remaining){
        const above=Number.isFinite(o.overPrice)&&o.overPrice>0?o.overPrice:Infinity;
        if(regular&&regular.price<=above)part=addPurchase(part,regular,remaining);
        else if(Number.isFinite(above))part=addPurchase(part,o,remaining,above,'Above offer limit');
        else continue;
      }
      if(better(part,best))best=part;
    }
    if(best)choices.push(best);
  }
  return choices;
}
// Exact bounded dynamic program. Positive pack prices mean no solution needs
// more than ceil(required/pack size) of any SKU. Cap states at required quantity:
// among completed purchases, cheapest wins, then least waste, then offer use.
export function optimizePacks(options,qty){
  const groups=new Map();
  for(const o of options){
    if(!(o.size>0&&o.price>0))continue;
    const key=(skuFor(o)||o.id)+'|'+o.size+'|'+Boolean(o.weightBased);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(o);
  }
  let states=new Map([[0,emptyPurchase()]]);
  for(const group of groups.values()){
    const candidates=skuChoices(group,qty),next=new Map(states);
    for(const [amount,previous] of states){
      if(amount>=qty)continue;
      for(let index=1;index<candidates.length;index++){
        const choice=candidates[index];
        const purchased=previous.purchased+choice.purchased,cost=previous.cents+choice.cents,dealPacks=previous.dealPacks+choice.dealPacks;
        const key=Math.min(qty,purchased),current=next.get(key);
        if(better({cents:cost,purchased,dealPacks},current))next.set(key,{cents:cost,purchased,dealPacks,purchase:[...previous.purchase,...choice.purchase]});
      }
    }
    states=next;
  }
  return states.get(qty)??null;
}
function priceLookup(offers,date){
  const indexed=new Map(),cache=new Map();
  for(const raw of offers){
    const o=compatiblePrice(raw);
    if(!o||o.unit!==ingredients[o.ingredientId]?.unit||!inPeriod(o,date))continue;
    if(!indexed.has(o.ingredientId))indexed.set(o.ingredientId,[]);indexed.get(o.ingredientId).push(o);
  }
  return (id,qty)=>{
    const i=ingredients[id],key=id+':'+qty;if(cache.has(key))return cache.get(key);
    const base={id,ingredientId:id,product:i.name,size:i.size,unit:i.unit,price:i.price,source:'Estimate'};
    const options=indexed.get(id)||[],actual=optimizePacks(options,qty);
    const selected=actual??addPurchase(emptyPurchase(),base,Math.ceil(qty/base.size));
    // The published price above a purchase cap is a real non-promotional price,
    // not a guessed regular price. Use it as another comparison option, never
    // extrapolate a future/expired price or a generic estimate.
    const reference=options.flatMap(o=>o.source==='REMA regular'?[o]:o.max!=null&&Number.isFinite(o.overPrice)&&o.overPrice>o.price?[{...o,price:o.overPrice,max:null,overPrice:null,source:'Above offer limit'}]:[]);
    const regular=actual&&selected.dealPacks?optimizePacks(reference,qty):null;
    const cost=selected.cents/100,savings=regular?Math.max(0,regular.cents-selected.cents)/100:null;
    const first=selected.purchase[0],source=selected.purchase.length===1?first.source:selected.dealPacks?'Mixed offers':'REMA regular';
    const chosen={...first,source,packs:selected.purchase.reduce((n,p)=>n+p.packs,0),purchase:selected.purchase,purchased:selected.purchased,
      cost,waste:selected.purchased-qty,regularCost:regular?regular.cents/100:null,savings,key:id,ingredientId:id,name:i.name,category:i.category,qty};
    cache.set(key,chosen);return chosen;
  };
}
function basketFor(ids,people,price){
  return Object.entries(recipeRequirements(ids,people)).map(([id,qty])=>price(id,qty));
}
export function buildBasket(ids,people,offers,date){
  if(missingRecipeIds(ids).length)throw Error('Update the app to load all recipes before calculating the shopping list.');
  return basketFor(ids,people,priceLookup(offers,date)).sort(compareShoppingItems);
}
export function metrics(ids,settings,offers){
  const missing=missingRecipeIds(ids);
  // A stale device must never present an incomplete shopping list or use unknown recipes for timing.
  if(missing.length)return {basket:[],total:null,offerCount:0,regularCount:0,estimateCount:0,average:null,missingRecipeIds:missing};
  const basket=buildBasket(ids,settings.people,offers,settings.date);
  return {basket,total:Math.round(basket.reduce((s,x)=>s+x.cost,0)*100)/100,offerCount:basket.filter(isOfferPrice).length,regularCount:basket.filter(x=>!isOfferPrice(x)&&x.source!=='Estimate').length,offerSavings:Math.round(basket.reduce((n,x)=>n+(x.savings??0),0)*100)/100,uncomparedOffers:basket.filter(x=>isOfferPrice(x)&&x.savings===null).length,estimateCount:basket.filter(x=>x.source==='Estimate').length,average:ids.length?Math.round(ids.reduce((s,id)=>s+recipeById(id).active,0)/ids.length):0,missingRecipeIds:[]};
}
export function eligible(settings){return recipes.filter(r=>r.active<=settings.active&&r.total<=settings.total&&!familyPreference(settings.avoided,r.id));}
function mulberry32(a){return()=>{let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
const formats=[['wraps','pita','naan','burgerBuns'],['pizzaDough','pizzaMargherita','pizzaHam','pizzaPepperoni'],['pasta','gnocchi','lasagneSheets','knorrLasagne','knorrLasagnette','chilledLasagne'],['rice'],['noodles','riceNoodles'],['potato','sweetpotato','fries','wedges','rosti'],['bulgur','couscous'],['rye','wholegrainFlutes']];
const dominantVeg=new Set(['cabbage','carrot','broccoli','broccoliFresh','cauliflower','greenBeans','peas','mixedVeg','spinach','spinachFresh','kaleFrozen','kaleFresh','brussels','beetroot','pumpkin','rootVeg','pepper','zucchini','mushrooms','pakChoi','fennel','aubergine','celeriac','saladMix','lettuce','tomato']);
const processedMeat=new Set(['medister','sausages','baconSlices','pizzaPepperoni','pizzaHam','chickenNuggets','chilledLasagne']);
const styles=[/suppe/i,/burger|sandwich|rugbrød/i,/salat|bowl/i,/wok|pande/i,/ovn|fad|gratin/i];
const mealTraits=new Map(recipes.map(r=>[r.id,{
  vegetables:r.items.filter(x=>dominantVeg.has(x.id)&&(ingredients[x.id].unit==='pcs'||x.qty>=150)).map(x=>x.id),
  processed:r.items.some(x=>processedMeat.has(x.id)),
  style:styles.findIndex(pattern=>pattern.test(r.name))
}]));
const mealBases=new Map(recipes.map(r=>[r.id,formats.findIndex(group=>r.items.some(x=>group.includes(x.id)))]));
function makeEvaluator(s,offers,recent){
  const price=priceLookup(offers,s.date);
  return ids=>{
    const basket=basketFor(ids,s.people,price),total=basket.reduce((sum,o)=>sum+o.cost,0);
    const types=ids.map(id=>recipeById(id).type),distinct=new Set(types).size,repeats=types.length-distinct;
    const over=Math.max(0,total-s.budget);
    const vegetarian=types.filter(t=>t==='Vegetarian').length,fish=types.filter(t=>t==='Fish').length;
    const penalty=(vegetarian===0?45:0)+(fish===0?50:0)+Math.max(0,repeats-2)*18;
    const waste=basket.reduce((a,x)=>a+(x.waste/Math.max(1,x.purchased/x.packs)),0);
    const fav=ids.filter(id=>familyPreference(s.favorite,id)).length,recency=ids.reduce((sum,id)=>sum+(recent.get(recipeFamily(id))||0),0);
    const bases=ids.map(id=>mealBases.get(id));
    const convenience=Math.max(0,ids.filter(id=>recipeById(id).convenience).length-2)*18;
    const similar=formats.reduce((sum,_,index)=>sum+Math.max(0,bases.filter(b=>b===index).length-2)*9,0);
    // Reward useful, distinct offer ingredients and trustworthy prices, not extra packs.
    // Cost still matters inside the budget; do not chase discounts on expensive baskets.
    const deals=basket.filter(isOfferPrice).length,estimates=basket.filter(x=>x.source==='Estimate').length;
    const traits=ids.map(id=>mealTraits.get(id)),vegCounts=new Map();
    for(const t of traits)for(const veg of t.vegetables)vegCounts.set(veg,(vegCounts.get(veg)||0)+1);
    const vegetableRepetition=[...vegCounts.values()].reduce((n,count)=>n+Math.max(0,count-2)**2*6,0);
    const styleRepetition=styles.reduce((n,_,i)=>n+Math.max(0,traits.filter(t=>t.style===i).length-2)*9,0);
    const processedRepetition=Math.max(0,traits.filter(t=>t.processed).length-1)*15;
    const proteinRepetition=[...new Set(types)].reduce((n,type)=>n+Math.max(0,types.filter(t=>t===type).length-2)*10,0);
    const savings=basket.reduce((n,x)=>n+Math.min(x.savings??0,x.cost),0);
    return over*5+total*.75+penalty+repeats*5+waste*2-deals*14-savings*.35+estimates*18-fav*8+recency*1.6+similar+convenience+vegetableRepetition+styleRepetition+processedRepetition+proteinRepetition;
  };
}
function orderMeals(ids){const pool=[...ids];let lastType='';const ordered=[];while(pool.length){let i=pool.findIndex(id=>recipeById(id).type!==lastType);if(i<0)i=0;let id=pool.splice(i,1)[0];lastType=recipeById(id).type;ordered.push(id);}return ordered;}
export function generatePlan(s,offers=[],seed=Date.now(),locked=[],history=[]){
  const list=eligible(s),families=new Set(list.map(r=>recipeFamily(r.id))),fixed=[];
  for(const id of locked){if(fixed.length>=s.dinners)break;if(list.some(r=>r.id===id)&&!fixed.some(x=>recipeFamily(x)===recipeFamily(id)))fixed.push(id);}
  if(families.size<s.dinners)throw Error(`Only ${families.size} distinct meals meet your preferences; broaden the time limits or excluded meals.`);
  const rng=mulberry32(seed>>>0),recent=recentMealWeights(history,s.firstDinnerDate||s.date),evaluate=makeEvaluator(s,offers,recent);
  const free=list.map(r=>r.id).filter(id=>!fixed.some(x=>recipeFamily(x)===recipeFamily(id)));
  // Seed the search with several different candidates; the basket score selects the most promising.
  // Stable per-recipe variation keeps "Generate week" useful without drowning out the score.
  const variation=new Map(free.map(id=>[id,rng()*28]));
  const score=ids=>evaluate(ids)+ids.reduce((a,id)=>a+(variation.get(id)||0),0);
  const starters=[];
  for(let n=0;n<180;n++){
    const shuffled=[...free];for(let i=shuffled.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
    const ids=[...fixed],used=new Set(fixed.map(recipeFamily));
    for(const id of shuffled){if(ids.length>=s.dinners)break;const family=recipeFamily(id);if(used.has(family))continue;used.add(family);ids.push(id);}
    const value=score(ids);
    starters.push({ids,value});
  }
  // Improve the best distinct baskets with targeted one-dinner replacements,
  // evaluating the entire consolidated basket (including package rounding).
  starters.sort((a,b)=>a.value-b.value);
  const seen=new Set(),starts=[];
  for(const start of starters){const key=[...start.ids].sort().join('|');if(seen.has(key))continue;seen.add(key);starts.push(start);if(starts.length===3)break;}
  let best=starts[0];
  for(const start of starts){
    let ids=start.ids,value=start.value;
    for(let pass=0;pass<3;pass++){
      let improved=false;
      for(let pos=fixed.length;pos<ids.length;pos++){
        let chosen=ids,chosenValue=value;
        for(const candidate of free){if(candidate===ids[pos]||ids.some((id,i)=>i!==pos&&recipeFamily(id)===recipeFamily(candidate)))continue;const trial=[...ids];trial[pos]=candidate;const v=score(trial);if(v<chosenValue-1e-8){chosen=trial;chosenValue=v;}}
        if(chosen!==ids){ids=chosen;value=chosenValue;improved=true;}
      }
      if(!improved)break;
    }
    if(value<best.value)best={ids,value};
  }
  return orderMeals(best.ids);
}
export function alternatives(ids,current,s,offers,history=[]){const recent=recentMealWeights(history,s.firstDinnerDate||s.date),evaluate=makeEvaluator(s,offers,recent);return eligible(s).filter(r=>r.id!==current&&!ids.some(id=>id!==current&&recipeFamily(id)===recipeFamily(r.id))).map(r=>({recipe:r,score:evaluate(ids.map(id=>id===current?r.id:id))})).sort((a,b)=>a.score-b.score).slice(0,8).map(x=>x.recipe);}
export function quantity(q,unit){if(unit==='pcs')return `${q} stk.`;if(unit==='g'&&q>=1000)return `${Number((q/1000).toFixed(3)).toLocaleString('da-DK')} kg`; if(unit==='ml'&&q>=1000)return `${Number((q/1000).toFixed(3)).toLocaleString('da-DK')} l`; return `${q} ${unit}`;}
