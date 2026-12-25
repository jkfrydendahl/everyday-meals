import { normalizeProducts, validDate } from '../public/planner.js';
const endpoint='https://api.digital.rema1000.dk/api/v3/products';
let cache=null;
export async function fetchProducts(fetcher=fetch){
  if(fetcher===fetch&&cache&&Date.now()-cache.time<30*60*1000)return cache.data;
  let page=1,last=1,products=[];
  do {
    const url=new URL(endpoint);Object.entries({'filter[is_advertised]':'true',include:'department',per_page:'100',page:String(page)}).forEach(([k,v])=>url.searchParams.set(k,v));
    const res=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error(`REMA returned HTTP ${res.status}`);
    const json=await res.json(); if(!Array.isArray(json.data))throw Error('Unexpected REMA catalogue response');
    last=Number(json.meta?.pagination?.last_page??1);if(!Number.isInteger(last)||last<1||last>10)throw Error('Unexpected number of catalogue pages');
    products.push(...json.data);page++;
  }while(page<=last);
  if(fetcher===fetch)cache={time:Date.now(),data:products};return products;
}
export async function getOffers(date,fetcher=fetch){
  if(!validDate(date))throw Error('Invalid shopping date');
  const products=await fetchProducts(fetcher);
  return {date,fetchedAt:new Date().toISOString(),offers:normalizeProducts(products,date),productCount:products.length,source:'REMA public catalogue'};
}
