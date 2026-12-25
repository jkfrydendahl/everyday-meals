import { ingredients, recipes } from './recipes.js';
export const defaultSettings = () => ({people:4, dinners:5, budget:550, active:15,total:30, date:localDate(), favorite:[], avoided:[]});
export function localDate(d=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
export const money = n => new Intl.NumberFormat('da-DK',{maximumFractionDigits:2,minimumFractionDigits:0}).format(n)+' kr.';
export const recipeById = id => recipes.find(r=>r.id===id);
export function validDate(d) { return typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d; }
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
export function matchIngredient(name,unit,department='') {
  const n=String(name).toLowerCase().trim(); const d=String(department).toLowerCase();
  if (/slik|drikke|personlig|hushold|kiosk|nonfood/.test(d))return null;
  return Object.entries(ingredients).find(([id,i])=> i.unit===unit && new RegExp(i.match,'i').test(n) && !(i.reject&&new RegExp(i.reject,'i').test(n)) && (!(i.category==='Frozen') || d.includes('frost')))?.[0]??null;
}
export function normalizeProducts(products,date) {
  const result=[];
  for(const p of products) {
    if(p.age_limit || p.is_weight_item || p.is_self_scale_item || !p.name)continue;
    const pack=parsePackage(p.underline,p.name);if(!pack)continue;
    const id=matchIngredient(p.name,pack.unit,p.department?.name);if(!id)continue;
    const period=(p.prices||[]).filter(x=>x.is_advertised&&Number.isFinite(x.price)&&x.price>0&&inPeriod({from:x.starting_at?.slice(0,10),until:x.ending_at?.slice(0,10)},date)).sort((a,b)=>a.price-b.price)[0];
    if(!period)continue;
    result.push({id:`rema-${p.id}`,ingredientId:id,product:p.name,size:pack.size,unit:pack.unit,price:period.price,from:period.starting_at?.slice(0,10),until:period.ending_at?.slice(0,10),max:period.max_quantity??null,overPrice:period.price_over_max_quantity??null,source:'REMA'});
  }
  return result;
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
export function buildBasket(ids,people,offers,date){
  const needed={};
  for(const id of ids){const r=recipeById(id);if(!r)continue;for(const item of r.items){needed[item.id]=(needed[item.id]||0)+item.qty*people/4;}}
  return Object.entries(needed).map(([id,qty])=>{
    const i=ingredients[id]; qty=i.unit==='pcs'?Math.ceil(qty):Math.ceil(qty/5)*5;
    const base={id,ingredientId:id,product:i.name,size:i.size,unit:i.unit,price:i.price,source:'Estimate'};
    const options=[base,...offers.filter(o=>o.ingredientId===id && o.unit===i.unit&&inPeriod(o,date))];
    const evaluated=options.map(o=>{const packs=Math.ceil(qty/o.size);return{...o,packs,cost:packCost(o,packs),waste:packs*o.size-qty};}).filter(o=>Number.isFinite(o.cost));
    // Prefer a verified deal when within 12% of the generic estimate. Otherwise use the cheaper estimate.
    const match=evaluated.filter(o=>o.source!=='Estimate').sort((a,b)=>a.cost-b.cost||a.waste-b.waste)[0];
    const chosen=match&&match.cost<=evaluated[0].cost*1.12?match:evaluated[0];
    return {...chosen,key:id,ingredientId:id,name:i.name,category:i.category,qty};
  }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name,'da'));
}
export function metrics(ids,settings,offers){const basket=buildBasket(ids,settings.people,offers,settings.date); return {basket,total:Math.round(basket.reduce((s,x)=>s+x.cost,0)*100)/100,offerCount:basket.filter(x=>x.source!=='Estimate').length,estimateCount:basket.filter(x=>x.source==='Estimate').length,average:ids.length?Math.round(ids.reduce((s,id)=>s+recipeById(id).active,0)/ids.length):0};}
export function eligible(settings){return recipes.filter(r=>r.active<=settings.active&&r.total<=settings.total&&!settings.avoided.includes(r.id));}
function mulberry32(a){return()=>{let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function evaluate(ids,s,offers,jitter){
  const m=metrics(ids,s,offers), types=ids.map(id=>recipeById(id).type), distinct=new Set(types).size;
  const repeats=types.length-distinct, over=Math.max(0,m.total-s.budget);
  // Target variety and savings, not food restriction. The budget is soft and never changes quantities.
  const vegetarian=types.filter(t=>t==='Vegetarian').length, fish=types.filter(t=>t==='Fish').length;
  const penalty=(vegetarian===0?40:0)+(fish===0?45:0)+Math.max(0,repeats-2)*12;
  const waste=m.basket.reduce((a,x)=>a+(x.waste/x.size),0);
  const fav=ids.filter(id=>s.favorite.includes(id)).length;
  return over*2.6+m.total*.16+penalty+repeats*5+waste*1.6-m.offerCount*13-fav*6+jitter;
}
function orderMeals(ids){const pool=[...ids];let lastType='';const ordered=[];while(pool.length){let i=pool.findIndex(id=>recipeById(id).type!==lastType);if(i<0)i=0;let id=pool.splice(i,1)[0];lastType=recipeById(id).type;ordered.push(id);}return ordered;}
export function generatePlan(s,offers=[],seed=Date.now(),locked=[]){
  const list=eligible(s), fixed=[...new Set(locked)].filter(id=>list.some(r=>r.id===id)).slice(0,s.dinners);
  if(list.length<s.dinners)throw Error(`Only ${list.length} recipes meet your preferences; broaden the time limits or excluded meals.`);
  const rng=mulberry32(seed>>>0);let best=[],score=Infinity;
  for(let n=0;n<450;n++){
    const free=list.map(r=>r.id).filter(id=>!fixed.includes(id)); for(let i=free.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[free[i],free[j]]=[free[j],free[i]];}
    const ids=[...fixed,...free.slice(0,s.dinners-fixed.length)];const v=evaluate(ids,s,offers,rng()*8); if(v<score){score=v;best=ids;}
  }
  return orderMeals(best);
}
export function alternatives(ids,current,s,offers){return eligible(s).filter(r=>r.id!==current&&!ids.includes(r.id)).map(r=>({recipe:r,score:evaluate(ids.map(id=>id===current?r.id:id),s,offers,0)})).sort((a,b)=>a.score-b.score).slice(0,8).map(x=>x.recipe);}
export function quantity(q,unit){if(unit==='pcs')return `${q} stk.`;if(unit==='g'&&q>=1000)return `${Number((q/1000).toFixed(2)).toLocaleString('da-DK')} kg`; if(unit==='ml'&&q>=1000)return `${Number((q/1000).toFixed(2)).toLocaleString('da-DK')} l`; return `${q} ${unit}`;}
