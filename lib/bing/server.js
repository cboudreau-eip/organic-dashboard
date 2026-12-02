import 'server-only';
import {BING_SITE,normalizeBingRows} from './report.js';
let cached,pending;
async function query(method) {
  const key=process.env.BING_WEBMASTER_API_KEY?.trim();
  if(!key)throw new Error('Bing connection is not configured.');
  const url=new URL('https://ssl.bing.com/webmaster/api.svc/json/'+method);
  url.searchParams.set('apikey',key);
  if(method!=='GetUserSites')url.searchParams.set('siteUrl',BING_SITE);
  // Never log the URL: Bing authenticates with a query parameter.
  try {
    const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw new Error('Bing request failed');
    const body=await response.json();
    if(!Array.isArray(body.d))throw new Error('Invalid Bing response');
    return body.d;
  } catch {throw new Error('Bing reporting is temporarily unavailable. Please retry.');}
}
export async function bingPerformance() {
  if(cached&&cached.expires>Date.now())return cached.data;
  if(pending)return pending;
  pending=(async()=>{
    const sites=await query('GetUserSites');
    if(!sites.some(site=>site.Url===BING_SITE&&site.IsVerified))throw new Error('MedicareFAQ.com is not verified for this Bing connection.');
    const results=await Promise.allSettled(['GetRankAndTrafficStats','GetQueryStats','GetPageStats'].map(async(method,index)=>normalizeBingRows(await query(method),index>0)));
    if(results[0].status==='rejected')throw new Error('Bing traffic data could not be loaded. Please retry.');
    const detail=index=>results[index].status==='fulfilled'?{rows:results[index].value,error:null}:{rows:[],error:'This weekly report could not be loaded. Retry the report.'};
    const data={site:BING_SITE,daily:results[0].value,queries:detail(1),pages:detail(2),fetchedAt:new Date().toISOString()};
    // Partial responses are not cached, so Retry can recover the failed reports.
    if(results.every(r=>r.status==='fulfilled'))cached={data,expires:Date.now()+15*60000};
    return data;
  })().finally(()=>{pending=null;});
  return pending;
}
