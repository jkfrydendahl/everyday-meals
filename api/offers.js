import { getOffers } from '../server/offers.js';
import { validDate } from '../public/planner.js';
export default async function handler(req,res){
  if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
  const date=new URL(req.url,'http://localhost').searchParams.get('date');
  if(!validDate(date))return res.status(400).json({error:'Choose a valid shopping date.'});
  try {const result=await getOffers(date);res.setHeader('Cache-Control',result.catalogueMode==='full'?'public, s-maxage=1800, stale-while-revalidate=300':'public, s-maxage=300');return res.status(200).json(result);}
  catch(err){console.error('Offers unavailable:',err.message);return res.status(503).json({error:'REMA prices are not available right now. You can manually import offers or use estimated prices.'});}
}
