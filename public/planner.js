import { ingredients, recipes } from './recipes.js';
export const defaultSettings = () => {const date=localDate();return {people:4,dinners:7,budget:550,active:30,total:45,date,firstDinnerDate:date,favorite:[],avoided:[]};};
export function localDate(d=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
export const money = n => new Intl.NumberFormat('da-DK',{maximumFractionDigits:2,minimumFractionDigits:0}).format(n)+' kr.';
const recipeIndex=new Map(recipes.map(r=>[r.id,r]));
export const recipeById = id => recipeIndex.get(id);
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
      if(age>=1&&age<=14)weights.set(id,Math.max(weights.get(id)||0,age<=7?48:28));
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
const matchers=Object.entries(ingredients).map(([id,i])=>({id,i,pattern:new RegExp(i.match,'i'),reject:i.reject?new RegExp(i.reject,'i'):null}));
export function matchIngredient(name,unit,department='',underline='',packSize) {
  const n=String(name).toLowerCase().trim().replace(/^(økologisk[e]?|øko\.?) +/,'');
  const details=n+' '+String(underline).toLowerCase();
  const d=String(department).trim();
  return matchers.find(({id,i,pattern,reject})=>
    i.unit===unit && departments[i.category]?.test(d) && pattern.test(n) &&
    !(reject&&reject.test(details)) &&
    // The catalogue includes dried pulses (400 g) and canned drained weights (240–252 g).
    // Only confidently match the latter; do not treat dried pulses as ready to eat.
    (!['chickpeas','beans','blackBeans'].includes(id)||(packSize>=150&&packSize<=300))
  )?.id??null;
}
export function isOfferPrice(o){return o?.source==='REMA'||o?.source==='REMA campaign'||o?.source==='Manual';}
export function normalizeProducts(products,date) {
  const result=[];
  for(const p of products) {
    if(p.age_limit || p.is_weight_item || p.is_self_scale_item || p.is_batch_item || typeof p.name!=='string'||!p.name.trim()||p.name.length>100)continue;
    const pack=parsePackage(p.underline,p.name);
    if(!pack||pack.size>50000||(pack.unit==='pcs'&&!Number.isInteger(pack.size)))continue;
    const id=matchIngredient(p.name,pack.unit,p.department?.name,p.underline,pack.size);if(!id)continue;
    const periods=Array.isArray(p.prices)?p.prices:[];
    for(const period of periods){
      if(!period||typeof period.is_advertised!=='boolean')continue;
      const from=typeof period.starting_at==='string'?period.starting_at.slice(0,10):null,until=typeof period.ending_at==='string'?period.ending_at.slice(0,10):null;
      if(!validDate(from)||!validDate(until)||!inPeriod({from,until},date)||
        !Number.isFinite(period.price)||period.price<=0||period.price>2000||period.deposit>0)continue;
      if(period.max_quantity!=null&&(!Number.isInteger(period.max_quantity)||period.max_quantity<1))continue;
      const source=period.is_advertised===true?'REMA':period.is_campaign===true?'REMA campaign':'REMA regular';
      const overPrice=Number.isFinite(period.price_over_max_quantity)&&period.price_over_max_quantity>=0?period.price_over_max_quantity:null;
      result.push({id:`rema-${p.id}-${source.replaceAll(' ','-')}-${from}`,ingredientId:id,product:p.name,size:pack.size,unit:pack.unit,price:period.price,from,until,max:period.max_quantity??null,overPrice,source});
    }
  }
  // Compact equivalent pack choices without throwing away larger packs or quantity-limited offers.
  const unique=new Map();
  for(const o of result){
    const key=[o.ingredientId,o.size,o.source,o.max,o.overPrice].join('|');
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
  if(o.overPrice!=null&&(!Number.isFinite(o.overPrice)||o.overPrice<0))throw Error('Invalid price above offer limit.');
  return {...o,id:String(o.id||`manual-${o.ingredientId}-${o.product}-${o.size}`),source:'Manual'};
}
export function packCost(offer,count){
  if(offer.max!=null&&count>offer.max){if(!Number.isFinite(offer.overPrice))return Infinity; return offer.max*offer.price+(count-offer.max)*offer.overPrice;}
  return count*offer.price;
}
// Household shopping route: bread first, chilled extras just before dairy.
export const SHOPPING_CATEGORY_ORDER=['Bread','Produce','Meat & fish','Plant-based','Pantry','Frozen','Chilled','Dairy & eggs'];
const categoryRank=category=>{const rank=SHOPPING_CATEGORY_ORDER.indexOf(category);return rank<0?SHOPPING_CATEGORY_ORDER.length:rank;};
export function buildBasket(ids,people,offers,date){
  const needed={};
  for(const id of ids){const r=recipeById(id);if(!r)continue;for(const item of r.items){needed[item.id]=(needed[item.id]||0)+item.qty*people/4;}}
  return Object.entries(needed).map(([id,qty])=>{
    const i=ingredients[id]; qty=i.unit==='pcs'?Math.ceil(qty):Math.ceil(qty/5)*5;
    const base={id,ingredientId:id,product:i.name,size:i.size,unit:i.unit,price:i.price,source:'Estimate'};
    const options=[base,...offers.filter(o=>o.ingredientId===id && o.unit===i.unit&&inPeriod(o,date))];
    const evaluated=options.map(o=>{const packs=Math.ceil(qty/o.size);return{...o,packs,cost:packCost(o,packs),waste:packs*o.size-qty};}).filter(o=>Number.isFinite(o.cost));
    // Actual dated catalogue/manual prices take priority over a rough estimate, even when higher.
    // Among actual packages, compare the cost of buying the full required quantity.
    const real=evaluated.filter(o=>o.source!=='Estimate').sort((a,b)=>a.cost-b.cost||Number(isOfferPrice(b))-Number(isOfferPrice(a))||a.waste-b.waste);
    const chosen=real[0]??evaluated[0];
    return {...chosen,key:id,ingredientId:id,name:i.name,category:i.category,qty};
  }).sort((a,b)=>categoryRank(a.category)-categoryRank(b.category)||a.category.localeCompare(b.category)||a.name.localeCompare(b.name,'da'));
}
export function metrics(ids,settings,offers){const basket=buildBasket(ids,settings.people,offers,settings.date); return {basket,total:Math.round(basket.reduce((s,x)=>s+x.cost,0)*100)/100,offerCount:basket.filter(isOfferPrice).length,regularCount:basket.filter(x=>x.source==='REMA regular').length,estimateCount:basket.filter(x=>x.source==='Estimate').length,average:ids.length?Math.round(ids.reduce((s,id)=>s+recipeById(id).active,0)/ids.length):0};}
export function eligible(settings){return recipes.filter(r=>r.active<=settings.active&&r.total<=settings.total&&!settings.avoided.includes(r.id));}
function mulberry32(a){return()=>{let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function evaluate(ids,s,offers,jitter,recent=new Map()){
  const m=metrics(ids,s,offers), types=ids.map(id=>recipeById(id).type), distinct=new Set(types).size;
  const repeats=types.length-distinct, over=Math.max(0,m.total-s.budget);
  // Target variety and savings, not food restriction. The budget is soft and never changes quantities.
  const vegetarian=types.filter(t=>t==='Vegetarian').length, fish=types.filter(t=>t==='Fish').length;
  const penalty=(vegetarian===0?40:0)+(fish===0?45:0)+Math.max(0,repeats-2)*12;
  const waste=m.basket.reduce((a,x)=>a+(x.waste/x.size),0);
  const fav=ids.filter(id=>s.favorite.includes(id)).length;
  const recency=ids.reduce((sum,id)=>sum+(recent.get(id)||0),0);
  // A small additional penalty avoids three or more dinners built around the same base.
  // Shared ingredients are still useful and the planner is never forced to reject a meal.
  const formats=[['wraps','pita','naan','burgerBuns'],['pizzaDough'],['pasta','gnocchi'],['rice'],['noodles','riceNoodles'],['potato','sweetpotato'],['bulgur','couscous'],['rye']];
  const bases=ids.map(id=>{const items=recipeById(id).items.map(x=>x.id);return formats.findIndex(group=>group.some(x=>items.includes(x)));});
  const similar=formats.reduce((sum,_,index)=>sum+Math.max(0,bases.filter(b=>b===index).length-2)*7,0);
  return over*2.6+m.total*.24+penalty+repeats*5+waste*1.6-m.offerCount*5+m.estimateCount*1.5-fav*6+recency+similar+jitter;
}
function orderMeals(ids){const pool=[...ids];let lastType='';const ordered=[];while(pool.length){let i=pool.findIndex(id=>recipeById(id).type!==lastType);if(i<0)i=0;let id=pool.splice(i,1)[0];lastType=recipeById(id).type;ordered.push(id);}return ordered;}
export function generatePlan(s,offers=[],seed=Date.now(),locked=[],history=[]){
  const list=eligible(s), fixed=[...new Set(locked)].filter(id=>list.some(r=>r.id===id)).slice(0,s.dinners);
  if(list.length<s.dinners)throw Error(`Only ${list.length} recipes meet your preferences; broaden the time limits or excluded meals.`);
  const rng=mulberry32(seed>>>0),recent=recentMealWeights(history,s.firstDinnerDate||s.date);let best=[],score=Infinity;
  for(let n=0;n<450;n++){
    const free=list.map(r=>r.id).filter(id=>!fixed.includes(id)); for(let i=free.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[free[i],free[j]]=[free[j],free[i]];}
    const ids=[...fixed,...free.slice(0,s.dinners-fixed.length)];const v=evaluate(ids,s,offers,rng()*8,recent); if(v<score){score=v;best=ids;}
  }
  return orderMeals(best);
}
export function alternatives(ids,current,s,offers,history=[]){const recent=recentMealWeights(history,s.firstDinnerDate||s.date);return eligible(s).filter(r=>r.id!==current&&!ids.includes(r.id)).map(r=>({recipe:r,score:evaluate(ids.map(id=>id===current?r.id:id),s,offers,0,recent)})).sort((a,b)=>a.score-b.score).slice(0,8).map(x=>x.recipe);}
export function quantity(q,unit){if(unit==='pcs')return `${q} stk.`;if(unit==='g'&&q>=1000)return `${Number((q/1000).toFixed(2)).toLocaleString('da-DK')} kg`; if(unit==='ml'&&q>=1000)return `${Number((q/1000).toFixed(2)).toLocaleString('da-DK')} l`; return `${q} ${unit}`;}
