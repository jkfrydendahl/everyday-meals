import {test} from 'node:test';import assert from 'node:assert/strict';import {defaultSettings} from '../public/planner.js';import {validKey,redisKey,validateState,readHousehold,writeHousehold} from '../server/household.js';
const key='a'.repeat(64),data={schema:1,settings:defaultSettings(),plan:['lemon-chicken'],pinned:[],checked:[],onHand:[],manual:[],snapshot:null};
function memoryRedis(){const db=new Map();return async(cmd,...args)=>{if(cmd==='GET')return db.get(args[0])||null;if(cmd==='EVAL'){const [script,n,key,expected,next]=args;const prev=db.get(key);if((prev?JSON.parse(prev).revision:0)!==Number(expected))return prev||'';db.set(key,next);return 'OK';}throw Error('unexpected command');};}
test('household key is high entropy format and hashed for lookup',()=>{assert.ok(validKey(key));assert.equal(validKey('your-password'),false);assert.ok(!redisKey(key).includes(key));});
test('validates household state and rejects malformed input',()=>{assert.equal(validateState(data),data);assert.throws(()=>validateState({...data,settings:{...data.settings,people:0}}));assert.throws(()=>validateState({...data,plan:['nope']}));});
test('new household, shared state read and revision conflict',async()=>{const redis=memoryRedis();assert.equal((await readHousehold(redis,key)).revision,0);const one=await writeHousehold(redis,key,0,data);assert.equal(one.revision,1);assert.deepEqual((await readHousehold(redis,key)).data,data);const next={...data,checked:['chicken']};assert.ok((await writeHousehold(redis,key,1,next)).ok);const stale=await writeHousehold(redis,key,1,data);assert.equal(stale.ok,false);assert.deepEqual(stale.data.checked,['chicken']);assert.equal((await readHousehold(redis,'b'.repeat(64))).revision,0);});

test('expanded recipes and regular-price snapshots remain compatible with shared household state',()=>{
  const next={...data,plan:['chicken-coconut','blackbean-bulgur'],snapshot:{date:'2026-12-25',fetchedAt:'2026-12-25T18:00:00Z',catalogueMode:'full',offers:[{id:'regular-rice',ingredientId:'rice',product:'BASMATI RIS',size:1000,unit:'g',price:17.95,from:'2026-12-01',until:'2099-12-31',source:'REMA regular'}]}};
  assert.equal(validateState(next),next);
});
