import { validKey, makeRedis, readHousehold, writeHousehold, validateState } from '../server/household.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'&&req.method!=='PUT')return res.status(405).json({error:'Method not allowed'});
  const key=(req.headers.authorization||'').replace(/^Bearer /,'');if(!validKey(key))return res.status(401).json({error:'Invalid household key'});
  const redis=makeRedis();if(!redis)return res.status(503).json({error:'Shared storage is not configured. Local mode remains available.'});
  let body;
  if(req.method==='PUT'){try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;validateState(body?.data);if(!Number.isInteger(body.revision)||body.revision<0)throw Error('Invalid revision');}catch(e){return res.status(400).json({error:e.message});}}
  try{if(req.method==='GET')return res.status(200).json(await readHousehold(redis,key));
    const result=await writeHousehold(redis,key,body.revision,body.data);return res.status(result.ok?200:409).json(result);
  }catch(e){console.error('Household storage:',e.message);return res.status(503).json({error:'Shared storage temporarily unavailable'});}
}
