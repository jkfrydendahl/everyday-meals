import { normalizeProducts, validDate, PRICE_MAPPING_VERSION } from '../public/planner.js';
const endpoint='https://api.digital.rema1000.dk/api/v3/products';
const FULL_TTL=60*60*1000, PARTIAL_TTL=10*60*1000;
let cache=null,inFlight=null;

async function readCatalogue(fetcher,{advertisedOnly=false}={}){
  const perPage=advertisedOnly?100:500;
  const maxPages=advertisedOnly?10:15;
  // Bound full and fallback requests to fit the serverless function's 30-second limit.
  const signal=AbortSignal.timeout(advertisedOnly?8000:18000);
  async function readPage(page){
    const url=new URL(endpoint);
    Object.entries({include:'department',per_page:String(perPage),page:String(page)}).forEach(([k,v])=>url.searchParams.set(k,v));
    if(advertisedOnly)url.searchParams.set('filter[is_advertised]','true');
    const res=await fetcher(url,{headers:{Accept:'application/json'},signal});
    if(!res.ok)throw Error(`REMA returned HTTP ${res.status}`);
    const json=await res.json();
    if(!Array.isArray(json.data))throw Error('Unexpected REMA catalogue response');
    return json;
  }
  const first=await readPage(1),last=Number(first.meta?.pagination?.last_page??1);
  if(!Number.isInteger(last)||last<1||last>maxPages)throw Error('Unexpected number of catalogue pages');
  const products=[...first.data];
  // Small parallel batches reduce latency without launching a large number of requests.
  for(let page=2;page<=last;page+=3){
    const pages=await Promise.all(Array.from({length:Math.min(3,last-page+1)},(_,i)=>readPage(page+i)));
    for(const part of pages)products.push(...part.data);
  }
  const total=first.meta?.pagination?.total;
  if(Number.isInteger(total)&&products.length!==total)throw Error('Incomplete REMA catalogue');
  if(new Set(products.map(p=>p.id)).size!==products.length)throw Error('Duplicate REMA catalogue products');
  return products;
}

async function loadCatalogue(fetcher){
  try{
    const products=await readCatalogue(fetcher);
    return {products,catalogueMode:'full',fetchedAt:new Date().toISOString()};
  }catch(err){
    // Retain the former advertised-only path if the larger catalogue is unavailable.
    const products=await readCatalogue(fetcher,{advertisedOnly:true});
    return {products,catalogueMode:'offers-only',fetchedAt:new Date().toISOString()};
  }
}

async function getCatalogue(fetcher){
  if(fetcher!==fetch)return loadCatalogue(fetcher);
  if(cache&&Date.now()-Date.parse(cache.fetchedAt)<(cache.catalogueMode==='full'?FULL_TTL:PARTIAL_TTL))return cache;
  if(!inFlight)inFlight=loadCatalogue(fetcher).then(result=>(cache=result)).finally(()=>{inFlight=null;});
  return inFlight;
}
export async function fetchProducts(fetcher=fetch){return (await getCatalogue(fetcher)).products;}

export async function getOffers(date,fetcher=fetch){
  if(!validDate(date))throw Error('Invalid shopping date');
  const {products,catalogueMode,fetchedAt}=await getCatalogue(fetcher);
  const offers=normalizeProducts(products,date);
  // Household snapshots are bounded. Equivalent pack sizes are already compacted;
  // if the catalogue grows beyond the bound, keep useful options per ingredient.
  const groups=new Map();
  for(const offer of offers){
    const group=groups.get(offer.ingredientId)||[];
    group.push(offer);groups.set(offer.ingredientId,group);
  }
  const compact=offers.length<=500?offers:[...groups.values()].flatMap(group=>group.sort((a,b)=>a.price/a.size-b.price/b.size).slice(0,Math.floor(500/groups.size)));
  return {date,fetchedAt,mappingVersion:PRICE_MAPPING_VERSION,offers:compact,productCount:products.length,catalogueMode,source:'REMA public catalogue'};
}
