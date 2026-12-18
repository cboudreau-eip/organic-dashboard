import 'server-only';
import {serverAuth} from '../../../lib/auth/server';
import {dashboardUser,isOwner} from '../../../lib/auth/access';
import {authorizeGrowth,growthEnabled} from '../../../lib/growth-hunter/access';
import {siteUrl} from '../../../lib/auth/config';
import {readPublicPage} from '../../../lib/otterly/content-sources';
import {lookupEvidence,validationConfigured} from '../../../lib/research/validation-provider';
import {zipPageSearch} from '../../../lib/gsc/server';
import {deviceQuery,inspect,linkChecks,findings,validPath} from '../../../lib/growth-hunter/zip-analysis';
import {readBody,reply,errorReply} from '../../../lib/growth-hunter/handlers';
import {joinEvidence,opportunities,windowDates,zipQuery} from '../../../lib/growth-hunter/zip';
import {queryStep} from '../../../lib/posthog/async-conversions';
import {searchResearchEvidence} from '../../../lib/gsc/server';
import {bingPerformance} from '../../../lib/bing/server';
import {validateSnapshot} from '../../../lib/semrush/import';

export const dynamic='force-dynamic';
export const maxDuration=180;

async function sessions(period,query=zipQuery(period)){
  const key=process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  if(!key||(process.env.POSTHOG_PROJECT_ID||'452683')!=='452683')throw Error('PostHog configuration');

  let job={};
  const deadline=Date.now()+80000;
  while(Date.now()<deadline){
    job=await queryStep(query,job,{key});
    if(job.result)return job.result;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  throw Error('PostHog timeout');
}

async function reports(client){
  const {data,error}=await client.from('semrush_snapshots').select('id,summary')
    .order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  const latest=new Map();
  for(const row of data){
    const {campaignId,scope,end}=row.summary;
    if(!['Bing','Google'].includes(scope?.engine))continue;
    const key=JSON.stringify([campaignId,scope.engine,scope.device,scope.location]);
    if(!latest.has(key)||latest.get(key).summary.end<end)latest.set(key,row);
  }
  const ids=[...latest.values()].slice(0,6).map(x=>x.id);
  if(!ids.length)return [];
  const response=await client.from('semrush_snapshots').select('input').in('id',ids);
  if(response.error)throw response.error;
  return response.data.map(x=>validateSnapshot(x.input));
}

async function analyze(client,period){
  const [post,google,bing,semrush]=await Promise.allSettled([
    sessions(period),searchResearchEvidence(),bingPerformance(),reports(client)
  ]);
  const g=google.value, snapshots=semrush.value||[];
  const weeks=bing.value?.pages?.rows.filter(r=>r.date>=period.start&&r.date<=period.end)||[];
  const dates=[...new Set(weeks.map(x=>x.date))].sort();
  const joined=joinEvidence(post.value,g,weeks,snapshots);
  return {paths:joined.pages.map(x=>x.p),...opportunities(joined),period,generated:new Date().toISOString(),
    google:g?.rows.length?{...g.period,limited:g.more,count:g.rows.length}:null,
    bing:dates.length?{first:dates[0],last:dates.at(-1),weeks:dates.length}:null,
    semrush:snapshots.map(s=>({...s.scope,end:s.end,count:s.rows.length}))};
}

// Only one authorized account. Deduplicate concurrent requests and briefly reuse complete results.
let cache,pending;
export async function GET(request){
  try{
    const client=await serverAuth();
    if(!client)return reply({error:'Sign in to continue.'},401);
    const {data,error}=await dashboardUser(client);
    if(error||!isOwner(data?.user))return reply({error:'Owner access required.'},403);
    await authorizeGrowth(client,growthEnabled());
    const path=new URL(request.url).searchParams.get('path');
    if(path!==null){
      if(!validPath(path))return reply({error:'Invalid page.'},400);
      const rows=await history(client,path);
      return rows.error?reply({error:'Cannot load saved analyses.'},503):reply({history:rows.data});
    }
    const {paths,...report}=await ranking(client,new URL(request.url).searchParams.has('refresh'));
    return reply(report);
  }catch(error){
    if(error.status)return errorReply(error);
    return reply({error:'A complete PostHog ZIP comparison could not be verified. Retry or check PostHog coverage in Data sources.'},503);
  }
}
async function ranking(client,refresh){
    const period=windowDates();
    if(cache?.period.end===period.end&&Date.now()-Date.parse(cache.generated)<300000&&!refresh)return cache;
    if(!pending)pending=analyze(client,period).finally(()=>{pending=null;});
    const result=await pending;
    cache=result.google&&result.bing&&result.semrush.length?result:null;
    return result;
}

const table='zip_opportunity_analyses';
const columns='id,created_at,payload';
function history(client,path){
  return client.from(table).select(columns).eq('path',path).order('created_at',{ascending:false}).limit(10);
}
export async function POST(request){
  try{
    if(request.headers.get('origin')!==new URL(siteUrl()).origin)return reply({error:'Open the live dashboard to analyze a page.'},403);
    const client=await serverAuth();
    if(!client)return reply({error:'Sign in to continue.'},401);
    const {data,error}=await dashboardUser(client);
    if(error||!isOwner(data?.user))return reply({error:'Owner access required.'},403);
    await authorizeGrowth(client,growthEnabled(),'run');
    const input=await readBody(request,2048);
    const p=input?.path;
    if(!validPath(p))return reply({error:'Choose a ranked page.'},400);
    const recent=await client.from(table).select('id').gte('created_at',new Date(Date.now()-3600000).toISOString()).limit(30);
    if(recent.error)return reply({error:'Analysis storage unavailable.'},503);
    if(recent.data.length>=30)return reply({error:'30 analyses saved this hour. Please retry later.'},429);
    const report=await ranking(client,false);
    const x=report.items.find(r=>r.p===p);
    if(!x)return reply({error:'The rankings have changed. Refresh the list and select another opportunity.'},409);
    const base='https://www.medicarefaq.com';
    let page;
    try{page=inspect(p,await readPublicPage(base+p));}
    catch{return reply({error:'Could not verify the live page. Retry before making edits. Previous analyses are unchanged.'},502);}
    const [search,links,devices,external]=await Promise.allSettled([
      report.google?zipPageSearch(p,report.google.start,report.google.end):null,
      linkChecks(p,report.paths.map(path=>base+path)),
      sessions(report.period,deviceQuery(p,report.period)),
      validationConfigured()?lookupEvidence(page.h1.slice(0,140)+' comparison options -site:medicarefaq.com'):null
    ]);
    const payload={...findings(x,page,report.period,search.value,links.value||[],devices.value,external.value),
      google:search.value?report.google:null,bingPeriod:report.bing};
    const saved=await client.from(table).insert({path:p,payload}).select(columns).single();
    if(saved.error)return reply({error:'Unable to save the analysis. Previous results are unchanged.'},503);
    return reply({analysis:saved.data});
  }catch(error){
    if(error.status)return errorReply(error);
    return reply({error:'Could not finish the analysis. Check source coverage and retry.'},503);
  }
}
