import {test} from 'node:test';import {recipes} from '../public/recipes.js';import assert from 'node:assert/strict';import {defaultSettings} from '../public/planner.js';import {validKey,redisKey,validateState,readHousehold,writeHousehold,makeRedis} from '../server/household.js';
const key='a'.repeat(64),data={schema:1,settings:defaultSettings(),plan:['lemon-chicken'],pinned:[],checked:[],onHand:[],manual:[],snapshot:null};
function memoryRedis(){const db=new Map();return async(cmd,...args)=>{if(cmd==='GET')return db.get(args[0])||null;if(cmd==='EVAL'){const [script,n,key,expected,next]=args;const prev=db.get(key);if((prev?JSON.parse(prev).revision:0)!==Number(expected))return prev||'';db.set(key,next);return 'OK';}throw Error('unexpected command');};}
test('household key is high entropy format and hashed for lookup',()=>{assert.ok(validKey(key));assert.equal(validKey('your-password'),false);assert.ok(!redisKey(key).includes(key));});
test('validates household state and rejects malformed input',()=>{assert.equal(validateState(data),data);assert.throws(()=>validateState({...data,settings:{...data.settings,people:0}}));assert.throws(()=>validateState({...data,plan:['nope']}));});
test('new household, shared state read and revision conflict',async()=>{const redis=memoryRedis();assert.equal((await readHousehold(redis,key)).revision,0);const one=await writeHousehold(redis,key,0,data);assert.equal(one.revision,1);assert.deepEqual((await readHousehold(redis,key)).data,data);const next={...data,checked:['chicken']};assert.ok((await writeHousehold(redis,key,1,next)).ok);const stale=await writeHousehold(redis,key,1,data);assert.equal(stale.ok,false);assert.deepEqual(stale.data.checked,['chicken']);assert.equal((await readHousehold(redis,'b'.repeat(64))).revision,0);});

test('expanded recipes and regular-price snapshots remain compatible with shared household state',()=>{
  const next={...data,plan:['chicken-coconut','blackbean-bulgur'],snapshot:{date:'2026-12-25',fetchedAt:'2026-12-25T18:00:00Z',catalogueMode:'full',offers:[{id:'regular-rice',ingredientId:'rice',product:'BASMATI RIS',size:1000,unit:'g',price:17.95,from:'2026-12-01',until:'2099-12-31',source:'REMA regular'}]}};
  assert.equal(validateState(next),next);
});

test('new schedule and history are validated and synchronized on the same legacy schema',async()=>{
  const old=structuredClone(data);delete old.settings.firstDinnerDate;assert.equal(validateState(old),old);
  const next={...old,settings:{...old.settings,date:'2027-01-01',firstDinnerDate:'2027-01-03'},history:[{startDate:'2026-12-27',recipes:['lemon-chicken','pork-tacos']}],plan:['chicken-coconut','blackbean-bulgur']};
  assert.equal(validateState(next),next);
  assert.throws(()=>validateState({...next,settings:{...next.settings,firstDinnerDate:'2026-12-31'}}));
  assert.throws(()=>validateState({...next,history:[{startDate:'2026-12-27',recipes:['unknown']}]}));
  assert.throws(()=>validateState({...next,history:[...next.history,...next.history]}));
  const redis=memoryRedis();await writeHousehold(redis,key,0,next);
  const partner=await readHousehold(redis,key);assert.deepEqual(partner.data,next);
});
test('Redis supports Vercel Marketplace REST credentials and never combines unrelated pairs',async()=>{
  const requests=[];
  const fetcher=async (url,options)=>{requests.push({url,auth:options.headers.Authorization,body:JSON.parse(options.body)});return new Response(JSON.stringify({result:'OK'}));};
  const marketplace=makeRedis({KV_REST_API_URL:'https://test.redis.example',KV_REST_API_TOKEN:'write-test',KV_REST_API_READ_ONLY_TOKEN:'read-only-test'},fetcher);
  assert.equal(await marketplace('GET','test-key'),'OK');
  assert.deepEqual(requests[0],{url:'https://test.redis.example',auth:'Bearer write-test',body:['GET','test-key']});
  const direct=makeRedis({UPSTASH_REDIS_REST_URL:'https://direct.redis.example',UPSTASH_REDIS_REST_TOKEN:'direct-test',KV_REST_API_URL:'https://test.redis.example',KV_REST_API_TOKEN:'write-test'},fetcher);
  await direct('GET','test-key');assert.equal(requests[1].url,'https://direct.redis.example');
  assert.equal(makeRedis({UPSTASH_REDIS_REST_URL:'https://direct.redis.example',KV_REST_API_TOKEN:'write-test'},fetcher),null);
});

test('households accept all catalogue favourites and new recipe IDs',()=>{
  const expanded={...data,settings:{...data.settings,favorite:recipes.map(r=>r.id),avoided:[]},plan:['thigh-red-curry','plant-mince-gnocchi'],history:[{startDate:'2026-12-01',recipes:['plaice-fennel-potatoes']}]};
  assert.equal(validateState(expanded),expanded);
  assert.throws(()=>validateState({...expanded,settings:{...expanded.settings,favorite:[...expanded.settings.favorite,'extra']}}));
});

test('shared plans save deliberate ingredient variants and reject duplicated recipe families',()=>{
  const variant='salmon-potatoes-fresh-broccoli',base='salmon-potatoes';
  const next={...data,plan:[variant,'knorr-lasagne-cabbage'],pinned:[variant],history:[{startDate:'2026-12-20',recipes:[base]}]};
  assert.equal(validateState(next),next);
  assert.throws(()=>validateState({...next,plan:[variant,base]}),/Invalid plan/);
  assert.throws(()=>validateState({...next,history:[{startDate:'2026-12-20',recipes:[base,variant]}]}),/Invalid meal history/);
});

test('shared households can choose longer total time for whole-chicken recipes without changing the default',()=>{
  assert.equal(defaultSettings().total,45);
  const withRoast={...data,settings:{...data.settings,total:95},plan:['whole-chicken-roast']};
  assert.equal(validateState(withRoast),withRoast);
  assert.throws(()=>validateState({...withRoast,settings:{...withRoast.settings,total:121}}),/Invalid preferences/);
});
