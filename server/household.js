import {createHash} from 'node:crypto';
import { recipes } from '../public/recipes.js';
import { validDate, validateOffer, HISTORY_LIMIT, recipeFamily, MAX_TOTAL_TIME } from '../public/planner.js';
const ids=new Set(recipes.map(r=>r.id));
export function validKey(key){return typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);}
export function redisKey(key){return 'everyday-meals:v1:'+createHash('sha256').update(key).digest('hex');}
const strings=(v,max=100)=>Array.isArray(v)&&v.length<=max&&v.every(s=>typeof s==='string'&&s.length<=120);
export function validateState(data){
  if(!data||typeof data!=='object'||data.schema!==1)throw Error('Invalid household data');
  const s=data.settings;
  const inRange=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  if(!s||!inRange(s.people,1,8)||!inRange(s.dinners,3,7)||!inRange(s.budget,150,3000)||!inRange(s.active,10,30)||!inRange(s.total,15,MAX_TOTAL_TIME)||!validDate(s.date)||!strings(s.favorite,recipes.length)||!strings(s.avoided,recipes.length))throw Error('Invalid preferences');
  if(s.firstDinnerDate!==undefined&&(!validDate(s.firstDinnerDate)||s.date>s.firstDinnerDate))throw Error('Invalid dinner date');
  if(data.history!==undefined){
    if(!Array.isArray(data.history)||data.history.length>HISTORY_LIMIT)throw Error('Invalid meal history');
    const dates=new Set();
    for(const week of data.history){
      if(!week||!validDate(week.startDate)||dates.has(week.startDate)||!strings(week.recipes,7)||!week.recipes.length||
        week.recipes.some(id=>!ids.has(id))||new Set(week.recipes.map(recipeFamily)).size!==week.recipes.length)throw Error('Invalid meal history');
      dates.add(week.startDate);
    }
  }
  if(!strings(data.plan,7)||data.plan.some(id=>!ids.has(id))||new Set(data.plan.map(recipeFamily)).size!==data.plan.length||!strings(data.checked)||!strings(data.onHand)||!strings(data.pinned,7))throw Error('Invalid plan');
  if(!Array.isArray(data.manual)||data.manual.length>100)throw Error('Invalid manual offers');
  data.manual.forEach(validateOffer);
  if(data.snapshot!==null&&data.snapshot!==undefined){const p=data.snapshot;if(!validDate(p.date)||typeof p.fetchedAt!=='string'||!Array.isArray(p.offers)||p.offers.length>500)throw Error('Invalid offer snapshot');p.offers.forEach(validateOffer);}
  if(JSON.stringify(data).length>180000)throw Error('Household data too large');
  return data;
}
export function makeRedis(env=process.env,fetcher=fetch){
  // Use pairs from a single provider. Vercel Marketplace uses KV_REST_API_*.
  const pair=env.UPSTASH_REDIS_REST_URL&&env.UPSTASH_REDIS_REST_TOKEN
    ?[env.UPSTASH_REDIS_REST_URL,env.UPSTASH_REDIS_REST_TOKEN]
    :env.KV_REST_API_URL&&env.KV_REST_API_TOKEN?[env.KV_REST_API_URL,env.KV_REST_API_TOKEN]:null;
  if(!pair)return null;
  const [url,token]=pair;
  return async (...command)=>{const response=await fetcher(url,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Storage unavailable');const body=await response.json();if(body.error)throw Error('Storage rejected command');return body.result;};
}
// Atomic compare-and-set: concurrent clients cannot silently overwrite a newer revision.
const CAS=`local prev=redis.call('GET',KEYS[1]); local rev=0; if prev then rev=cjson.decode(prev).revision end; if rev~=tonumber(ARGV[1]) then return prev or '' end; redis.call('SET',KEYS[1],ARGV[2]); return 'OK'`;
export async function readHousehold(redis,key){const v=await redis('GET',redisKey(key));return v?JSON.parse(v):{revision:0,data:null};}
export async function writeHousehold(redis,key,expected,data){
  validateState(data);if(!Number.isInteger(expected)||expected<0)throw Error('Invalid revision');
  const next={revision:expected+1,data,updatedAt:new Date().toISOString()};
  const result=await redis('EVAL',CAS,1,redisKey(key),String(expected),JSON.stringify(next));
  if(result==='OK')return {ok:true,...next};
  return {ok:false,...(result?JSON.parse(result):{revision:0,data:null})};
}
