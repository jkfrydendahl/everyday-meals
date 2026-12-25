import {test} from 'node:test';import assert from 'node:assert/strict';import {getOffers} from '../server/offers.js';
import {PRICE_MAPPING_VERSION} from '../public/planner.js';
const date='2026-12-25';
const offer={id:42,name:'LØG',underline:'1 KG.',department:{name:'Frugt & grønt'},prices:[{price:6,is_advertised:true,starting_at:'2026-12-20',ending_at:'2026-12-26'}]};
const regular={id:43,name:'BASMATI RIS',underline:'1 KG.',department:{name:'Kolonial'},prices:[{price:20,is_advertised:false,is_campaign:false,starting_at:'2026-12-20',ending_at:'2099-12-31'}]};
const page=(data,last_page=1,total=data.length)=>new Response(JSON.stringify({data,meta:{pagination:{last_page,total}}}));
test('reads full paginated catalogue and normalizes advertised and regular prices',async()=>{
  let calls=0;
  const mock=async u=>{calls++;assert.equal(u.searchParams.has('filter[is_advertised]'),false);assert.equal(u.searchParams.get('per_page'),'500');return page(Number(u.searchParams.get('page'))===1?[offer]:[regular],2,2);};
  const r=await getOffers(date,mock);
  assert.equal(calls,2);assert.equal(r.catalogueMode,'full');assert.equal(r.productCount,2);assert.equal(r.mappingVersion,PRICE_MAPPING_VERSION);
  assert.equal(r.offers[0].ingredientId,'onion');assert.equal(r.offers[0].price,6);
  assert.equal(r.offers[1].source,'REMA regular');
});
test('falls back to the advertised catalogue if the full catalogue fails',async()=>{
  let calls=0;
  const mock=async u=>{calls++;return u.searchParams.has('filter[is_advertised]')?page([offer]):new Response('',{status:500});};
  const r=await getOffers(date,mock);assert.equal(calls,2);assert.equal(r.catalogueMode,'offers-only');assert.equal(r.offers.length,1);
});
test('incomplete full catalogue falls back rather than marking partial results as full',async()=>{
  const r=await getOffers(date,async u=>u.searchParams.has('filter[is_advertised]')?page([offer]):page([offer],1,2));
  assert.equal(r.catalogueMode,'offers-only');
});
test('catalogue errors fail explicitly',async()=>{
  await assert.rejects(getOffers(date,async()=>new Response('',{status:500})));
  await assert.rejects(getOffers('bad-date',async()=>{throw Error('not called')}));
});
